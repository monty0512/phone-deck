import { gameId, type Settings } from './types.ts';

/** Pictures behind themes, and those chosen for games: a reduced JPEG, kept apart from the design under a name made from its content. */
export const pictureId = /^[0-9a-f]{32}$/;
/** As long as one may be once written as text. */
export const pictureMost = 600_000;
export const isPicture = (v: unknown): v is string => typeof v === 'string' && v.length <= pictureMost && /^data:image\/jpeg;base64,[A-Za-z0-9+/]{100,}={0,2}$/.test(v);
/** The ones its themes and its games need. */
export const picturesOf = (s: Partial<Pick<Settings, 'themes' | 'gameArt'>>): string[] => [...new Set([...(s.themes ?? []).flatMap((x) => (x.photo ? [x.photo.id] : [])), ...Object.values(s.gameArt ?? {})])];
/** A picture for each game; Link.java checks the same. */
export const isGameArt = (v: unknown): boolean => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 400 && Object.entries(v).every(([k, x]) => gameId.test(k) && typeof x === 'string' && pictureId.test(x));
