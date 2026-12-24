import { tick } from 'svelte';
import { hideBin, overBin, showBin } from './bin.svelte.ts';
import { tap } from './signal.ts';

/**
 * Drag to put things in order, like the icons of a phone. The items are the children of `node` that carry `data-sort` with their id.
 * The one held follows the finger and the others slide to make room. With a mouse, dragging starts once the pointer has moved
 * a little, so a plain click still works; a finger holds it for a moment first, so a list still scrolls.
 */
export interface SortOptions {
  /** Moves `from` to where `to` is. Called while dragging, so the list changes under the finger. */
  move: (from: string, to: string) => void;
  /** Called once when an item is let go after it moved. */
  done?: () => void;
  /** Takes it out: it was let go over the bin, or Delete was pressed on it. Without this there is no bin. */
  drop?: (id: string) => void;
  /** Whether this one can go. */
  drops?: (id: string) => boolean;
  /** Somewhere else to leave it: anything on the page that carries `data-into`. `over` is told where it is, '' for nowhere. */
  into?: { over: (to: string) => void; drop: (id: string, to: string) => void;
    /** Held there a moment: this list becomes that one, with the item in it, and it goes on to its place. False when it cannot. */ open?: (id: string, to: string) => boolean };
  /** The drag was broken off: everything as it was. */
  stop?: () => void;
  /** A finger moves it at once if nothing here scrolls. */
  touch?: boolean;
  off?: boolean;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** A picture of `el` that can go anywhere on the page, with the look it has where it is. */
function pictureOf(el: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  const dress = (from: Element, to: Element) => {
    const css = getComputedStyle(from), style = (to as HTMLElement).style;
    for (const name of css) style.setProperty(name, css.getPropertyValue(name));
    style.animation = style.transition = 'none';
    if (from !== el && from instanceof HTMLElement) style.transform = 'none';
    [...from.children].forEach((x, i) => dress(x, to.children[i]));
  };
  dress(el, copy);
  copy.removeAttribute('data-sort');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  const r = el.getBoundingClientRect();
  Object.assign(copy.style, { position: 'fixed', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0', boxSizing: 'border-box', width: `${r.width}px`, height: `${r.height}px`, zIndex: '60', pointerEvents: 'none', opacity: '1', outline: 'none', filter: 'drop-shadow(0 10px 18px rgb(0 0 0 / .45))' });
  document.body.append(copy);
  return copy;
}
/** Where an item belongs, whatever it is doing on its way there. */
function spot(el: HTMLElement) {
  const r = el.getBoundingClientRect(), css = getComputedStyle(el).transform, m = css === 'none' ? null : new DOMMatrix(css);
  return { left: r.left - (m?.e ?? 0), top: r.top - (m?.f ?? 0), width: r.width, height: r.height, right: r.right - (m?.e ?? 0), bottom: r.bottom - (m?.f ?? 0) };
}
/** What slides here, sideways or down; not the page itself. */
function slider(node: HTMLElement): { el: HTMLElement; x: boolean } | null {
  for (let el: HTMLElement | null = node; el && el !== document.body; el = el.parentElement) {
    const css = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(css.overflowX)) return { el, x: true };
    if (el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(css.overflowY)) return { el, x: false };
  }
  return null;
}

export function sortable(node: HTMLElement, options: SortOptions) {
  let o = options;
  let held: { id: string; sx: number; sy: number; x: number; y: number; gx: number; gy: number; quick: boolean; moving: boolean; pointer: number; mouse: boolean } | null = null;
  let ghost: HTMLElement | null = null, slides: ReturnType<typeof slider> = null;
  let timer: ReturnType<typeof setTimeout> | undefined, waits: ReturnType<typeof setTimeout> | undefined, frame = 0, placedAt = 0, moved = false, near = false, target = '';
  const going = new WeakMap<Element, Animation>();

  const items = () => [...node.querySelectorAll<HTMLElement>('[data-sort]')];
  const itemOf = (id: string) => node.querySelector<HTMLElement>(`[data-sort="${CSS.escape(id)}"]`);
  const canDrop = (id: string) => !!o.drop && (o.drops?.(id) ?? true);
  /** Does something to the list, and everyone goes from where they were seen to their new place. */
  async function slide(what: () => void) {
    const was = new Map(items().map((x) => [x.dataset.sort!, x.getBoundingClientRect()]));
    what();
    await tick();
    if (held && ghost) mark(true);
    if (calm()) return;
    for (const el of items()) {
      const from = was.get(el.dataset.sort!);
      if (!from || el.dataset.sort === held?.id) continue;
      going.get(el)?.cancel();
      const to = el.getBoundingClientRect(), dx = from.left - to.left, dy = from.top - to.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) going.set(el, el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' }));
    }
  }
  function mark(on: boolean) {
    for (const x of node.querySelectorAll<HTMLElement>('.held')) { x.classList.remove('held'); x.style.opacity = ''; }
    const el = on && held && itemOf(held.id);
    if (el) { el.classList.add('held'); el.style.opacity = '.28'; }
  }
  const draw = () => { if (ghost && held) ghost.style.transform = `translate(${held.x - held.gx}px, ${held.y - held.gy}px) scale(${near || target ? .6 : 1.1})`; };

  function lift() {
    clearTimeout(timer);
    const el = held && itemOf(held.id);
    if (!held || !el) { held = null; return; }
    held.moving = true; moved = near = false; target = '';
    slides = slider(node);
    ghost = pictureOf(el);
    ghost.style.transformOrigin = `${held.gx}px ${held.gy}px`;
    node.classList.add('sorting');
    mark(true);
    draw();
    try { node.setPointerCapture(held.pointer); } catch { /* already lifted */ }
    if (canDrop(held.id)) showBin();
    tap();
    frame = requestAnimationFrame(step);
  }
  /** At an edge the list goes on by itself. */
  function step() {
    if (!held?.moving) return;
    if (slides && !near) {
      const r = slides.el.getBoundingClientRect(), [at, from, to] = slides.x ? [held.x, r.left, r.right] : [held.y, r.top, r.bottom], edge = Math.min(44, (to - from) / 4);
      const across = slides.x ? held.y > r.top - 40 && held.y < r.bottom + 40 : held.x > r.left && held.x < r.right;
      const push = !across ? 0 : at < from + edge ? (at - from - edge) / edge : at > to - edge ? (at - to + edge) / edge : 0;
      if (push) slides.el.scrollBy({ [slides.x ? 'left' : 'top']: Math.max(-1, Math.min(1, push)) * 8, behavior: 'instant' });
    }
    settle();
    frame = requestAnimationFrame(step);
  }
  /** Into the other list without letting go. */
  function enter() {
    const to = target, id = held?.id;
    if (!id || !to || !held?.moving) return;
    let went = false;
    target = '';
    void slide(() => { went = o.into!.open!(id, to); }).then(() => { if (held) { slides = slider(node); draw(); } });
    if (!went) { target = to; return; }
    o.into!.over('');
    placedAt = Date.now() + 160; moved = true;
    tap();
  }
  function settle() {
    if (!held || near || target || Date.now() - placedAt < 90) return;
    const list = items().map((el) => ({ id: el.dataset.sort!, r: spot(el) })), i = list.findIndex((x) => x.id === held!.id);
    if (i < 0) return;
    const { x, y } = held, own = list[i].r;
    // A little above or below still counts: a finger is not that straight.
    const j = list.findIndex(({ r }) => x > r.left && x < r.right && y > r.top && y < r.bottom);
    const to = j >= 0 ? j : list.findIndex(({ r }) => x > r.left && x < r.right && y > r.top - 26 && y < r.bottom + 26);
    if (to < 0 || to === i) return;
    const r = list[to].r;
    // Beside one that is wider, not before it would end up under the finger; if not, they would swap for ever.
    if (Math.abs(r.top - own.top) < own.height / 2 && (to > i ? x < r.right - own.width : x > r.left + own.width)) return;
    placedAt = Date.now(); moved = true;
    const id = held.id, other = list[to].id;
    void slide(() => o.move(id, other));
    tap();
  }

  function down(e: PointerEvent) {
    if (o.off || e.button > 0 || held) return;
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-sort]');
    if (!item || !node.contains(item)) return;
    const r = item.getBoundingClientRect(), mouse = e.pointerType === 'mouse', quick = mouse || (!!o.touch && !slider(node));
    held = { id: item.dataset.sort!, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, quick, moving: false, pointer: e.pointerId, mouse };
    if (!mouse) ownTouch(e, () => !!held && (held.moving || held.quick));
    if (!quick) timer = setTimeout(lift, 260);
  }
  function move(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    if (!held.moving) {
      if (Math.hypot(e.clientX - held.sx, e.clientY - held.sy) < (held.quick ? 6 : 9)) return;
      // A finger that moves at once slides the list.
      if (!held.quick) { clearTimeout(timer); held = null; return; }
      lift();
      if (!held) return;
    }
    e.preventDefault();
    held.x = e.clientX; held.y = e.clientY;
    near = overBin(held.x, held.y);
    if (o.into) {
      const to = near ? '' : (document.elementFromPoint(held.x, held.y) as HTMLElement | null)?.closest<HTMLElement>('[data-into]')?.dataset.into ?? '';
      if (to !== target) { target = to; o.into.over(to); clearTimeout(waits); if (to) { tap(); if (o.into.open) waits = setTimeout(enter, 550); } }
    }
    draw();
    settle();
  }
  function up(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    clearTimeout(timer); clearTimeout(waits); cancelAnimationFrame(frame);
    const was = held, picture = ghost, into = target, binned = near, dropped = e.type === 'pointerup';
    if (!was.moving) { held = null; return; }
    if (dropped) { placedAt = 0; settle(); }
    end();
    // The click that follows a drag is not a press.
    const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 50);
    const gone = dropped && (binned || !!into);
    if (gone) void slide(() => (binned ? o.drop!(was.id) : o.into!.drop(was.id, into)));
    else if (dropped && moved) o.done?.();
    else if (moved) o.stop?.();
    void land(picture, was.id, gone);
  }
  /** The picture goes to its place, or away. */
  async function land(picture: HTMLElement | null, id: string, gone: boolean) {
    if (!picture) return;
    await tick();
    const el = gone ? null : itemOf(id);
    if (calm() || (!el && !gone)) { picture.remove(); return; }
    const from = picture.style.transform, r = el && spot(el);
    if (el) el.style.opacity = '0';
    const a = picture.animate(r ? [{ transform: from }, { transform: `translate(${r.left}px, ${r.top}px)` }] : [{ transform: from, opacity: 1 }, { transform: from.replace(/scale\(.*\)/, 'scale(.1)'), opacity: 0 }], { duration: 170, easing: 'ease-out', fill: 'forwards' });
    const finish = () => { picture.remove(); if (el) el.style.opacity = ''; };
    a.onfinish = finish; a.oncancel = finish;
  }
  function end() {
    held = null; ghost = null; near = false;
    if (target) { target = ''; o.into?.over(''); }
    node.classList.remove('sorting');
    mark(false);
    hideBin();
  }
  function key(e: KeyboardEvent) {
    const el = e.target as HTMLElement, id = el.closest<HTMLElement>('[data-sort]')?.dataset.sort;
    if (e.key !== 'Delete' || !id || o.off || held || el.closest('input, textarea') || !canDrop(id)) return;
    e.preventDefault();
    void slide(() => o.drop!(id));
  }
  const menu = (e: Event) => { if (held && !held.mouse) e.preventDefault(); };
  // The browser has to know beforehand that a finger may move something here, so this is always listening.
  const stay = (t: TouchEvent) => { if (held && (held.moving || held.quick) && t.cancelable) t.preventDefault(); };
  /** A picture in an item is not dragged on its own. */
  const still = (e: Event) => e.preventDefault();

  node.addEventListener('pointerdown', down);
  node.addEventListener('keydown', key);
  node.addEventListener('contextmenu', menu);
  node.addEventListener('dragstart', still);
  node.addEventListener('touchmove', stay, { passive: false });
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return {
    update(next: SortOptions) { o = next; },
    destroy() {
      clearTimeout(timer); clearTimeout(waits); cancelAnimationFrame(frame);
      ghost?.remove();
      if (held?.moving) hideBin();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('keydown', key);
      node.removeEventListener('contextmenu', menu);
      node.removeEventListener('dragstart', still);
      node.removeEventListener('touchmove', stay);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    },
  };
}

/** `list` with the item `from` moved to where `to` is. */
export function moveTo<T>(list: T[], idOf: (x: T) => string, from: string, to: string): T[] {
  const i = list.findIndex((x) => idOf(x) === from), j = list.findIndex((x) => idOf(x) === to);
  if (i < 0 || j < 0 || i === j) return list;
  const next = [...list];
  next.splice(j, 0, ...next.splice(i, 1));
  return next;
}

/** Calls `fire` when the pointer is held still for a moment. The click that ends the hold does nothing. */
type Hold = ((e: PointerEvent) => void) | { fire: (e: PointerEvent) => void; on: (target: HTMLElement) => boolean };
export function longPress(node: HTMLElement, hold: Hold) {
  let f = hold;
  /** `on` says where holding counts; elsewhere everything stays as it was. */
  const counts = (e: Event) => typeof f === 'function' || f.on(e.target as HTMLElement);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { x: number; y: number } | null = null;
  const cancel = () => { clearTimeout(timer); start = null; };
  function down(e: PointerEvent) {
    if (e.button > 0 || !counts(e)) return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      start = null;
      navigator.vibrate?.(15);
      const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 600);
      if (typeof f === 'function') f(e); else f.fire(e);
    }, 450);     // before Android's own long press, at 500
  }
  const moved = (e: PointerEvent) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancel(); };
  const menu = (e: Event) => { if (counts(e)) e.preventDefault(); };
  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', moved);
  node.addEventListener('pointerup', cancel);
  node.addEventListener('pointercancel', cancel);
  node.addEventListener('contextmenu', menu);
  return {
    update(next: Hold) { f = next; },
    destroy() {
      cancel();
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', moved);
      node.removeEventListener('pointerup', cancel);
      node.removeEventListener('pointercancel', cancel);
      node.removeEventListener('contextmenu', menu);
    },
  };
}

/**
 * Shrinks a page until it fits its screen, so it does not scroll. Its rows already stretch to fill
 * any room left; this is for when there is too little. Below 60 % it would be hard to read, so it scrolls instead.
 */
export function fitScreen(node: HTMLElement, on: boolean) {
  let enabled = on;
  function measure() {
    node.style.zoom = '';
    if (!enabled) return;
    let z = 1;
    for (let i = 0; i < 10 && z > 0.6 && node.scrollHeight > node.clientHeight + 2; i++) {
      z = Math.max(0.6, z * Math.min(0.97, node.clientHeight / node.scrollHeight));
      node.style.zoom = String(z);
    }
  }
  const later = () => requestAnimationFrame(measure);
  const sizes = new ResizeObserver(later);
  sizes.observe(node);
  // What a widget shows can grow, like a calendar that has just loaded.
  const timer = setInterval(measure, 2000);
  later();
  return {
    update(next: boolean) { enabled = next; later(); },
    destroy() { sizes.disconnect(); clearInterval(timer); node.style.zoom = ''; },
  };
}

/**
 * Follows a finger that may end up over something else: while `on` says so, it moves a thing and scrolls nothing.
 * Listening on what was touched keeps working even if that is taken off the page meanwhile.
 */
export function ownTouch(e: PointerEvent, on: () => boolean): void {
  const target = e.target as HTMLElement;
  const stop = (t: TouchEvent) => { if (on() && t.cancelable) t.preventDefault(); };
  const end = () => { target.removeEventListener('touchmove', stop); target.removeEventListener('touchend', end); target.removeEventListener('touchcancel', end); };
  target.addEventListener('touchmove', stop, { passive: false });
  target.addEventListener('touchend', end);
  target.addEventListener('touchcancel', end);
}

/** Where things are held and dragged: no menu of the browser, and `on` decides whether a finger scrolls or not. The browser has to know beforehand, so this is always listening. */
export function dragArea(node: HTMLElement, on: () => boolean) {
  const menu = (e: Event) => e.preventDefault();
  const stop = (t: TouchEvent) => { if (on() && t.cancelable) t.preventDefault(); };
  node.addEventListener('contextmenu', menu);
  node.addEventListener('touchmove', stop, { passive: false });
  return { destroy() { node.removeEventListener('contextmenu', menu); node.removeEventListener('touchmove', stop); } };
}
