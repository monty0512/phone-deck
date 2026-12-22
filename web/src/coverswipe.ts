/** A finger on the cover: to the side changes song, a tap does `tap`. The cover follows the finger, and the page behind stays still. */
export interface CoverMoves { next: () => void; previous: () => void; tap: () => void }
export function coverSwipe(node: HTMLElement, moves: CoverMoves) {
  let m = moves, from: { x: number; y: number; id: number } | null = null, moved = false;
  const shift = (x: number, slow: boolean) => { node.style.transition = slow ? 'transform .2s ease, opacity .2s ease' : 'none'; node.style.transform = x ? `translateX(${x}px)` : ''; node.style.opacity = x ? String(Math.max(.35, 1 - Math.abs(x) / 260)) : ''; };
  const down = (e: PointerEvent) => { if (e.button > 0 || from) return; from = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved = false; node.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== from?.id) return;
    const x = e.clientX - from.x;
    if (Math.hypot(x, e.clientY - from.y) > 8) moved = true;
    if (moved) shift(x * .7, false);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== from?.id) return;
    const x = e.clientX - from.x;
    from = null;
    shift(0, true);
    if (e.type !== 'pointerup') return;
    if (!moved) m.tap(); else if (x < -45) m.next(); else if (x > 45) m.previous();
  };
  const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); m.tap(); } };
  node.style.touchAction = 'none';
  node.addEventListener('pointerdown', down); node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up); node.addEventListener('keydown', key);
  return {
    update(next: CoverMoves) { m = next; },
    destroy() { node.removeEventListener('pointerdown', down); node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); node.removeEventListener('keydown', key); },
  };
}
