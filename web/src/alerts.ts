import Flame from '@tabler/icons-svelte/icons/flame';
import Cpu from '@tabler/icons-svelte/icons/cpu';
import Memory from '@tabler/icons-svelte/icons/device-sd-card';
import Server from '@tabler/icons-svelte/icons/server';
import WifiOff from '@tabler/icons-svelte/icons/world-off';
import Download from '@tabler/icons-svelte/icons/download';
import Video from '@tabler/icons-svelte/icons/video';
import Done from '@tabler/icons-svelte/icons/circle-check';
import Shield from '@tabler/icons-svelte/icons/shield-question';
import Speed from '@tabler/icons-svelte/icons/gauge';
import Again from '@tabler/icons-svelte/icons/refresh';
import type { AlertKind } from '../../shared/alerts.ts';

export const alertIcons: Record<AlertKind, typeof Flame> = { gpuTemp: Flame, cpuTemp: Cpu, mem: Memory, disk: Server, net: WifiOff, download: Download, meeting: Video, aiDone: Done, aiAsk: Shield, aiLimit: Speed, aiReset: Again };
