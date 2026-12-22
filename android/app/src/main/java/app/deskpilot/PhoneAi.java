package app.deskpilot;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.TimeZone;

import javax.net.ssl.HttpsURLConnection;

/**
 * The AI widgets for a PC connected by command, the same as an installed Phone Deck shows them.
 * GitHub and Copilot are asked by the phone, with a token kept on the phone.
 * Claude Code's and Codex's limits are read on the PC by its PowerShell window, where those accounts are.
 * What Claude Code does for the panel (agent/crew.cs) comes ready made from that same window.
 */
final class PhoneAi {
    interface Pc { JSONObject ask(JSONObject order, long timeout) throws Exception; }

    private static final long HOUR = 3_600_000L, DAY = 24 * HOUR;
    private final SharedPreferences prefs;
    private final Pc pc;
    private final Runnable changed;
    private JSONObject claude, codex, copilot, github;
    private JSONArray codexSessions = new JSONArray();
    private long claudeAt, codexAt, githubAt, copilotAt;
    private String last = "";
    private volatile boolean claudeBusy;
    /** What the PC last said of the conversation, tasks, sessions and permissions; null while Claude has not been used. */
    private JSONObject crew;
    /** A Mac or a Linux PC: Claude can be read there, not used from the panel. */
    volatile boolean unix;

    PhoneAi(SharedPreferences prefs, Pc pc, Runnable changed) { this.prefs = prefs; this.pc = pc; this.changed = changed; }

    // ---- Settings ----

    JSONObject settings() {
        try {
            String saved = prefs.getString("ai", null);
            if (saved != null) {
                JSONObject s = new JSONObject(saved);
                // Saved before the panel could use Claude Code.
                if (!s.has("chat")) s.put("chat", true).put("tasks", false).put("answers", true);
                return s;
            }
            return new JSONObject().put("claude", false).put("codex", true).put("answers", true).put("chat", true).put("tasks", false).put("github", false).put("githubToken", "").put("copilotCredits", 0);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    /** What the settings page sees: whether there is a token, never the token. */
    JSONObject form() throws Exception {
        JSONObject s = settings();
        return new JSONObject().put("claude", s.optBoolean("claude")).put("codex", s.optBoolean("codex")).put("answers", s.optBoolean("answers")).put("chat", s.optBoolean("chat")).put("tasks", s.optBoolean("tasks"))
            .put("github", s.optBoolean("github")).put("copilotCredits", s.optInt("copilotCredits")).put("hasToken", !s.optString("githubToken").isEmpty()).put("hooks", crew != null && crew.optBoolean("hooks"));
    }

    /** Applies the change if every field is known and valid; otherwise returns the bad key. */
    synchronized String change(JSONObject patch) throws Exception {
        JSONObject s = settings();
        for (java.util.Iterator<String> k = patch.keys(); k.hasNext(); ) {
            String key = k.next();
            Object v = patch.get(key);
            boolean ok;
            switch (key) {
                case "claude": case "codex": case "github": case "answers": case "chat": case "tasks": ok = v instanceof Boolean; break;
                case "githubToken": ok = v instanceof String && ((String) v).matches("[\\w-]{0,300}"); break;
                case "copilotCredits": ok = v instanceof Integer && (Integer) v >= 0 && (Integer) v <= 1_000_000; break;
                default: ok = false;
            }
            if (!ok) return key;
        }
        for (java.util.Iterator<String> k = patch.keys(); k.hasNext(); ) { String key = k.next(); s.put(key, patch.get(key)); }
        prefs.edit().putString("ai", s.toString()).apply();
        claude = codex = copilot = github = null;
        claudeAt = codexAt = githubAt = copilotAt = 0;
        tell();
        return null;
    }

    // ---- What the panel shows ----

    synchronized JSONObject state() throws Exception {
        JSONObject s = settings();
        boolean copilotOn = s.optBoolean("github") && s.optInt("copilotCredits") > 0;
        JSONArray sessions = new JSONArray(), theirs = crew == null ? null : crew.optJSONArray("sessions");
        // Asking first, then working, then finished; the latest first.
        for (String kind : new String[] { "waiting", "working", "done" }) for (int i = 0; theirs != null && i < theirs.length(); i++) if (kind.equals(theirs.getJSONObject(i).optString("state")) && sessions.length() < 8) sessions.put(theirs.get(i));
        if (s.optBoolean("codex")) for (int i = 0; i < codexSessions.length() && sessions.length() < 8; i++) sessions.put(codexSessions.get(i));
        JSONObject out = new JSONObject()
            .put("claude", s.optBoolean("claude") && claude != null ? claude : JSONObject.NULL)
            .put("codex", s.optBoolean("codex") && codex != null ? codex : JSONObject.NULL)
            .put("copilot", copilotOn && copilot != null ? copilot : JSONObject.NULL)
            .put("github", s.optBoolean("github") && github != null ? github : JSONObject.NULL)
            .put("on", new JSONObject().put("claude", s.optBoolean("claude")).put("codex", s.optBoolean("codex")).put("copilot", copilotOn).put("github", s.optBoolean("github")).put("chat", s.optBoolean("chat")).put("tasks", s.optBoolean("tasks")))
            .put("chat", s.optBoolean("chat") && crew != null ? crew.get("chat") : JSONObject.NULL).put("hooks", crew != null && crew.optBoolean("hooks"))
            .put("sessions", sessions).put("permissions", s.optBoolean("answers") || s.optBoolean("tasks") ? asked(s) : new JSONArray());
        // The panel tells it is not there by its absence.
        if (unix) out.remove("chat");
        return out;
    }

    /** The questions this panel may answer: a task's own, and those of the PC's sessions when that is on. */
    private JSONArray asked(JSONObject s) throws Exception {
        JSONArray out = new JSONArray(), all = crew == null ? null : crew.optJSONArray("permissions");
        for (int i = 0; all != null && i < all.length(); i++) if (s.optBoolean(all.getJSONObject(i).optString("id").startsWith("own-") ? "tasks" : "answers")) out.put(all.get(i));
        return out;
    }

    /** News from the PC, or null when it left. */
    void crew(String json) {
        try { synchronized (this) { crew = json == null ? null : new JSONObject(json); } } catch (Exception e) { return; }
        tell();
    }
    /** Whether Claude waits for an answer that can be given here. */
    synchronized boolean asks() { try { return asked(settings()).length() > 0; } catch (Exception e) { return false; } }
    synchronized boolean usedCrew() { return crew != null; }
    /** Said at once, before the PC's next news. */
    synchronized void hooked(boolean on) throws Exception { if (crew == null) crew = new JSONObject().put("chat", JSONObject.NULL); crew.put("hooks", on); }

    private void tell() {
        try {
            String now = state().toString();
            synchronized (this) { if (now.equals(last)) return; last = now; }
            changed.run();
        } catch (Exception ignored) { }
    }

    /** One round of reading, every few seconds while a PC is connected. Each source keeps its own pace. */
    void tick() {
        JSONObject s = settings();
        long now = System.currentTimeMillis();
        try {
            if (s.optBoolean("codex") && now >= codexAt) {
                codexAt = now + 15_000;
                JSONObject r = pc.ask(new JSONObject().put("do", "codex"), 20_000);
                if (r != null) readCodex(r, now);
            }
            if (s.optBoolean("github") && now >= githubAt) {
                githubAt = now + 60_000;
                JSONObject g = readGitHub(s.optString("githubToken"));
                synchronized (this) { github = g; }
            }
            if (copilotWanted(s) && now >= copilotAt) {
                copilotAt = now + 10 * 60_000;
                JSONObject c = readCopilot(s.optString("githubToken"), github.optString("login"), s.optInt("copilotCredits"));
                synchronized (this) { copilot = c; }
            }
            // It can take a minute, so it does not hold back the others.
            if (s.optBoolean("claude") && now >= claudeAt && !claudeBusy) {
                claudeAt = now + 5 * 60_000;
                claudeBusy = true;
                new Thread(() -> {
                    try {
                        JSONObject r = pc.ask(new JSONObject().put("do", "claude"), 90_000);
                        JSONObject c = r == null ? tool("failed") : r.has("out") ? parseUsage(r.optString("out"), System.currentTimeMillis()) : tool(r.optString("problem", "failed"));
                        synchronized (this) { claude = c; }
                    } catch (Exception ignored) {
                    } finally { claudeBusy = false; tell(); }
                }).start();
            }
        } catch (Exception ignored) { }
        tell();
    }

    private synchronized boolean copilotWanted(JSONObject s) { return s.optBoolean("github") && s.optInt("copilotCredits") > 0 && github != null && !github.optString("login").isEmpty(); }

    private static JSONObject tool(String problem) throws Exception {
        return new JSONObject().put("plan", "").put("quotas", new JSONArray()).put("problem", problem == null ? JSONObject.NULL : problem);
    }

    // ---- The same arithmetic as the installed Phone Deck (agent/claude.ts) ----

    /** How fast a limit is being used, and when it runs out if that is before it resets. */
    static JSONObject quota(String label, double percent, Long resetsAt, long window, long now) throws Exception {
        JSONObject q = new JSONObject().put("label", label).put("percent", percent).put("resetsAt", resetsAt == null ? JSONObject.NULL : resetsAt).put("perHour", JSONObject.NULL).put("fullAt", JSONObject.NULL);
        if (resetsAt != null && resetsAt <= now) return q.put("percent", 0).put("resetsAt", JSONObject.NULL);
        long elapsed = resetsAt == null ? 0 : window - (resetsAt - now);
        // Right after a reset a single request would look like a huge pace.
        if (elapsed < window / 20 || percent <= 0) return q;
        double pace = percent / elapsed, fullAt = now + (100 - percent) / pace;
        q.put("perHour", pace * HOUR);
        if (percent < 100 && fullAt < resetsAt) q.put("fullAt", (long) fullAt);
        return q;
    }

    /** Reads what `claude -p /usage --output-format stream-json` prints. */
    static JSONObject parseUsage(String output, long now) throws Exception {
        boolean answered = false;
        for (String line : output.split("\n")) {
            JSONObject m;
            try { m = new JSONObject(line.trim()); } catch (Exception e) { continue; }
            if ("assistant".equals(m.optString("type"))) answered = true;
            if (!m.has("usage_report")) continue;
            JSONObject report = m.optJSONObject("usage_report");
            JSONObject limits = report == null ? null : report.optJSONObject("rate_limits");
            JSONArray rows = limits == null ? null : limits.optJSONArray("limits");
            if (rows == null) continue;
            JSONArray quotas = new JSONArray();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject r = rows.getJSONObject(i);
                String kind = r.optString("kind");
                JSONObject scope = r.optJSONObject("scope");
                String other = kind;
                if (scope != null) {
                    JSONObject model = scope.optJSONObject("model"), surface = scope.optJSONObject("surface");
                    if (model != null && model.has("display_name")) other = model.optString("display_name");
                    else if (surface != null && surface.has("display_name")) other = surface.optString("display_name");
                }
                String label = kind.equals("session") ? "session" : kind.equals("weekly_all") ? "week" : other;
                Long resets = r.optString("resets_at").isEmpty() ? null : parseTime(r.optString("resets_at"));
                quotas.put(quota(label, r.optDouble("percent", 0), resets, "session".equals(r.optString("group")) ? 5 * HOUR : 7 * DAY, now));
            }
            return new JSONObject().put("plan", "").put("quotas", quotas).put("problem", rows.length() > 0 ? JSONObject.NULL : "empty");
        }
        return tool(answered ? "login" : "failed");
    }

    private static Long parseTime(String iso) {
        try { return java.time.OffsetDateTime.parse(iso).toInstant().toEpochMilli(); } catch (Exception e) {
            try { return java.time.Instant.parse(iso).toEpochMilli(); } catch (Exception e2) { return null; }
        }
    }

    /** What the PC found in Codex's logs (agent/codex.ts does the same on an installed Phone Deck). */
    private void readCodex(JSONObject r, long now) throws Exception {
        JSONObject t;
        JSONArray sessions = new JSONArray();
        if (r.has("problem")) t = tool(r.optString("problem"));
        else {
            JSONObject limits = r.optJSONObject("limits");
            if (limits == null) t = tool("empty");
            else {
                JSONArray rows = new JSONArray();
                for (String k : new String[] { "primary", "secondary" }) {
                    JSONObject w = limits.optJSONObject(k);
                    if (w == null) continue;
                    long minutes = w.optLong("window_minutes", 300);
                    String label = minutes <= 300 ? "session" : minutes >= 40_000 ? "month" : "week";
                    Long resets = w.has("resets_at") && !w.isNull("resets_at") ? w.getLong("resets_at") * 1000 : null;
                    rows.put(quota(label, w.optDouble("used_percent", 0), resets, minutes * 60_000, now));
                }
                t = new JSONObject().put("plan", limits.opt("plan_type") instanceof String ? limits.getString("plan_type") : "").put("quotas", rows).put("problem", JSONObject.NULL);
            }
            JSONArray found = r.optJSONArray("sessions");
            for (int i = 0; found != null && i < found.length(); i++) {
                JSONObject x = found.getJSONObject(i);
                sessions.put(new JSONObject().put("id", x.optString("id")).put("tool", "codex").put("project", x.optString("project", "Codex"))
                    .put("state", "working".equals(x.optString("state")) ? "working" : "done").put("since", x.optLong("since", now)));
            }
        }
        synchronized (this) { codex = t; codexSessions = sessions; }
    }

    // ---- GitHub, asked by the phone (agent/github.ts) ----

    private static final String QUERY = "query {\n  viewer { login }\n"
        + "  mine: search(query: \"is:open is:pr author:@me archived:false sort:updated-desc\", type: ISSUE, first: 30) {\n"
        + "    issueCount nodes { ... on PullRequest { title url repository { name } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } }\n  }\n"
        + "  review: search(query: \"is:open is:pr review-requested:@me archived:false sort:updated-desc\", type: ISSUE, first: 10) {\n"
        + "    issueCount nodes { ... on PullRequest { title url repository { name } } }\n  }\n}";

    private static JSONObject none(String problem) throws Exception {
        return new JSONObject().put("login", "").put("open", 0).put("review", 0).put("failing", 0).put("pulls", new JSONArray()).put("problem", problem);
    }

    static JSONObject readGitHub(String token) throws Exception {
        if (token.isEmpty()) return none("login");
        try {
            JSONObject data = github(token, "/graphql", new JSONObject().put("query", QUERY)).optJSONObject("data");
            return data != null && data.has("viewer") ? parsePulls(data) : none("failed");
        } catch (Status e) { return none(e.code == 401 || e.code == 403 || e.code == 404 ? "login" : "failed"); } catch (Exception e) { return none("failed"); }
    }

    static JSONObject parsePulls(JSONObject data) throws Exception {
        JSONArray mine = new JSONArray(), review = new JSONArray();
        int failing = 0;
        for (String kind : new String[] { "mine", "review" }) {
            JSONObject block = data.optJSONObject(kind);
            JSONArray nodes = block == null ? null : block.optJSONArray("nodes");
            for (int i = 0; nodes != null && i < nodes.length(); i++) {
                JSONObject n = nodes.optJSONObject(i);
                if (n == null || !(n.opt("title") instanceof String) || !n.optString("url").startsWith("https://github.com/")) continue;
                String state = "";
                try { state = n.getJSONObject("commits").getJSONArray("nodes").getJSONObject(0).getJSONObject("commit").getJSONObject("statusCheckRollup").optString("state"); } catch (Exception ignored) { }
                Object ci = state.equals("SUCCESS") ? "ok" : state.equals("FAILURE") || state.equals("ERROR") ? "failed" : !state.isEmpty() ? "running" : JSONObject.NULL;
                JSONObject repo = n.optJSONObject("repository");
                JSONObject p = new JSONObject().put("kind", kind).put("title", n.getString("title")).put("url", n.getString("url")).put("repo", repo == null ? "" : repo.optString("name")).put("ci", ci);
                if (kind.equals("mine")) { mine.put(p); if ("failed".equals(ci)) failing++; } else review.put(p);
            }
        }
        // Failing first, then reviews asked of you, then the rest; at most six.
        JSONArray pulls = new JSONArray();
        for (int rank = 0; rank < 3; rank++) for (JSONArray list : new JSONArray[] { mine, review }) for (int i = 0; i < list.length(); i++) {
            JSONObject p = list.getJSONObject(i);
            int r = "failed".equals(p.opt("ci")) ? 0 : "review".equals(p.optString("kind")) ? 1 : 2;
            if (r == rank && pulls.length() < 6) pulls.put(p);
        }
        JSONObject viewer = data.optJSONObject("viewer");
        return new JSONObject().put("login", viewer == null ? "" : viewer.optString("login")).put("problem", JSONObject.NULL)
            .put("open", data.optJSONObject("mine") == null ? 0 : data.getJSONObject("mine").optInt("issueCount"))
            .put("review", data.optJSONObject("review") == null ? 0 : data.getJSONObject("review").optInt("issueCount"))
            .put("failing", failing).put("pulls", pulls);
    }

    /** Copilot bills in AI credits. GitHub says how many were used; the plan's allowance comes from settings. */
    static JSONObject readCopilot(String token, String login, int credits) throws Exception {
        if (token.isEmpty() || login.isEmpty()) return tool("login");
        try {
            JSONObject report = github(token, "/users/" + java.net.URLEncoder.encode(login, "UTF-8") + "/settings/billing/ai_credit/usage", null);
            double used = 0;
            JSONArray items = report.optJSONArray("usageItems");
            for (int i = 0; items != null && i < items.length(); i++) {
                JSONObject it = items.getJSONObject(i);
                if ((it.optString("product") + " " + it.optString("sku")).toLowerCase().contains("copilot")) used += it.optDouble("grossQuantity", 0);
            }
            long now = System.currentTimeMillis();
            Calendar c = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
            c.setTimeInMillis(now);
            c.set(c.get(Calendar.YEAR), c.get(Calendar.MONTH), 1, 0, 0, 0);
            c.set(Calendar.MILLISECOND, 0);
            long start = c.getTimeInMillis();
            c.add(Calendar.MONTH, 1);
            long end = c.getTimeInMillis();
            JSONObject q = quota("month", used / credits * 100, end, end - start, now).put("used", Math.round(used)).put("total", credits);
            return new JSONObject().put("plan", "").put("problem", JSONObject.NULL).put("quotas", new JSONArray().put(q));
        } catch (Status e) { return tool(e.code == 401 || e.code == 403 || e.code == 404 ? "login" : "failed"); } catch (Exception e) { return tool("failed"); }
    }

    private static final class Status extends Exception { final int code; Status(int code) { super("GitHub " + code); this.code = code; } }

    private static JSONObject github(String token, String path, JSONObject body) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection) new URL("https://api.github.com" + path).openConnection();
        c.setConnectTimeout(15_000);
        c.setReadTimeout(15_000);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("User-Agent", "Phone Deck");
        try {
            if (body != null) {
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) throw new Status(code);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0 && out.size() < 4_000_000) out.write(buf, 0, n);
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { c.disconnect(); }
    }
}
