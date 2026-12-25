package app.deskpilot;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.IntPredicate;

import javax.net.ssl.HttpsURLConnection;

/**
 * Newer versions of this app: every six hours it asks GitHub, which learns only that someone looked. The file is downloaded only when it is asked for,
 * has to be the very one that was published and signed like this app, and it is Android who installs it, after asking.
 */
final class Updates {
    static final String PAGE = "https://github.com/monty0512/phone-deck/releases/latest";
    private static final String API = "https://api.github.com/repos/monty0512/phone-deck/releases/latest", FILES = "https://github.com/monty0512/phone-deck/releases/download/";
    private static final long EVERY = 6 * 3600_000L, RETRY = 3600_000L, MOST = 100_000_000L;
    private static volatile long tried;

    private Updates() { }

    /** As in shared/update.ts: 1.10.0 is newer than 1.9.2, and something that is not a version never is. */
    static boolean newer(String a, String b) {
        int[] x = parts(a), y = parts(b);
        if (x == null || y == null) return false;
        for (int i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] > y[i];
        return false;
    }
    private static int[] parts(String v) {
        if (!v.matches("v?\\d{1,6}\\.\\d{1,6}(\\.\\d{1,6})?")) return null;
        String[] p = v.replace("v", "").split("\\.");
        return new int[] { Integer.parseInt(p[0]), Integer.parseInt(p[1]), p.length > 2 ? Integer.parseInt(p[2]) : 0 };
    }
    static String mine(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return "0.0"; }
    }
    /** How a version is said: 0.6.0 is 0.6. */
    static String said(String v) { return v.matches("\\d+\\.\\d+\\.0") ? v.substring(0, v.length() - 2) : v; }

    private static boolean wanted(SharedPreferences prefs) {
        try { return new JSONObject(prefs.getString("settings", "{}")).optBoolean("updates", true); } catch (JSONException e) { return true; }
    }
    private static JSONObject kept(SharedPreferences prefs) {
        try { return new JSONObject(prefs.getString("update", "{}")); } catch (JSONException e) { return new JSONObject(); }
    }
    /** The newer version there is: {version, url, size, sha, es, en}; null if this is the last one, or if it was asked not to tell. */
    static JSONObject waiting(Context c, SharedPreferences prefs) {
        return wanted(prefs) ? newest(c, prefs) : null;
    }
    /** The same, for who asks by hand: also when it was asked not to tell. */
    static JSONObject newest(Context c, SharedPreferences prefs) {
        JSONObject k = kept(prefs);
        return newer(k.optString("version"), mine(c)) ? k : null;
    }
    /** When GitHub last answered; 0 if it never did. */
    static long at(SharedPreferences prefs) { return kept(prefs).optLong("at"); }

    /** Looks, every six hours; after a failure, once an hour. Never on the main thread. */
    static void check(Context c, SharedPreferences prefs) {
        long now = System.currentTimeMillis();
        if (!wanted(prefs) || Math.abs(now - kept(prefs).optLong("at")) < EVERY || Math.abs(now - tried) < RETRY) return;
        look(prefs);
    }
    /** Looks right now: whether GitHub answered. Never on the main thread. */
    static boolean look(SharedPreferences prefs) {
        long now = tried = System.currentTimeMillis();
        try {
            HttpsURLConnection h = open(API);
            try {
                if (h.getResponseCode() != 200) return false;
                JSONObject r = read(new String(all(h.getInputStream(), 2_000_000), StandardCharsets.UTF_8));
                if (r == null) return false;
                prefs.edit().putString("update", r.put("at", now).toString()).apply();
                return true;
            } finally { h.disconnect(); }
        } catch (IOException | JSONException e) { return false; /* without internet it waits */ }
    }

    /** What matters of GitHub's answer; null if it is not about a version that is out. */
    static JSONObject read(String answer) throws JSONException {
        JSONObject a = new JSONObject(answer);
        String v = a.optString("tag_name").replaceFirst("^v", "");
        if (parts(v) == null || a.optBoolean("draft") || a.optBoolean("prerelease")) return null;
        String body = a.optString("body");
        JSONObject r = new JSONObject().put("version", v).put("es", news(body, "Novedades")).put("en", news(body, "What's new"));
        JSONArray files = a.optJSONArray("assets");
        for (int i = 0; files != null && i < files.length(); i++) {
            JSONObject f = files.getJSONObject(i);
            String url = f.optString("browser_download_url"), sha = f.optString("digest");
            if (f.optString("name").endsWith(".apk") && url.startsWith(FILES) && sha.matches("sha256:[0-9a-f]{64}")) r.put("url", url).put("size", f.optLong("size")).put("sha", sha.substring(7));
        }
        return r;
    }

    /** The titles of what is new, from the list under that heading: "- **Title:** text". */
    private static JSONArray news(String body, String heading) {
        JSONArray out = new JSONArray();
        boolean in = false;
        for (String line : body.split("\r?\n")) {
            if (line.startsWith("## ")) in = line.substring(3).trim().replace('\u2019', '\'').equalsIgnoreCase(heading);
            else if (in && line.matches("[-*] .+") && out.length() < 12) {
                String t = line.substring(2).trim();
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\*\\*(.+?)\\*\\*").matcher(t);
                t = (m.find() ? m.group(1) : t).replaceAll("[*`]|[:.,]$", "").trim();
                if (!t.isEmpty()) out.put(t.length() > 120 ? t.substring(0, 119) + "…" : t);
            }
        }
        return out;
    }

    /** Downloads it. `going` hears how much of it there is, from 0 to 100, and stops it by answering false. */
    static File download(Context c, JSONObject u, IntPredicate going) throws Exception {
        long size = u.optLong("size");
        String url = u.optString("url"), sha = u.optString("sha");
        if (!url.startsWith(FILES) || size <= 0 || size > MOST) throw new IOException("file");
        File to = new File(ShareFiles.folder(c), "PhoneDeck.apk");
        HttpsURLConnection h = open(url);
        try (OutputStream out = new FileOutputStream(to)) {
            if (h.getResponseCode() != 200) throw new IOException("answer " + h.getResponseCode());
            MessageDigest sum = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[32_768];
            long got = 0;
            int said = -1;
            try (InputStream in = h.getInputStream()) {
                for (int n; (n = in.read(b)) > 0; ) {
                    got += n;
                    if (got > size) throw new IOException("size");
                    sum.update(b, 0, n);
                    out.write(b, 0, n);
                    int part = (int) (got * 100 / size);
                    if (part != said && !going.test(said = part)) throw new InterruptedException();
                }
            }
            StringBuilder is = new StringBuilder();
            for (byte x : sum.digest()) is.append(String.format(Locale.ROOT, "%02x", x));
            if (got != size || !is.toString().equals(sha)) throw new IOException("sum");
        } catch (Exception e) { to.delete(); throw e; }
        finally { h.disconnect(); }
        if (!ours(c, to)) { to.delete(); throw new IOException("not ours"); }
        return to;
    }

    /** The same app, newer, and signed by the same hand. Android checks it again. */
    private static boolean ours(Context c, File apk) throws PackageManager.NameNotFoundException {
        PackageManager m = c.getPackageManager();
        PackageInfo is = m.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNING_CERTIFICATES), me = m.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
        return is != null && is.packageName.equals(me.packageName) && is.getLongVersionCode() > me.getLongVersionCode() && (is.signingInfo == null || signers(is).equals(signers(me)));
    }
    private static List<Signature> signers(PackageInfo p) { return p.signingInfo == null ? new ArrayList<>() : Arrays.asList(p.signingInfo.getApkContentsSigners()); }

    /** Android's own screen takes it from here: the first time it also asks whether this app may bring others. */
    static void install(Context c, File apk) throws ActivityNotFoundException {
        c.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(ShareFiles.uri(apk.getName()), ShareFiles.APK).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    private static HttpsURLConnection open(String url) throws IOException {
        HttpsURLConnection h = (HttpsURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(10_000);
        h.setReadTimeout(20_000);
        h.setRequestProperty("User-Agent", "PhoneDeck");
        return h;
    }
    private static byte[] all(InputStream in, int most) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16_384];
        for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > most) throw new IOException("big"); }
        return out.toByteArray();
    }
}
