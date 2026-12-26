/**
 * Home-screen icons as big as the widget allows, all the same size: tries every number of columns and keeps
 * the one with the biggest icons that still fit with their names. Sets --cols, --tile and --name on the grid.
 * When even the best leaves the icons small, the names go (class "bare") and the icons take their room.
 */
export function fitTiles(node: HTMLElement) {
  const gapX = 6, gapY = 10, least = 34, most = 120;
  const nameOf = (tile: number) => Math.min(16, Math.max(11, tile * 0.19));
  const fit = () => {
    const n = [...node.children].filter((c) => c.classList.contains('tile')).length;
    const w = node.clientWidth, h = node.clientHeight;
    if (!n || !w || !h) return;
    const search = (named: boolean) => {
      let best = { cols: 1, tile: 0 };
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols);
        const byWidth = (w - (cols - 1) * gapX) / cols - (named ? 8 : 2);
        const room = (h - (rows - 1) * gapY) / rows - (named ? 10 : 4);   // an icon, its gap and its name per row
        let byHeight = room;
        if (named) { byHeight = room - 1.3 * nameOf(room); byHeight = room - 1.3 * nameOf(byHeight); }
        const tile = Math.min(byWidth, byHeight, most);
        if (tile > best.tile + 0.5) best = { cols, tile };
      }
      return best;
    };
    let best = search(true);
    const bare = best.tile < 44;
    if (bare) best = search(false);
    // Smaller than a finger needs: as many as fit across, and the rest by sliding up.
    if (best.tile < least) best = { cols: Math.max(1, Math.floor((w + gapX) / (least + 2 + gapX))), tile: least };
    node.classList.toggle('bare', bare);
    const tile = Math.max(least, Math.floor(best.tile));
    node.style.setProperty('--cols', String(best.cols));
    node.style.setProperty('--tile', `${tile}px`);
    node.style.setProperty('--name', `${nameOf(tile).toFixed(1)}px`);
  };
  const watch = new ResizeObserver(fit);
  watch.observe(node);
  const kids = new MutationObserver(fit);
  kids.observe(node, { childList: true });
  fit();
  return { destroy() { watch.disconnect(); kids.disconnect(); } };
}
