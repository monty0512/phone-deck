/** Says when something comes into sight, or close to it, and when it leaves: what is not seen does not have to work. */
export function onScreen(node: HTMLElement, tell: (on: boolean) => void) {
  let say = tell;
  const o = new IntersectionObserver((list) => say(list.at(-1)!.isIntersecting), { rootMargin: '320px' });
  o.observe(node);
  return { update(next: (on: boolean) => void) { say = next; }, destroy() { o.disconnect(); } };
}
