import { fetchJson } from './net.ts';

/** Languages the translator offers: its code for translation, how the phone hears and speaks it. */
export const languages = [
  { code: 'es', name: 'Español', voice: 'es-CO' },
  { code: 'en', name: 'English', voice: 'en-US' },
  { code: 'pt', name: 'Português', voice: 'pt-BR' },
  { code: 'fr', name: 'Français', voice: 'fr-FR' },
  { code: 'it', name: 'Italiano', voice: 'it-IT' },
  { code: 'de', name: 'Deutsch', voice: 'de-DE' },
  { code: 'ja', name: '日本語', voice: 'ja-JP' },
  { code: 'ko', name: '한국어', voice: 'ko-KR' },
  { code: 'zh-CN', name: '中文', voice: 'zh-CN' },
  { code: 'ru', name: 'Русский', voice: 'ru-RU' },
] as const;
export type Lang = (typeof languages)[number];
export const langOf = (code: string) => languages.find((l) => l.code === code);

/** The pair a widget keeps in its source, "es-en"; Spanish ⇄ English when it has none. */
export function pairOf(source: string): [Lang, Lang] {
  const [a, b] = source.split('>');
  return [langOf(a) ?? languages[0], langOf(b) ?? languages[1]];
}

/** Translates through the PC: Google's public endpoint, MyMemory when that one refuses. */
export async function translate(text: string, from: string, to: string): Promise<string> {
  const q = encodeURIComponent(text);
  try {
    const { status, data } = await fetchJson<unknown>(`https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${from}&tl=${to}&q=${q}`);
    if (status === 200 && Array.isArray(data)) {
      const first = data[0];
      const out = Array.isArray(first) ? first[0] : first;
      if (typeof out === 'string' && out.trim()) return out;
    }
  } catch { /* tries the other one */ }
  const { data } = await fetchJson<{ responseData?: { translatedText?: string } }>(`https://api.mymemory.translated.net/get?q=${q}&langpair=${from}|${to}`);
  const out = data.responseData?.translatedText;
  if (!out) throw new Error('no-translation');
  return out;
}
