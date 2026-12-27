/** The calendar: the days with events stand out, and touching one opens its window. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { place, type Page } from '../shared/layout.ts';
import { onDay } from '../web/src/days.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const now = new Date(), at = (d: number, h = 0, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m).getTime();

test('an event is on every day it touches, and on no other', () => {
  const day = new Date(2026, 2, 10), on = (a: number[], b: number[]) => onDay(day, { start: new Date(2026, 2, a[0], a[1] ?? 0).getTime(), end: new Date(2026, 2, b[0], b[1] ?? 0).getTime() });
  assert.deepEqual([on([10, 9], [10, 10]), on([9, 23], [10, 1]), on([8], [13]), on([10], [11]), on([10], [10])], [true, true, true, true, true]);
  assert.deepEqual([on([9], [10]), on([11], [12]), on([9, 9], [9, 10]), on([11], [11])], [false, false, false, false]);
});

const sizes: [string, [number, number], boolean][] = [['phone', [851, 393], false], ['upright', [393, 851], false], ['tablet', [1280, 800], true]];
for (const [name, size, tablet] of sizes) test(`touching a day opens what it has: ${name}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const shot = async (n: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${n}.png`, await p.picture()); };
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  const say = (css: string) => p.run<string>(`document.querySelector(${JSON.stringify(css)})?.textContent.replace(/\\s+/g,' ').trim()??''`);
  const tap = async (css: string) => { const [x, y] = await p.run<[number, number]>(`(()=>{const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]})()`); await p.touch('touchStart', x, y); await p.touch('touchEnd'); await p.wait(250); };
  const ev = (id: string, cal: string, title: string, start: number, end: number, x: object = {}) => ({ id, cal, title, start, end, allDay: false, join: false, ...x });
  const month = place('m', 'calendar', tablet ? 6 : 4, 4), pages: Page[] = [{ id: 'one', name: 'Uno', fine: true,
    phone: [{ ...month, h: 4, look: 'full' }, { ...place('d', 'calendar', 2, 4), h: 2 }], tablet: [{ ...month, h: 6 }, { ...place('d', 'calendar', 2, 4), h: 2 }] }];
  try {
    pc.show(pages);
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.month .d')");
    pc.tells('calendar', { weekStart: 1, calendars: [{ id: 'a', name: 'Trabajo', color: '#5b8cff' }, { id: 'b', name: 'Personal', color: '#3ecf8e' }, { id: 'c', name: 'Festivos', color: '#f0a54a' }], events: [
      ev('n', 'b', 'Viaje nocturno', at(0, 22), at(1, 6)), ev('f', 'c', 'Festivo inventado', at(1), at(2), { allDay: true }), ev('l', 'a', 'Llamada con el equipo', at(1, 10), at(1, 10, 30), { join: true }), ev('z', 'b', 'Cena', at(1, 20), at(1, 22)),
      ...Array.from({ length: 12 }, (_, i) => ev(`x${i}`, 'a', `Tarea ${i + 1} con un nombre bastante largo para una sola línea del teléfono`, at(3, 8 + i), at(3, 9 + i)))] });
    await until("document.querySelector('.month .d.now.has')"); await p.wait(300); await shot('1-month');
    const today = '.month .d.now', words = () => p.run<string[]>("[...document.querySelectorAll('.pop .what b')].map(b=>b.textContent)");
    await tap(today); await until("document.querySelector('.pop')");
    assert.match(await say('.pop .name small'), /^Hoy · 1 evento$/);
    await tap('.pop .turn:last-of-type'); assert.match(await say('.pop .name small'), /^Mañana · 4 eventos$/); await shot('2-day');
    assert.deepEqual(await words(), ['Festivo inventado', 'Viaje nocturno', 'Llamada con el equipo', 'Cena']);
    assert.match(await say('.pop li:nth-child(3) small'), /10:00.*10:30.*Trabajo/);
    // Centred on the screen, and whole inside it.
    const [l, t, r, b] = await p.run<number[]>("(()=>{const r=document.querySelector('.pop').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()");
    assert.ok(Math.abs(l + r - size[0]) < 3 && Math.abs(t + b - size[1]) < 3 && l >= 0 && t >= 0, `centred: ${[l, t, r, b]}`);
    const top = () => p.run<number>("document.querySelector('.pop .turn').getBoundingClientRect().top"), before = await top();
    await tap('.pop .join'); assert.ok(pc.asked.some((x) => x.startsWith('POST /api/calendar/join')));
    await tap('.pop .turn:last-of-type'); assert.equal(await say('.pop .name small'), 'Sin eventos'); assert.equal(await top(), before, 'the arrows stay in place'); await shot('3-empty');
    await tap('.pop .turn:last-of-type'); assert.equal((await words()).length, 12); assert.equal(await top(), before); await shot('4-many');
    assert.ok(await p.run<boolean>("(()=>{const b=document.querySelector('.pop .list');b.scrollTop=9999;return b.scrollTop>0&&b.scrollWidth<=b.clientWidth+1})()"), 'a long day slides');
    await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.pop')");
    // The small one is only a date: it opens today from anywhere on it.
    if (await p.run<boolean>("(()=>{const r=document.querySelector('[data-id=d] .big')?.getBoundingClientRect();return !!r&&r.left>=0&&r.right<=innerWidth})()")) {
      const [x, y] = await p.run<number[]>("(()=>{const r=document.querySelector('[data-id=d] .box').getBoundingClientRect();return [r.left+4,r.bottom-4]})()");
      await p.touch('touchStart', x, y); await p.touch('touchEnd'); await until("document.querySelector('.pop')"); assert.match(await say('.pop .name small'), /^Hoy/);
      await p.run("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await until("!document.querySelector('.pop')");
    }
    // While arranging the panel a touch chooses the widget instead.
    await p.run("dispatchEvent(new CustomEvent('config-open',{detail:'editor'}))"); await until("document.querySelector('.editor [data-id=m]')"); await p.wait(500);
    await tap('.editor [data-id=m]'); assert.equal(await p.run("!!document.querySelector('.pop .turn')"), false);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});
