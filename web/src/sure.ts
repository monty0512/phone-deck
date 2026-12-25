import { mount, unmount } from 'svelte';
import type { Key, T } from './i18n.ts';
import Sure from './Sure.svelte';

/** Asks before something that takes things away, in a window of the app itself. `yes` is what its button says. */
export function sure(t: T, text: string, yes: Key = 'remove'): Promise<boolean> {
  return new Promise((done) => {
    const box = mount(Sure, { target: document.body, props: { t, text, yes, answer: (ok: boolean) => { void unmount(box); done(ok); } } });
  });
}
