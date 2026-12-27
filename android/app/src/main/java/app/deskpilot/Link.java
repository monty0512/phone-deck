package app.deskpilot;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The phone as the server, for a PC without Phone Deck installed.
 *
 * Port 8800, plain HTTP on the network: only hands out the PowerShell script for a code shown on the phone.
 * Port 8801, HTTPS with the phone's certificate: the PowerShell window sends its readings and takes orders.
 * Port 8803, UDP: says where the phone is to a remembered PC that asks for it by its certificate.
 * Port 8802, only inside the phone: the panel the app shows, the same page a Phone Deck PC serves.
 */
final class Link {
    static final int SCRIPT_PORT = 8800, PC_PORT = 8801, PANEL_PORT = 8802, FIND_PORT = 8803;
    /** What the panel calls itself while it is set up without a PC. */
    static final String SAMPLE = "edit";
    private static final long CODE_LIFE = 10 * 60_000, SILENT = 45_000, HOLD = 25_000;
    private static final String ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

    interface Listener { void changed(); }

    enum State { IDLE, WAITING, CONNECTED, ENDED }

    private static Link instance;
    private final Context context;
    private final SharedPreferences prefs;
    private final SecureRandom random = new SecureRandom();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Listener> listeners = new CopyOnWriteArrayList<>();
    private final Object lock = new Object();
    private ExecutorService pool;
    private final List<ServerSocket> servers = new ArrayList<>();
    private Tls tls;

    // Guarded by lock.
    private String code = "";
    private long codeUntil;
    private int wrongCodes;
    /** A PC was connected and none is any more, so the app can say so. */
    private boolean ended;
    /** Keys given out with a script whose PC has not called yet, and until when each is good. */
    private final java.util.Map<String, Long> given = new java.util.HashMap<>();
    /** The PCs of this run, connected or gone, in the order they came. */
    private final java.util.Map<String, Session> sessions = new java.util.LinkedHashMap<>();
    /** The one the panel shows, and the one that connected last. */
    private String viewing = "", latest = "";
    private int arrivals;
    /** A PC that went silent without saying goodbye is waited for until then, with the key it has. */
    private static final long MISSED = 15 * 60_000;
    private long missUntil;
    /** The remembered PCs asked for from the phone and not here yet, and until when each is waited for. */
    private final java.util.Map<String, Long> wanted = new java.util.HashMap<>();
    /** The remembered PCs whose starter is calling: which call is the last, and when it was heard. */
    private final java.util.Map<String, long[]> starters = new java.util.HashMap<>();
    private long nextCall;
    /** The app is on screen: with a PC remembered the ports are open, so its starter can say it is there. */
    private boolean front;
    private java.net.DatagramSocket finder;
    /** Stands for no PC at all: the page still loads, and every order finds nobody. */
    private final Session none;
    /** Stands for a PC while the panel is set up without one: the page shows invented readings, and what is saved is the real thing. */
    private final Session sample;
    /** The setup without a PC is open: the panel's port stays open even with nobody connected. */
    private boolean alone;
    private ServerSocket panelServer;
    /** Which design it changes, and whose apps its buttons come from. */
    private volatile String sampleDesign = "", samplePc = "";
    /** Grows with every start, so the watch of the one before ends. */
    private volatile int run;
    /** What the settings page is trying out: shown on the panel until it saves or gives up. */
    /** Pages being tried out in an editor, by the design they are for ('' is everyone's). */
    private final java.util.Map<String, String> drafts = new java.util.HashMap<>();
    /** The PC whose settings page tries each one out, and when it last changed: closed by force, it must not stay on the panels. */
    private final java.util.Map<String, Session> draftFrom = new java.util.HashMap<>();
    private long draftAt;
    private JSONObject draftTheme;
    private long draftThemeAt;
    private String weather;
    private long weatherAt;
    /** Each calendar as the phone last downloaded it, and how that went. */
    private final java.util.Map<String, String> icsFiles = new java.util.concurrent.ConcurrentHashMap<>();
    private final java.util.Map<String, JSONObject> icsStatus = new java.util.concurrent.ConcurrentHashMap<>();
    private long icsAt;

    static synchronized Link get(Context c) {
        if (instance == null) instance = new Link(c.getApplicationContext());
        return instance;
    }

    private final String version;

    private Link(Context context) {
        this.context = context;
        this.prefs = context.getSharedPreferences("deskpilot", Context.MODE_PRIVATE);
        this.none = new Session("", "");
        this.sample = new Session(SAMPLE, "");
        String v = "";
        try { v = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName; } catch (android.content.pm.PackageManager.NameNotFoundException ignored) { }
        this.version = v;
        // The seven sections are for new phones: one used before them that never changed its pages keeps those it had.
        if (!prefs.getBoolean("sections", false)) {
            if (!prefs.contains("pages") && (prefs.contains("settings") || prefs.contains("control") || !linked().isEmpty())) try { savePages(defaults().getJSONArray("old").toString()); } catch (Exception ignored) { }
            prefs.edit().putBoolean("sections", true).apply();
        }
        // The same with the sections of 0.7: new ones never take the place of what someone already has.
        if (!prefs.getBoolean("sections8", false)) {
            if (!prefs.contains("pages") && (prefs.contains("settings") || prefs.contains("control") || !linked().isEmpty())) try { savePages(defaults().getJSONArray("seven").toString()); } catch (Exception ignored) { }
            prefs.edit().putBoolean("sections8", true).apply();
        }
        liveInDesigns();
        settingsApart();
        // Every PC has a design of its own: those there were get the one they showed until now.
        if (!prefs.getBoolean("designsEach", false)) {
            for (String[] l : linked()) try { settle(l[2], l[3], false); } catch (Exception ignored) { }
            prefs.edit().putBoolean("designsEach", true).apply();
        }
        prefs.registerOnSharedPreferenceChangeListener(saved);
        backupSoon();
    }

    void listen(Listener l) { listeners.add(l); }
    void unlisten(Listener l) { listeners.remove(l); }
    private void changed() { main.post(() -> { for (Listener l : listeners) l.changed(); }); }

    State state() {
        synchronized (lock) {
            for (Session s : sessions.values()) if (s.on) return State.CONNECTED;
            return waiting() || calling() ? State.WAITING : ended ? State.ENDED : State.IDLE;
        }
    }
    /** Whether the code can still be used; with the lock held. */
    private boolean waiting() { return !code.isEmpty() && System.currentTimeMillis() < codeUntil; }
    private boolean calling() { return !wanted.isEmpty(); }
    /** "" when there is none to use. */
    String code() { synchronized (lock) { return waiting() ? code : ""; } }
    long codeUntil() { synchronized (lock) { return codeUntil; } }
    String pcName() { return viewed().name; }
    /** Grows with every PC that connects. */
    int arrivals() { synchronized (lock) { return arrivals; } }

    /** A PC as the rest of the app sees it. */
    static final class Seen {
        final String id, name, system; final boolean on, asks;
        Seen(String id, String name, String system, boolean on, boolean asks) { this.id = id; this.name = name; this.system = system; this.on = on; this.asks = asks; }
    }

    List<Seen> seen() {
        List<Session> all;
        synchronized (lock) { all = new ArrayList<>(sessions.values()); }
        List<Seen> out = new ArrayList<>();
        for (Session s : all) if (!s.gone) out.add(new Seen(s.id, s.name, s.system, s.on, s.on && s.ai.asks()));
        return out;
    }

    /** The PC the panel shows. If it is not there, the first one connected. */
    private Session viewed() {
        synchronized (lock) {
            Session s = sessions.get(viewing);
            if (s != null && s.on) return s;
            for (Session other : sessions.values()) if (other.on) return other;
            return s != null ? s : none;
        }
    }
    /** What the panel shows now, even if that PC has gone. */
    String viewing() { synchronized (lock) { return sessions.containsKey(viewing) ? viewing : viewed().id; } }
    String latest() { synchronized (lock) { return latest; } }
    /** The one that speaks for what all of them share, like the calendars. */
    boolean speaks(String id) { return viewed().id.equals(id); }
    /** Shows another PC; false if it is not connected. */
    boolean view(String id) {
        synchronized (lock) { Session s = sessions.get(id); if (s == null || !s.on) return false; viewing = id; }
        return true;
    }

    // ---- Starting and stopping ----

    /** Opens the three ports. Throws if another app holds one. */
    synchronized void start() throws Exception {
        if (!servers.isEmpty()) return;
        if (tls == null) tls = Tls.load(context);
        try {
            openPanel();
            servers.add(open(new ServerSocket(), new InetSocketAddress(SCRIPT_PORT), this::script));
            servers.add(open(tls.factory.createServerSocket(), new InetSocketAddress(PC_PORT), this::pc));
            answerFinders();
        } catch (Exception e) {
            stop();
            throw e;
        }
        int mine = ++run;
        pool.execute(() -> watch(mine));
    }

    /** The port only this phone reaches. */
    private void openPanel() throws IOException {
        if (panelServer != null) return;
        if (pool == null) { pool = Executors.newCachedThreadPool(); pool.execute(this::tidyPictures); }
        panelServer = open(new ServerSocket(), new InetSocketAddress(InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }), PANEL_PORT), this::panel);
    }

    private void closePanel() {
        if (panelServer != null) { try { panelServer.close(); } catch (IOException ignored) { } }
        panelServer = null;
        sample.hangUp();
        if (pool != null) pool.shutdownNow();
        pool = null;
    }

    /** Opens the setup without a PC, on the design the last one shows. */
    synchronized void openAlone() throws IOException {
        String design = "", pc = "", system = "windows";
        for (String[] l : linked()) {
            if (design.isEmpty() && pc.isEmpty()) {
                if (!l[3].isEmpty()) system = l[3];
                design = prefs.contains(DESIGN + "pc-" + l[2]) ? "pc-" + l[2] : prefs.contains(DESIGN + system) ? system : "";
                pc = l[2];
            }
        }
        sampleDesign = design;
        samplePc = pc;
        sample.system = system;
        try { openPanel(); } catch (IOException e) { if (servers.isEmpty()) closePanel(); throw e; }
        alone = true;
    }

    synchronized void closeAlone() {
        if (!alone) return;
        alone = false;
        if (servers.isEmpty()) closePanel(); else sample.hangUp();
    }

    private ServerSocket open(ServerSocket s, InetSocketAddress where, Http.Handler h) throws IOException {
        s.setReuseAddress(true);
        s.bind(where);
        Http.serve(s, h, pool);
        return s;
    }

    synchronized void stop() {
        for (ServerSocket s : servers) { try { s.close(); } catch (IOException ignored) { } }
        if (finder != null) finder.close();
        finder = null;
        boolean was = !servers.isEmpty();
        servers.clear();
        run++;
        // `ended` stays, so the app can still say the PC disconnected.
        synchronized (lock) {
            for (Session s : sessions.values()) { s.on = false; s.key = ""; s.reset(); }
            code = "";
            given.clear();
            wanted.clear();
            starters.clear();
            lock.notifyAll();
        }
        for (Session s : everyone()) if (s != sample) s.hangUp();
        if (!alone) closePanel();
        if (was) changed();
    }

    private List<Session> everyone() { synchronized (lock) { List<Session> all = new ArrayList<>(sessions.values()); all.add(none); all.add(sample); return all; } }

    /** A fresh code for the command. The PCs already connected stay connected. */
    void newCode() {
        synchronized (lock) {
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < 4; i++) b.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
            code = b.toString();
            codeUntil = System.currentTimeMillis() + CODE_LIFE;
            wrongCodes = 0;
            ended = false;
        }
        changed();
    }

    /** Nobody is going to use the code any more. */
    void dropCode() { synchronized (lock) { code = ""; } changed(); }

    /** Opens the settings page in the browser of the PC on screen, and of no other. */
    boolean openSettings() {
        Session s;
        synchronized (lock) { s = sessions.get(viewing()); }
        return s != null && s.openSettings("");
    }

    /** Tells a PC's PowerShell window to close. */
    void disconnect(String id) {
        Session s;
        synchronized (lock) {
            s = sessions.get(id);
            if (s == null || !s.on) return;
            s.leaving = true;
            s.orders.add("{\"type\":\"bye\"}");
            lock.notifyAll();
        }
        // If the window is already gone, nobody will collect the order.
        main.postDelayed(() -> { synchronized (lock) { if (s.leaving) end(s); } }, 6000);
    }

    /** All of them, and no code waiting either. */
    void disconnect() {
        synchronized (lock) { missUntil = 0; }
        dropCode();
        for (Seen s : seen()) disconnect(s.id);
    }

    /** Called with the lock held. */
    private void end(Session s) {
        cut(s.leaving ? "left" : "gone");
        s.on = false;
        if (!s.leaving) missUntil = System.currentTimeMillis() + MISSED;
        // One that was told to leave stays out; one that went silent may come back with the key it has.
        if (s.leaving) { s.key = ""; if (viewing.equals(s.id)) viewing = viewed().id; }
        s.leaving = false;
        s.reset();
        lock.notifyAll();
        if (s.gone) main.post(() -> { synchronized (lock) { if (sessions.get(s.id) == s && !s.on) sessions.remove(s.id); } dropApps(s.id); });
        boolean any = false;
        for (Session other : sessions.values()) any |= other.on;
        if (!any) { ended = true; drafts.clear(); draftTheme = null; }
        main.post(() -> dropDrafts(s));
        changed();
    }

    /** Notices when a PowerShell window was closed: it simply stops calling. */
    private void watch(int mine) {
        long looked = System.currentTimeMillis();
        while (mine == run && !Thread.currentThread().isInterrupted()) {
            try { Thread.sleep(2000); } catch (InterruptedException e) { return; }
            synchronized (lock) {
                long now = System.currentTimeMillis();
                // This phone itself was asleep: nobody could call it meanwhile, so the wait begins again.
                if (now - looked > 8000) for (Session s : sessions.values()) if (s.on) s.lastSync = Math.max(s.lastSync, now);
                looked = now;
                if (missUntil != 0 && missUntil < now) { missUntil = 0; changed(); }
                // One that is doing something long says nothing until it is done: for a while it is taken as there.
                for (Session s : sessions.values()) if (s.on && now < s.busyUntil && now - s.lastSync > 2000 && now - s.lastSync < 20_000) s.tell("alive", "{}");
                for (Session s : new ArrayList<>(sessions.values())) if (s.on && now - Math.max(s.lastSync, s.lastWord) > SILENT && (s.leaving || now > s.busyUntil)) end(s);
                if (!code.isEmpty() && !waiting()) { code = ""; changed(); }
                if (wanted.values().removeIf(until -> until < System.currentTimeMillis())) changed();
            }
        }
    }

    // ---- What was cut, for a report of a problem: when, how long and why, with nothing about whose ----

    private final java.util.ArrayDeque<String> cuts = new java.util.ArrayDeque<>();
    private void cut(String what) {
        String wifi = "";
        try {
            @SuppressWarnings("deprecation") int dbm = context.getSystemService(android.net.wifi.WifiManager.class).getConnectionInfo().getRssi();
            if (dbm > -127) wifi = " wifi " + dbm;
        } catch (Exception ignored) { }
        String line = new java.text.SimpleDateFormat("HH:mm:ss", Locale.ROOT).format(new java.util.Date()) + " " + (what.length() > 170 ? what.substring(0, 170) : what) + wifi;
        synchronized (cuts) { cuts.add(line); while (cuts.size() > 40) cuts.poll(); }
    }

    // ---- Port 8800: the script ----

    private void script(Http.Request req, Http.Reply reply) throws IOException {
        reply.keep = false;
        if (!req.method.equals("GET")) { reply.json(405, "{\"error\":\"method\"}"); return; }
        String asked = req.path.replaceAll("^/+", "").toLowerCase(Locale.ROOT);
        // The same address serves both: curl asks from a Mac or Linux, PowerShell from Windows.
        boolean shell = req.header("user-agent").startsWith("curl/");
        synchronized (lock) {
            boolean valid = waiting();
            if (!valid || !same(asked, code)) {
                // A few wrong guesses end the code, so nobody can try them all.
                if (valid && ++wrongCodes >= 20) { code = ""; changed(); }
                reply.text(404, "text/plain; charset=utf-8", (shell ? "echo" : "Write-Host") + " 'Phone Deck: ese codigo no sirve. Pide uno nuevo en el telefono.'");
                return;
            }
        }
        handOut(req, reply, shell);
    }

    private String newKey() { byte[] b = new byte[24]; random.nextBytes(b); return hex(b); }

    /** The script of one connection, with a key of its own. */
    private void handOut(Http.Request req, Http.Reply reply, boolean shell) throws IOException {
        String k = newKey();
        synchronized (lock) {
            given.values().removeIf(until -> until < System.currentTimeMillis());
            given.put(k, System.currentTimeMillis() + CODE_LIFE);
        }
        // The address the PC used to reach this phone is the one that works for the rest, too.
        String host = req.header("host").replaceAll(":\\d+$", "").replaceAll("[^0-9A-Za-z.\\-\\[\\]:]", "");
        boolean es = Locale.getDefault().getLanguage().equals("es");
        String body = (shell ? asset("link.sh").replace("@@UNIX@@", asset("unix.pl")).replace("@@CREW@@", asset("crew.pl")).replace("@@MACJS@@", asset("mac.js"))
            : asset("agent.ps1").replace("@@NATIVE@@", asset("native.cs")).replace("@@CREW@@", asset("crew.cs")))
            .replace("@@HOST@@", host)
            .replace("@@PORT@@", String.valueOf(PC_PORT))
            .replace("@@PIN@@", tls.fingerprint)
            .replace("@@PUBPIN@@", tls.keyPin)
            .replace("@@KEY@@", k)
            .replace("@@LANG@@", es ? "es" : "en")
            .replace("@@MSG_NEEDS@@", es ? "instala esto primero:" : "install this first:")
            .replace("@@MSG_CONNECTED@@", es ? "Phone Deck: conectado a tu telefono." : "Phone Deck: connected to your phone.")
            .replace("@@MSG_SETTINGS@@", es ? "Ajustes del panel:" : "Panel settings:")
            .replace("@@MSG_CLOSE@@", es ? "Cierra esta ventana para desconectar." : "Close this window to disconnect.")
            .replace("@@MSG_BYE@@", es ? "Desconectado desde el telefono." : "Disconnected from the phone.")
            .replace("@@MSG_LOST@@", es ? "Se perdio la conexion con el telefono. Puedes cerrar esta ventana." : "Lost the connection to the phone. You can close this window.");
        reply.text(200, "text/plain; charset=utf-8", body);
    }

    // ---- The PCs this phone remembers: a small starter waits on each one until it is asked for ----

    /** The key of each remembered PC, by id. */
    private JSONObject keys() { try { return new JSONObject(prefs.getString("remembered", "{}")); } catch (org.json.JSONException e) { return new JSONObject(); } }
    private synchronized void setKey(String id, String key) {
        JSONObject all = keys(), going = going();
        try {
            // Its starter still has to hear it, perhaps days later: the PC may be off now.
            if (key == null && all.has(id)) going.put(all.getString(id), System.currentTimeMillis());
            if (key == null) all.remove(id); else all.put(id, key);
        } catch (org.json.JSONException e) { return; }
        prefs.edit().putString("remembered", all.toString()).putString("going", going.toString()).apply();
        synchronized (lock) { if (key == null) { starters.remove(id); wanted.remove(id); } lock.notifyAll(); }
        changed();
    }
    /** The keys of deleted PCs whose starter has not called since, and when each was deleted. It gives up by itself after three months. */
    private JSONObject going() {
        JSONObject out = new JSONObject();
        try {
            JSONObject all = new JSONObject(prefs.getString("going", "{}"));
            for (java.util.Iterator<String> i = all.keys(); i.hasNext();) { String k = i.next(); if (System.currentTimeMillis() - all.getLong(k) < 100L * 86_400_000) out.put(k, all.getLong(k)); }
        } catch (org.json.JSONException ignored) { }
        return out;
    }
    private synchronized void told(String key) {
        JSONObject all = going();
        if (all.remove(key) != null) prefs.edit().putString("going", all.toString()).apply();
    }
    private boolean expects() { return keys().length() > 0 || going().length() > 0; }
    boolean remembers(String id) { return keys().has(id); }
    private String starterOf(String key) {
        JSONObject all = keys();
        for (java.util.Iterator<String> i = all.keys(); i.hasNext();) { String id = i.next(); if (same(key, all.optString(id))) return id; }
        return null;
    }

    /** Its starter is calling: it can be connected from here. */
    boolean ready(String id) { synchronized (lock) { long[] c = starters.get(id); return c != null && System.currentTimeMillis() - c[1] < HOLD + 8000; } }
    boolean calling(String id) { synchronized (lock) { return wanted.containsKey(id) || wanted.containsKey(id + "!"); } }

    /** Leaves the starter on a connected PC. False if the PC could not keep it. Blocks. */
    boolean keepPc(String id) {
        Session s;
        synchronized (lock) { s = sessions.get(id); }
        if (s == null || !s.on || !id.matches("[0-9a-f]{12}")) return false;
        // The same key when there was one, so a starter already there goes on without a doubt.
        String before = keys().optString(id), key = before.isEmpty() ? newKey() : before;
        // Known before the starter calls for the first time: one that is not known takes itself away.
        setKey(id, key);
        synchronized (lock) { starters.remove(id); lock.notifyAll(); }
        try {
            // Its folder is this phone's, not the PC's: a PC may be remembered by several phones.
            String mine = tls.fingerprint.substring(0, 12);
            JSONObject r = s.ask(new JSONObject().put("do", "remember").put("id", mine).put("key", key).put("text", asset(s.system.equals("windows") ? "wait.ps1" : "wait.pl")), 30_000);
            if (r != null && r.optBoolean("ok")) {
                prefs.edit().putString("starter-" + id, starterMark(s)).apply();
                // Written is not the same as running: an antivirus or the company's rules may stop it.
                long until = System.currentTimeMillis() + 20_000;
                while (System.currentTimeMillis() < until) { if (ready(id)) return true; Thread.sleep(200); }
            }
        } catch (Exception ignored) { }
        setKey(id, before.isEmpty() ? null : before);
        return false;
    }

    private String starterMark(Session s) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(asset(s.system.equals("windows") ? "wait.ps1" : "wait.pl").getBytes(StandardCharsets.UTF_8))).substring(0, 16);
    }
    /** A PC remembered by an app from before gets the starter of this one, with the same key. */
    private void renew(Session s) {
        String key = keys().optString(s.id);
        if (key.isEmpty()) return;
        new Thread(() -> {
            try {
                String mark = starterMark(s);
                if (mark.equals(prefs.getString("starter-" + s.id, ""))) return;
                JSONObject r = s.ask(new JSONObject().put("do", "remember").put("id", tls.fingerprint.substring(0, 12)).put("key", key).put("text", asset(s.system.equals("windows") ? "wait.ps1" : "wait.pl")), 30_000);
                if (r != null && r.optBoolean("ok")) prefs.edit().putString("starter-" + s.id, mark).apply();
            } catch (Exception ignored) { }
        }, "renew").start();
    }

    /** Asks for a remembered PC. False if it is not there. */
    boolean call(String id) {
        if (!ready(id)) return false;
        synchronized (lock) { wanted.put(id, System.currentTimeMillis() + 45_000); ended = false; lock.notifyAll(); }
        changed();
        return true;
    }

    /** No longer waits for one it asked for. If it was already on its way, it connects without taking the screen. */
    void uncall(String id) {
        synchronized (lock) { wanted.remove(id); wanted.remove(id + "!"); }
        changed();
    }

    /** The app came to the screen or left it. */
    void front(boolean on) {
        front = on;
        if (on && expects()) { try { start(); } catch (Exception ignored) { } }
        else if (!on) rest();
    }
    /** Whether one that went silent may still come back. */
    boolean missing() {
        synchronized (lock) {
            if (missUntil > System.currentTimeMillis()) for (Session s : sessions.values()) if (!s.on && !s.gone && !s.key.isEmpty()) return true;
            return false;
        }
    }
    /** With nobody connected or waited for, and the app not on screen, nothing is left open. */
    void rest() {
        State s = state();
        if ((s == State.IDLE || s == State.ENDED) && !(front && expects()) && !missing()) stop();
    }

    /** One call of a starter, held until it is asked for or a while passes. */
    private void starter(String id, String key, Http.Reply reply) throws Exception {
        long mine, until = System.currentTimeMillis() + HOLD;
        boolean go = false, was = ready(id);
        synchronized (lock) { starters.put(id, new long[] { mine = ++nextCall, System.currentTimeMillis() }); }
        if (!was) changed();
        synchronized (lock) {
            while (true) {
                long[] last = starters.get(id);
                // Forgotten meanwhile, or the same PC is calling again.
                if (last == null || last[0] != mine) break;
                last[1] = System.currentTimeMillis();
                Session s = sessions.get(id);
                if (wanted.containsKey(id) && (s == null || !s.on)) { go = true; break; }
                long left = until - System.currentTimeMillis();
                if (left <= 0) break;
                lock.wait(Math.min(left, 1000));
            }
        }
        if (!remembers(id)) { reply.json(401, "{\"error\":\"key\"}"); told(key); return; }
        reply.json(200, go ? "{\"do\":\"go\"}" : "{\"do\":\"wait\"}");
    }

    /** A starter that does not find the phone where it was asks the whole network for it, by the beginning of its certificate's mark. */
    private void answerFinders() {
        try {
            java.net.DatagramSocket s = new java.net.DatagramSocket(null);
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(FIND_PORT));
            finder = s;
            pool.execute(() -> {
                android.net.wifi.WifiManager wifi = context.getSystemService(android.net.wifi.WifiManager.class);
                // Some phones only hear what is sent to everyone while an app asks for it.
                android.net.wifi.WifiManager.MulticastLock hear = wifi == null ? null : wifi.createMulticastLock("phonedeck");
                try {
                    if (hear != null) hear.acquire();
                    byte[] in = new byte[64];
                    while (true) {
                        java.net.DatagramPacket p = new java.net.DatagramPacket(in, in.length);
                        s.receive(p);
                        String asked = new String(in, 0, p.getLength(), StandardCharsets.US_ASCII);
                        for (String who : new String[] { tls.fingerprint.substring(0, 16), tls.keyPin.substring(0, 16) }) if (asked.equals("phonedeck? " + who)) {
                            byte[] out = ("phonedeck! " + who).getBytes(StandardCharsets.US_ASCII);
                            s.send(new java.net.DatagramPacket(out, out.length, p.getSocketAddress()));
                        }
                    }
                } catch (Exception ignored) { } finally { if (hear != null && hear.isHeld()) hear.release(); }
            });
        } catch (Exception ignored) { }
    }

    // ---- Port 8801: the PCs ----

    private static boolean same(String a, String b) { return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8)); }

    /** The PC a key belongs to, or null. */
    private Session byKey(String k) {
        synchronized (lock) { for (Session s : sessions.values()) if (!s.key.isEmpty() && same(k, s.key)) return s; }
        return null;
    }

    private void pc(Http.Request req, Http.Reply reply) throws Exception {
        String k = req.header("x-deskpilot-key");
        if (req.path.equals("/pc/wait") || req.path.equals("/pc/script")) {
            String id = starterOf(k);
            if (id == null) { reply.json(401, "{\"error\":\"key\"}"); told(k); }
            else if (!req.method.equals("POST")) reply.json(405, "{\"error\":\"method\"}");
            else if (req.path.equals("/pc/wait")) starter(id, k, reply);
            else {
                boolean asked;
                // Only while someone is asking for it here: the key by itself opens nothing.
                synchronized (lock) { asked = wanted.remove(id) != null; if (asked) wanted.put(id + "!", System.currentTimeMillis() + 20_000); }
                if (asked) handOut(req, reply, req.header("user-agent").startsWith("curl/")); else reply.json(403, "{\"error\":\"not-asked\"}");
            }
            return;
        }
        Session s = byKey(k);
        if (req.method.equals("POST") && req.path.equals("/pc/hello")) {
            JSONObject body = new JSONObject(req.text());
            String name = body.optString("host", "PC").replaceAll("[^\\p{L}\\p{N} ._-]", "").trim();
            if (name.isEmpty()) name = "PC";
            if (name.length() > 60) name = name.substring(0, 60);
            synchronized (lock) {
                if (s == null) {
                    Long until = null;
                    for (String g : new ArrayList<>(given.keySet())) if (same(k, g)) until = given.remove(g);
                    if (until == null || until < System.currentTimeMillis()) { reply.json(401, "{\"error\":\"key\"}"); return; }
                    // The same PC again, with a new window: it takes the place of the one before, whose key stops working.
                    String id = idOf(name);
                    s = sessions.get(id);
                    if (s == null) sessions.put(id, s = new Session(id, name));
                    s.key = k;
                }
                s.on = true;
                s.leaving = s.gone = false;
                s.lastSync = System.currentTimeMillis();
                s.epoch++;
                s.reset();
                s.snapshot = null;
                s.appsKept = new JSONArray();
                s.system = body.optString("system").matches("mac|linux") ? body.getString("system") : "windows";
                code = "";
                wanted.remove(s.id); wanted.remove(s.id + "!");
                ended = false;
                latest = s.id;
                arrivals++;
                Session shown = sessions.get(viewing);
                if (shown == null || !shown.on) viewing = s.id;
                lock.notifyAll();
            }
            // A new window starts without what Claude was doing in the one before.
            s.ai.crew(null);
            remember(s.name, s.system);
            settle(s.id, s.system, true);
            Wake.keep(prefs, s.id, body.optJSONArray("wake"));
            changed();
            s.begin();
            reply.json(200, "{}");
            renew(s);
            return;
        }
        if (s == null) { reply.json(401, "{\"error\":\"key\"}"); return; }
        // Anything else comes from the settings page in the PC's browser, through the PowerShell window.
        if (!req.path.startsWith("/pc/")) { s.serve(req, reply, true); return; }
        if (!req.method.equals("POST")) { reply.json(405, "{\"error\":\"method\"}"); return; }
        // Busy with an order or a slow reading, and still there.
        if (req.path.equals("/pc/alive")) { s.alive(); reply.json(200, "{}"); return; }
        if (req.path.equals("/pc/live")) { s.follow(req, reply); return; }
        if (!req.path.equals("/pc/sync")) { reply.json(404, "{\"error\":\"not-found\"}"); return; }
        s.sync(new JSONObject(req.text()), reply);
    }

    /** The same for a PC every time it connects. */
    private static String idOf(String name) {
        try { return hex(MessageDigest.getInstance("SHA-256").digest(name.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8))).substring(0, 12); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    /** PCs connected by command, newest first, so the app can offer them again. */
    private void remember(String name, String system) {
        try {
            JSONArray old = new JSONArray(prefs.getString("linked", "[]")), next = new JSONArray();
            next.put(new JSONObject().put("name", name).put("at", System.currentTimeMillis()).put("system", system));
            for (int i = 0; i < old.length() && next.length() < 10; i++) if (!old.getJSONObject(i).optString("name").equals(name)) next.put(old.getJSONObject(i));
            prefs.edit().putString("linked", next.toString()).apply();
            // One that no longer fits in the list could not be deleted from it either.
            for (java.util.Iterator<String> i = keys().keys(); i.hasNext();) { String id = i.next(); if (!knows(id)) setKey(id, null); }
        } catch (Exception ignored) { }
    }

    List<String[]> linked() {
        List<String[]> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs.getString("linked", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(new String[] { a.getJSONObject(i).getString("name"), String.valueOf(a.getJSONObject(i).getLong("at")), idOf(a.getJSONObject(i).getString("name")), a.getJSONObject(i).optString("system") });
        } catch (Exception ignored) { }
        return out;
    }

    /** Whether it is still in this phone's list: not once it was deleted, even if it is still leaving. */
    boolean knows(String id) {
        synchronized (lock) { Session s = sessions.get(id); if (s != null && s.gone) return false; }
        for (String[] l : linked()) if (l[2].equals(id)) return true;
        return false;
    }

    /** Whether this PC has a design only of its own. */
    boolean hasDesign(String id) { return prefs.contains(DESIGN + "pc-" + id); }

    /** Takes a PC off this phone: the list, the apps remembered and, if asked, its own design. One that is connected leaves first. */
    void forgetLinked(String id, boolean design) {
        boolean on;
        synchronized (lock) {
            Session s = sessions.get(id);
            on = s != null && s.on;
            if (on) s.gone = true; else sessions.remove(id);
        }
        if (on) disconnect(id);
        // Its starter is told the next time it calls, and takes itself away.
        if (remembers(id)) setKey(id, null);
        Wake.forget(prefs, id);
        Pc.call(prefs, id, "");
        if (samplePc.equals(id)) samplePc = "";
        if (design) synchronized (editing) {
            prefs.edit().remove(DESIGN + "pc-" + id).remove(DESIGN_NAME + "pc-" + id).apply();
            if (sampleDesign.equals("pc-" + id)) sampleDesign = "";
        }
        try {
            JSONArray old = new JSONArray(prefs.getString("linked", "[]")), next = new JSONArray();
            for (int i = 0; i < old.length(); i++) if (!idOf(old.getJSONObject(i).optString("name")).equals(id)) next.put(old.getJSONObject(i));
            prefs.edit().putString("linked", next.toString()).apply();
        } catch (Exception ignored) { }
        dropApps(id);
        changed();
    }

    private void dropApps(String id) {
        File kept = appsOf(id);
        File[] files = kept.listFiles();
        if (files != null) for (File f : files) f.delete();
        kept.delete();
    }

    // ---- The apps of each PC, kept so buttons can be chosen without it ----

    private File appsOf(String id) { return new File(context.getFilesDir(), "apps/" + id); }

    /** What a game of the PC is called here: its store and its name there. */
    private static final String GAME = "((steam|ubisoft|gog|app):\\d{1,20}|(epic|riot|xbox|battlenet|ea):[\\w.!-]{1,150})";

    private static String nameOf(String target) {
        try { return hex(MessageDigest.getInstance("SHA-256").digest(target.getBytes(StandardCharsets.UTF_8))).substring(0, 24) + ".png"; }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    private static byte[] read(File f) throws IOException { return java.nio.file.Files.readAllBytes(f.toPath()); }

    /** Written beside it first, so one cut short never takes the place of a good one. */
    private static void keep(File f, byte[] data) {
        File dir = f.getParentFile(), part = new File(dir, f.getName() + ".part");
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return;
            java.nio.file.Files.write(part.toPath(), data);
            if (!part.renameTo(f)) part.delete();
        } catch (IOException e) { part.delete(); }
    }

    /** {at, list}: what the PC had installed and when it said so; null if it never did. */
    private JSONObject keptApps(String id) {
        if (!id.matches("[0-9a-f]{12}")) return null;
        try { return new JSONObject(new String(read(new File(appsOf(id), "list.json")), StandardCharsets.UTF_8)); } catch (Exception e) { return null; }
    }

    /** An empty file says that app has no picture. Smaller than the PC sends them: there may be hundreds. */
    private void keepIcon(String id, String target, byte[] png) {
        byte[] small = png;
        try {
            android.graphics.Bitmap b = png.length == 0 ? null : android.graphics.BitmapFactory.decodeByteArray(png, 0, png.length);
            if (b != null && b.getWidth() > 128) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                android.graphics.Bitmap.createScaledBitmap(b, 128, Math.max(1, b.getHeight() * 128 / b.getWidth()), true).compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
                small = out.toByteArray();
            }
        } catch (RuntimeException e) { return; }
        keep(new File(appsOf(id), nameOf(target)), small);
    }

    // ---- Port 8802: the panel inside the app ----

    /**
     * Every request says which PC it is about (the panel in a cookie, the notices in the address), so what was
     * tapped on one PC's panel never reaches another, even while the panel is changing PC.
     */
    private void panel(Http.Request req, Http.Reply reply) throws Exception {
        if (!req.from.isLoopbackAddress()) { reply.json(403, "{\"error\":\"forbidden\"}"); return; }
        String id = req.param("pc");
        if (id.isEmpty()) for (String c : req.header("cookie").split(";")) if (c.trim().startsWith("pc=")) id = c.trim().substring(3);
        Session s;
        if (id.equals(SAMPLE)) s = sample;
        else if (id.isEmpty()) s = viewed();
        else synchronized (lock) { s = sessions.get(id); }
        (s == null ? none : s).serve(req, reply, false);
    }

    // ---- One PC connected by command: what it says, what is asked of it, and the panel and settings page that show it ----

    final class Session {
        final String id, name;
        // Guarded by lock.
        private String key = "";
        private volatile boolean on;
        /** Grows with every window this PC opens: what was asked of the one before is not waited for. */
        private int epoch;
        private long lastSync;
        private String snapshot = null;
        private final List<String> orders = new ArrayList<>();
        private final java.util.Map<Integer, JSONObject> results = new java.util.HashMap<>();
        private int nextOrder;
        /**
         * The windows someone looks at go on a line of their own, beside the readings: the PC asks for the next piece wanted
         * and brings it back. `follower` is when that line was last heard, 0 when there is none.
         */
        private final java.util.ArrayDeque<String[]> jobs = new java.util.ArrayDeque<>();
        private final java.util.Map<Integer, Http.Request> shots = new java.util.HashMap<>();
        private long follower;
        private boolean leaving;
        /** Taken off the phone's list while it was connected: it goes as soon as it has left. */
        private volatile boolean gone;
        /** Until when it may be busy with what it was sent, and with what waits to be sent. */
        private long busyUntil, longest;
        /** The picture of what is playing, as the PC last sent it. */
        private String coverName = "";
        private byte[] cover;
        private final java.util.Map<String, byte[]> icons = new java.util.concurrent.ConcurrentHashMap<>();
        private final PhoneAi ai;
        private JSONObject timer;
        private final java.util.List<JSONObject> clips = new java.util.ArrayList<>();
        /** The last messages its chat apps announced, in memory only, so one can be answered. */
        private final java.util.ArrayDeque<JSONObject> notices = new java.util.ArrayDeque<>();
        private volatile String noticeAccess = "unknown";
        private final java.util.Set<String> noticeApps = java.util.Collections.synchronizedSet(new java.util.TreeSet<>());
        private long clipSeq = -1, clipAt, clipNext = 1;
        private boolean clipHidden;
        /** The PC's installed apps, asked again after a few minutes: listing them takes it a moment. */
        private JSONArray appsKept = new JSONArray();
        /** windows, mac or linux: which buttons it shows. */
        private volatile String system = "windows";
        private long appsAt;
        /** Pictures of the PC's open apps, by name, kept while the phone runs. */
        private final java.util.Map<String, byte[]> taskIcons = new java.util.concurrent.ConcurrentHashMap<>();
        /** The panels, settings pages and notices that listen to this PC. */
        private final List<Feed> streams = new CopyOnWriteArrayList<>();
        /** When it last said it is there, also while it is busy with an order. */
        private long lastWord;
        /** The kind of the last order it was given. */
        private String doing = "";

        Session(String id, String name) {
            this.id = id;
            this.name = name;
            this.ai = new PhoneAi(prefs, this::ask, this::aiChanged);
        }

        private void aiChanged() { try { tell("ai", ai.state().toString()); } catch (Exception ignored) { } }

        /** With the lock held. */
        private void reset() { orders.clear(); results.clear(); jobs.clear(); shots.clear(); follower = 0; }

        private void hangUp() {
            for (Feed f : streams) f.close();
            streams.clear();
        }

        private void tell(String event, String data) {
            for (Feed f : streams) if (!f.add(event, data)) { cut("page stopped reading"); streams.remove(f); f.close(); }
        }

        private void begin() {
            ExecutorService p = pool;
            int mine;
            synchronized (lock) { mine = epoch; }
            if (p != null) p.execute(() -> background(mine));
            if (p != null) p.execute(() -> { try { addApps(); tell("buttons", panelButtons(system).toString()); } catch (Exception ignored) { } });
            if (p != null) p.execute(() -> keepApps(mine));
        }

        /** Learns the apps of the PC and their pictures, little by little and once the panel is up, for when it is not connected. */
        private void keepApps(int mine) {
            try {
                Thread.sleep(12_000);
                JSONArray apps = here(mine) ? installed() : new JSONArray();
                for (int i = 0; i < apps.length() && i < 400 && here(mine); i++) {
                    String target = apps.getJSONObject(i).optString("target");
                    if (target.isEmpty() || target.length() > 2000 || new File(appsOf(id), nameOf(target)).exists()) continue;
                    fetchIcon(target);
                    Thread.sleep(400);
                }
            } catch (Exception ignored) { }
        }
        private boolean here(int mine) { synchronized (lock) { return on && epoch == mine; } }

        /** The first time a system connects, its buttons start with the usual apps that computer has. shared/systems.ts does the same on a PC. */
        private void addApps() throws Exception {
            synchronized (starting) {
                if (!on || !startsNow(system)) return;
                JSONArray apps = installed();
                if (apps.length() == 0) return;
                JSONObject d = defaults();
                String lang = "es".equals(settings().optString("lang")) ? "es" : "en";
                JSONArray wanted = d.getJSONObject("starters").getJSONArray(system), buttons = new JSONArray();
                java.util.Set<String> taken = new java.util.HashSet<>();
                for (int i = 0; i < wanted.length(); i++) {
                    JSONObject w = wanted.getJSONObject(i);
                    java.util.regex.Pattern match = java.util.regex.Pattern.compile(w.getString("match"), java.util.regex.Pattern.CASE_INSENSITIVE);
                    for (int j = 0; j < apps.length(); j++) {
                        String target = apps.getJSONObject(j).optString("target"), name = apps.getJSONObject(j).optString("name");
                        if (!match.matcher(target).find()) continue;
                        String shown = w.optString(lang, name);
                        taken.add(w.getString("id"));
                        buttons.put(new JSONObject().put("id", w.getString("id")).put("name", shown.substring(0, Math.min(40, shown.length()))).put("icon", "app").put("confirm", false)
                            .put("steps", new JSONArray().put(new JSONObject().put("type", "app").put("target", target).put("name", name))));
                        break;
                    }
                }
                synchronized (editing) {
                    if (!startsNow(system)) return;
                    JSONObject c = control();
                    boolean windows = system.equals("windows");
                    JSONArray before = windows ? c.getJSONArray("groups") : new JSONArray().put(d.getJSONObject("work").getJSONObject(lang).getJSONObject(system)), next = new JSONArray();
                    next.put(new JSONObject().put("id", "apps").put("name", lang.equals("es") ? "Aplicaciones" : "Apps").put("buttons", buttons));
                    for (int i = 0; i < before.length(); i++) next.put(before.get(i));
                    // Saving the Mac's list also saves the Windows one as it came: that one can still get its apps.
                    boolean untouched = !prefs.contains("control") || prefs.getBoolean("windowsNew", false);
                    prefs.edit().putString("control", c.put(listOf(system), next).toString()).putBoolean("windowsNew", untouched && !windows).apply();
                }
            }
            broadcastButtons();
        }

        /** The PC is there though it sends no readings: the panel goes on as it was. */
        private void alive() {
            synchronized (lock) {
                if (!on || System.currentTimeMillis() - lastSync > 90_000) return;
                lastWord = System.currentTimeMillis();
            }
            tell("alive", "{}");
        }

        /** About once a second: the PC's readings and answers come in, and what it has to do goes back. */
        private void sync(JSONObject body, Http.Reply reply) throws Exception {
            JSONObject snap = body.optJSONObject("snapshot");
            String crew = body.optString("crew");
            List<String> taken = new ArrayList<>();
            boolean back = false;
            synchronized (lock) {
                long quiet = System.currentTimeMillis() - lastSync;
                String told = body.optString("trouble").replaceAll("[^\\w ;]", "");
                if (on && (quiet > 3500 || !told.isEmpty())) cut("pc " + quiet / 100 / 10.0 + "s" + (busyUntil > 0 ? " busy:" + doing : "") + (System.currentTimeMillis() - lastWord < quiet ? " alive" : "") + (told.isEmpty() ? "" : " [" + told.trim() + "]"));
                lastSync = System.currentTimeMillis();
                // It went silent for a while, out of the Wi-Fi or asleep, and here it is again.
                if (!on) { on = back = true; epoch++; ended = false; arrivals++; latest = id; if (!viewed().on) viewing = id; }
                busyUntil = 0;
                if (snap != null) { snap.put("weather", weather == null ? JSONObject.NULL : new JSONObject(weather)); snapshot = snap.toString(); }
                JSONArray done = body.optJSONArray("results");
                for (int i = 0; done != null && i < done.length(); i++) {
                    JSONObject r = done.optJSONObject(i);
                    if (r != null && r.optJSONObject("result") != null) results.put(r.optInt("id"), r.optJSONObject("result"));
                }
                JSONObject c = body.optJSONObject("cover");
                if (c != null) {
                    try { cover = android.util.Base64.decode(c.optString("data"), android.util.Base64.DEFAULT); coverName = c.optString("name"); } catch (IllegalArgumentException ignored) { }
                }
                if (done != null && done.length() > 0) lock.notifyAll();
                // Holds the answer a little, so a button pressed on the panel reaches the PC right away.
                long until = System.currentTimeMillis() + 700;
                while (orders.isEmpty() && System.currentTimeMillis() < until) lock.wait(Math.max(1, until - System.currentTimeMillis()));
                taken.addAll(orders);
                orders.clear();
                if (!taken.isEmpty()) busyUntil = longest;
                longest = 0;
                if (leaving && !taken.isEmpty()) main.postDelayed(() -> { synchronized (lock) { if (leaving) end(this); } }, 1500);
            }
            if (back) { changed(); begin(); }
            if (snap != null) tell("snapshot", snap.toString());
            if (!crew.isEmpty()) ai.crew(crew);
            if (body.optJSONObject("notices") != null) heard(body.getJSONObject("notices"));
            reply.json(200, "{\"commands\":[" + String.join(",", taken) + "],\"watch\":" + watchNeeds(this) + "}");
        }

        /** New messages of the chosen apps go to the panels; agent/notices.ts does the same on an installed Phone Deck. */
        private void heard(JSONObject n) throws Exception {
            noticeAccess = n.optString("access");
            JSONArray apps = n.optJSONArray("apps"), fresh = n.optJSONArray("fresh");
            for (int i = 0; apps != null && i < apps.length() && noticeApps.size() < 100; i++) noticeApps.add(clip(apps.optString(i), 60));
            for (int i = 0; fresh != null && i < fresh.length(); i++) {
                JSONObject x = fresh.getJSONObject(i);
                String app = clip(x.optString("app"), 60), who = clip(x.optString("who"), 120);
                JSONObject shown = new JSONObject().put("id", clip(x.optString("id"), 40)).put("app", app).put("who", who).put("text", clip(x.optString("text"), 600)).put("time", x.optLong("time", System.currentTimeMillis()))
                    .put("reply", !who.isEmpty() && app.trim().toLowerCase(Locale.ROOT).matches("(microsoft )?teams.*|slack|discord|whatsapp.*"));
                synchronized (notices) { notices.addFirst(new JSONObject(shown.toString()).put("aumid", x.optString("aumid"))); while (notices.size() > 20) notices.removeLast(); }
                tell("notice", shown.toString());
            }
        }
        private JSONObject notice(String id) { synchronized (notices) { for (JSONObject n : notices) if (n.optString("id").equals(id)) return n; } return null; }

        /** Sends one order with the next answer to the PC and waits for its result. */
        private JSONObject ask(JSONObject order, long timeout) throws Exception {
            synchronized (lock) {
                if (!on) return null;
                int id = ++nextOrder, mine = epoch;
                doing = order.optString("do");
                longest = Math.max(longest, System.currentTimeMillis() + timeout);
                orders.add(new JSONObject().put("type", "order").put("id", id).put("order", order).toString());
                lock.notifyAll();
                long until = System.currentTimeMillis() + timeout;
                while (!results.containsKey(id) && on && epoch == mine && System.currentTimeMillis() < until) lock.wait(Math.max(1, until - System.currentTimeMillis()));
                return results.remove(id);
            }
        }

        /** A piece of a window as it looks now; null when the PC did not answer. `job` is what the PC's line reads: the window, the piece, its width and the last mark. */
        private Http.Request picture(String job) throws Exception {
            synchronized (lock) {
                if (!on) return null;
                int n = ++nextOrder, mine = epoch;
                long now = System.currentTimeMillis(), until = now + 9000;
                String[] mineJob = { n + " " + job };
                jobs.add(mineJob);
                if (now - follower > 12_000) callFollower();
                lock.notifyAll();
                while (!shots.containsKey(n) && on && epoch == mine && System.currentTimeMillis() < until) lock.wait(Math.max(1, until - System.currentTimeMillis()));
                jobs.remove(mineJob);
                return shots.remove(n);
            }
        }

        private void callFollower() throws Exception {
            follower = System.currentTimeMillis();
            orders.add(new JSONObject().put("type", "order").put("id", ++nextOrder).put("order", new JSONObject().put("do", "live")).toString());
        }

        /** The PC's lines for them, several at once: what each brings, and the next one it has to look at. */
        private void follow(Http.Request req, Http.Reply reply) throws Exception {
            String[] next = null;
            synchronized (lock) {
                boolean bye = !req.param("bye").isEmpty();
                follower = bye ? 0 : System.currentTimeMillis();
                if (req.param("n").matches("\\d{1,9}")) {
                    // One nobody waits for any more is not kept.
                    if (shots.size() > 20) shots.clear();
                    shots.put(Integer.parseInt(req.param("n")), req);
                    lock.notifyAll();
                }
                // Asked just as they were leaving: they are called again.
                if (bye) { if (!jobs.isEmpty()) { callFollower(); lock.notifyAll(); } }
                else {
                    long until = System.currentTimeMillis() + 5000;
                    while (on && jobs.isEmpty() && System.currentTimeMillis() < until) lock.wait(Math.max(1, until - System.currentTimeMillis()));
                    next = jobs.poll();
                    follower = System.currentTimeMillis();
                }
            }
            reply.text(200, "text/plain", next == null ? "" : next[0]);
        }

        /** The panel, and with `admin` also the settings page: the same routes a Phone Deck PC serves. */
        private void serve(Http.Request req, Http.Reply reply, boolean admin) throws Exception {
            String p = req.path;
            if (admin && p.startsWith("/api/admin/")) { admin(p.substring(11), req, reply); return; }
            if (p.equals("/api/icon")) { icon(req.param("b"), reply); return; }
            if (p.equals("/api/cuts")) {
                if (req.method.equals("POST")) { cut("panel " + new JSONObject(req.text()).optString("what").replaceAll("[^\\w .]", "")); reply.json(200, "{}"); return; }
                synchronized (cuts) { reply.json(200, new JSONObject().put("list", new JSONArray(new ArrayList<>(cuts))).toString()); }
                return;
            }
            if (p.equals("/api/ping")) { reply.json(200, "{\"ok\":true}"); return; }
            if (p.equals("/api/stream")) { stream(reply); return; }
            if (p.equals("/api/cover")) {
                if (this == sample) { reply.send(200, "image/svg+xml", bytes("web/sample.svg")); return; }
                byte[] c; String name;
                synchronized (lock) { c = cover; name = coverName; }
                if (c == null || !req.param("v").equals(name)) { reply.json(404, "{\"error\":\"no-cover\"}"); return; }
                reply.send(200, imageType(c), c);
                return;
            }
            if (req.method.equals("POST") && p.equals("/api/calendar/join")) { join(req, reply); return; }
            if (req.method.equals("POST") && p.equals("/api/order")) { reorder(this, req, reply); return; }
            if (req.method.equals("GET") && p.equals("/api/tasks")) { tasks(reply); return; }
            if (req.method.equals("GET") && p.equals("/api/market")) { reply.json(200, market()); return; }
            if (req.method.equals("GET") && p.equals("/api/market/chart")) { marketChart(req.param("symbol"), req.param("range"), reply); return; }
            if (req.method.equals("GET") && p.equals("/api/task-icon")) { taskIcon(req.param("v"), reply); return; }
            // The other computers are the panel's business: the settings page a PC opens never reaches them.
            if (p.equals("/api/pcs")) { if (admin) reply.json(200, "{\"list\":[]}"); else computers(this, req, reply); return; }
            if (p.equals("/api/pictures")) { pictures(req, reply); return; }
            if (!admin && req.method.equals("GET") && p.equals("/api/clipboard")) { clipboards(this, reply); return; }
            if (!admin && req.method.equals("POST") && p.equals("/api/files/pass")) { pass(this, req, reply); return; }
            if (!admin && p.startsWith("/api/edit/")) { edit(this, req.method + " " + p.substring(10), req, reply); return; }
            if (desk(req.method + " " + p, req, reply)) return;
            if (req.method.equals("POST") && p.startsWith("/api/")) { order(p.substring(5), req, reply); return; }
            if (p.startsWith("/api/")) { reply.json(404, "{\"error\":\"not-found\"}"); return; }
            if (!req.method.equals("GET")) { reply.json(405, "{\"error\":\"method\"}"); return; }
            String file = admin && (p.equals("/") || p.equals("/settings")) ? "settings.html" : p.equals("/") || p.equals("/panel") ? "index.html" : p.substring(1);
            if (file.contains("..") || (!admin && file.equals("settings.html"))) { reply.json(404, "{\"error\":\"not-found\"}"); return; }
            byte[] data;
            try { data = bytes("web/" + file); } catch (IOException e) { reply.json(404, "{\"error\":\"not-found\"}"); return; }
            reply.send(200, type(file), data, "Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.cloudflare.steamstatic.com https://shared.cloudflare.steamstatic.com; connect-src 'self' wss://irc-ws.chat.twitch.tv; frame-ancestors 'none'");
        }

        private void stream(Http.Reply reply) throws Exception {
            Feed out = new Feed(reply.events());
            // Listed before it is told how things are, so nothing that changes meanwhile is missed.
            streams.add(out);
            try {
                out.add("settings", settingsNow().toString());
                // Without a PC the page makes up everything else.
                if (this == sample) out.add("sample", sampleState().toString());
                out.add("pages", pagesNow(this));
                out.add("buttons", panelButtons(system).toString());
                if (this != sample) {
                    out.add("ai", ai.state().toString());
                    out.add("ics", icsSource().toString());
                    String snap;
                    synchronized (lock) { snap = snapshot; }
                    if (snap != null) out.add("snapshot", snap);
                    out.add("timer", timerNow());
                    out.add("notes", prefs.getString("notes", "[]"));
                    out.add("profiles", profilesNow().toString());
                }
                while (streams.contains(out)) out.pass();
            } catch (IOException | InterruptedException ignored) {
            } finally { streams.remove(out); out.close(); }
        }

        private void tasks(Http.Reply reply) throws Exception {
            JSONObject r = ask(new JSONObject().put("do", "tasks"), 15_000);
            if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return; }
            reply.json(200, new JSONObject().put("apps", r.optJSONArray("apps") == null ? new JSONArray() : r.getJSONArray("apps"))
                .put("procs", r.optJSONArray("procs") == null ? new JSONArray() : r.getJSONArray("procs"))
                .put("canClose", settings().optBoolean("allowKill", true)).toString());
        }

        private void taskIcon(String v, Http.Reply reply) throws Exception {
            if (!v.matches("[0-9a-f]{12}")) { reply.json(404, "{\"error\":\"no-icon\"}"); return; }
            byte[] png = taskIcons.get(v);
            if (png == null) {
                JSONObject r = ask(new JSONObject().put("do", "task-icon").put("v", v), 15_000);
                String data = r == null ? "" : r.optString("data", "");
                if (data.isEmpty() || "null".equals(data)) { reply.json(404, "{\"error\":\"no-icon\"}"); return; }
                png = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
                if (taskIcons.size() > 300) taskIcons.clear();
                taskIcons.put(v, png);
            }
            reply.send(200, "image/png", png, "Cache-Control: private, max-age=86400");
        }

        private JSONObject adminState() throws Exception {
            JSONObject d = defaults();
            String name;
            name = this.name;
            String screen = prefs.getString("screen", null);
            return new JSONObject()
                .put("screen", screen == null ? null : new JSONObject(screen)).put("system", system).put("version", version).put("autostart", JSONObject.NULL).put("phone", name)
                .put("settings", settings()).put("connection", new JSONObject().put("wifi", false).put("remote", false).put("port", 8766))
                .put("control", control()).put("pages", new JSONArray(pages())).put("kept", new JSONArray(prefs.getString("kept", "[]"))).put("designs", designs(this)).put("design", designOf(this)).put("ai", ai.form())
                .put("devices", new JSONArray()).put("addresses", new JSONArray()).put("fingerprint", tls.fingerprint)
                .put("androidApp", false).put("calendar", calendar()).put("feeds", new JSONObject(icsStatus));
        }

        private void admin(String what, Http.Request req, Http.Reply reply) throws Exception {
            String route = req.method + " " + what;
            if (what.startsWith("house") && house(req.method + " /api/" + what, req, reply)) return;
            switch (route) {
                case "GET backup": reply.json(200, backupState()); return;
                case "POST backup": reply.json(200, setBackup(body(req).optBoolean("on"))); return;
                case "GET kept": reply.json(200, keptPages()); return;
                case "PUT kept": keepPages(req, reply); return;
                case "GET before": reply.json(200, beforeOf(req.param("device"))); return;
                case "POST name": {
                    JSONObject in = body(req);
                    String id = in.optString("id");
                    if (!knows(id)) { reply.json(404, "{\"error\":\"no-device\"}"); return; }
                    Pc.call(prefs, id, in.optString("name"));
                    changed();
                    reply.json(200, adminState().toString());
                    return;
                }
                case "GET state": addApps(); reply.json(200, adminState().toString()); return;
                case "PATCH settings": {
                    if (!change(new JSONObject(req.text()), reply)) return;
                    reply.json(200, adminState().toString());
                    return;
                }
                case "PUT pages": {
                    String whose = req.param("device");
                    if (!whose.isEmpty() && !isDesign(whose)) { reply.json(404, "{\"error\":\"no-device\"}"); return; }
                    Object pages = req.body.length > MAX_SAVED ? null : new org.json.JSONTokener(req.text()).nextValue();
                    boolean drop = !whose.isEmpty() && pages == JSONObject.NULL;
                    if (!drop && (!(pages instanceof JSONArray) || ((JSONArray) pages).length() == 0)) { reply.json(400, "{\"error\":\"bad-pages\"}"); return; }
                    if (!drop && req.param("more").isEmpty()) remember(whose, (JSONArray) pages);
                    if (!whose.isEmpty()) {
                        if (!keepDesign(whose, drop ? null : pages.toString(), req.param("name"))) { reply.json(400, "{\"error\":\"too-many\"}"); return; }
                        synchronized (lock) { drafts.remove(whose); }
                        broadcastPages();
                        reply.json(200, adminState().toString());
                        return;
                    }
                    savePages(pages.toString());
                    synchronized (lock) { drafts.remove(""); }
                    broadcastPages();
                    reply.json(200, adminState().toString());
                    return;
                }
                case "PUT control": {
                    Object c = req.body.length > MAX_SAVED ? null : new org.json.JSONTokener(req.text()).nextValue();
                    if (!(c instanceof JSONObject) || ((JSONObject) c).optJSONArray("groups") == null) { reply.json(400, "{\"error\":\"bad-control\"}"); return; }
                    synchronized (editing) {
                        // A list that was not sent (an older backup has only the Windows one) stays as it is.
                        JSONObject now = control(), next = (JSONObject) c;
                        for (String s : new String[] { "mac", "linux" }) {
                            if (next.has(s) && next.optJSONArray(s) == null) next.remove(s);
                            if (!next.has(s) && now.has(s)) next.put(s, now.get(s));
                        }
                        prefs.edit().putString("control", next.toString()).putBoolean("windowsNew", false).apply();
                    }
                    broadcastButtons();
                    reply.json(200, adminState().toString());
                    return;
                }
                case "POST preview": {
                    JSONObject in = new JSONObject(req.text());
                    String whose = in.optString("device");
                    if (!whose.isEmpty() && !isDesign(whose)) { reply.json(404, "{\"error\":\"no-device\"}"); return; }
                    JSONArray draft = in.optJSONArray("pages");
                    synchronized (lock) { if (draft == null) drafts.remove(whose); else { drafts.put(whose, draft.toString()); draftFrom.put(whose, this); } draftAt = System.currentTimeMillis(); }
                    broadcastPages();
                    if (draft != null) main.postDelayed(() -> dropDrafts(null), 5 * 60_000 + 1000);
                    reply.json(200, "{}");
                    return;
                }
                case "POST theme-preview": {
                    JSONObject t = new JSONObject(req.text()).optJSONObject("theme");
                    synchronized (lock) { draftTheme = t; draftThemeAt = System.currentTimeMillis(); }
                    broadcast("settings", settingsNow().toString());
                    reply.json(200, "{}");
                    return;
                }
                case "GET notices": {
                    java.util.Set<String> apps = new java.util.LinkedHashSet<>(java.util.Arrays.asList("Microsoft Teams", "Slack", "WhatsApp", "Discord"));
                    synchronized (noticeApps) { apps.addAll(noticeApps); }
                    reply.json(200, new JSONObject().put("access", system.equals("windows") ? noticeAccess : "unsupported").put("apps", new JSONArray(apps)).toString());
                    return;
                }
                case "GET options": {
                    JSONObject r = ask(new JSONObject().put("do", "options"), 30_000);
                    if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return; }
                    reply.json(200, r.toString());
                    return;
                }
                case "GET icon": {
                    byte[] png = iconFor(req.param("target"));
                    if (png == null) { reply.json(404, "{\"error\":\"no-icon\"}"); return; }
                    reply.send(200, "image/png", png);
                    return;
                }
                case "POST try": {
                    JSONArray steps = new JSONObject(req.text()).optJSONArray("steps");
                    if (steps == null) { reply.json(400, "{\"error\":\"bad-steps\"}"); return; }
                    JSONObject r = ask(new JSONObject().put("do", "steps").put("steps", steps), 90_000);
                    if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return; }
                    reply.json(200, r.toString());
                    return;
                }
                case "PATCH ai": {
                    JSONObject patch = new JSONObject(req.text());
                    String bad = ai.change(patch);
                    if (bad != null) { reply.json(400, "{\"error\":\"bad-value:" + bad.replaceAll("\\W", "") + "\"}"); return; }
                    for (Session s : everyone()) if (patch.has("tasks") && !patch.getBoolean("tasks") && s.on && s.ai.usedCrew()) pool.execute(() -> { try { s.crew(new JSONObject().put("act", "stop-all")); } catch (Exception ignored) { } });
                    for (Session s : everyone()) if (patch.has("chat") && !patch.getBoolean("chat") && s.on && s.ai.usedCrew()) pool.execute(() -> { try { s.crew(new JSONObject().put("act", "chat-new")); } catch (Exception ignored) { } });
                    reply.json(200, adminState().toString());
                    return;
                }
                case "POST hooks": {
                    boolean want = new JSONObject(req.text()).optBoolean("on");
                    JSONObject r = crew(new JSONObject().put("act", "hooks").put("on", want));
                    if (r == null || !r.optBoolean("ok")) { reply.json(r == null ? 504 : 500, "{\"error\":\"claude-settings\"}"); return; }
                    ai.hooked(want);
                    reply.json(200, adminState().toString());
                    return;
                }
                case "PUT calendar": {
                    JSONObject next = req.body.length > 200_000 ? null : readCalendar(req.text());
                    if (next == null) { reply.json(400, "{\"error\":\"bad-calendar\"}"); return; }
                    prefs.edit().putString("calendar", next.toString()).apply();
                    java.util.Set<String> ids = new java.util.HashSet<>();
                    JSONArray feeds = next.getJSONArray("feeds");
                    for (int i = 0; i < feeds.length(); i++) ids.add(feeds.getJSONObject(i).getString("id"));
                    icsFiles.keySet().retainAll(ids);
                    icsStatus.keySet().retainAll(ids);
                    refreshCalendars(true);
                    reply.json(200, adminState().toString());
                    return;
                }
                case "POST calendar/refresh": {
                    refreshCalendars(true);
                    reply.json(200, adminState().toString());
                    return;
                }
                case "GET market/search": {
                    String q = req.param("q").trim();
                    if (q.length() > 60) q = q.substring(0, 60);
                    if (q.isEmpty()) { reply.json(200, "[]"); return; }
                    try {
                        JSONArray found = getJson(YAHOO + "/v1/finance/search?quotesCount=10&newsCount=0&listsCount=0&q=" + java.net.URLEncoder.encode(q, "UTF-8")).optJSONArray("quotes"), out = new JSONArray();
                        for (int i = 0; found != null && i < found.length() && out.length() < 10; i++) {
                            JSONObject f = found.getJSONObject(i);
                            String symbol = f.optString("symbol"), type = f.optString("quoteType");
                            if (!isSymbol(symbol) || type.isEmpty() || type.equals("OPTION") || type.equals("FUTURE")) continue;
                            String name = f.optString("shortname", f.optString("longname", symbol));
                            out.put(new JSONObject().put("symbol", symbol).put("name", name.length() > 80 ? name.substring(0, 80) : name).put("type", type).put("exchange", f.optString("exchDisp")));
                        }
                        reply.json(200, out.toString());
                    } catch (Exception e) { reply.json(502, "{\"error\":\"market-service\"}"); }
                    return;
                }
                case "GET cities": {
                    String q = req.param("q").trim();
                    if (q.length() > 80) q = q.substring(0, 80);
                    if (q.length() < 2) { reply.json(200, "[]"); return; }
                    try {
                        JSONObject d = getJson("https://geocoding-api.open-meteo.com/v1/search?count=5&name=" + java.net.URLEncoder.encode(q, "UTF-8") + "&language=" + settings().optString("lang", "en"));
                        JSONArray found = d.optJSONArray("results"), out = new JSONArray();
                        for (int i = 0; found != null && i < found.length(); i++) {
                            JSONObject r = found.getJSONObject(i);
                            StringBuilder name = new StringBuilder(r.optString("name"));
                            for (String part : new String[] { r.optString("admin1"), r.optString("country") }) if (!part.isEmpty()) name.append(", ").append(part);
                            out.put(new JSONObject().put("name", name.toString()).put("lat", r.getDouble("latitude")).put("lon", r.getDouble("longitude")));
                        }
                        reply.json(200, out.toString());
                    } catch (Exception e) { reply.json(502, "{\"error\":\"weather-service\"}"); }
                    return;
                }
                default: reply.json(404, "{\"error\":\"not-found\"}");
            }
        }

        private byte[] iconFor(String target) throws Exception {
            if (target.isEmpty() || target.length() > 2000) return null;
            if (this == sample) {
                if (!samplePc.matches("[0-9a-f]{12}")) return null;
                try { byte[] kept = read(new File(appsOf(samplePc), nameOf(target))); return kept.length == 0 ? null : kept; } catch (IOException e) { return null; }
            }
            byte[] cached = icons.get(target);
            if (cached != null) return cached;
            byte[] png = fetchIcon(target);
            if (png != null) icons.put(target, png);
            return png;
        }

        private byte[] fetchIcon(String target) throws Exception {
            JSONObject r = ask(new JSONObject().put("do", "icon").put("target", target), 15_000);
            if (r == null) return null;
            byte[] png = r.isNull("data") ? new byte[0] : android.util.Base64.decode(r.optString("data"), android.util.Base64.DEFAULT);
            keepIcon(id, target, png);
            return png.length == 0 ? null : png;
        }

        private void icon(String buttonId, Http.Reply reply) throws Exception {
            JSONObject b = button(system, buttonId);
            String target = b == null ? null : iconTarget(b);
            byte[] png = target == null ? null : iconFor(target);
            if (png == null) { reply.json(404, "{\"error\":\"no-icon\"}"); return; }
            reply.send(200, "image/png", png, iconLife());
        }

        /** The small ones kept for when there is no PC must not take the place of the PC's own. */
        private String iconLife() { return this == sample ? "Cache-Control: no-store" : "Cache-Control: private, max-age=86400"; }

        /** While a PC is connected: the weather, the calendars and the AI widgets, each at its own pace. */
        private void background(int mine) {
            while (true) {
                synchronized (lock) { if (!on || epoch != mine) return; }
                refreshWeather(false);
                refreshCalendars(false);
                ai.tick();
                try { Thread.sleep(3000); } catch (InterruptedException e) { return; }
            }
        }

        /** The panel read the link from the calendar; the phone checks it before the PC opens it. */
        private void join(Http.Request req, Http.Reply reply) throws Exception {
            String link = new JSONObject(req.text()).optString("link");
            if (!calendar().optBoolean("join") || !isCallLink(link)) { reply.json(404, "{\"error\":\"no-link\"}"); return; }
            JSONObject r = ask(new JSONObject().put("do", "call-join").put("target", link), 15_000);
            if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return; }
            reply.json(200, r.toString());
        }

        /** Opens the settings page in the PC's browser. */
        boolean openSettings(String section) {
            try { JSONObject r = ask(new JSONObject().put("do", "settings").put("section", section), 10_000); return r != null && r.optBoolean("ok"); } catch (Exception e) { return false; }
        }

        /** What the panel asked for, passed to the PC as an order. Only the actions a panel may take get through. */
        private void order(String what, Http.Request req, Http.Reply reply) throws Exception {
            JSONObject in = new JSONObject(req.text().isEmpty() ? "{}" : req.text());
            JSONObject o = new JSONObject();
            boolean pomodoro = false;
            switch (what) {
                case "media": {
                    String a = in.optString("action");
                    if (a.equals("seek")) {
                        double at = in.optDouble("at", -1);
                        if (!(at >= 0 && at <= 86_400_000)) { reply.json(400, "{\"error\":\"bad-position\"}"); return; }
                        o.put("at", Math.round(at));
                    } else if (a.equals("shuffle") && in.opt("on") instanceof Boolean) { o.put("mode", in.getBoolean("on") ? "on" : "off");
                    } else if (a.equals("repeat") && in.optString("mode").matches("off|all|one")) { o.put("mode", in.getString("mode"));
                    } else if (!a.matches("toggle|next|previous")) { reply.json(400, "{\"error\":\"bad-action\"}"); return; }
                    o.put("do", "media").put("action", a);
                    break;
                }
                case "audio": {
                    o.put("do", "audio");
                    if (in.opt("output") instanceof String) { o.put("output", in.getString("output")); break; }
                    if (in.opt("input") instanceof String) { o.put("input", in.getString("input")); break; }
                    if (Boolean.TRUE.equals(in.opt("settings"))) { o.put("settings", true); break; }
                    String target = in.optString("target");
                    if (!target.matches("master|mic|player|app:[^\\u0000-\\u001f]{1,100}")) { reply.json(400, "{\"error\":\"bad-audio\"}"); return; }
                    o.put("target", target);
                    if (in.has("volume")) {
                        double v = in.optDouble("volume", -1);
                        if (!(v >= 0 && v <= 100)) { reply.json(400, "{\"error\":\"bad-audio\"}"); return; }
                        o.put("volume", Math.round(v));
                    }
                    if (in.has("muted")) {
                        Object m = in.get("muted");
                        if (!(m instanceof Boolean)) { reply.json(400, "{\"error\":\"bad-audio\"}"); return; }
                        o.put("muted", m);
                    }
                    break;
                }
                case "system": {
                    String a = in.optString("action");
                    if (!a.matches("lock|suspend|shutdown")) { reply.json(400, "{\"error\":\"bad-action\"}"); return; }
                    o.put("do", "system").put("action", a);
                    break;
                }
                case "kill": {
                    if (!settings().optBoolean("allowKill", true)) { reply.json(403, "{\"error\":\"disabled\"}"); return; }
                    int pid = in.optInt("pid", 0);
                    if (pid <= 0 || !in.has("started")) { reply.json(400, "{\"error\":\"bad-process\"}"); return; }
                    o.put("do", "kill").put("pid", pid).put("started", in.getLong("started"));
                    break;
                }
                case "tasks/close": {
                    if (!settings().optBoolean("allowKill", true)) { reply.json(403, "{\"error\":\"disabled\"}"); return; }
                    int pid = in.optInt("pid", 0);
                    if (pid <= 0 || !in.has("started")) { reply.json(400, "{\"error\":\"bad-process\"}"); return; }
                    o.put("do", "close").put("pid", pid).put("started", in.getLong("started"));
                    break;
                }
                case "button": {
                    JSONObject b = button(system, in.optString("id"));
                    if (b == null) { reply.json(404, "{\"error\":\"no-button\"}"); return; }
                    JSONArray steps = b.optJSONArray("steps");
                    for (int i = 0; steps != null && i < steps.length(); i++) if ("pomodoro".equals(steps.getJSONObject(i).optString("type"))) pomodoro = true;
                    o.put("do", "steps").put("steps", steps == null ? new JSONArray() : steps);
                    break;
                }
                default: reply.json(404, "{\"error\":\"not-found\"}"); return;
            }
            JSONObject r = ask(o, what.equals("button") ? 90_000 : 15_000);
            if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return; }
            if (pomodoro && r.optBoolean("ok")) tell("pomodoro", "{}");
            // A profile's theme and page belong to the phone: the PC only said yes to them.
            JSONArray ran = o.optJSONArray("steps");
            for (int i = 0; r.optBoolean("ok") && ran != null && i < ran.length(); i++) {
                JSONObject s = ran.getJSONObject(i);
                if ("page".equals(s.optString("type"))) r.put("page", s.optString("page"));
                if ("theme".equals(s.optString("type")) && s.optString("theme").matches("auto|" + THEMES)) setTheme(s.optString("theme"));
            }
            reply.json(200, r.toString());
        }

        private String timerNow() { synchronized (lock) { return timer == null ? "null" : timer.toString(); } }

        private JSONArray installed() throws Exception {
            if (this == sample) { JSONObject kept = keptApps(samplePc); return kept == null ? new JSONArray() : kept.getJSONArray("list"); }
            synchronized (lock) { if (appsKept.length() > 0 && System.currentTimeMillis() - appsAt < 5 * 60_000) return appsKept; }
            JSONObject r = ask(new JSONObject().put("do", "apps"), 30_000);
            JSONArray list = r == null || r.optJSONArray("list") == null ? new JSONArray() : r.getJSONArray("list");
            synchronized (lock) { appsKept = list; appsAt = System.currentTimeMillis(); }
            if (list.length() > 0) keep(new File(appsOf(id), "list.json"), new JSONObject().put("at", System.currentTimeMillis()).put("list", list).toString().getBytes(StandardCharsets.UTF_8));
            return list;
        }

        private boolean isInstalled(String target) throws Exception {
            JSONArray list = installed();
            for (int i = 0; !target.isEmpty() && i < list.length(); i++) if (target.equals(list.getJSONObject(i).optString("target"))) return true;
            return false;
        }

        private JSONObject crew(JSONObject order) throws Exception {
            JSONObject r = ask(new JSONObject().put("do", "crew").put("json", order.toString()), 20_000);
            return r == null || !r.has("out") ? null : new JSONObject(r.getString("out"));
        }

        private boolean claude(String route, Http.Request req, Http.Reply reply) throws Exception {
            boolean permission = route.equals("POST /api/permission");
            if (!permission && !req.path.startsWith("/api/ai/")) return false;
            JSONObject s = ai.settings(), in = req.method.equals("POST") ? body(req) : new JSONObject(), o = new JSONObject();
            boolean chat = s.optBoolean("chat"), tasks = s.optBoolean("tasks"), on = true;
            String id = in.optString("id"), text = in.optString("text");
            boolean good = id.length() <= 1000, words = !text.trim().isEmpty() && text.length() <= 8000;
            switch (route) {
                case "POST /api/permission": {
                    String a = in.optString("answer");
                    on = id.startsWith("own-") ? tasks : s.optBoolean("answers");
                    good &= !id.isEmpty() && (a.equals("allow") || a.equals("always") || a.equals("deny"));
                    good &= text.length() <= 8000;
                    o.put("act", "answer").put("id", id).put("answer", a).put("text", text).put("answers", in.opt("answers"));
                    break;
                }
                case "GET /api/ai/session": id = req.param("id"); good = !id.isEmpty() && id.length() <= 1000; o.put("act", "detail").put("id", id); break;
                case "GET /api/ai/history": o.put("act", "history"); break;
                case "GET /api/ai/projects": on = tasks; o.put("act", "projects"); break;
                case "POST /api/ai/chat": {
                    on = chat;
                    if (in.optBoolean("fresh")) o.put("act", "chat-new"); else { good = words; o.put("act", "chat").put("text", text); }
                    break;
                }
                case "POST /api/ai/task": {
                    on = tasks;
                    String path = in.optString("path");
                    good &= words && (!id.isEmpty() || (!path.isEmpty() && path.length() <= 1000));
                    if (!id.isEmpty()) o.put("act", "more").put("id", id); else o.put("act", "task").put("path", path);
                    o.put("text", text);
                    break;
                }
                case "POST /api/ai/stop": good &= !id.isEmpty(); o.put("act", "stop").put("id", id); break;
                default: return false;
            }
            if (!on) { reply.json(403, "{\"error\":\"disabled\"}"); return true; }
            if (!good) { reply.json(400, "{\"error\":\"bad-value\"}"); return true; }
            answer(reply, crew(o));
            return true;
        }

        private boolean desk(String route, Http.Request req, Http.Reply reply) throws Exception {
            if (claude(route, req, reply) || house(route, req, reply)) return true;
            switch (route) {
                case "GET /api/screens": answer(reply, ask(new JSONObject().put("do", "screens"), 15_000)); return true;
                case "POST /api/screens": {
                    JSONObject in = body(req), o = new JSONObject();
                    if (in.optBoolean("off")) o.put("do", "screens-off");
                    else if (in.optString("mode").matches("extend|clone|internal|external")) o.put("do", "display").put("mode", in.getString("mode"));
                    else if (in.has("brightness") && in.optInt("brightness", -1) >= 0 && in.optInt("brightness", -1) <= 100 && in.optString("id").length() < 100)
                        o.put("do", "brightness").put("id", in.optString("id")).put("value", in.getInt("brightness"));
                    else { reply.json(400, "{\"error\":\"bad-screen\"}"); return true; }
                    answer(reply, ask(o, 15_000));
                    return true;
                }
                case "GET /api/windows": answer(reply, ask(new JSONObject().put("do", "windows"), 15_000)); return true;
                case "POST /api/allow": {
                    String what = body(req).optString("what");
                    if (!what.matches("access|screen")) { reply.json(400, "{\"error\":\"bad-permission\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "allow").put("what", what), 15_000));
                    return true;
                }
                case "POST /api/windows": {
                    JSONObject in = body(req);
                    if (!in.optString("id").matches("\\d{1,20}") || !in.optString("action").matches("focus|min|max|restore|next|close")) { reply.json(400, "{\"error\":\"bad-window\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "window").put("id", in.getString("id")).put("action", in.getString("action")), 15_000));
                    return true;
                }
                case "GET /api/games": answer(reply, ask(new JSONObject().put("do", "games"), 20_000)); return true;
                case "GET /api/games/cover": {
                    if (!req.param("id").matches(GAME)) { reply.json(400, "{\"error\":\"bad-game\"}"); return true; }
                    JSONObject r = ask(new JSONObject().put("do", "game-cover").put("id", req.param("id")), 15_000);
                    String data = r == null || r.isNull("data") ? "" : r.optString("data", "");
                    if (data.isEmpty()) { reply.json(404, "{\"error\":\"no-cover\"}"); return true; }
                    byte[] cover = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
                    reply.send(200, imageType(cover), cover);
                    return true;
                }
                // ---- Batch 4: the internet for widgets, the speed test, photos and packages ----
                case "GET /api/fetch": {
                    boolean image = "image".equals(req.param("kind"));
                    Fetched got;
                    try { got = fetchPublic(req.param("url"), image, 3); }
                    catch (IllegalArgumentException e) { reply.json(400, "{\"error\":\"bad-url\"}"); return true; }
                    catch (Exception e) { reply.json(502, "{\"error\":\"fetch-failed\"}"); return true; }
                    reply.send(200, got.type, got.body, "X-Status: " + got.status, "Content-Security-Policy: default-src 'none'; sandbox");
                    return true;
                }
                case "POST /api/open-settings": {
                    String section = body(req).optString("section");
                    if (!section.matches("[a-zA-Z]{1,20}")) { reply.json(400, "{\"error\":\"bad-section\"}"); return true; }
                    reply.json(200, new JSONObject().put("ok", openSettings(section)).toString());
                    return true;
                }
                case "POST /api/open-link": {
                    String link = body(req).optString("url");
                    if (!goodLink(link)) { reply.json(400, "{\"error\":\"bad-link\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "open").put("target", link), 15_000));
                    return true;
                }
                case "GET /api/speed": {
                    JSONObject r = ask(new JSONObject().put("do", "speed"), 15_000);
                    reply.json(r == null ? 504 : 200, r == null ? "{\"error\":\"no-answer\"}" : String.valueOf(r.opt("state")));
                    return true;
                }
                case "POST /api/speed": answer(reply, ask(new JSONObject().put("do", "speed-start"), 15_000)); return true;
                case "GET /api/photos": {
                    if (req.param("folder").length() > 400) { reply.json(400, "{\"error\":\"bad-folder\"}"); return true; }
                    JSONObject r = ask(new JSONObject().put("do", "photos").put("folder", req.param("folder")), 60_000);
                    reply.json(r == null ? 504 : 200, r == null ? "{\"error\":\"no-answer\"}" : String.valueOf(r.opt("result")));
                    return true;
                }
                case "GET /api/photos/get": {
                    String file = req.param("path");
                    if (file.isEmpty() || file.length() > 600 || !file.toLowerCase(java.util.Locale.ROOT).matches(".*\\.(jpe?g|png|heic|heif|webp|bmp|gif)")) { reply.json(400, "{\"error\":\"bad-photo\"}"); return true; }
                    int max; try { max = Integer.parseInt(req.param("max")); } catch (Exception e) { max = 1600; }
                    JSONObject r = ask(new JSONObject().put("do", "photo").put("path", file).put("max", max), 30_000);
                    Object result = r == null ? null : r.opt("result");
                    if (!(result instanceof JSONObject)) { reply.json(404, "{\"error\":\"no-photo\"}"); return true; }
                    reply.json(200, result.toString());
                    return true;
                }
                case "GET /api/parcels": reply.json(200, prefs.getString("parcels", "[]")); return true;
                case "PUT /api/parcels": {
                    JSONArray next = readParcels(new JSONArray(new String(req.body, java.nio.charset.StandardCharsets.UTF_8)));
                    if (next == null) { reply.json(400, "{\"error\":\"bad-parcels\"}"); return true; }
                    prefs.edit().putString("parcels", next.toString()).apply();
                    reply.json(200, next.toString());
                    return true;
                }
                // ---- Batch 5: the PC's search and pictures of its screens ----
                case "GET /api/pc-system": reply.json(200, new JSONObject().put("system", system).toString()); return true;
                case "GET /api/search/apps": reply.json(200, new JSONObject().put("list", installed()).toString()); return true;
                case "GET /api/search/icon": {
                    String target = req.param("target");
                    byte[] png = isInstalled(target) ? iconFor(target) : null;
                    if (png == null) { reply.json(404, "{\"error\":\"no-icon\"}"); return true; }
                    reply.send(200, "image/png", png, iconLife());
                    return true;
                }
                case "GET /api/search/files": {
                    String q = req.param("q").trim();
                    if (q.isEmpty()) { reply.json(200, "{\"list\":[]}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "find").put("query", q.length() > 200 ? q.substring(0, 200) : q), 15_000));
                    return true;
                }
                case "POST /api/search/open": {
                    JSONObject in = body(req), o = new JSONObject();
                    if (in.has("target")) {
                        // Only an app Windows lists as installed, never any program by its path.
                        if (!isInstalled(in.optString("target"))) { reply.json(400, "{\"error\":\"bad-app\"}"); return true; }
                        o.put("do", "open-app").put("target", in.getString("target"));
                    } else {
                        String file = in.optString("path");
                        if (file.isEmpty() || file.length() > 1000) { reply.json(400, "{\"error\":\"bad-file\"}"); return true; }
                        o.put("do", "open-found").put("path", file).put("folder", in.optBoolean("folder"));
                    }
                    answer(reply, ask(o, 15_000));
                    return true;
                }
                case "POST /api/capture": {
                    String screen = body(req).optString("screen");
                    if (screen.length() > 100) { reply.json(400, "{\"error\":\"bad-screen\"}"); return true; }
                    JSONObject r = ask(new JSONObject().put("do", "capture").put("id", screen), 20_000);
                    Object shot = r == null ? null : r.opt("result");
                    if (!(shot instanceof JSONObject)) { reply.json(r == null ? 504 : 502, "{\"error\":\"no-capture\"}"); return true; }
                    reply.json(200, shot.toString());
                    return true;
                }
                case "POST /api/capture/copy": {
                    String id = body(req).optString("id");
                    if (!id.matches("[0-9a-f]{32}")) { reply.json(400, "{\"error\":\"bad-capture\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "capture-copy").put("id", id), 15_000));
                    return true;
                }
                case "POST /api/fps/allow": {
                    answer(reply, ask(new JSONObject().put("do", "fps-allow"), 15_000));
                    return true;
                }
                case "POST /api/games": {
                    String id = body(req).optString("id");
                    if (!id.matches(GAME)) { reply.json(400, "{\"error\":\"bad-game\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "game-launch").put("id", id), 15_000));
                    return true;
                }
                case "POST /api/call": {
                    String action = body(req).optString("action");
                    if (!action.matches("mic|camera|hand|leave")) { reply.json(400, "{\"error\":\"bad-action\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "call").put("action", action), 15_000));
                    return true;
                }
                case "POST /api/ring": {
                    JSONObject in = body(req);
                    String id = in.optString("id"), action = in.optString("action");
                    if (id.isEmpty() || id.length() > 200 || !action.matches("answer|decline|silence|open")) { reply.json(400, "{\"error\":\"bad-action\"}"); return true; }
                    JSONObject n = action.equals("open") ? notice(id) : null;
                    if (action.equals("open") && n == null) { reply.json(200, "{\"ok\":false,\"result\":\"gone\"}"); return true; }
                    JSONObject r = ask(n != null ? new JSONObject().put("do", "chat-show").put("app", n.optString("app")).put("aumid", n.optString("aumid")) : new JSONObject().put("do", "ring").put("id", id).put("action", action), 15_000);
                    reply.json(200, new JSONObject().put("ok", r != null && (r.optBoolean("ok") || r.optString("result").equals("ok"))).put("result", r == null ? "failed" : r.optString("result")).toString());
                    return true;
                }
                case "POST /api/reply": {
                    JSONObject in = body(req), n = notice(in.optString("id"));
                    String text = in.optString("text").trim();
                    if (text.isEmpty() || text.length() > 2000) { reply.json(400, "{\"error\":\"bad-reply\"}"); return true; }
                    if (n == null) { reply.json(200, "{\"result\":\"gone\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "chat-reply").put("app", n.optString("app")).put("aumid", n.optString("aumid")).put("who", n.optString("who")).put("text", text), 40_000));
                    return true;
                }
                case "POST /api/discord": {
                    // The same keys as shared/types.ts discordKeys: they go in Discord → Settings → Keybinds.
                    String keys;
                    switch (body(req).optString("action")) {
                        case "mute": keys = "ctrl+shift+f7"; break;
                        case "deafen": keys = "ctrl+shift+f8"; break;
                        case "leave": keys = "ctrl+shift+f9"; break;
                        default: reply.json(400, "{\"error\":\"bad-action\"}"); return true;
                    }
                    JSONObject r = ask(new JSONObject().put("do", "steps").put("steps", new JSONArray().put(new JSONObject().put("type", "keys").put("keys", keys))), 15_000);
                    reply.json(200, new JSONObject().put("ok", r != null && r.optBoolean("ok")).toString());
                    return true;
                }
                case "POST /api/timer": {
                    JSONObject in = body(req);
                    if (in.optBoolean("cancel")) { synchronized (lock) { timer = null; } tell("timer", "null"); reply.json(200, "{\"timer\":null}"); return true; }
                    String action = in.optString("action");
                    boolean after = in.optBoolean("afterMedia");
                    double minutes = in.isNull("minutes") ? -1 : in.optDouble("minutes", -1);
                    if (!action.matches("suspend|shutdown|lock") || (minutes == -1 && !after) || (minutes != -1 && !(minutes >= 1 && minutes <= 1440))) { reply.json(400, "{\"error\":\"bad-timer\"}"); return true; }
                    long now = System.currentTimeMillis();
                    JSONObject t = new JSONObject().put("action", action).put("at", minutes == -1 ? JSONObject.NULL : (Object) (now + Math.round(minutes * 60_000))).put("afterMedia", after).put("started", now);
                    synchronized (lock) { timer = t; }
                    tell("timer", t.toString());
                    pool.execute(() -> watchTimer(t));
                    reply.json(200, new JSONObject().put("timer", t).toString());
                    return true;
                }
                case "GET /api/clipboard": {
                    readClip();
                    synchronized (lock) { reply.json(200, new JSONObject().put("items", new JSONArray(clips)).put("hidden", clipHidden).toString()); }
                    return true;
                }
                case "POST /api/clipboard": {
                    String text = body(req).optString("text");
                    if (text.isEmpty() || text.length() > 20_000) { reply.json(400, "{\"error\":\"bad-text\"}"); return true; }
                    JSONObject r = writeClip(text);
                    if (r != null && r.optBoolean("ok")) synchronized (lock) { addClip(text, "phone"); }
                    answer(reply, r);
                    return true;
                }
                case "GET /api/files": answer(reply, ask(new JSONObject().put("do", "files"), 15_000)); return true;
                case "POST /api/files/part": {
                    if (req.body.length > 2_200_000) { reply.json(413, "{\"error\":\"too-large\"}"); return true; }
                    JSONObject o = new JSONObject().put("do", "file-put").put("id", req.param("id")).put("name", req.param("name"))
                        .put("at", Long.parseLong(req.param("at").matches("\\d{1,15}") ? req.param("at") : "-1")).put("last", req.param("last").equals("1"))
                        .put("data", android.util.Base64.encodeToString(req.body, android.util.Base64.NO_WRAP));
                    JSONObject r = ask(o, 60_000);
                    if (r == null || !r.optBoolean("ok")) { reply.json(r == null ? 504 : 400, "{\"error\":\"bad-part\"}"); return true; }
                    reply.json(200, new JSONObject().put("name", r.optString("name")).toString());
                    return true;
                }
                case "GET /api/files/get": {
                    // Asked of the PC a piece at a time and passed straight on.
                    String name = req.param("name");
                    JSONObject first = ask(new JSONObject().put("do", "file-get").put("name", name).put("at", 0).put("len", 1_000_000), 60_000);
                    if (first == null || !first.optBoolean("ok")) { reply.json(404, "{\"error\":\"no-file\"}"); return true; }
                    long size = first.optLong("size");
                    OutputStream out = reply.begin(200, "application/octet-stream", size, "Content-Disposition: attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20"));
                    byte[] piece = android.util.Base64.decode(first.optString("data"), android.util.Base64.DEFAULT);
                    long at = 0;
                    while (true) {
                        synchronized (out) { out.write(piece); }
                        at += piece.length;
                        if (at >= size || piece.length == 0) break;
                        JSONObject next = ask(new JSONObject().put("do", "file-get").put("name", name).put("at", at).put("len", 1_000_000), 60_000);
                        if (next == null || !next.optBoolean("ok")) break;
                        piece = android.util.Base64.decode(next.optString("data"), android.util.Base64.DEFAULT);
                    }
                    synchronized (out) { out.flush(); }
                    return true;
                }
                case "POST /api/files/open": answer(reply, ask(new JSONObject().put("do", "open-folder").put("which", body(req).optString("which")), 15_000)); return true;
                case "GET /api/profiles": reply.json(200, profilesNow().toString()); return true;
                case "POST /api/profiles": {
                    if (req.body.length > 100_000) { reply.json(413, "{\"error\":\"too-large\"}"); return true; }
                    JSONArray list = body(req).optJSONArray("list");
                    if (!validProfiles(list)) { reply.json(400, "{\"error\":\"bad-profiles\"}"); return true; }
                    JSONObject now = profilesNow();
                    String active = now.isNull("active") ? null : now.optString("active");
                    boolean kept = false;
                    for (int i = 0; active != null && i < list.length(); i++) if (list.getJSONObject(i).getString("id").equals(active)) kept = true;
                    JSONObject next = new JSONObject().put("list", list).put("active", kept ? active : JSONObject.NULL).put("before", kept ? now.opt("before") : JSONObject.NULL);
                    keepProfiles(next);
                    reply.json(200, next.toString());
                    return true;
                }
                case "GET /api/profiles/options": {
                    JSONObject o = ask(new JSONObject().put("do", "options"), 30_000), tk = ask(new JSONObject().put("do", "tasks"), 15_000);
                    JSONObject audio = o == null ? null : o.optJSONObject("audio");
                    java.util.TreeSet<String> names = new java.util.TreeSet<>(String.CASE_INSENSITIVE_ORDER);
                    JSONArray procs = tk == null ? null : tk.optJSONArray("procs");
                    for (int i = 0; procs != null && i < procs.length(); i++) { String n = procs.optJSONObject(i) == null ? "" : procs.getJSONObject(i).optString("name"); if (!n.isEmpty()) names.add(n); }
                    reply.json(200, new JSONObject().put("apps", o == null || o.optJSONArray("apps") == null ? new JSONArray() : o.getJSONArray("apps"))
                        .put("procs", new JSONArray(names))
                        .put("outputs", audio == null || audio.optJSONArray("outputs") == null ? new JSONArray() : audio.getJSONArray("outputs")).toString());
                    return true;
                }
                case "POST /api/profiles/run": {
                    if (req.body.length > 100_000) { reply.json(413, "{\"error\":\"too-large\"}"); return true; }
                    JSONObject in = body(req);
                    JSONArray steps = in.optJSONArray("steps");
                    if (!profileSteps(steps)) { reply.json(400, "{\"error\":\"bad-steps\"}"); return true; }
                    // Apps only from the PC's own list of installed ones.
                    java.util.Set<String> wanted = new java.util.HashSet<>();
                    for (int i = 0; i < steps.length(); i++) if ("app".equals(steps.getJSONObject(i).optString("type"))) wanted.add(steps.getJSONObject(i).optString("target"));
                    if (!wanted.isEmpty()) {
                        JSONObject o = ask(new JSONObject().put("do", "options"), 30_000);
                        JSONArray apps = o == null ? null : o.optJSONArray("apps");
                        for (int i = 0; apps != null && i < apps.length(); i++) wanted.remove(apps.getJSONObject(i).optString("target"));
                        if (!wanted.isEmpty()) { reply.json(400, "{\"error\":\"bad-app\"}"); return true; }
                    }
                    JSONObject now = profilesNow();
                    String active = in.isNull("active") ? null : in.optString("active", "\u0000");
                    boolean known = active == null;
                    JSONArray list = now.getJSONArray("list");
                    for (int i = 0; !known && i < list.length(); i++) if (list.getJSONObject(i).getString("id").equals(active)) known = true;
                    Object before = in.opt("before");
                    if (!known || (active != null && !(before instanceof JSONObject)) || String.valueOf(before).length() > 5000) { reply.json(400, "{\"error\":\"bad-state\"}"); return true; }
                    JSONObject r = ask(new JSONObject().put("do", "profile-steps").put("steps", steps), 120_000);
                    if (r == null) { reply.json(504, "{\"error\":\"no-answer\"}"); return true; }
                    for (int i = 0; i < steps.length(); i++) if ("theme".equals(steps.getJSONObject(i).optString("type"))) setTheme(steps.getJSONObject(i).getString("theme"));
                    JSONObject next = new JSONObject().put("list", list).put("active", active == null ? JSONObject.NULL : active).put("before", active == null ? JSONObject.NULL : before);
                    keepProfiles(next);
                    JSONArray failed = r.optJSONArray("failed") == null ? new JSONArray() : r.getJSONArray("failed");
                    reply.json(200, new JSONObject().put("ok", failed.length() == 0).put("failed", failed).toString());
                    return true;
                }
                case "GET /api/windows/thumb": {
                    String w = req.param("w");
                    if (!req.param("id").matches("\\d{1,20}") || !w.matches("\\d{2,4}")) { reply.json(400, "{\"error\":\"bad-window\"}"); return true; }
                    JSONObject r = ask(new JSONObject().put("do", "thumb").put("id", req.param("id")).put("width", Integer.parseInt(w)), 15_000);
                    String data = r == null || r.isNull("data") ? "" : r.optString("data", "");
                    if (data.isEmpty()) { reply.json(404, "{\"error\":\"no-thumb\"}"); return true; }
                    reply.send(200, "image/jpeg", android.util.Base64.decode(data, android.util.Base64.DEFAULT));
                    return true;
                }
                case "GET /api/windows/live": {
                    boolean good = req.param("id").matches("\\d{1,20}") && req.param("seen").matches("([0-9a-f]{32})?") && req.param("px").matches("\\d{2,4}") && Integer.parseInt(req.param("px")) <= 2000;
                    for (String k : new String[] { "x", "y", "w", "h" }) { good = good && req.param(k).matches("0(\\.\\d{1,8})?|1(\\.0{1,8})?"); }
                    if (!good) { reply.json(400, "{\"error\":\"bad-window\"}"); return true; }
                    if (!system.equals("windows")) { reply.json(501, "{\"error\":\"only-windows\"}"); return true; }
                    Http.Request r = picture(String.join(" ", req.param("id"), req.param("x"), req.param("y"), req.param("w"), req.param("h"), req.param("px"), req.param("seen").isEmpty() ? "-" : req.param("seen")));
                    String state = r == null ? "failed" : r.param("state"), about = r == null ? "" : "X-Window: " + r.param("width").replaceAll("\\D", "") + "," + r.param("height").replaceAll("\\D", "") + "," + r.param("mark").replaceAll("[^0-9a-f]", "");
                    if (state.equals("same")) reply.send(204, "image/jpeg", new byte[0], about);
                    else if (state.equals("ok")) reply.send(200, "image/jpeg", r.body, about);
                    else reply.json(state.equals("gone") ? 404 : state.equals("min") ? 409 : 502, "{\"error\":\"" + (state.matches("gone|min") ? state : "failed") + "\"}");
                    return true;
                }
                // agent/server.ts answers the same; shared/desk.ts says what a touch may be.
                case "POST /api/windows/touch": {
                    JSONObject in = body(req);
                    String id = in.optString("id"), kind = in.optString("kind"), text = in.optString("text");
                    double x = in.optDouble("x", 0), y = in.optDouble("y", 0), dx = in.optDouble("dx", 0), dy = in.optDouble("dy", 0);
                    if (!id.matches("\\d{1,20}") || !kind.matches("click|scroll|text|enter") || !(x >= 0 && x <= 1 && y >= 0 && y <= 1) || !(Math.abs(dx) <= 2400 && Math.abs(dy) <= 2400) || dx != (int) dx || dy != (int) dy
                        || text.length() > 2000 || kind.equals("text") && text.isEmpty()) { reply.json(400, "{\"error\":\"bad-touch\"}"); return true; }
                    if (!system.equals("windows")) { reply.json(501, "{\"error\":\"only-windows\"}"); return true; }
                    String said;
                    if (kind.equals("text")) {
                        JSONObject r = ask(new JSONObject().put("do", "type").put("id", id).put("text", text.replaceAll("[\\x00-\\x1f\\x7f]+", " ")), 15_000);
                        said = r == null ? "failed" : r.optString("state", "failed");
                    } else {
                        Http.Request r = picture(String.format(Locale.ROOT, "touch %s %s %.5f %.5f %d %d", id, kind, x, y, (int) dx, (int) dy));
                        said = r == null ? "failed" : r.param("state");
                    }
                    reply.json(200, new JSONObject().put("state", said.matches("ok|gone|min|admin|covered|blocked") ? said : "failed").toString());
                    return true;
                }
                case "GET /api/windows/tabs": {
                    if (!req.param("id").matches("\\d{1,20}")) { reply.json(400, "{\"error\":\"bad-window\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "tabs").put("id", req.param("id")), 15_000));
                    return true;
                }
                case "POST /api/windows/tabs": {
                    JSONObject in = body(req);
                    int i = in.optInt("i", -1);
                    if (!in.optString("id").matches("\\d{1,20}") || i < 0 || i > 100 || in.optString("name").length() > 500 || !in.optString("action").matches("select|close")) { reply.json(400, "{\"error\":\"bad-tab\"}"); return true; }
                    answer(reply, ask(new JSONObject().put("do", "tab").put("id", in.getString("id")).put("i", i).put("name", in.optString("name")).put("action", in.getString("action")), 15_000));
                    return true;
                }
                case "GET /api/notes": reply.json(200, prefs.getString("notes", "[]")); return true;
                case "POST /api/notes": {
                    JSONArray next = changeNotes(new JSONArray(prefs.getString("notes", "[]")), body(req));
                    if (next == null) { reply.json(400, "{\"error\":\"bad-note\"}"); return true; }
                    prefs.edit().putString("notes", next.toString()).apply();
                    broadcast("notes", next.toString());
                    reply.json(200, next.toString());
                    return true;
                }
            }
            return false;
        }

        private JSONObject profilesNow() throws Exception {
            String saved = prefs.getString("profiles", null), on = prefs.getString("profilesOn", null);
            JSONObject s = saved != null ? new JSONObject(saved) : new JSONObject().put("list", defaults().optJSONArray("profiles") == null ? new JSONArray() : defaults().getJSONArray("profiles"));
            // The list goes with the phone; which one is on is each PC's own.
            JSONObject mine = on == null ? s : new JSONObject(on).optJSONObject(id);
            Object active = mine == null || mine.isNull("active") ? JSONObject.NULL : mine.get("active"), before = mine == null || mine.isNull("before") ? JSONObject.NULL : mine.get("before");
            // One that was deleted from another PC is not on any more.
            boolean known = false;
            for (int i = 0; i < s.getJSONArray("list").length(); i++) known |= s.getJSONArray("list").getJSONObject(i).optString("id").equals(active);
            return new JSONObject().put("list", s.getJSONArray("list")).put("active", known ? active : JSONObject.NULL).put("before", known ? before : JSONObject.NULL);
        }

        private void keepProfiles(JSONObject next) throws Exception {
            String on = prefs.getString("profilesOn", null);
            JSONObject all = on == null ? new JSONObject() : new JSONObject(on);
            all.put(id, new JSONObject().put("active", next.get("active")).put("before", next.get("before")));
            prefs.edit().putString("profiles", new JSONObject().put("list", next.getJSONArray("list")).toString()).putString("profilesOn", all.toString()).apply();
            for (Session s : everyone()) s.tell("profiles", s.profilesNow().toString());
        }

        /** Fires the timer at its time, or once the music has been stopped for half a minute. */
        private void watchTimer(JSONObject t) {
            int quiet = 0;
            try {
                while (true) {
                    Thread.sleep(5000);
                    synchronized (lock) { if (timer != t) return; }
                    boolean due = !t.isNull("at") && System.currentTimeMillis() >= t.getLong("at");
                    if (!due && t.optBoolean("afterMedia")) {
                        String snap;
                        synchronized (lock) { snap = snapshot; }
                        JSONObject media = snap == null ? null : new JSONObject(snap).optJSONObject("media");
                        quiet = media != null && !media.optBoolean("playing") || media == null && snap != null ? quiet + 5 : 0;
                        due = quiet >= 30;
                    }
                    if (!due) continue;
                    synchronized (lock) { if (timer != t) return; timer = null; }
                    tell("timer", "null");
                    ask(new JSONObject().put("do", "system").put("action", t.getString("action")), 15_000);
                    return;
                }
            } catch (Exception ignored) { }
        }

        /** What this PC has copied since the last time; at most once a second. */
        private void readClip() throws Exception {
            synchronized (lock) {
                if (System.currentTimeMillis() - clipAt <= 1000) return;
                clipAt = System.currentTimeMillis();
            }
            JSONObject r = ask(new JSONObject().put("do", "clip-read"), 10_000);
            synchronized (lock) {
                if (r == null || r.optLong("seq", -1) == clipSeq) return;
                clipSeq = r.optLong("seq", -1);
                clipHidden = r.optBoolean("hidden");
                String text = r.isNull("text") ? "" : r.optString("text");
                // What the phone itself put there was not copied on that PC.
                if (!clipHidden && !text.trim().isEmpty() && !same(text).equals(clipWritten)) addClip(text, "pc");
            }
        }

        private String clipWritten = "";
        private JSONObject writeClip(String text) throws Exception {
            String before;
            synchronized (lock) { before = clipWritten; clipWritten = same(text); }
            JSONObject r = ask(new JSONObject().put("do", "clip-write").put("text", text), 10_000);
            if (r == null || !r.optBoolean("ok")) synchronized (lock) { clipWritten = before; }
            return r;
        }
        /** Windows ends its lines another way. */
        private String same(String text) { return text.replace("\r", "").trim(); }

        private JSONObject called() throws Exception { return new JSONObject().put("id", id).put("name", name).put("system", system); }

        private void addClip(String text, String from) throws Exception {
            for (int i = clips.size() - 1; i >= 0; i--) if (clips.get(i).optString("text").equals(text)) clips.remove(i);
            clips.add(0, new JSONObject().put("id", clipNext++).put("text", text).put("time", System.currentTimeMillis()).put("from", from));
            while (clips.size() > 8) clips.remove(clips.size() - 1);
        }
    }

    // ---- Several computers at once: seen side by side, and what is copied on one taken to another ----

    private List<Session> connected() {
        List<Session> all = new ArrayList<>();
        synchronized (lock) { for (Session s : sessions.values()) if (s.on && !s.leaving) all.add(s); }
        return all;
    }

    private static boolean goodLink(String link) {
        try {
            java.net.URI u = new java.net.URI(link);
            return link.length() <= 2000 && "https".equals(u.getScheme()) && u.getHost() != null && u.getUserInfo() == null;
        } catch (Exception e) { return false; }
    }

    private void computers(Session from, Http.Request req, Http.Reply reply) throws Exception {
        if (req.method.equals("GET")) {
            JSONArray list = new JSONArray();
            for (Session s : connected()) {
                String snap;
                synchronized (lock) { snap = s.snapshot; }
                JSONObject now = snap == null ? new JSONObject() : new JSONObject(snap), cpu = now.optJSONObject("cpu"), mem = now.optJSONObject("mem"), battery = now.optJSONObject("battery");
                double total = mem == null ? 0 : mem.optDouble("total", 0);
                list.put(s.called().put("viewing", s == from)
                    .put("cpu", cpu == null || cpu.isNull("pct") ? JSONObject.NULL : cpu.get("pct"))
                    .put("mem", total > 0 ? (Object) (mem.optDouble("used", 0) / total * 100) : JSONObject.NULL)
                    .put("temp", cpu == null || cpu.isNull("temp") ? JSONObject.NULL : cpu.get("temp"))
                    .put("battery", battery == null ? JSONObject.NULL : battery));
            }
            reply.json(200, new JSONObject().put("list", list).toString());
            return;
        }
        if (!req.method.equals("POST")) { reply.json(405, "{\"error\":\"method\"}"); return; }
        JSONObject in = new JSONObject(req.text().isEmpty() ? "{}" : req.text());
        Session to = null;
        for (Session s : connected()) if (s.id.equals(in.optString("id"))) to = s;
        if (to == null) { reply.json(404, "{\"error\":\"no-pc\"}"); return; }
        switch (in.optString("action")) {
            case "lock": case "suspend": answer(reply, to.ask(new JSONObject().put("do", "system").put("action", in.getString("action")), 15_000)); return;
            case "clip": {
                String text = in.optString("text");
                if (text.isEmpty() || text.length() > 20_000) { reply.json(400, "{\"error\":\"bad-text\"}"); return; }
                answer(reply, to.writeClip(text));
                return;
            }
            case "open": {
                if (!goodLink(in.optString("url"))) { reply.json(400, "{\"error\":\"bad-link\"}"); return; }
                answer(reply, to.ask(new JSONObject().put("do", "open").put("target", in.getString("url")), 15_000));
                return;
            }
            default: reply.json(400, "{\"error\":\"bad-action\"}");
        }
    }

    /** One piece of a file, from the "send" folder of a computer to another one. The panel asks for the next, so it can say how far it is. */
    private void pass(Session from, Http.Request req, Http.Reply reply) throws Exception {
        JSONObject in = new JSONObject(req.text().isEmpty() ? "{}" : req.text());
        Session to = null;
        for (Session s : connected()) if (s != from && s.id.equals(in.optString("to"))) to = s;
        long at = in.optLong("at", -1);
        if (to == null) { reply.json(404, "{\"error\":\"no-pc\"}"); return; }
        if (at < 0 || in.optString("name").isEmpty() || !in.optString("id").matches("[\\w-]{8,64}")) { reply.json(400, "{\"error\":\"bad-part\"}"); return; }
        JSONObject got = from.ask(new JSONObject().put("do", "file-get").put("name", in.getString("name")).put("at", at).put("len", 1_000_000), 60_000);
        if (got == null || !got.optBoolean("ok")) { reply.json(404, "{\"error\":\"no-file\"}"); return; }
        long size = got.optLong("size"), next = at + android.util.Base64.decode(got.optString("data"), android.util.Base64.DEFAULT).length;
        // It was cut while it travelled.
        if (next == at && next < size) { reply.json(404, "{\"error\":\"no-file\"}"); return; }
        JSONObject put = to.ask(new JSONObject().put("do", "file-put").put("id", in.getString("id")).put("name", in.getString("name")).put("at", at).put("last", next >= size).put("data", got.optString("data")), 60_000);
        if (put == null || !put.optBoolean("ok")) { reply.json(504, "{\"error\":\"bad-part\"}"); return; }
        reply.json(200, new JSONObject().put("at", next).put("size", size).put("done", next >= size).toString());
    }

    /** What was copied on every computer connected, newest first, each with where it was. */
    private void clipboards(Session from, Http.Reply reply) throws Exception {
        List<Session> all = connected();
        ExecutorService p = pool;
        java.util.concurrent.CountDownLatch others = new java.util.concurrent.CountDownLatch(all.size());
        for (Session s : all) {
            Runnable read = () -> { try { s.readClip(); } catch (Exception ignored) { } finally { others.countDown(); } };
            if (p == null) read.run(); else try { p.execute(read); } catch (java.util.concurrent.RejectedExecutionException e) { others.countDown(); }
        }
        // One that is slow to answer is read the next time.
        others.await(3, java.util.concurrent.TimeUnit.SECONDS);
        List<JSONObject> found = new ArrayList<>();
        JSONArray pcs = new JSONArray(), items = new JSONArray();
        boolean hidden;
        synchronized (lock) {
            hidden = from.clipHidden;
            for (Session s : all) {
                pcs.put(s.called());
                for (JSONObject c : s.clips) found.add(new JSONObject(c.toString()).put("id", s.id + ":" + c.optLong("id")).put("pc", s.called()));
            }
        }
        found.sort((a, b) -> Long.compare(b.optLong("time"), a.optLong("time")));
        java.util.Set<String> texts = new java.util.HashSet<>();
        for (JSONObject c : found) if (items.length() < 12 && texts.add(c.optString("text"))) items.put(c);
        reply.json(200, new JSONObject().put("items", items).put("hidden", hidden).put("pcs", pcs).toString());
    }

    // ---- Settings, kept on the phone ----

    private JSONObject defaults() throws Exception { return new JSONObject(asset("defaults.json")); }

    private JSONObject settings() throws Exception {
        String saved = prefs.getString("settings", null);
        if (saved != null) {
            JSONObject s = new JSONObject(saved);
            // Settings that came later: what was saved before them gets their usual value.
            JSONObject alerts = s.optJSONObject("alerts");
            if (alerts != null && (!alerts.has("aiDone") || !alerts.has("meeting"))) {
                // Kinds of alert that came later.
                JSONObject all = defaults().getJSONObject("settings").getJSONObject("alerts");
                for (java.util.Iterator<String> k = all.keys(); k.hasNext(); ) { String key = k.next(); if (!alerts.has(key)) alerts.put(key, all.get(key)); }
            }
            if (!s.has("alerts") || !s.has("autoPages") || !s.has("updates") || !s.has("rest") || !s.has("hiddenThemes") || !s.has("fans") || !s.has("quiet") || !s.has("house") || !s.has("gameArt") || !s.has("score")) {
                JSONObject d = defaults().getJSONObject("settings");
                for (java.util.Iterator<String> k = d.keys(); k.hasNext(); ) { String key = k.next(); if (!s.has(key)) s.put(key, d.get(key)); }
            }
            return s;
        }
        JSONObject s = defaults().getJSONObject("settings");
        return s.put("lang", Locale.getDefault().getLanguage().equals("es") ? "es" : "en");
    }

    private static final String[][] LATER_PAGES = { { "tasks", "addedTasks" }, { "market", "addedMarket" }, { "desk", "addedDesk" }, { "meetings", "addedMeetings" }, { "liveApp", "addedLive" } };

    /** A page saved with the first grid, in the fine one (shared/layout.ts, finePage). The panel does it with the others by itself. */
    private static void finePage(JSONObject p) throws Exception {
        if (p.optBoolean("fine")) return;
        for (String form : new String[] { "phone", "tablet" }) twice(p.getJSONArray(form));
        p.put("fine", true);
    }
    private static void twice(JSONArray list) throws Exception {
        for (int i = 0; i < list.length(); i++) {
            JSONObject w = list.getJSONObject(i);
            for (String k : new String[] { "w", "h", "narrow" }) w.put(k, w.optInt(k) * 2);
            if (w.optJSONArray("stack") != null) twice(w.getJSONArray("stack"));
        }
    }

    /** The AI page's new widgets, once (shared/layout.ts, growAi). */
    private JSONArray growAi(JSONArray pages) throws Exception {
        if (pages.toString().matches("(?s).*\"type\":\"(ask|usage)\".*")) return pages;
        JSONArray all = defaults().getJSONArray("more");
        JSONObject fresh = null;
        for (int i = 0; i < all.length(); i++) if ("ai".equals(all.getJSONObject(i).optString("id"))) fresh = all.getJSONObject(i);
        for (int i = 0; fresh != null && i < pages.length(); i++) {
            JSONObject p = pages.getJSONObject(i);
            if (!"ai".equals(p.optString("id"))) continue;
            finePage(p);
            for (String form : new String[] { "phone", "tablet" }) {
                JSONArray list = p.getJSONArray(form), next = fresh.getJSONArray(form), out = new JSONArray();
                StringBuilder shape = new StringBuilder();
                boolean plain = true;
                for (int j = 0; j < list.length(); j++) {
                    JSONObject w = list.getJSONObject(j);
                    shape.append(j > 0 ? " " : "").append(w.optString("type")).append(w.optInt("w"));
                    plain &= w.optInt("h") == 2 && w.optString("title").isEmpty() && w.optString("accent").isEmpty() && w.optString("background").isEmpty() && !w.optBoolean("plain");
                }
                if (plain && shape.toString().equals(form.equals("phone") ? "claude2 copilot2 codex2 github2 agents8" : "claude4 copilot4 codex4 agents6 github6")) { p.put(form, next); continue; }
                if (list.length() == 0) continue;
                JSONObject ask = null, usage = null;
                for (int j = 0; j < next.length(); j++) { String type = next.getJSONObject(j).optString("type"); if (type.equals("ask")) ask = next.getJSONObject(j); if (type.equals("usage")) usage = next.getJSONObject(j); }
                out.put(ask);
                for (int j = 0; j < list.length(); j++) out.put(list.get(j));
                p.put(form, out.put(usage));
            }
        }
        return pages;
    }

    /** A design with one of the pages that came later (shared/layout.ts, withLater). */
    private String withLater(String saved, String id) throws Exception {
        JSONArray list = new JSONArray(saved), all = defaults().getJSONArray("more");
        JSONObject page = null;
        for (int i = 0; i < all.length(); i++) if (id.equals(all.getJSONObject(i).optString("id"))) page = all.getJSONObject(i);
        for (int i = 0; i < list.length(); i++) if (id.equals(list.getJSONObject(i).optString("id"))) page = null;
        if (page == null) return saved;
        return list.put(page).toString();
    }

    /** The settings are no longer a section (shared/layout.ts, withoutSettings): one with nothing else in it goes. */
    private static String withoutSettings(String saved) {
        try {
            JSONArray list = new JSONArray(saved), out = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject p = list.getJSONObject(i);
                boolean other = !"config".equals(p.optString("id"));
                for (String form : new String[] { "phone", "tablet" }) { JSONArray w = p.optJSONArray(form); for (int j = 0; w != null && j < w.length(); j++) other |= !"config".equals(w.getJSONObject(j).optString("type")); }
                if (other) out.put(p);
            }
            return out.length() == 0 || out.length() == list.length() ? saved : out.toString();
        } catch (Exception e) { return saved; }
    }
    /** Taken out of every design, once. */
    private void settingsApart() {
        if (prefs.getBoolean("settingsApart", false)) return;
        android.content.SharedPreferences.Editor e = prefs.edit().putBoolean("settingsApart", true);
        for (String k : new ArrayList<>(prefs.getAll().keySet())) if (k.equals("pages") || k.startsWith(DESIGN)) { String own = prefs.getString(k, null); if (own != null) e.putString(k, withoutSettings(own)); }
        e.apply();
    }

    /** The designs that a PC or Windows has of its own get the live app's page too, once. */
    private void liveInDesigns() {
        if (prefs.getBoolean("addedLiveOwn", false)) return;
        android.content.SharedPreferences.Editor e = prefs.edit().putBoolean("addedLiveOwn", true);
        for (String k : new ArrayList<>(prefs.getAll().keySet())) if (k.startsWith(DESIGN)) try {
            String own = prefs.getString(k, null);
            if (own != null && systemOf(k.substring(DESIGN.length())).equals("windows")) e.putString(k, withLater(own, "liveApp"));
        } catch (Exception ignored) { /* That one stays as it is. */ }
        e.apply();
    }

    private String pages() throws Exception {
        String saved = prefs.getString("pages", null);
        if (saved == null) return defaults().getJSONArray("pages").toString();
        // Pages that came later: a design saved before one gets it once, and keeps it removed if removed.
        for (String[] later : LATER_PAGES) {
            if (prefs.getBoolean(later[1], false)) continue;
            saved = withLater(saved, later[0]);
            prefs.edit().putString("pages", saved).putBoolean(later[1], true).apply();
        }
        if (!prefs.getBoolean("aiV2", false)) {
            saved = growAi(new JSONArray(saved)).toString();
            prefs.edit().putString("pages", saved).putBoolean("aiV2", true).apply();
        }
        return saved;
    }

    /** `list` in the order `ids` gives, if `ids` names every item once and nothing else; otherwise null. */
    static JSONArray reorder(JSONArray list, JSONArray ids) throws Exception {
        if (ids == null || ids.length() != list.length()) return null;
        java.util.Map<String, Object> byId = new java.util.HashMap<>();
        for (int i = 0; i < list.length(); i++) byId.put(list.getJSONObject(i).optString("id"), list.get(i));
        JSONArray next = new JSONArray();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int i = 0; i < ids.length(); i++) {
            Object id = ids.opt(i);
            if (!(id instanceof String) || !byId.containsKey(id) || !seen.add((String) id)) return null;
            next.put(byId.get(id));
        }
        return next;
    }

    private static java.util.Set<String> names(JSONArray list) {
        java.util.Set<String> all = new java.util.HashSet<>();
        for (int i = 0; list != null && i < list.length(); i++) all.add(list.optString(i));
        return all;
    }
    /** What a new button is made from, turned into what it does; null when a panel may not ask for it. */
    interface Maker { JSONArray make(JSONObject from) throws Exception; }
    private static boolean isId(String s) { return s.matches("[\\w-]{1,40}"); }
    private static boolean isName(Object s) { return s instanceof String && !((String) s).trim().isEmpty() && ((String) s).length() <= 40; }

    /**
     * The groups as a panel left them, the same as `arrange` in agent/pages.ts: all there is has to be named, kept or gone; otherwise null.
     * `set` is how a button looks and, for a new one, what it is made from. A panel never sends what a button does.
     */
    static JSONArray arrange(JSONArray groups, JSONArray to, JSONObject gone, JSONObject set, JSONObject ready, Maker maker) throws Exception {
        java.util.Set<String> outGroups = names(gone == null ? null : gone.optJSONArray("groups")), outButtons = names(gone == null ? null : gone.optJSONArray("buttons"));
        if (to == null || to.length() == 0 || to.length() > 20) return null;
        java.util.Map<String, JSONObject> byId = new java.util.HashMap<>(), buttons = new java.util.HashMap<>();
        for (int g = 0; g < groups.length(); g++) {
            JSONObject one = groups.getJSONObject(g);
            byId.put(one.optString("id"), one);
            JSONArray has = one.getJSONArray("buttons");
            for (int i = 0; i < has.length(); i++) buttons.put(has.getJSONObject(i).optString("id"), has.getJSONObject(i));
        }
        java.util.Set<String> placed = new java.util.HashSet<>();
        JSONArray next = new JSONArray();
        for (int g = 0; g < to.length(); g++) {
            JSONObject one = to.optJSONObject(g), was = one == null ? null : byId.get(one.optString("id"));
            String id = one == null ? "" : one.optString("id");
            JSONArray wanted = one == null ? null : one.optJSONArray("buttons"), put = new JSONArray();
            if (wanted == null || wanted.length() > 60 || !isId(id) || outGroups.contains(id) || buttons.containsKey(id) || !placed.add(id)) return null;
            for (int i = 0; i < wanted.length(); i++) {
                String b = wanted.optString(i);
                if (!isId(b) || outButtons.contains(b) || byId.containsKey(b) || !placed.add(b)) return null;
                JSONObject has = buttons.get(b), look = set == null ? null : set.optJSONObject(b), from = look == null ? null : look.optJSONObject("from");
                if (has != null && look == null) { put.put(has); continue; }
                if (look == null || !isName(look.opt("name")) || !look.optString("icon").matches("[a-z0-9-]{1,40}") || !(look.opt("confirm") instanceof Boolean) || (look.has("color") && !look.optString("color").matches("[a-z]{1,12}"))) return null;
                JSONArray steps;
                if (has != null) steps = look.has("from") ? null : has.getJSONArray("steps");
                else if (from == null) steps = null;
                else if (from.has("copy")) steps = buttons.containsKey(from.optString("copy")) ? new JSONArray(buttons.get(from.optString("copy")).getJSONArray("steps").toString()) : null;
                else steps = maker.make(from);
                if (steps == null) return null;
                JSONObject made = new JSONObject().put("id", b).put("name", look.getString("name")).put("icon", look.getString("icon")).put("confirm", look.getBoolean("confirm")).put("steps", steps);
                if (look.has("color")) made.put("color", look.getString("color"));
                put.put(made);
            }
            Object name = one.has("name") ? one.get("name") : was == null ? null : was.opt("name");
            if (!isName(name)) return null;
            JSONObject made = was == null ? new JSONObject().put("id", id) : new JSONObject(was.toString());
            if (was == null && one.has("ready")) {
                JSONArray apps = ready.optJSONArray(one.optString("ready"));
                if (apps == null) return null;
                if (apps.length() > 0) made.put("apps", apps);
            }
            next.put(made.put("name", name).put("buttons", put));
        }
        for (int g = 0; g < groups.length(); g++) {
            JSONObject one = groups.getJSONObject(g);
            if (outGroups.contains(one.optString("id"))) continue;
            if (!placed.contains(one.optString("id"))) return null;
            JSONArray has = one.getJSONArray("buttons");
            for (int i = 0; i < has.length(); i++) { String b = has.getJSONObject(i).optString("id"); if (!placed.contains(b) && !outButtons.contains(b)) return null; }
        }
        return next;
    }

    /** A panel can put the pages and the buttons in another order, and take them out or add one of those it is offered; it never sees or writes what they do. */
    private void reorder(Session s, Http.Request req, Http.Reply reply) throws Exception {
        String system = s.system;
        JSONObject in = new JSONObject(req.text());
        if (in.has("pages")) {
            synchronized (editing) {
                String whose = designOf(s);
                JSONArray next = reorder(new JSONArray(pagesOf(whose)), in.optJSONArray("pages"));
                if (next == null) { reply.json(400, "{\"error\":\"bad-order\"}"); return; }
                prefs.edit().putString(whose.isEmpty() ? "pages" : DESIGN + whose, next.toString()).apply();
            }
            broadcastPages();
            reply.json(200, "{\"ok\":true}");
            return;
        }
        JSONObject set = in.optJSONObject("set"), known = set == null && !in.has("groups") ? null : defaults().getJSONObject("actions").getJSONObject(system);
        // Asking the PC for its apps can take a while: before the lock.
        JSONArray apps = new JSONArray();
        for (java.util.Iterator<String> i = set == null ? new JSONObject().keys() : set.keys(); i.hasNext() && apps.length() == 0;) {
            JSONObject one = set.optJSONObject(i.next()), from = one == null ? null : one.optJSONObject("from");
            if (from != null && from.has("target")) { apps = s.installed(); break; }
        }
        final JSONArray installed = apps;
        Maker maker = (from) -> {
            JSONObject step = null;
            if (from.has("action")) step = known.getJSONObject("steps").optJSONObject(from.optString("action"));
            else if (from.has("url")) {
                String url = from.optString("url");
                if (url.length() <= 2000 && url.matches("(?i)https?://[^\\s/?#]+\\S*")) step = new JSONObject().put("type", "url").put("url", url);
            }
            // Only an app from the PC's own list.
            else for (int i = 0; i < installed.length(); i++) {
                JSONObject a = installed.getJSONObject(i);
                if (a.optString("target").equals(from.optString("target"))) step = new JSONObject().put("type", "app").put("target", a.optString("target")).put("name", a.optString("name"));
            }
            return step == null ? null : new JSONArray().put(step);
        };
        synchronized (editing) {
            JSONObject c = control(), group = null;
            JSONArray groups = c.optJSONArray(listOf(system));
            if (in.has("groups")) {
                JSONArray next = arrange(groups(system), in.optJSONArray("groups"), in.optJSONObject("gone"), set, known.getJSONObject("ready"), maker);
                if (next == null) { reply.json(400, "{\"error\":\"bad-order\"}"); return; }
                // As when a PC brings its first apps: the Windows list that nobody touched can still get its own.
                boolean untouched = !prefs.contains("control") || prefs.getBoolean("windowsNew", false);
                prefs.edit().putString("control", c.put(listOf(system), next).toString()).putBoolean("windowsNew", untouched && !system.equals("windows")).apply();
            }
            else {
            for (int g = 0; groups != null && g < groups.length(); g++) if (groups.getJSONObject(g).optString("id").equals(in.optString("group"))) group = groups.getJSONObject(g);
            if (group == null) { reply.json(404, "{\"error\":\"no-group\"}"); return; }
            JSONArray next = reorder(group.getJSONArray("buttons"), in.optJSONArray("buttons"));
            if (next == null) { reply.json(400, "{\"error\":\"bad-order\"}"); return; }
            group.put("buttons", next);
            prefs.edit().putString("control", c.toString()).apply();
            }
        }
        broadcastButtons();
        reply.json(200, "{\"ok\":true}");
    }

    /** The settings the panel shows, with a theme being tried out on top. */
    private JSONObject settingsNow() throws Exception {
        JSONObject s = settings();
        JSONObject t;
        synchronized (lock) {
            // An editor closed by force must not leave the panels on its trial theme for ever.
            if (draftTheme != null && System.currentTimeMillis() - draftThemeAt > 5 * 60_000) draftTheme = null;
            t = draftTheme;
        }
        if (t == null) return s;
        JSONArray themes = s.optJSONArray("themes"), next = new JSONArray();
        for (int i = 0; themes != null && i < themes.length(); i++) if (!themes.getJSONObject(i).optString("id").equals(t.optString("id"))) next.put(themes.get(i));
        next.put(t);
        return s.put("themes", next).put("theme", t.optString("id"));
    }

    /** Puts these settings and tells every panel; when one is wrong it answers so, and nothing changes. */
    private boolean change(JSONObject patch, Http.Reply reply) throws Exception {
        JSONObject s = settings(), known = defaults().getJSONObject("settings");
        for (java.util.Iterator<String> k = patch.keys(); k.hasNext(); ) {
            String key = k.next();
            Object v = patch.get(key);
            // Only the settings Phone Deck has, each with the kind of value it holds.
            if (!known.has(key) || !sameKind(known.get(key), v, key)) { reply.json(400, "{\"error\":\"bad-value:" + key.replaceAll("\\W", "") + "\"}"); return false; }
            s.put(key, v);
        }
        if (patch.has("city") || patch.has("units")) synchronized (lock) { weatherAt = 0; weather = null; }
        prefs.edit().putString("settings", s.toString()).apply();
        // Choosing a theme ends one left on trial by an editor that was closed without leaving it.
        if (patch.has("theme")) synchronized (lock) { draftTheme = null; }
        broadcast("settings", settingsNow().toString());
        if (patch.has("city") || patch.has("units")) pool.execute(() -> refreshWeather(true));
        return true;
    }

    // ---- The backup that keeps itself (agent/autobackup.ts, shared/backup.ts) ----

    private static final String BACKUP = "Phone Deck (auto).json";
    private final java.util.concurrent.atomic.AtomicBoolean backupWaits = new java.util.concurrent.atomic.AtomicBoolean();
    private volatile boolean backupFailed;
    /** Held here because Android only keeps a weak hand on it. */
    private final android.content.SharedPreferences.OnSharedPreferenceChangeListener saved = (p, key) -> {
        if (key != null && (key.startsWith(DESIGN) || java.util.Arrays.asList("settings", "pages", "control", "profiles", "parcels").contains(key))) backupSoon();
    };

    private String backupState() throws Exception {
        return new JSONObject().put("on", prefs.getBoolean("autoBackup", false)).put("at", prefs.getLong("autoBackupAt", 0)).put("failed", backupFailed).toString();
    }

    private String setBackup(boolean on) throws Exception {
        prefs.edit().putBoolean("autoBackup", on).apply();
        if (on) writeBackup(true);
        return backupState();
    }

    private void backupSoon() {
        if (!prefs.getBoolean("autoBackup", false) || !backupWaits.compareAndSet(false, true)) return;
        main.postDelayed(() -> { backupWaits.set(false); pool.execute(() -> writeBackup(false)); }, 3000);
    }

    /** One file in Downloads, replaced with what there is now. The one there was goes once the new one is whole. */
    private synchronized void writeBackup(boolean always) {
        if (!prefs.getBoolean("autoBackup", false)) return;
        android.content.ContentResolver files = context.getContentResolver();
        android.net.Uri fresh = null;
        try {
            JSONObject b = backup();
            String mark = Integer.toHexString(b.toString().hashCode());
            if (!always && mark.equals(prefs.getString("autoBackupMark", ""))) return;
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, BACKUP);
            v.put(android.provider.MediaStore.Downloads.MIME_TYPE, "application/json");
            v.put(android.provider.MediaStore.Downloads.IS_PENDING, 1);
            fresh = files.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (fresh == null) throw new IOException("downloads");
            long at = System.currentTimeMillis();
            try (OutputStream out = files.openOutputStream(fresh)) { out.write(b.put("at", at).toString(1).getBytes(StandardCharsets.UTF_8)); }
            String old = prefs.getString("autoBackupUri", "");
            if (!old.isEmpty()) try { files.delete(android.net.Uri.parse(old), null, null); } catch (Exception ignored) { }
            v.clear();
            v.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, BACKUP);
            v.put(android.provider.MediaStore.Downloads.IS_PENDING, 0);
            files.update(fresh, v, null, null);
            prefs.edit().putString("autoBackupUri", fresh.toString()).putString("autoBackupMark", mark).putLong("autoBackupAt", at).apply();
            backupFailed = false;
        } catch (Exception e) {
            backupFailed = true;
            if (fresh != null) try { files.delete(fresh, null, null); } catch (Exception ignored) { }
        }
    }

    /** What makeBackup leaves: everything someone set up, without the OBS password or the authorization of webhooks. */
    private JSONObject backup() throws Exception {
        JSONObject control = new JSONObject(control().toString());
        for (String list : new String[] { "groups", "mac", "linux" }) {
            JSONArray groups = control.optJSONArray(list);
            for (int i = 0; groups != null && i < groups.length(); i++) {
                JSONArray buttons = groups.getJSONObject(i).optJSONArray("buttons");
                for (int j = 0; buttons != null && j < buttons.length(); j++) {
                    JSONArray steps = buttons.getJSONObject(j).optJSONArray("steps");
                    for (int k = 0; steps != null && k < steps.length(); k++) if ("webhook".equals(steps.getJSONObject(k).optString("type"))) steps.getJSONObject(k).put("auth", "");
                }
            }
        }
        JSONObject obs = control.optJSONObject("obs");
        if (obs != null) obs.put("password", "");
        JSONArray all = designs(none), own = new JSONArray();
        for (int i = 0; i < all.length(); i++) {
            JSONObject d = all.getJSONObject(i);
            if (!d.isNull("pages")) own.put(new JSONObject().put("id", d.get("id")).put("name", d.get("name")).put("pages", d.get("pages")).put("theme", ""));
        }
        JSONObject settings = settings(), pictures = new JSONObject();
        JSONArray themes = settings.optJSONArray("themes");
        for (int i = 0; themes != null && i < themes.length(); i++) {
            JSONObject photo = themes.getJSONObject(i).optJSONObject("photo");
            String data = photo == null ? null : picture(photo.optString("id"));
            if (data != null) pictures.put(photo.getString("id"), data);
        }
        JSONObject games = settings.optJSONObject("gameArt");
        for (java.util.Iterator<String> k = games == null ? new JSONObject().keys() : games.keys(); k.hasNext(); ) {
            String id = games.optString(k.next()), data = picture(id);
            if (data != null) pictures.put(id, data);
        }
        return (pictures.length() == 0 ? new JSONObject() : new JSONObject().put("pictures", pictures)).put("app", "phone-deck").put("kept", new JSONArray(prefs.getString("kept", "[]"))).put("version", 1).put("at", 0).put("from", "").put("settings", settings()).put("pages", new JSONArray(pages()))
            .put("control", control).put("profiles", none.profilesNow().getJSONArray("list")).put("parcels", new JSONArray(prefs.getString("parcels", "[]"))).put("designs", own);
    }

    // ---- Changes made on the phone itself (agent/server.ts, edit) ----

    private static final java.util.Set<String> OWN = new java.util.HashSet<>(java.util.Arrays.asList("lang", "theme", "themes", "accent", "corners", "textSize", "autoTheme", "dayTheme", "nightTheme", "hiddenThemes", "rest", "units", "city", "vibrate", "score", "updates", "fans", "quiet", "notify", "alerts", "house", "gameArt"));

    private void edit(Session s, String route, Http.Request req, Http.Reply reply) throws Exception {
        switch (route) {
            case "PUT pages": {
                Object pages = req.body.length > MAX_SAVED ? null : new org.json.JSONTokener(req.text()).nextValue();
                if (!(pages instanceof JSONArray) || ((JSONArray) pages).length() == 0) { reply.json(400, "{\"error\":\"bad-pages\"}"); return; }
                String whose = designOf(s);
                remember(whose, (JSONArray) pages);
                if (!whose.isEmpty()) { if (!keepDesign(whose, pages.toString(), s.name)) { reply.json(400, "{\"error\":\"too-many\"}"); return; } }
                else savePages(pages.toString());
                synchronized (lock) { drafts.remove(whose); }
                broadcastPages();
                reply.json(200, "{\"ok\":true}");
                return;
            }
            case "GET kept": reply.json(200, keptPages()); return;
            case "PUT kept": keepPages(req, reply); return;
            // The panel measured its screen: the editor on the PC draws it as it is.
            case "PUT screen": {
                JSONObject in = body(req);
                JSONArray cells = in.optJSONArray("cells");
                if (cells == null || cells.length() != 4 || in.optInt("long") < 1 || in.optInt("short") < 1) { reply.json(400, "{\"error\":\"bad-value\"}"); return; }
                prefs.edit().putString("screen", new JSONObject().put("long", in.optInt("long")).put("short", in.optInt("short")).put("cells", cells).toString()).apply();
                reply.json(200, "{\"ok\":true}");
                return;
            }
            case "GET backup": reply.json(200, backupState()); return;
            case "POST backup": reply.json(200, setBackup(body(req).optBoolean("on"))); return;
            case "GET before": reply.json(200, beforeOf(designOf(s))); return;
            case "GET others": reply.json(200, othersOf(designOf(s))); return;
            case "PATCH settings": {
                JSONObject patch = new JSONObject(req.text());
                for (java.util.Iterator<String> k = patch.keys(); k.hasNext(); ) if (!OWN.contains(k.next())) { reply.json(400, "{\"error\":\"bad-value\"}"); return; }
                if (change(patch, reply)) reply.json(200, "{\"ok\":true}");
                return;
            }
            // Without a PC: which design is changed, and from which PC the apps for the buttons are chosen.
            case "POST design": {
                JSONObject in = body(req);
                String whose = in.optString("id");
                if (s != sample || (!whose.isEmpty() && !isDesign(whose))) { reply.json(404, "{\"error\":\"no-design\"}"); return; }
                if (in.optBoolean("drop") && !whose.isEmpty()) { remember(whose, new JSONArray()); keepDesign(whose, null, ""); }
                sampleDesign = whose;
                // Its buttons are those of the PC it is for, or of the last one with that system.
                for (String[] l : linked()) if (whose.equals("pc-" + l[2]) || whose.equals(l[3])) { samplePc = l[2]; break; }
                sample.system = systemOf(whose);
                broadcastPages();
                sample.tell("buttons", panelButtons(sample.system).toString());
                reply.json(200, "{\"ok\":true}");
                return;
            }
            case "POST pc": {
                String id = body(req).optString("id");
                boolean known = false;
                for (String[] l : linked()) if (l[2].equals(id)) { known = true; samplePc = id; sample.system = systemOf("pc-" + id); }
                if (s != sample || !known) { reply.json(404, "{\"error\":\"no-pc\"}"); return; }
                sample.tell("sample", sampleState().toString());
                sample.tell("buttons", panelButtons(sample.system).toString());
                reply.json(200, "{\"ok\":true}");
                return;
            }
            case "GET cities": s.admin("cities", req, reply); return;
            default: reply.json(404, "{\"error\":\"not-found\"}");
        }
    }

    /** Pages someone kept to add them again, on this PC or another one: they belong to the phone. */
    private String keptPages() throws Exception { return new JSONObject().put("list", new JSONArray(prefs.getString("kept", "[]"))).toString(); }
    private void keepPages(Http.Request req, Http.Reply reply) throws Exception {
        Object list = req.body.length > MAX_SAVED ? null : new org.json.JSONTokener(req.text()).nextValue();
        boolean fine = list instanceof JSONArray && ((JSONArray) list).length() <= 60;
        for (int i = 0; fine && i < ((JSONArray) list).length(); i++) {
            JSONObject p = ((JSONArray) list).optJSONObject(i);
            fine = p != null && p.optString("id").matches("[\\w-]{1,64}") && p.optJSONArray("phone") != null && p.optJSONArray("tablet") != null;
        }
        if (!fine) { reply.json(400, "{\"error\":\"bad-pages\"}"); return; }
        prefs.edit().putString("kept", list.toString()).apply();
        reply.json(200, "{\"ok\":true}");
    }

    private void savePages(String pages) {
        android.content.SharedPreferences.Editor e = prefs.edit().putString("pages", withoutSettings(pages)).putBoolean("aiV2", true);
        for (String[] later : LATER_PAGES) e.putBoolean(later[1], true);
        e.apply();
    }

    /** The designs one had before its last changes. */
    private String beforeOf(String whose) throws Exception {
        JSONArray all = new JSONArray(prefs.getString("before", "[]")), out = new JSONArray();
        for (int i = 0; i < all.length() && out.length() < 3; i++) if (all.getJSONObject(i).optString("whose").equals(whose)) out.put(all.get(i));
        return new JSONObject().put("list", out).toString();
    }

    /** Keeps the design a change replaces: the last three of each (shared/designs.ts). */
    private void remember(String whose, JSONArray next) throws Exception {
        synchronized (editing) {
            String now = whose.isEmpty() || prefs.contains(DESIGN + whose) ? pagesOf(whose) : null;
            if (now == null || new JSONArray(now).toString().equals(next.toString())) return;
            JSONArray all = new JSONArray(prefs.getString("before", "[]")), out = new JSONArray().put(new JSONObject().put("at", System.currentTimeMillis()).put("whose", whose).put("pages", new JSONArray(now)));
            String same = new JSONArray(now).toString();
            int mine = 1;
            for (int i = 0; i < all.length() && out.length() < 60; i++) {
                JSONObject b = all.getJSONObject(i);
                boolean own = b.optString("whose").equals(whose);
                if (own && (b.getJSONArray("pages").toString().equals(same) || ++mine > 3)) continue;
                out.put(b);
            }
            prefs.edit().putString("before", out.toString()).apply();
        }
    }

    // ---- Designs: everyone's, and those of a system ("mac") or of one PC ("pc-" and its id) that has its own ----

    private static final String DESIGN = "design.", DESIGN_NAME = "designName.";

    private static boolean isDesign(String whose) { return whose.matches("windows|mac|linux|pc-[0-9a-f]{12}"); }

    /** Which design a PC shows: its own, or its system's, or everyone's (''). */
    private String designOf(Session s) {
        if (s == sample) return sampleDesign;
        if (s.id.isEmpty()) return "";
        return prefs.contains(DESIGN + "pc-" + s.id) ? "pc-" + s.id : prefs.contains(DESIGN + s.system) ? s.system : "";
    }

    private String pagesOf(String whose) throws Exception {
        String own = whose.isEmpty() ? null : prefs.getString(DESIGN + whose, null);
        // A PC without its own shows its system's.
        if (own == null && whose.startsWith("pc-")) own = prefs.getString(DESIGN + systemOf(whose), null);
        return own == null ? pages() : own;
    }

    /** Gives a PC its own design: the one it shows, or for a new one its system's base, unless the panel was set up before there was any PC. */
    private void settle(String id, String system, boolean fresh) throws Exception {
        synchronized (editing) {
            String whose = "pc-" + id, sys = system.isEmpty() ? "windows" : system, from = prefs.contains(DESIGN + sys) ? sys : "";
            if (prefs.contains(DESIGN + whose)) return;
            boolean others = false;
            for (String[] l : linked()) others |= !l[2].equals(id) && hasDesign(l[2]);
            boolean base = fresh && from.isEmpty() && (others || !prefs.contains("pages"));
            if (!keepDesign(whose, base ? defaults().getJSONObject("bases").getJSONArray(sys).toString() : pagesOf(whose), "") || fresh) return;
            // The designs there were before stay with it.
            JSONArray all = new JSONArray(prefs.getString("before", "[]")), mine = new JSONArray();
            for (int i = 0; i < all.length(); i++) if (all.getJSONObject(i).optString("whose").equals(from)) mine.put(new JSONObject(all.getJSONObject(i).toString()).put("whose", whose));
            for (int i = 0; i < all.length() && mine.length() < 60; i++) mine.put(all.get(i));
            prefs.edit().putString("before", mine.toString()).apply();
        }
    }

    /** The designs of the other PCs, to copy one. */
    private String othersOf(String whose) throws Exception {
        JSONArray out = new JSONArray();
        for (String[] l : linked()) if (!whose.equals("pc-" + l[2]) && hasDesign(l[2])) out.put(new JSONObject().put("name", Pc.called(prefs, l[2], l[0])).put("system", systemOf("pc-" + l[2])).put("pages", new JSONArray(pagesOf("pc-" + l[2]))));
        return new JSONObject().put("list", out).toString();
    }

    /** The system a design is for; everyone's follows the last PC. */
    private String systemOf(String whose) {
        if (whose.matches("windows|mac|linux")) return whose;
        for (String[] l : linked()) if (whose.isEmpty() || whose.equals("pc-" + l[2])) return l[3].isEmpty() ? "windows" : l[3];
        return "windows";
    }

    /** What the setup without a PC chooses from. */
    private JSONObject sampleState() throws Exception {
        JSONArray designs = designs(sample), brief = new JSONArray(), pcs = new JSONArray();
        for (int i = 0; i < designs.length(); i++) {
            JSONObject d = designs.getJSONObject(i);
            if (!d.has("at")) continue;
            brief.put(new JSONObject().put("id", d.getString("id")).put("name", d.getString("name")).put("system", d.getString("system")).put("own", !d.isNull("pages")));
        }
        for (String[] l : linked()) {
            JSONObject kept = keptApps(l[2]);
            pcs.put(new JSONObject().put("id", l[2]).put("name", l[0]).put("system", systemOf("pc-" + l[2])).put("at", kept == null ? 0 : kept.optLong("at")));
        }
        return new JSONObject().put("design", sampleDesign).put("designs", brief).put("pc", samplePc).put("pcs", pcs);
    }

    /** Takes the designs being tried out from the settings page of a PC that left; without one, those nobody has touched for five minutes. */
    private void dropDrafts(Session from) {
        synchronized (lock) {
            if (from == null ? drafts.isEmpty() || System.currentTimeMillis() - draftAt < 5 * 60_000 : !drafts.keySet().removeIf(k -> draftFrom.get(k) == from)) return;
            if (from == null) drafts.clear();
        }
        pool.execute(() -> { try { broadcastPages(); } catch (Exception ignored) { } });
    }

    private String pagesNow(Session s) throws Exception {
        String whose = designOf(s);
        synchronized (lock) { if (drafts.containsKey(whose)) return drafts.get(whose); }
        return pagesOf(whose);
    }

    private void broadcastPages() throws Exception { for (Session s : everyone()) s.tell("pages", pagesNow(s)); if (!sample.streams.isEmpty()) sample.tell("sample", sampleState().toString()); }

    /** Keeps the design of a system or a PC; without pages, it goes back to the next one that applies. False if there are too many. */
    private boolean keepDesign(String whose, String pages, String name) {
        synchronized (editing) {
            if (pages == null) { prefs.edit().remove(DESIGN + whose).remove(DESIGN_NAME + whose).apply(); return true; }
            int n = 0;
            for (String k : prefs.getAll().keySet()) if (k.startsWith(DESIGN)) n++;
            if (n >= 30 && !prefs.contains(DESIGN + whose)) return false;
            android.content.SharedPreferences.Editor e = prefs.edit().putString(DESIGN + whose, withoutSettings(pages));
            if (whose.startsWith("pc-")) {
                String known = name;
                for (String[] pc : linked()) if (whose.equals("pc-" + pc[2])) known = pc[0];
                known = known.replaceAll("[^\\p{L}\\p{N} ._-]", "").trim();
                e.putString(DESIGN_NAME + whose, known.isEmpty() ? "PC" : known.substring(0, Math.min(60, known.length())));
            }
            e.apply();
            return true;
        }
    }

    /** What the settings page chooses from: the PCs that connected, and any other PC or system whose design is still here. */
    private JSONArray designs(Session here) throws Exception {
        JSONArray out = new JSONArray();
        for (String s : new String[] { "windows", "mac", "linux" }) if (prefs.contains(DESIGN + s)) out.put(design(s, "", s));
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (String[] pc : linked()) if (seen.add("pc-" + pc[2])) {
            Session s;
            synchronized (lock) { s = sessions.get(pc[2]); }
            JSONObject d = design("pc-" + pc[2], Pc.called(prefs, pc[2], pc[0]), s != null ? s.system : pc[3]);
            if (s != null && s.on) d.put("shows", designOf(s));
            out.put(d.put("here", pc[2].equals(here.id)).put("on", s != null && s.on).put("at", Long.parseLong(pc[1])));
        }
        for (String k : new java.util.TreeSet<>(prefs.getAll().keySet()))
            if (k.startsWith(DESIGN + "pc-") && seen.add(k.substring(DESIGN.length()))) out.put(design(k.substring(DESIGN.length()), prefs.getString(DESIGN_NAME + k.substring(DESIGN.length()), "PC"), ""));
        return out;
    }

    private JSONObject design(String whose, String name, String system) throws Exception {
        String own = prefs.getString(DESIGN + whose, null);
        return new JSONObject().put("id", whose).put("name", name).put("system", system).put("pages", own == null ? JSONObject.NULL : new JSONArray(own));
    }

    /** Every theme there is (shared/types.ts), or one someone made. */
    private static final String THEMES = "midnight|light|amber|oled|graphite|ocean|neon|arcade|cream|pastel|aurora|cover|sunset|lagoon|forest|galaxy|ember|cherry|dawn|sky|c-[\\w-]{1,40}";
    private static final int MAX_SAVED = 4_000_000;

    /** A setting may only change to the same kind of value it has; the city may also be cleared. */
    private static boolean sameKind(Object known, Object v, String key) {
        if (key.equals("city")) return v == JSONObject.NULL || (v instanceof JSONObject && ((JSONObject) v).has("lat") && ((JSONObject) v).has("lon") && ((JSONObject) v).optString("name").length() < 120);
        if (key.equals("market")) {
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 30) return false;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (int i = 0; i < ((JSONArray) v).length(); i++) { String s = ((JSONArray) v).optString(i, ""); if (!isSymbol(s) || !seen.add(s)) return false; }
            return true;
        }
        if (key.equals("fans")) {
            // shared/fans.ts, areFans.
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 40) return false;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (int i = 0; i < ((JSONArray) v).length(); i++) {
                JSONObject f = ((JSONArray) v).optJSONObject(i);
                if (f == null || f.length() != 9) return false;
                for (String k : new String[] { "start", "goals", "end", "cal" }) if (!(f.opt(k) instanceof Boolean)) return false;
                for (String k : new String[] { "id", "name", "short", "logo", "color" }) if (!(f.opt(k) instanceof String)) return false;
                String id = f.optString("id"), name = f.optString("name"), logo = f.optString("logo"), color = f.optString("color");
                if (id.length() > 120 || !id.matches("[a-z0-9]{1,20}:.+") || name.isEmpty() || name.length() > 80 || f.optString("short").length() > 80 || logo.length() > 400
                    || !(logo.isEmpty() || logo.startsWith("https://")) || !(color.isEmpty() || color.matches("#[0-9a-fA-F]{6}")) || !seen.add(id)) return false;
            }
            return true;
        }
        if (key.equals("quiet")) {
            // shared/quiet.ts, isQuiet.
            JSONObject q = v instanceof JSONObject ? (JSONObject) v : null;
            if (q == null || q.length() != 8 || !(q.opt("until") instanceof Number) || q.optLong("until") < -1) return false;
            for (String k : new String[] { "game", "meeting", "night", "calls", "pc" }) if (!(q.opt(k) instanceof Boolean)) return false;
            return q.optString("from").matches("([01]\\d|2[0-3]):[0-5]\\d") && q.optString("to").matches("([01]\\d|2[0-3]):[0-5]\\d");
        }
        if (key.equals("gameArt")) {
            // shared/pictures.ts, isGameArt.
            if (!(v instanceof JSONObject) || ((JSONObject) v).length() > 400) return false;
            for (java.util.Iterator<String> k = ((JSONObject) v).keys(); k.hasNext(); ) { String id = k.next(); Object p = ((JSONObject) v).opt(id); if (!id.matches(GAME) || !(p instanceof String) || !PICTURE.matcher((String) p).matches()) return false; }
            return true;
        }
        if (key.equals("house")) {
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 60) return false;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (int i = 0; i < ((JSONArray) v).length(); i++) { Object s = ((JSONArray) v).opt(i); if (!(s instanceof String) || !((String) s).matches(HouseLink.THING) || !seen.add((String) s)) return false; }
            return true;
        }
        if (key.equals("notify")) {
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 40) return false;
            for (int i = 0; i < ((JSONArray) v).length(); i++) { String s = ((JSONArray) v).optString(i, ""); if (s.isEmpty() || s.length() > 60) return false; }
            return true;
        }
        if (key.equals("alerts")) {
            if (!(v instanceof JSONObject) || ((JSONObject) v).length() != ((JSONObject) known).length()) return false;
            for (java.util.Iterator<String> k = ((JSONObject) known).keys(); k.hasNext(); ) {
                JSONObject r = ((JSONObject) v).optJSONObject(k.next());
                if (r == null || r.length() != 4 || !(r.opt("limit") instanceof Integer) || r.optInt("limit") < 0 || r.optInt("limit") > 500) return false;
                for (String way : new String[] { "banner", "vibrate", "sound" }) if (!(r.opt(way) instanceof Boolean)) return false;
            }
            return true;
        }
        if (key.equals("autoPages")) {
            JSONArray rules = v instanceof JSONObject ? ((JSONObject) v).optJSONArray("rules") : null;
            if (rules == null || rules.length() > 20 || !(((JSONObject) v).opt("on") instanceof Boolean)) return false;
            for (int i = 0; i < rules.length(); i++) {
                JSONObject r = rules.optJSONObject(i);
                if (r == null || r.optString("app").isEmpty() || r.optString("app").length() > 300 || r.optString("name").length() > 200 || r.optString("page").isEmpty() || r.optString("page").length() > 60) return false;
            }
            return true;
        }
        if (key.equals("hiddenThemes")) {
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 60) return false;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (int i = 0; i < ((JSONArray) v).length(); i++) { Object s = ((JSONArray) v).opt(i); if (!(s instanceof String) || !((String) s).matches("[a-z]{1,20}") || !seen.add((String) s)) return false; }
            return true;
        }
        if (key.equals("themes")) {
            if (!(v instanceof JSONArray) || ((JSONArray) v).length() > 20 || v.toString().length() > 20_000) return false;
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (int i = 0; i < ((JSONArray) v).length(); i++) { JSONObject o = ((JSONArray) v).optJSONObject(i); if (!isTheme(o) || !seen.add(o.optString("id"))) return false; }
            return true;
        }
        if (known instanceof String) return v instanceof String && ((String) v).length() < 200;
        if (known instanceof Boolean) return v instanceof Boolean;
        if (known instanceof Number) return v instanceof Number;
        return false;
    }

    // ---- Market prices, asked from Yahoo Finance by the phone itself (shared/market.ts reads them the same way) ----

    private static final String YAHOO = "https://query1.finance.yahoo.com";
    private static final java.util.Map<String, String> INTERVAL = new java.util.HashMap<String, String>() {{ put("1d", "5m"); put("5d", "30m"); put("1mo", "1d"); put("1y", "1wk"); }};
    private String marketKey = "", marketKept = null;
    private long marketAt;
    private final java.util.Map<String, Object[]> charts = new java.util.HashMap<>();

    // ---- The pictures behind themes and of games (agent/pictures.ts): files of the app, named by what is in them ----

    private static final java.util.regex.Pattern PICTURE = java.util.regex.Pattern.compile("[0-9a-f]{32}");
    private static final int PICTURE_MOST = 600_000;
    private File pictureFile(String id) { return new File(context.getFilesDir(), "pictures/" + id); }

    private String picture(String id) {
        if (!PICTURE.matcher(id).matches()) return null;
        try { return "data:image/jpeg;base64," + android.util.Base64.encodeToString(read(pictureFile(id)), android.util.Base64.NO_WRAP); } catch (IOException e) { return null; }
    }
    private void pictures(Http.Request req, Http.Reply reply) throws Exception {
        if (req.method.equals("GET")) {
            String data = picture(req.param("id"));
            if (data == null) reply.json(404, "{\"error\":\"no-picture\"}"); else reply.json(200, new JSONObject().put("data", data).toString());
            return;
        }
        String data = !req.method.equals("POST") || req.body.length > PICTURE_MOST + 1000 ? "" : new JSONObject(req.text()).optString("data"), start = "data:image/jpeg;base64,";
        byte[] bytes = null;
        if (data.startsWith(start)) try { bytes = android.util.Base64.decode(data.substring(start.length()), android.util.Base64.DEFAULT); } catch (IllegalArgumentException ignored) { }
        if (bytes == null || bytes.length < 75 || (bytes[0] & 0xff) != 0xff || (bytes[1] & 0xff) != 0xd8) { reply.json(400, "{\"error\":\"bad-picture\"}"); return; }
        String id = Finder.sha256(bytes).substring(0, 32);
        if (!pictureFile(id).exists()) keep(pictureFile(id), bytes);
        if (!pictureFile(id).exists()) { reply.json(500, "{\"error\":\"no-room\"}"); return; }
        reply.json(200, new JSONObject().put("id", id).toString());
    }
    /** Those no theme has used for a day go. */
    private void tidyPictures() {
        File[] files = new File(context.getFilesDir(), "pictures").listFiles();
        if (files == null || files.length == 0) return;
        java.util.Collection<?> all = prefs.getAll().values();
        for (File f : files) {
            if (System.currentTimeMillis() - f.lastModified() < 86_400_000L) continue;
            boolean used = false;
            for (Object v : all) if (v instanceof String && ((String) v).contains(f.getName())) { used = true; break; }
            if (!used) f.delete();
        }
    }

    /** A theme someone made, checked like agent/config.ts does. */
    private static boolean isTheme(JSONObject o) {
        if (o == null || !o.optString("id").matches("c-[\\w-]{1,40}") || o.optString("name").trim().isEmpty() || o.optString("name").length() > 30) return false;
        for (String k : new String[] { "bg", "card", "accent", "text" }) if (!isColor(o.optString(k))) return false;
        if (o.optInt("radius", -1) < 0 || o.optInt("radius") > 28 || o.optInt("scale") < 80 || o.optInt("scale") > 140) return false;
        JSONObject photo = o.optJSONObject("photo");
        if (o.has("photo") && (photo == null || !o.has("blur") || !PICTURE.matcher(photo.optString("id")).matches() || photo.optInt("blur", -1) < 0 || photo.optInt("blur") > 100 || photo.optInt("dark", -1) < 0 || photo.optInt("dark") > 90)) return false;
        if (!o.has("blur")) return true;
        JSONObject b = o.optJSONObject("blur");
        JSONArray c = b == null ? null : b.optJSONArray("colors");
        if (c == null || c.length() != 3 || !b.optString("way").matches("diagonal|across|down|centre") || Math.abs(b.optInt("glass", 999)) > 80) return false;
        for (int i = 0; i < 3; i++) if (!isColor(c.optString(i))) return false;
        return true;
    }
    private static boolean isColor(String s) { return s.matches("#[0-9a-fA-F]{6}"); }

    static boolean isSymbol(String s) { return s != null && s.matches("[A-Za-z0-9.=^-]{1,20}"); }

    private JSONArray marketSymbols() throws Exception {
        JSONArray list = settings().optJSONArray("market");
        return list != null ? list : defaults().getJSONObject("settings").getJSONArray("market");
    }

    private static JSONObject quote(String symbol, String range) {
        try {
            JSONObject r = getJson(YAHOO + "/v8/finance/chart/" + java.net.URLEncoder.encode(symbol, "UTF-8") + "?includePrePost=false&range=" + range + "&interval=" + INTERVAL.get(range))
                .getJSONObject("chart").getJSONArray("result").getJSONObject(0);
            JSONObject m = r.getJSONObject("meta");
            if (!m.has("regularMarketPrice")) return null;
            double price = m.getDouble("regularMarketPrice"), before = m.optDouble("chartPreviousClose", m.optDouble("previousClose", price));
            JSONArray close = r.optJSONObject("indicators") == null ? null : r.getJSONObject("indicators").getJSONArray("quote").getJSONObject(0).optJSONArray("close"), series = new JSONArray();
            for (int i = 0; close != null && i < close.length(); i++) if (!close.isNull(i)) series.put(close.getDouble(i));
            while (series.length() > 120) series.remove(0);
            String type = m.optString("instrumentType");
            JSONObject regular = m.optJSONObject("currentTradingPeriod") == null ? null : m.getJSONObject("currentTradingPeriod").optJSONObject("regular");
            long now = System.currentTimeMillis() / 1000;
            boolean open = type.equals("CRYPTOCURRENCY") || (regular != null && now >= regular.optLong("start") && now < regular.optLong("end"));
            String name = m.optString("shortName", m.optString("longName", symbol));
            return new JSONObject().put("symbol", symbol).put("type", type).put("currency", m.optString("currency")).put("name", name.length() > 80 ? name.substring(0, 80) : name)
                .put("price", price).put("change", price - before).put("pct", before == 0 ? 0 : (price - before) / before * 100).put("series", series).put("open", open);
        } catch (Exception e) { return null; }
    }

    /** At most once a minute, and only while a panel asks. */
    private String market() throws Exception {
        JSONArray symbols = marketSymbols();
        String key = symbols.toString();
        synchronized (lock) { if (marketKept != null && key.equals(marketKey) && System.currentTimeMillis() - marketAt < 60_000) return marketKept; }
        java.util.List<java.util.concurrent.Future<JSONObject>> asked = new java.util.ArrayList<>();
        for (int i = 0; i < symbols.length(); i++) { String s = symbols.getString(i); asked.add(pool.submit(() -> quote(s, "1d"))); }
        JSONArray quotes = new JSONArray(), failed = new JSONArray();
        for (int i = 0; i < asked.size(); i++) {
            JSONObject q = null;
            try { q = asked.get(i).get(15, java.util.concurrent.TimeUnit.SECONDS); } catch (Exception ignored) { }
            if (q != null) quotes.put(q); else failed.put(symbols.getString(i));
        }
        String out = new JSONObject().put("quotes", quotes).put("failed", failed).put("at", System.currentTimeMillis()).toString();
        synchronized (lock) { marketKept = out; marketKey = key; marketAt = System.currentTimeMillis(); }
        return out;
    }

    private void marketChart(String symbol, String range, Http.Reply reply) throws Exception {
        boolean listed = false;
        JSONArray symbols = marketSymbols();
        for (int i = 0; i < symbols.length(); i++) if (symbols.getString(i).equals(symbol)) listed = true;
        if (!listed || !INTERVAL.containsKey(range)) { reply.json(400, "{\"error\":\"bad-symbol\"}"); return; }
        String id = symbol + ":" + range;
        Object[] kept;
        synchronized (lock) { kept = charts.get(id); }
        if (kept == null || System.currentTimeMillis() - (long) kept[0] > 5 * 60_000) {
            JSONObject q = quote(symbol, range);
            kept = new Object[] { System.currentTimeMillis(), q == null ? "null" : q.toString() };
            synchronized (lock) { if (charts.size() > 100) charts.clear(); charts.put(id, kept); }
        }
        reply.json(200, (String) kept[1]);
    }

    // ---- App icons, asked from the PC once and kept while the app runs ----

    /** The app a button opens, when it shows that app's own icon. */
    /** The site a button opens, when that is all it does (shared/actions.ts). */
    private static String siteOf(JSONArray steps) {
        JSONObject st = steps != null && steps.length() == 1 ? steps.optJSONObject(0) : null;
        if (st == null || !"url".equals(st.optString("type"))) return "";
        try {
            java.net.URL u = new java.net.URL(st.optString("url"));
            return !u.getProtocol().matches("https?") || u.getHost().isEmpty() ? "" : u.getHost().toLowerCase(java.util.Locale.ROOT) + (u.getPort() == -1 || u.getPort() == u.getDefaultPort() ? "" : ":" + u.getPort());
        } catch (Exception e) { return ""; }
    }

    private static String iconTarget(JSONObject b) {
        if (!"app".equals(b.optString("icon"))) return null;
        JSONArray steps = b.optJSONArray("steps");
        for (int i = 0; steps != null && i < steps.length(); i++) {
            JSONObject st = steps.optJSONObject(i);
            if (st != null && "app".equals(st.optString("type")) && !st.optString("target").isEmpty()) return st.optString("target");
        }
        return null;
    }

    // ---- The weather, which the phone asks for itself: the PC may not be allowed out ----

    private void refreshWeather(boolean now) {
        try {
            synchronized (lock) { if (!now && System.currentTimeMillis() < weatherAt) return; weatherAt = System.currentTimeMillis() + 15 * 60_000; }
            JSONObject s = settings(), city = s.optJSONObject("city");
            if (city == null) { synchronized (lock) { weather = null; } return; }
            JSONObject d = getJson("https://api.open-meteo.com/v1/forecast?timezone=auto&forecast_days=8&forecast_hours=13&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max&hourly=temperature_2m,weather_code,is_day,precipitation_probability"
                + "&latitude=" + city.getDouble("lat") + "&longitude=" + city.getDouble("lon") + "&temperature_unit=" + ("F".equals(s.optString("units")) ? "fahrenheit&wind_speed_unit=mph" : "celsius"));
            JSONObject daily = d.getJSONObject("daily");
            JSONArray days = new JSONArray(), time = daily.getJSONArray("time");
            for (int i = 0; i < time.length(); i++) days.put(new JSONObject().put("date", time.getString(i)).put("code", daily.getJSONArray("weather_code").get(i))
                .put("max", daily.getJSONArray("temperature_2m_max").get(i)).put("min", daily.getJSONArray("temperature_2m_min").get(i))
                .put("rain", some(daily, "precipitation_probability_max", i)).put("sunrise", some(daily, "sunrise", i)).put("sunset", some(daily, "sunset", i)));
            JSONArray hours = new JSONArray();
            JSONObject hourly = d.optJSONObject("hourly");
            if (hourly != null) {
                JSONArray at = hourly.getJSONArray("time");
                for (int i = 0; i < at.length(); i++) hours.put(new JSONObject().put("time", at.getString(i)).put("temp", hourly.getJSONArray("temperature_2m").get(i))
                    .put("code", hourly.getJSONArray("weather_code").get(i)).put("day", hourly.getJSONArray("is_day").optInt(i) == 1).put("rain", some(hourly, "precipitation_probability", i)));
            }
            JSONObject current = d.getJSONObject("current");
            JSONObject w = new JSONObject().put("city", city.optString("name").split(",")[0]).put("temp", current.get("temperature_2m"))
                .put("code", current.get("weather_code")).put("day", current.optInt("is_day", 1) == 1).put("days", days).put("hours", hours)
                .putOpt("feels", number(current, "apparent_temperature")).putOpt("humidity", number(current, "relative_humidity_2m")).putOpt("wind", number(current, "wind_speed_10m"))
                .put("uv", some(daily, "uv_index_max", 0)).putOpt("offset", number(d, "utc_offset_seconds"));
            synchronized (lock) { weather = w.toString(); }
        } catch (Exception e) {
            synchronized (lock) { weatherAt = System.currentTimeMillis() + 60_000; }
        }
    }

    /** What the service leaves empty is left out: putting null takes the key away. */
    private static Object some(JSONObject from, String list, int i) { JSONArray a = from.optJSONArray(list); return a == null || a.isNull(i) ? null : a.opt(i); }
    private static Object number(JSONObject from, String key) { return from.isNull(key) ? null : from.opt(key); }

    private static JSONObject getJson(String url) throws Exception {
        javax.net.ssl.HttpsURLConnection c = (javax.net.ssl.HttpsURLConnection) new java.net.URL(url).openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(10_000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) PhoneDeck");
        try (InputStream in = c.getInputStream()) {
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0 && out.size() < 1_000_000) out.write(buf, 0, n);
            return new JSONObject(out.toString("UTF-8"));
        } finally { c.disconnect(); }
    }

    // ---- Calendars: the phone downloads them, each panel reads them ----

    private JSONObject calendar() throws Exception {
        String saved = prefs.getString("calendar", null);
        return saved != null ? new JSONObject(saved) : defaults().getJSONObject("calendar");
    }

    /** The calendar settings if they are valid (the same rules as agent/calendar.ts), or null. */
    static JSONObject readCalendar(String text) {
        try {
            Object v = new org.json.JSONTokener(text).nextValue();
            if (!(v instanceof JSONObject)) return null;
            JSONObject c = (JSONObject) v;
            if (c.length() != 3 || !(c.opt("join") instanceof Boolean) || !(c.opt("feeds") instanceof JSONArray)) return null;
            Object ws = c.opt("weekStart");
            if (!(ws instanceof Integer) || ((Integer) ws != 0 && (Integer) ws != 1)) return null;
            JSONArray feeds = c.getJSONArray("feeds"), out = new JSONArray();
            if (feeds.length() > 20) return null;
            java.util.Set<String> ids = new java.util.HashSet<>();
            for (int i = 0; i < feeds.length(); i++) {
                JSONObject f = feeds.optJSONObject(i);
                if (f == null || f.length() != 4) return null;
                String id = f.optString("id"), name = f.optString("name").trim(), color = f.optString("color"), url = f.optString("url").trim();
                if (!id.matches("[\\w-]{1,40}") || name.isEmpty() || f.optString("name").length() > 40 || !color.matches("#[0-9a-fA-F]{6}")
                    || url.length() > 2000 || !url.matches("(?i)(https?|webcal)://\\S+") || !ids.add(id)) return null;
                out.put(new JSONObject().put("id", id).put("name", name).put("color", color.toLowerCase(Locale.ROOT)).put("url", url));
            }
            return new JSONObject().put("feeds", out).put("weekStart", ws).put("join", c.getBoolean("join"));
        } catch (Exception e) { return null; }
    }

    /** What the panels read the calendars from: the files themselves. */
    private JSONObject icsSource() throws Exception {
        JSONObject c = calendar(), files = new JSONObject();
        JSONArray feeds = c.getJSONArray("feeds"), cals = new JSONArray();
        for (int i = 0; i < feeds.length(); i++) {
            JSONObject f = feeds.getJSONObject(i);
            cals.put(new JSONObject().put("id", f.getString("id")).put("name", f.getString("name")).put("color", f.getString("color")));
            String text = icsFiles.get(f.getString("id"));
            if (text != null) files.put(f.getString("id"), text);
        }
        return new JSONObject().put("calendars", cals).put("files", files).put("weekStart", c.getInt("weekStart")).put("join", c.getBoolean("join"));
    }

    private static final int ICS_MAX = 5_000_000;

    /** Every 15 minutes, or now when the settings change. */
    private void refreshCalendars(boolean now) {
        try {
            synchronized (lock) { if (!now && System.currentTimeMillis() < icsAt) return; icsAt = System.currentTimeMillis() + 15 * 60_000; }
            JSONArray feeds = calendar().getJSONArray("feeds");
            for (int i = 0; i < feeds.length(); i++) {
                JSONObject f = feeds.getJSONObject(i);
                String id = f.getString("id");
                JSONObject was = icsStatus.get(id);
                try {
                    String body = download(f.getString("url").replaceFirst("(?i)^webcal://", "https://"));
                    if (!body.substring(0, Math.min(2000, body.length())).toUpperCase(Locale.ROOT).contains("BEGIN:VCALENDAR")) throw new IOException("not-ics");
                    int events = 0;
                    for (int at = body.indexOf("BEGIN:VEVENT"); at >= 0; at = body.indexOf("BEGIN:VEVENT", at + 1)) events++;
                    icsFiles.put(id, body);
                    icsStatus.put(id, new JSONObject().put("at", System.currentTimeMillis()).put("error", "").put("events", events));
                } catch (Exception e) {
                    String m = e.getMessage() == null ? "" : e.getMessage();
                    icsStatus.put(id, new JSONObject().put("at", was == null ? 0 : was.optLong("at")).put("error", m.matches("not-ics|http-\\d+|too-big") ? m : "network")
                        .put("events", was == null ? 0 : was.optInt("events")));
                }
            }
            broadcast("ics", icsSource().toString());
        } catch (Exception ignored) { }
    }

    private static String download(String url) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        c.setConnectTimeout(30_000);
        c.setReadTimeout(30_000);
        c.setRequestProperty("Accept", "text/calendar, */*");
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("http-" + code);
            if (c.getContentLengthLong() > ICS_MAX) throw new IOException("too-big");
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); if (out.size() > ICS_MAX) throw new IOException("too-big"); }
                return out.toString("UTF-8");
            }
        } finally { c.disconnect(); }
    }

    /** Only video call links from the hosts Phone Deck knows, over https (agent/calendar.ts callLink). */
    static boolean isCallLink(String link) {
        try {
            java.net.URI u = new java.net.URI(link);
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) return false;
            String h = u.getHost().toLowerCase(Locale.ROOT);
            return h.equals("meet.google.com") || h.equals("teams.microsoft.com") || h.equals("teams.live.com") || h.equals("whereby.com") || h.equals("meet.jit.si")
                || h.equals("zoom.us") || h.endsWith(".zoom.us") || h.endsWith(".webex.com");
        } catch (Exception e) { return false; }
    }

    // ---- Batch 2 for a PC connected by command: screens, windows, timer, clipboard, files and notes ----

    private static JSONObject body(Http.Request req) throws Exception { return new JSONObject(req.text().isEmpty() ? "{}" : req.text()); }

    /** Packages as shared/packages.ts readParcels checks them: at most 40, a short name, a known carrier, a plausible number. */
    static JSONArray readParcels(JSONArray in) throws Exception {
        if (in == null || in.length() > 40) return null;
        JSONArray out = new JSONArray(); java.util.Set<String> ids = new java.util.HashSet<>();
        for (int i = 0; i < in.length(); i++) {
            JSONObject p = in.optJSONObject(i);
            if (p == null) return null;
            String id = p.optString("id"), name = p.optString("name").trim(), carrier = p.optString("carrier"), number = p.optString("number").trim();
            if (!id.matches("[\\w-]{1,40}") || !ids.add(id) || name.length() > 40 || !number.matches("[A-Za-z0-9-]{4,40}")
                || !carrier.matches("servientrega|coordinadora|interrapidisimo|envia|tcc|deprisa|c472|dhl|fedex|ups|usps|amazon|other")) return null;
            JSONObject one = new JSONObject().put("id", id).put("name", name).put("carrier", carrier).put("number", number);
            String due = p.optString("due"), note = p.optString("note").trim();
            if (p.optLong("added") > 0) one.put("added", p.optLong("added"));
            if (due.matches("\\d{4}-\\d{2}-\\d{2}")) one.put("due", due);
            if (!note.isEmpty()) one.put("note", note.substring(0, Math.min(120, note.length())));
            if (p.optLong("arrived") > 0) one.put("arrived", p.optLong("arrived"));
            out.put(one);
        }
        return out;
    }

    /** Whether something there shows how the PC sounds, as hears() of shared/layout.ts. */
    static boolean hears(Object x) {
        if (x instanceof JSONArray) { JSONArray a = (JSONArray) x; for (int i = 0; i < a.length(); i++) if (hears(a.opt(i))) return true; return false; }
        if (!(x instanceof JSONObject)) return false;
        JSONObject o = (JSONObject) x; String type = o.optString("type");
        if (type.matches("visualizer|player|lyrics") || (type.equals("media") && o.optInt("w") >= 5)) return true;
        for (java.util.Iterator<String> k = o.keys(); k.hasNext();) if (hears(o.opt(k.next()))) return true;
        return false;
    }

    static final class Fetched { int status; String type; byte[] body; }

    /** The picture format of some bytes (JPEG, PNG, GIF or WebP), or "" when they are none of these. */
    static String sniffImage(byte[] b) {
        if (b.length > 3 && (b[0] & 255) == 0xff && (b[1] & 255) == 0xd8 && (b[2] & 255) == 0xff) return "image/jpeg";
        if (b.length > 8 && (b[0] & 255) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        if (b.length > 6 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8') return "image/gif";
        if (b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return "image/webp";
        return "";
    }

    /** A public address (not this phone, the home network or anything private), as agent/fetcher.ts isPublic. */
    static boolean isPublic(java.net.InetAddress a) {
        if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress()) return false;
        byte[] b = a.getAddress();
        if (b.length == 4) {
            int x = b[0] & 255, y = b[1] & 255;
            return !(x == 0 || (x == 100 && y >= 64 && y < 128) || (x == 198 && (y == 18 || y == 19)) || x >= 224);
        }
        return (b[0] & 0xfe) != 0xfc;   // fc00::/7, unique local
    }

    /**
     * Reads a public https page for a widget, as agent/fetcher.ts does on the PC: never a private address,
     * at most 3 MB, ten seconds, only text or images, three redirects at most (each one checked again).
     */
    static Fetched fetchPublic(String raw, boolean image, int hops) throws Exception {
        java.net.URL url;
        try { url = new java.net.URL(raw); } catch (Exception e) { throw new IllegalArgumentException("bad-url"); }
        if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null || (url.getPort() != -1 && url.getPort() != 443)) throw new IllegalArgumentException("bad-url");
        for (java.net.InetAddress a : java.net.InetAddress.getAllByName(url.getHost())) if (!isPublic(a)) throw new IllegalArgumentException("bad-url");
        javax.net.ssl.HttpsURLConnection c = (javax.net.ssl.HttpsURLConnection) url.openConnection();
        c.setInstanceFollowRedirects(false); c.setConnectTimeout(10_000); c.setReadTimeout(10_000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (PhoneDeck)"); c.setRequestProperty("Accept", image ? "image/*" : "*/*");
        try {
            int status = c.getResponseCode();
            String moved = c.getHeaderField("Location");
            if (status >= 300 && status < 400 && moved != null && hops > 0) return fetchPublic(new java.net.URL(url, moved).toString(), image, hops - 1);
            String type = String.valueOf(c.getContentType() == null ? "" : c.getContentType()).split(";")[0].trim().toLowerCase(java.util.Locale.ROOT);
            // Some picture servers say only "binary data": allowed for images, then told apart by their first bytes.
            boolean unnamed = image && type.matches("(application|binary)/octet-stream");
            boolean fits = image ? type.matches("image/(jpeg|png|gif|webp|avif|svg\\+xml|x-icon|vnd\\.microsoft\\.icon)") || unnamed
                : type.isEmpty() || type.startsWith("text/") || type.matches("application/(json|xml|rss\\+xml|atom\\+xml|xhtml\\+xml|manifest\\+json|javascript)");
            if (!fits) throw new java.io.IOException("bad-type");
            java.io.InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            if (in != null) try (java.io.InputStream s = in) {
                byte[] buf = new byte[16384]; int n;
                while ((n = s.read(buf)) > 0) { out.write(buf, 0, n); if (out.size() > 3_000_000) throw new java.io.IOException("too-big"); }
            }
            Fetched f = new Fetched(); f.status = status; f.body = out.toByteArray();
            f.type = unnamed ? sniffImage(f.body) : type.isEmpty() ? "text/plain" : type;
            if (f.type.isEmpty()) throw new java.io.IOException("bad-type");
            return f;
        } finally { c.disconnect(); }
    }

    /** What the alerts that are on need the PC to look at (shared/alerts.ts, watchNeeds). */
    private JSONObject watchNeeds(Session s) throws Exception {
        JSONObject a = settings().optJSONObject("alerts");
        // A Mac listens to its own sound only for a visualizer: while it does, macOS says so on its menu bar.
        JSONObject n = new JSONObject().put("levels", hears(new JSONArray(pagesNow(s))));
        // Messages only while someone can see them, and only of the chosen apps.
        if (s.system.equals("windows") && !s.streams.isEmpty()) n.put("notices", settings().optJSONArray("notify"));
        if (a == null) return n.put("net", false).put("downloads", false);
        return n.put("net", alertOn(a.optJSONObject("net"))).put("downloads", alertOn(a.optJSONObject("download")));
    }

    // ---- Home Assistant: its key stays on this phone, out of every backup, and no page gets it back ----
    private boolean house(String route, Http.Request req, Http.Reply reply) throws Exception {
        if (!route.matches("[A-Z]+ /api/house(/.*)?")) return false;
        String url = prefs.getString("houseUrl", ""), token = prefs.getString("houseToken", "");
        switch (route) {
            case "GET /api/house": break;
            case "PUT /api/house": {
                JSONObject in = new JSONObject(req.text());
                String to = HouseLink.address(in.optString("url")), key = in.optString("token").trim();
                String result = to.isEmpty() ? "bad-url" : !HouseLink.goodToken(key) ? "bad-token" : HouseLink.tryOut(to, key);
                if (!result.equals("ok")) { reply.json(200, new JSONObject().put("connected", !token.isEmpty()).put("url", url).put("result", result).toString()); return true; }
                prefs.edit().putString("houseUrl", url = to).putString("houseToken", token = key).apply();
                reply.json(200, new JSONObject().put("connected", true).put("url", url).put("result", "ok").toString());
                return true;
            }
            case "DELETE /api/house": prefs.edit().remove("houseUrl").remove("houseToken").apply(); url = token = ""; break;
            default: {
                if (token.isEmpty()) { reply.json(409, "{\"error\":\"not-connected\"}"); return true; }
                try {
                    HouseLink.Answer a;
                    if (route.equals("GET /api/house/states")) a = HouseLink.ask(url, token, "GET", "/api/states", null);
                    else if (route.equals("GET /api/house/rooms")) a = HouseLink.rooms(url, token);
                    else if (route.equals("GET /api/house/camera")) {
                        if (!req.param("id").matches("camera\\.[a-z0-9_]{1,200}")) { reply.json(400, "{\"error\":\"bad-id\"}"); return true; }
                        a = HouseLink.ask(url, token, "GET", "/api/camera_proxy/" + req.param("id"), null);
                        if (a.status == 200 && a.type.startsWith("image/")) { reply.send(200, imageType(a.body), a.body); return true; }
                    } else if (route.equals("POST /api/house/do")) {
                        JSONObject in = new JSONObject(req.text()), out = HouseLink.body(in);
                        if (out == null) { reply.json(400, "{\"error\":\"bad-action\"}"); return true; }
                        a = HouseLink.ask(url, token, "POST", "/api/services/" + in.getString("service").replace('.', '/'), out.toString());
                        reply.json(200, new JSONObject().put("ok", a.status == 200).toString());
                        return true;
                    } else { reply.json(404, "{\"error\":\"not-found\"}"); return true; }
                    if (a.status == 401) reply.json(409, "{\"error\":\"bad-token\"}");
                    else if (a.status != 200) reply.json(502, "{\"error\":\"house\"}");
                    else reply.send(200, "application/json", a.body);
                } catch (IOException e) { reply.json(502, "{\"error\":\"no-answer\"}"); }
                return true;
            }
        }
        reply.json(200, new JSONObject().put("connected", !token.isEmpty()).put("url", url).toString());
        return true;
    }

    private static String clip(String s, int max) { return s.length() > max ? s.substring(0, max) : s; }

    private static boolean alertOn(JSONObject r) { return r != null && (r.optBoolean("banner") || r.optBoolean("vibrate") || r.optBoolean("sound")); }

    private void answer(Http.Reply reply, JSONObject r) throws Exception {
        if (r == null) reply.json(504, "{\"error\":\"no-answer\"}"); else reply.json(200, r.toString());
    }

    // ---- Claude Code from the panel (agent/crew.cs does the work on the PC; agent/server.ts has the same routes) ----

    private static boolean validProfiles(JSONArray list) throws Exception {
        if (list == null || list.length() > 12) return false;
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (int i = 0; i < list.length(); i++) {
            JSONObject p = list.optJSONObject(i);
            if (p == null || !p.optString("id").matches("[\\w-]{1,40}") || !ids.add(p.getString("id"))) return false;
            String name = p.optString("name").trim();
            if (name.isEmpty() || name.length() > 40 || p.optString("icon").length() > 60 || p.optString("color").length() > 20) return false;
            JSONArray open = p.optJSONArray("open"), close = p.optJSONArray("close");
            if (open == null || close == null || open.length() > 8 || close.length() > 8) return false;
        }
        return true;
    }

    /** Only the kinds of step a profile uses, each with sane values (the same rules as agent/control.ts). */
    private static boolean profileSteps(JSONArray steps) throws Exception {
        if (steps == null || steps.length() > 40) return false;
        for (int i = 0; i < steps.length(); i++) {
            JSONObject s = steps.optJSONObject(i);
            if (s == null) return false;
            int v = s.optInt("value", -1), vol = s.optInt("volume", -1);
            boolean ok;
            switch (s.optString("type")) {
                case "brightness": ok = v >= 0 && v <= 100 && s.optString("screen").length() <= 100; break;
                case "audio": ok = s.optString("target").matches("master|mic") && s.optString("action").matches("set|mute|unmute") && vol >= 0 && vol <= 100; break;
                case "output": ok = !s.optString("id").isEmpty() && s.optString("id").length() <= 500; break;
                case "display": ok = s.optString("mode").matches("extend|clone|internal|external"); break;
                case "theme": ok = s.optString("theme").matches("auto|" + THEMES); break;
                case "close": ok = s.optString("name").matches("[^\\\\/:*?\"<>|]{1,100}"); break;
                case "app": ok = !s.optString("target").isEmpty() && s.optString("target").length() <= 1000; break;
                default: ok = false;
            }
            if (!ok) return false;
        }
        return true;
    }

    /** A profile's theme shows at once: it ends a theme left on trial, and "auto" is the day/night one. */
    private void setTheme(String theme) throws Exception {
        JSONObject set = settings();
        if (theme.equals("auto")) set.put("autoTheme", true); else set.put("theme", theme).put("autoTheme", false);
        prefs.edit().putString("settings", set.toString()).apply();
        synchronized (lock) { draftTheme = null; }
        broadcast("settings", settingsNow().toString());
    }

    /** shared agent/desk.ts changeNotes, for notes kept on the phone. */
    static JSONArray changeNotes(JSONArray notes, JSONObject op) throws Exception {
        String what = op.optString("op"), id = op.optString("id"), text = op.optString("text").trim();
        if (text.length() > 500) text = text.substring(0, 500);
        JSONArray out = new JSONArray();
        boolean found = false;
        switch (what) {
            case "add":
                if (text.isEmpty() || notes.length() >= 300) return null;
                JSONObject added = new JSONObject().put("id", Long.toHexString(System.nanoTime())).put("text", text).put("done", false).put("at", System.currentTimeMillis());
                String from = op.optString("from").trim();
                if (!from.isEmpty()) added.put("from", from.substring(0, Math.min(from.length(), 120)));
                out.put(added);
                for (int i = 0; i < notes.length(); i++) out.put(notes.get(i));
                return out;
            case "toggle": case "edit": case "remove": case "clear":
                for (int i = 0; i < notes.length(); i++) {
                    JSONObject n = notes.getJSONObject(i);
                    boolean me = n.optString("id").equals(id);
                    found |= me;
                    if (what.equals("remove") && me) continue;
                    if (what.equals("clear") && n.optBoolean("done")) continue;
                    if (what.equals("toggle") && me) n = new JSONObject(n.toString()).put("done", !n.optBoolean("done")).put("at", System.currentTimeMillis());
                    if (what.equals("edit") && me) { if (text.isEmpty()) return null; n = new JSONObject(n.toString()).put("text", text); }
                    out.put(n);
                }
                return (what.equals("toggle") || what.equals("edit")) && !found ? null : out;
        }
        return null;
    }

    /** Held while the buttons are read, changed and saved. */
    private final Object editing = new Object();
    /** Held while a PC is asked for the apps its system starts with. */
    private final Object starting = new Object();

    /** Where the buttons of a system are; Windows keeps the name from when there was one list for all. */
    private static String listOf(String system) { return system.equals("windows") ? "groups" : system; }

    /** Whether nobody has used or changed the buttons of that system yet. */
    private boolean startsNow(String system) throws Exception {
        return system.equals("windows") ? !prefs.contains("control") || prefs.getBoolean("windowsNew", false) : !control().has(system);
    }

    /** The buttons of a system; until its apps are known, only the usual shortcuts. */
    private JSONArray groups(String system) throws Exception {
        JSONArray own = control().optJSONArray(listOf(system));
        if (own != null) return own;
        return new JSONArray().put(defaults().getJSONObject("work").getJSONObject("es".equals(settings().optString("lang")) ? "es" : "en").getJSONObject(system));
    }

    /** The buttons, kept on the phone, so they come along to any PC. */
    private JSONObject control() throws Exception {
        String saved = prefs.getString("control", null);
        if (saved == null) return new JSONObject(asset("defaults.json")).getJSONObject("control");
        JSONObject c = new JSONObject(saved);
        // Profiles were first a group of example buttons; they have their own place now.
        if (!prefs.getBoolean("profilesV2", false)) {
            JSONArray groups = c.getJSONArray("groups"), kept = new JSONArray();
            for (int i = 0; i < groups.length(); i++) {
                JSONObject g = groups.getJSONObject(i);
                boolean examples = "profiles".equals(g.optString("id"));
                JSONArray bs = g.optJSONArray("buttons");
                for (int j = 0; examples && bs != null && j < bs.length(); j++) if (!bs.getJSONObject(j).optString("id").startsWith("profile-")) examples = false;
                if (!examples) kept.put(g);
            }
            c.put("groups", kept);
            prefs.edit().putString("control", c.toString()).putBoolean("profilesV2", true).apply();
        }
        return c;
    }

    private JSONObject button(String system, String id) throws Exception {
        JSONArray groups = groups(system);
        for (int g = 0; g < groups.length(); g++) {
            JSONArray buttons = groups.getJSONObject(g).getJSONArray("buttons");
            for (int i = 0; i < buttons.length(); i++) if (buttons.getJSONObject(i).getString("id").equals(id)) return buttons.getJSONObject(i);
        }
        return null;
    }

    /** The buttons as the panel shows them: without their steps. */
    private JSONArray panelButtons(String system) throws Exception {
        JSONArray groups = groups(system), out = new JSONArray();
        for (int g = 0; g < groups.length(); g++) {
            JSONObject group = groups.getJSONObject(g);
            JSONArray buttons = group.getJSONArray("buttons"), shown = new JSONArray();
            for (int i = 0; i < buttons.length(); i++) {
                JSONObject b = new JSONObject(buttons.getJSONObject(i).toString());
                String target = iconTarget(b), site = siteOf(b.optJSONArray("steps"));
                b.remove("steps");
                if (!site.isEmpty()) b.put("site", site);
                shown.put(b.put("image", target == null ? "" : Integer.toHexString(("256:" + target).hashCode())));
            }
            JSONObject seen = new JSONObject().put("id", group.getString("id")).put("name", group.getString("name")).put("buttons", shown);
            // The programs that bring the group to the panel (shared/autogroups.ts).
            JSONArray apps = group.optJSONArray("apps"), names = new JSONArray();
            for (int i = 0; apps != null && i < apps.length(); i++) if (apps.optJSONObject(i) != null) names.put(apps.getJSONObject(i).optString("app"));
            if (names.length() > 0) seen.put("apps", names);
            out.put(seen);
        }
        return out;
    }

    private static String imageType(byte[] b) {
        if (b.length > 1 && (b[0] & 0xff) == 0x89 && b[1] == 0x50) return "image/png";
        if (b.length > 1 && b[0] == 0x47 && b[1] == 0x49) return "image/gif";
        if (b.length > 1 && b[0] == 0x42 && b[1] == 0x4d) return "image/bmp";
        if (b.length > 11 && new String(b, 8, 4, StandardCharsets.US_ASCII).equals("WEBP")) return "image/webp";
        return "image/jpeg";
    }

    /** Each panel gets those of the PC it shows. */
    private void broadcastButtons() throws Exception { for (Session s : everyone()) s.tell("buttons", panelButtons(s.system).toString()); }

    /** To every panel, settings page and notice, whichever PC it is about. */
    private void broadcast(String event, String data) { for (Session s : everyone()) s.tell(event, data); }

    /** One page being told what changes. Each has its own line: one that does not read holds up neither the others nor the PC. */
    private static final class Feed {
        private static final int MANY = 300;
        private final OutputStream out;
        private final java.util.ArrayDeque<String[]> line = new java.util.ArrayDeque<>();

        Feed(OutputStream out) { this.out = out; }

        /** False when the page stopped reading long ago. */
        synchronized boolean add(String event, String data) {
            // Only the last reading matters.
            if (event.equals("snapshot") || event.equals("alive")) line.removeIf(e -> e[0].equals(event));
            if (line.size() >= MANY) return false;
            line.add(new String[] { event, data });
            notifyAll();
            return true;
        }

        /** Writes what comes next, or a comment now and then so a connection that dropped is noticed. */
        void pass() throws IOException, InterruptedException {
            String[] e;
            synchronized (this) {
                if (line.isEmpty()) wait(15_000);
                e = line.poll();
            }
            out.write((e == null ? ":\n\n" : "event: " + e[0] + "\ndata: " + e[1] + "\n\n").getBytes(StandardCharsets.UTF_8));
            out.flush();
        }

        void close() {
            synchronized (this) { notifyAll(); }
            try { out.close(); } catch (IOException ignored) { }
        }
    }

    // ---- Helpers ----

    private String asset(String name) throws IOException { return new String(bytes(name), StandardCharsets.UTF_8); }

    private byte[] bytes(String name) throws IOException {
        AssetManager assets = context.getAssets();
        try (InputStream in = assets.open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static String type(String file) {
        String f = file.toLowerCase(Locale.ROOT);
        if (f.endsWith(".html")) return "text/html; charset=utf-8";
        if (f.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (f.endsWith(".css")) return "text/css; charset=utf-8";
        if (f.endsWith(".svg")) return "image/svg+xml";
        if (f.endsWith(".png")) return "image/png";
        if (f.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }
}
