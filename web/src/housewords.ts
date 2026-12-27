import type { Thing } from '../../shared/house.ts';
import type { T } from './i18n.ts';

/** How a thing is, in a word or two. */
export function thingState(x: Thing, t: T): string {
  if (x.away) return t('houseAway');
  switch (x.kind) {
    case 'light': return x.on ? (x.level === null ? t('houseOn') : `${x.level} %`) : t('houseOffF');
    case 'switch': case 'media': return t(x.on ? 'houseOnM' : 'houseOff');
    case 'climate': return x.temp === null ? t(x.on ? 'houseOnM' : 'houseOff') : `${x.temp}°`;
    case 'cover': return x.on ? (x.level === null || x.level >= 100 ? t('houseOpen') : `${x.level} %`) : t('houseClosed');
    case 'lock': return t(x.on ? 'houseUnlocked' : 'houseLocked');
    case 'alarm': return t(x.on ? 'houseArmed' : 'houseDisarmed');
    case 'sensor': return x.id.startsWith('binary_') ? t(x.on ? 'houseDetected' : 'houseClear') : `${x.state}${x.unit ? ` ${x.unit}` : ''}`;
    default: return '';
  }
}
