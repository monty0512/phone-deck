package app.deskpilot;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Looks for Phone Deck on the local network. Nothing private is ever sent while looking. */
final class Finder {
    static final int PORT = 8766;

    private Finder() { }

    /** The addresses of this phone's own network: the 254 neighbours of its Wi-Fi address. */
    static List<String> neighbours(Context context) {
        List<String> hosts = new ArrayList<>();
        LinkProperties lp = localNetwork(context.getSystemService(ConnectivityManager.class));
        if (lp == null) return hosts;
        for (LinkAddress la : lp.getLinkAddresses()) {
            InetAddress a = la.getAddress();
            if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
            byte[] b = a.getAddress();
            for (int i = 1; i < 255; i++) {
                if (i == (b[3] & 0xff)) continue;
                hosts.add((b[0] & 0xff) + "." + (b[1] & 0xff) + "." + (b[2] & 0xff) + "." + i);
            }
            break;
        }
        return hosts;
    }

    /** This phone's own address on its Wi-Fi, or null without Wi-Fi. */
    static String ownAddress(Context context) {
        LinkProperties lp = localNetwork(context.getSystemService(ConnectivityManager.class));
        if (lp == null) return null;
        for (LinkAddress la : lp.getLinkAddresses()) {
            InetAddress a = la.getAddress();
            if (a instanceof Inet4Address && !a.isLoopbackAddress()) return a.getHostAddress();
        }
        return null;
    }

    private static LinkProperties localNetwork(ConnectivityManager cm) { Network n = home(cm); return n == null ? null : cm.getLinkProperties(n); }

    /** The Wi-Fi or cable network, even when mobile data is the one in use for the internet. */
    @SuppressWarnings("deprecation")
    static Network home(ConnectivityManager cm) {
        Network active = cm.getActiveNetwork();
        Network[] all = cm.getAllNetworks();
        Network[] order = new Network[all.length + 1];
        order[0] = active;
        System.arraycopy(all, 0, order, 1, all.length);
        for (Network n : order) {
            NetworkCapabilities caps = n == null ? null : cm.getNetworkCapabilities(n);
            if (caps != null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))) return n;
        }
        return null;
    }

    /** Every Phone Deck answering on these hosts. Blocks for a few seconds at most. */
    static List<Pc> scan(List<String> hosts, int port) {
        List<Pc> found = Collections.synchronizedList(new ArrayList<>());
        ExecutorService pool = Executors.newFixedThreadPool(48);
        for (String host : hosts) {
            pool.execute(() -> {
                if (!open(host, port, 600)) return;
                Pc pc = hello(host, port);
                if (pc != null) found.add(pc);
            });
        }
        pool.shutdown();
        try { pool.awaitTermination(20, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
        List<Pc> sorted = new ArrayList<>(found);
        sorted.sort((x, y) -> x.name.compareToIgnoreCase(y.name));
        return sorted;
    }

    static boolean open(String host, int port, int timeout) {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(host, port), timeout);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Asks the computer its name and notes its certificate. The certificate is not checked here:
     * the person compares its fingerprint with the one on the PC before pairing.
     */
    static Pc hello(String host, int port) {
        HttpsURLConnection c = null;
        try {
            SSLContext ssl = SSLContext.getInstance("TLS");
            ssl.init(null, new TrustManager[] { new X509TrustManager() {
                @Override public void checkClientTrusted(X509Certificate[] chain, String type) { }
                @Override public void checkServerTrusted(X509Certificate[] chain, String type) { }
                @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
            } }, null);
            String h = host.contains(":") ? "[" + host + "]" : host;
            c = (HttpsURLConnection) new URL("https://" + h + ":" + port + "/api/hello").openConnection();
            c.setSSLSocketFactory(ssl.getSocketFactory());
            c.setHostnameVerifier((name, session) -> true);
            c.setConnectTimeout(2500);
            c.setReadTimeout(2500);
            if (c.getResponseCode() != 200) return null;
            Certificate[] certs = c.getServerCertificates();
            String body = read(c.getInputStream());
            JSONObject o = new JSONObject(body);
            if (!"deskpilot".equals(o.optString("app")) || certs.length == 0) return null;
            return new Pc(o.optString("name", host), host, port, sha256(certs[0].getEncoded()));
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0 && out.size() < 65536) out.write(buf, 0, n);
        return out.toString(StandardCharsets.UTF_8.name());
    }

    static String sha256(byte[] data) throws Exception {
        StringBuilder b = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(data)) b.append(String.format("%02x", x));
        return b.toString();
    }
}
