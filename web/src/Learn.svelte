<script lang="ts">
  import Bolt from '@tabler/icons-svelte/icons/bolt';
  import Briefcase from '@tabler/icons-svelte/icons/briefcase';
  import Check from '@tabler/icons-svelte/icons/check';
  import Download from '@tabler/icons-svelte/icons/download';
  import Grid from '@tabler/icons-svelte/icons/layout-grid';
  import List from '@tabler/icons-svelte/icons/list-details';
  import Music from '@tabler/icons-svelte/icons/music';
  import Palette from '@tabler/icons-svelte/icons/palette';
  import Plug from '@tabler/icons-svelte/icons/plug';
  import Power from '@tabler/icons-svelte/icons/power';
  import Shield from '@tabler/icons-svelte/icons/shield-lock';
  import Star from '@tabler/icons-svelte/icons/star';
  import Sparkles from '@tabler/icons-svelte/icons/sparkles';
  import { onMount, tick } from 'svelte';
  import { chapters, essential, lessonsSince, type Lesson, type Move, type Words } from './lessons.ts';
  import type { Practice } from './practice.ts';

  /**
   * The tutorial: the real panel above, with an invented PC, and under it a guide that asks for one thing at a time. What is asked for lights
   * up and is the only thing that answers; "Show me" does it with a finger of its own. It lives outside <body>, which it makes shorter:
   * whatever the panel opens, windows included, stays above the guide.
   */
  interface Props { p: Practice; /** The version there was before; '' for someone new. */ had: string; /** Opened by the app itself, not asked for again. */ first: boolean; /** By itself, also in a browser: the essentials first; asked for, the topics. */ fresh: boolean; leave: (to: 'panel' | 'begin' | 'finder' | 'connect' | 'edit') => void }
  let { p, had, first, fresh, leave }: Props = $props();
  // svelte-ignore state_referenced_locally
  const es = p.lang === 'es', w = (x: Words) => x[es ? 0 : 1];
  const icons = { plug: Plug, grid: Grid, music: Music, work: Briefcase, ai: Sparkles, palette: Palette, shield: Shield };
  // svelte-ignore state_referenced_locally
  const every = lessonsSince(had, !!p.app);
  /** Who updates gets what is new, one after another. Someone new, eight steps; the rest waits by topics, and whoever comes back starts there. */
  const steps = essential.flatMap(([id, name]) => { const l = every.find((x) => x.id === id); return l ? [{ l, name }] : []; });
  // svelte-ignore state_referenced_locally
  let lessons = $state.raw<Lesson[]>(had ? every : steps.map((x) => x.l)), topic = $state(-1), topics = $state(!had && !fresh), learned = $state.raw(p.seen.list());
  const parts = $derived(chapters.map((c, i) => { const list = every.filter((l) => l.chapter === i); return { ...c, i, list, left: list.filter((l) => !learned.includes(l.id)).length }; }).filter((c) => c.list.length));

  let at = $state(-1), step = $state(0), done = $state(false), listing = $state(false), busy = $state(false), showing = $state(false), nudged = $state(0);
  let ring = $state.raw<{ x: number; y: number; w: number; h: number } | null>(null), finger = $state.raw<{ x: number; y: number; down: boolean; slow: number } | null>(null);
  let guide = $state<HTMLElement>(), tall = $state(0);
  const lesson = $derived(lessons[at]), move = $derived<Move | undefined>(lesson?.moves[step]), over = $derived(at >= lessons.length), part = $derived(lesson && parts.find((c) => c.i === lesson.chapter));
  const cover = $derived(at < 0 || over || listing);
  const html = document.documentElement, pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // ---- Room for the guide ----
  // It only grows, so the panel does not move with every sentence; turning the screen starts again.
  let wide = $state(innerWidth);
  $effect(() => { if (tall) html.style.setProperty('--guide', `${tall}px`); dispatchEvent(new Event('resize')); });
  let least = $state(0);
  $effect(() => { if (cover) least = 0; else if (tall > least) least = tall; });
  function turned() { if (window.innerWidth !== wide) { wide = window.innerWidth; least = 0; } }

  // ---- What is asked for ----
  /** The widget is there but not that part of it: too small a screen for its size. It is only shown then. */
  let far = $state(false);
  const looking = $derived(move?.how === 'look' || far);
  let run = 0, from = '', lost = 0, target: HTMLElement | null = null;
  const box = () => document.body.getBoundingClientRect();
  function seen(el: HTMLElement): boolean {
    const r = el.getBoundingClientRect(), b = box(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!r.width || !r.height || x < 0 || x > b.width || y < 0 || y > b.height) return false;
    const hit = document.elementsFromPoint(x, y).find((e) => document.body.contains(e));
    return !!hit && (el.contains(hit) || hit.contains(el));
  }
  function look() {
    if (!move || done || busy || cover) { ring = null; target = null; return; }
    const all = [...document.body.querySelectorAll<HTMLElement>(move.at)], el = (target && all.includes(target) && seen(target) ? target : all.find(seen)) ?? null;
    if (!el && lost > 40) {
      const near = [...document.body.querySelectorAll<HTMLElement>(/^\.pager \.cell\[[^\]]+\]/.exec(move.at)?.[0] ?? 'nothing')].find(seen);
      if (near) { far = true; target = near; const r = near.getBoundingClientRect(); ring = { x: r.left, y: r.top, w: r.width, h: r.height }; return; }
    }
    if (!el) {
      target = null; ring = null;
      // Further along a list, or on the next screen of its page.
      if (++lost % 25 === 8) all.find((x) => x.offsetWidth)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      return;
    }
    lost = 0; far = false; target = el;
    const r = move.part?.(el, p) ?? el.getBoundingClientRect(), b = box(), m = 4;
    const x = Math.max(3, r.left - m), y = Math.max(3, r.top - m), next = { x, y, w: Math.min(b.width - 3, r.right + m) - x, h: Math.min(b.height - 3, r.bottom + m) - y };
    if (!ring || Math.abs(ring.x - next.x) + Math.abs(ring.y - next.y) + Math.abs(ring.w - next.w) + Math.abs(ring.h - next.h) > .5) ring = next;
  }
  function begin() { from = move?.watch?.() ?? ''; lost = 0; far = false; target = null; }
  /** This one is done: the next one, or what it was for. */
  function next() {
    if (!lesson || done || busy) return;
    if (step + 1 < lesson.moves.length) { step++; begin(); return; }
    done = true; ring = null;
    p.seen.add(lesson.id); learned = p.seen.list();
  }
  function check() {
    if (!move || done || busy || cover) return;
    if (move.done ? move.done(p) : move.watch ? move.watch() !== from : false) next();
  }

  // ---- Only what is asked for answers ----
  const inGuide = (e: Event) => e.composedPath().includes(guide!) || (e.target as HTMLElement).closest?.('.learn');
  function allowed(e: Event): boolean {
    if (done || busy) return !busy || showing;
    const el = e.target as HTMLElement;
    if (!move || move.how === 'look' || !el.closest?.(move.at)) return false;
    // A short touch where a long one is asked for would open something else.
    return !((move.how === 'swipe' || move.how === 'hold' || move.how === 'middle' || move.how === 'order') && e.type === 'click');
  }
  function gate(e: Event) {
    if (inGuide(e) || cover && !document.body.contains(e.target as Node)) return;
    if (!cover && allowed(e)) {
      if (e.type === 'click' && move && !done && move.how !== 'order' && !move.done && !move.watch && move.how !== 'slide') { const mine = run; setTimeout(() => { if (mine === run) next(); }, 120); }
      return;
    }
    e.stopImmediatePropagation();
    if (e.type === 'click') { e.preventDefault(); nudged++; }
  }
  const slid = (e: Event) => { if (move?.how === 'slide' && !done && (e.target as HTMLElement).closest?.(move.at)) next(); };

  // ---- Going from one to another ----
  let closing = false;
  const escape = () => { closing = true; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); closing = false; };
  /** Everything that was opened, closed. */
  async function clear() {
    dispatchEvent(new CustomEvent('config-open', { detail: '' }));
    await tick();
    for (let i = 0; i < 12 && document.body.querySelector('[aria-modal="true"]'); i++) { escape(); await pause(30); }
    for (const x of document.body.querySelectorAll<HTMLElement>('.notice .x')) x.click();
    // Looking for something further along may have moved the page itself, which nobody could put back.
    scrollTo(0, 0); document.body.scrollTop = 0;
  }
  /** A topic from the first of it not seen yet; the eight steps from the start. */
  function begins(i: number) {
    topic = i; topics = false;
    lessons = i < 0 ? steps.map((x) => x.l) : parts.find((c) => c.i === i)!.list;
    void go(i < 0 ? 0 : Math.max(0, lessons.findIndex((l) => !learned.includes(l.id))));
  }
  /** What comes after: at the end of a topic, all of them again. */
  function onward() { if (topic >= 0 && at + 1 >= lessons.length) { topics = true; void go(-1); } else void go(at + 1); }
  const pending = $derived(parts.find((c) => c.left));
  async function go(to: number) {
    const mine = ++run;
    listing = false; finger = null; showing = false; busy = true; done = false; step = 0; nudged = 0; at = Math.max(-1, Math.min(lessons.length, to));
    await clear();
    if (mine !== run) return;
    const l = lessons[at];
    // The practice call lasts what its lesson does.
    p.state.call = false;
    p.wear(null);
    if (l) {
      for (let i = 0; i < 80 && !document.body.querySelector('.pager article.cell'); i++) await pause(50);
      if (l.page && mine === run) {
        p.have(l.page); await tick();
        dispatchEvent(new CustomEvent('goto', { detail: l.page }));
        for (let i = 0; i < 40 && html.dataset.page !== l.page; i++) await pause(50);
        // The sections turn on their way there: what is asked for is pointed at once they stop.
        const pager = () => document.body.querySelector('.pager')?.scrollLeft;
        for (let i = 0, was = pager(), still = 0; i < 40 && still < 3; i++) { await pause(80); const now = pager(); still = now === was ? still + 1 : 0; was = now; }
      }
      if (mine !== run) return;
      l.open?.(p);
      await pause(l.open ? 260 : 0);
    }
    if (mine !== run) return;
    busy = false; begin();
  }
  const skip = () => leave(first ? 'begin' : 'panel');

  // ---- "Show me": the same touches a finger would make ----
  function send(el: Element, type: string, x: number, y: number) { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); }
  async function show() {
    const m = move, mine = run;
    if (!m || showing) return;
    if (looking) { next(); return; }
    for (let i = 0; i < 30 && !target; i++) await pause(50);
    // Meanwhile it was seen that it does not fit on this screen.
    if (looking) { next(); return; }
    const el = target, r = ring;
    // Never a dead end: if it is not there, it counts as done.
    if (!el || !r) { next(); return; }
    showing = true;
    let x = r.x + r.w / 2, y = r.y + r.h / 2;
    const b = box(), slide = el instanceof HTMLInputElement, knob = el.role === 'slider';
    if (slide) x = r.x + r.w * .3;
    // A carousel inside a widget goes with the finger itself; a whole screen only has to scroll.
    const wheel = m.how === 'swipe' && el.classList.contains('wheel-of');
    if (m.how === 'swipe') x = wheel ? r.x + r.w * .8 : b.width * .75;
    finger = { x: b.width / 2, y: b.height - 10, down: false, slow: 0 };
    await pause(30); finger = { x, y, down: false, slow: 380 }; await pause(420);
    if (mine !== run) return;
    finger = { x, y, down: true, slow: 60 };
    const on = document.elementsFromPoint(x, y).find((e) => el.contains(e)) ?? el;
    if (wheel) {
      send(on, 'pointerdown', x, y);
      const tx = r.x + r.w * .2; finger = { x: tx, y, down: true, slow: 420 };
      for (let i = 1; i <= 10; i++) { send(on, 'pointermove', x + (tx - x) * i / 10, y); await pause(38); }
      send(on, 'pointerup', tx, y);
    } else if (m.how === 'swipe') {
      finger = { x: b.width * .25, y, down: true, slow: 380 };
      el.scrollBy({ left: el.querySelector<HTMLElement>(':scope > .card')?.offsetWidth ?? el.clientWidth, behavior: 'smooth' });
      await pause(450);
    } else if (slide) {
      const input = el as HTMLInputElement, was = Number(input.value), end = was > 55 ? 25 : 85;
      finger = { x: r.x + r.w * end / 100, y, down: true, slow: 380 };
      for (let i = 1; i <= 8; i++) { input.value = String(Math.round(was + (end - was) * i / 8)); input.dispatchEvent(new Event('input', { bubbles: true })); await pause(45); }
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (knob) {
      // Round the edge, from the left to the top.
      const q = el.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, far = q.width * .42, point = (a: number) => [cx + far * Math.cos(a), cy + far * Math.sin(a)] as const;
      const less = Number(el.ariaValueNow) > 55, from = less ? -Math.PI / 6 : -Math.PI, to = less ? -Math.PI * 5 / 6 : -Math.PI / 3;
      [x, y] = point(from); finger = { x, y, down: true, slow: 200 }; await pause(230); send(el, 'pointerdown', x, y);
      for (let i = 1; i <= 16; i++) { [x, y] = point(from + (to - from) * i / 16); finger = { x, y, down: true, slow: 40 }; send(el, 'pointermove', x, y); await pause(45); }
      send(el, 'pointerup', x, y);
    } else {
      send(on, 'pointerdown', x, y);
      if (m.how === 'bin' || m.how === 'middle' || m.how === 'order') {
        await pause(420);
        const tx = m.how === 'order' ? Math.min(b.width - 20, x + 100) : b.width / 2, ty = m.how === 'order' ? y : m.how === 'middle' ? innerHeight * .42 : b.height - 30;
        finger = { x: tx, y: ty, down: true, slow: 520 };
        for (let i = 1; i <= 14; i++) { send(on, 'pointermove', x + (tx - x) * i / 14, y + (ty - y) * i / 14); await pause(38); }
        await pause(160); send(on.isConnected ? on : document.body, 'pointerup', tx, ty);
      } else if (m.how === 'hold') { await pause(1050); send(on.isConnected ? on : document.body, 'pointerup', x, y); }
      else { await pause(110); send(on.isConnected ? on : document.body, 'pointerup', x, y); await pause(20); if (on.isConnected) on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, detail: 1 })); }
    }
    await pause(260);
    if (mine === run) { finger = null; showing = false; }
  }

  function back(e: Event) { if (closing) return; e.stopImmediatePropagation(); e.preventDefault(); if (listing) listing = false; else if (at > 0 || (at === 0 && topic < 0)) void go(at - 1); else if (at === 0) { topics = true; void go(-1); } else if (topics && fresh) topics = false; }
  onMount(() => {
    let frame = 0, last = 0;
    const loop = (t: number) => { if (t - last > 30) { last = t; look(); check(); } frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
    const kinds = ['pointerdown', 'mousedown', 'touchstart', 'click', 'contextmenu'], key = (e: KeyboardEvent) => { if (e.key === 'Escape') back(e); };
    for (const k of kinds) addEventListener(k, gate, { capture: true, passive: false });
    addEventListener('change', slid, true); addEventListener('keydown', key, true); addEventListener('phonedeck-menu', back, true); addEventListener('resize', turned);
    // One place to go to and nothing else to choose: straight to it.
    return () => { cancelAnimationFrame(frame); for (const k of kinds) removeEventListener(k, gate, true); removeEventListener('change', slid, true); removeEventListener('keydown', key, true); removeEventListener('phonedeck-menu', back, true); removeEventListener('resize', turned); };
  });
  $effect(() => { html.classList.toggle('swiping', move?.how === 'swipe' || done); });

  const told = $derived(at < 0 ? { small: '', title: had ? w(['Lo nuevo de esta versión', 'What is new in this version']) : topics ? w(['Aprende usándola', 'Learn by using it']) : w(['Aprende usándola', 'Learn by using it']), text: w(['Es un panel de práctica: nada de lo que toques cambia tu PC ni tu diseño.', 'This is a practice panel: nothing you touch changes your PC or your design.']) }
    : over ? { small: '', title: w(['Ya sabes usarla', 'You know how to use it']), text: w(['Puedes repetir el tutorial desde Ajustes cuando quieras.', 'You can repeat the tutorial from Settings whenever you like.']) }
    : { small: had ? `${w(part!.name)} · ${at + 1}/${lessons.length}` : `${topic < 0 ? w(['Lo esencial', 'The essentials']) : w(part!.name)} · ${at + 1}/${lessons.length}`, title: done ? w(['¡Eso es!', 'That’s it!']) : w(lesson.title), text: w(done ? lesson.ok : move!.say) });
</script>

<div class="learn">
  {#if cover}
    <div class="sheet-of">
      {#if at < 0 && !listing && !topics}<h1>{had ? `Phone Deck ${__VERSION__.replace(/\.0$/, '')}` : w(['Aprende lo esencial', 'Learn the essentials'])}</h1><p>{had ? w(['Esto es lo que se agregó. Tardas un momento en probarlo.', 'This is what was added. It takes a moment to try.']) : w([`${steps.length} pasos cortos. El resto queda por temas para cuando quieras.`, `${steps.length} short steps. The rest waits by topics for whenever you like.`])}</p>{/if}
      {#if over && !listing}
        <h1>{w(['Listo', 'Ready'])}</h1>
        <div class="choices ends">
          {#if first}<button class="main" onclick={() => leave(had ? 'begin' : 'connect')}><Plug size="1.7em" /><b>{w(had ? ['Continuar', 'Continue'] : ['Conectar mi PC', 'Connect my PC'])}</b></button>{#if !had}<button onclick={() => leave('edit')}><Palette size="1.7em" /><b>{w(['Editar mi panel sin PC', 'Edit my panel without a PC'])}</b></button>{/if}
          {:else}<button class="main" onclick={() => leave('panel')}><Grid size="1.7em" /><b>{w(['Ir a mi panel', 'Go to my panel'])}</b></button>{/if}
          {#if !had}<button data-more onclick={() => { topics = true; void go(-1); }}><List size="1.7em" /><b>{w(['Tutorial por temas', 'Tutorial by topics'])}</b></button>{/if}
        </div>
      {:else if had}
        <ul>{#each lessons as l, i (l.id)}<li><button onclick={() => go(i)}><Bolt size="1.2em" />{w(l.title)}</button></li>{/each}</ul>
      {:else if topics || listing}
        <h1>{w(['Tutorial por temas', 'Tutorial by topics'])}</h1><p>{w([`${every.filter((l) => learned.includes(l.id)).length} de ${every.length} vistas`, `${every.filter((l) => learned.includes(l.id)).length} of ${every.length} seen`])}</p>
        <div class="choices topics"><button data-topic="-1" aria-current={listing && topic < 0 ? 'step' : undefined} onclick={() => begins(-1)}><Star size="1.5em" /><span><b>{w(['Lo esencial', 'The essentials'])}</b><small>{w([`${steps.length} pasos`, `${steps.length} steps`])}</small></span></button>
          {#each parts as c (c.i)}{@const Icon = icons[c.icon]}<button data-topic={c.i} aria-current={listing && topic === c.i ? 'step' : undefined} onclick={() => begins(c.i)}><Icon size="1.5em" /><span><b>{w(c.name)}</b><small class:all={!c.left}>{c.left ? w([`${c.left} por ver`, `${c.left} to see`]) : w(['Todo visto', 'All seen'])}</small></span></button>{/each}</div>
      {:else}
        <ol class="steps">{#each steps as x, i (x.l.id)}<li><button onclick={() => { topic = -1; void go(i); }}><i>{i + 1}</i>{w(x.name)}</button></li>{/each}</ol>
      {/if}
    </div>
  {:else if lesson?.card && !busy && !done}
    <div class="sheet-of dim"><div class="learn-card">
      {#if lesson.card === 'wake'}<i></i><span><b>{w(['MI-PC', 'MY-PC'])}</b><small>{w(['Apagada', 'Off'])}</small></span><button><Power size="1.2em" />{w(['Encender', 'Turn on'])}</button>
      {:else}<Download size="1.6em" /><span><b>{w(['Hay una versión nueva', 'There is a new version'])}</b><small>{w(['Con la lista de lo que cambia', 'With the list of what changes'])}</small></span><button>{w(['Actualizar', 'Update'])}</button>{/if}
    </div></div>
  {/if}
  {#if ring}{#key nudged}<div class="ring" class:nudge={nudged > 0} style="left:{ring.x}px;top:{ring.y}px;width:{ring.w}px;height:{ring.h}px"></div>{/key}{/if}
  {#if finger}<div class="finger" class:down={finger.down} style="transform:translate({finger.x}px,{finger.y}px);transition-duration:{finger.slow}ms"></div>{/if}

  <div class="guide" class:done bind:this={guide} bind:offsetHeight={tall} style:min-height="{least}px" role="region" aria-label={w(['Tutorial', 'Tutorial'])}>
    <span class="line" aria-hidden="true"><i style:width="{Math.max(0, Math.min(1, (at + (done ? 1 : 0)) / lessons.length)) * 100}%"></i></span>
    {#if at >= 0 && !over}<button class="round" aria-label={w(['Capítulos', 'Chapters'])} aria-pressed={listing} onclick={() => (listing = !listing)}>{#if done && !listing}<Check size="1.5em" stroke={3} />{:else}<List size="1.4em" />{/if}</button>{/if}
    <div class="words" aria-live="polite" aria-atomic="true">{#if told.small}<small>{told.small}</small>{/if}<b>{told.title}</b><span>{told.text}</span></div>
    {#if !over}<div class="acts">
      <button class="skip" onclick={skip}>{w(!fresh ? ['Salir', 'Leave'] : at < 0 ? ['Saltar', 'Skip'] : ['Saltar todo', 'Skip all'])}</button>
      {#if at < 0 && topics}<button class="go" disabled={!pending} onclick={() => pending && begins(pending.i)}>{w(['Seguir', 'Continue'])}</button>
      {:else if at < 0}{#if !had}<button data-topics onclick={() => (topics = true)}>{w(['Ver todos los temas', 'See every topic'])}</button>{/if}<button class="go" onclick={() => go(0)}>{w(['Empezar', 'Start'])}</button>
      {:else if done || listing}<button class="go" onclick={() => { if (listing) listing = false; else onward(); }}>{w(['Seguir', 'Continue'])}</button>
      {:else}<button class="go" class:calm={!looking} disabled={busy || showing} onclick={show}>{w(looking ? ['Entendido', 'Got it'] : ['Muéstrame', 'Show me'])}</button>{/if}
    </div>{/if}
  </div>
</div>

<style>
  :global(html.learning) { overflow: hidden; }
  /* A moved body is what fixed things inside it are placed against. */
  :global(html.learning body) { position: relative; height: calc(100dvh - var(--guide, 72px)); min-height: 0; overflow: hidden; transform: translate(0); }
  :global(html.learning .panel) { height: 100% !important; padding-bottom: 0 !important; }
  :global(html.learning #app) { height: 100%; }
  :global(html.learning:not(.swiping) .pager) { overflow-x: hidden !important; }
  /* A short screen gives part of itself to the guide: what is above gets smaller, not the guide. */
  @media (max-height: 430px) { :global(html.learning) { --scale: .86 !important; } }
  .learn { font-size: 16px; color: var(--text); font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; line-height: 1.35; }
  .guide { position: fixed; z-index: 200; left: 0; right: 0; bottom: 0; box-sizing: border-box; display: flex; align-items: center; gap: 12px; background: linear-gradient(var(--card), var(--card)), var(--bg); box-shadow: 0 -1px 0 var(--line);
    padding: 9px max(12px, env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); }
  .line { position: absolute; left: 0; right: 0; top: 0; height: 3px; background: color-mix(in srgb, var(--text) 14%, transparent); }
  .line i { display: block; height: 100%; background: var(--accent); transition: width .25s; }
  .words { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; line-height: 1.28; }
  .words b { font-size: 1.02em; font-weight: 650; } .words small { order: 1; color: var(--muted); font-size: .78em; } .words span { order: 2; flex-basis: 100%; font-size: .92em; }
  button { font: inherit; color: inherit; border: 0; }
  .acts { flex: none; display: flex; gap: 8px; }
  .acts button { min-height: 44px; padding: 6px 16px; border-radius: var(--pill); font-size: .92em; font-weight: 600; white-space: nowrap; background: none; }
  .acts .go:disabled { opacity: .55; }
  .acts .skip { color: var(--muted); }
  .acts .go { background: var(--accent); color: var(--on-accent); }
  .acts .calm { background: color-mix(in srgb, var(--text) 14%, transparent); color: var(--text); }
  .round { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--accent); }
  .done .round { background: var(--ok); color: #06281a; }
  .sheet-of { position: fixed; z-index: 190; left: 0; right: 0; top: 0; bottom: var(--guide, 72px); box-sizing: border-box; overflow-y: auto; background: var(--backdrop, var(--bg)); display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px max(16px, env(safe-area-inset-right)) 16px max(16px, env(safe-area-inset-left)); text-align: center; }
  .sheet-of > :global(:first-child) { margin-top: auto; } .sheet-of > :last-child { margin-bottom: auto; }
  .sheet-of.dim { background: rgb(0 0 0 / .6); }
  h1 { margin: 0; font-size: 1.5em; font-weight: 650; }
  p { margin: 0 0 4px; max-width: 38em; color: var(--muted); line-height: 1.4; }
  .choices { width: 100%; max-width: 46em; display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5em, 1fr)); gap: 8px; }
  .choices.topics { grid-template-columns: repeat(auto-fit, minmax(12.5em, 1fr)); } .choices span { min-width: 0; display: flex; flex-direction: column; line-height: 1.25; } .choices small { color: var(--accent); font-size: .8em; } .choices small.all { color: var(--muted); }
  .steps li { display: grid; } .steps { margin: 0; padding: 0; list-style: none; width: 100%; max-width: 46em; display: grid; grid-auto-rows: 1fr; grid-template-columns: repeat(auto-fit, minmax(10.5em, 1fr)); gap: 8px; }
  .steps i { flex: none; width: 1.7em; height: 1.7em; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--accent); font-style: normal; font-size: .85em; }
  .choices.ends { max-width: 30em; grid-template-columns: repeat(auto-fit, minmax(12em, 1fr)); }
  .choices button { min-height: 58px; display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-radius: calc(14px * var(--round)); background: linear-gradient(var(--card), var(--card)), var(--bg); text-align: left; }
  .choices button b { font-weight: 600; font-size: .95em; } .choices button > :global(svg) { flex: none; color: var(--accent); }
  .choices button[aria-current] { box-shadow: inset 0 0 0 2px var(--accent); }
  .choices .main { background: var(--accent); color: var(--on-accent); } .choices .main > :global(svg) { color: inherit; }
  ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(14em, 1fr)); gap: 8px; width: 100%; max-width: 40em; }
  li button { width: 100%; min-height: 48px; display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-radius: calc(14px * var(--round)); background: linear-gradient(var(--card), var(--card)), var(--bg); text-align: left; font-weight: 600; }
  li button > :global(svg) { flex: none; color: var(--accent); }
  .learn-card { display: flex; align-items: center; gap: 14px; width: min(28em, 100%); box-sizing: border-box; padding: 16px; border-radius: calc(16px * var(--round)); background: linear-gradient(var(--card), var(--card)), var(--bg); border: 1px solid var(--line); text-align: left; }
  .learn-card i { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--muted); } .learn-card > :global(svg) { flex: none; color: var(--accent); }
  .learn-card span { flex: 1; min-width: 0; display: flex; flex-direction: column; } .learn-card small { color: var(--muted); }
  .learn-card button { flex: none; min-height: 44px; display: flex; align-items: center; gap: 8px; padding: 6px 18px; border-radius: var(--pill); background: var(--accent); color: var(--on-accent); font-weight: 600; box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 45%, transparent); }
  .ring { position: fixed; z-index: 180; box-sizing: border-box; pointer-events: none; border: 3px solid var(--accent); border-radius: calc(14px * var(--round)); animation: call 1.3s ease-in-out infinite; }
  .ring.nudge { animation: nudge .35s, call 1.3s .35s ease-in-out infinite; }
  @keyframes call { 50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 38%, transparent); } }
  @keyframes nudge { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
  .finger { position: fixed; z-index: 185; left: -17px; top: -17px; width: 34px; height: 34px; border-radius: 50%; pointer-events: none; background: rgb(255 255 255 / .55); border: 2px solid #fff; box-sizing: border-box; box-shadow: 0 2px 10px rgb(0 0 0 / .5); transition-property: transform; transition-timing-function: ease-in-out; }
  .finger.down { background: color-mix(in srgb, var(--accent) 75%, transparent); }
  @media (max-width: 34em) {
    .guide { flex-wrap: wrap; } .acts { flex-basis: 100%; flex-wrap: wrap; justify-content: space-between; }
  }
  @media (prefers-reduced-motion: reduce) { .ring, .ring.nudge { animation: none; } }
</style>
