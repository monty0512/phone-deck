import { fetchJson, fetchText } from './net.ts';

/**
 * Services the status widget can watch. Most publish an official status page (Statuspage: "none" is fine);
 * Riot has its own per region; the rest are only checked for answering, quickly.
 */
export type Health = 'ok' | 'minor' | 'major' | 'unknown';
export interface Service { id: string; name: string; kind: 'statuspage' | 'riot' | 'reach'; url: string }

export const services: Service[] = [
  { id: 'discord', name: 'Discord', kind: 'statuspage', url: 'https://discordstatus.com/api/v2/status.json' },
  { id: 'steam', name: 'Steam', kind: 'reach', url: 'https://api.steampowered.com/ISteamWebAPIUtil/GetServerInfo/v1/' },
  { id: 'riot-la1', name: 'Riot (LAN)', kind: 'riot', url: 'https://lol.secure.dyn.riotcdn.net/channels/public/x/status/la1.json' },
  { id: 'riot-la2', name: 'Riot (LAS)', kind: 'riot', url: 'https://lol.secure.dyn.riotcdn.net/channels/public/x/status/la2.json' },
  { id: 'riot-na1', name: 'Riot (NA)', kind: 'riot', url: 'https://lol.secure.dyn.riotcdn.net/channels/public/x/status/na1.json' },
  { id: 'riot-br1', name: 'Riot (BR)', kind: 'riot', url: 'https://lol.secure.dyn.riotcdn.net/channels/public/x/status/br1.json' },
  { id: 'riot-euw1', name: 'Riot (EUW)', kind: 'riot', url: 'https://lol.secure.dyn.riotcdn.net/channels/public/x/status/euw1.json' },
  { id: 'epic', name: 'Epic Games', kind: 'statuspage', url: 'https://status.epicgames.com/api/v2/status.json' },
  { id: 'spotify', name: 'Spotify', kind: 'reach', url: 'https://api.spotify.com/v1/' },
  { id: 'youtube', name: 'YouTube', kind: 'reach', url: 'https://www.youtube.com/generate_204' },
  { id: 'github', name: 'GitHub', kind: 'statuspage', url: 'https://www.githubstatus.com/api/v2/status.json' },
  { id: 'claude', name: 'Claude', kind: 'statuspage', url: 'https://status.claude.com/api/v2/status.json' },
  { id: 'cloudflare', name: 'Cloudflare', kind: 'statuspage', url: 'https://www.cloudflarestatus.com/api/v2/status.json' },
  { id: 'reddit', name: 'Reddit', kind: 'statuspage', url: 'https://www.redditstatus.com/api/v2/status.json' },
  { id: 'dropbox', name: 'Dropbox', kind: 'statuspage', url: 'https://status.dropbox.com/api/v2/status.json' },
  { id: 'zoom', name: 'Zoom', kind: 'statuspage', url: 'https://status.zoom.us/api/v2/status.json' },
];
export const defaultServices = ['discord', 'steam', 'riot-la1', 'spotify', 'youtube', 'epic'];

/** The ids a widget watches (its text, comma separated), or the default ones. */
export function chosenServices(text: string): Service[] {
  const ids = text.split(/[\s,]+/).filter(Boolean);
  const list = (ids.length ? ids : defaultServices).map((id) => services.find((s) => s.id === id)).filter((s): s is Service => !!s);
  return list.length ? list : services.filter((s) => defaultServices.includes(s.id));
}

/** How a service is doing now. */
export async function healthOf(s: Service): Promise<Health> {
  try {
    if (s.kind === 'statuspage') {
      const { data } = await fetchJson<{ status?: { indicator?: string } }>(s.url);
      const i = data.status?.indicator;
      return i === 'none' ? 'ok' : i === 'minor' || i === 'maintenance' ? 'minor' : i ? 'major' : 'unknown';
    }
    if (s.kind === 'riot') {
      // Only what touches Windows: a Mac-only incident isn't this PC's problem.
      type Note = { incident_severity?: string; maintenance_status?: string; platforms?: string[] };
      const { data } = await fetchJson<{ incidents?: Note[]; maintenances?: Note[] }>(s.url);
      const here = (n: Note) => !n.platforms?.length || n.platforms.includes('windows');
      const incidents = (data.incidents ?? []).filter(here);
      if (incidents.some((i) => i.incident_severity === 'critical')) return 'major';
      if (incidents.length || (data.maintenances ?? []).filter(here).some((m) => m.maintenance_status === 'in_progress')) return 'minor';
      return 'ok';
    }
    const started = performance.now();
    const { status } = await fetchText(s.url);
    return status >= 500 ? 'major' : performance.now() - started > 4000 ? 'minor' : 'ok';
  } catch { return s.kind === 'reach' ? 'major' : 'unknown'; }
}
