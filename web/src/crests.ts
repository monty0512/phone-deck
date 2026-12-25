/**
 * Where the crest of an esports team comes from, when the source of its matches has none: a picture free to use at Wikimedia, or the
 * address of the team's own site, whose icon is what is shown. A team that is not here shows its initials.
 */
const wikimedia = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';
const sites: Record<string, string> = {
  // League of Legends
  'BNK FEARX': 'fearx.gg', 'DN SOOPers': 'soopers.gg', 'Dplus Kia': 'dpluskia.gg', 'HANJIN BRION': 'brionesports.gg', 'Hanwha Life Esports': 'hle.kr', 'Kiwoom DRX': 'drx.gg', 'Nongshim RedForce': 'www.ns-esports.com', T1: 't1.gg',
  Fnatic: 'fnatic.com', 'G2 Esports': 'www.g2esports.com', 'Karmine Corp': 'karminecorp.fr', 'Karmine Corp Blue': 'karminecorp.fr', Shifters: 'shifters.gg', 'SK Gaming': 'www.sk-gaming.com', 'Team Vitality': 'vitality.gg', 'Vitality.Bee': 'vitality.gg',
  Cloud9: 'cloud9.gg', Dignitas: 'dignitas.gg', Disguised: 'www.disguised.gg', FlyQuest: 'www.flyquest.gg', 'Maryville University': 'www.maryville.gg', Sentinels: 'sentinels.gg', 'Shopify Rebellion': 'shopifyrebellion.gg', 'Team Liquid': 'teamliquidpro.com', TSM: 'www.tsm.gg',
  'KaBuM! Ilha das Lendas': 'esports.kabum.com.br', 'Keyd Stars': 'keydstars.com.br', 'Vivo Keyd Stars': 'keydstars.com.br', Leviatan: 'leviatan.gg', LOUD: 'loud.gg', 'paiN Gaming': 'www.soupain.com.br', 'RED Canids': 'redcanids.com.br',
  'CTBC Flying Oyster': 'www.ctbcflyingoyster.com', 'DetonatioN FocusMe': 'team-detonation.net', FENNEL: 'fennel-esports.com', 'Fukuoka SoftBank HAWKS gaming': 'gaming.softbankhawks.co.jp', 'Ground Zero Gaming': 'www.groundzerogaming.com.au', 'Team Secret Whales': 'teamsecret.gg',
  'Barça eSports': 'www.fcbarcelona.com', 'Guinea Pink': 'www.guineapink.com', 'UCAM Esports': 'www.ucamdeportes.com', Galions: 'galions.fr', Joblife: 'joblife.fr', Skillcamp: 'www.skillcamp.gg', Solary: 'solary.fr', 'TLN Pirates': 'www.tln.gg',
  // Call of Duty
  'Boston Breach': 'breach.gg', 'Cloud9 New York': 'cloud9.gg', 'G2 Minnesota': 'g2esports.com', 'Paris Gentle Mates': 'gentlemates.com', 'Gentle Green': 'gentlemates.com', 'Gentle Pink': 'gentlemates.com',
};
const pictures: Record<string, string> = {
  'Gen.G': '7/77/Gen.G_Logo.svg/250px-Gen.G_Logo.svg.png', 'Natus Vincere': '5/52/NAVI-Logo.svg/250px-NAVI-Logo.svg.png', 'FaZe Vegas': 'e/ea/FaZeClan_2019.png/250px-FaZeClan_2019.png',
  'OpTic Texas': '1/18/OpTic_Gaming_logo.png/250px-OpTic_Gaming_logo.png', 'Los Angeles Thieves': '1/16/100_Thieves_logo.svg/250px-100_Thieves_logo.svg.png',
};
export const crestOf = (team: string): string => (pictures[team] ? wikimedia + pictures[team] : sites[team] ? `https://${sites[team]}` : '');
/** An address with nothing after its name is a site, not a picture. */
export const siteOf = (logo: string): string => /^https:\/\/([^/]+)$/.exec(logo)?.[1] ?? '';
