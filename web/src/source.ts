import type { Audio } from '../../shared/types.ts';

type AudioApp = Audio['apps'][number];

/**
 * The app Windows says is playing, matched to its line in the mixer. Windows gives an app id such as
 * "Spotify.exe", "Chrome" or "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"; the mixer knows programs by name.
 */
export function sourceApp(source: string | null | undefined, apps: AudioApp[]): { name: string; audio: AudioApp | null } {
  if (!source) return { name: '', audio: null };
  const tail = source.split(/[\\/]/).pop()!;
  const [pkg, entry] = tail.includes('!') ? tail.split('!') : ['', tail];
  const keys = [entry, pkg.split(/[._]/).filter(Boolean).at(-2) ?? '']
    .map((k) => k.replace(/\.exe$/i, '').toLowerCase()).filter((k) => k.length > 1);
  const audio = apps.find((a) => keys.includes(a.id))
    ?? apps.find((a) => keys.some((k) => a.id.includes(k) || k.includes(a.id) || a.name.toLowerCase().includes(k))) ?? null;
  const word = keys[0] ?? '';
  return { name: audio?.name ?? (word ? word[0].toUpperCase() + word.slice(1) : ''), audio };
}
