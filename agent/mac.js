// What only macOS's own frameworks know: what is playing in any app, the windows, the keys and the sound for the
// visualizer. It runs in the Mac's own osascript (JavaScript for Automation), so nothing has to be installed.
//   serve            one line of JSON in, one line out, until its input ends (unix.pl asks)
//   tabs <json>      a browser's tabs, once
//   ear              what sounds, by pitch: one line about ten times a second
ObjC.import('Cocoa');
ObjC.import('CoreGraphics');
ObjC.import('ApplicationServices');

var stdout = $.NSFileHandle.fileHandleWithStandardOutput;
function say(o) { stdout.writeData($(JSON.stringify(o) + '\n').dataUsingEncoding(4)); }
function bind(name, back, args) { ObjC.bindFunction(name, [back, args]); }
function load(path) { return $.NSBundle.bundleWithPath(path).load; }
// null and undefined for what is not there, whatever kind of nothing the bridge gives.
function plain(x) { try { var v = ObjC.deepUnwrap(x); return v === undefined ? null : v; } catch (e) { return null; } }

// ---- What is playing: macOS itself keeps it for its own menu bar, for every app that plays ----
var remote = null;
function media() {
  if (remote === null) {
    remote = false;
    if (load('/System/Library/PrivateFrameworks/MediaRemote.framework')) {
      var c = $.NSClassFromString('MRNowPlayingRequest');
      if (c.js !== undefined && c.respondsToSelector('localNowPlayingItem')) remote = c;
      bind('MRMediaRemoteSendCommand', 'bool', ['int', 'id']);
      bind('MRMediaRemoteSetElapsedTime', 'void', ['double']);
      bind('MRMediaRemoteSetShuffleMode', 'void', ['int']);
      bind('MRMediaRemoteSetRepeatMode', 'void', ['int']);
    }
  }
  if (!remote) return { unknown: true };
  var item = remote.localNowPlayingItem;
  if (item.js === undefined) return {};
  var info = item.nowPlayingInfo;
  if (info.js === undefined) return {};
  var get = function (k) { return plain(info.objectForKey('kMRMediaRemoteNowPlayingInfo' + k)); };
  var title = get('Title');
  if (!title) return {};
  var playing = !!remote.localIsPlaying, at = Number(get('ElapsedTime')) || 0, stamp = get('Timestamp'), rate = Number(get('PlaybackRate')) || 1;
  // It says where the song was at a moment, not where it is now.
  if (playing && stamp) at += Math.max(0, (Date.now() - new Date(stamp).getTime()) / 1000) * rate;
  var length = Number(get('Duration')) || 0;
  if (!isFinite(length)) length = 0;
  if (length) at = Math.min(at, length);
  // 1 is off for both; 2 one song and 3 the list; 2 and 3 are the ways of shuffling. An app that says nothing has neither.
  var shuffle = Number(get('ShuffleMode')) || 0, repeat = Number(get('RepeatMode')) || 0;
  var client = remote.localNowPlayingPlayerPath.client;
  return { title: String(title), artist: String(get('Artist') || ''), album: String(get('Album') || ''), playing: playing, length: Math.round(length * 1000), at: Math.round(at * 1000),
    app: plain(client.displayName) || '', bundle: plain(client.parentApplicationBundleIdentifier) || plain(client.bundleIdentifier) || '', art: String(get('ArtworkIdentifier') || ''),
    shuffle: shuffle ? shuffle > 1 : null, repeat: { 1: 'off', 2: 'one', 3: 'all' }[repeat] || null };
}
/** The picture of what is playing, as its own app gave it. */
function art() {
  if (media().unknown) return {};
  if (!art.ready) { bind('MRMediaRemoteGetNowPlayingInfo', 'void', ['id', 'id']); art.ready = true; }
  var out = null;
  $.MRMediaRemoteGetNowPlayingInfo($.NSOperationQueue.mainQueue.underlyingQueue, ObjC.block(['void', ['id']], function (info) {
    out = {};
    if (info.js === undefined) return;
    var d = info.objectForKey('kMRMediaRemoteNowPlayingInfoArtworkData'), t = info.objectForKey('kMRMediaRemoteNowPlayingInfoTitle');
    if (t.js !== undefined) out.title = String(plain(t));
    if (d.js !== undefined && Number(d.length) > 100 && Number(d.length) < 5e6) out.data = d.base64EncodedStringWithOptions(0).js;
  }));
  spin(1.5, function () { return out; });
  return out || {};
}
function spin(secs, until) {
  var end = Date.now() + secs * 1000;
  while (Date.now() < end && !(until && until())) $.NSRunLoop.currentRunLoop.runModeBeforeDate('kCFRunLoopDefaultMode', $.NSDate.dateWithTimeIntervalSinceNow(0.05));
}
function mediaAct(o) {
  if (media().unknown) return { unknown: true };
  if (o.action === 'seek') { $.MRMediaRemoteSetElapsedTime((o.at || 0) / 1000); return { ok: true }; }
  if (o.action === 'shuffle') { $.MRMediaRemoteSetShuffleMode(o.mode === 'on' ? 3 : 1); return { ok: true }; }
  if (o.action === 'repeat') { $.MRMediaRemoteSetRepeatMode({ off: 1, one: 2, all: 3 }[o.mode] || 1); return { ok: true }; }
  var code = { toggle: 2, next: 4, previous: 5 }[o.action];
  return { ok: code !== undefined && !!$.MRMediaRemoteSendCommand(code, $()) };
}

// ---- Windows: which there are needs no permission; their titles and changing them do ----
bind('CGPreflightScreenCaptureAccess', 'bool', []);
bind('CGRequestScreenCaptureAccess', 'bool', []);
bind('_AXUIElementGetWindow', 'int', ['id', 'uint32 *']);
function attr(el, name) {
  var r = Ref();
  if ($.AXUIElementCopyAttributeValue(el, $(name), r) !== 0) return undefined;
  return ObjC.castRefToObject(r[0]);
}
function numberOf(el) { var r = Ref('uint32'); return $._AXUIElementGetWindow(el, r) === 0 ? r[0] : 0; }
function axWindows(pid) {
  var app = $.AXUIElementCreateApplication(pid);
  // An app that does not answer must not stop everything else.
  $.AXUIElementSetMessagingTimeout(app, 0.6);
  var list = attr(app, 'AXWindows'), out = [];
  if (list === undefined) return out;
  for (var i = 0; i < list.count; i++) out.push(list.objectAtIndex(i));
  return out;
}
function screenOf(b) {
  var all = $.NSScreen.screens, main = all.objectAtIndex(0).frame.size.height, x = b.X + b.Width / 2, y = main - (b.Y + b.Height / 2);
  for (var i = 0; i < all.count; i++) { var f = all.objectAtIndex(i).frame; if (x >= f.origin.x && x < f.origin.x + f.size.width && y >= f.origin.y && y < f.origin.y + f.size.height) return i; }
  return 0;
}
function windows() {
  var access = !!$.AXIsProcessTrusted(), screen = !!$.CGPreflightScreenCaptureAccess(), apps = {}, order = {}, out = [];
  var running = $.NSWorkspace.sharedWorkspace.runningApplications;
  for (var i = 0; i < running.count; i++) { var a = running.objectAtIndex(i); if (Number(a.activationPolicy) === 0) apps[a.processIdentifier] = { name: plain(a.localizedName) || '', file: plain(a.bundleURL.path) || '', hidden: a.hidden }; }
  // Front to back, and only those on screen.
  var seen = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0))) || [], front = 0;
  seen = seen.filter(function (w) { return w.kCGWindowLayer === 0 && apps[w.kCGWindowOwnerPID] && w.kCGWindowBounds.Width > 60 && w.kCGWindowBounds.Height > 60 && w.kCGWindowAlpha !== 0; });
  seen.forEach(function (w, n) { order[w.kCGWindowNumber] = n; });
  var add = function (id, pid, title, b, min, max) {
    out.push({ id: String(id), pid: Number(pid), title: title || '', app: apps[pid].name, exe: apps[pid].name, file: apps[pid].file, screen: String(b ? screenOf(b) + 1 : 1),
      min: !!min, max: !!max, front: false, x: b ? b.X : 0, y: b ? b.Y : 0, w: b ? b.Width : 0, h: b ? b.Height : 0 });
  };
  var done = {};
  if (access) {
    for (var pid in apps) {
      axWindows(Number(pid)).forEach(function (el) {
        var id = numberOf(el), sub = attr(el, 'AXSubrole');
        if (!id || done[id]) return;
        var min = attr(el, 'AXMinimized'), full = attr(el, 'AXFullScreen'), w = seen[order[id]];
        min = min !== undefined && min.js; full = full !== undefined && full.js;
        // Palettes and other parts of an app that are not a window of their own.
        if (sub !== undefined && sub.js !== 'AXStandardWindow' && sub.js !== 'AXDialog' && !w) return;
        var title = attr(el, 'AXTitle');
        done[id] = true;
        add(id, pid, title === undefined ? '' : plain(title), w && w.kCGWindowBounds, min || apps[pid].hidden, full);
      });
    }
  }
  seen.forEach(function (w) { if (!done[w.kCGWindowNumber] && !access) add(w.kCGWindowNumber, w.kCGWindowOwnerPID, w.kCGWindowName, w.kCGWindowBounds, false, false); });
  out.sort(function (a, b) { var x = order[a.id], y = order[b.id]; return (x === undefined ? 1e6 : x) - (y === undefined ? 1e6 : y); });
  var top = $.NSWorkspace.sharedWorkspace.frontmostApplication;
  if (top.js !== undefined) for (var k = 0; k < out.length; k++) if (out[k].pid === top.processIdentifier && !out[k].min) { out[k].front = true; break; }
  return { list: out, access: access, screen: screen };
}
function windowAct(o) {
  var id = Number(o.id), pid = Number(o.pid) || 0, app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
  if (!pid || app.js === undefined) return { ok: false };
  if (!$.AXIsProcessTrusted()) {
    // Bringing the whole app forward is the only thing that may be done.
    if (o.action === 'focus') return { ok: !!app.activateWithOptions(2) };
    return { ok: false, access: true };
  }
  var el = axWindows(pid).filter(function (w) { return numberOf(w) === id; })[0];
  if (!el) return { ok: false };
  var set = function (name, value) { return $.AXUIElementSetAttributeValue(el, $(name), $(value)) === 0; };
  var button = function (name) { var b = attr(el, name); return b !== undefined && $.AXUIElementPerformAction(b, $('AXPress')) === 0; };
  if (o.action === 'close') return { ok: button('AXCloseButton') };
  if (o.action === 'min') return { ok: set('AXMinimized', true) };
  if (o.action === 'max') { set('AXMinimized', false); return { ok: set('AXFullScreen', true) }; }
  if (o.action === 'next') return { ok: toNext(el) };
  if (o.action !== 'focus' && o.action !== 'restore') return { ok: false };
  var full = attr(el, 'AXFullScreen'), min = attr(el, 'AXMinimized');
  if (o.action === 'restore' && full !== undefined && full.js && !(min !== undefined && min.js)) return { ok: set('AXFullScreen', false) };
  if (app.hidden) app.unhide;
  set('AXMinimized', false);
  $.AXUIElementPerformAction(el, $('AXRaise'));
  set('AXMain', true);
  return { ok: !!app.activateWithOptions(2) };
}
/** To the next screen, at the same place of it. */
function toNext(el) {
  var all = $.NSScreen.screens;
  if (all.count < 2) return false;
  var w = attr(el, 'AXPosition');
  if (w === undefined) return false;
  var id = numberOf(el), info = (ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0))) || []).filter(function (x) { return x.kCGWindowNumber === id; })[0];
  if (!info) return false;
  var b = info.kCGWindowBounds, main = all.objectAtIndex(0).frame.size.height, from = screenOf(b), f = all.objectAtIndex(from).frame, t = all.objectAtIndex((from + 1) % all.count).frame;
  var x = t.origin.x + Math.max(0, Math.min(b.X - f.origin.x, t.size.width - 200)), y = main - (t.origin.y + t.size.height) + Math.max(25, Math.min(b.Y - (main - f.origin.y - f.size.height), t.size.height - 200));
  var p = floats([x, y]);
  bind('AXValueCreate', 'id', ['uint32', 'void *']);
  return $.AXUIElementSetAttributeValue(el, $('AXPosition'), $.AXValueCreate(1, p.mutableBytes)) === 0;
}

// ---- Keys ----
var flags = { shift: 1 << 17, ctrl: 1 << 18, alt: 1 << 19, win: 1 << 20, fn: 1 << 23 };
var layout = null;
/** Where a letter is on the keyboard in use: in a French one, not where in an American one. */
function place(char, code) {
  if (!char) return code;
  if (!layout) {
    layout = {};
    // Asked of the keys themselves: what each one writes.
    for (var k = 0; k < 50; k++) {
      var e = $.NSEvent.eventWithCGEvent($.CGEventCreateKeyboardEvent($(), k, true));
      var c = e.js === undefined ? '' : plain(e.charactersIgnoringModifiers);
      if (c && layout[c] === undefined) layout[c] = k;
    }
  }
  return layout[char] === undefined ? code : layout[char];
}
function key(o) {
  if (!$.AXIsProcessTrusted()) return { ok: false, access: true };
  var f = 0;
  o.mods.forEach(function (m) { f |= flags[m] || 0; });
  // The arrows and the F keys say so themselves, or some shortcuts of macOS do not notice them.
  if ([122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 115, 116, 117, 119, 121, 123, 124, 125, 126].indexOf(o.code) >= 0) f |= flags.fn;
  var code = place(o.char, o.code);
  [true, false].forEach(function (down) { var e = $.CGEventCreateKeyboardEvent($(), code, down); $.CGEventSetFlags(e, f); $.CGEventPost(0, e); });
  return { ok: true };
}

// ---- Permissions ----
function allow(o) {
  if (o.what === 'access') $.AXIsProcessTrustedWithOptions($({ AXTrustedCheckOptionPrompt: true }));
  if (o.what === 'screen') $.CGRequestScreenCaptureAccess();
  return { ok: true };
}

// ---- Where it sounds and what listens ----
var listens = false, named = {};
/** What an audio device says of itself: the numbers, or null. */
function told(id, what, scope, size) {
  var a = memory(asked(what, scope)), room = memory(new Uint32Array([size]).buffer), out = $.NSMutableData.dataWithLength(size);
  if ($.AudioObjectGetPropertyData(id, a.mutableBytes, 0, a.mutableBytes, room.mutableBytes, out.mutableBytes) !== 0) return null;
  var got = new DataView(unpacked(room, 4)).getUint32(0, true);
  return got ? unpacked(out, got) : new ArrayBuffer(0);
}
function four(t) { return (t.charCodeAt(0) << 24 | t.charCodeAt(1) << 16 | t.charCodeAt(2) << 8 | t.charCodeAt(3)) >>> 0; }
function asked(what, scope) { return new Uint32Array([four(what), four(scope), 0]).buffer; }
function first(b) { return b && b.byteLength >= 4 ? new DataView(b).getUint32(0, true) : null; }
/** A device's words. Kept, as each one that is asked for has to be let go. */
function words(id, what) {
  var b = told(id, what, 'glob', 8), at = b && b.byteLength === 8 ? Number(new DataView(b).getBigUint64(0, true)) : 0;
  if (!at) return '';
  var d = $.NSMutableData.dataWithLength(2048), t = '';
  if (!$.CFStringGetCString(at, d.mutableBytes, 2048, 0x08000100)) return '';
  // Read byte by byte: given a place in memory, stringWithUTF8String makes a text of the word "[object Ref]".
  var all = new Uint8Array(unpacked(d, 2048));
  for (var i = 0; i < all.length && all[i]; i++) t += '%' + (all[i] < 16 ? '0' : '') + all[i].toString(16);
  return decodeURIComponent(t);
}
function devices(kind) {
  var all = told(1, 'dev#', 'glob', 1024), scope = kind === 'input' ? 'inpt' : 'outp', now = first(told(1, kind === 'input' ? 'dIn ' : 'dOut', 'glob', 4)), list = [], seen = {};
  if (!all) return [];
  new Uint32Array(all).forEach(function (id) {
    var streams = told(id, 'stm#', scope, 256);
    // One that cannot be the usual one is some app's own.
    if (!streams || !streams.byteLength || first(told(id, 'dflt', scope, 4)) === 0) return;
    var n = seen[id] = named[id] || { id: words(id, 'uid '), name: words(id, 'lnam') };
    if (n.id) list.push({ at: id, id: n.id, name: n.name || n.id, current: id === now });
  });
  for (var k in seen) if (seen[k].id) named[k] = seen[k];
  return list;
}
function sound(o) {
  if (!listens) {
    ObjC.import('CoreAudio');
    bind('AudioObjectGetPropertyData', 'int', ['uint32', 'void *', 'uint32', 'void *', 'void *', 'void *']);
    bind('AudioObjectSetPropertyData', 'int', ['uint32', 'void *', 'uint32', 'void *', 'uint32', 'void *']);
    bind('CFStringGetCString', 'bool', ['unsigned long', 'void *', 'long', 'uint32']);
    listens = true;
  }
  var kind = o.input ? 'input' : o.output ? 'output' : '';
  var tidy = function (list) { return list.map(function (d) { return { id: d.id, name: d.name, current: d.current }; }); };
  if (!kind) return { inputs: tidy(devices('input')), outputs: tidy(devices('output')) };
  var d = devices(kind).filter(function (x) { return x.id === o[kind]; })[0];
  if (!d) return { ok: false };
  var a = memory(asked(kind === 'input' ? 'dIn ' : 'dOut', 'glob')), v = memory(new Uint32Array([d.at]).buffer);
  if ($.AudioObjectSetPropertyData(1, a.mutableBytes, 0, a.mutableBytes, 4, v.mutableBytes) !== 0) return { ok: false };
  // It says yes before it is done.
  for (var i = 0; i < 10; i++) { if (devices(kind).some(function (x) { return x.at === d.at && x.current; })) return { ok: true }; $.NSThread.sleepForTimeInterval(0.1); }
  return { ok: false };
}

function serve() {
  var stdin = $.NSFileHandle.fileHandleWithStandardInput, rest = '';
  var orders = { media: media, art: art, 'media-act': mediaAct, windows: windows, window: windowAct, key: key, allow: allow, sound: sound,
    quit: function (o) { var a = $.NSRunningApplication.runningApplicationWithProcessIdentifier(o.pid); return { ok: a.js !== undefined && !!a.terminate }; } };
  while (true) {
    var d = stdin.availableData;
    if (!d.length || Number(d.length) === 0) return;
    // Only ASCII comes in, so a piece never ends in the middle of a letter.
    rest += $.NSString.alloc.initWithDataEncoding(d, 4).js;
    var lines = rest.split('\n');
    rest = lines.pop();
    // Without this, what the system knows of the open apps stays as it was at the start.
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.001));
    lines.forEach(function (line) {
      var a;
      try { var o = JSON.parse(line); a = orders[o.do](o); } catch (e) { a = { error: String(e) }; }
      say(a);
    });
  }
}

// ---- What sounds, by pitch: macOS's own copy of the sound of every app (macOS 14.4 and later) ----
var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', values = {};
for (var n = 0; n < 64; n++) values[letters.charCodeAt(n)] = n;
/** The bytes of a piece of memory: the bridge has no other quick way to hand them over than as text. */
function bytes(from, length) {
  var d = $.NSMutableData.dataWithLength(length);
  $.memcpy(d.mutableBytes, from, length);
  return unpacked(d, length);
}
function unpacked(d, length) {
  var t = d.base64EncodedStringWithOptions(0).js, out = new Uint8Array(length + 3), at = 0;
  for (var i = 0; i < t.length; i += 4) {
    var v = values[t.charCodeAt(i)] << 18 | values[t.charCodeAt(i + 1)] << 12 | (values[t.charCodeAt(i + 2)] || 0) << 6 | (values[t.charCodeAt(i + 3)] || 0);
    out[at++] = v >> 16; out[at++] = v >> 8; out[at++] = v;
  }
  return out.buffer.slice(0, length);
}
function floats(list) { return memory(new Float64Array(list).buffer); }
function memory(from) {
  var b = new Uint8Array(from), t = '';
  for (var i = 0; i < b.length; i += 3) {
    var v = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0);
    t += letters[v >> 18 & 63] + letters[v >> 12 & 63] + (i + 1 < b.length ? letters[v >> 6 & 63] : '=') + (i + 2 < b.length ? letters[v & 63] : '=');
  }
  return $.NSMutableData.alloc.initWithBase64EncodedStringOptions($(t), 0);
}

var BANDS = 16, SIZE = 2048, RATE = 48000;
function fft(re, im) {
  for (var i = 1, j = 0; i < SIZE; i++) {
    var bit = SIZE >> 1, t;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (var len = 2; len <= SIZE; len <<= 1) {
    var a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (var s = 0; s < SIZE; s += len) for (var k = 0, cr = 1, ci = 0; k < len / 2; k++) {
      var u = s + k, v = u + len / 2, xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr, c = cr * wr - ci * wi;
      re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
      ci = cr * wi + ci * wr; cr = c;
    }
  }
}
/** The loudness of each band, 0 to 1, as native-windows.cs has it: the same music looks the same. */
function bandsOf(ring, at) {
  var re = new Float64Array(SIZE), im = new Float64Array(SIZE), out = [];
  for (var i = 0; i < SIZE; i++) re[i] = ring[(at + i) % SIZE] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (SIZE - 1)));
  fft(re, im);
  for (var b = 0; b < BANDS; b++) {
    var f0 = 50 * Math.pow(320, b / BANDS), f1 = 50 * Math.pow(320, (b + 1) / BANDS), i0 = Math.max(1, Math.floor(f0 * SIZE / RATE)), i1 = Math.max(i0 + 1, Math.floor(f1 * SIZE / RATE)), peak = 0;
    for (var x = i0; x < i1 && x < SIZE / 2; x++) peak = Math.max(peak, Math.sqrt(re[x] * re[x] + im[x] * im[x]));
    var db = 20 * Math.log10(peak / (SIZE / 4) + 1e-9) + 3 * Math.log2(Math.sqrt(f0 * f1) / 1000);
    out.push(Math.round(Math.max(0, Math.min(1, (db + 60) / 60)) * 100) / 100);
  }
  return out;
}

function ear() {
  ObjC.import('CoreAudio');
  var Tap = $.NSClassFromString('CATapDescription');
  if (Tap.js === undefined) return say({ problem: 'old' });
  load('/System/Library/PrivateFrameworks/TCC.framework');
  bind('TCCAccessPreflight', 'int', ['id', 'id']);
  // 0 is yes. Without it macOS keeps this waiting and says nothing. The permission for the screen does not count.
  if ($.TCCAccessPreflight($('kTCCServiceAudioCapture'), $()) !== 0) return say({ problem: 'access' });
  var word = 'unsigned long', id = Ref('uint32'), device = Ref('uint32');
  bind('AudioHardwareCreateProcessTap', 'int', ['id', 'uint32 *']);
  bind('AudioHardwareCreateAggregateDevice', 'int', ['id', 'uint32 *']);
  bind('AudioDeviceCreateIOProcIDWithBlock', 'int', ['void *', 'uint32', 'id', 'id']);
  bind('AudioDeviceStart', 'int', ['uint32', word]);
  bind('memcpy', word, ['void *', word, word]);
  var tap = Tap.alloc.initMonoGlobalTapButExcludeProcesses($([]));
  // Only this process sees them, and both go when it ends.
  tap.setPrivate(true);
  if ($.AudioHardwareCreateProcessTap(tap, id) !== 0) return say({ problem: 'access' });
  if ($.AudioHardwareCreateAggregateDevice($({ name: 'Phone Deck', uid: 'app.deskpilot.ear.' + Date.now(), private: true, stacked: false, tapautostart: true, taps: [{ uid: tap.UUID.UUIDString.js, drift: true }] }), device) !== 0) return say({ problem: 'failed' });
  var ring = new Float32Array(SIZE), at = 0, last = 0;
  var heard = ObjC.block(['void', [word, word, word, word, word]], function (now, input) {
    // AudioBufferList: how many, then for the first one its channels, its size and where it is.
    var h = new DataView(bytes(input, 24)), channels = h.getUint32(8, true) || 1, size = h.getUint32(12, true), from = Number(h.getBigUint64(16, true));
    if (!from || !size) return;
    var f = new Float32Array(bytes(from, size - size % 4));
    for (var i = 0; i < f.length; i += channels) { ring[at] = f[i]; at = (at + 1) % SIZE; }
    if (Date.now() - last < 95) return;
    last = Date.now();
    say({ bands: bandsOf(ring, at) });
  });
  var proc = $.NSMutableData.dataWithLength(8);
  if ($.AudioDeviceCreateIOProcIDWithBlock(proc.mutableBytes, device[0], $.NSOperationQueue.mainQueue.underlyingQueue, heard) !== 0) return say({ problem: 'failed' });
  if ($.AudioDeviceStart(device[0], Number(new DataView(unpacked(proc, 8)).getBigUint64(0, true))) !== 0) return say({ problem: 'failed' });
  // The one who asked is gone: nothing listens on.
  bind('getppid', 'int', []);
  while ($.getppid() !== 1) spin(2);
}

// ---- A browser's tabs ----
function tabs(o) {
  var app = Application(o.app), safari = o.app === 'Safari', list = app.windows();
  // The browser counts its windows its own way: the same one is where the picture was, with the same title.
  var near = function (w) { try { var b = w.bounds(); return Math.abs(b.x - o.x) + Math.abs(b.y - o.y) + Math.abs(b.width - o.w) + Math.abs(b.height - o.h) + (o.title && o.title.indexOf(w.name()) < 0 ? 50 : 0); } catch (e) { return 1e9; } };
  var win = null, best = 1e9;
  list.forEach(function (w) { var d = near(w); if (d < best) { best = d; win = w; } });
  if (!win) return { list: [], ok: false };
  var names = safari ? win.tabs.name() : win.tabs.title(), now = safari ? win.currentTab.index() - 1 : win.activeTabIndex() - 1;
  if (!o.action) return { list: names.map(function (n, i) { return { i: i, name: String(n || '').slice(0, 200), selected: i === now }; }) };
  // It must still be the same tab.
  if (String(names[o.i] || '').slice(0, 200) !== o.name) return { ok: false };
  if (o.action === 'close') win.tabs[o.i].close();
  else if (safari) win.currentTab = win.tabs[o.i];
  else win.activeTabIndex = o.i + 1;
  return { ok: true };
}

function run(argv) {
  if (argv[0] === 'serve') serve();
  else if (argv[0] === 'ear') ear();
  else if (argv[0] === 'tabs') say(tabs(JSON.parse(argv[1])));
}
