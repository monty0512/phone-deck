import Air from '@tabler/icons-svelte/icons/temperature';
import Alarm from '@tabler/icons-svelte/icons/shield';
import Blinds from '@tabler/icons-svelte/icons/window';
import Bulb from '@tabler/icons-svelte/icons/bulb';
import Camera from '@tabler/icons-svelte/icons/camera';
import Lock from '@tabler/icons-svelte/icons/lock';
import Music from '@tabler/icons-svelte/icons/device-speaker';
import Plug from '@tabler/icons-svelte/icons/plug';
import Scene from '@tabler/icons-svelte/icons/sparkles';
import Sensor from '@tabler/icons-svelte/icons/gauge';
import type { Kind } from '../../shared/house.ts';

export const houseIcons: Record<Kind, typeof Bulb> = { light: Bulb, switch: Plug, climate: Air, cover: Blinds, lock: Lock, alarm: Alarm, scene: Scene, camera: Camera, media: Music, sensor: Sensor };
