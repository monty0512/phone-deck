/** A message an app on the PC announced, as a panel sees it. */
export interface Notice {
  id: string;
  /** The app's own name, as Windows shows it. */
  app: string;
  /** Who wrote: the notification's first line. */
  who: string;
  text: string;
  time: number;
  /** Phone Deck knows how to open this app's chats and answer. */
  reply: boolean;
}

export type ReplyResult = 'sent' | 'typed' | 'no-app' | 'no-focus' | 'gone' | 'failed';

/** Chat apps Phone Deck can answer in, by a plain form of the name Windows gives them. */
export const chatApps = ['microsoft teams', 'teams', 'slack', 'whatsapp', 'discord'] as const;
export type ChatApp = 'teams' | 'slack' | 'whatsapp' | 'discord';
export const defaultNotify = ['Microsoft Teams', 'Slack', 'WhatsApp', 'Discord'];

export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function chatApp(app: string): ChatApp | null {
  const p = plain(app);
  if (p === 'microsoft teams' || p === 'teams' || p.startsWith('microsoft teams')) return 'teams';
  if (p === 'slack') return 'slack';
  if (p === 'whatsapp' || p.startsWith('whatsapp')) return 'whatsapp';
  if (p === 'discord') return 'discord';
  return null;
}

/** What an app writes when someone is calling. */
const calls = /\b(incoming (voice |video |audio )?call|is calling|calling you|llamada (de voz |de video |de vídeo )?entrante|videollamada entrante|te está llamando|está llamando)\b/i;
export const isCall = (n: Pick<Notice, 'app' | 'who' | 'text'>) => !!chatApp(n.app) && calls.test(`${n.who}\n${n.text}`);
