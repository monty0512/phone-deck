/** For a bar that slides sideways: the mouse wheel, which only turns up and down, goes along it, and what is chosen stays in sight. */
export function sideways(node: HTMLElement, chosen?: unknown) {
  const turn = (e: WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || node.scrollWidth <= node.clientWidth) return;
    if (e.deltaY < 0 ? node.scrollLeft <= 0 : node.scrollLeft + node.clientWidth >= node.scrollWidth - 1) return;
    e.preventDefault();
    node.scrollLeft += e.deltaMode ? e.deltaY * 30 : e.deltaY;
  };
  // After the page marks the new one.
  const show = () => requestAnimationFrame(() => {
    const on = node.querySelector('[aria-current],[aria-selected=true],[aria-pressed=true]');
    if (!on) return;
    const a = on.getBoundingClientRect(), b = node.getBoundingClientRect();
    if (a.left < b.left) node.scrollLeft += a.left - b.left - 40;
    else if (a.right > b.right) node.scrollLeft += a.right - b.right + 40;
  });
  node.addEventListener('wheel', turn, { passive: false });
  if (chosen !== undefined) show();
  return { update: show, destroy: () => node.removeEventListener('wheel', turn) };
}
