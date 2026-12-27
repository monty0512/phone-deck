import { mount } from 'svelte';
import Learn from './Learn.svelte';
import Panel from './Panel.svelte';
import type { Practice } from './practice.ts';

/** The panel; with `p`, the tutorial on it. `had`: the version there was before, '' for someone new. `fresh`: opened by itself, so it starts with the essentials. */
export function open(p: Practice | null, had = '', first = false, fresh = first): void {
  mount(Panel, { target: document.getElementById('app')!, props: { learning: !!p } });
  if (!p) return;
  const leave = (to: 'panel' | 'begin' | 'finder' | 'connect' | 'edit') => {
    try { p.kept!.setItem('taught', __VERSION__); } catch { /* private browsing */ }
    p.app?.taught?.(__VERSION__);
    if (to !== 'panel' && to !== 'edit' && p.app?.begin) { p.app.begin(to); return; }
    // Without the tutorial, this same address is the panel it was opened from; opened by the app, the design without a PC.
    const u = new URL(location.href);
    for (const k of ['learn', 'first', 'new', 'lang']) u.searchParams.delete(k);
    location.replace(u.href);
  };
  mount(Learn, { target: document.documentElement, props: { p, had, first, fresh, leave } });
}
