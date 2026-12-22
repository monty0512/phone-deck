import type { Settings, Weather } from '../shared/types.ts';

// Open-Meteo: free, no key and no account. It only ever receives the city the user chose.
async function get(base: string, query: Record<string, string>): Promise<any> {
  const r = await fetch(`${base}?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Open-Meteo answered ${r.status}`);
  return r.json();
}

export async function searchCity(name: string, lang: string): Promise<{ name: string; lat: number; lon: number }[]> {
  const data = await get('https://geocoding-api.open-meteo.com/v1/search', { name, count: '5', language: lang });
  return (data.results ?? []).map((r: any) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude,
  }));
}

export async function fetchWeather(s: Settings): Promise<Weather | null> {
  if (!s.city) return null;
  const d = await get('https://api.open-meteo.com/v1/forecast', {
    latitude: String(s.city.lat), longitude: String(s.city.lon), timezone: 'auto', forecast_days: '4',
    current: 'temperature_2m,weather_code,is_day', daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    hourly: 'temperature_2m,weather_code,is_day', forecast_hours: '7',
    temperature_unit: s.units === 'F' ? 'fahrenheit' : 'celsius',
  });
  return {
    city: s.city.name.split(',')[0],
    temp: d.current.temperature_2m,
    code: d.current.weather_code,
    day: d.current.is_day === 1,
    hours: (d.hourly?.time ?? []).map((time: string, i: number) => ({
      time, temp: d.hourly.temperature_2m[i], code: d.hourly.weather_code[i], day: d.hourly.is_day[i] === 1,
    })),
    days: d.daily.time.map((date: string, i: number) => ({
      date, code: d.daily.weather_code[i], max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i],
    })),
  };
}
