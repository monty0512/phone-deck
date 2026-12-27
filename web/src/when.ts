import type { T } from './i18n.ts';
import type { Match } from './sports.ts';

/** When a match is, in a few words, and how much is left. */
export function whenOf(m: Match, now: number, lang: string, t: T): string {
  const d = new Date(m.when), today = new Date(now), time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const off = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 864e5);
  const day = off === 0 ? t('today') : off === 1 ? t('ckTomorrow') : off === -1 ? t('ckYesterday') : d.toLocaleDateString(lang, Math.abs(off) < 7 ? { weekday: 'short', day: 'numeric' } : { day: 'numeric', month: 'short' }).replace(/\./g, '');
  return m.off ? `${t(m.off === 'postponed' ? 'spPostponed' : 'spCancelled')} · ${day}` : m.state === 'post' ? day : m.state === 'in' ? m.detail || t('liveNow') : `${day} ${time}`;
}
export function leftTo(at: number, now: number): string {
  const m = Math.max(0, Math.ceil((at - now) / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
}
