import Cloud from '@tabler/icons-svelte/icons/cloud-filled';
import Fog from '@tabler/icons-svelte/icons/cloud-fog';
import Rain from '@tabler/icons-svelte/icons/cloud-rain';
import Snow from '@tabler/icons-svelte/icons/cloud-snow';
import Storm from '@tabler/icons-svelte/icons/cloud-storm';
import Moon from '@tabler/icons-svelte/icons/moon-filled';
import Sun from '@tabler/icons-svelte/icons/sun-filled';
import { sky } from './i18n.ts';

const icons = { sun: Sun, moon: Moon, cloud: Cloud, fog: Fog, rain: Rain, snow: Snow, storm: Storm };
export type SkyKind = keyof typeof icons;
/** What the sky shows then: at night, a clear one shows the moon. */
export const skyKind = (code: number, day: boolean): SkyKind => { const k = sky(code, 'en').icon; return k === 'sun' && !day ? 'moon' : k; };
export const skyIcon = (code: number, day: boolean) => icons[skyKind(code, day)];
