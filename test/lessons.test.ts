/** The tutorial: each lesson on the real panel with an invented PC, who is given which, and that no feature is left without one. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { widgetTypes, type WidgetType } from '../shared/layout.ts';
import { houseReady } from '../shared/house.ts';
import { newer } from '../shared/update.ts';
import { chapters, essential, lessons, lessonsSince } from '../web/src/lessons.ts';
import { browser, openPage, patience } from './browser.ts';
import { built, demo } from './demo.ts';

const skip = !browser ? 'needs Chrome or Edge' : !built && 'needs `npm run build`';
const shots = process.env.SHOTS;
const read = (f: string) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const version = (JSON.parse(read('package.json')) as { version: string }).version;

/** Versions that brought nothing to learn. A new feature needs its lesson in web/src/lessons.ts, with the version it comes in. */
const nothingNew: string[] = [];
/** Where each widget is taught or told about. A new kind of widget has to be put here, and in its lesson. */
const taughtIn: Record<string, WidgetType[]> = {
  computers: ['computers'], clock: ['clock'], sports: ['sports'], join: ['stack'], home: ['now', 'glance', 'vitals', 'weather', 'cpu', 'gpu', 'mem', 'net', 'ping', 'disk', 'cpuChart', 'gpuChart', 'memDetail', 'netChart', 'disks', 'procs', 'speed', 'temp', 'machine'],
  buttons: ['button', 'buttons', 'system', 'capture'], knob: ['knob'], volume: ['mixer', 'volume', 'output', 'screens'], microphone: ['mic', 'micMeter'], music: ['media', 'player', 'lyrics', 'visualizer'],
  games: ['games', 'game', 'discord', 'chat', 'obs'], calendar: ['calendar'], meeting: ['meeting'], desk: ['windows', 'clipboard', 'files', 'notes'], live: ['app'],
  news: ['news', 'market', 'tasks', 'translator', 'pomodoro', 'frame', 'home', 'note'], chat: ['ask', 'claude', 'copilot', 'codex', 'github', 'usage'], approve: ['agents'], notices: ['status'],
  parcels: ['parcels'], settings: ['config'], ...(houseReady && { house: ['house'] }), profiles: ['profiles', 'timer'], lock: ['lock'],
};

test('no feature without a lesson', () => {
  const minor = version.replace(/\.\d+$/, '.0'), since = lessons.map((l) => l.since), last = since.reduce((a, b) => (newer(b, a) ? b : a));
  assert.ok(since.includes(minor) || nothingNew.includes(minor), `${minor} has no lesson of its own`);
  assert.ok(since.every((v) => !newer(v, version)), 'a lesson of a version that is not this one yet');
  assert.match(read('android/app/src/main/java/app/deskpilot/MainActivity.java'), new RegExp(`LESSONS = "${last.replaceAll('.', '\\.')}"`), 'the app decides by the last lesson there is');
  assert.deepEqual(Object.values(taughtIn).flat().sort(), widgetTypes.filter((t) => houseReady || t !== 'house').sort());
  for (const id of Object.keys(taughtIn)) assert.ok(lessons.some((l) => l.id === id), id);
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  assert.deepEqual([...new Set(lessons.map((l) => l.chapter))], chapters.map((_, i) => i), 'in the order of the chapters');
  for (const l of lessons) for (const words of [l.title, l.ok, ...l.moves.map((m) => m.say)]) assert.ok(words.every((w) => w && w.length <= 125), `${l.id}: ${words[0]}`);
});

test('who gets which lessons', () => {
  assert.equal(lessonsSince('', true).length, lessons.length);
  assert.deepEqual(lessonsSince('0.5.0', true).map((l) => l.id), ['computers', 'wake', 'pages', 'carousel', 'clock', 'buttons', 'knob', 'microphone', 'desk', 'live', 'styles', 'player', 'gamelook', 'calendar', 'sports', 'team', 'result', 'score', 'sportsapp', 'parcels', 'call', 'messages', 'quiet', 'add', 'around', 'join', 'size', 'sections', 'base', 'order', 'drop', 'song', 'maker', 'settings', 'onpc', 'quit', 'updates', 'look']);
  assert.deepEqual(lessonsSince('0.6.1', false).map((l) => l.id), ['pages', 'carousel', 'clock', 'buttons', 'knob', 'desk', 'live', 'styles', 'player', 'gamelook', 'sports', 'team', 'result', 'score', 'sportsapp', 'parcels', 'call', 'messages', 'quiet', 'add', 'around', 'join', 'size', 'sections', 'base', 'order', 'drop', 'song', 'maker', 'settings', 'onpc', 'look']);
  assert.deepEqual(lessonsSince('0.7.0', true).map((l) => l.id), ['desk', 'live', 'styles', 'player', 'gamelook', 'sports', 'team', 'result', 'score', 'sportsapp', 'parcels', 'call', 'messages', 'quiet', 'sections', 'base', 'song', 'settings', 'quit']);
  assert.ok(lessonsSince('', false).length > 20 && lessonsSince('', false).every((l) => !l.app));
  assert.deepEqual(lessonsSince(version, true), []);
});

/** What the app gives the page: enough for the lessons that only exist inside it. */
const app = "window.PhoneDeckApp={taught(v){localStorage.done=v},begin(to){localStorage.left=to}};";
/** The tutorial on this screen, already open. `query` goes after `?learn=`. */
async function learning(size: [number, number], query: string, first = app) {
  const pc = await demo(), p = await openPage(`try{localStorage.guide='1'}catch{};${first}`);
  await p.size(...size); await p.open(`${pc.url}?learn=${query}`);
  const until = async (what: string, tries = 80) => { for (let i = 0; i < tries * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } const said = await p.run("document.querySelector('.guide')?.innerText"); if (shots) fs.writeFileSync(`${shots}/stuck-${size[0]}.png`, await p.picture()); throw new Error(`never: ${what} · ${said}`); };
  /** Everything of the guide is whole, on the screen, and not one thing over another; what lights up is above it. */
  const whole = async (when: string) => {
    const wrong = await p.run<string>(`(()=>{const W=innerWidth,H=document.documentElement.clientHeight,g=document.querySelector('.guide').getBoundingClientRect(),bad=[];
      if(g.left<-.5||g.right>W+.5||g.bottom>H+.5||g.height>H*.45)bad.push('guide '+[g.left,g.right,g.bottom,g.height,W,H]);
      const all=[...document.querySelectorAll('.guide button,.guide .words')];
      for(const e of all){const r=e.getBoundingClientRect();if(r.left<g.left-.5||r.right>g.right+.5||r.top<g.top-.5||r.bottom>g.bottom+.5||e.scrollWidth>e.clientWidth+1)bad.push('out: '+e.textContent);
        for(const o of all)if(o!==e){const q=o.getBoundingClientRect();if(r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5)bad.push('over: '+e.textContent+' / '+o.textContent)}}
      for(const e of document.querySelectorAll('.sheet-of button')){const r=e.getBoundingClientRect();if(r.left<0||r.right>W||e.scrollWidth>e.clientWidth+1)bad.push('cover: '+e.textContent)}
      const k=document.querySelector('.ring[style*=left]')?.getBoundingClientRect();if(k&&(k.left<0||k.right>W||k.top<0||k.bottom>g.top+1))bad.push('ring '+[k.left,k.top,k.right,k.bottom,g.top]);
      return bad.join(' | ')})()`);
    if (wrong && shots) fs.writeFileSync(`${shots}/wrong-${size[0]}.png`, await p.picture());
    assert.equal(wrong, '', when);
  };
  const press = (name: string) => p.run(`[...document.querySelectorAll('.learn button')].find(b=>b.textContent.trim()===${JSON.stringify(name)})?.click()`);
  const said = () => p.run<string>("document.querySelector('.guide .words').innerText.replace(/\\n/g,' · ')");
  await until("document.querySelector('.guide .go')");
  return { pc, p, until, whole, press, said, shot: async (name: string) => { if (shots) fs.writeFileSync(`${shots}/${name}-${size[0]}.png`, await p.picture()); }, stop: async () => { await p.stop(); pc.stop(); } };
}

// Every lesson, done by "Show me": whatever a move asks for has to be there on the real panel, in every shape of screen.
describe('the whole tutorial', { skip, timeout: 3_600_000, concurrency: process.env.CI ? 2 : 4 }, () => {
  for (const [size, lang, zoom] of [[[800, 360], 'es', 1], [[360, 800], 'en', 1], [[1280, 800], 'en', 1], [[800, 1280], 'es', 1], [[720, 340], 'en', 1.3], [[340, 720], 'es', 1.3]] as [[number, number], 'es' | 'en', number][])
    for (const half of [0, 1]) test(`${size.join(' × ')}, ${lang}${zoom > 1 ? ', large text' : ''}, ${half + 1}/2`, { timeout: process.env.CI ? 600_000 : 200_000 }, async () => {
      const i = lang === 'es' ? 0 : 1, next = ['Seguir', 'Continue'][i], later = 3;
      const big = zoom > 1 ? `addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize='calc(${16 * zoom}px * var(--scale))';const s=document.createElement('style');s.textContent='.learn{font-size:${16 * zoom}px!important}';document.head.append(s)});` : '';
      const { pc, p, until, whole, press, stop, shot } = await learning(size, `all&first=1&lang=${lang}`, app + big);
      try {
        await whole('cover'); await shot(`learn-${lang}-cover`); await press(['Ver todos los temas', 'See every topic'][i]);
        for (const topic of chapters.map((_, n) => n).filter((n) => (half ? n >= later : n < later))) {
        await until("document.querySelector('.choices.topics')"); await whole(`topics ${topic}`); if (topic % later === 0) await shot(`learn-${lang}-topics-${half}`);
        await p.run(`document.querySelector('.learn [data-topic="${topic}"]').click()`);
        for (const l of lessons.filter((x) => x.chapter === topic)) {
          for (const [n, m] of l.moves.entries()) {
            const words = JSON.stringify(m.say[i]);
            await until(`document.querySelector('.guide .words').textContent.includes(${words})&&!document.querySelector('.guide .go').disabled`);
            await until("document.querySelector('.ring[style*=left]')||document.querySelector('.learn-card')"); await p.wait(120);
            await whole(`${l.id} ${n}`); await shot(`learn-${lang}-${String(lessons.indexOf(l)).padStart(2, '0')}-${l.id}-${n}`);
            // With an ordinary size of text, what it asks for can always be done, not only seen.
            if (zoom === 1) assert.equal(await p.run("document.querySelector('.guide .go').classList.contains('calm')"), m.how !== 'look', `${l.id} ${n} can be done`);
            await p.run("document.querySelector('.guide .go').click()");
            // On a small screen the stores are behind a button of their own.
            if (m.at.includes('.which')) { await p.wait(1300); if (await p.run(`!document.querySelector('.guide.done')&&document.querySelector('.guide .words').textContent.includes(${words})`)) await p.run("document.querySelector('.guide .go').click()"); }
            await until(n + 1 < l.moves.length ? `!document.querySelector('.guide .words').textContent.includes(${words})` : "document.querySelector('.guide.done')", 60);
          }
          if (l.id === 'music') await until("document.querySelector('.music .cover img')?.naturalWidth > 0");
          await whole(`${l.id} done`); await shot(`learn-${lang}-${String(lessons.indexOf(l)).padStart(2, '0')}-${l.id}-ok`);
          assert.ok(await p.run(`document.querySelector('.guide .words').textContent.includes(${JSON.stringify(l.ok[i])})`), l.id);
          await press(next);
        }
        }
        await until("document.querySelector('.choices.topics')");
        assert.equal(await p.run("document.querySelectorAll('.choices.topics small.all').length"), half ? chapters.length - later : later, 'what was seen is marked');
        assert.deepEqual(p.errors, []); assert.deepEqual(pc.asked, [], 'nothing reaches the PC');
        assert.deepEqual(await p.run("performance.getEntriesByType('resource').map(x=>x.name).filter(x=>x.includes('/api/')||!x.startsWith(location.origin+'/')&&!x.startsWith('data:'))"), [], 'nor is anything asked of it');
        await press(['Saltar', 'Skip'][i]); await until("localStorage.left==='begin'");
      } finally { await stop(); }
    });
});

test('someone new: eight steps, then their PC or the topics', { skip, timeout: 90_000 * patience }, async () => {
  assert.equal(essential.length, 8);
  await Promise.all(([[800, 360], [360, 800]] as [number, number][]).map(async (size) => {
    const { pc, p, until, whole, press, stop, shot } = await learning(size, 'all&first=1&lang=es');
    try {
      assert.deepEqual(await p.run("[...document.querySelectorAll('.steps button')].map(x=>x.lastChild.textContent)"), essential.map(([, name]) => name[0])); await whole('steps');
      await press('Empezar');
      for (const [n, [id]] of essential.entries()) {
        const l = lessons.find((x) => x.id === id)!;
        await until(`document.querySelector('.guide .words').textContent.includes('Lo esencial · ${n + 1}/8')`);
        for (const m of l.moves) { const words = JSON.stringify(m.say[0]); await until(`document.querySelector('.guide .words').textContent.includes(${words})&&!document.querySelector('.guide .go').disabled&&document.querySelector('.ring[style*=left]')`); await p.run("document.querySelector('.guide .go').click()"); await until(`!document.querySelector('.guide .words').textContent.includes(${words})`); }
        await until("document.querySelector('.guide.done')"); await press('Seguir');
      }
      await until("document.querySelector('.ends')"); await whole('end'); await shot('learn-end');
      await p.run("document.querySelector('.learn [data-more]').click()"); await until("document.querySelector('.choices.topics')"); assert.match(await p.run<string>("document.querySelector('.sheet-of p').textContent"), /^8 de \d+ vistas$/);
      assert.deepEqual(p.errors, []); assert.deepEqual(pc.asked, []);
    } finally { await stop(); }
  }));
});

// The same with a finger, by who is learning: each gesture there is, and what is not asked for does nothing.
for (const part of ['using', 'designing']) test(`the tutorial with a finger, ${part}`, { skip, timeout: process.env.CI ? 400_000 : 120_000 }, async () => {
  const { pc, p, until, stop } = await learning([800, 360], 'all&first=1&lang=es');
  const ring = () => p.run<[number, number, number, number]>("(()=>{const r=document.querySelector('.ring[style*=left]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width,r.height]})()");
  const tap = async (x: number, y: number, ms = 40) => { await p.touch('touchStart', x, y); await p.wait(ms); await p.touch('touchEnd'); };
  const saying = (id: string, n = 0) => until(`document.querySelector('.guide .words').textContent.includes(${JSON.stringify(lessons.find((l) => l.id === id)!.moves[n].say[0])})&&document.querySelector('.ring[style*=left]')`);
  const done = () => until("document.querySelector('.guide.done')");
  const jump = async (id: string) => { while (!(await p.run<boolean>(`document.querySelector('.guide .words').textContent.includes(${JSON.stringify(lessons.find((l) => l.id === id)!.title[0])})`))) { await p.run(`(document.querySelector('.learn [data-topic="${lessons.find((l) => l.id === id)!.chapter}"]')??document.querySelector('.guide.done .go')??document.querySelector('.guide .go:not(:disabled)'))?.click()`); await p.wait(150); } await saying(id); await p.wait(350); };
  const slide = async (x: number, y: number, tx: number, ty: number, hold = 0) => { await p.touch('touchStart', x, y); await p.wait(hold); for (let i = 1; i <= 12; i++) { await p.touch('touchMove', x + (tx - x) * i / 12, y + (ty - y) * i / 12); await p.wait(20); } await p.wait(120); await p.touch('touchEnd'); };
  try {
    await p.run("document.querySelector('.learn [data-topics]').click()"); await until("document.querySelector('.choices.topics')"); await p.run(`document.querySelector('.learn [data-topic="${lessons.find((l) => l.id === (part === 'using' ? 'pages' : 'edit'))!.chapter}"]').click()`);
    if (part === 'using') {
    await saying('pages'); await p.wait(400);
    // Something else of the panel: it says no, and nothing opens.
    await tap(716, 17); await p.wait(300); assert.equal(await p.run("!!document.querySelector('[aria-modal=true]')"), false); assert.equal(await p.run("!!document.querySelector('.ring.nudge')"), true);
    await slide(600, 140, 150, 140); await saying('pages', 1); await p.wait(400);
    let [x, y, w, h] = await ring(); await tap(x, y); await done();
    await jump('buttons'); [x, y, w, h] = await ring(); await slide(x + w * .3, y, x - w * .3, y); await saying('buttons', 1); await p.wait(500); [x, y] = await ring(); await tap(x, y); await done();
    await jump('volume'); [x, y, w, h] = await ring(); await slide(x, y, x + w * .3, y); await done();
    } else {
    let [x, y] = [0, 0]; await jump('edit'); [x, y] = await ring(); await tap(x, y); await p.wait(300); assert.equal(await p.run("!!document.querySelector('.guide.done')||!!document.querySelector('.editor')"), false, 'a tap is not a hold');
    await tap(x, y, 900); await saying('edit', 1); await p.wait(400);
    [x, y] = await ring(); await slide(x, y, 400, await p.run<number>('document.body.clientHeight-30'), 400); await done();
    await jump('size'); [x, y] = await ring(); await tap(x, y); await saying('size', 1); await p.wait(300); [x, y] = await ring(); await tap(x, y); await saying('size', 2); await p.wait(400); [x, y] = await ring(); await tap(x, y); await done();
    await jump('lock'); [x, y] = await ring(); await tap(x, y); await saying('lock', 1); await p.wait(300); [x, y] = await ring(); await tap(x, y, 1100); await done();
    // Back goes to the lesson before, and never out.
    const cancelled = await p.run<boolean>("!dispatchEvent(new Event('phonedeck-menu',{cancelable:true}))"); assert.equal(cancelled, true); await saying('profiles');
    }
    assert.deepEqual(p.errors, []); assert.deepEqual(pc.asked, []);
    assert.deepEqual(await p.run('Object.keys(Object.getPrototypeOf(localStorage))'), []);
    await p.run("[...document.querySelectorAll('.guide button')].find(b=>b.textContent==='Saltar todo').click()"); await until("localStorage.left==='begin'");
  } finally { await stop(); }
});

test('only what is new, after updating', { skip, timeout: 60_000 * patience }, async () => {
  const { p, until, whole, press, shot, stop } = await learning([800, 360], '0.5.0&first=1&lang=es');
  try {
    const news = lessonsSince('0.5.0', true);
    assert.deepEqual(await p.run("[...document.querySelectorAll('.sheet-of li')].map(x=>x.textContent.trim())"), news.map((l) => l.title[0])); await whole('news'); await shot('news');
    await press('Empezar'); await until(`document.querySelector('.guide .words').textContent.includes(${JSON.stringify(news[0].moves[0].say[0])})`);
    await press('Saltar todo'); await until(`localStorage.left==='begin'&&localStorage.done===${JSON.stringify(version)}`);
  } finally { await stop(); }
});

test('in a browser: all of it for someone new, once', { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage("try{if(!localStorage.once){localStorage.once='1';delete localStorage.taught}}catch{}");
  const until = async (what: string) => { for (let i = 0; i < 80 * patience; i++) { /* between two pages there is nobody to answer */ if (await p.run<boolean>(`!!(${what})`).catch(() => false)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  try {
    await p.size(800, 360); await p.open(pc.url);
    await until("document.querySelector('.learn .steps')&&new URLSearchParams(location.search).get('learn')==='all'");
    await p.run("[...document.querySelectorAll('.guide button')].find(b=>/^(Saltar( todo)?|Skip( all)?)$/.test(b.textContent)).click()");
    await until("!location.search&&document.querySelector('.pager article.cell')"); assert.equal(await p.run('localStorage.taught'), version);
    await p.open(`${pc.url}?again`); await until("document.querySelector('.pager article.cell')"); await p.wait(700);
    assert.equal(await p.run("!!document.querySelector('.learn')"), false);
    // The one who had the last version without a tutorial.
    await p.run("delete localStorage.once;localStorage.guide='1'"); await p.open(pc.url); await until("new URLSearchParams(location.search).get('learn')==='0.5.0'&&document.querySelector('.sheet-of li')");
    assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});

for (const size of [[800, 360], [390, 800]] as [number, number][]) test(`a newer version is told once, ${size.join(' × ')}`, { skip, timeout: 60_000 * patience }, async () => {
  const pc = await demo(), p = await openPage(''), until = async (what: string) => { for (let i = 0; i < 150 * patience; i++) { if (await p.run<boolean>(`!!(${what})`)) return; await p.wait(100); } throw new Error(`never: ${what}`); };
  pc.sets({ updates: true });
  pc.online((url) => (url.includes('api.github.com') ? { body: JSON.stringify({ tag_name: 'v9.1.0', body: '## Novedades\n- **Algo nuevo:** así es\n- **Otra cosa:** también\n## What\'s new\n- **Something new:** it is\n- **Another:** too' }), head: { 'X-Status': '200' } } : undefined));
  try {
    await p.size(...size); await p.open(pc.url); await until("document.querySelector('.pop li')"); await p.wait(300);
    if (shots) fs.writeFileSync(`${shots}/update-${size[0]}.png`, await p.picture());
    const at = await p.run<number[]>("(()=>{const r=document.querySelector('.pop').getBoundingClientRect();return [r.left+r.right-innerWidth,r.top+r.bottom-innerHeight,r.left,r.top]})()");
    assert.ok(Math.abs(at[0]) < 2 && Math.abs(at[1]) < 2 && at[2] >= 0 && at[3] >= 0, `in the middle: ${at}`);
    assert.equal(await p.run("document.querySelectorAll('.pop li').length"), 2);
    await p.run("[...document.querySelectorAll('.pop button')].find(b=>/^(Más tarde|Later)$/.test(b.textContent)).click()"); await until("!document.querySelector('.pop')");
    if (shots) fs.writeFileSync(`${shots}/update-chip-${size[0]}.png`, await p.picture());
    // Again on another day: only its button, whole in the header, which opens it.
    await p.open(`${pc.url}?again`); await until("document.querySelector('header .new')"); await p.wait(600); assert.equal(await p.run("!!document.querySelector('.pop')"), false);
    assert.equal(await p.run("(()=>{const r=document.querySelector('header .new').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=30})()"), true);
    await p.run("document.querySelector('header .new').click()"); await until("document.querySelector('.pop li')"); assert.deepEqual(p.errors, []);
  } finally { await p.stop(); pc.stop(); }
});
