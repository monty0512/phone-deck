package app.deskpilot;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.service.notification.StatusBarNotification;
import android.webkit.CookieManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * Listens to the same stream the panel does and, while nobody is looking at it, tells what matters as Android
 * notifications. The panel may be served by a Phone Deck PC or, with a PC connected by command, by this phone.
 * There is one for each PC connected.
 */
final class Watcher {
    static final String ANSWER = "app.deskpilot.ANSWER";
    private static final String CLAUDE = "claude", PC = "alerts", QUIET = "quiet";
    private static final int ID = 2, SHOWN = 300;
    private static final long GIVE_UP = 10 * 60_000;

    private final Context context;
    private final SharedPreferences prefs;
    private final NotificationManager notices;
    /** Which PC: a session of Link, or "pc:" and the address of one with Phone Deck. */
    final String id;
    private final String name;
    /** Without a slash at the end. */
    private final String base;
    /** Of the PC's certificate; null for this phone's own panel. */
    private final String fingerprint;
    private final Runnable gaveUp;
    private final AlertWatch watch = new AlertWatch();
    private final PowerManager.WakeLock awake;
    private volatile boolean running = true;
    private volatile HttpURLConnection open;
    private JSONObject settings;
    private volatile JSONObject ai;
    private volatile long heardAt;
    private JSONArray calendar;
    private boolean shown, away;

    Watcher(Context context, String id, String name, String base, String fingerprint, Runnable gaveUp) {
        this.context = context;
        this.id = id;
        this.name = name;
        this.base = base;
        this.fingerprint = fingerprint;
        this.gaveUp = gaveUp;
        prefs = context.getSharedPreferences("deskpilot", Context.MODE_PRIVATE);
        notices = context.getSystemService(NotificationManager.class);
        channel(CLAUDE, R.string.notice_claude, NotificationManager.IMPORTANCE_HIGH);
        channel(PC, R.string.notice_pc, NotificationManager.IMPORTANCE_HIGH);
        channel(QUIET, R.string.notice_quiet, NotificationManager.IMPORTANCE_LOW);
        awake = context.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "phonedeck:notices");
        awake.setReferenceCounted(false);
        new Thread(this::run, "notices").start();
    }

    private void channel(String id, int name, int importance) { notices.createNotificationChannel(new NotificationChannel(id, context.getString(name), importance)); }

    /** Its readings are arriving. */
    boolean hears() { return System.currentTimeMillis() - heardAt < 5000; }
    /** Claude waits for an answer on that PC. */
    boolean asks() { JSONObject a = ai; JSONArray p = a == null ? null : a.optJSONArray("permissions"); return hears() && p != null && p.length() > 0; }

    void stop() {
        running = false;
        HttpURLConnection c = open;
        // Closing waits for the network: never on the main thread.
        if (c != null) new Thread(c::disconnect).start();
        clear();
        if (awake.isHeld()) awake.release();
    }

    // ---- Listening ----

    private void run() {
        long since = System.currentTimeMillis();
        while (running) {
            try {
                HttpURLConnection c = connect("/api/stream");
                open = c;
                c.setReadTimeout(40_000);
                if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
                // The PC's readings arrive once a second; asleep, the phone would miss them and the PC would think it had gone.
                if (running) awake.acquire();
                try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                    String event = "", line;
                    while (running && (line = in.readLine()) != null) {
                        if (line.startsWith("event: ")) event = line.substring(7);
                        else if (line.startsWith("data: ")) { since = System.currentTimeMillis(); heard(event, line.substring(6)); }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                HttpURLConnection c = open;
                open = null;
                if (c != null) c.disconnect();
                if (awake.isHeld()) awake.release();
            }
            if (!running) return;
            if (System.currentTimeMillis() - since > GIVE_UP) { gaveUp.run(); return; }
            try { Thread.sleep(System.currentTimeMillis() - since > 60_000 ? 15_000 : 3000); } catch (InterruptedException e) { return; }
        }
    }

    private void heard(String event, String data) {
        try {
            switch (event) {
                case "settings": settings = new JSONObject(data); break;
                case "ai": ai = data.equals("null") ? null : new JSONObject(data); break;
                case "calendar": calendar = new JSONObject(data).optJSONArray("events"); break;
                case "snapshot": heardAt = System.currentTimeMillis(); read(new JSONObject(data)); break;
                default:
            }
        } catch (Exception ignored) { /* one bad message is not worth the connection */ }
    }

    private void read(JSONObject snapshot) throws Exception {
        JSONObject rules = settings == null ? null : settings.optJSONObject("alerts");
        if (rules == null) return;
        // By command the calendars are files only the panel reads: it leaves the next events here.
        // They are the phone's, the same with any PC: only one of them tells about a meeting.
        JSONArray events = calendar != null ? calendar : fingerprint == null && Link.get(context).speaks(id) ? new JSONArray(prefs.getString("upcoming", "[]")) : new JSONArray();
        List<AlertWatch.Alert> fresh = watch.read(snapshot, rules, ai, events);
        if (!running) return;
        if (id.equals(MainActivity.watching)) { away = false; if (shown) clear(); return; }
        // Not to be disturbed: they wait, and what goes on is told once that ends.
        if (hushed(settings.optJSONObject("quiet"), snapshot)) { if (shown) clear(); return; }
        JSONObject quiet = new JSONObject(prefs.getString("quiet:" + id, "{}"));
        for (AlertWatch.Alert a : fresh) if (!silent(quiet, a)) post(a, rules.optJSONObject(a.kind));
        // What the panel already told but still waits for an answer stays at hand, without a sound.
        if (!away) for (AlertWatch.Alert a : watch.on().values()) if ((a.kind.equals("meeting") || a.kind.equals("aiAsk")) && !fresh.contains(a) && !silent(quiet, a)) post(a, null);
        away = true;
        if (shown) refresh(fresh, rules);
    }

    /** shared/quiet.ts, quietNow; what is told of the PC may still get through. */
    static boolean hushed(JSONObject q, JSONObject snapshot) {
        if (q == null || q.optBoolean("pc", true)) return false;
        long until = q.optLong("until");
        if (until < 0 || until > System.currentTimeMillis()) return true;
        if (q.optBoolean("game") && snapshot.optJSONObject("game") != null || q.optBoolean("meeting") && snapshot.optJSONObject("call") != null) return true;
        String now = java.time.LocalTime.now().toString().substring(0, 5), from = q.optString("from"), to = q.optString("to");
        return q.optBoolean("night") && !from.equals(to) && (from.compareTo(to) < 0 ? now.compareTo(from) >= 0 && now.compareTo(to) < 0 : now.compareTo(from) >= 0 || now.compareTo(to) < 0);
    }

    /** Each PC keeps its own notices apart: a full C: disk may be here and there. */
    private String tag(AlertWatch.Alert a) { return id + "|" + a.key; }
    private boolean mine(StatusBarNotification n) { return n.getId() == ID && n.getTag() != null && n.getTag().startsWith(id + "|"); }

    /** Android takes a notification away when its text is touched, not when one of its buttons is. */
    static void touched(Context context, Intent i) {
        if (i.getData() != null && "phonedeck".equals(i.getData().getScheme())) context.getSystemService(NotificationManager.class).cancel(i.getData().getSchemeSpecificPart(), ID);
    }

    private static boolean silent(JSONObject quiet, AlertWatch.Alert a) {
        long now = System.currentTimeMillis();
        // One already touched or closed on the panel does not come back when leaving it.
        if (a.kind.equals("aiAsk") || a.kind.equals("meeting")) for (java.util.Iterator<String> k = quiet.keys(); k.hasNext();) { String key = k.next(); if ((key.equals(a.key) || key.startsWith(a.key + "@")) && quiet.optLong(key) > now) return true; }
        return quiet.optLong(a.kind) > now || quiet.optLong(a.key) > now;
    }

    /** What is over goes away by itself (news stays until it is read), and a meeting's minutes are kept right. */
    private void refresh(List<AlertWatch.Alert> fresh, JSONObject rules) {
        Map<String, AlertWatch.Alert> on = watch.on();
        for (StatusBarNotification n : notices.getActiveNotifications()) {
            if (!mine(n)) continue;
            String key = n.getTag().substring(id.length() + 1);
            AlertWatch.Alert a = on.get(key);
            if (a == null) { if (!key.matches("(?s)(done|file|reset):.*|net")) notices.cancel(n.getTag(), ID); }
            else if (a.kind.equals("meeting") && !fresh.contains(a) && n.getNotification().extras.getInt("minutes", -1) != (int) a.value) post(a, QUIET.equals(n.getNotification().getChannelId()) ? null : rules.optJSONObject(a.kind));
        }
    }

    private void clear() {
        for (StatusBarNotification n : notices.getActiveNotifications()) if (mine(n)) notices.cancel(n.getTag(), ID);
        shown = false;
    }

    // ---- Telling ----

    private void post(AlertWatch.Alert a, JSONObject rule) {
        boolean claude = a.kind.startsWith("ai"), loud = rule != null && (rule.optBoolean("vibrate") || rule.optBoolean("sound"));
        String title = (LinkService.several() ? name + " · " : "") + title(a), text = text(a);
        Notification.Builder b = new Notification.Builder(context, !loud ? QUIET : claude ? CLAUDE : PC)
            .setSmallIcon(R.drawable.ic_gauge)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setOnlyAlertOnce(true)
            // Each on its own: folded together, a tap would open the panel without saying on what.
            .setGroup(tag(a))
            .setContentIntent(opens(a))
            // On a locked screen Android shows this instead, if its owner asked it to hide what is private.
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(new Notification.Builder(context, QUIET).setSmallIcon(R.drawable.ic_gauge).setContentTitle(context.getString(claude ? R.string.notice_claude_hidden : R.string.notice_pc_hidden)).build());
        if (a.kind.equals("meeting")) { android.os.Bundle x = new android.os.Bundle(); x.putInt("minutes", (int) a.value); b.addExtras(x); }
        try { actions(a, b); } catch (Exception ignored) { /* it can still be opened */ }
        notices.notify(tag(a), ID, b.build());
        shown = true;
    }

    private String title(AlertWatch.Alert a) {
        String v = String.valueOf(Math.round(a.value));
        switch (a.kind) {
            case "gpuTemp": return context.getString(R.string.n_gpu, v);
            case "cpuTemp": return context.getString(R.string.n_cpu, v);
            case "mem": return context.getString(R.string.n_mem, v);
            case "disk": return context.getString(R.string.n_disk, a.text);
            case "net": return context.getString(a.back ? R.string.n_net_back : R.string.n_net);
            case "download": return context.getString(R.string.n_download);
            case "meeting": return a.value > 0 ? context.getString(R.string.n_meeting, v) : context.getString(R.string.n_meeting_now);
            case "aiDone": return context.getString(R.string.n_done);
            case "aiLimit": return context.getString(R.string.n_limit, v);
            case "aiReset": return context.getString(R.string.n_reset);
            default: return context.getString(a.ask.equals("question") ? R.string.n_question : a.ask.equals("plan") ? R.string.n_plan : R.string.n_ask) + " · " + a.text;
        }
    }

    private String text(AlertWatch.Alert a) {
        switch (a.kind) {
            case "gpuTemp": case "cpuTemp": return context.getString(R.string.n_over, String.valueOf(a.limit));
            case "mem": return context.getString(R.string.n_mem_help);
            case "disk": return context.getString(R.string.n_disk_free, String.valueOf(Math.round(a.value)));
            case "net": return "";
            case "aiLimit": case "aiReset": return a.text.equals("session") ? context.getString(R.string.n_session) : a.text.equals("week") ? context.getString(R.string.n_week) : a.text;
            case "aiAsk": {
                if (a.about == null) return context.getString(R.string.n_on_pc);
                JSONArray q = a.about.optJSONArray("questions");
                if (q != null && q.length() > 0) return q.optJSONObject(0).optString("question") + (q.length() > 1 ? " (+" + (q.length() - 1) + ")" : "");
                String t = a.ask.equals("plan") ? a.about.optString("plan").replaceAll("(?m)^#+ *", "") : tool(a.about.optString("tool")) + ": " + asked(a.about);
                return t.length() > SHOWN + 40 ? t.substring(0, SHOWN) + "…" : t;
            }
            default: return a.text;
        }
    }

    /** What it wants to do: the command, or the file with what goes and what comes. */
    private static String asked(JSONObject p) {
        String text = p.optString("text"), file = p.optString("file"), old = p.optString("old"), now = p.optString("new");
        if (file.isEmpty()) return text;
        return file + (old.isEmpty() ? "" : "\n− " + old.replace("\n", "\n− ")) + (now.isEmpty() ? "" : "\n+ " + now.replace("\n", "\n+ ")) + (text.isEmpty() ? "" : "\n" + text);
    }

    private String tool(String name) {
        switch (name) {
            case "Bash": case "PowerShell": return context.getString(R.string.n_run);
            case "Edit": case "Write": case "NotebookEdit": return context.getString(R.string.n_edit);
            default: return name;
        }
    }

    private void actions(AlertWatch.Alert a, Notification.Builder b) throws Exception {
        if (a.kind.equals("meeting") && !a.join.isEmpty()) {
            action(b, a, 0, context.getString(R.string.n_join), "/api/calendar/join", new JSONObject().put("id", a.join).putOpt("link", a.about.opt("link")));
            return;
        }
        if (!a.kind.equals("aiAsk") || a.about == null) return;
        JSONObject say = new JSONObject().put("id", a.about.getString("id"));
        if (a.ask.equals("permission")) {
            // Nobody allows from here what does not fit here whole.
            if (a.about.optBoolean("cut") || asked(a.about).length() > SHOWN) {
                b.addAction(new Notification.Action.Builder(null, context.getString(R.string.open), opens(a)).build());
                action(b, a, 1, context.getString(R.string.n_deny), "/api/permission", new JSONObject(say.toString()).put("answer", "deny"));
                return;
            }
            action(b, a, 0, context.getString(R.string.n_allow), "/api/permission", new JSONObject(say.toString()).put("answer", "allow"));
            action(b, a, 1, context.getString(R.string.n_deny), "/api/permission", new JSONObject(say.toString()).put("answer", "deny"));
            return;
        }
        JSONArray q = a.about.optJSONArray("questions");
        JSONArray options = q == null || q.length() != 1 || q.getJSONObject(0).optBoolean("multi") ? null : q.getJSONObject(0).optJSONArray("options");
        // Android shows three buttons at most. A plan is read before it is approved, so it only opens.
        if (options != null && options.length() <= 3) for (int i = 0; i < options.length(); i++) {
            String label = options.getJSONObject(i).getString("label");
            action(b, a, i, label, "/api/permission", new JSONObject(say.toString()).put("answer", "allow").put("answers", new JSONObject().put(q.getJSONObject(0).getString("question"), label)));
        }
        if (options == null || options.length() != 3)
            b.addAction(new Notification.Action.Builder(null, context.getString(a.ask.equals("plan") ? R.string.n_see_plan : options != null && options.length() < 3 ? R.string.open : R.string.n_answer), opens(a)).build());
    }

    /** A button that answers from here. With the phone locked Android asks to unlock it first (AnswerActivity, before Android 12). */
    private void action(Notification.Builder b, AlertWatch.Alert a, int n, String label, String path, JSONObject body) {
        Intent i = new Intent(ANSWER).setData(Uri.fromParts("phonedeck", tag(a), String.valueOf(n)))
            .putExtra("path", path).putExtra("body", body.toString()).putExtra("tag", tag(a)).putExtra("pc", id);
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent go = Build.VERSION.SDK_INT >= 31 ? PendingIntent.getService(context, n, i.setClass(context, LinkService.class), flags)
            : PendingIntent.getActivity(context, n, i.setClass(context, AnswerActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags);
        Notification.Action.Builder x = new Notification.Action.Builder(null, label, go);
        if (Build.VERSION.SDK_INT >= 31) x.setAuthenticationRequired(true);
        b.addAction(x.build());
    }

    /** Opens the panel on what the alert is about. */
    private PendingIntent opens(AlertWatch.Alert a) {
        Intent i = new Intent(context, MainActivity.class).setData(Uri.fromParts("phonedeck", tag(a), null)).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("pc", id);
        if (a.about != null && a.kind.equals("aiAsk")) i.putExtra("view", "ask").putExtra("id", a.about.optString("id"));
        else if (a.kind.startsWith("ai") && !a.ref.isEmpty()) i.putExtra("view", "session").putExtra("id", a.ref);
        return PendingIntent.getActivity(context, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // ---- Answering ----

    /** Sends what a button says. Not on the main thread. */
    void answer(Intent i) {
        String tag = i.getStringExtra("tag"), path = i.getStringExtra("path"), body = i.getStringExtra("body");
        if (tag == null || path == null || body == null || !id.equals(i.getStringExtra("pc"))) return;
        if (!unlocked()) return;
        boolean ok = false;
        try {
            HttpURLConnection c = connect(path);
            c.setRequestMethod("POST");
            c.setReadTimeout(25_000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Origin", base);
            try (OutputStream out = c.getOutputStream()) { out.write(body.getBytes(StandardCharsets.UTF_8)); }
            if (c.getResponseCode() == 200) ok = new JSONObject(text(c.getInputStream())).optBoolean("ok");
            c.disconnect();
        } catch (Exception ignored) { }
        if (ok) { notices.cancel(tag, ID); return; }
        PendingIntent app = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class).setData(Uri.fromParts("phonedeck", tag, "failed")).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("pc", id), PendingIntent.FLAG_IMMUTABLE);
        notices.notify(tag, ID, new Notification.Builder(context, QUIET).setSmallIcon(R.drawable.ic_gauge).setAutoCancel(true).setContentIntent(app)
            .setContentTitle(context.getString(R.string.n_failed)).setContentText(context.getString(R.string.n_failed_help)).build());
        shown = true;
    }

    /** Android already asked for the unlock; this only covers a phone that would let the button through. */
    private boolean unlocked() {
        KeyguardManager k = context.getSystemService(KeyguardManager.class);
        for (int i = 0; i < 10; i++) {
            if (!k.isDeviceLocked()) return true;
            try { Thread.sleep(200); } catch (InterruptedException e) { return false; }
        }
        return false;
    }

    static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0 && out.size() < 1_000_000) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }

    private HttpURLConnection connect(String path) throws Exception { return connect(base, id, fingerprint, path); }

    /** To a computer's own Phone Deck, or to this phone's when it has no certificate to compare: that one is told which computer. */
    static HttpURLConnection connect(String base, String id, String fingerprint, String path) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base + path + (fingerprint == null ? (path.contains("?") ? "&pc=" : "?pc=") + id : "")).openConnection();
        c.setConnectTimeout(8000);
        c.setInstanceFollowRedirects(false);
        if (fingerprint == null) return c;
        // The same certificate that was compared when pairing, and no other.
        SSLContext ssl = SSLContext.getInstance("TLS");
        ssl.init(null, new TrustManager[] { new X509TrustManager() {
            @Override public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException { throw new CertificateException(); }
            @Override public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
                try { if (Finder.sha256(chain[0].getEncoded()).equals(fingerprint)) return; } catch (Exception ignored) { }
                throw new CertificateException("not the paired PC");
            }
            @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        } }, null);
        ((HttpsURLConnection) c).setSSLSocketFactory(ssl.getSocketFactory());
        ((HttpsURLConnection) c).setHostnameVerifier((h, s) -> true);
        // The panel paired this phone; its key lives in the WebView's cookies.
        String cookie = CookieManager.getInstance().getCookie(base + "/");
        if (cookie != null) c.setRequestProperty("Cookie", cookie);
        return c;
    }
}
