import { mount } from 'svelte';
import Bin from './Bin.svelte';
import { tap } from './signal.ts';

/** The bin at the foot of the screen, the same one everywhere: it shows while something is dragged, and grows when that is over it. What is dragged along the foot itself, a section, has it in the middle. */
export interface BinState { on: boolean; near: boolean; /** In the middle: what would go. */ whole: string; undo: { text: string; label: string; back: () => void } | null }
export const bin = $state<BinState>({ on: false, near: false, whole: '', undo: null });

let there = false, out = false, timer: ReturnType<typeof setTimeout> | undefined;
function ready() { if (!there) { there = true; mount(Bin, { target: document.body, props: { bin } }); } }

export function showBin(whole = ''): void { clearUndo(); ready(); bin.whole = whole; bin.on = true; bin.near = out = false; }
export function hideBin(): void { bin.on = bin.near = false; }
/** Whether what is dragged would go in it. What was picked up right there has to leave first. */
export function overBin(x: number, y: number): boolean {
  const here = bin.on && (bin.whole ? Math.hypot(x - innerWidth / 2, y - innerHeight * .42) < 72 : Math.abs(x - innerWidth / 2) < 78 && y > innerHeight - 68);
  if (!here) out = true;
  const near = here && out;
  if (near && !bin.near) tap();
  return (bin.near = near);
}

/** Says what went, with a way back for a few seconds. */
export function offerUndo(text: string, label: string, back: () => void): void {
  ready();
  clearTimeout(timer);
  bin.undo = { text, label, back: () => { clearUndo(); back(); } };
  timer = setTimeout(clearUndo, 7000);
}
/** Anything else that changes makes that way back wrong. */
export function clearUndo(): void { clearTimeout(timer); bin.undo = null; }
