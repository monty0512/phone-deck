/** Runs `tick` now and every `ms` while `node` is on screen and the page is visible; stops when it leaves. */
export function whileSeen(node: HTMLElement, tick: () => void, ms: number): () => void {
  let shown = false, timer: ReturnType<typeof setInterval> | undefined;
  const update = () => {
    const on = shown && !document.hidden;
    if (on && !timer) { tick(); timer = setInterval(tick, ms); }
    if (!on && timer) { clearInterval(timer); timer = undefined; }
  };
  const seen = new IntersectionObserver(([e]) => { shown = e.isIntersecting; update(); }, { threshold: 0.2 });
  seen.observe(node);
  document.addEventListener('visibilitychange', update);
  return () => { seen.disconnect(); document.removeEventListener('visibilitychange', update); clearInterval(timer); };
}
