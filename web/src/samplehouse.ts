import { houseCall } from '../../shared/house.ts';

/** An invented Home Assistant, for the tutorial and the tests: it answers as a real one does and changes with what it is asked. */
export function sampleHouse(es: boolean) {
  const s = (a: string, b: string) => (es ? a : b);
  const [living, kitchen, bedroom, door] = [s('Sala', 'Living room'), s('Cocina', 'Kitchen'), s('Cuarto', 'Bedroom'), s('Entrada', 'Entrance')];
  const all: [string, string, string, string, Record<string, unknown>][] = [
    ['light.living', living, s('Lámpara de la sala', 'Living room lamp'), 'on', { supported_color_modes: ['brightness'], brightness: 178 }],
    ['light.strip', living, s('Tira del mueble', 'Shelf strip'), 'off', { supported_color_modes: ['rgb'] }],
    ['climate.living', living, s('Aire de la sala', 'Living room climate'), 'cool', { current_temperature: 24, temperature: 22, min_temp: 16, max_temp: 30, target_temp_step: 0.5 }],
    ['cover.living', living, s('Persiana de la sala', 'Living room blind'), 'open', { current_position: 60, device_class: 'blind' }],
    ['media_player.living', living, s('Parlante', 'Speaker'), 'paused', {}],
    ['light.kitchen', kitchen, s('Luz de la cocina', 'Kitchen light'), 'off', { supported_color_modes: ['onoff'] }],
    ['switch.coffee', kitchen, s('Cafetera', 'Coffee maker'), 'off', {}],
    ['sensor.kitchen', kitchen, s('Temperatura de la cocina', 'Kitchen temperature'), '23.5', { device_class: 'temperature', unit_of_measurement: '°C' }],
    ['light.bedroom', bedroom, s('Luz del cuarto', 'Bedroom light'), 'unavailable', { supported_color_modes: ['brightness'] }],
    ['cover.bedroom', bedroom, s('Persiana del cuarto', 'Bedroom blind'), 'closed', { current_position: 0, device_class: 'blind' }],
    ['lock.front', door, s('Puerta principal', 'Front door'), 'locked', {}],
    ['cover.garage', door, s('Garaje', 'Garage'), 'closed', { device_class: 'garage' }],
    ['camera.front', door, s('Cámara de la entrada', 'Entrance camera'), 'idle', {}],
    ['alarm_control_panel.house', '', s('Alarma', 'Alarm'), 'disarmed', {}],
    ['scene.movie', '', s('Noche de cine', 'Movie night'), 'unknown', {}],
    ['scene.sleep', '', s('A dormir', 'Good night'), 'unknown', {}],
    ['sun.sun', '', 'Sun', 'above_horizon', {}],
  ];
  const states = all.map(([entity_id, , friendly_name, state, attributes]) => ({ entity_id, state, attributes: { friendly_name, ...attributes } }));
  let connected = true;
  /** What is asked with PUT connects it; undefined for what is not of the house. */
  return function answer(method: string, path: string, body?: unknown): unknown {
    switch (`${method} ${path}`) {
      case 'GET /api/house': return { connected, url: connected ? 'http://192.168.1.50:8123' : '' };
      case 'PUT /api/house': connected = true; return { connected, url: 'http://192.168.1.50:8123', result: 'ok' };
      case 'DELETE /api/house': connected = false; return { connected, url: '' };
      case 'GET /api/house/states': return states;
      case 'GET /api/house/rooms': return all.filter((x) => x[1]).map((x) => [x[0], x[1]]);
      case 'POST /api/house/do': {
        const c = houseCall(body), x = states.find((y) => y.entity_id === c?.body.entity_id);
        if (!c || !x) return { ok: false };
        const [domain, what] = c.path.split('/'), a = x.attributes as Record<string, unknown>;
        if (what === 'turn_on' && domain !== 'scene') { x.state = domain === 'climate' ? 'cool' : 'on'; if (domain === 'light') a.brightness = Math.round(Number(c.body.brightness_pct ?? 70) * 2.55); }
        else if (what === 'turn_off') x.state = 'off';
        else if (what === 'set_temperature') a.temperature = c.body.temperature;
        else if (what === 'open_cover' || what === 'close_cover') { x.state = what === 'open_cover' ? 'open' : 'closed'; a.current_position = what === 'open_cover' ? 100 : 0; }
        else if (domain === 'lock') x.state = what === 'lock' ? 'locked' : 'unlocked';
        else if (domain === 'alarm_control_panel') x.state = what === 'alarm_disarm' ? 'disarmed' : 'armed_away';
        else if (domain === 'media_player') x.state = x.state === 'playing' ? 'paused' : 'playing';
        return { ok: true };
      }
      default: return undefined;
    }
  };
}
