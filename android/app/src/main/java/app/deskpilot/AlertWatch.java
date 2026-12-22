package app.deskpilot;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** shared/alerts.ts AlertWatch, for when nobody is looking at the panel. Both must say the same: change them together. */
final class AlertWatch {
    static final class Alert {
        String key, kind, text = "", ref = "", ask = "", join = "";
        long since, ends;
        double value;
        int limit;
        boolean back;
        /** The permission, question or plan as Claude sent it. */
        JSONObject about;
    }

    private static final long HOLD = 60_000, PASSING = 20_000;
    private static final double GB = 1024d * 1024 * 1024;
    private final Map<String, Long> above = new HashMap<>();
    private final Map<String, Alert> on = new LinkedHashMap<>();
    private final Set<String> files = new LinkedHashSet<>(), joined = new HashSet<>();
    private final Map<String, String> states = new HashMap<>();
    private final Map<String, Double> used = new HashMap<>();
    private Boolean online;
    private boolean first = true;
    private long last, now;
    private List<Alert> fresh;
    private JSONObject rules;

    static boolean isOn(JSONObject r) { return r != null && (r.optBoolean("banner") || r.optBoolean("vibrate") || r.optBoolean("sound")); }
    private boolean isOn(String kind) { return isOn(rules.optJSONObject(kind)); }
    private int limit(String kind) { return rules.optJSONObject(kind).optInt("limit"); }

    Map<String, Alert> on() { return on; }

    /** Takes a reading and returns the alerts that began with it. */
    List<Alert> read(JSONObject s, JSONObject alerts, JSONObject ai, JSONArray events) {
        now = s.optLong("t");
        rules = alerts;
        fresh = new ArrayList<>();
        if (now - last > 15_000) above.clear();
        last = now;

        JSONObject gpu = s.optJSONObject("gpu"), cpu = s.optJSONObject("cpu"), mem = s.optJSONObject("mem");
        high("gpuTemp", number(gpu, "temp"), 3);
        high("cpuTemp", number(cpu, "temp"), 3);
        high("mem", mem == null || mem.optDouble("total", 0) <= 0 ? null : 100 * mem.optDouble("used") / mem.optDouble("total"), 3);
        disks(s.optJSONArray("disks"));
        JSONObject watch = s.optJSONObject("watch");
        net(watch);
        downloads(watch);
        first = false;
        meetings(events, s.optJSONObject("call") != null);
        if (ai != null) claude(ai);
        on.values().removeIf((a) -> a.ends > 0 && now >= a.ends);
        return fresh;
    }

    private static Double number(JSONObject o, String key) { return o == null || o.isNull(key) || Double.isNaN(o.optDouble(key)) ? null : o.optDouble(key); }

    private Alert start(String key, String kind, double value, int limit, String text) {
        Alert a = new Alert();
        a.key = key; a.kind = kind; a.value = value; a.limit = limit; a.text = text; a.since = now;
        on.put(key, a);
        fresh.add(a);
        return a;
    }

    private void level(String key, String kind, Double value, boolean bad, boolean over, long hold, String text) {
        Alert was = on.get(key);
        if (value == null || !isOn(kind) || (was != null ? over : !bad)) { above.remove(key); on.remove(key); return; }
        if (was != null) { was.value = value; was.limit = limit(kind); return; }
        long since = above.getOrDefault(key, now);
        above.put(key, since);
        if (now - since >= hold) start(key, kind, value, limit(kind), text);
    }
    private void high(String kind, Double v, int slack) {
        int l = isOn(kind) ? limit(kind) : 0;
        level(kind, kind, v, v != null && v >= l, v != null && v < l - slack, HOLD, "");
    }

    private void disks(JSONArray list) {
        Set<String> here = new HashSet<>();
        int l = isOn("disk") ? limit("disk") : 0;
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject d = list.optJSONObject(i);
            if (d == null) continue;
            String name = d.optString("name"), key = "disk:" + name;
            here.add(key);
            // A drive smaller than the limit would always be "almost full".
            Double free = d.optDouble("total") > l * GB ? (d.optDouble("total") - d.optDouble("used")) / GB : null;
            level(key, "disk", free, free != null && free < l, free != null && free > l + 1, 0, name);
        }
        on.keySet().removeIf((k) -> k.startsWith("disk:") && !here.contains(k));
    }

    private void net(JSONObject watch) {
        Boolean up = !isOn("net") || watch == null || watch.isNull("online") ? null : (Boolean) watch.optBoolean("online");
        if (up == null) { online = null; on.remove("net"); return; }
        if (up.equals(online)) return;
        boolean known = online != null;
        online = up;
        if (!known) return;
        Alert a = start("net", "net", 0, 0, "");
        a.back = up;
        if (up) a.ends = now + PASSING;
    }

    private void downloads(JSONObject watch) {
        JSONArray list = watch == null ? null : watch.optJSONArray("files");
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject f = list.optJSONObject(i);
            if (f == null || !files.add(f.optLong("at") + ":" + f.optString("name"))) continue;
            // What had finished before is not news.
            if (!first && isOn("download")) start("file:" + f.optLong("at") + ":" + f.optString("name"), "download", f.optDouble("size"), 0, f.optString("name")).ends = now + PASSING;
        }
        while (files.size() > 200) files.remove(files.iterator().next());
    }

    private void meetings(JSONArray events, boolean call) {
        Set<String> soon = new HashSet<>();
        for (int i = 0; isOn("meeting") && events != null && i < events.length(); i++) {
            JSONObject e = events.optJSONObject(i);
            if (e == null || e.optBoolean("allDay")) continue;
            long at = e.optLong("start");
            if (at - now > limit("meeting") * 60_000L || now >= at + 2 * 60_000 || now >= e.optLong("end")) continue;
            String key = "meet:" + e.optString("id") + ":" + at;
            if (call) joined.add(key);
            if (joined.contains(key)) continue;
            soon.add(key);
            double left = Math.max(0, Math.ceil((at - now) / 60_000d));
            Alert was = on.get(key);
            if (was != null) { was.value = left; continue; }
            Alert a = start(key, "meeting", left, limit("meeting"), e.optString("title"));
            if (e.optBoolean("join")) { a.join = e.optString("id"); a.about = e; }
        }
        on.keySet().removeIf((k) -> k.startsWith("meet:") && !soon.contains(k));
    }

    private void claude(JSONObject ai) {
        JSONArray sessions = list(ai, "sessions"), permissions = list(ai, "permissions");
        Set<String> asking = new HashSet<>(), told = new HashSet<>();
        if (isOn("aiAsk")) {
            for (int i = 0; i < permissions.length(); i++) {
                JSONObject p = permissions.optJSONObject(i);
                String session = p.optString("session");
                Alert a = ask(asking, "ask:" + p.optString("id"), p.optString("project"), session);
                if (a != null) { a.about = p; a.ask = p.has("questions") ? "question" : p.has("plan") ? "plan" : "permission"; }
                if (!session.isEmpty()) told.add(session);
            }
            for (int i = 0; i < sessions.length(); i++) {
                JSONObject x = sessions.optJSONObject(i);
                if ("waiting".equals(x.optString("state")) && !told.contains(x.optString("id"))) ask(asking, "wait:" + x.optString("id") + ":" + x.optLong("since"), x.optString("project"), x.optString("id"));
            }
        }
        on.keySet().removeIf((k) -> (k.startsWith("ask:") || k.startsWith("wait:")) && !asking.contains(k));

        Set<String> here = new HashSet<>();
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject x = sessions.optJSONObject(i);
            String id = x.optString("id"), state = x.optString("state"), was = states.put(id, state);
            here.add(id);
            if (state.equals("done") && was != null && !was.equals("done") && isOn("aiDone")) {
                Alert a = start("done:" + id, "aiDone", 0, 0, x.optString("project"));
                a.ref = id;
                a.ends = now + 60_000;
            }
            if (!state.equals("done")) on.remove("done:" + id);
        }
        states.keySet().retainAll(here);

        JSONObject about = ai.optJSONObject("on"), claude = ai.optJSONObject("claude");
        if (about != null && about.optBoolean("claude") && claude == null) return;
        JSONArray quotas = claude == null ? new JSONArray() : list(claude, "quotas");
        Set<String> limits = new HashSet<>();
        for (int i = 0; i < quotas.length(); i++) {
            JSONObject q = quotas.optJSONObject(i);
            String label = q.optString("label"), key = "limit:" + label;
            double percent = q.optDouble("percent");
            limits.add(key);
            Double was = used.put(label, percent);
            if (isOn("aiLimit") && percent >= limit("aiLimit")) {
                Alert a = on.get(key);
                if (a != null) a.value = percent; else start(key, "aiLimit", percent, limit("aiLimit"), label);
            } else on.remove(key);
            if (was != null && was >= 50 && percent < was - 20 && isOn("aiReset")) {
                Alert a = start("reset:" + label, "aiReset", percent, 0, label);
                a.back = true;
                a.ends = now + 5 * 60_000;
            }
        }
        on.keySet().removeIf((k) -> k.startsWith("limit:") && !limits.contains(k));
    }

    private Alert ask(Set<String> asking, String key, String text, String ref) {
        asking.add(key);
        if (on.containsKey(key)) return null;
        Alert a = start(key, "aiAsk", 0, 0, text);
        a.ref = ref;
        return a;
    }

    private static JSONArray list(JSONObject o, String key) { JSONArray a = o.optJSONArray(key); return a == null ? new JSONArray() : a; }
}
