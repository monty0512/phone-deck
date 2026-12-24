/** Slides away to either side, fading, and then calls `gone`. Let go too soon, it comes back. */
export function swipeAway(node: HTMLElement, gone: () => void) {
  let go = gone, held: { id: number; x: number; y: number; at: number; dx: number; on: boolean } | null = null;
  const show = (dx: number) => { node.style.transform = dx ? `translateX(${dx}px)` : ''; node.style.opacity = dx ? String(Math.max(0, 1 - Math.abs(dx) / (node.offsetWidth * .9))) : ''; };
  const down = (e: PointerEvent) => { if (e.button <= 0 && !held) held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, on: false }; };
  function move(e: PointerEvent) {
    if (held?.id !== e.pointerId) return;
    held.dx = e.clientX - held.x;
    if (!held.on) {
      if (Math.abs(e.clientY - held.y) > 12 && Math.abs(e.clientY - held.y) > Math.abs(held.dx)) { held = null; return; }
      if (Math.abs(held.dx) < 8) return;
      held.on = true; node.style.transition = 'none'; node.style.animation = 'none';
      try { node.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    }
    show(held.dx);
  }
  function up(e: PointerEvent) {
    if (held?.id !== e.pointerId) return;
    const { dx, on, at } = held;
    held = null;
    if (!on) return;
    // The click that ends it presses no button.
    const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, { capture: true }), 50);
    const far = Math.abs(dx) > node.offsetWidth * .3 || (Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, e.timeStamp - at) > .5);
    node.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
    if (e.type !== 'pointerup' || !far) { show(0); return; }
    show(Math.sign(dx) * node.offsetWidth * 1.1);
    setTimeout(() => go(), 170);
  }
  node.style.touchAction = 'pan-y';
  node.addEventListener('pointerdown', down); node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  return { update(next: () => void) { go = next; }, destroy() { node.removeEventListener('pointerdown', down); node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); } };
}
