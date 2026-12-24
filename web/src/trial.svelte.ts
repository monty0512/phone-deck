import type { CustomTheme } from '../../shared/types.ts';

/** A theme being tried on the panel, before anyone keeps it ('' for none), or one being made. */
export const trial = $state<{ theme: string; draft: CustomTheme | null }>({ theme: '', draft: null });
