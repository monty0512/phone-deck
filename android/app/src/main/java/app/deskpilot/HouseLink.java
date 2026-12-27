package app.deskpilot;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Talks to the person's own Home Assistant (agent/house.ts does it on an installed Phone Deck, shared/house.ts reads what it says).
 * Most houses answer without encryption, only inside the home network, and this app allows nothing like that anywhere else:
 * so it is done here by hand, and only to an address of the home network.
 */
final class HouseLink {
    static final String SERVICES = "(light|switch|input_boolean|fan)\\.turn_(on|off)|climate\\.(turn_on|turn_off|set_temperature)|cover\\.(open|close|stop)_cover|lock\\.(lock|unlock)|alarm_control_panel\\.alarm_(arm_home|arm_away|disarm)|(scene|script)\\.turn_on|media_player\\.media_play_pause|vacuum\\.(start|return_to_base)";
    static final String THING = "[a-z_]{2,30}\\.[a-z0-9_]{1,200}";
    private static final String ROOMS = "{% set ns = namespace(r=[]) %}{% for s in states %}{% set a = area_name(s.entity_id) %}{% if a %}{% set ns.r = ns.r + [[s.entity_id, a]] %}{% endif %}{% endfor %}{{ ns.r | to_json }}";
    private static final int MOST = 12_000_000;

    static final class Answer { int status; String type = ""; byte[] body = new byte[0]; }

    /** "http://192.168.1.50:8123", or "" when it is no address. */
    static String address(String text) {
        try {
            String t = text.trim();
            URI u = new URI(t.matches("(?i)https?://.*") ? t : "http://" + t);
            String scheme = u.getScheme().toLowerCase(Locale.ROOT), host = u.getHost();
            if (host == null || host.isEmpty() || u.getUserInfo() != null) return "";
            return scheme + "://" + host.toLowerCase(Locale.ROOT) + (u.getPort() > 0 ? ":" + u.getPort() : scheme.equals("http") ? ":8123" : "");
        } catch (Exception e) { return ""; }
    }
    static boolean goodToken(String t) { return t.matches("[\\w.-]{20,1000}"); }

    /** "ok" once it answers; nothing is kept here. */
    static String tryOut(String url, String token) {
        try {
            Answer a = ask(url, token, "GET", "/api/", null);
            if (a.status == 401 || a.status == 403) return "bad-token";
            return a.status == 200 && new String(a.body, StandardCharsets.UTF_8).contains("API running") ? "ok" : "no-answer";
        } catch (IOException e) { return "needs-https".equals(e.getMessage()) ? "needs-https" : "no-answer"; }
    }
    static Answer rooms(String url, String token) throws Exception { return ask(url, token, "POST", "/api/template", new JSONObject().put("template", ROOMS).toString()); }

    /** The same rules as houseCall in shared/house.ts; null when it may not be asked. */
    static JSONObject body(JSONObject in) throws Exception {
        String service = in.optString("service"), id = in.optString("id");
        if (!service.matches(SERVICES) || !id.matches(THING) || !id.substring(0, id.indexOf('.')).equals(service.substring(0, service.indexOf('.')))) return null;
        JSONObject out = new JSONObject().put("entity_id", id);
        if (in.has("brightness")) { int b = in.optInt("brightness", -1); if (!service.equals("light.turn_on") || b < 1 || b > 100) return null; out.put("brightness_pct", b); }
        if (service.equals("climate.set_temperature")) { double t = in.optDouble("temperature"); if (!(t >= -50 && t <= 120)) return null; out.put("temperature", t); }
        if (in.has("code")) { String c = in.optString("code"); if (!service.matches("(alarm|lock).*") || !c.matches("\\w{1,12}")) return null; out.put("code", c); }
        return out;
    }

    static Answer ask(String url, String token, String method, String path, String body) throws IOException {
        URL u = new URL(url + path);
        byte[] out = body == null ? null : body.getBytes(StandardCharsets.UTF_8);
        return u.getProtocol().equals("https") ? secure(u, token, method, out) : near(u, token, method, out);
    }

    private static Answer secure(URL u, String token, String method, byte[] out) throws IOException {
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        try {
            c.setRequestMethod(method); c.setInstanceFollowRedirects(false); c.setConnectTimeout(5000); c.setReadTimeout(8000);
            c.setRequestProperty("Authorization", "Bearer " + token);
            if (out != null) { c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/json"); c.getOutputStream().write(out); }
            Answer a = new Answer();
            a.status = c.getResponseCode(); a.type = c.getContentType() == null ? "" : c.getContentType();
            InputStream in = a.status >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in != null) a.body = all(in);
            return a;
        } finally { c.disconnect(); }
    }

    /** An address of the home network, or of this same device. */
    static boolean isNear(InetAddress a) {
        byte[] b = a.getAddress();
        return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || b.length == 4 && (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64 || b.length == 16 && (b[0] & 0xfe) == 0xfc;
    }

    private static Answer near(URL u, String token, String method, byte[] out) throws IOException {
        InetAddress to = InetAddress.getByName(u.getHost());
        if (!isNear(to)) throw new IOException("needs-https");
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(to, u.getPort() > 0 ? u.getPort() : 80), 5000);
            s.setSoTimeout(8000);
            String head = method + " " + u.getFile() + " HTTP/1.1\r\nHost: " + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "") + "\r\nAuthorization: Bearer " + token
                + "\r\nAccept-Encoding: identity\r\nConnection: close\r\n" + (out == null ? "" : "Content-Type: application/json\r\nContent-Length: " + out.length + "\r\n") + "\r\n";
            s.getOutputStream().write(head.getBytes(StandardCharsets.ISO_8859_1));
            if (out != null) s.getOutputStream().write(out);
            s.getOutputStream().flush();
            return read(new BufferedInputStream(s.getInputStream()));
        }
    }

    static Answer read(InputStream in) throws IOException {
        Answer a = new Answer();
        String[] first = line(in).split(" ");
        if (first.length < 2 || !first[0].startsWith("HTTP/1.")) throw new IOException("no-http");
        a.status = Integer.parseInt(first[1]);
        long length = -1; boolean pieces = false;
        for (String l; !(l = line(in)).isEmpty(); ) {
            int at = l.indexOf(':');
            if (at < 0) continue;
            String name = l.substring(0, at).trim().toLowerCase(Locale.ROOT), value = l.substring(at + 1).trim();
            if (name.equals("content-length")) length = Long.parseLong(value);
            else if (name.equals("content-type")) a.type = value;
            else if (name.equals("transfer-encoding")) pieces = value.toLowerCase(Locale.ROOT).contains("chunked");
        }
        if (pieces) {
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            for (int n; (n = Integer.parseInt(line(in).split(";")[0].trim(), 16)) > 0; ) { if (n > MOST - all.size()) throw new IOException("too-large"); all.write(exactly(in, n)); line(in); }
            a.body = all.toByteArray();
        } else if (length > MOST) throw new IOException("too-large");
        else a.body = length >= 0 ? exactly(in, (int) length) : all(in);
        return a;
    }
    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.read()) != '\n'; ) { if (c < 0 || b.length() > 16_000) throw new EOFException(); if (c != '\r') b.append((char) c); }
        return b.toString();
    }
    private static byte[] exactly(InputStream in, int n) throws IOException {
        byte[] b = new byte[n];
        for (int got = 0, k; got < n; got += k) if ((k = in.read(b, got, n - got)) < 0) throw new EOFException();
        return b;
    }
    private static byte[] all(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[16_384];
        for (int n; (n = in.read(b)) > 0; ) { out.write(b, 0, n); if (out.size() > MOST) throw new IOException("too-large"); }
        return out.toByteArray();
    }
}
