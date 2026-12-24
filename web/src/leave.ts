/** Fades out moving up a little, from wherever a finger left it. */
export function leave(node: Element) {
  const from = Number(getComputedStyle(node).opacity), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { duration: still || !from ? 0 : 200, css: (t: number, u: number) => `opacity: ${from * t}; translate: 0 ${-12 * u}px;` };
}
