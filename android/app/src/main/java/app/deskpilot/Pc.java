package app.deskpilot;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** A computer running Phone Deck. The fingerprint is the SHA-256 of its certificate, in lowercase hex. */
final class Pc {
    final String name;
    final String host;
    final int port;
    final String fingerprint;

    Pc(String name, String host, int port, String fingerprint) {
        this.name = name;
        this.host = host;
        this.port = port;
        this.fingerprint = fingerprint;
    }

    String address() { return host.contains(":") ? "[" + host + "]:" + port : host + ":" + port; }

    String url() { return "https://" + address() + "/"; }

    boolean same(Pc other) { return other != null && host.equals(other.host) && port == other.port; }

    /** As the PC's settings show it: AB:CD:… */
    String fingerprintText() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < fingerprint.length(); i += 2) {
            if (i > 0) b.append(i % 16 == 0 ? "\n" : ":");
            b.append(fingerprint.substring(i, i + 2).toUpperCase());
        }
        return b.toString();
    }

    private JSONObject json() throws JSONException {
        return new JSONObject().put("name", name).put("host", host).put("port", port).put("fingerprint", fingerprint);
    }

    private static Pc from(JSONObject o) throws JSONException {
        return new Pc(o.getString("name"), o.getString("host"), o.getInt("port"), o.getString("fingerprint"));
    }

    // ---- Kept on the phone: the PCs it has paired with, and the one it opens ----

    static List<Pc> all(SharedPreferences prefs) {
        List<Pc> list = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs.getString("pcs", "[]"));
            for (int i = 0; i < a.length(); i++) list.add(from(a.getJSONObject(i)));
        } catch (JSONException ignored) { /* a damaged list starts again empty */ }
        return list;
    }

    static Pc current(SharedPreferences prefs) {
        String key = prefs.getString("current", "");
        for (Pc pc : all(prefs)) if (pc.address().equals(key)) return pc;
        return null;
    }

    static void keep(SharedPreferences prefs, Pc pc) {
        JSONArray a = new JSONArray();
        try {
            a.put(pc.json());
            for (Pc other : all(prefs)) if (!other.same(pc)) a.put(other.json());
        } catch (JSONException ignored) { }
        prefs.edit().putString("pcs", a.toString()).putString("current", pc.address()).apply();
    }

    // ---- The names given to the PCs on this phone; on the PCs themselves nothing changes ----

    private static JSONObject names(SharedPreferences prefs) { try { return new JSONObject(prefs.getString("pcNames", "{}")); } catch (JSONException e) { return new JSONObject(); } }

    static String called(SharedPreferences prefs, String id, String name) { String own = names(prefs).optString(id); return own.isEmpty() ? name : own; }

    /** An empty one gives it back its own. */
    static synchronized void call(SharedPreferences prefs, String id, String name) {
        String clean = name.replaceAll("\\p{Cntrl}", " ").trim();
        if (clean.length() > 24) clean = clean.substring(0, 24).trim();
        try { prefs.edit().putString("pcNames", names(prefs).put(id, clean.isEmpty() ? null : clean).toString()).apply(); } catch (JSONException ignored) { }
    }

    static void forget(SharedPreferences prefs, Pc pc) {
        JSONArray a = new JSONArray();
        try {
            for (Pc other : all(prefs)) if (!other.same(pc)) a.put(other.json());
        } catch (JSONException ignored) { }
        SharedPreferences.Editor e = prefs.edit().putString("pcs", a.toString());
        // Taking another one off the list does not change which one opens by itself.
        if (pc.address().equals(prefs.getString("current", ""))) e.remove("current");
        e.apply();
    }
}
