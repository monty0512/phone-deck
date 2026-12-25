import type { CustomTheme } from './types.ts';

/** Pictures behind themes: a reduced JPEG, kept apart from the design under a name made from its content. */
export const pictureId = /^[0-9a-f]{32}$/;
/** As long as one may be once written as text. */
export const pictureMost = 600_000;
export const isPicture = (v: unknown): v is string => typeof v === 'string' && v.length <= pictureMost && /^data:image\/jpeg;base64,[A-Za-z0-9+/]{100,}={0,2}$/.test(v);
/** The ones these themes need. */
export const picturesOf = (themes: CustomTheme[] = []): string[] => [...new Set(themes.flatMap((x) => (x.photo ? [x.photo.id] : [])))];
