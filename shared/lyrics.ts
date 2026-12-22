/** The words of a song from LRCLIB (https://lrclib.net), a free and open library. It is told only the title, the artist, the album and how long it lasts. */
export interface Song { title: string; artist: string; album: string; /** Milliseconds; 0 when the player does not say. */ length: number }
export interface Line { at: number; text: string }
/** `lines` have their moment; `plain` is the whole text when nobody has timed it. */
export interface Lyrics { lines: Line[]; plain: string; instrumental: boolean }

/** "[01:23.45] words", several moments for one line included, in order. */
export function readLrc(text: string): Line[] {
  const out: Line[] = [];
  for (const row of text.split(/\r?\n/)) {
    const times = [...row.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
    if (!times.length) continue;
    const words = row.replace(/\[[^\]]*\]/g, '').trim();
    for (const [, m, s, f = '0'] of times) out.push({ at: Number(m) * 60_000 + Number(s) * 1000 + Math.round(Number(`0.${f}`) * 1000), text: words });
  }
  return out.sort((a, b) => a.at - b.at);
}
/** The line being sung, or -1 before the first. */
export function lineAt(lines: Line[], ms: number): number {
  let i = -1;
  while (i + 1 < lines.length && lines[i + 1].at <= ms) i++;
  return i;
}

/** A video's title says more than the song's: "Artist - Song (Official Video) [4K]". */
export function tidy(s: Song): Song {
  const clean = (x: string) => x.replace(/[([][^)\]]*\b(official|oficial|video|videoclip|audio|lyrics?|letra|visuali[sz]er|remaster(ed|izado)?|hd|hq|4k|mv|m\/v|live|en vivo)\b[^)\]]*[)\]]/gi, '').replace(/\s+\|.*$/, '').replace(/\s{2,}/g, ' ').trim();
  let title = clean(s.title), artist = s.artist.replace(/\s+-\s+Topic$/i, '').replace(/VEVO$/i, '').trim();
  const split = /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(title);
  // Only a video puts the artist in the title; an album's "Song - Live" does not start with who sings.
  if (split && (!artist || !s.album)) { artist = split[1]; title = split[2]; }
  return { ...s, title: title.replace(/\s+(feat\.?|ft\.?)\s.*$/i, '').trim() || s.title, artist };
}

const seconds = (ms: number) => Math.round(ms / 1000);
const site = 'https://lrclib.net/api/';
/** The questions to ask, best first: the exact song, and then whatever is called the same. */
export function lyricsUrls(song: Song): string[] {
  const s = tidy(song), q = (v: Record<string, string>) => new URLSearchParams(v).toString();
  return [
    ...(s.length && s.artist ? [`${site}get?${q({ track_name: s.title, artist_name: s.artist, ...(s.album && { album_name: s.album }), duration: String(seconds(s.length)) })}`] : []),
    `${site}search?${q({ track_name: s.title, ...(s.artist && { artist_name: s.artist }) })}`,
  ];
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 60_000) : '');
const one = (v: any): Lyrics | null => {
  if (typeof v !== 'object' || v === null) return null;
  const lines = readLrc(str(v.syncedLyrics)), plain = str(v.plainLyrics).trim(), instrumental = v.instrumental === true;
  return lines.length || plain || instrumental ? { lines, plain: plain || lines.map((l) => l.text).join('\n'), instrumental } : null;
};
/** What LRCLIB answered: one song, or a list where the one that lasts the same is taken, with its moments if there is one. */
export function readLyrics(answer: unknown, length: number): Lyrics | null {
  if (!Array.isArray(answer)) return one(answer);
  const near = answer.filter((x) => !length || Math.abs((Number(x?.duration) || 0) - length / 1000) <= 4).map(one).filter((x): x is Lyrics => !!x);
  return near.find((x) => x.lines.length) ?? near[0] ?? null;
}
