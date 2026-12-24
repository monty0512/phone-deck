import type { AiState, CalendarView } from '../../shared/types.ts';
import { api } from './api.ts';
import type { AiView } from './aidesk.ts';
import { joinLinks } from './live.svelte.ts';

/** The Android app notifies by itself while the panel is not on screen; this leaves it what only the panel knows. */
type App = { upcoming?: (events: string) => void; quiet?: (until: string) => void; opening?: () => string; cards?: (list: string) => void };
const app = (globalThis as unknown as { PhoneDeckApp?: App }).PhoneDeckApp;

/** The meetings of the next week, which the panel worked out from the calendars. */
export function leaveEvents(view: CalendarView | null): void {
  if (!app?.upcoming || !view) return;
  const now = Date.now();
  const next = view.events.filter((e) => !e.allDay && e.end > now && e.start < now + 7 * 86_400_000).sort((a, b) => a.start - b.start).slice(0, 100);
  app.upcoming(JSON.stringify(next.map(({ id, title, start, end, join }) => ({ id, title: title.slice(0, 200), start, end, join, link: joinLinks.get(id) }))));
}

export const leaveQuiet = (quiet: Record<string, number>): void => app?.quiet?.(JSON.stringify(quiet));

/** The network cards of a PC with Phone Deck, so the app can turn it on another day. By command the PC tells the app itself. */
export async function leaveCards(linked: boolean): Promise<void> {
  if (!app?.cards || linked) return;
  try { app.cards(JSON.stringify((await api<{ list: string[] }>('GET', '/api/wake')).list)); } catch { /* an older PC */ }
}

/** Opens what a notification was about, once the panel knows of it again; a question already answered says so by itself. */
export function onOpening(ai: () => AiState | null, open: (v: AiView) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const take = () => {
    let v: AiView;
    try { v = JSON.parse(app?.opening?.() || ''); } catch { return; }
    let tries = 0;
    const wait = () => {
      const s = ai();
      if (++tries > 20 || (s && (v.view !== 'ask' || s.permissions.some((p) => p.id === (v as { id: string }).id)))) { if (s) open(v); return; }
      timer = setTimeout(wait, 250);
    };
    clearTimeout(timer);
    wait();
  };
  addEventListener('phonedeck-open', take);
  take();
  return () => { clearTimeout(timer); removeEventListener('phonedeck-open', take); };
}
