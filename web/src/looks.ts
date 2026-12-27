import type { Look, Placed, WidgetType } from '../../shared/layout.ts';
import type { Key } from './i18n.ts';
import { readNews, writeNews } from './newsfeed.ts';

type Option = readonly [Look, Key];
const bar: Option = ['bar', 'look_bar'], ring: Option = ['ring', 'look_ring'], line: Option = ['line', 'look_line'], number: Option = ['number', 'look_number'],
  ringLine: Option = ['ringLine', 'look_ringLine'], area: Option = ['area', 'look_area'], heat: Option = ['heat', 'look_heat'], map: Option = ['map', 'look_map'];
/** What a widget shows until something else is chosen is saved as ''. */
const first = ([, name]: Option): Option => ['', name];

const share = [first(bar), ring, line, number, ringLine, area, heat, map];
const chart = [first(line), area, ring, ringLine, bar, number, heat, map];
/** How full something is, with no past to draw. */
const still = [first(bar), ring, number, heat];
const limit = [first(bar), ring, line, number, ringLine, area, heat];

/** How the music is drawn, wherever it is. */
const sound: Option[] = [['', 'eqClassic'], ['columns', 'eqColumns'], ['mirror', 'eqMirror'], ['wave', 'eqWave'], ['filled', 'eqFilled'], ['round', 'eqRound'], ['dots', 'eqDots'], ['cover', 'eqCover']];

const looks: Partial<Record<WidgetType, Option[]>> = {
  cpu: share, gpu: share, mem: share, memDetail: share, vitals: share, cpuChart: chart, gpuChart: chart, disk: still, disks: still,
  net: [first(number), line, area], netChart: [first(line), area, number],
  claude: limit, copilot: limit, codex: limit, usage: [['', 'look_bars'], line, area, number, map],
  clock: [['', 'clockBig'], ['full', 'clockFull'], ['sky', 'clockSky']],
  news: [['', 'newsCover'], ['cards', 'newsCards'], ['mosaic', 'newsMosaic']],
  media: [['', 'mdWhole'], ['cover', 'mdCover'], ['stage', 'mdStage'], ['vinyl', 'mdVinyl']],
  games: [['', 'gmShelf'], ['featured', 'gmFeatured'], ['carousel', 'gmCarousel'], ['list', 'gmList']],
  game: [['', 'gmPicture'], ['board', 'gmBoard'], ['poster', 'gmPoster'], ['giant', 'gmGiant']],
  visualizer: sound, player: sound, lyrics: sound,
  calendar: [['', 'calAuto'], ['number', 'calDate'], ['full', 'calMonth'], ['line', 'calAgenda']],
};
/** What some forms are like, in a few words. */
export const tips: Partial<Record<Key, Key>> = { newsCover: 'newsCoverTip', newsCards: 'newsCardsTip', newsMosaic: 'newsMosaicTip', mdWhole: 'mdWholeTip', mdCover: 'mdCoverTip', mdStage: 'mdStageTip', mdVinyl: 'mdVinylTip' };
export const looksOf = (type: WidgetType): Option[] => looks[type] ?? [];
/** The clock, the calendar, the news, the music and the games have styles, not charts. */
export const isChart = (type: WidgetType) => type in looks && type !== 'clock' && type !== 'calendar' && type !== 'news' && type !== 'media' && type !== 'games' && type !== 'game';
/** A widget with another look. News used to keep in it that they open on the phone. */
/** What moves behind the song on the stage: the one chosen for this widget, or the last one with the song on the whole screen, or the columns. */
export function stageLook(w: Placed): Look {
  let kept: string | null = null;
  try { kept = localStorage.getItem('musicLook'); } catch { /* the usual one */ }
  const chosen = w.source.startsWith('eq:') ? w.source.slice(3) : kept ?? 'columns';
  return looksOf('visualizer').find(([x]) => x === chosen)?.[0] ?? 'columns';
}
export const restyled = <W extends Placed>(w: W, look: Look): W => ({ ...w, look, ...(w.type === 'news' && w.look === 'here' && { source: writeNews({ ...readNews(w), here: true }) }) });
/** The one in use; what the widget cannot draw shows as its usual one. */
export const lookOf = (type: WidgetType, look: Look): Look => (looksOf(type).some(([x]) => x === look) ? look : '');
