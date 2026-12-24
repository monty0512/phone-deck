package app.deskpilot;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;

/** A small HTTP/1.1 server: enough for the PC's PowerShell window and the panel inside the app. */
final class Http {
    private static final int MAX_HEAD = 16 * 1024, MAX_BODY = 4 * 1024 * 1024;

    interface Handler { void handle(Request req, Reply reply) throws Exception; }

    static final class Request {
        String method, path, query = "";
        final Map<String, String> headers = new HashMap<>();
        byte[] body = new byte[0];
        InetAddress from;

        String header(String name) { String v = headers.get(name.toLowerCase(Locale.ROOT)); return v == null ? "" : v; }
        String text() { return new String(body, StandardCharsets.UTF_8); }
        String param(String name) {
            for (String pair : query.split("&")) {
                int eq = pair.indexOf('=');
                if (eq > 0 && pair.substring(0, eq).equals(name)) {
                    try { return URLDecoder.decode(pair.substring(eq + 1), "UTF-8"); } catch (Exception e) { return ""; }
                }
            }
            return "";
        }
    }

    static final class Reply {
        private final OutputStream out;
        boolean sent, keep = true, held;

        Reply(OutputStream out) { this.out = out; }

        void send(int status, String type, byte[] body, String... extra) throws IOException {
            StringBuilder h = new StringBuilder("HTTP/1.1 ").append(status).append(' ').append(reason(status)).append("\r\n")
                .append("Content-Type: ").append(type).append("\r\nContent-Length: ").append(body.length)
                .append("\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n");
            for (String e : extra) h.append(e).append("\r\n");
            h.append(keep ? "Connection: keep-alive\r\n\r\n" : "Connection: close\r\n\r\n");
            synchronized (out) {
                byte[] head = h.toString().getBytes(StandardCharsets.UTF_8), all = java.util.Arrays.copyOf(head, head.length + body.length);
                System.arraycopy(body, 0, all, head.length, body.length);
                out.write(all);
                out.flush();
            }
            sent = true;
        }

        void json(int status, String body) throws IOException { send(status, "application/json; charset=utf-8", body.getBytes(StandardCharsets.UTF_8)); }
        void text(int status, String type, String body) throws IOException { send(status, type, body.getBytes(StandardCharsets.UTF_8)); }

        /** Headers for a body the handler writes itself, of a known length; the connection ends after it. */
        OutputStream begin(int status, String type, long length, String... extra) throws IOException {
            keep = false;
            StringBuilder h = new StringBuilder("HTTP/1.1 ").append(status).append(' ').append(reason(status)).append("\r\n")
                .append("Content-Type: ").append(type).append("\r\nContent-Length: ").append(length).append("\r\nCache-Control: no-store\r\n");
            for (String e : extra) h.append(e).append("\r\n");
            h.append("Connection: close\r\n\r\n");
            synchronized (out) { out.write(h.toString().getBytes(StandardCharsets.UTF_8)); }
            sent = true;
            return out;
        }

        /** Starts a stream of server-sent events; the handler keeps the connection until it ends. */
        OutputStream events() throws IOException {
            keep = false;
            held = true;
            synchronized (out) {
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 2000\n\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
            sent = true;
            return out;
        }

        private static String reason(int s) {
            switch (s) {
                case 200: return "OK";
                case 400: return "Bad Request";
                case 401: return "Unauthorized";
                case 403: return "Forbidden";
                case 404: return "Not Found";
                case 405: return "Method Not Allowed";
                case 413: return "Payload Too Large";
                default: return "Error";
            }
        }
    }

    private Http() { }

    /** Answers connections on `server` until it is closed. */
    static void serve(ServerSocket server, Handler handler, ExecutorService pool) {
        pool.execute(() -> {
            while (!server.isClosed()) {
                try {
                    Socket s = server.accept();
                    // What is answered goes at once: waiting to fill a packet would hold every picture back.
                    try { s.setTcpNoDelay(true); } catch (IOException ignored) { }
                    pool.execute(() -> connection(s, handler));
                } catch (IOException e) {
                    if (server.isClosed()) return;
                }
            }
        });
    }

    private static void connection(Socket s, Handler handler) {
        try (Socket socket = s) {
            socket.setSoTimeout(30_000);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();
            while (true) {
                Request req = read(in);
                if (req == null) return;
                req.from = socket.getInetAddress();
                Reply reply = new Reply(out);
                if (req.method.equals("BAD")) { reply.keep = false; reply.json(req.body.length > 0 ? 413 : 400, "{\"error\":\"bad-request\"}"); return; }
                if (req.header("connection").equalsIgnoreCase("close")) reply.keep = false;
                try { handler.handle(req, reply); } catch (SocketException e) { return; } catch (Exception e) {
                    if (!reply.sent) reply.json(500, "{\"error\":\"failed\"}");
                }
                if (!reply.sent) reply.json(404, "{\"error\":\"not-found\"}");
                if (!reply.keep || reply.held) return;
            }
        } catch (IOException ignored) { }
    }

    /** One request, or null when the other side closed the connection. A broken one comes back as method BAD. */
    private static Request read(InputStream in) throws IOException {
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        // The head ends at the first empty line: the last four bytes read are CR LF CR LF.
        int last = 0;
        while (last != 0x0d0a0d0a) {
            int b = in.read();
            if (b < 0) return null;
            head.write(b);
            last = (last << 8) | b;
            if (head.size() > MAX_HEAD) return bad(false);
        }
        String[] lines = head.toString("ISO-8859-1").split("\r\n");
        String[] first = lines[0].split(" ");
        if (first.length < 3) return bad(false);
        Request req = new Request();
        req.method = first[0].toUpperCase(Locale.ROOT);
        String target = first[1];
        int q = target.indexOf('?');
        req.path = q < 0 ? target : target.substring(0, q);
        if (q >= 0) req.query = target.substring(q + 1);
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon > 0) req.headers.put(lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT), lines[i].substring(colon + 1).trim());
        }
        if (!req.header("transfer-encoding").isEmpty()) return bad(false);
        int length;
        try { length = req.header("content-length").isEmpty() ? 0 : Integer.parseInt(req.header("content-length")); } catch (NumberFormatException e) { return bad(false); }
        if (length < 0) return bad(false);
        if (length > MAX_BODY) return bad(true);
        byte[] body = new byte[length];
        int got = 0;
        while (got < length) {
            int n = in.read(body, got, length - got);
            if (n < 0) return null;
            got += n;
        }
        req.body = body;
        return req;
    }

    private static Request bad(boolean tooBig) {
        Request r = new Request();
        r.method = "BAD";
        r.path = "/";
        if (tooBig) r.body = new byte[1];
        return r;
    }
}
