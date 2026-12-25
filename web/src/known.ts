import { crestOf } from './crests.ts';
import type { Team, TeamGroup } from './teams.ts';

/**
 * The best known teams of Counter-Strike and Valorant, so they can be chosen before having a PandaScore key: that is only needed for their
 * matches. Their crest is the icon of their own site, or a free picture; without either, their initials over their colour.
 */
interface Known { name: string; site: string; color: string; /** Other ways to write it. */ also?: string[] }
const k = (name: string, site: string, color: string, ...also: string[]): Known => ({ name, site, color, also });
const cs: [string, Known[]][] = [['', [
  k('3DMAX', '3dmax.gg', '#1d4ed8'), k('Astralis', 'astralis.gg', '#d6001c'), k('Aurora', '', '#0ea5a3', 'Aurora Gaming'), k('B8', '', '#c81e1e'), k('BIG', 'bigclan.gg', '#374151'), k('Complexity', '', '#1e4fa3'), k('ENCE', 'ence.gg', '#b45309'), k('FaZe', '=FaZe Vegas', '#e43d30', 'FaZe Clan'),
  k('FlyQuest', 'www.flyquest.gg', '#15803d'), k('FURIA', '', '#3f3f46'), k('G2', 'g2esports.com', '#ce2029'), k('GamerLegion', '', '#7c3aed'), k('HEROIC', 'heroic.gg', '#b91c1c'), k('Imperial', 'imperialesports.gg', '#166534'), k('Legacy', '', '#a16207'), k('Liquid', 'teamliquidpro.com', '#0b2240'),
  k('MIBR', 'mibr.gg', '#525252', 'Made in Brazil'), k('MOUZ', 'mousesports.com', '#dc2626', 'mousesports'), k('Natus Vincere', '=Natus Vincere', '#a68a00', 'NAVI'), k('NIP', 'nip.gl', '#6b7280', 'Ninjas in Pyjamas'), k('paiN', 'www.soupain.com.br', '#b91c1c'), k('Spirit', 'teamspirit.gg', '#1f2937'),
  k('Falcons', '', '#047857'), k('The MongolZ', '', '#92400e', 'MongolZ'), k('Virtus.pro', '', '#ea580c', 'VP'), k('Vitality', 'vitality.gg', '#a16207')]]];
const valorant: [string, Known[]][] = [
  ['americas', [k('100 Thieves', '=Los Angeles Thieves', '#b91c1c', '100T'), k('Cloud9', 'cloud9.gg', '#0284c7'), k('Evil Geniuses', '', '#1e3a8a', 'EG'), k('FURIA', '', '#3f3f46'), k('G2', 'g2esports.com', '#ce2029'), k('KRÜ', 'kruesports.gg', '#db2777'), k('Leviatán', 'leviatan.gg', '#0369a1'), k('LOUD', 'loud.gg', '#15803d'), k('MIBR', 'mibr.gg', '#525252'), k('NRG', 'nrg.gg', '#52525b'), k('Sentinels', 'sentinels.gg', '#be123c')]],
  ['EMEA', [k('BBL', 'bblesports.com', '#a16207'), k('Fnatic', 'fnatic.com', '#ea580c'), k('FUT', '', '#0f766e'), k('Gentle Mates', 'gentlemates.com', '#525252', 'M8'), k('GIANTX', '', '#4338ca'), k('Heretics', '', '#a16207'), k('Karmine Corp', 'karminecorp.fr', '#0369a1', 'KC'), k('Liquid', 'teamliquidpro.com', '#0b2240'), k('Natus Vincere', '=Natus Vincere', '#a68a00', 'NAVI'), k('Vitality', 'vitality.gg', '#a16207')]],
  ['pacific', [k('DetonatioN FocusMe', 'team-detonation.net', '#1d4ed8', 'DFM'), k('DRX', 'drx.gg', '#1d4ed8', 'Kiwoom DRX'), k('Gen.G', '=Gen.G', '#a16207'), k('Global Esports', 'globalesports.com', '#0891b2'), k('Paper Rex', 'pprx.team', '#be185d', 'PRX'), k('RRQ', 'teamrrq.com', '#b45309', 'Rex Regum Qeon'), k('T1', 't1.gg', '#e11d48'), k('Talon', 'talon.gg', '#b91c1c'), k('Secret', 'teamsecret.gg', '#3f3f46'), k('ZETA DIVISION', 'zetadivision.com', '#52525b')]],
  ['China', [k('EDward Gaming', '', '#3f3f46', 'EDG')]],
];
const all: Record<string, [string, Known[]][]> = { cs, valorant };

/** The words some write and others do not. */
const words = /\b(team|e-?sports?|gaming|clan|club)\b/gi;
export const core = (name: string) => { const s = name.normalize('NFD').replace(/\p{M}/gu, ''); return s.replace(words, ' ').replace(/\s+/g, ' ').trim() || s.trim(); };
const same = (name: string) => core(name).toLowerCase().replace(/[^a-z0-9]/g, '');
const byName = new Map(Object.entries(all).flatMap(([game, groups]) => groups.flatMap(([, list]) => list.flatMap((x) => [x.name, ...(x.also ?? [])].map((n) => [`${game}:${same(n)}`, x] as const)))));
export const knownOf = (game: string, name: string): Known | undefined => byName.get(`${game}:${same(name)}`);
export const logoOf = (x: Known) => (x.site.startsWith('=') ? crestOf(x.site.slice(1)) : x.site && `https://${x.site}`);
const team = (x: Known): Team => ({ id: x.name, name: x.name, short: x.name, logo: logoOf(x), color: x.color });
export const knownTeams = (game: string): TeamGroup[] => (all[game] ?? []).map(([name, list]) => ({ name, teams: list.map(team).sort((a, b) => a.name.localeCompare(b.name)) }));
/** What to look a team up by in a list that has its own numbers. */
export const namesOf = (game: string, id: string): string[] => { const x = knownOf(game, id); return [...new Set([id, ...(x?.also ?? [])].map(core))]; };
