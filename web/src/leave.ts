/** Fades out moving up a little. One a finger already slid away is all but gone: it leaves at once. With less motion asked for, it fades where it is. */
export function leave(node: Element) {
  const from = Number(getComputedStyle(node).opacity), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { duration: from < .2 ? 0 : 300, css: (t: number, u: number) => `opacity: ${from * t};${still ? '' : ` translate: 0 ${-14 * u}px;`}` };
}
