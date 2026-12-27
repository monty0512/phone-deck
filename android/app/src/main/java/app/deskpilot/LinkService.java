package app.deskpilot;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Keeps the phone answering while PCs are connected by command or it waits for one, even outside the app, and
 * tells what happens on each PC while its panel is not on screen (Watcher), those with Phone Deck too.
 * Its notification says which PCs are connected and can disconnect them.
 */
public class LinkService extends Service implements Link.Listener {
    private static final String CHANNEL = "link", STOP = "app.deskpilot.STOP", WATCH = "app.deskpilot.WATCH", LEAVE = "app.deskpilot.LEAVE";
    private static final int ID = 1;
    /** One for each PC, by its id. */
    private static final Map<String, Watcher> watchers = new ConcurrentHashMap<>();
    private Link link;
    private SharedPreferences prefs;
    /** The PCs with Phone Deck whose panel was opened, by address. */
    private final Map<String, Pc> open = new HashMap<>();
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final SharedPreferences.OnSharedPreferenceChangeListener chosen = (p, key) -> { if ("notices".equals(key)) { if (!wanted(this)) open.clear(); watch(); rest(); } };

    static void start(Context c) { c.startForegroundService(new Intent(c, LinkService.class)); }

    static boolean wanted(Context c) { return c.getSharedPreferences("deskpilot", MODE_PRIVATE).getBoolean("notices", true); }
    /** For the PC with Phone Deck whose panel is open. */
    static void watchPc(Context c) { if (wanted(c)) c.startForegroundService(new Intent(c, LinkService.class).setAction(WATCH)); }
    /** That PC did not answer, or is not trusted any more. */
    static void leavePc(Context c, Pc pc) { if (watchers.containsKey(idOf(pc))) c.startService(new Intent(c, LinkService.class).setAction(LEAVE).putExtra("address", pc.address())); }

    /** Nothing connected and nobody listened to. */
    static void stopAll(Context c) { try { c.startService(new Intent(c, LinkService.class).setAction(STOP)); } catch (IllegalStateException ignored) { } }

    static String idOf(Pc pc) { return "pc:" + pc.address(); }
    static Watcher watcher(String id) { return watchers.get(id); }
    /** With more than one PC, what is told says which. */
    static boolean several() { return watchers.size() > 1; }

    @Override
    public void onCreate() {
        super.onCreate();
        link = Link.get(this);
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, getString(R.string.link_channel), NotificationManager.IMPORTANCE_LOW));
        link.listen(this);
        prefs = getSharedPreferences("deskpilot", MODE_PRIVATE);
        prefs.registerOnSharedPreferenceChangeListener(chosen);
    }

    /** Starts or stops telling, for what is connected now. */
    private void watch() {
        Map<String, Runnable> want = new HashMap<>();
        if (wanted(this)) {
            List<String> names = new ArrayList<>();
            for (Link.Seen s : link.seen()) if (s.on) {
                names.add(s.name.toLowerCase(java.util.Locale.ROOT));
                want.put(s.id, () -> watchers.put(s.id, new Watcher(this, s.id, Pc.called(prefs, s.id, s.name), "http://127.0.0.1:" + Link.PANEL_PORT, null, () -> { })));
            }
            // The same PC may be connected both ways: once is enough.
            for (Pc pc : open.values()) if (!names.contains(pc.name.toLowerCase(java.util.Locale.ROOT)))
                want.put(idOf(pc), () -> watchers.put(idOf(pc), new Watcher(this, idOf(pc), Pc.called(prefs, idOf(pc), pc.name), "https://" + pc.address(), pc.fingerprint, () -> main.post(() -> forget(pc)))));
        }
        for (String id : new ArrayList<>(watchers.keySet())) if (!want.containsKey(id)) watchers.remove(id).stop();
        for (String id : want.keySet()) if (!watchers.containsKey(id)) want.get(id).run();
    }

    private void forget(Pc pc) {
        open.remove(pc.address());
        watch();
        rest();
    }

    /** Goes away when there is nobody left; otherwise says who is. */
    private void rest() {
        Link.State s = link.state();
        boolean idle = (s == Link.State.IDLE || s == Link.State.ENDED) && !link.missing();
        // Nothing to answer any more: the ports close.
        if (idle) link.rest();
        if (idle && open.isEmpty()) stopSelf();
        else getSystemService(NotificationManager.class).notify(ID, notification());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (STOP.equals(action)) { open.clear(); link.disconnect(); watch(); rest(); return START_NOT_STICKY; }
        if (LEAVE.equals(action)) {
            open.remove(intent.getStringExtra("address"));
            watch();
            rest();
            return START_NOT_STICKY;
        }
        if (Watcher.ANSWER.equals(action)) {
            String id = intent.getStringExtra("pc");
            Watcher w = id == null ? null : watchers.get(id);
            if (w != null) work.execute(() -> w.answer(intent)); else if (watchers.isEmpty()) rest();
            return START_NOT_STICKY;
        }
        if (WATCH.equals(action)) {
            Pc pc = Pc.current(prefs);
            if (pc != null) {
                Pc was = open.put(pc.address(), pc);
                // Paired again with another certificate: it listens to the new one.
                if (was != null && !was.fingerprint.equals(pc.fingerprint)) { Watcher w = watchers.remove(idOf(pc)); if (w != null) w.stop(); }
            }
        }
        startForeground(ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
        watch();
        return START_NOT_STICKY;
    }

    private Notification notification() {
        PendingIntent app = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, LinkService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        List<String> names = new ArrayList<>();
        for (Link.Seen s : link.seen()) if (s.on) names.add(s.name);
        for (Pc pc : open.values()) if (!names.contains(pc.name)) names.add(pc.name);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_gauge)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(names.isEmpty() ? getString(R.string.link_title) : getString(R.string.link_connected, String.join(", ", names)))
            .setContentIntent(app)
            .setOngoing(true)
            .addAction(new Notification.Action.Builder(null, getString(R.string.open), app).build());
        if (!names.isEmpty()) b.addAction(new Notification.Action.Builder(null, getString(R.string.link_disconnect), stop).build());
        return b.build();
    }

    @Override
    public void changed() { watch(); rest(); }

    @Override
    public void onDestroy() {
        link.unlisten(this);
        prefs.unregisterOnSharedPreferenceChangeListener(chosen);
        for (String id : new ArrayList<>(watchers.keySet())) watchers.remove(id).stop();
        work.shutdown();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
