import assert from 'node:assert/strict';
import test from 'node:test';
import { Calendars, callLink, expand, parseIcs, readCalendar } from '../agent/calendar.ts';

const ics = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VTIMEZONE',
  'TZID:America/Bogota',
  'BEGIN:STANDARD',
  'DTSTART:19700101T000000',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0500',
  'END:STANDARD',
  'END:VTIMEZONE',
  // A meeting in Bogotá time, with a Teams link folded across two lines and an escaped comma.
  'BEGIN:VEVENT',
  'UID:one',
  'DTSTART;TZID=America/Bogota:20261221T093000',
  'DTEND;TZID=America/Bogota:20261221T094500',
  'SUMMARY:Daily\\, equipo',
  'DESCRIPTION:Unirse: https://teams.microsoft.com/l/meetup-join/19%3a',
  ' abc\\nGracias',
  'BEGIN:VALARM',
  'TRIGGER:-PT10M',
  'SUMMARY:alarm text',
  'END:VALARM',
  'END:VEVENT',
  // Two whole days.
  'BEGIN:VEVENT',
  'UID:two',
  'DTSTART;VALUE=DATE:20261224',
  'DTEND;VALUE=DATE:20261226',
  'SUMMARY:Navidad',
  'END:VEVENT',
  // Every Monday and Wednesday at 15:00 UTC, without the 14th, and the 16th moved to 17:00.
  'BEGIN:VEVENT',
  'UID:three',
  'DTSTART:20261207T150000Z',
  'DURATION:PT1H',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE',
  'EXDATE:20261214T150000Z',
  'SUMMARY:Gimnasio',
  'LOCATION:https://meet.google.com/abc-defg-hij',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:three',
  'RECURRENCE-ID:20261216T150000Z',
  'DTSTART:20261216T170000Z',
  'DTEND:20261216T180000Z',
  'SUMMARY:Gimnasio (tarde)',
  'END:VEVENT',
  // The second Tuesday of every month, from long ago.
  'BEGIN:VEVENT',
  'UID:four',
  'DTSTART:20200114T120000Z',
  'DTEND:20200114T130000Z',
  'RRULE:FREQ=MONTHLY;BYDAY=2TU',
  'SUMMARY:Comité',
  'END:VEVENT',
  // Every day, only three times.
  'BEGIN:VEVENT',
  'UID:five',
  'DTSTART:20261201T080000Z',
  'DTEND:20261201T081500Z',
  'RRULE:FREQ=DAILY;COUNT=3',
  'SUMMARY:Pastilla',
  'END:VEVENT',
  // Outlook's own time zone names.
  'BEGIN:VEVENT',
  'UID:six',
  'DTSTART;TZID="SA Pacific Standard Time":20261222T100000',
  'DTEND;TZID="SA Pacific Standard Time":20261222T110000',
  'SUMMARY:Outlook',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:seven',
  'STATUS:CANCELLED',
  'DTSTART:20261222T100000Z',
  'SUMMARY:Cancelada',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const from = Date.UTC(2026, 11, 1), to = Date.UTC(2027, 0, 1);
const events = expand('work', parseIcs(ics), from, to);
const named = (title: string) => events.filter((e) => e.title === title);

test('reads times in their own time zone, escaped text and folded lines', () => {
  const [daily] = named('Daily, equipo');
  assert.equal(daily.start, Date.UTC(2026, 11, 21, 14, 30));
  assert.equal(daily.end - daily.start, 15 * 60_000);
  assert.equal(daily.join, true);
  assert.match(daily.link, /^https:\/\/teams\.microsoft\.com\/l\/meetup-join\/19%3aabc/);
  assert.equal(named('alarm text').length, 0);
  assert.equal(named('Outlook')[0].start, Date.UTC(2026, 11, 22, 15));
  assert.equal(named('Cancelada').length, 0);
});

test('all-day events last whole days', () => {
  const [xmas] = named('Navidad');
  assert.equal(xmas.allDay, true);
  assert.equal(xmas.start, new Date(2026, 11, 24).getTime());
  assert.equal(xmas.end, new Date(2026, 11, 26).getTime());
});

test('repeats follow the rule, skip removed days and use moved copies', () => {
  const gym = named('Gimnasio').map((e) => new Date(e.start).toISOString().slice(0, 10));
  assert.deepEqual(gym, ['2026-12-07', '2026-12-09', '2026-12-21', '2026-12-23', '2026-12-28', '2026-12-30']);
  assert.equal(named('Gimnasio (tarde)')[0].start, Date.UTC(2026, 11, 16, 17));
  assert.ok(named('Gimnasio').every((e) => e.join && e.end - e.start === 3_600_000));
  assert.deepEqual(named('Comité').map((e) => e.start), [Date.UTC(2026, 11, 8, 12)]);
  assert.equal(named('Pastilla').length, 3);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
});

test('only video call links count as joinable', () => {
  const one = (v: string) => callLink(parseIcs(`BEGIN:VEVENT\nDESCRIPTION:${v}\nEND:VEVENT`)[0]);
  assert.equal(one('https://us02web.zoom.us/j/123?pwd=x.'), 'https://us02web.zoom.us/j/123?pwd=x');
  assert.equal(one('https://evil.example/zoom.us/j/1'), '');
  assert.equal(one('http://meet.google.com/abc'), '');
  assert.equal(one('https://meet.google.com.evil.example/abc'), '');
});

test('the panel never gets the addresses or the links, and Join can be turned off', async () => {
  const settings = { feeds: [{ id: 'work', name: 'Trabajo', color: '#5b8cff', url: 'https://example.com/secret/basic.ics' }], weekStart: 1 as const, join: true };
  let changed = 0;
  const cal = new Calendars(() => settings, () => true, () => changed++, async () => ics);
  await cal.tick(true);
  const view = cal.view();
  assert.ok(changed >= 1);
  assert.equal(cal.feeds().work.error, '');
  assert.deepEqual(view.calendars, [{ id: 'work', name: 'Trabajo', color: '#5b8cff' }]);
  assert.ok(!JSON.stringify(view).includes('secret') && !JSON.stringify(view).includes('teams.microsoft'));
  const daily = view.events.find((e) => e.title === 'Daily, equipo')!;
  assert.match(cal.link(daily.id), /teams\.microsoft\.com/);
  assert.equal(cal.link('nope'), '');
  settings.join = false;
  assert.equal(cal.link(daily.id), '');
  assert.ok(cal.view().events.every((e) => !e.join));

  const broken = new Calendars(() => settings, () => true, () => {}, async () => '<html>login</html>');
  await broken.tick(true);
  assert.equal(broken.feeds().work.error, 'not-ics');
  cal.stop();
});

test('calendar settings are checked', () => {
  const feed = { id: 'a', name: 'Casa', color: '#AABBCC', url: 'webcal://p01-caldav.icloud.com/published/2/x' };
  assert.deepEqual(readCalendar({ feeds: [feed], weekStart: 0, join: false })?.feeds[0].color, '#aabbcc');
  for (const bad of [
    { feeds: [{ ...feed, url: 'file:///C:/secret.ics' }], weekStart: 1, join: true },
    { feeds: [{ ...feed, url: 'javascript:alert(1)' }], weekStart: 1, join: true },
    { feeds: [feed, feed], weekStart: 1, join: true },
    { feeds: [{ ...feed, extra: 1 }], weekStart: 1, join: true },
    { feeds: [], weekStart: 3, join: true },
    { feeds: [], weekStart: 1 },
  ]) assert.equal(readCalendar(bad), null, JSON.stringify(bad));
});
