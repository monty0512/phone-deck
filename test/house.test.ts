/** Home Assistant: what may be asked of a house, the way to it, and the widget with its chooser. The house is invented. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { HouseLink, readHouse, type HouseKey } from '../agent/house.ts';
import { areThings, houseCall, houseUrl, readThings, roomsTemplate } from '../shared/house.ts';
import { place, type Page } from '../shared/layout.ts';
import { sampleHouse } from '../web/src/samplehouse.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const token = 'invented-token.0123456789';

test('only what is on the list may be asked of a house', () => {
  assert.deepEqual(houseCall({ service: 'light.turn_on', id: 'light.living', brightness: 40 }), { path: 'light/turn_on', body: { entity_id: 'light.living', brightness_pct: 40 } });
  assert.deepEqual(houseCall({ service: 'alarm_control_panel.alarm_disarm', id: 'alarm_control_panel.house', code: '1234' })?.body.code, '1234');
  for (const bad of [null, {}, { service: 'homeassistant.restart', id: 'homeassistant.x' }, { service: 'shell_command.x', id: 'shell_command.x' }, { service: 'light.turn_on', id: 'lock.front' }, { service: 'light.turn_on', id: 'light.a,lock.b' },
    { service: 'light.turn_on', id: 'light.a', brightness: 101 }, { service: 'light.turn_off', id: 'light.a', brightness: 5 }, { service: 'climate.set_temperature', id: 'climate.a' }, { service: 'climate.set_temperature', id: 'climate.a', temperature: '22' }, { service: 'light.turn_on', id: 'light.a', code: '1' }]) assert.equal(houseCall(bad), null, JSON.stringify(bad));
  assert.ok(areThings(['light.a', 'lock.b'])); assert.ok(!areThings(['light.a', 'light.a'])); assert.ok(!areThings(['../x'])); assert.ok(!areThings(Array.from({ length: 61 }, (_, i) => `light.a${i}`)));
  assert.deepEqual(['192.168.1.50:8123', '192.168.1.50', 'https://casa.example.com/lovelace/0', 'http://u:p@x', '   ', 'http://192.168.1.5:80/'].map(houseUrl), ['http://192.168.1.50:8123', 'http://192.168.1.50:8123', 'https://casa.example.com', '', '', 'http://192.168.1.5']);
});

test('the phone asks the same as the installed version', () => {
  const java = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'android/app/src/main/java/app/deskpilot/HouseLink.java'), 'utf8'), ts = fs.readFileSync(path.resolve(import.meta.dirname, '..', 'shared/house.ts'), 'utf8');
  const theirs = /SERVICES = "(.+)";/.exec(java)![1].replaceAll('\\\\', '\\'), ours = /const services = \/(.+)\/;/.exec(ts)![1];
  assert.equal(theirs, ours.split('$|^').join('|').replace(/^\^|\$$/g, ''));
  assert.equal(/ROOMS = "(.+)";/.exec(java)![1], roomsTemplate);
});

test('what a house has, as people know it', () => {
  const house = sampleHouse(true), list = readThings(house('GET', '/api/house/states'), house('GET', '/api/house/rooms')), of = (id: string) => list.find((x) => x.id === id)!;
  assert.equal(of('sun.sun'), undefined);
  assert.deepEqual([of('light.living').level, of('light.living').room, of('light.kitchen').level, of('light.strip').level], [70, 'Sala', null, 0]);
  assert.deepEqual([of('climate.living').temp, of('climate.living').target, of('climate.living').step], [24, 22, 0.5]);
  assert.deepEqual(list.filter((x) => x.guarded).map((x) => x.id), ['lock.front', 'cover.garage', 'alarm_control_panel.house']);
  assert.ok(of('light.bedroom').away); assert.deepEqual(readThings({ message: 'x' }, null), []);
});

test('the way into a house: its key is tried before it is kept, and is never told back', async () => {
  const house = sampleHouse(false), seen: string[] = [];
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (d) => (text += d)).on('end', () => {
      seen.push(`${req.method} ${req.url}`);
      const say = (status: number, body: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
      if (req.headers.authorization !== `Bearer ${token}`) return say(401, {});
      if (req.url === '/api/') return say(200, { message: 'API running.' });
      if (req.url === '/api/states') return say(200, house('GET', '/api/house/states'));
      if (req.url === '/api/template') return say(200, house('GET', '/api/house/rooms'));
      if (req.url?.startsWith('/api/camera_proxy/')) return res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(Buffer.from([255, 216, 255]));
      const m = /^\/api\/services\/(\w+)\/(\w+)$/.exec(req.url ?? '');
      return m ? say(200, []) : say(404, {});
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  let kept: HouseKey = { url: '', token: '' };
  const link = new HouseLink(() => kept, (k) => { kept = k; }), url = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal(await link.connect('', token), 'bad-url'); assert.equal(await link.connect(url, 'short'), 'bad-token'); assert.equal(await link.connect(url, `${token}x`), 'bad-token'); assert.equal(await link.connect('127.0.0.1:1', token), 'no-answer');
    assert.equal(await link.connect('http://8.8.8.8:8123', token), 'needs-https'); assert.equal(kept.token, '');
    assert.equal(await link.connect(url, token), 'ok'); assert.deepEqual(link.state(), { connected: true, url: `http://${url}` });
    assert.equal(JSON.parse((await link.states()).body.toString()).length, 17); assert.equal((await link.rooms()).status, 200); assert.equal((await link.camera('camera.front')).type, 'image/jpeg');
    assert.equal(await link.act({ service: 'lock.unlock', id: 'lock.front' }), true); assert.equal(seen.at(-1), 'POST /api/services/lock/unlock'); assert.equal(await link.act({ service: 'homeassistant.stop', id: 'homeassistant.x' }), null);
    assert.deepEqual(readHouse(kept), kept); assert.deepEqual(readHouse({ url: 'javascript:1', token }), { url: '', token: '' });
    link.forget(); assert.equal(kept.token, '');
  } finally { server.close(); server.closeAllConnections(); }
});

const chosen = ['light.living', 'climate.living', 'cover.living', 'lock.front', 'scene.movie', 'sensor.kitchen', 'camera.front', 'light.bedroom', 'light.kitchen', 'cover.garage'];
for (const size of [[800, 360], [390, 800], [1280, 800]] as [number, number][]) test(`choosing and controlling the house, ${size.join(' × ')}`, { skip, timeout: 90_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{localStorage.tips='off'}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 125 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(80); } throw new Error(`never: ${what}`); };
  const shot = async (name: string) => { if (process.env.SHOTS) { await p.wait(350); fs.writeFileSync(`${process.env.SHOTS}/${name}-${size[0]}.png`, await p.picture()); } };
  const press = (css: string) => p.run(`document.querySelector(${JSON.stringify(css)}).click()`), did = () => pc.asked.filter((x) => x.startsWith('POST /api/house/do')).map((x) => JSON.parse(x.slice(19)));
  try {
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.panel')");
    // Choosing.
    await p.run("dispatchEvent(new Event('house-open'))"); await until("document.querySelectorAll('.thing').length===16"); await shot('house-pick');
    assert.equal(await p.run("[...document.querySelectorAll('.sheet button, .sheet input')].filter(b=>{const r=b.getBoundingClientRect();return !b.closest('.chips')&&(r.left<-1||r.right>innerWidth+1)}).length"), 0);
    await p.run("[...document.querySelectorAll('.chips button')].find(b=>b.textContent==='Cocina').click()"); await until("document.querySelectorAll('.thing').length===3");
    await p.run("document.querySelectorAll('.thing')[0].click()"); await until("document.querySelectorAll('.thing[aria-pressed=true]').length===1");
    await press('[data-act=house-save]'); await until("!document.querySelector('.sheet')");
    const sent = pc.asked.map((x) => /^\S+ (\S+) (.+)$/.exec(x)).filter((m) => m?.[1].startsWith('/api/edit/'));
    assert.deepEqual(JSON.parse(sent.find((m) => m![1].includes('settings'))![2]), { house: ['light.kitchen'] });
    const pages: Page[] = JSON.parse(sent.find((m) => m![1].includes('pages'))![2]); assert.equal(pages.at(-1)!.phone[0].type, 'house');
    // Controlling.
    const page: Page = { id: 'h', name: 'Casa', icon: 'home', fine: true, phone: [{ ...place('h', 'house', 8, 4), h: 4 }], tablet: [{ ...place('h', 'house', 12, 8), h: 6 }] };
    pc.sets({ house: chosen }); pc.show([page]); await until("document.querySelectorAll('.house .thing:not(.also)').length===10"); await shot('house');
    assert.equal(await p.run("[...document.querySelectorAll('.house .thing *')].filter(b=>{const r=b.getBoundingClientRect(),t=b.closest('.thing').getBoundingClientRect();return r.width&&(r.right>t.right+1||r.bottom>t.bottom+1||r.left<t.left-1)}).length"), 0, 'nothing leaves its card');
    await press('[data-thing="light.living"]'); await until("!document.querySelector('[data-thing=\"light.living\"]').closest('.thing').classList.contains('on')"); await p.wait(150);
    assert.deepEqual(did().at(-1), { service: 'light.turn_off', id: 'light.living' });
    await p.run("(()=>{const i=document.querySelector('.house input[type=range]');i.value=40;i.dispatchEvent(new Event('change',{bubbles:true}))})()"); await p.wait(150); assert.deepEqual(did().at(-1), { service: 'light.turn_on', id: 'light.living', brightness: 40 });
    for (let i = 0; i < 3; i++) await press('.climate .keys button:last-child'); await p.wait(1100); assert.deepEqual(did().at(-1), { service: 'climate.set_temperature', id: 'climate.living', temperature: 23.5 }); assert.equal(did().length, 3, 'three taps are one change');
    await press('.cover .keys button:last-child'); await p.wait(150); assert.equal(did().at(-1).service, 'cover.close_cover');
    // What opens a door asks first.
    const n = did().length; await press('[data-thing="lock.front"]'); await until("document.querySelector('[data-act=house-yes]')"); await shot('house-ask'); assert.equal(did().length, n);
    await p.run("[...document.querySelectorAll('.yesno button')][0].click()"); await until("!document.querySelector('.pop')"); assert.equal(did().length, n);
    await press('[data-thing="lock.front"]'); await until("document.querySelector('[data-act=house-yes]')"); await press('[data-act=house-yes]'); await p.wait(200); assert.deepEqual(did().at(-1), { service: 'lock.unlock', id: 'lock.front' });
    // Without a house: the form.
    await p.run("fetch('/api/house',{method:'DELETE'})"); await p.run("dispatchEvent(new Event('house-open'))"); await until("document.querySelector('.sheet form')"); await shot('house-link');
    assert.equal(await p.run("[...document.querySelectorAll('.sheet form *')].filter(b=>{const r=b.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1}).length"), 0);
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});
