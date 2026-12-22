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

/**
 * What to type in the app's own search to reach the chat, from the notification's first line.
 * Discord writes "Name (#channel, Server)" and Slack "Name in #channel" for channel messages: the channel is the chat then.
 */
export function chatOf(app: ChatApp, who: string): string {
  const w = who.trim();
  if (app === 'discord') { const m = /\(#([^,)]+)(?:,[^)]*)?\)\s*$/.exec(w); if (m) return '#' + m[1].trim(); }
  if (app === 'slack') { const m = /\bin #([\w-]+)/i.exec(w) ?? /^#([\w-]+)/.exec(w); if (m) return '#' + m[1]; }
  return w.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** The open chat's name has to be in the window's title before anything is sent. */
export function confirms(title: string, chat: string): boolean {
  const c = plain(chat.replace(/^#/, ''));
  return c.length >= 2 && plain(title).includes(c);
}
