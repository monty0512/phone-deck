package app.deskpilot;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.security.cert.X509Certificate;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Phone Deck for Android: finds the PC, pairs with it and shows its panel full screen.
 * The panel itself is the same web page the PC serves; this app adds what a browser cannot:
 * finding the PC, trusting its own certificate, and keeping the screen on.
 */
public class MainActivity extends Activity {
    private static final int BG = 0xFF0F1115, CARD = 0xFF1A1D24, LINE = 0xFF2A2E38, TEXT = 0xFFE8EAF0, MUTED = 0xFF959BAB, ACCENT = 0xFF5B8CFF, DANGER = 0xFFFF6B6B, GREEN = 0xFF4CC38A;
    private static final long DIM_AFTER = 120_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newCachedThreadPool();
    private final Runnable dim = () -> { if (!MainActivity.this.resting) brightness(0.03f); };
    /** The panel shows its large clock: dark, but still to be read across the room. */
    private boolean resting;
    private void rest(boolean on) {
        resting = on;
        if (!on) touched();
        else if (prefs.getBoolean("dim", true)) brightness(0.12f);
    }
    private SharedPreferences prefs;
    private FrameLayout root;
    private WebView web;
    private View menu;
    /** The PC whose panel is showing, or null on the other screens. */
    private Pc showing;
    /** Start of the address the panel may load, or null when no panel is showing. */
    private String panelUrl;
    /** The panel is of a PC connected by command, served by this phone. */
    private volatile boolean linked;
    private Link link;
    private final Link.Listener linkWatch = this::linkChanged;
    private Runnable tick;
    private Runnable back;
    private int searchRun;
    /** The PC whose panel is on screen: it shows its own alerts, and no notification is needed. */
    static volatile String watching;
    /** Which PC's panel is open, on screen or not; null on the other screens. */
    private volatile String shownId;
    /** How many PCs had connected by command when this last looked. */
    private int arrivals;
    private boolean resumed;
    /** What a notification asked to open, until the panel takes it. */
    private volatile String opening = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("deskpilot", MODE_PRIVATE);
        dueLessons();
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        root = new FrameLayout(this);
        // With the whole screen for the panel, Android no longer makes room for the keyboard: without this it covers what is being written.
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int keys = wantFull ? insets.getInsets(WindowInsets.Type.ime()).bottom : 0;
            if (v.getPaddingBottom() != keys) v.setPadding(0, 0, 0, keys);
            return keys == 0 ? insets : new WindowInsets.Builder(insets).setInsets(WindowInsets.Type.ime(), Insets.NONE).build();
        });
        root.setBackgroundColor(BG);
        setContentView(root);
        applyRotation();
        link = Link.get(this);
        link.listen(linkWatch);
        arrivals = link.arrivals();
        if (opens(getIntent())) return;
        if (!prefs.getString("teach", "").isEmpty() && showLessons()) return;
        begin();
    }

    // ---- The tutorial ----

    /** The version of the last lessons there are: web/src/lessons.ts. */
    private static final String LESSONS = "0.8.0";
    /** Decides, before anything is kept, what this phone still has to be taught: "all" without anything of ours on it, or what came after the version it had. */
    private void dueLessons() {
        if (prefs.contains("teach")) return;
        String had = prefs.getString("taught", prefs.getAll().isEmpty() ? "all" : "0.5.0");
        if (had.equals("all") || Updates.newer(LESSONS, had)) prefs.edit().putString("teach", had).apply();
    }
    /** The tutorial, on the panel without a PC. It comes back until it is finished or skipped. */
    private boolean showLessons() { return showAlone("&first=1&learn=" + prefs.getString("teach", "all")); }

    /** Straight to where this phone was. */
    private void begin() {
        if (link.state() == Link.State.CONNECTED) { showLinkedPanel(); return; }
        // Straight back to how the phone was used last: the same PC, or the command for a PC without the program.
        Pc last = Pc.current(prefs);
        boolean remembered = false;
        for (String[] l : link.linked()) remembered |= link.remembers(l[2]);
        // With a PC remembered, the list: nothing connects until it is chosen there.
        if (remembered && ("command".equals(prefs.getString("lastMode", "")) || last == null)) showFinder();
        else if ("command".equals(prefs.getString("lastMode", ""))) showCommand();
        else if (last != null) showPanel(last, null);
        else showFinder();
    }

    // ---- Small helpers to build the screens without layout files ----

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }

    private TextView text(CharSequence s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    private GradientDrawable box(int fill, int stroke, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radius));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    private TextView button(int label, boolean primary, View.OnClickListener click) {
        TextView b = text(getString(label), 16, primary ? Color.WHITE : TEXT, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(16), dp(13), dp(16), dp(13));
        b.setBackground(box(primary ? ACCENT : CARD, primary ? 0 : LINE, 10));
        b.setOnClickListener(click);
        b.setClickable(true);
        b.setFocusable(true);
        return b;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        c.setBackground(box(CARD, 0, 14));
        return c;
    }

    private LinearLayout.LayoutParams gap(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }

    /** A plain screen: a column that scrolls, kept clear of the status and navigation bars. */
    private LinearLayout screen(Runnable onBack) {
        leavePanel();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        back = onBack;
        root.removeAllViews();
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int side = dp(22);
        col.setPadding(side, dp(18), side, dp(22));
        scroll.addView(col);
        scroll.setOnApplyWindowInsetsListener((v, insets) -> {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        });
        // Narrow on tablets, so the text does not stretch across the whole screen.
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels, dp(520)), ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER_HORIZONTAL);
        root.addView(scroll, lp);
        scroll.requestApplyInsets();
        turned = () -> widen(col, 520);
        return col;
    }

    /** How the screen that is showing adapts when the phone is turned; a panel does it by itself. */
    private Runnable turned;

    private void widen(LinearLayout col, int most) {
        View scroll = (View) col.getParent();
        ViewGroup.LayoutParams p = scroll.getLayoutParams();
        p.width = Math.min(getResources().getDisplayMetrics().widthPixels, dp(most));
        scroll.setLayoutParams(p);
    }

    /** Lying down there is room for two columns. */
    private boolean roomy() {
        android.util.DisplayMetrics size = getResources().getDisplayMetrics();
        return size.widthPixels > size.heightPixels && size.widthPixels >= dp(640);
    }

    /** Two halves: one above the other standing up, side by side lying down. */
    private void halves(LinearLayout col, LinearLayout both, View first, View second) {
        boolean wide = roomy();
        widen(col, wide ? 960 : 520);
        both.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        int whole = ViewGroup.LayoutParams.MATCH_PARENT, own = ViewGroup.LayoutParams.WRAP_CONTENT;
        first.setLayoutParams(wide ? new LinearLayout.LayoutParams(0, own, 1f) : new LinearLayout.LayoutParams(whole, own));
        LinearLayout.LayoutParams p = wide ? new LinearLayout.LayoutParams(0, own, 1f) : new LinearLayout.LayoutParams(whole, own);
        if (wide) { p.leftMargin = dp(22); p.topMargin = -dp(16); }   // what comes first there has its own gap above
        second.setLayoutParams(p);
    }

    private LinearLayout header() {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_gauge);
        row.addView(logo, new LinearLayout.LayoutParams(dp(30), dp(30)));
        TextView name = text(getString(R.string.app_name), 20, TEXT, true);
        name.setPadding(dp(8), 0, 0, 0);
        row.addView(name);
        return row;
    }

    // ---- 1. Find the PC ----

    /** What the list of computers depends on. */
    private String mineNow() {
        StringBuilder b = new StringBuilder();
        for (Link.Seen s : link.seen()) b.append(s.id).append(s.on);
        for (String[] l : link.linked()) b.append(l[2]).append(link.remembers(l[2])).append(link.ready(l[2])).append(link.calling(l[2]));
        b.append(asleep);
        return b.toString();
    }

    private void fillMine(LinearLayout mine, List<Pc> known, boolean again) {
        List<View> rows = new java.util.ArrayList<>();
        List<String> here = new java.util.ArrayList<>();
        for (Link.Seen s : link.seen()) if (s.on) {
            here.add(s.id);
            rows.add(row(Pc.called(prefs, s.id, s.name), getString(R.string.pc_connected), GREEN, R.string.open, true, () -> { if (link.view(s.id)) showLinkedPanel(); else showFinder(); }, () -> askForget(Pc.called(prefs, s.id, s.name), link.hasDesign(s.id), d -> link.forgetLinked(s.id, d))));
        }
        for (String[] l : link.linked()) if (!here.contains(l[2])) {
            l[0] = Pc.called(prefs, l[2], l[0]);
            Runnable bin = () -> askForget(l[0], link.hasDesign(l[2]), d -> link.forgetLinked(l[2], d));
            if (!link.remembers(l[2])) { rows.add(row(l[0], getString(R.string.pc_by_command), 0, R.string.pc_pair, false, this::showCommand, bin)); continue; }
            boolean ready = link.ready(l[2]), calling = link.calling(l[2]);
            if (!ready && !calling && !Wake.of(prefs, l[2]).isEmpty()) { rows.add(row(l[0], getString(R.string.pc_off), MUTED, R.string.pc_wake, true, () -> wake(l[2], l[0]), bin)); continue; }
            View r = row(l[0], getString(calling ? R.string.pc_calling : ready ? R.string.pc_ready : R.string.pc_away), ready || calling ? GREEN : MUTED, R.string.pc_connect, ready || calling, () -> callPc(l[2], l[0]), bin);
            if (!ready || calling) ((LinearLayout) r).getChildAt(1).setAlpha(.45f);
            rows.add(r);
        }
        for (Pc pc : known) if (asleep.contains(pc.address())) rows.add(row(named(pc), getString(R.string.pc_off), MUTED, R.string.pc_wake, true, () -> wake(pc), () -> askForget(named(pc), false, d -> forget(pc))));
        else rows.add(row(named(pc), pc.address(), 0, R.string.open, true, () -> showPanel(pc, null), () -> askForget(named(pc), false, d -> forget(pc))));
        mine.removeAllViews();
        if (!rows.isEmpty()) mine.addView(text(getString(R.string.known), 13, MUTED, false), gap(22));
        for (View r : rows) mine.addView(r, gap(8));
    }

    private String named(Pc pc) { return Pc.called(prefs, LinkService.idOf(pc), pc.name); }

    /** The PC asked for: its panel opens when it arrives. */
    private String called = "";

    /** The PCs with Phone Deck installed that did not answer when the list was opened, and can be turned on. */
    private volatile java.util.Set<String> asleep = java.util.Collections.emptySet();
    private void findAsleep(List<Pc> known) {
        asleep = java.util.Collections.emptySet();
        for (Pc pc : known) if (!Wake.of(prefs, LinkService.idOf(pc)).isEmpty()) work.execute(() -> {
            if (Finder.open(pc.host, pc.port, 1500)) return;
            synchronized (prefs) { java.util.Set<String> next = new java.util.HashSet<>(asleep); next.add(pc.address()); asleep = next; }
        });
    }

    /** One remembered by command: once it is on and its owner is in, its starter calls, and it is asked to connect. */
    private void wake(String id, String name) {
        String system = "";
        for (String[] l : link.linked()) if (l[2].equals(id)) system = l[3];
        // Its starter needs the ports open to call.
        try { link.start(); } catch (Exception ignored) { }
        waking(name, system, Wake.of(prefs, id), () -> link.ready(id), () -> callPc(id, name), () -> { if (called.equals(id)) called = ""; }, () -> wake(id, name));
    }
    private void wake(Pc pc) { waking(named(pc), "windows", Wake.of(prefs, LinkService.idOf(pc)), () -> Finder.open(pc.host, pc.port, 1200), () -> showPanel(pc, null), () -> { }, () -> wake(pc)); }

    // ---- Turned on from the list over the panel: without leaving it ----

    /** Those being turned on, and those that did not answer the last time. */
    private final java.util.Set<String> rousing = java.util.concurrent.ConcurrentHashMap.newKeySet(), silent = java.util.concurrent.ConcurrentHashMap.newKeySet();
    /** The last PC was disconnected from the list over the panel: that list stays, to choose another. */
    private boolean stranded;
    /** Whether that list is open. */
    private volatile boolean picking;

    private Pc installed(String id) { for (Pc pc : Pc.all(prefs)) if (LinkService.idOf(pc).equals(id)) return pc; return null; }

    private void rouse(String id) {
        List<String> cards = Wake.of(prefs, id);
        Pc pc = id.startsWith("pc:") ? installed(id) : null;
        if (cards.isEmpty() || (pc == null && !link.remembers(id)) || !rousing.add(id)) return;
        silent.remove(id);
        // Its starter needs the ports open to call.
        if (pc == null) try { link.start(); } catch (Exception ignored) { }
        work.execute(() -> {
            long began = android.os.SystemClock.elapsedRealtime();
            for (int i = 0; rousing.contains(id) && android.os.SystemClock.elapsedRealtime() - began < WAKES; i++) {
                if (i % 4 == 0) Wake.send(this, cards);
                if (pc == null ? link.ready(id) : Finder.open(pc.host, pc.port, 1200)) {
                    main.post(() -> { if (rousing.remove(id) && panelUrl != null && !isDestroyed()) { if (pc != null) goTo(id); else if (link.call(id)) await(id); } });
                    return;
                }
                try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
            }
            if (rousing.remove(id)) silent.add(id);
        });
    }

    /** One asked to connect from the list: its panel opens when it arrives. */
    private void await(String id) {
        called = id;
        silent.remove(id);
        LinkService.start(this);
        main.postDelayed(() -> { if (called.equals(id)) { called = ""; link.uncall(id); silent.add(id); } }, 46_000);
    }

    /** Neither turned on nor called any more. */
    private void leaveBe(String id) {
        rousing.remove(id);
        silent.remove(id);
        if (called.equals(id)) called = "";
        link.uncall(id);
    }

    /** Says goodbye to every PC and closes; the alarms are Android's own, so they still ring. */
    void quit() {
        if (pinned()) pin(false);
        LinkService.stopAll(this);
        link.disconnect();
        finishAndRemoveTask();
    }

    /** Disconnects one, from that list. */
    private void drop(String id) {
        if (!id.startsWith("pc:")) { link.disconnect(id); return; }
        Pc pc = installed(id);
        if (pc == null) return;
        LinkService.leavePc(this, pc);
        if (showing != null && showing.same(pc)) showFinder();
    }

    /** How long a PC may take to be ready, with its owner signing in; and to connect once it is. */
    private static final long WAKES = 120_000, JOINS = 44_000;

    private void waking(String name, String system, List<String> cards, java.util.function.BooleanSupplier ready, Runnable go, Runnable giveUp, Runnable again) {
        Runnable leave = () -> { giveUp.run(); showFinder(); };
        LinearLayout col = screen(leave);
        col.setGravity(Gravity.CENTER);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        android.widget.ProgressBar wheel = new android.widget.ProgressBar(this);
        wheel.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        col.addView(wheel, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView title = text(getString(R.string.waking, name), 20, TEXT, true), sub = text(getString(R.string.waking_help), 15, MUTED, false), login = text(getString(R.string.waking_login), 13, MUTED, false);
        for (TextView t : new TextView[] { title, sub, login }) { t.setGravity(Gravity.CENTER); col.addView(t, gap(t == title ? 16 : 6)); }
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(22);
        TextView stop = button(R.string.cancel, false, v -> leave.run());
        stop.setBackground(box(CARD, LINE, 10));
        col.addView(stop, p);
        long began = android.os.SystemClock.elapsedRealtime();
        java.util.concurrent.atomic.AtomicBoolean here = new java.util.concurrent.atomic.AtomicBoolean(true);
        work.execute(() -> {
            for (int i = 0; here.get() && android.os.SystemClock.elapsedRealtime() - began < WAKES; i++) {
                // Again now and then: the first ones may be lost while the Wi-Fi itself wakes up.
                if (i % 4 == 0) Wake.send(this, cards);
                if (ready.getAsBoolean()) {
                    main.post(() -> {
                        if (!here.get() || !col.isAttachedToWindow()) return;
                        sub.setText(R.string.pc_calling);
                        login.setVisibility(View.GONE);
                        go.run();
                        main.postDelayed(() -> { if (here.getAndSet(false) && col.isAttachedToWindow()) { giveUp.run(); noWake(name, system, again); } }, JOINS);
                    });
                    return;
                }
                try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
            }
            main.post(() -> { if (here.getAndSet(false) && col.isAttachedToWindow()) noWake(name, system, again); });
        });
        col.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override public void onViewAttachedToWindow(View v) { }
            @Override public void onViewDetachedFromWindow(View v) { here.set(false); }
        });
    }

    private void noWake(String name, String system, Runnable again) {
        LinearLayout col = screen(this::showFinder);
        col.setGravity(Gravity.CENTER_VERTICAL);
        col.addView(text(getString(R.string.no_wake, name), 22, TEXT, true));
        col.addView(text(getString(R.string.no_wake_help), 15, MUTED, false), gap(8));
        col.addView(button(R.string.no_wake_again, true, v -> again.run()), gap(22));
        TextView how = button(R.string.no_wake_how, false, v -> howToWake(system));
        how.setBackground(box(CARD, LINE, 10));
        col.addView(how, gap(10));
        TextView other = text(getString(R.string.change_pc), 14, ACCENT, false);
        other.setGravity(Gravity.CENTER);
        other.setPadding(0, dp(14), 0, dp(14));
        other.setOnClickListener(v -> showFinder());
        col.addView(other, gap(4));
    }

    private void howToWake(String system) {
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        String[] steps = getString(system.equals("mac") ? R.string.wake_how_mac : system.equals("linux") ? R.string.wake_how_linux : R.string.wake_how_windows).split("\n");
        for (int i = 0; i < steps.length; i++) body.addView(text((i + 1) + ".  " + steps[i], 14, TEXT, false), gap(i == 0 ? 0 : 10));
        AlertDialog[] d = new AlertDialog[1];
        popup(d, getString(R.string.wake_how), body, null, button(R.string.wake_how_ok, true, v -> d[0].dismiss()));
    }

    /** Asks a remembered PC to connect. */
    private boolean callPc(String id, String name) {
        if (link.calling(id)) return true;
        if (!link.call(id)) {
            // Off, and it can be turned on from here.
            if (panelUrl == null && link.remembers(id) && !Wake.of(prefs, id).isEmpty()) { wake(id, name); return false; }
            Toast.makeText(this, getString(R.string.pc_away_help, name), Toast.LENGTH_LONG).show();
            return false;
        }
        called = id;
        LinkService.start(this);
        askNotices();
        main.postDelayed(() -> {
            if (!called.equals(id)) return;
            called = "";
            Toast.makeText(this, getString(R.string.pc_call_failed, name), Toast.LENGTH_LONG).show();
        }, 46_000);
        return true;
    }

    /** After the first connection by command: whether from now on it can be connected from the app. Asked once for each PC. */
    private void offerKeep(String id) {
        java.util.Set<String> asked = new java.util.HashSet<>(prefs.getStringSet("askedKeep", new java.util.HashSet<>()));
        if (link.remembers(id) || !asked.add(id)) return;
        prefs.edit().putStringSet("askedKeep", asked).apply();
        // Once the panel is up.
        main.postDelayed(() -> { if (!isFinishing() && !isDestroyed() && id.equals(shownId)) askKeep(id); }, 2500);
    }

    private void askKeep(String id) {
        String name = "";
        for (Link.Seen s : link.seen()) if (s.id.equals(id) && s.on) name = s.name;
        if (name.isEmpty() || link.remembers(id)) return;
        String pc = name;
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.addView(text(getString(R.string.keep_help), 15, TEXT, false));
        TextView note = text(getString(R.string.keep_note), 13, MUTED, false);
        note.setPadding(dp(14), dp(12), dp(14), dp(12));
        note.setBackground(box(BG, LINE, 12));
        body.addView(note, gap(14));
        AlertDialog[] d = new AlertDialog[1];
        TextView no = button(R.string.keep_no, false, v -> d[0].dismiss()), yes = button(R.string.keep_yes, true, v -> { });
        yes.setOnClickListener(v -> {
            yes.setEnabled(false);
            yes.setAlpha(.6f);
            yes.setText(R.string.keep_doing);
            work.execute(() -> {
                boolean ok = link.keepPc(id);
                main.post(() -> {
                    if (isDestroyed()) return;
                    d[0].dismiss();
                    Toast.makeText(this, getString(ok ? R.string.keep_done : R.string.keep_failed, pc), Toast.LENGTH_LONG).show();
                });
            });
        });
        popup(d, getString(R.string.keep_ask, pc), body, no, yes);
    }

    /** A window of the app's own: its title and an X, what it says, and its buttons. */
    private void popup(AlertDialog[] d, String title, LinearLayout body, TextView no, TextView yes) {
        LinearLayout c = card();
        c.setPadding(dp(20), dp(12), dp(12), dp(16));
        c.setBackground(box(CARD, LINE, 18));
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.addView(text(title, 19, TEXT, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        ImageView x = new ImageView(this);
        x.setImageResource(R.drawable.ic_close);
        x.setScaleType(ImageView.ScaleType.CENTER);
        x.setContentDescription(getString(R.string.cancel));
        x.setOnClickListener(v -> d[0].dismiss());
        head.addView(x, new LinearLayout.LayoutParams(dp(48), dp(48)));
        c.addView(head);
        body.setPadding(0, 0, dp(8), 0);
        LinearLayout acts = new LinearLayout(this);
        acts.setGravity(Gravity.END);
        if (no != null) { no.setBackground(box(BG, LINE, 10)); acts.addView(no); }
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.leftMargin = dp(10);
        acts.addView(yes, p);
        body.addView(acts, gap(16));
        c.addView(body);
        ScrollView slide = new ScrollView(this);
        slide.addView(c);
        d[0] = new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert).setView(slide).create();
        d[0].show();
        if (d[0].getWindow() != null) d[0].getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
        middle(d[0]);
    }

    // ---- An alarm or timer ringing while there is no panel to say it ----

    private AlertDialog ringing;
    private String ringingId = "";

    /** Takes the window away without answering. */
    private void quiet() { AlertDialog d = ringing; ringing = null; ringingId = ""; if (d != null) d.dismiss(); }

    private void rang() {
        org.json.JSONObject r = web != null || Clock.changed == null ? null : Clock.ringing(this);
        if (r == null) { quiet(); return; }
        String id = r.optString("id"), kind = getString(r.optString("kind").equals("alarm") ? R.string.clock_alarm : R.string.clock_timer);
        if (id.equals(ringingId)) return;
        quiet();
        ringingId = id;
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.addView(text(java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new java.util.Date(r.optLong("at"))), 34, TEXT, true));
        AlertDialog[] d = new AlertDialog[1];
        boolean[] more = { false };
        TextView later = button(R.string.clock_more, false, v -> { more[0] = true; d[0].dismiss(); });
        popup(d, r.optString("name").isEmpty() ? kind : r.optString("name"), body, later, button(R.string.clock_done, true, v -> d[0].dismiss()));
        ringing = d[0];
        // Closing it in any other way is having heard it.
        d[0].setOnDismissListener(x -> { if (ringing != d[0]) return; ringing = null; ringingId = ""; Clock.answer(this, id, more[0]); });
    }

    // ---- A newer version of the app ----

    private AlertDialog updating;

    /** The small button that stays while there is a newer version. */
    private void updateChip(LinearLayout top) {
        org.json.JSONObject u = Updates.waiting(this, prefs);
        if (u == null || top.findViewWithTag("update") != null) return;
        TextView b = text(getString(R.string.update_chip, Updates.said(u.optString("version"))), 14, TEXT, true);
        b.setTag("update");
        b.setSingleLine(true);
        b.setGravity(Gravity.CENTER_VERTICAL);
        b.setPadding(dp(14), 0, dp(16), 0);
        b.setMinHeight(dp(44));
        b.setBackground(box(CARD, LINE, 22));
        GradientDrawable dot = box(ACCENT, 0, 5);
        dot.setBounds(0, 0, dp(9), dp(9));
        b.setCompoundDrawablesRelative(dot, null, null, null);
        b.setCompoundDrawablePadding(dp(8));
        b.setOnClickListener(v -> openUpdate());
        top.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        top.addView(b);
    }

    /** Tells of a newer version, once for each, where nothing else is going on. Then its button stays. */
    private void offerUpdate() {
        if (isFinishing() || isDestroyed() || !resumed || pinned() || Link.SAMPLE.equals(shownId) || (updating != null && updating.isShowing())) return;
        org.json.JSONObject u = Updates.waiting(this, prefs);
        if (u == null || u.optString("version").equals(prefs.getString("updateSeen", ""))) return;
        openUpdate();
    }

    /** On screen all day, it keeps looking; Updates decides when it is time. */
    private final Runnable updateTick = this::lookForUpdate;
    private void lookForUpdate() {
        main.removeCallbacks(updateTick);
        main.postDelayed(updateTick, 30 * 60_000L);
        work.execute(() -> {
            Updates.check(this, prefs);
            main.post(() -> {
                if (isDestroyed()) return;
                if (panelUrl != null) { if (web != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-update'))", null); }
                else if (root.findViewWithTag("home") != null) updateChip(root.findViewWithTag("home"));
                offerUpdate();
            });
        });
    }

    /** What is new, and its download right here; then Android asks. */
    private void openUpdate() {
        org.json.JSONObject u = Updates.newest(this, prefs);
        if (u == null || (updating != null && updating.isShowing())) return;
        String version = u.optString("version");
        prefs.edit().putString("updateSeen", version).apply();
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.addView(text(getString(R.string.update_have, Updates.said(version), Updates.said(Updates.mine(this))), 14, MUTED, false));
        org.json.JSONArray news = u.optJSONArray(getString(R.string.lang));
        for (int i = 0; news != null && i < Math.min(5, news.length()); i++) {
            TextView t = text(news.optString(i), 15, TEXT, false);
            GradientDrawable dot = box(ACCENT, 0, 4);
            dot.setBounds(0, 0, dp(7), dp(7));
            t.setCompoundDrawablesRelative(dot, null, null, null);
            t.setCompoundDrawablePadding(dp(10));
            body.addView(t, gap(i == 0 ? 12 : 7));
        }
        TextView more = text(getString(R.string.update_all), 14, ACCENT, true);
        more.setPadding(0, dp(12), dp(16), dp(12));
        more.setOnClickListener(v -> Phone.browse(this, Updates.PAGE));
        body.addView(more, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        android.widget.ProgressBar bar = new android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        bar.setVisibility(View.GONE);
        body.addView(bar);
        TextView says = text("", 14, MUTED, false);
        says.setVisibility(View.GONE);
        body.addView(says, gap(4));
        AlertDialog[] d = new AlertDialog[1];
        boolean[] going = { false };
        java.io.File[] file = { null };
        TextView no = button(R.string.update_later, false, v -> d[0].dismiss()), yes = button(R.string.update_go, true, v -> { });
        Runnable install = () -> {
            says.setVisibility(View.VISIBLE);
            says.setText(R.string.update_confirm);
            yes.setText(R.string.update_install);
            try { Updates.install(this, file[0]); } catch (Exception e) { Phone.browse(this, Updates.PAGE); }
        };
        yes.setOnClickListener(v -> {
            if (going[0]) return;
            if (file[0] != null && file[0].isFile()) { install.run(); return; }
            // Published without the file for phones, or without its mark: its page has it.
            if (u.optString("url").isEmpty()) { Phone.browse(this, Updates.PAGE); d[0].dismiss(); return; }
            going[0] = true;
            yes.setAlpha(.6f);
            yes.setText(R.string.update_doing);
            bar.setProgress(0);
            bar.setVisibility(View.VISIBLE);
            says.setVisibility(View.GONE);
            work.execute(() -> {
                java.io.File got = null;
                try { got = Updates.download(this, u, part -> { main.post(() -> bar.setProgress(part)); return d[0].isShowing(); }); } catch (Exception ignored) { }
                java.io.File is = got;
                main.post(() -> {
                    going[0] = false;
                    if (isDestroyed() || !d[0].isShowing()) return;
                    yes.setAlpha(1);
                    bar.setVisibility(View.GONE);
                    file[0] = is;
                    if (is != null) { install.run(); return; }
                    yes.setText(R.string.update_go);
                    says.setVisibility(View.VISIBLE);
                    says.setText(R.string.update_failed);
                });
            });
        });
        popup(d, getString(R.string.update_new), body, no, yes);
        updating = d[0];
    }

    /** In the middle of the screen itself, not of what the camera leaves free on one side. */
    private static void middle(AlertDialog d) {
        android.view.Window w = d.getWindow();
        if (w == null) return;
        android.view.WindowManager.LayoutParams a = w.getAttributes();
        a.gravity = Gravity.CENTER;
        a.flags |= android.view.WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
        a.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        w.setAttributes(a);
    }

    private void showFinder() {
        LinearLayout col = screen(this::finish);
        LinearLayout top = header();
        col.addView(top);
        top.setTag("home");
        updateChip(top);
        main.post(this::offerUpdate);
        LinearLayout doors = new LinearLayout(this);
        doors.setBaselineAligned(false);
        doors.addView(door(R.drawable.ic_plug, R.string.home_connect, R.string.home_connect_help, true, v -> showCommand()), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1));
        LinearLayout.LayoutParams second = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1);
        second.leftMargin = dp(10);
        doors.addView(door(R.drawable.ic_pencil, R.string.home_edit, R.string.home_edit_help, false, v -> showAlone()), second);
        LinearLayout both = new LinearLayout(this), list = new LinearLayout(this);
        both.setBaselineAligned(false);
        list.setOrientation(LinearLayout.VERTICAL);
        both.addView(doors);
        both.addView(list);
        col.addView(both, gap(18));
        // Turning the phone only moves the halves: the search and what it found stay.
        turned = () -> halves(col, both, doors, list);
        turned.run();
        LinearLayout mine = new LinearLayout(this);
        mine.setOrientation(LinearLayout.VERTICAL);
        list.addView(mine);
        List<Pc> known = Pc.all(prefs);
        findAsleep(known);
        fillMine(mine, known, false);
        // A computer turned on or off shows here by itself.
        String[] was = { mineNow() };
        main.postDelayed(new Runnable() {
            @Override public void run() {
                if (!mine.isAttachedToWindow()) return;
                String is = mineNow();
                if (!is.equals(was[0])) { was[0] = is; fillMine(mine, known, true); }
                main.postDelayed(this, 700);
            }
        }, 700);
        TextView status = text(getString(R.string.searching), 14, MUTED, false);
        list.addView(status, gap(22));
        LinearLayout found = new LinearLayout(this);
        found.setOrientation(LinearLayout.VERTICAL);
        list.addView(found);
        list.addView(button(R.string.search_again, false, v -> showFinder()), gap(18));
        TextView manual = text(getString(R.string.type_address), 14, ACCENT, false);
        manual.setGravity(Gravity.CENTER);
        manual.setPadding(0, dp(14), 0, dp(14));
        manual.setOnClickListener(v -> askAddress());
        list.addView(manual, gap(6));
        TextView quit = text(getString(R.string.exit), 14, MUTED, false);
        quit.setGravity(Gravity.CENTER);
        quit.setPadding(0, dp(14), 0, dp(14));
        quit.setOnClickListener(v -> quit());
        list.addView(quit, gap(0));

        int run = ++searchRun;
        List<String> hosts = Finder.neighbours(this);
        if (hosts.isEmpty()) { status.setText(R.string.no_wifi); return; }
        work.execute(() -> {
            List<Pc> pcs = Finder.scan(hosts, Finder.PORT);
            main.post(() -> {
                if (run != searchRun) return;
                // Someone who connects by command has nothing to look for there.
                if (pcs.isEmpty() && !link.linked().isEmpty()) status.setVisibility(View.GONE);
                status.setText(pcs.isEmpty() ? getString(R.string.found_none) : getString(R.string.found));
                for (Pc pc : pcs) {
                    Pc saved = null;
                    for (Pc k : known) if (k.same(pc)) saved = k;
                    // A PC already paired opens straight away, unless its certificate changed.
                    boolean paired = saved != null && saved.fingerprint.equals(pc.fingerprint);
                    found.addView(pcCard(pc, R.string.connect, () -> { if (paired) showPanel(pc, null); else showCode(pc); }), gap(8));
                }
            });
        });
    }

    private View pcCard(Pc pc, int action, Runnable go) { return row(pc.name, pc.address(), 0, action, true, go, null); }


    /** A computer, with its button at the right and, for one this phone remembers, the bin. */
    private View row(CharSequence name, CharSequence what, int dot, int action, boolean primary, Runnable go, Runnable forget) {
        LinearLayout c = card();
        c.setOrientation(LinearLayout.HORIZONTAL);
        c.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.addView(text(name, 17, TEXT, true));
        TextView about = text(what, 13, MUTED, false);
        if (dot != 0) {
            GradientDrawable g = box(dot, 0, 5);
            g.setBounds(0, 0, dp(9), dp(9));
            about.setCompoundDrawablesRelative(g, null, null, null);
            about.setCompoundDrawablePadding(dp(7));
        }
        words.addView(about);
        c.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        TextView b = button(action, primary, v -> go.run());
        if (!primary) b.setBackground(box(BG, LINE, 10));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.leftMargin = dp(12);
        c.addView(b, p);
        if (forget != null) {
            ImageView bin = new ImageView(this);
            bin.setImageResource(R.drawable.ic_trash);
            bin.setScaleType(ImageView.ScaleType.CENTER);
            bin.setContentDescription(getString(R.string.forget_pc, name));
            bin.setClickable(true);
            bin.setFocusable(true);
            bin.setOnClickListener(v -> forget.run());
            LinearLayout.LayoutParams q = new LinearLayout.LayoutParams(dp(48), dp(48));
            q.leftMargin = dp(4);
            c.addView(bin, q);
        }
        return c;
    }

    /** A PC with Phone Deck installed, off this phone. */
    private void forget(Pc pc) { Pc.call(prefs, LinkService.idOf(pc), ""); LinkService.leavePc(this, pc); Pc.forget(prefs, pc); Wake.forget(prefs, LinkService.idOf(pc)); }

    /** Before taking a PC off: what goes, what stays, and whether its own design goes too. */
    private void askForget(String name, boolean own, java.util.function.Consumer<Boolean> go) {
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.addView(text(getString(R.string.forget_help), 14, MUTED, false));
        android.widget.Switch design = new android.widget.Switch(this);
        if (own) {
            design.setText(R.string.forget_design);
            design.setTextColor(TEXT);
            design.setTextSize(15);
            design.setPadding(dp(14), dp(12), dp(12), dp(12));
            design.setBackground(box(BG, LINE, 12));
            body.addView(design, gap(14));
        }
        AlertDialog[] d = new AlertDialog[1];
        TextView no = button(R.string.cancel, false, v -> d[0].dismiss()), yes = button(R.string.forget_yes, true, v -> { d[0].dismiss(); go.accept(design.isChecked()); showFinder(); });
        yes.setBackground(box(0xFFD64545, 0, 10));
        popup(d, getString(R.string.forget_ask, name), body, no, yes);
    }

    /** One of the two large cards the app starts with. */
    private View door(int icon, int title, int help, boolean primary, View.OnClickListener go) {
        LinearLayout c = card();
        c.setPadding(dp(18), dp(18), dp(18), dp(18));
        c.setBackground(box(primary ? ACCENT : CARD, primary ? 0 : LINE, 18));
        ImageView i = new ImageView(this);
        i.setImageResource(icon);
        c.addView(i, new LinearLayout.LayoutParams(dp(30), dp(30)));
        c.addView(text(getString(title), 18, primary ? Color.WHITE : TEXT, true), gap(14));
        c.addView(text(getString(help), 13, primary ? 0xDDFFFFFF : MUTED, false), gap(2));
        c.setOnClickListener(go);
        c.setClickable(true);
        c.setFocusable(true);
        return c;
    }

    private void askAddress() {
        EditText input = new EditText(this);
        input.setHint(R.string.address_hint);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        FrameLayout wrap = new FrameLayout(this);
        wrap.setPadding(dp(22), dp(8), dp(22), 0);
        wrap.addView(input);
        AlertDialog d = new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(R.string.address_title).setView(wrap)
            .setPositiveButton(R.string.connect, null).setNegativeButton(R.string.cancel, null).create();
        d.setOnShowListener(x -> d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String s = input.getText().toString().trim().replaceFirst("^https?://", "").replaceFirst("/.*$", "");
            String host = s;
            int port = Finder.PORT;
            int colon = s.lastIndexOf(':');
            if (colon > 0 && s.indexOf(':') == colon) {
                host = s.substring(0, colon);
                try { port = Integer.parseInt(s.substring(colon + 1)); } catch (NumberFormatException e) { port = -1; }
            }
            if (host.isEmpty() || port < 1 || port > 65535) { input.setError(getString(R.string.address_bad)); return; }
            input.setError(null);
            d.getButton(AlertDialog.BUTTON_POSITIVE).setText(R.string.checking);
            String h = host;
            int p = port;
            work.execute(() -> {
                Pc pc = Finder.hello(h, p);
                main.post(() -> {
                    d.getButton(AlertDialog.BUTTON_POSITIVE).setText(R.string.connect);
                    if (pc == null) { input.setError(getString(R.string.address_bad)); return; }
                    d.dismiss();
                    showCode(pc);
                });
            });
        }));
        d.show();
        middle(d);
    }

    // ---- 2. Pair with the code ----

    private void showCode(Pc pc) {
        LinearLayout col = screen(this::showFinder);
        TextView backLink = text("←  " + pc.name, 15, MUTED, false);
        backLink.setPadding(0, dp(6), 0, dp(6));
        backLink.setOnClickListener(v -> showFinder());
        col.addView(backLink);
        col.addView(text(getString(R.string.code_title), 22, TEXT, true), gap(18));
        col.addView(text(getString(R.string.code_help), 14, MUTED, false), gap(6));

        EditText code = new EditText(this);
        code.setInputType(InputType.TYPE_CLASS_NUMBER);
        code.setFilters(new InputFilter[] { new InputFilter.LengthFilter(6) });
        code.setTextSize(30);
        code.setLetterSpacing(0.4f);
        code.setGravity(Gravity.CENTER);
        code.setTextColor(TEXT);
        code.setHint("000000");
        code.setHintTextColor(LINE);
        code.setBackground(box(CARD, ACCENT, 12));
        code.setPadding(dp(12), dp(14), dp(12), dp(14));
        col.addView(code, gap(18));

        LinearLayout print = card();
        print.addView(text(getString(R.string.fingerprint), 13, MUTED, false));
        TextView hex = text(pc.fingerprintText(), 12, TEXT, false);
        hex.setTypeface(Typeface.MONOSPACE);
        hex.setPadding(0, dp(6), 0, dp(6));
        print.addView(hex);
        print.addView(text(getString(R.string.fingerprint_help), 13, MUTED, false));
        col.addView(print, gap(16));

        TextView problem = text("", 14, DANGER, false);
        col.addView(problem, gap(10));
        Runnable go = () -> {
            String c = code.getText().toString();
            if (!c.matches("\\d{6}")) { problem.setText(R.string.code_short); return; }
            hideKeyboard(code);
            Pc.keep(prefs, pc);
            // The panel page pairs itself with the code after "#"; the code never travels in the address.
            showPanel(pc, c);
        };
        code.setOnEditorActionListener((v, id, e) -> { go.run(); return true; });
        col.addView(button(R.string.connect, true, v -> go.run()), gap(6));
        code.requestFocus();
        main.postDelayed(() -> getSystemService(InputMethodManager.class).showSoftInput(code, 0), 300);
    }

    private void hideKeyboard(View v) { getSystemService(InputMethodManager.class).hideSoftInputFromWindow(v.getWindowToken(), 0); }

    // ---- 2b. A PC without Phone Deck: the phone serves, the PC pastes a command ----

    private void showCommand() {
        LinearLayout col = screen(this::showFinder);
        TextView backLink = text("←  " + getString(R.string.app_name), 15, MUTED, false);
        backLink.setPadding(0, dp(6), 0, dp(6));
        backLink.setOnClickListener(v -> showFinder());
        col.addView(backLink);
        String me = Finder.ownAddress(this);
        if (me == null) { col.addView(text(getString(R.string.link_no_wifi), 15, DANGER, false), gap(12)); return; }
        try { link.start(); } catch (Exception e) { col.addView(text(getString(R.string.link_busy), 15, DANGER, false), gap(12)); return; }
        if (link.code().isEmpty()) link.newCode();
        LinkService.start(this);
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 1);

        // Lying down there is room for two columns: the command, and what to know about it.
        LinearLayout left = col, right = col;
        if (roomy()) {
            widen(col, 960);
            LinearLayout both = new LinearLayout(this);
            both.setGravity(Gravity.CENTER_VERTICAL);
            left = new LinearLayout(this);
            right = new LinearLayout(this);
            left.setOrientation(LinearLayout.VERTICAL);
            right.setOrientation(LinearLayout.VERTICAL);
            both.addView(left, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.35f));
            LinearLayout.LayoutParams r = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            r.leftMargin = dp(22);
            both.addView(right, r);
            col.addView(both, gap(4));
        }
        turned = this::showCommand;

        LinearLayout systems = new LinearLayout(this);
        systems.setBaselineAligned(false);
        left.addView(systems, gap(12));
        TextView title = text("", 20, TEXT, true), how = text("", 14, MUTED, false), cmd = text("", 18, 0xFF7BD88F, false);
        left.addView(title, gap(14));
        left.addView(how, gap(4));
        cmd.setTypeface(Typeface.MONOSPACE);
        cmd.setGravity(Gravity.CENTER);
        cmd.setTextIsSelectable(true);
        cmd.setPadding(dp(10), dp(16), dp(10), dp(16));
        cmd.setBackground(box(0xFF000000, LINE, 10));
        left.addView(cmd, gap(12));
        String[] ids = { "windows", "mac", "linux" }, names = { "Windows", "Mac", "Linux" };
        int[] icons = { R.drawable.ic_windows, R.drawable.ic_apple, R.drawable.ic_terminal };
        int[] titles = { R.string.link_title, R.string.link_title_mac, R.string.link_title_linux }, hows = { R.string.link_how, R.string.link_how_mac, R.string.link_how_linux };
        TextView[] tabs = new TextView[3];
        java.util.function.IntConsumer pick = n -> {
            prefs.edit().putString("linkSystem", ids[n]).apply();
            for (int i = 0; i < 3; i++) {
                tabs[i].setSelected(i == n);
                tabs[i].setBackground(box(i == n ? 0xFF24406A : CARD, i == n ? ACCENT : LINE, 10));
            }
            title.setText(titles[n]);
            how.setText(hows[n]);
            cmd.setText(command(me, link.code(), n > 0));
        };
        for (int i = 0; i < 3; i++) {
            int n = i;
            int letters = getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_PORTRAIT ? 13 : 15;
            TextView tab = tabs[i] = text(names[i], letters, TEXT, true);
            android.graphics.drawable.Drawable icon = getDrawable(icons[i]);
            icon.setBounds(0, 0, dp(20), dp(20));
            tab.setCompoundDrawablesRelative(icon, null, null, null);
            tab.setCompoundDrawablePadding(dp(7));
            tab.setGravity(Gravity.CENTER_VERTICAL);
            tab.setPadding(dp(9), dp(12), dp(9), dp(12));
            // Standing up they are narrow: "Windows" gets smaller before it breaks in two lines and out of its row.
            tab.setMaxLines(1);
            tab.setAutoSizeTextTypeUniformWithConfiguration(10, letters, 1, android.util.TypedValue.COMPLEX_UNIT_SP);
            tab.setClickable(true);
            tab.setFocusable(true);
            tab.setOnClickListener(v -> pick.accept(n));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(48), 1f);
            if (i > 0) p.leftMargin = dp(8);
            systems.addView(tab, p);
        }
        pick.accept(Math.max(0, java.util.Arrays.asList(ids).indexOf(prefs.getString("linkSystem", "windows"))));

        TextView copy = text(getString(R.string.link_copy), 14, ACCENT, false);
        copy.setGravity(Gravity.CENTER);
        copy.setPadding(0, dp(10), 0, dp(4));
        copy.setOnClickListener(v -> {
            getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Phone Deck", cmd.getText()));
            Toast.makeText(this, R.string.link_copied, Toast.LENGTH_SHORT).show();
        });
        left.addView(copy);

        TextView wait = text("", 14, MUTED, false);
        LinearLayout side = right;
        side.addView(wait, gap(12));
        main.removeCallbacks(tick);
        tick = new Runnable() {
            @Override public void run() {
                if (!col.isAttachedToWindow()) return;
                long left = link.codeUntil() - System.currentTimeMillis();
                if (left <= 0 || link.code().isEmpty()) {
                    wait.setText(R.string.link_expired);
                    side.addView(button(R.string.link_new_code, true, v -> showCommand()), side.indexOfChild(wait) + 1, gap(10));
                    return;
                }
                wait.setText(getString(R.string.link_waiting, String.format(java.util.Locale.ROOT, "%d:%02d", left / 60000, (left / 1000) % 60)));
                main.postDelayed(this, 1000);
            }
        };
        // When the app starts right here, this is not on screen yet.
        col.post(tick);

        LinearLayout note = card();
        note.addView(text(getString(R.string.link_nothing), 13, MUTED, false));
        side.addView(note, gap(12));
        LinearLayout warn = card();
        warn.addView(text(getString(R.string.link_warning), 13, 0xFFFAC775, false));
        side.addView(warn, gap(8));
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        // On a panel there is nothing to do here: `panelUrl` says one is open.
        if (turned != null && panelUrl == null) turned.run();
    }

    /** Follows the connections: opens the panel when a PC arrives and none is open, and says when the last one leaves. */
    private void linkChanged() {
        boolean fresh = link.arrivals() != arrivals;
        arrivals = link.arrivals();
        if (linked && link.state() != Link.State.CONNECTED) {
            // Disconnected from the list of PCs: it stays there, to choose another.
            if (picking && panelUrl != null && (shownId == null || link.knows(shownId))) { stranded = true; tellPcs(); return; }
            // Nothing to connect again when it was just deleted from here.
            if (shownId == null || link.knows(shownId)) showLinkEnded(); else showFinder();
            return;
        }
        if (fresh) {
            String now = link.latest();
            boolean asked = now.equals(called);
            if (asked) called = "";
            if (panelUrl == null || stranded) { link.view(now); showLinkedPanel(); offerKeep(now); return; }
            if (asked) { goTo(now); return; }
        }
        // The PC on screen was disconnected and another took its place.
        if (linked) look(link.viewing());
        tellPcs();
    }

    /** Which panel is open now. */
    private void look(String id) {
        shownId = id;
        watching = resumed ? id : null;
    }

    /** The page reads the list of PCs again, and changes to the one it should show. */
    private void tellPcs() { if (web != null && panelUrl != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-pc'))", null); }

    /** Opens the panel of one of the PCs. False if it is not there. */
    private boolean goTo(String id) {
        if (id == null) return false;
        if (id.startsWith("pc:")) {
            if (id.equals(shownId)) return true;
            for (Pc pc : Pc.all(prefs)) if (LinkService.idOf(pc).equals(id)) { showPanel(pc, null); return true; }
            return false;
        }
        if (!link.view(id)) return false;
        if (!linked) { showLinkedPanel(); return true; }
        look(id);
        tellPcs();
        return true;
    }

    /** Every PC the panel can change to: those connected by command, those with Phone Deck, and those that were here before. */
    private String pcs() {
        try {
            org.json.JSONArray list = new org.json.JSONArray();
            java.util.Set<String> ids = new java.util.HashSet<>(), names = new java.util.HashSet<>();
            for (Link.Seen s : link.seen()) {
                ids.add(s.id);
                if (s.on) names.add(s.name.toLowerCase(java.util.Locale.ROOT));
                list.put(new org.json.JSONObject().put("id", s.id).put("name", Pc.called(prefs, s.id, s.name)).put("system", s.system).put("wakes", !Wake.of(prefs, s.id).isEmpty()).put("waking", rousing.contains(s.id)).put("silent", silent.contains(s.id)).put("state", s.on ? "on" : "off").put("asks", s.asks).put("own", link.hasDesign(s.id)).put("kept", link.remembers(s.id)).put("ready", !s.on && link.ready(s.id)).put("calling", link.calling(s.id)));
            }
            for (Pc pc : Pc.all(prefs)) {
                String id = LinkService.idOf(pc);
                // The same PC may be connected both ways: the one in use is enough.
                if (!id.equals(shownId) && names.contains(pc.name.toLowerCase(java.util.Locale.ROOT))) continue;
                Watcher w = LinkService.watcher(id);
                list.put(new org.json.JSONObject().put("id", id).put("name", named(pc)).put("wakes", asleep.contains(pc.address())).put("waking", rousing.contains(id)).put("silent", silent.contains(id)).put("state", w == null ? "saved" : w.hears() ? "on" : "away").put("asks", w != null && w.asks()));
            }
            for (String[] l : link.linked()) if (ids.add(l[2])) list.put(new org.json.JSONObject().put("id", l[2]).put("name", Pc.called(prefs, l[2], l[0])).put("system", l[3]).put("wakes", !Wake.of(prefs, l[2]).isEmpty()).put("waking", rousing.contains(l[2])).put("silent", silent.contains(l[2])).put("state", "off").put("asks", false).put("own", link.hasDesign(l[2])).put("kept", link.remembers(l[2])).put("ready", link.ready(l[2])).put("calling", link.calling(l[2])));
            String code = link.code(), me = code.isEmpty() ? null : Finder.ownAddress(this);
            return new org.json.JSONObject().put("viewing", shownId == null ? "" : shownId).put("list", list)
                .put("command", me == null ? "" : command(me, code, false)).put("shell", me == null ? "" : command(me, code, true)).put("until", code.isEmpty() ? 0 : link.codeUntil()).toString();
        } catch (org.json.JSONException e) { return ""; }
    }

    private static String command(String me, String code, boolean shell) { return (shell ? "curl " : "irm ") + me + ":" + Link.SCRIPT_PORT + "/" + code + (shell ? "|sh" : "|iex"); }

    /** Gets ready for one more PC; "" or what is wrong. */
    private String addPc() {
        if (Finder.ownAddress(this) == null) return "wifi";
        try { link.start(); } catch (Exception e) { return "busy"; }
        if (link.code().isEmpty()) link.newCode();
        main.post(() -> LinkService.start(this));
        return "";
    }

    private void showLinkedPanel() {
        stranded = picking = false;
        searchRun++;
        main.removeCallbacks(tick);
        back = this::backOnPanel;
        menu = null;
        root.removeAllViews();
        showing = null;
        linked = true;
        link.closeAlone();
        prefs.edit().putString("lastMode", "command").apply();
        panelUrl = "http://127.0.0.1:" + Link.PANEL_PORT + "/";
        WebView w = webView();
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.loadUrl(panelUrl);
        fullScreen(true);
        applyScreenOptions();
        lockOnOpen();
        look(link.viewing());
    }

    /** The panel set up on this phone, without any PC: the same page, with invented readings. */
    private void showAlone() { showAlone(""); }
    private boolean showAlone(String query) {
        leavePanel();
        searchRun++;
        main.removeCallbacks(tick);
        try { link.openAlone(); } catch (Exception e) { Toast.makeText(this, R.string.link_busy, Toast.LENGTH_LONG).show(); return false; }
        back = this::backOnPanel;
        root.removeAllViews();
        shownId = Link.SAMPLE;
        panelUrl = "http://127.0.0.1:" + Link.PANEL_PORT + "/";
        WebView w = webView();
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.loadUrl(panelUrl + "?pc=" + Link.SAMPLE + query);
        fullScreen(true);
        applyScreenOptions();
        // No lock here, not even the one that comes by itself: there is no panel to protect.
        return true;
    }

    private void showLinkEnded() {
        LinearLayout col = screen(this::showFinder);
        col.setGravity(Gravity.CENTER_VERTICAL);
        col.addView(header());
        col.addView(text(getString(R.string.link_ended), 22, TEXT, true), gap(28));
        String[] gone = link.linked().isEmpty() ? null : link.linked().get(0);
        boolean kept = gone != null && link.remembers(gone[2]);
        col.addView(text(getString(kept ? R.string.link_ended_kept : R.string.link_ended_help), 15, MUTED, false), gap(8));
        TextView again = button(R.string.link_other, true, null);
        again.setOnClickListener(v -> { if (!kept) showCommand(); else if (callPc(gone[2], gone[0])) { again.setText(R.string.pc_calling); again.setAlpha(.6f); } });
        col.addView(again, gap(24));
        col.addView(button(R.string.change_pc, false, v -> showFinder()), gap(10));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!opens(intent) && link.state() == Link.State.CONNECTED && panelUrl == null) showLinkedPanel();
    }

    /** What a notification was about: its PC, and what to show there. False if it opened no panel. */
    private boolean opens(Intent i) {
        String pc = i == null ? null : i.getStringExtra("pc"), view = i == null ? null : i.getStringExtra("view"), id = i == null ? null : i.getStringExtra("id");
        if (pc == null) return false;
        i.removeExtra("pc");
        i.removeExtra("view");
        Watcher.touched(this, i);
        boolean about = view != null && id != null && view.matches("ask|session");
        try { opening = about ? new org.json.JSONObject().put("view", view).put("id", id).toString() : ""; } catch (org.json.JSONException e) { opening = ""; }
        if (!goTo(pc)) { opening = ""; return false; }
        if (about && web != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-open'))", null);
        return true;
    }

    /** Android 13 asks before an app may notify. */
    private void askNotices() {
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 1);
    }

    // ---- 3. The panel ----

    /** The first time something is going to ring, Android 13 and later ask whether this app may show notifications. */
    private void canRing(String clocks) {
        if (android.os.Build.VERSION.SDK_INT < 33 || clocks.contains("\"ringing\":[{") || !clocks.matches("(?s).*(\"on\":true|\"end\":\\d).*")) return;
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 0);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView webView() {
        if (web != null) return web;
        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // An alert may sound without the panel having been touched.
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " DeskPilotApp/0.1");
        // A panel, not a page: no pinching or double-tapping to zoom, and Android's text size is followed by the page itself.
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptCookie(true);
        // What a WebView cannot do by itself: dictation, the phone's clipboard and saving into Downloads.
        web.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void listen(String lang) { main.post(() -> dictate(lang)); }
            @android.webkit.JavascriptInterface
            public void copy(String text) { main.post(() -> clipboard().setPrimaryClip(android.content.ClipData.newPlainText("Phone Deck", text))); }
            @android.webkit.JavascriptInterface
            public String paste() {
                // Android lets the app in front read it; the bridge runs on its own thread, so ask the main one and wait.
                java.util.concurrent.FutureTask<String> read = new java.util.concurrent.FutureTask<>(() -> {
                    android.content.ClipData c = clipboard().getPrimaryClip();
                    if (c == null || c.getItemCount() == 0) return "";
                    CharSequence t = c.getItemAt(0).coerceToText(MainActivity.this);
                    return t == null ? "" : t.toString();
                });
                main.post(read);
                try { return read.get(3, java.util.concurrent.TimeUnit.SECONDS); } catch (Exception e) { return ""; }
            }
            @android.webkit.JavascriptInterface
            public String saveStart(String name) { return saveOpen(name); }
            @android.webkit.JavascriptInterface
            public boolean saveChunk(String id, String base64) { return saveWrite(id, base64); }
            @android.webkit.JavascriptInterface
            public String saveEnd(String id) { return saveClose(id); }
            @android.webkit.JavascriptInterface
            public String pictureStart(String name) { return pictureOpen(name); }
            @android.webkit.JavascriptInterface
            public String shareStart(String name) { return shareOpen(name); }
            @android.webkit.JavascriptInterface
            public boolean shareEnd(String id) { return shareClose(id); }
            // For a report of a problem: which phone this is, nothing about whose.
            @android.webkit.JavascriptInterface
            public String device() { return android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL + " · Android " + android.os.Build.VERSION.RELEASE; }
            @android.webkit.JavascriptInterface
            public void shareText(String text) {
                if (text.length() > 20_000) return;
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                main.post(() -> { try { startActivity(choose(send)); } catch (Exception ignored) { } });
            }
            @android.webkit.JavascriptInterface
            public void buzz() { Phone.buzz(MainActivity.this); }
            @android.webkit.JavascriptInterface
            public void tick() { Phone.tick(MainActivity.this); }
            @android.webkit.JavascriptInterface
            public void rest(boolean on) { main.post(() -> MainActivity.this.rest(on)); }
            @android.webkit.JavascriptInterface
            public boolean browse(String url) { return Phone.browse(MainActivity.this, url); }
            @android.webkit.JavascriptInterface
            public void lock(boolean on) { main.post(() -> pin(on)); }
            @android.webkit.JavascriptInterface
            public String albums() { return Phone.albums(MainActivity.this, () -> main.post(() -> askPhotos())); }
            @android.webkit.JavascriptInterface
            public String photosIn(String album) { return Phone.photos(MainActivity.this, album); }
            @android.webkit.JavascriptInterface
            public String place(double lat, double lon, String lang) { return Phone.place(MainActivity.this, lat, lon, lang); }
            @android.webkit.JavascriptInterface
            public void speak(String text, String lang) { main.post(() -> Phone.speak(MainActivity.this, text, lang)); }
            @android.webkit.JavascriptInterface
            public boolean openHome() { return Phone.openHome(MainActivity.this); }
            // The clock app: what it keeps, and who answers what rings.
            @android.webkit.JavascriptInterface
            public String clocks() { return Clock.read(MainActivity.this); }
            @android.webkit.JavascriptInterface
            public void keepClocks(String json) { if (json.length() < 200_000) { Clock.keep(MainActivity.this, json); main.post(() -> canRing(json)); } }
            @android.webkit.JavascriptInterface
            public void answerClock(String id, boolean more) { if (id.length() < 60) Clock.answer(MainActivity.this, id, more); }
            @android.webkit.JavascriptInterface
            public boolean locked() { return pinned(); }
            // For the notifications while the panel is not on screen: the next events and what was silenced.
            @android.webkit.JavascriptInterface
            public void upcoming(String events) { if (linked && events.length() < 200_000) prefs.edit().putString("upcoming", events).apply(); }
            @android.webkit.JavascriptInterface
            public void quiet(String until) { String id = shownId; if (id != null && until.length() < 20_000) prefs.edit().putString("quiet:" + id, until).apply(); }
            @android.webkit.JavascriptInterface
            public String opening() { String o = opening; opening = ""; return o; }
            // The list of PCs under the name of the one on screen.
            @android.webkit.JavascriptInterface
            public String pcs() { return MainActivity.this.pcs(); }
            @android.webkit.JavascriptInterface
            public void openPc(String id) { main.post(() -> goTo(id)); }
            @android.webkit.JavascriptInterface
            public String addPc() { return MainActivity.this.addPc(); }
            @android.webkit.JavascriptInterface
            public void callPc(String id, String name) { main.post(() -> MainActivity.this.callPc(id, name)); }
            @android.webkit.JavascriptInterface
            public void keepPc(String id) { main.post(() -> askKeep(id)); }
            // What each card of that list can do.
            @android.webkit.JavascriptInterface
            public void wakePc(String id) { main.post(() -> rouse(id)); }
            @android.webkit.JavascriptInterface
            public void joinPc(String id) { main.post(() -> { if (link.call(id)) await(id); else silent.add(id); }); }
            @android.webkit.JavascriptInterface
            public void stopPc(String id) { main.post(() -> leaveBe(id)); }
            @android.webkit.JavascriptInterface
            public void dropPc(String id) { main.post(() -> drop(id)); }
            @android.webkit.JavascriptInterface
            public void namePc(String id, String name) { if (id.length() < 80 && name.length() < 200) Pc.call(prefs, id, name); }
            @android.webkit.JavascriptInterface
            public void picking(boolean on) { main.post(() -> { if (on && !picking) findAsleep(Pc.all(prefs)); picking = on; if (!on && stranded && linked && link.state() != Link.State.CONNECTED) showFinder(); }); }
            @android.webkit.JavascriptInterface
            public void addEnd() { link.dropCode(); }
            @android.webkit.JavascriptInterface
            public void forgetPc(String id, boolean design) {
                if (!id.startsWith("pc:")) { link.forgetLinked(id, design); return; }
                for (Pc pc : Pc.all(prefs)) if (LinkService.idOf(pc).equals(id)) main.post(() -> { forget(pc); if (showing != null && showing.same(pc)) showFinder(); });
            }
            // The cards of the PC with Phone Deck on screen, to turn it on another day.
            @android.webkit.JavascriptInterface
            public void cards(String list) { Pc pc = showing; if (!linked && pc != null && list.length() < 500) try { Wake.keep(prefs, LinkService.idOf(pc), new org.json.JSONArray(list)); } catch (org.json.JSONException ignored) { } }
            // The options under the name of the PC.
            @android.webkit.JavascriptInterface
            public String options() { return MainActivity.this.options(); }
            @android.webkit.JavascriptInterface
            public void setOption(String key, String value) {
                boolean on = "true".equals(value);
                if (java.util.Arrays.asList("keepOn", "dim", "autoLock", "notices").contains(key)) { prefs.edit().putBoolean(key, on).apply(); main.post(() -> optionChanged(key, on)); }
                else if (key.equals("rotation") && java.util.Arrays.asList("auto", "landscape", "portrait").contains(value)) { prefs.edit().putString(key, value).apply(); main.post(() -> applyRotation()); }
            }
            @android.webkit.JavascriptInterface
            public void openSettings() { if (linked) main.post(() -> settingsOnPc()); }
            @android.webkit.JavascriptInterface
            public void leavePc() { if (linked) main.post(() -> link.disconnect(link.viewing())); }
            @android.webkit.JavascriptInterface
            public void quit() { main.post(() -> MainActivity.this.quit()); }
            @android.webkit.JavascriptInterface
            public void finder() { main.post(() -> showFinder()); }
            // The tutorial is over: where to go now. Somebody who already had the app goes back to where they were.
            @android.webkit.JavascriptInterface
            public void taught(String version) { if (version.matches("[0-9.]{1,20}")) prefs.edit().putString("taught", version).remove("teach").apply(); }
            @android.webkit.JavascriptInterface
            public void begin(String to) { main.post(() -> { if (to.equals("connect")) showCommand(); else if (to.equals("finder")) showFinder(); else MainActivity.this.begin(); }); }
            // A newer version of the app: which, when it was looked for, looking now, and its window. `own`: this page is the app's, not that of an installed Phone Deck.
            @android.webkit.JavascriptInterface
            public String updateState() {
                org.json.JSONObject u = Updates.newest(MainActivity.this, prefs);
                try { return new org.json.JSONObject().put("own", ("" + panelUrl).startsWith("http://127.0.0.1:" + Link.PANEL_PORT + "/")).put("version", u == null ? "" : Updates.said(u.optString("version"))).put("at", Updates.at(prefs)).toString(); }
                catch (org.json.JSONException e) { return ""; }
            }
            @android.webkit.JavascriptInterface
            public void lookUpdate() {
                work.execute(() -> {
                    boolean ok = Updates.look(prefs);
                    org.json.JSONObject u = Updates.newest(MainActivity.this, prefs);
                    // Who asked sees it there: no window comes up later about it.
                    if (ok && u != null) prefs.edit().putString("updateSeen", u.optString("version")).apply();
                    main.post(() -> { if (web != null) web.evaluateJavascript("dispatchEvent(new CustomEvent('phonedeck-looked',{detail:" + ok + "}));dispatchEvent(new Event('phonedeck-update'))", null); });
                });
            }
            @android.webkit.JavascriptInterface
            public void showUpdate() { main.post(() -> openUpdate()); }
        }, "PhoneDeckApp");
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (choosing != null) choosing.onReceiveValue(null);
                choosing = callback;
                String[] kinds = params.getAcceptTypes();
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(kinds != null && kinds.length == 1 && kinds[0].equals("image/*") ? "image/*" : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(Intent.createChooser(pick, null), CHOOSE); }
                catch (Exception e) { choosing = null; return false; }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            /** Its certificate is made by the PC itself, so it is trusted only if it is the one compared when pairing. */
            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                X509Certificate cert = error.getCertificate().getX509Certificate();
                String seen = null;
                try { seen = cert == null ? null : Finder.sha256(cert.getEncoded()); } catch (Exception ignored) { }
                if (showing != null && showing.fingerprint.equals(seen) && error.getUrl().startsWith(showing.url())) handler.proceed();
                else { handler.cancel(); if (showing != null) { LinkService.leavePc(MainActivity.this, showing); showProblem(showing, true); } }
            }

            /** Android closed the page, short of memory: it opens again, instead of the whole app closing with it. */
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                if (web == view) web = null;
                if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
                view.destroy();
                if (!isFinishing()) recreate();
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || panelUrl == null) return;
                if (linked) showLinkEnded();
                else if (showing != null) {
                    LinkService.leavePc(MainActivity.this, showing);
                    Toast.makeText(MainActivity.this, getString(R.string.pc_no_answer, showing.name), Toast.LENGTH_LONG).show();
                    showFinder();
                }
            }

            /** Links to anywhere else, like a pull request, open in the phone's browser. */
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                // A photo of this phone's gallery for the frame widget: /phone-photo/<id>?max=<pixels>, on any origin of the panel.
                Uri u = request.getUrl();
                String path = u.getPath();
                if (path == null || !path.startsWith("/phone-photo/")) return null;
                return Phone.photo(MainActivity.this, path.substring("/phone-photo/".length()), u.getQueryParameter("max"));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (panelUrl != null && u.toString().startsWith(panelUrl)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
                if (panelUrl != null && url.startsWith(panelUrl)) connected();
            }
        });
        return web;
    }

    private void showPanel(Pc pc, String code) {
        searchRun++;
        back = this::backOnPanel;
        menu = null;
        root.removeAllViews();
        showing = pc;
        panelUrl = pc.url();
        linked = false;
        link.closeAlone();
        Pc.keep(prefs, pc);
        prefs.edit().putString("lastMode", "pc").apply();
        WebView w = webView();
        root.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.loadUrl(pc.url() + (code == null ? "" : "#" + code));
        LinkService.watchPc(this);
        if (LinkService.wanted(this) && !prefs.getBoolean("askedNotices", false)) { prefs.edit().putBoolean("askedNotices", true).apply(); askNotices(); }
        connecting(pc);
        // The page pairs itself a moment after loading; its cookie is written to disk soon after, so the next start opens straight away.
        if (code != null) for (long wait : new long[] { 3000, 8000 }) main.postDelayed(() -> CookieManager.getInstance().flush(), wait);
        fullScreen(true);
        applyScreenOptions();
        lockOnOpen();
        look(LinkService.idOf(pc));
        if (!prefs.getBoolean("hinted", false)) {
            Toast.makeText(this, R.string.menu_hint, Toast.LENGTH_LONG).show();
            prefs.edit().putBoolean("hinted", true).apply();
        }
    }

    /** Over the panel while it loads: which PC, and a way out. If the PC does not answer soon, the finder takes over. */
    private View cover;
    private int loadRun;

    private void connecting(Pc pc) {
        int run = ++loadRun;
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        c.setBackgroundColor(BG);
        c.setPadding(dp(28), 0, dp(28), 0);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_gauge);
        c.addView(logo, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView title = text(getString(R.string.connecting_to, named(pc)), 18, TEXT, true);
        title.setGravity(Gravity.CENTER);
        c.addView(title, gap(14));
        TextView sub = text(getString(R.string.last_pc), 14, MUTED, false);
        sub.setGravity(Gravity.CENTER);
        c.addView(sub, gap(4));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(22);
        c.addView(button(R.string.change_pc, false, v -> showFinder()), lp);
        cover = c;
        root.addView(c, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        main.postDelayed(() -> {
            if (run != loadRun || cover == null || showing != pc) return;
            LinkService.leavePc(this, pc);
            Toast.makeText(this, getString(R.string.pc_no_answer, pc.name), Toast.LENGTH_LONG).show();
            showFinder();
        }, 9000);
    }

    private void connected() {
        View c = cover;
        cover = null;
        loadRun++;
        if (c != null) c.animate().alpha(0f).setDuration(250).withEndAction(() -> root.removeView(c)).start();
    }

    private void leavePanel() {
        cover = null;
        loadRun++;
        if (panelUrl == null && menu == null) return;
        look(null);
        stranded = picking = false;
        rousing.clear();
        showing = null;
        panelUrl = null;
        if (pinned()) pin(false);           // only the panel has the lock that undoes it
        linked = false;
        link.closeAlone();
        menu = null;
        if (web != null) web.loadUrl("about:blank");
        fullScreen(false);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        main.removeCallbacks(dim);
        brightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE);
    }

    private void showProblem(Pc pc, boolean certificate) {
        LinearLayout col = screen(this::showFinder);
        col.setGravity(Gravity.CENTER_VERTICAL);
        col.addView(header());
        col.addView(text(getString(certificate ? R.string.cert_changed : R.string.not_found), 22, TEXT, true), gap(28));
        col.addView(text(getString(certificate ? R.string.cert_changed_help : R.string.not_found_help), 15, MUTED, false), gap(8));
        if (certificate) {
            col.addView(button(R.string.pair_again, true, v -> { Pc.forget(prefs, pc); showFinder(); }), gap(24));
        } else {
            col.addView(button(R.string.retry, true, v -> showPanel(pc, null)), gap(24));
        }
        col.addView(button(R.string.change_pc, false, v -> showFinder()), gap(10));
    }

    private boolean wantFull;

    /** The panel takes the whole screen: no status bar and no Android buttons; a swipe from an edge shows them for a moment. */
    private void fullScreen(boolean on) {
        wantFull = on;
        getWindow().setDecorFitsSystemWindows(!on);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.layoutInDisplayCutoutMode = on ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
        getWindow().setAttributes(lp);
        // Asked again once the window is on screen: before that, some phones ignore it.
        root.post(() -> {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (wantFull) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus && wantFull) fullScreen(true);
    }

    // ---- 4. The app's own options ----

    /** The options as the app draws them: for a page that has none of its own (an older PC) or did not load. The panel's are under the name of the PC. */
    private void openMenu() {
        if (menu != null || panelUrl == null) return;
        // Without a PC there is nothing to choose here: Back leaves.
        if (!linked && showing == null) { showFinder(); return; }
        FrameLayout shade = new FrameLayout(this);
        shade.setBackgroundColor(0x99000000);
        shade.setOnClickListener(v -> closeMenu());
        LinearLayout sheet = card();
        sheet.setBackground(box(BG, LINE, 18));
        sheet.setClickable(true);
        sheet.setPadding(dp(20), dp(18), dp(20), dp(18));
        sheet.addView(text(getString(R.string.menu_title), 18, TEXT, true));
        sheet.addView(text(linked ? link.pcName() + " · " + getString(R.string.link_by_command) : showing.name + " · " + showing.address(), 13, MUTED, false));
        sheet.addView(option(R.string.keep_on, R.string.keep_on_help, "keepOn"), gap(14));
        sheet.addView(option(R.string.dim, R.string.dim_help, "dim"), gap(8));
        sheet.addView(option(R.string.auto_lock, R.string.auto_lock_help, "autoLock"), gap(8));
        sheet.addView(option(R.string.notices, R.string.notices_help, "notices"), gap(8));

        sheet.addView(text(getString(R.string.rotate), 15, TEXT, false), gap(14));
        LinearLayout rotations = new LinearLayout(this);
        String current = prefs.getString("rotation", "auto");
        String[] keys = { "auto", "landscape", "portrait" };
        int[] names = { R.string.rot_auto, R.string.rot_land, R.string.rot_port };
        for (int i = 0; i < keys.length; i++) {
            String key = keys[i];
            TextView b = button(names[i], key.equals(current), v -> { prefs.edit().putString("rotation", key).apply(); applyRotation(); closeMenu(); openMenu(); });
            b.setTextSize(14);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            if (i > 0) lp.leftMargin = dp(6);
            rotations.addView(b, lp);
        }
        sheet.addView(rotations, gap(8));
        if (linked) {
            sheet.addView(button(R.string.link_settings, false, v -> {
                closeMenu();
                settingsOnPc();
            }), gap(16));
            sheet.addView(button(R.string.link_disconnect, false, v -> { closeMenu(); link.disconnect(link.viewing()); }), gap(8));
        }
        sheet.addView(button(R.string.guide_again, false, v -> { closeMenu(); if (web != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-guide'))", null); }), gap(linked ? 8 : 16));
        sheet.addView(button(R.string.change_pc, false, v -> showFinder()), gap(8));
        sheet.addView(button(R.string.close, true, v -> closeMenu()), gap(8));

        ScrollView scroll = new ScrollView(this);
        scroll.addView(sheet);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels - dp(24), dp(460)), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL | Gravity.TOP);
        lp.topMargin = dp(16);
        shade.addView(scroll, lp);
        root.addView(shade, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        menu = shade;
        back = this::closeMenu;
    }

    private void closeMenu() {
        if (menu == null) return;
        root.removeView(menu);
        menu = null;
        back = this::backOnPanel;
    }

    private void optionChanged(String key, boolean on) {
        applyScreenOptions();
        if (on && key.equals("notices")) { askNotices(); if (showing != null) LinkService.watchPc(this); }
    }

    private String options() {
        try {
            return new org.json.JSONObject().put("keepOn", prefs.getBoolean("keepOn", true)).put("dim", prefs.getBoolean("dim", true)).put("autoLock", prefs.getBoolean("autoLock", false))
                .put("notices", prefs.getBoolean("notices", true)).put("rotation", prefs.getString("rotation", "auto")).put("linked", linked).toString();
        } catch (org.json.JSONException e) { return ""; }
    }

    private void settingsOnPc() {
        work.execute(() -> { boolean ok = link.openSettings(); main.post(() -> Toast.makeText(this, ok ? R.string.link_settings_opened : R.string.link_settings_failed, Toast.LENGTH_LONG).show()); });
    }

    private View option(int label, int help, String key) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(14), dp(10), dp(10), dp(10));
        row.setBackground(box(CARD, 0, 12));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.addView(text(getString(label), 15, TEXT, false));
        words.addView(text(getString(help), 12, MUTED, false));
        row.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Switch toggle = new Switch(this);
        toggle.setChecked(prefs.getBoolean(key, !"autoLock".equals(key)));
        toggle.setOnCheckedChangeListener((v, on) -> { prefs.edit().putBoolean(key, on).apply(); optionChanged(key, on); });
        row.addView(toggle);
        row.setOnClickListener(v -> toggle.toggle());
        return row;
    }

    /** Locks the screen as the panel opens, if chosen; not again on coming back, so an unlock lasts. */
    private void lockOnOpen() {
        if (!prefs.getBoolean("autoLock", false)) return;
        lockWhenDrawn(web, 60);
    }

    /** Never before the panel shows its own lock: without it there would be no way out. */
    private void lockWhenDrawn(WebView page, int tries) {
        main.postDelayed(() -> {
            if (page == null || page != web || panelUrl == null || isDestroyed() || pinned() || tries == 0) return;
            hasLock(page, there -> { if (there && hasWindowFocus()) { if (page == web && panelUrl != null && !pinned()) pin(true); } else lockWhenDrawn(page, tries - 1); });
        }, 1500);
    }

    /** Whether the page shows the lock that undoes the pinning. A page that doesn't answer has none. */
    private void hasLock(WebView page, java.util.function.Consumer<Boolean> then) {
        final boolean[] told = { false };
        java.util.function.Consumer<Boolean> once = there -> { if (!told[0]) { told[0] = true; then.accept(there); } };
        main.postDelayed(() -> once.accept(false), 1500);
        page.evaluateJavascript("!!document.querySelector('header button.lock')", r -> once.accept("true".equals(r)));
    }

    private void applyRotation() {
        String r = prefs.getString("rotation", "auto");
        setRequestedOrientation("landscape".equals(r) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            : "portrait".equals(r) ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
    }

    private void applyScreenOptions() {
        if (panelUrl == null) return;
        if (prefs.getBoolean("keepOn", true)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        touched();
    }

    /** Any touch brings the brightness back and starts the wait for dimming again. */
    /** Back closes what is open over the panel; with nothing open, the app's options. */
    private void backOnPanel() {
        if (web == null) { openMenu(); return; }
        web.evaluateJavascript("(()=>{if(!document.querySelector('[aria-modal=true]'))return dispatchEvent(new Event('phonedeck-menu',{cancelable:true}))?0:1;dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return 1})()", done -> { if (!"1".equals(done) && web != null && panelUrl != null) openMenu(); });
    }

    private android.net.wifi.WifiManager.WifiLock lively;
    /** While the panel is seen the Wi-Fi does not doze between two messages: dozing, some phones answer late or lose them. */
    @SuppressWarnings("deprecation")
    private void awake(boolean on) {
        try {
            if (lively == null) {
                android.net.wifi.WifiManager wifi = getApplicationContext().getSystemService(android.net.wifi.WifiManager.class);
                lively = wifi.createWifiLock(android.os.Build.VERSION.SDK_INT >= 34 ? android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY : android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "phonedeck:panel");
                lively.setReferenceCounted(false);
            }
            if (on) lively.acquire(); else lively.release();
        } catch (Exception ignored) { }
    }

    private void touched() {
        resting = false;
        main.removeCallbacks(dim);
        brightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE);
        if (panelUrl != null && prefs.getBoolean("dim", true) && prefs.getBoolean("keepOn", true)) main.postDelayed(dim, DIM_AFTER);
    }

    private void brightness(float level) {
        WindowManager.LayoutParams a = getWindow().getAttributes();
        if (a.screenBrightness == level) return;
        a.screenBrightness = level;
        getWindow().setAttributes(a);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        if (panelUrl != null && e.getActionMasked() == MotionEvent.ACTION_DOWN) touched();
        return super.dispatchTouchEvent(e);
    }

    private static final int DICTATION = 41, CHOOSE = 42;
    private android.webkit.ValueCallback<Uri[]> choosing;
    private final java.util.Map<String, Object[]> saving = new java.util.concurrent.ConcurrentHashMap<>();

    private android.content.ClipboardManager clipboard() { return (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE); }

    /** A new file in Downloads; its id for the chunks, or "" when it could not be made. */
    private String saveOpen(String name) {
        try {
            String clean = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
            if (clean.isEmpty() || clean.length() > 150) clean = "archivo-" + System.currentTimeMillis();
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.Downloads.DISPLAY_NAME, clean);
            v.put(android.provider.MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return "";
            java.io.OutputStream out = getContentResolver().openOutputStream(uri);
            String id = Long.toHexString(System.nanoTime());
            saving.put(id, new Object[] { uri, out, clean });
            return id;
        } catch (Exception e) { return ""; }
    }

    private static String clean(String name) {
        String c = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        return c.isEmpty() || c.length() > 150 ? "captura-" + System.currentTimeMillis() + ".jpg" : c;
    }

    /** A screenshot goes with the phone's pictures, in an album of its own. */
    private String pictureOpen(String name) {
        try {
            String c = clean(name);
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, c);
            v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            v.put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Phone Deck");
            v.put(android.provider.MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) return "";
            String id = Long.toHexString(System.nanoTime());
            saving.put(id, new Object[] { uri, getContentResolver().openOutputStream(uri), c, "Pictures/Phone Deck/" });
            return id;
        } catch (Exception e) { return ""; }
    }

    /** What is being shared waits in the app's own cache, where only the chosen app may read it; the next one replaces it. */
    private String shareOpen(String name) {
        try {
            java.io.File dir = ShareFiles.folder(this);
            java.io.File[] old = dir.listFiles();
            if (old != null) for (java.io.File f : old) f.delete();
            String c = clean(name), id = Long.toHexString(System.nanoTime());
            saving.put(id, new Object[] { null, new java.io.FileOutputStream(new java.io.File(dir, c)), c });
            return id;
        } catch (Exception e) { return ""; }
    }

    /** Every app that takes it, except this one: it comes from here. */
    private Intent choose(Intent send) {
        return Intent.createChooser(send, null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new android.content.ComponentName[] { new android.content.ComponentName(this, SendActivity.class) });
    }

    private boolean shareClose(String id) {
        Object[] s = saving.remove(id);
        if (s == null) return false;
        try { ((java.io.OutputStream) s[1]).close(); } catch (Exception e) { return false; }
        Uri uri = ShareFiles.uri((String) s[2]);
        Intent send = new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(android.content.ClipData.newRawUri("", uri));
        main.post(() -> { try { startActivity(choose(send)); } catch (Exception ignored) { } });
        return true;
    }

    private boolean saveWrite(String id, String base64) {
        Object[] s = saving.get(id);
        if (s == null) return false;
        try { ((java.io.OutputStream) s[1]).write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)); return true; }
        catch (Exception e) {
            saving.remove(id);
            try { ((java.io.OutputStream) s[1]).close(); } catch (Exception ignored) { }
            if (s[0] != null) getContentResolver().delete((Uri) s[0], null, null);
            return false;
        }
    }

    /** Where the file ended up, for showing; "" if it failed. */
    private String saveClose(String id) {
        Object[] s = saving.remove(id);
        if (s == null || s[0] == null) return "";
        try {
            ((java.io.OutputStream) s[1]).close();
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.Downloads.IS_PENDING, 0);
            getContentResolver().update((Uri) s[0], v, null, null);
            return (s.length > 3 ? s[3] : "Download/") + "" + s[2];
        } catch (Exception e) { return ""; }
    }

    private void dictate(String lang) {
        Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, getString(R.string.dictate_prompt));
        if (lang != null && lang.matches("[A-Za-z]{2,3}(-[A-Za-z]{2,4})?")) i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, lang);
        try { startActivityForResult(i, DICTATION); }
        catch (Exception e) { heard(""); android.widget.Toast.makeText(this, R.string.dictate_missing, android.widget.Toast.LENGTH_LONG).show(); }
    }

    /** Hands the words to the page; an empty answer only stops its "listening". */
    private void heard(String words) {
        if (web != null) web.evaluateJavascript("dispatchEvent(new CustomEvent('dictation',{detail:" + org.json.JSONObject.quote(words) + "}))", null);
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == CHOOSE) {
            Uri[] picked = null;
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    picked = new Uri[data.getClipData().getItemCount()];
                    for (int i = 0; i < picked.length; i++) picked[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) picked = new Uri[] { data.getData() };
            }
            if (choosing != null) choosing.onReceiveValue(picked);
            choosing = null;
            return;
        }
        if (request != DICTATION) return;
        java.util.ArrayList<String> said = result == RESULT_OK && data != null ? data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS) : null;
        heard(said != null && !said.isEmpty() ? said.get(0) : "");
    }

    /** The photos permission, asked when the frame widget wants an album; the page tries again once it's given. */
    private void askPhotos() {
        String need = android.os.Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE;
        if (checkSelfPermission(need) != android.content.pm.PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { need }, PHOTOS);
    }
    private static final int PHOTOS = 7;

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        if (request == PHOTOS && web != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-photos'))", null);
    }

    // ---- The screen lock: Android's app pinning. No notification shade, no home or recent apps, until it is undone ----
    private boolean pinned() {
        android.app.ActivityManager am = getSystemService(android.app.ActivityManager.class);
        return am != null && am.getLockTaskModeState() != android.app.ActivityManager.LOCK_TASK_MODE_NONE;
    }

    /** Pins or unpins, then tells the page how it went (Android may ask first, or have pinning turned off). */
    private void pin(boolean on) {
        try { if (on) startLockTask(); else stopLockTask(); } catch (Exception ignored) { }
        // Android answers a moment later (after its own question, the first time): ask then, a few times.
        // While its question is up this window has no focus: that time doesn't count, however long the answer takes.
        final int[] tries = { 0 };
        Runnable check = new Runnable() {
            @Override public void run() {
                if (isDestroyed()) return;
                boolean now = pinned();
                if (now != on && (!hasWindowFocus() || ++tries[0] < 8)) { main.postDelayed(this, 500); return; }
                if (web != null) web.evaluateJavascript("dispatchEvent(new CustomEvent('phonedeck-lock',{detail:{on:" + now + ",asked:" + on + "}}))", null);
            }
        };
        main.postDelayed(check, 400);
    }

    /** Back presses in a row while locked, and when the last one was. */
    private int backs;
    private long backAt;

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (pinned()) {                     // locked: Back only tells how to leave, unless the panel isn't there to unlock it
            if (web == null || panelUrl == null) { pin(false); return; }
            // Three in a row are no accident: a way out for phones where Android's own gesture doesn't work.
            long at = android.os.SystemClock.uptimeMillis();
            backs = at - backAt < 3000 ? backs + 1 : 1;
            backAt = at;
            if (backs >= 3) { backs = 0; pin(false); return; }
            hasLock(web, there -> { if (!there) pin(false); else Toast.makeText(this, R.string.lock_hold, Toast.LENGTH_SHORT).show(); });
            return;
        }
        if (back != null) back.run();
        else super.onBackPressed();
    }

    @Override
    protected void onStart() { super.onStart(); Clock.changed = () -> main.post(() -> { if (web != null) web.evaluateJavascript("dispatchEvent(new Event('phonedeck-clock'))", null); rang(); }); Clock.changed.run(); /* what rang meanwhile */ work.execute(() -> link.front(true)); lookForUpdate(); }

    @Override
    protected void onStop() { super.onStop(); Clock.changed = null; quiet(); main.removeCallbacks(updateTick); link.front(false); }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.onResume(); web.resumeTimers(); }
        if (panelUrl != null) { fullScreen(true); applyScreenOptions(); }
        resumed = true;
        awake(true);
        look(shownId);
        tellPcs();
    }

    @Override
    protected void onPause() {
        resumed = false;
        awake(false);
        watching = null;
        // Nobody sees the panel: it stops asking the PC for readings.
        if (web != null) { web.onPause(); web.pauseTimers(); }
        CookieManager.getInstance().flush();
        main.removeCallbacks(dim);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        link.unlisten(linkWatch);
        main.removeCallbacks(tick);
        work.shutdownNow();
        if (web != null) web.destroy();
        link.closeAlone();
        super.onDestroy();
    }
}
