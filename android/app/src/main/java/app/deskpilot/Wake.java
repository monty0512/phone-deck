package app.deskpilot;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.ArrayList;
import java.util.List;

/**
 * Turns a PC on from the network: its card, asleep, still hears a message with its own address repeated sixteen times.
 * Each PC tells the addresses of its cards when it connects, and they stay on this phone.
 */
final class Wake {
    private Wake() { }

    private static JSONObject all(SharedPreferences prefs) { try { return new JSONObject(prefs.getString("wake", "{}")); } catch (JSONException e) { return new JSONObject(); } }

    /** The cards of a PC, the last one it used first. */
    static List<String> of(SharedPreferences prefs, String id) {
        List<String> out = new ArrayList<>();
        JSONArray a = all(prefs).optJSONArray(id);
        for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        return out;
    }

    /** What it says now goes first; a cable it had before may be the one that wakes it. */
    static synchronized void keep(SharedPreferences prefs, String id, JSONArray cards) {
        List<String> next = new ArrayList<>(), was = of(prefs, id);
        for (int i = 0; cards != null && i < cards.length() && i < 8; i++) { String c = cards.optString(i); if (c.matches("(?!0{12})[0-9a-f]{12}") && !next.contains(c)) next.add(c); }
        if (next.isEmpty()) return;
        for (String c : was) if (!next.contains(c)) next.add(c);
        if (next.size() > 4) next = next.subList(0, 4);
        if (next.equals(was)) return;
        try { prefs.edit().putString("wake", all(prefs).put(id, new JSONArray(next)).toString()).apply(); } catch (JSONException ignored) { }
    }

    static synchronized void forget(SharedPreferences prefs, String id) {
        JSONObject all = all(prefs);
        if (all.remove(id) != null) prefs.edit().putString("wake", all.toString()).apply();
    }

    static byte[] packet(String card) {
        byte[] out = new byte[102];
        for (int i = 0; i < 6; i++) out[i] = (byte) 0xff;
        for (int i = 6; i < out.length; i++) out[i] = (byte) Integer.parseInt(card.substring(i % 6 * 2, i % 6 * 2 + 2), 16);
        return out;
    }

    /** The address everyone on that network hears. */
    static byte[] everyone(byte[] own, int prefix) {
        byte[] out = own.clone();
        for (int i = 0; i < 32; i++) if (i >= prefix) out[i / 8] |= (byte) (0x80 >> i % 8);
        return out;
    }

    /** Calls the PC once. False when this phone is on no network of its own. Blocks a moment. */
    static boolean send(Context context, List<String> cards) {
        ConnectivityManager cm = context.getSystemService(ConnectivityManager.class);
        Network wifi = Finder.home(cm);
        LinkProperties lp = wifi == null ? null : cm.getLinkProperties(wifi);
        if (lp == null) return false;
        boolean sent = false;
        try (DatagramSocket s = new DatagramSocket()) {
            // With mobile data in use, it would go out that way.
            try { wifi.bindSocket(s); } catch (java.io.IOException ignored) { }
            s.setBroadcast(true);
            List<InetAddress> to = new ArrayList<>();
            for (LinkAddress a : lp.getLinkAddresses()) if (a.getAddress() instanceof Inet4Address && !a.getAddress().isLoopbackAddress()) to.add(InetAddress.getByAddress(everyone(a.getAddress().getAddress(), a.getPrefixLength())));
            to.add(InetAddress.getByAddress(new byte[] { -1, -1, -1, -1 }));
            for (String c : cards) for (InetAddress a : to) for (int port : new int[] { 9, 7 }) {
                byte[] p = packet(c);
                try { s.send(new DatagramPacket(p, p.length, a, port)); sent = true; } catch (java.io.IOException ignored) { }
            }
        } catch (Exception ignored) { }
        return sent;
    }
}
