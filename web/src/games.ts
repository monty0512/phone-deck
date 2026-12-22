/**
 * Where to find a Steam game's cover, tried in turn: the copy Steam keeps on the PC (every installed game has one,
 * even new games), then Steam's public tall cover, then its wide header. Past the last one, the name is shown.
 */
export const covers = 3;
export const cover = (app: string, attempt = 0) => {
  const id = encodeURIComponent(app);
  if (attempt === 0) return `/api/games/cover?app=${id}`;
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/${attempt === 1 ? 'library_600x900.jpg' : 'header.jpg'}`;
};
