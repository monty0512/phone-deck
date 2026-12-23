/**
 * Drag to put things in order. The items are the children of `node` that carry `data-sort` with their id.
 * With a mouse, dragging starts once the pointer has moved a little, so a plain click still works.
 * On touch, it starts at once only while `touch` is true (an "arrange" mode), so the page still scrolls otherwise.
 */
export interface SortOptions {
  /** Moves `from` to where `to` is. Called while dragging, so the list changes under the finger. */
  move: (from: string, to: string) => void;
  /** Called once when an item is let go after it moved. */
  done?: () => void;
  touch?: boolean;
  off?: boolean;
}

export function sortable(node: HTMLElement, options: SortOptions) {
  let o = options;
  let held: { id: string; x: number; y: number; moving: boolean; pointer: number } | null = null;

  const itemAt = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-sort]');

  function down(e: PointerEvent) {
    if (o.off || e.button > 0) return;
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-sort]');
    if (!item || !node.contains(item) || (e.pointerType !== 'mouse' && !o.touch)) return;
    held = { id: item.dataset.sort!, x: e.clientX, y: e.clientY, moving: false, pointer: e.pointerId };
  }
  function moved(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    if (!held.moving) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
      held.moving = true;
      node.classList.add('sorting');
      node.querySelector(`[data-sort="${CSS.escape(held.id)}"]`)?.classList.add('held');
    }
    e.preventDefault();
    const over = itemAt(e.clientX, e.clientY);
    if (over && node.contains(over) && over.dataset.sort !== held.id) o.move(held.id, over.dataset.sort!);
  }
  function up(e: PointerEvent) {
    if (!held || e.pointerId !== held.pointer) return;
    const was = held;
    held = null;
    if (!was.moving) return;
    node.classList.remove('sorting');
    node.querySelectorAll('.held').forEach((x) => x.classList.remove('held'));
    // The click that follows a drag is not a press.
    const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 50);
    if (e.type === 'pointerup') o.done?.();
  }

  node.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', moved, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return {
    update(next: SortOptions) { o = next; },
    destroy() {
      node.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', moved);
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
    }, 550);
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
