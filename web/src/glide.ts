/** The widgets that make room slide to their new place instead of jumping. `at` says where everyone is; whoever is in the hand (`but`) is moved by the finger. */
export function glide(node: HTMLElement, first: { at: string; but: string }) {
  let places = new Map<string, [number, number]>(), was = first.at;
  const idOf = (el: HTMLElement) => el.dataset.id ?? el.dataset.cell ?? '';
  const look = () => new Map([...node.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !!idOf(el)).map((el) => [idOf(el), [el.offsetLeft, el.offsetTop] as [number, number]]));
  places = look();
  return {
    update({ at, but }: { at: string; but: string }) {
      if (at === was) return;
      was = at;
      const now = look(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!calm) for (const el of node.children) {
        if (!(el instanceof HTMLElement)) continue;
        const id = idOf(el), a = places.get(id), b = now.get(id);
        if (!a || !b || id === but || (a[0] === b[0] && a[1] === b[1])) continue;
        el.animate([{ transform: `translate(${a[0] - b[0]}px, ${a[1] - b[1]}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      }
      places = now;
    },
  };
}
/** Where everyone is, for `glide`. */
export const placesOf = (spots: { w: { id: string }; col: number; row: number }[]): string => spots.map((o) => `${o.w.id}:${o.col},${o.row}`).join();
