package app.deskpilot;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * "Share › Phone Deck" in any app: sends its photos and files to the computer that is chosen, or at once when only one is
 * connected. A text goes to that computer's clipboard, and always waits for a tap: any app could open this by itself.
 */
public class SendActivity extends Activity {
    private static final int CARD = 0xFF1A1D24, TILE = 0xFF242833, LINE = 0xFF343947, TEXT = 0xFFE8EAF0, MUTED = 0xFF959BAB, ACCENT = 0xFF5B8CFF, OK = 0xFF3ECF8E, DANGER = 0xFFFF6B6B;
    private static final int PIECE = 1_000_000, MOST = 200;

    /** A computer that answers now, by command or with Phone Deck installed. */
    private static final class Target {
        final String id, name, system, base, fingerprint;
        Target(String id, String name, String system, String base, String fingerprint) { this.id = id; this.name = name; this.system = system; this.base = base; this.fingerprint = fingerprint; }
        HttpURLConnection open(String path) throws Exception { return Watcher.connect(base, id, fingerprint, path); }
    }

    private static final class Cancelled extends IOException { }

    private final List<Uri> files = new ArrayList<>();
    private String text = "", kind = "";
    private LinearLayout column, body;
    private volatile boolean closed, sending;
    private volatile HttpURLConnection busy;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        read(getIntent());
        if (files.isEmpty() && text.isEmpty() || getSystemService(KeyguardManager.class).isKeyguardLocked()) { finish(); return; }
        frame();
        say(getString(R.string.send_looking), MUTED);
        new Thread(() -> { List<Target> all = targets(); runOnUiThread(() -> { if (!closed) choose(all); }); }, "send").start();
    }

    @Override
    protected void onDestroy() {
        closed = true;
        HttpURLConnection c = busy;
        // Closing waits for the network: never on the main thread.
        if (c != null) new Thread(c::disconnect).start();
        super.onDestroy();
    }

    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); size(); }

    private void read(Intent i) {
        String action = i.getAction();
        kind = i.getType() == null ? "" : i.getType();
        try {
            List<Uri> given = new ArrayList<>();
            if (Intent.ACTION_SEND_MULTIPLE.equals(action)) { List<Uri> all = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (all != null) given.addAll(all); }
            else if (Intent.ACTION_SEND.equals(action)) { Uri one = i.getParcelableExtra(Intent.EXTRA_STREAM); if (one != null) given.add(one); }
            // Only what the other app lends: never a path, which would be read with this app's own permissions.
            for (Uri u : given) if (u != null && "content".equals(u.getScheme()) && files.size() < MOST) files.add(u);
            CharSequence t = files.isEmpty() ? i.getCharSequenceExtra(Intent.EXTRA_TEXT) : null;
            if (t != null && t.length() <= 20_000) text = t.toString().trim();
        } catch (RuntimeException ignored) { /* something that is not what it says */ }
    }

    // ---- Which computers there are ----

    private List<Target> targets() {
        List<Target> all = Collections.synchronizedList(new ArrayList<>());
        List<String> names = new ArrayList<>();
        SharedPreferences prefs = getSharedPreferences("deskpilot", MODE_PRIVATE);
        for (Link.Seen s : Link.get(this).seen()) if (s.on) {
            names.add(s.name.toLowerCase(Locale.ROOT));
            all.add(new Target(s.id, Pc.called(prefs, s.id, s.name), s.system, "http://127.0.0.1:" + Link.PANEL_PORT, null));
        }
        List<Thread> asking = new ArrayList<>();
        // The same PC may be connected both ways: once is enough.
        for (Pc pc : Pc.all(prefs)) if (!names.contains(pc.name.toLowerCase(Locale.ROOT))) {
            Target t = new Target("", Pc.called(prefs, LinkService.idOf(pc), pc.name), "", "https://" + pc.address(), pc.fingerprint);
            Thread ask = new Thread(() -> {
                try {
                    HttpURLConnection c = t.open("/api/files");
                    c.setConnectTimeout(2500);
                    c.setReadTimeout(4000);
                    if (c.getResponseCode() == 200) all.add(t);
                    c.disconnect();
                } catch (Exception ignored) { /* off, or away */ }
            }, "send-ask");
            ask.start();
            asking.add(ask);
        }
        long until = System.currentTimeMillis() + 6000;
        for (Thread t : asking) try { t.join(Math.max(1, until - System.currentTimeMillis())); } catch (InterruptedException e) { break; }
        synchronized (all) { return new ArrayList<>(all); }
    }

    private void choose(List<Target> all) {
        if (all.isEmpty()) {
            say(getString(R.string.send_none), MUTED);
            body.addView(button(getString(R.string.send_open), v -> { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); }), gap(12));
            return;
        }
        if (all.size() == 1 && !files.isEmpty()) { send(all.get(0)); return; }
        body.removeAllViews();
        LinearLayout row = new LinearLayout(this);
        for (Target t : all) {
            LinearLayout tile = new LinearLayout(this);
            tile.setOrientation(LinearLayout.VERTICAL);
            tile.setGravity(Gravity.CENTER);
            tile.setPadding(dp(14), dp(14), dp(14), dp(12));
            tile.setMinimumWidth(dp(132));
            tile.setBackground(box(TILE, LINE, 14));
            ImageView icon = new ImageView(this);
            icon.setImageResource(t.system.equals("windows") ? R.drawable.ic_windows : t.system.equals("mac") ? R.drawable.ic_apple : t.system.equals("linux") ? R.drawable.ic_terminal : R.drawable.ic_pc);
            icon.setColorFilter(ACCENT);
            tile.addView(icon, new LinearLayout.LayoutParams(dp(30), dp(30)));
            TextView name = label(t.name, 15, TEXT, true);
            name.setSingleLine();
            name.setEllipsize(TextUtils.TruncateAt.END);
            name.setMaxWidth(dp(180));
            LinearLayout.LayoutParams under = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            under.topMargin = dp(8);
            tile.addView(name, under);
            tile.setFocusable(true);
            tile.setContentDescription(t.name);
            tile.setOnClickListener(v -> send(t));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (row.getChildCount() > 0) p.leftMargin = dp(10);
            row.addView(tile, p);
        }
        HorizontalScrollView slide = new HorizontalScrollView(this);
        slide.setHorizontalScrollBarEnabled(false);
        slide.addView(row);
        body.addView(slide);
    }

    // ---- Sending ----

    private void send(Target to) {
        if (sending) return;
        sending = true;
        // A touch beside the window does not stop what is going; its X does.
        setFinishOnTouchOutside(false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        body.removeAllViews();
        TextView line = label(getString(R.string.send_going, to.name), 15, TEXT, false);
        ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setIndeterminate(true);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        body.addView(line);
        body.addView(bar, gap(10));
        new Thread(() -> {
            int sent = 0;
            boolean stopped = false;
            if (files.isEmpty()) { if (copy(to)) sent = 1; }
            else {
                String[] names = new String[files.size()];
                long[] sizes = new long[files.size()];
                long total = 0;
                for (int i = 0; i < names.length; i++) { look(i, names, sizes); if (sizes[i] < 0 || total < 0) total = -1; else total += sizes[i]; }
                long before = 0;
                for (int i = 0; i < names.length && !closed; i++) {
                    final int n = i;
                    final long start = before, all = total;
                    if (names.length > 1) runOnUiThread(() -> line.setText(getString(R.string.send_going_n, to.name, n + 1, names.length)));
                    try {
                        put(to, files.get(i), names[i], done -> {
                            // With a size missing, each file counts the same.
                            double part = all > 0 ? (double) (start + done) / all : sizes[n] > 0 ? (n + (double) done / sizes[n]) / names.length : (double) n / names.length;
                            runOnUiThread(() -> { bar.setIndeterminate(false); bar.setProgress((int) Math.min(1000, part * 1000)); });
                        });
                        sent++;
                    } catch (Cancelled e) { stopped = true; break; }
                    catch (Exception e) { /* the others may still arrive */ }
                    before += Math.max(0, sizes[i]);
                }
            }
            final int ok = sent;
            if (!stopped) runOnUiThread(() -> { if (!closed) ended(to, ok); });
        }, "send").start();
    }

    private void ended(Target to, int ok) {
        sending = false;
        setFinishOnTouchOutside(true);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        int all = Math.max(1, files.size());
        if (ok == all) {
            say("✓ " + getString(files.isEmpty() ? R.string.send_copied : R.string.send_done, to.name), OK);
            column.postDelayed(this::finish, 2200);
            return;
        }
        say(ok == 0 ? getString(R.string.send_failed, to.name) : getString(R.string.send_some, ok, all, to.name), DANGER);
        if (ok == 0) body.addView(button(getString(R.string.retry), v -> send(to)), gap(12));
    }

    private interface Progress { void at(long done); }

    /** In pieces, as the panel sends its files. */
    private void put(Target to, Uri uri, String name, Progress progress) throws Exception {
        String id = UUID.randomUUID().toString(), called = java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20");
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("no file");
            byte[] now = piece(in);
            for (long at = 0; ; ) {
                byte[] next = now.length < PIECE ? new byte[0] : piece(in);
                boolean last = next.length == 0;
                if (closed) throw new Cancelled();
                if (post(to, "/api/files/part?id=" + id + "&name=" + called + "&at=" + at + "&last=" + (last ? 1 : 0), "application/octet-stream", now) == null) throw new IOException("not taken");
                at += now.length;
                progress.at(at);
                if (last) return;
                now = next;
            }
        }
    }

    private static byte[] piece(InputStream in) throws IOException {
        byte[] b = new byte[PIECE];
        int n = 0;
        for (int r; n < b.length && (r = in.read(b, n, b.length - n)) > 0; ) n += r;
        return n == b.length ? b : Arrays.copyOf(b, n);
    }

    private boolean copy(Target to) {
        try {
            JSONObject r = post(to, "/api/clipboard", "application/json", new JSONObject().put("text", text).toString().getBytes(StandardCharsets.UTF_8));
            return r != null && r.optBoolean("ok");
        } catch (Exception e) { return false; }
    }

    /** What it answers; null when it was not taken. */
    private JSONObject post(Target to, String path, String type, byte[] data) throws Exception {
        HttpURLConnection c = to.open(path);
        busy = c;
        try {
            c.setRequestMethod("POST");
            c.setReadTimeout(70_000);
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(data.length);
            c.setRequestProperty("Content-Type", type);
            c.setRequestProperty("Origin", to.base);
            try (OutputStream out = c.getOutputStream()) { out.write(data); }
            if (c.getResponseCode() != 200) return null;
            return new JSONObject(Watcher.text(c.getInputStream()));
        } catch (Exception e) {
            if (closed) throw new Cancelled();
            throw e;
        } finally { busy = null; }
    }

    private void look(int i, String[] names, long[] sizes) {
        Uri uri = files.get(i);
        sizes[i] = -1;
        String name = null;
        try (Cursor c = getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), s = c.getColumnIndex(OpenableColumns.SIZE);
                if (n >= 0) name = c.getString(n);
                if (s >= 0 && !c.isNull(s)) sizes[i] = c.getLong(s);
            }
        } catch (RuntimeException ignored) { /* it does not say */ }
        if (name == null || name.trim().isEmpty()) {
            String type = null;
            try { type = getContentResolver().getType(uri); } catch (RuntimeException ignored) { }
            String ending = type == null ? null : android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
            name = "Phone Deck " + (i + 1) + (ending == null ? "" : "." + ending);
        }
        // The name comes from another app: nothing in it may point to another folder.
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim().replaceAll("^\\.+|[. ]+$", "");
        if (name.length() > 150) { int dot = name.lastIndexOf('.'); String end = dot > name.length() - 12 && dot > 0 ? name.substring(dot) : ""; name = name.substring(0, 150 - end.length()) + end; }
        names[i] = name.isEmpty() ? "Phone Deck " + (i + 1) : name;
    }

    // ---- The window ----

    private String heading() {
        if (files.isEmpty()) return getString(R.string.send_text);
        int n = files.size();
        if (kind.startsWith("image/")) return getResources().getQuantityString(R.plurals.send_photos, n, n);
        if (kind.startsWith("video/")) return getResources().getQuantityString(R.plurals.send_videos, n, n);
        return getResources().getQuantityString(R.plurals.send_files, n, n);
    }

    private void frame() {
        column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(dp(20), dp(12), dp(12), dp(20));
        column.setBackground(box(CARD, LINE, 20));
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout who = new LinearLayout(this);
        who.setOrientation(LinearLayout.VERTICAL);
        who.addView(label(heading(), 18, TEXT, true));
        who.addView(label(getString(R.string.send_with), 13, MUTED, false));
        head.addView(who, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        ImageView x = new ImageView(this);
        x.setImageResource(R.drawable.ic_close);
        x.setColorFilter(TEXT);
        x.setPadding(dp(11), dp(11), dp(11), dp(11));
        x.setBackground(box(0x26E8EAF0, 0, 22));
        x.setContentDescription(getString(R.string.send_close));
        x.setFocusable(true);
        x.setOnClickListener(v -> finish());
        head.addView(x, new LinearLayout.LayoutParams(dp(44), dp(44)));
        column.addView(head);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams p = gap(14);
        p.rightMargin = dp(8);
        column.addView(body, p);
        setContentView(column);
        size();
    }

    private void size() {
        int width = getResources().getDisplayMetrics().widthPixels;
        getWindow().setLayout(Math.min(dp(480), width - dp(24)), ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private void say(String line, int color) {
        body.removeAllViews();
        body.addView(label(line, 15, color, false));
    }

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }

    private TextView label(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    private TextView button(String s, View.OnClickListener click) {
        TextView b = label(s, 16, Color.WHITE, true);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(16), dp(12), dp(16), dp(12));
        b.setBackground(box(ACCENT, 0, 24));
        b.setFocusable(true);
        b.setOnClickListener(click);
        return b;
    }

    private GradientDrawable box(int fill, int stroke, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(radius));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    private LinearLayout.LayoutParams gap(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }
}
