import type { Lang } from '../../shared/types.ts';

const num = (n: number, lang: Lang, digits: number) => n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function bytes(n: number, lang: Lang): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${num(n, lang, i >= 3 && n < 100 ? 1 : 0)} ${units[i]}`;
}
export const rate = (n: number, lang: Lang) => (n < 1048576 ? `${num(n / 1024, lang, 0)} KB/s` : `${num(n / 1048576, lang, 1)} MB/s`);
export const percent = (n: number) => `${Math.round(n)}%`;
export function duration(seconds: number): string {
  const d = Math.floor(seconds / 86400), h = Math.floor((seconds % 86400) / 3600), m = Math.floor((seconds % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}
