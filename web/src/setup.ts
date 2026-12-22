import { api } from './api.ts';
import type { T } from './i18n.ts';

/** The sections of the settings page a widget can ask for. */
export type Section = 'layout' | 'lyrics' | 'buttons' | 'ai' | 'calendar' | 'market' | 'general';

/** Shows a message on the panel from wherever it is asked. */
export const announce = (text: string) => dispatchEvent(new CustomEvent('phonedeck-say', { detail: text }));

/** Opens the settings on the PC's browser, right where it is chosen. */
export async function openSettings(section: Section, t: T): Promise<void> {
  const ok = await api<{ ok: boolean }>('POST', '/api/open-settings', { section }).then((r) => r.ok, () => false);
  announce(t(ok ? 'setupOpened' : 'setupFailed'));
}
