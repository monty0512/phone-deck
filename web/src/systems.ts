import Apple from '@tabler/icons-svelte/icons/brand-apple';
import Windows from '@tabler/icons-svelte/icons/brand-windows';
import All from '@tabler/icons-svelte/icons/devices';
import Desktop from '@tabler/icons-svelte/icons/device-desktop';
import Terminal from '@tabler/icons-svelte/icons/terminal-2';

export const systemName = { windows: 'Windows', mac: 'Mac', linux: 'Linux' };
export { All };
export const pcIcon = (system: string) => (system in systemIcon ? systemIcon[system as keyof typeof systemIcon] : Desktop);
export const systemIcon = { windows: Windows, mac: Apple, linux: Terminal };
