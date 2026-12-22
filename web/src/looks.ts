import type { Look, WidgetType } from '../../shared/layout.ts';
import type { Key } from './i18n.ts';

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

const looks: Partial<Record<WidgetType, Option[]>> = {
  cpu: share, gpu: share, mem: share, memDetail: share, vitals: share, cpuChart: chart, gpuChart: chart, disk: still, disks: still,
  net: [first(number), line, area], netChart: [first(line), area, number],
  claude: limit, copilot: limit, codex: limit, usage: [['', 'look_bars'], line, area, number, map],
  clock: [['', 'clockBig'], ['full', 'clockFull'], ['sky', 'clockSky']],
  calendar: [['', 'calAuto'], ['number', 'calDate'], ['full', 'calMonth'], ['line', 'calAgenda']],
};
export const looksOf = (type: WidgetType): Option[] => looks[type] ?? [];
/** The clock and the calendar have styles, not charts. */
export const isChart = (type: WidgetType) => type in looks && type !== 'clock' && type !== 'calendar';
/** The one in use; what the widget cannot draw shows as its usual one. */
export const lookOf = (type: WidgetType, look: Look): Look => (looksOf(type).some(([x]) => x === look) ? look : '');
