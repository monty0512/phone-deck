<script lang="ts">
  import { onMount } from 'svelte';
  import { fitView, heightOf, isWhole, wholeView, zoomView, type View } from './appview.ts';
  import { following } from './following.svelte.ts';

  /**
   * A window of the PC as it looks now, or a piece of it. The piece is moved with a finger all over the window, and made larger with two:
   * a small picture of the whole window lies under the sharp one, so there is always something where the finger goes.
   */
  interface Point { x: number; y: number; /** On this screen. */ left: number; top: number }
  type State = 'loading' | 'ok' | 'min' | 'gone' | 'failed' | 'only-windows';
  interface Props {
    id: string; /** null: the whole window. */ view: View | null; /** Many times a second, for when it fills the screen. */ fast?: boolean; /** It does not answer to the finger. */ still?: boolean;
    onview?: (v: View | null, app: number, box: number) => void; ontap?: () => void; onstate?: (s: State) => void; /** The shape of the window. */ onshape?: (app: number, box: number) => void; label: string;
    /** One finger is for the app itself and two for the picture: a tap at a point of the window (0 to 1), and how far it is dragged, in the window's pixels. */
    ontouch?: (at: Point) => void; ondrag?: (at: Point, dx: number, dy: number) => void;
  }
  let { id, view, fast = false, still = false, onview, ontap, onstate, onshape, label, ontouch, ondrag }: Props = $props();

  interface Layer { picture: ImageBitmap; x: number; y: number; w: number; h: number }
  let canvas: HTMLCanvasElement, host: HTMLElement;
  let width = $state(0), height = $state(0), app = $state(0);
  const box = $derived(width && height ? width / height : 1);
  const shape = $derived(app || 16 / 9);
  /** While a finger moves it, here; what is kept is told when it lets go. */
  let held = $state.raw<View | null>(null);
  const now = $derived(fitView(held ?? view ?? wholeView(shape, box), shape, box));
  const whole = $derived(isWhole(now, shape, box));
  /** The window, in its own pixels. */
  let real = { w: 1600, h: 900 };
  let base: Layer | null = null, sharp: Layer | null = null, alive = true, seen = false, touched = 0;
  let nudge = () => {};
  const ratio = Math.min(3, globalThis.devicePixelRatio || 1);

  function draw() {
    if (!canvas || !width || !height) return;
    const cw = Math.round(width * ratio), ch = Math.round(height * ratio);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const g = canvas.getContext('2d')!, vh = heightOf(now, shape, box);
    g.clearRect(0, 0, cw, ch);
    g.imageSmoothingQuality = moving ? 'low' : 'high';
    for (const l of [base, sharp]) if (l) g.drawImage(l.picture, (l.x - now.x) / now.w * cw, (l.y - now.y) / vh * ch, l.w / now.w * cw, l.h / vh * ch);
  }
  $effect(() => { void now; void width; void height; draw(); });
  $effect(() => { if (app) onshape?.(app, box); });

  let last: State = 'loading', marks = { base: '', sharp: '' }, asked = '';
  const tell = (s: State) => { if (s !== last) { last = s; onstate?.(s); } };
  /** Pictures arrive several at a time: one that was asked before the one on screen comes too late. */
  let count = 0, onscreen = { base: 0, sharp: 0 };
  async function look(kind: 'base' | 'sharp', part: { x: number; y: number; w: number; h: number }, px: number): Promise<State | 'same'> {
    const what = [part.x, part.y, part.w, part.h].map((n) => n.toFixed(5));
    // The mark is only of use for that same piece.
    if (kind === 'sharp' && asked !== `${what} ${px}`) { asked = `${what} ${px}`; marks.sharp = ''; }
    const mine = id, n = ++count, was = asked;
    let r: Response;
    try { r = await fetch(`/api/windows/live?id=${mine}&x=${what[0]}&y=${what[1]}&w=${what[2]}&h=${what[3]}&px=${px}&seen=${marks[kind]}`, { cache: 'no-store' }); } catch { return 'failed'; }
    if (r.status === 404) return 'gone';
    if (r.status === 409) return 'min';
    if (r.status === 501) return 'only-windows';
    if (r.status === 204) return 'same';
    if (!r.ok) return 'failed';
    const [w, h, mark] = (r.headers.get('X-Window') ?? '').split(',');
    const picture = await createImageBitmap(await r.blob()).catch(() => null);
    if (!picture) return 'failed';
    if (!alive || mine !== id || n < onscreen[kind]) { picture.close(); return 'same'; }
    onscreen[kind] = n;
    if (kind === 'base' || was === asked) marks[kind] = mark ?? '';
    if (kind === 'base') { base?.picture.close(); base = { picture, ...part }; } else { sharp?.picture.close(); sharp = { picture, ...part }; }
    if (+w && +h) real = { w: +w, h: +h };
    if (+w && +h && Math.abs(app - +w / +h) > .001) app = +w / +h;
    draw();
    return 'ok';
  }

  /** A video, or anything that keeps changing: then it is followed closely. What stays still is only looked at now and then. */
  let moving = false;
  async function follow() {
    let baseAt = 0, flying = 0, changes = 0, still = 0, hold = 0, landed = () => {};
    const wait = (ms: number) => new Promise<void>((go) => { const timer = setTimeout(go, ms); nudge = () => { clearTimeout(timer); go(); }; });
    const heard = (s: State | 'same') => {
      if (s === 'ok' || s === 'same') {
        tell('ok');
        if (s === 'ok') { changes++; still = 0; if (changes >= 3) moving = true; }
        else if (++still >= (moving ? 5 : 1)) { changes = 0; moving = false; }
        return;
      }
      if (s === 'gone') { app = 0; marks = { base: '', sharp: '' }; }
      moving = false; changes = 0; hold = Date.now() + 2500;
      tell(s);
    };
    while (alive) {
      if (!seen || document.hidden || following.resting || (following.full && !fast)) { moving = false; await wait(1000); continue; }
      if (hold > Date.now()) { await wait(hold - Date.now()); continue; }
      // The window's own shape comes with its first picture.
      if (!app) { baseAt = Date.now(); const s = await look('base', { x: 0, y: 0, w: 1, h: 1 }, 640); if (s === 'same') { await wait(200); continue; } if (s !== 'ok' || !app) { heard(s); continue; } }
      else if (!whole && Date.now() - baseAt > 6000) { baseAt = Date.now(); void look('base', { x: 0, y: 0, w: 1, h: 1 }, 640); }
      const finger = Date.now() - touched < 1200, close = moving || finger;
      if (flying >= (!close ? 1 : fast ? 3 : 2)) { await new Promise<void>((go) => { landed = go; setTimeout(go, 1000); }); continue; }
      const x = Math.max(0, now.x), y = Math.max(0, now.y), w = Math.min(1 - x, now.w), h = Math.min(1 - y, heightOf(now, shape, box));
      // In movement nobody counts the pixels, and lighter pictures arrive sooner; as soon as it stops it is sharp again.
      flying++;
      void look('sharp', { x, y, w, h }, Math.max(16, Math.min(moving ? (fast ? 1280 : 800) : fast ? 2000 : 1200, Math.round(w / now.w * width * ratio)))).then((s) => { flying--; if (alive) heard(s); landed(); });
      await wait(close ? (fast ? 33 : 50) : fast ? 100 : changes ? 150 : 1000);
    }
  }
  onMount(() => {
    const size = new ResizeObserver(() => { width = host.clientWidth; height = host.clientHeight; });
    size.observe(host);
    const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) nudge(); }, { threshold: .2 });
    sight.observe(host);
    void follow();
    return () => { alive = false; nudge(); size.disconnect(); sight.disconnect(); base?.picture.close(); sharp?.picture.close(); };
  });
  let shown = '';
  $effect(() => { if (id === shown) return; shown = id; marks = { base: '', sharp: '' }; asked = ''; app = 0; last = 'loading'; moving = false; nudge(); });

  // ---- The finger ----
  const fingers = new Map<number, { x: number; y: number }>();
  let from: { x: number; y: number; view: View; at: number } | null = null, pinch: { far: number; view: View; x: number; y: number } | null = null, moved = false, two = false;
  /** Which point of the window is there; null outside of it. */
  function pointAt(cx: number, cy: number): Point | null {
    const r = host.getBoundingClientRect(), x = now.x + (cx - r.left) / width * now.w, y = now.y + (cy - r.top) / height * heightOf(now, shape, box);
    return app && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y, left: cx - r.left, top: cy - r.top } : null;
  }
  function begin() {
    const [a, b] = [...fingers.values()], r = host.getBoundingClientRect();
    from = a ? { x: a.x, y: a.y, view: now, at: Date.now() } : null;
    pinch = a && b ? { far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), view: now, x: ((a.x + b.x) / 2 - r.left) / width, y: ((a.y + b.y) / 2 - r.top) / height } : null;
  }
  function down(e: PointerEvent) {
    if (still || e.button > 0) return;
    if (!fingers.size) moved = two = false;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { host.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    if (fingers.size > 1) two = true;
    begin();
  }
  function move(e: PointerEvent) {
    if (!fingers.has(e.pointerId) || !from) return;
    const was = fingers.get(e.pointerId)!;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...fingers.values()];
    if (pinch && b) {
      moved = true;
      const r = host.getBoundingClientRect(), mid = { x: ((a.x + b.x) / 2 - r.left) / width, y: ((a.y + b.y) / 2 - r.top) / height };
      const z = zoomView(pinch.view, Math.hypot(a.x - b.x, a.y - b.y) / pinch.far, pinch, shape, box);
      held = fitView({ ...z, x: z.x - (mid.x - pinch.x) * z.w, y: z.y - (mid.y - pinch.y) * heightOf(z, shape, box) }, shape, box);
    } else {
      const dx = a.x - from.x, dy = a.y - from.y;
      if (!moved && Math.hypot(dx, dy) < 8) return;
      if (ondrag) {
        // What it moved before it was a drag counts too. A finger left from a pinch is not one.
        const p = two ? null : pointAt(from.x, from.y), back = moved ? was : from;
        moved = true;
        if (p) ondrag(p, (a.x - back.x) / width * now.w * real.w, (a.y - back.y) / height * heightOf(now, shape, box) * real.h);
        touched = Date.now(); nudge();
        return;
      }
      moved = true;
      if (whole) return;
      held = fitView({ ...from.view, x: from.view.x - dx / width * from.view.w, y: from.view.y - dy / height * heightOf(from.view, shape, box) }, shape, box);
    }
    touched = Date.now();
    nudge();
  }
  function up(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return;
    const quick = from && Date.now() - from.at < 600;
    if (fingers.size) { begin(); return; }
    from = pinch = null;
    if (held) { const v = held; onview?.(isWhole(v, shape, box) ? null : v, shape, box); view = isWhole(v, shape, box) ? null : v; held = null; }
    else if (e.type === 'pointerup' && !moved && quick) {
      const p = ontouch && !two ? pointAt(e.clientX, e.clientY) : null;
      if (p) { touched = Date.now() + 600; nudge(); ontouch!(p); } else if (!ontouch) ontap?.();
    }
  }
  function wheel(e: WheelEvent) {
    if (still || !e.ctrlKey && !fast) return;
    e.preventDefault();
    const r = host.getBoundingClientRect(), v = zoomView(now, Math.exp(-e.deltaY / 400), { x: (e.clientX - r.left) / width, y: (e.clientY - r.top) / height }, shape, box);
    view = isWhole(v, shape, box) ? null : v; onview?.(view, shape, box); touched = Date.now();
  }
  /** At an edge of the window, a finger that goes on past it turns the page as anywhere else. */
  const past = $derived(still ? 'auto' : fast ? 'none' : whole ? 'pan-x pan-y' : [now.w >= 1 || now.x <= .001 ? 'pan-left' : '', now.w >= 1 || now.x + now.w >= .999 ? 'pan-right' : ''].filter(Boolean).join(' ').replace('pan-left pan-right', 'pan-x') || 'none');
  const listen = (node: HTMLElement) => {
    // Inside a stack, up and down would go to the next widget.
    const mine = (e: TouchEvent) => { if (!still && !whole) e.stopPropagation(); };
    node.addEventListener('touchstart', mine, { passive: true });
    node.addEventListener('wheel', wheel, { passive: false });
    return { destroy: () => { node.removeEventListener('touchstart', mine); node.removeEventListener('wheel', wheel); } };
  };
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="live" bind:this={host} use:listen role={still ? 'img' : 'button'} tabindex={still ? undefined : 0} aria-label={label} style:touch-action={past}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={(e) => { if (!still && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ontap?.(); } }}>
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .live { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; outline-offset: -2px; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
</style>
