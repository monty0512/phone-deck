import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { Store } from '../agent/config.ts';
import { canAnswer, readPages } from '../agent/pages.ts';
import { drawn, freeCells } from '../web/src/screens.ts';
import { allPages, defaultPages, inside, laterPages, livePage, maxStack, oldPages, place, sevenPages } from '../shared/layout.ts';

const page = (patch: object = {}) => ({ id: 'p', name: 'Mine', phone: [place('a', 'cpu')], tablet: [], fine: true, ...patch });
const bad = (widget: object) => () => readPages([page({ phone: [{ ...place('a', 'cpu'), ...widget }] })]);

test('a layout is checked field by field', () => {
  assert.deepEqual(readPages(defaultPages()), defaultPages());
  assert.deepEqual(readPages([page({ extra: 1 })]), [page()]);
  assert.throws(bad({ type: 'nope' }), /pages\.0\.phone\.0\.type/);
  assert.throws(bad({ w: 25 }), /\.w/);
  assert.throws(bad({ h: 0 }), /\.h/);
  assert.throws(bad({ narrow: 25 }), /\.narrow/);
  assert.throws(bad({ accent: 'red;x' }), /\.accent/);
  assert.throws(() => readPages([page({ phone: [place('a', 'cpu'), place('a', 'mem')] })]), /phone\.id/);
  assert.throws(() => readPages([page(), page()]));
  assert.throws(() => readPages([]));
  // Only the original pages have a name of their own.
  assert.throws(() => readPages([page({ name: '' })]), /name/);
  assert.equal(canAnswer(oldPages()), true);
  assert.equal(canAnswer([page()]), false);
  assert.equal(readPages([page({ fit: false })])[0].fit, false);
  assert.throws(() => readPages([page({ fit: 'yes' })]), /fit/);
});

test('a stack holds widgets, and only one level of them', () => {
  const stack = (list: object[], more: object = {}) => [page({ phone: [{ ...place('s', 'stack', 2), stack: list, turn: 15, ...more }] })];
  const good = readPages(stack([place('a', 'cpu'), { ...place('b', 'agents'), extra: 1 }]));
  assert.deepEqual(good[0].phone[0].stack, [place('a', 'cpu'), place('b', 'agents')]);
  assert.equal(good[0].phone[0].turn, 15);
  assert.deepEqual(inside(good[0].phone).map((w) => w.type), ['cpu', 'agents']);
  assert.equal(canAnswer(good), true);
  assert.deepEqual(readPages([page({ phone: [place('s', 'stack')] })])[0].phone[0].stack, []);
  assert.throws(() => readPages(stack([{ ...place('x', 'stack'), stack: [] }])), /stack\.0\.type/);
  assert.throws(() => readPages(stack([place('a', 'cpu'), place('a', 'mem')])), /phone\.id/);
  assert.throws(() => readPages(stack([place('s', 'cpu')])), /phone\.id/);
  assert.throws(() => readPages(stack([{ ...place('a', 'cpu'), accent: 'red' }])), /accent/);
  assert.throws(() => readPages(stack([], { turn: 7 })), /turn/);
  assert.throws(() => readPages(stack(Array.from({ length: maxStack + 1 }, (_, i) => place(`w${i}`, 'cpu')))), /stack/);
  assert.equal('stack' in readPages([page({ phone: [{ ...place('a', 'cpu'), stack: [place('b', 'cpu')] }] })])[0].phone[0], false);
});

test('pages added later (Tasks, Market) are offered once to a design made before them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-pages-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ pages: [page()] }));
  const store = new Store(dir);
  assert.deepEqual(store.config.pages.map((p) => p.id), ['p', 'tasks', 'market', 'desk', 'meetings', 'liveApp']);
  store.config.pages = [page()];
  store.save();
  assert.deepEqual(new Store(dir).config.pages.map((p) => p.id), ['p']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the live app page comes to the designs there were, and only once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-pages-')), ids = (list: { id: string }[] | null) => list?.map((p) => p.id);
  const were = sevenPages().filter((p) => p.id !== 'liveApp'), after = [...were, livePage()], added = ['tasks', 'market', 'desk', 'meetings'];
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ pages: were, added, devices: [{ id: 'd1', name: 'x', pages: were, theme: '' }, { id: 'd2', name: 'y', pages: null, theme: '' }] }));
  const store = new Store(dir);
  assert.deepEqual(ids(store.config.pages), ids(after));
  assert.deepEqual(ids(store.config.devices[0].pages), ids(after));
  assert.equal(store.config.devices[1].pages, null);
  store.config.pages = were; store.config.devices[0].pages = were; store.save();
  const again = new Store(dir);
  assert.deepEqual([ids(again.config.pages), ids(again.config.devices[0].pages)], [ids(were), ids(were)]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the sections someone starts with, and that nobody who had others gets them', () => {
  assert.deepEqual(defaultPages().map((p) => p.id), ['home', 'control', 'music', 'games', 'myday', 'catchup', 'mypc']);
  const of = (id: string) => inside(defaultPages().find((p) => p.id === id)!.phone).map((w) => w.type);
  assert.deepEqual([of('control'), of('games'), of('myday'), of('catchup'), of('mypc')], [['buttons', 'knob', 'knob', 'mixer'], ['games'], ['calendar', 'calendar', 'notes'], ['news', 'sports'], ['windows', 'mixer', 'clipboard', 'system']]);
  // Those of before can still be added, and each section is there once.
  const all = allPages().map((p) => p.id); assert.equal(new Set(all).size, all.length); for (const p of sevenPages()) assert.ok(all.includes(p.id), p.id);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-pages-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ pages: sevenPages(), added: [...Object.keys(laterPages), 'ai-v2', 'profiles-v2'] }));
  assert.deepEqual(new Store(dir).config.pages, readPages(sevenPages()));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the settings are no longer a section: it goes from every design, and one with anything else in it stays', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-pages-')), settings = page({ id: 'config', name: '', phone: [place('config', 'config', 8, 4)], tablet: [place('config', 'config', 12, 8)] });
  const mixed = { ...settings, phone: [...settings.phone, place('clock', 'clock')] };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ pages: [page(), settings], added: Object.keys(laterPages), devices: [{ id: 'd1', name: 'x', pages: [page(), mixed], theme: '' }] }));
  const store = new Store(dir);
  assert.deepEqual(store.config.pages.map((p) => p.id), ['p']);
  assert.deepEqual(store.config.devices[0].pages!.map((p) => p.id), ['p', 'config']);
  assert.equal(readPages([settings]).length, 1, 'a panel is never left with nothing');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a layout is kept, and a damaged one does not cost the other settings', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskpilot-pages-'));
  const store = new Store(dir);
  const first = store.config.pages.length; assert.ok(first >= 6);
  store.config.settings.theme = 'amber';
  store.config.pages = [page()];
  store.save();
  assert.deepEqual(new Store(dir).config.pages, [page()]);
  const file = path.join(dir, 'config.json');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"cpu"', '"nope"'));
  const error = console.error;
  console.error = () => {};
  const { config } = new Store(dir);
  console.error = error;
  assert.deepEqual([config.settings.theme, config.pages.length], ['amber', first]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('market prices are read from Yahoo’s answers, and bad symbols are refused', async () => {
  const { readChart, readSearch, isSymbol } = await import('../shared/market.ts');
  const body = { chart: { result: [{ meta: { regularMarketPrice: 110, chartPreviousClose: 100, currency: 'USD', instrumentType: 'ETF', shortName: 'Fund',
    currentTradingPeriod: { regular: { start: 1000, end: 2000 } } }, indicators: { quote: [{ close: [100, null, 105, 110] }] } }] } };
  const q = readChart('VOO', body, 1500 * 1000)!;
  assert.equal(q.pct, 10);
  assert.deepEqual(q.series, [100, 105, 110]);
  assert.equal(q.open, true);
  assert.equal(readChart('VOO', body, 3000 * 1000)!.open, false);
  assert.equal(readChart('X', { chart: { result: [] } }), null);
  assert.deepEqual(readSearch({ quotes: [{ symbol: 'BTC-USD', shortname: 'Bitcoin USD', quoteType: 'CRYPTOCURRENCY' }, { symbol: 'bad symbol!', quoteType: 'EQUITY' }] }).map((f) => f.symbol), ['BTC-USD']);
  assert.ok(isSymbol('USDCOP=X') && isSymbol('^GSPC') && !isSymbol('a/b') && !isSymbol(''));
});

test('a notification says which app wrote, and whether someone is calling', async () => {
  const { chatApp, isCall } = await import('../shared/notices.ts');
  assert.equal(chatApp('Microsoft Teams'), 'teams');
  assert.equal(chatApp('WhatsApp'), 'whatsapp');
  assert.equal(chatApp('NVIDIA App'), null);
  // Which chat it leads to is worked out on the PC: test/notices.test.ts.
  assert.ok(isCall({ app: 'WhatsApp', who: 'Ana', text: 'Llamada de voz entrante' })); assert.ok(isCall({ app: 'Microsoft Teams', who: 'Ana is calling you', text: '' }));
  assert.ok(!isCall({ app: 'WhatsApp', who: 'Ana', text: 'Te llamo luego por la llamada de ayer' })); assert.ok(!isCall({ app: 'Correo', who: 'Ana', text: 'Incoming call' }));
});

test('notes change only in ways that make sense, and file names from a phone are made safe', async () => {
  const { changeNotes, readNotes } = await import('../agent/desk.ts');
  const { safeName } = await import('../shared/desk.ts');
  let n = 0;
  const id = () => `n${++n}`;
  let notes = changeNotes([], { op: 'add', text: '  Comprar cable  ' }, id)!;
  notes = changeNotes(notes, { op: 'add', text: 'Revisar PR' }, id)!;
  assert.deepEqual(notes.map((x) => x.text), ['Revisar PR', 'Comprar cable']);
  assert.equal(changeNotes(notes, { op: 'add', text: '   ' }, id), null);
  notes = changeNotes(notes, { op: 'toggle', id: 'n1' }, id)!;
  assert.equal(notes.find((x) => x.id === 'n1')!.done, true);
  assert.deepEqual(changeNotes(notes, { op: 'clear' }, id)!.map((x) => x.id), ['n2']);
  assert.equal(changeNotes(notes, { op: 'toggle', id: 'nope' }, id), null);
  assert.equal(changeNotes(notes, { op: 'hack' }, id), null);
  assert.deepEqual(readNotes([{ id: 'a', text: 'x', done: false, at: 1 }, { id: 3 }, 'bad']).length, 1);
  assert.equal(safeName('..\\..\\Windows\\win.ini'), 'win.ini');
  assert.equal(safeName('foto:1?.jpg'), 'foto_1_.jpg');
  assert.match(safeName('CON'), /^archivo-/);
  assert.match(safeName('...'), /^archivo-/);
});

test('profiles can change the panel theme and page, and new steps are checked', async () => {
  const { readSteps, runSteps } = await import('../agent/control.ts');
  const steps = readSteps([{ type: 'brightness', value: 40 }, { type: 'theme', theme: 'amber' }, { type: 'page', page: 'desk' }, { type: 'close', name: 'Steam' }]);
  assert.throws(() => readSteps([{ type: 'brightness', value: 140 }]), /steps\.0/);
  assert.throws(() => readSteps([{ type: 'close', name: 'a\\b' }]), /steps\.0/);
  assert.throws(() => readSteps([{ type: 'theme', theme: 'nope' }]), /steps\.0/);
  const did: string[] = [];
  const desktop = { setBrightness: async (_: string, v: number) => (did.push(`b${v}`), true), closeNamed: async (n: string) => (did.push(`c${n}`), true) } as any;
  const r = await runSteps(steps, { desktop, obs: {} as any, media: async () => true, pomodoro: () => {}, theme: (th) => did.push(`t${th}`) });
  assert.deepEqual(r, { ok: true, step: 4, page: 'desk' });
  assert.deepEqual(did, ['b40', 'tamber', 'cSteam']);
});

test('a profile goes on and off: what it changed comes back, and what the next one sets is left to it', async () => {
  const { defaultProfiles, offSteps, onSteps, readBefore, readProfiles, programOf } = await import('../shared/profiles.ts');
  const [work, game, night] = defaultProfiles(true);
  assert.deepEqual(readProfiles([work, game, night])?.map((p) => p.name), ['Trabajo', 'Juego', 'Noche']);
  assert.equal(readProfiles([work, work]), null);
  assert.equal(readProfiles([{ ...work, brightness: 140 }]), null);
  assert.equal(readProfiles([{ ...work, close: ['a\\b'] }]), null);
  assert.deepEqual(onSteps(night).map((s) => s.type), ['brightness', 'audio', 'theme']);
  const before = readBefore({ brightness: [{ id: 'A', value: 70 }, { id: 'B', value: 100 }], volume: 40, mic: false, output: null, display: 'extend', theme: 'c-x1' })!;
  assert.ok(before);
  assert.deepEqual(offSteps(night, before), [
    { type: 'brightness', value: 70, screen: 'A' }, { type: 'brightness', value: 100, screen: 'B' },
    { type: 'audio', target: 'master', action: 'set', volume: 40 }, { type: 'theme', theme: 'c-x1' },
  ]);
  // Night → Work: Work sets brightness and theme itself, so only the volume goes back.
  assert.deepEqual(offSteps(night, before, work), [{ type: 'audio', target: 'master', action: 'set', volume: 40 }]);
  const steam = { ...game, open: [{ target: 'C:\\Games\\Steam\\steam.exe', name: 'Steam' }], closeOnOff: true };
  assert.deepEqual(offSteps(steam, before).at(-1), { type: 'close', name: 'steam' });
  assert.equal(programOf('shell:AppsFolder\\Spotify'), '');
  assert.equal(readBefore({ ...before, theme: 'nope' }), null);
});

test('a phone page keeps the editor\'s sizes and goes on to another screen when it no longer fits', async () => {
  const { rowsFor, screensOf } = await import('../web/src/screens.ts');
  const shape = { form: 'phone' as const, columns: 4 };
  assert.equal(rowsFor(309, 17.5), 4);
  assert.equal(rowsFor(760, 17.5), 12);
  const w = (type: string, cols: number, h: number, i: number) => ({ id: `w${i}`, type, w: cols, h }) as any;
  const home = [w('clock', 1, 2, 0), w('weather', 1, 1, 1), w('media', 2, 2, 2), w('cpu', 1, 1, 3), w('gpu', 2, 1, 4), w('mem', 1, 1, 5)];
  const at = (s: any[]) => s.map((x) => `${x.w.type}@${x.row},${x.col}+${x.cols}x${x.rows}`);
  assert.deepEqual(screensOf(home, shape, 2).map(at), [
    ['clock@1,1+1x2', 'weather@1,2+1x1', 'media@1,3+2x2', 'cpu@2,2+1x1'],
    ['gpu@1,1+2x1', 'mem@1,3+1x1'],
  ]);
  // Taller than the screen: it takes the whole height.
  assert.deepEqual(screensOf([w('notes', 2, 5, 0)], shape, 2).map(at), [['notes@1,1+2x2']]);
  // A widget fills a gap left earlier on the screen instead of going to the next one.
  const gap = [w('clock', 1, 1, 0), w('cpu', 1, 1, 0), w('gpu', 1, 1, 0), w('weather', 2, 1, 0), w('mem', 1, 1, 0), w('media', 1, 2, 0)];
  assert.deepEqual(screensOf(gap, shape, 2).map(at), [
    ['clock@1,1+1x1', 'cpu@1,2+1x1', 'gpu@1,3+1x1', 'weather@2,1+2x1', 'mem@2,3+1x1', 'media@1,4+1x2'],
  ]);
});

test('an upright phone screen is filled edge to edge, with no holes or empty rows', async () => {
  const { fillScreen, screensOf } = await import('../web/src/screens.ts');
  // As wide as two of these: the grid's own number of columns does not matter here.
  const shape = { form: 'phone' as const, columns: 2 };
  const w = (type: string, cols: number, h: number, i: number) => ({ id: `w${i}`, type, w: cols, h }) as any;
  const at = (s: any[]) => s.map((x) => `${x.w.type}@${x.row},${x.col}+${x.cols}x${x.rows}`);
  // News across, the weather beside a hole, sports below: the weather takes the hole, and 5 rows become 4.
  const [screen] = screensOf([w('news', 4, 2, 0), w('weather', 1, 1, 1), w('sports', 2, 1, 2)], shape, 5);
  const filled = fillScreen(screen, 2);
  assert.equal(filled.rows, 4);
  assert.deepEqual(at(filled.spots), ['news@1,1+2x2', 'weather@3,1+2x1', 'sports@4,1+2x1']);
  // A tall widget beside short ones: the short one below a hole grows into it.
  const [tall] = screensOf([w('clock', 1, 2, 0), w('cpu', 1, 1, 1), w('mem', 1, 1, 2), w('gpu', 1, 1, 3)], shape, 3);
  const t = fillScreen(tall, 2);
  assert.equal(t.rows, 3);
  for (const s of t.spots) assert.ok(s.col + s.cols - 1 <= 2 && s.row + s.rows - 1 <= 3);
  const cells = t.spots.reduce((n, s) => n + s.cols * s.rows, 0);
  assert.equal(cells, 6, 'every cell of the screen is used');
});

test('the AI page gets its new widgets once, without losing what was arranged', async () => {
  const { growAi, morePages } = await import('../shared/layout.ts');
  const w = (type: string, width = 1) => ({ id: type, type, title: '', accent: '', background: '', plain: false, w: width * 2, h: 2 });
  const page = (phone: any[]) => [{ ...morePages().find((p) => p.id === 'ai')!, phone, tablet: [] }] as any;
  const first = growAi(page([w('claude'), w('copilot'), w('codex'), w('github'), w('agents', 4)]));
  assert.deepEqual(first[0].phone.map((x) => x.type), morePages().find((p) => p.id === 'ai')!.phone.map((x) => x.type));
  assert.deepEqual(growAi(page([w('claude', 2), w('github')]))[0].phone.map((x) => x.type), ['ask', 'claude', 'github', 'usage']);
  assert.deepEqual(growAi(first), first);
});

test('a page saved with the first grid comes out the same size in the fine one, once', () => {
  const old = { id: 'p', name: 'Mine', phone: [{ ...place('a', 'cpu', 2, 1), h: 1 }, { ...place('s', 'stack', 4, 2), h: 2, stack: [{ ...place('b', 'mem', 1), h: 1 }] }], tablet: [{ ...place('a', 'cpu', 6, 4), h: 3 }] };
  const [now] = readPages([old]);
  assert.deepEqual([...now.phone, ...now.phone[1].stack!, ...now.tablet].map((w) => [w.w, w.h, w.narrow]), [[4, 2, 2], [8, 4, 4], [2, 2, 0], [12, 6, 8]]);
  assert.equal(now.fine, true);
  assert.deepEqual(readPages([now]), [now]);
  assert.throws(() => readPages([{ ...old, phone: [{ ...place('a', 'cpu', 13), h: 1 }] }]), /\.w/);
});

test('the place of a widget is kept, checked, and not taken inside a stack', () => {
  const at = { x: 3, y: 1, s: 0, r: 4 }, up = { x: 0, y: 2, s: 1, r: 10, w: 4, h: 3 };
  const [kept] = readPages([page({ phone: [{ ...place('a', 'cpu'), at: { ...at, extra: 1 }, up }] })]);
  assert.deepEqual([kept.phone[0].at, kept.phone[0].up], [at, up]);
  assert.throws(bad({ at: { ...at, x: 24 } }), /\.at\.x/);
  assert.throws(bad({ at: { ...at, y: -1 } }), /\.at\.y/);
  assert.throws(bad({ up: { ...up, w: 25 } }), /\.up\.w/);
  assert.throws(bad({ up: at }), /\.up\.w/);
  assert.equal('at' in readPages([page({ phone: [{ ...place('s', 'stack'), stack: [{ ...place('b', 'cpu'), at }] }] })])[0].phone[0].stack![0], false);
});

test('there can be as many pages as wanted', () => {
  const many = Array.from({ length: 60 }, (_, i) => page({ id: `p${i}`, name: `Page ${i}` }));
  assert.equal(readPages(many).length, 60);
});

test('a design for what it is used for: one, several, everything or nothing', async () => {
  const { basePages, compose, focuses, keptBefore, remember } = await import('../shared/designs.ts');
  // The base of each system: its sections, each on one screen with nothing left over, and no widget in two of them.
  for (const [system, ids] of [['windows', 'home games perf music catchup myday mypc'], ['mac', 'home pg_work music catchup myday mypc'], ['linux', 'home system tasks music catchup myday mypc']] as const) {
    const base = basePages(system); assert.equal(base.map((p) => p.id).join(' '), ids); assert.deepEqual(readPages(structuredClone(base)), base);
    const types = base.flatMap((p) => [...new Set(p.phone.map((w) => w.type))]); assert.equal(new Set(types).size, types.length, `${system}: ${types}`);
    for (const p of base) for (const [list, shape, rows] of [[p.phone, { form: 'phone', columns: 8 }, 4], [p.tablet, { form: 'tablet', columns: 12 }, 8]] as const) {
      const all = drawn(list, shape, rows); assert.equal(all.length, 1, `${system} ${p.id} ${shape.form}`); assert.deepEqual(freeCells(all[0], shape.columns), [], `${system} ${p.id} ${shape.form}`);
    }
  }
  // Any mix is valid, has no page twice and can be changed from the phone.
  for (let mix = 0; mix < 2 ** focuses.length; mix++) {
    const chosen = focuses.filter((_, i) => mix & (1 << i)), pages = compose(chosen);
    assert.deepEqual(readPages(structuredClone(pages)), pages, chosen.join());
    assert.ok(!pages.some((p) => p.id === 'config'), 'the settings are no longer a section');
    assert.equal(new Set(pages.map((p) => p.id)).size, pages.length);
  }
  assert.deepEqual(compose([]).map((p) => p.id), ['home']);
  assert.deepEqual(compose([...focuses]), basePages('windows'));
  // The first one chosen comes first.
  assert.equal(compose(['games', 'music'])[1].id, 'games');
  assert.equal(compose(['music', 'games'])[1].id, 'music');
  // The last three of each, never the same one twice.
  let list: any[] = [];
  const design = (n: number) => [{ ...defaultPages()[0], name: `d${n}` }];
  for (let n = 0; n < 9; n++) list = remember(list, 'a', design(n), design(n + 1), n);
  list = remember(list, 'b', design(1), design(2), 20);
  assert.equal(list.filter((b) => b.whose === 'a').length, keptBefore);
  assert.equal(list.filter((b) => b.whose === 'b').length, 1);
  assert.equal(remember(list, 'a', design(1), design(1), 30), list);
});
