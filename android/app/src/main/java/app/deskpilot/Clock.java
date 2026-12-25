package app.deskpilot;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Calendar;
import java.util.Date;

/**
 * The alarms and timers of the clock app (shared/clock.ts, due and nextAt: change them together). The panel keeps them here, and Android
 * wakes this up when one is due, with the app closed or the phone asleep: its notification sounds until someone answers.
 */
public class Clock extends BroadcastReceiver {
    private static final String DUE = "app.deskpilot.CLOCK", DONE = "app.deskpilot.CLOCK_DONE", MORE = "app.deskpilot.CLOCK_MORE", HUSH = "app.deskpilot.CLOCK_HUSH";
    private static final String LOUD = "clock", MISSED = "clockMissed", MATCH = "matches", TAG = "clock|";
    private static final int ID = 5;
    private static final long SNOOZE = 10 * 60_000, STALE = 15 * 60_000, ENOUGH = 5 * 60_000;
    /** The panel on screen, to tell it. */
    static volatile Runnable changed;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("deskpilot", Context.MODE_PRIVATE); }

    static String read(Context c) { return prefs(c).getString("clocks", "{}"); }

    /** What the panel says now is all there is. */
    static synchronized void keep(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            prefs(c).edit().putString("clocks", o.toString()).commit();
            // One taken off while it rang goes quiet.
            NotificationManager n = c.getSystemService(NotificationManager.class);
            for (android.service.notification.StatusBarNotification x : n.getActiveNotifications())
                if (x.getId() == ID && x.getTag() != null && x.getTag().startsWith(TAG) && LOUD.equals(x.getNotification().getChannelId()) && !has(o.optJSONArray("ringing"), x.getTag().substring(TAG.length()))) n.cancel(x.getTag(), ID);
            plan(c, o);
        } catch (JSONException ignored) { /* it stays as it was */ }
    }

    private static boolean has(JSONArray list, String id) {
        for (int i = 0; list != null && i < list.length(); i++) if (id.equals(list.optJSONObject(i).optString("id"))) return true;
        return false;
    }

    /** The next time it is that hour on one of those days (0 is Sunday), after `now`. */
    static long nextAt(String time, JSONArray days, long now) {
        String[] p = time.split(":");
        for (int i = 0; i <= 8; i++) {
            Calendar at = Calendar.getInstance();
            at.setTimeInMillis(now);
            at.add(Calendar.DAY_OF_MONTH, i);
            at.set(Calendar.HOUR_OF_DAY, Integer.parseInt(p[0]));
            at.set(Calendar.MINUTE, Integer.parseInt(p[1]));
            at.set(Calendar.SECOND, 0);
            at.set(Calendar.MILLISECOND, 0);
            boolean on = days == null || days.length() == 0;
            for (int d = 0; !on && d < days.length(); d++) on = days.optInt(d) == at.get(Calendar.DAY_OF_WEEK) - 1;
            if (on && at.getTimeInMillis() > now) return at.getTimeInMillis();
        }
        return 0;
    }

    /** What is due starts ringing; true if anything changed. Missed ones go in `missed`. */
    static boolean due(JSONObject c, long now, JSONArray fresh, JSONArray missed) throws JSONException {
        boolean change = false;
        JSONArray alarms = list(c, "alarms"), timers = list(c, "timers"), later = list(c, "later"), stay = new JSONArray();
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject a = alarms.getJSONObject(i);
            long at = a.optLong("at");
            if (!a.optBoolean("on") || at > now) continue;
            (now - at < STALE ? fresh : missed).put(ring(a, "alarm", at));
            JSONArray days = a.optJSONArray("days");
            if (days != null && days.length() > 0) a.put("at", nextAt(a.getString("time"), days, now)); else a.put("on", false);
            change = true;
        }
        for (int i = 0; i < timers.length(); i++) {
            JSONObject t = timers.getJSONObject(i);
            if (t.isNull("end") || t.optLong("end") > now) continue;
            (now - t.optLong("end") < STALE ? fresh : missed).put(ring(t, "timer", t.optLong("end")));
            t.put("end", JSONObject.NULL).put("left", t.optLong("total"));
            change = true;
        }
        for (int i = 0; i < later.length(); i++) {
            JSONObject r = later.getJSONObject(i);
            if (r.optLong("at") > now) { stay.put(r); continue; }
            // A match is only said, and one that is over no longer matters.
            if (r.optString("kind").equals("match") && now - r.optLong("at") >= STALE) { change = true; continue; }
            (now - r.optLong("at") < STALE ? fresh : missed).put(r);
            change = true;
        }
        if (!change) return false;
        JSONArray ringing = new JSONArray(), was = list(c, "ringing");
        for (int i = 0; i < was.length(); i++) if (!has(fresh, was.getJSONObject(i).optString("id"))) ringing.put(was.get(i));
        for (int i = 0; i < fresh.length(); i++) if (!fresh.getJSONObject(i).optString("kind").equals("match")) ringing.put(fresh.get(i));
        c.put("later", stay).put("ringing", ringing);
        return true;
    }

    private static JSONObject ring(JSONObject of, String kind, long at) throws JSONException { return new JSONObject().put("id", of.getString("id")).put("kind", kind).put("name", of.optString("name")).put("at", at); }
    private static JSONArray list(JSONObject c, String key) { JSONArray a = c.optJSONArray(key); return a == null ? new JSONArray() : a; }

    /** Tells Android when to wake this up: only the first of all, or nothing. */
    private static void plan(Context c, JSONObject o) {
        long next = 0;
        for (String[] k : new String[][] { { "alarms", "at" }, { "timers", "end" }, { "later", "at" } }) {
            JSONArray l = list(o, k[0]);
            for (int i = 0; i < l.length(); i++) {
                JSONObject x = l.optJSONObject(i);
                if (x == null || x.isNull(k[1]) || (k[0].equals("alarms") && !x.optBoolean("on"))) continue;
                long at = x.optLong(k[1]);
                if (at > 0 && (next == 0 || at < next)) next = at;
            }
        }
        AlarmManager m = c.getSystemService(AlarmManager.class);
        PendingIntent wake = PendingIntent.getBroadcast(c, 0, new Intent(c, Clock.class).setAction(DUE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (next == 0) { m.cancel(wake); return; }
        // An alarm clock's: Android shows it on its bar and lets nothing delay it. Without its permission, the nearest thing there is.
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setAlarmClock(new AlarmManager.AlarmClockInfo(next, open(c)), wake);
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, wake);
    }

    private static PendingIntent open(Context c) { return PendingIntent.getActivity(c, 5, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE); }

    @Override
    public void onReceive(Context c, Intent i) {
        String action = String.valueOf(i.getAction());
        if (action.equals(DONE) || action.equals(MORE)) { if (i.getData() != null) answer(c, i.getData().getSchemeSpecificPart(), action.equals(MORE)); return; }
        if (action.equals(HUSH)) { if (i.getData() != null) hush(c, i.getData().getSchemeSpecificPart()); return; }
        // The phone started, its hour changed or the app was updated: Android forgot, or the hours are others.
        look(c, !action.equals(DUE) && !action.equals(Intent.ACTION_BOOT_COMPLETED) && !action.equals(Intent.ACTION_MY_PACKAGE_REPLACED));
    }

    /** Rings what is due and gets ready for the next. */
    static synchronized void look(Context c, boolean moved) {
        try {
            JSONObject o = new JSONObject(read(c));
            JSONArray fresh = new JSONArray(), missed = new JSONArray();
            long now = System.currentTimeMillis();
            // In another time zone an alarm is at the same hour of the day.
            if (moved) { JSONArray a = list(o, "alarms"); for (int i = 0; i < a.length(); i++) if (a.getJSONObject(i).optBoolean("on") && a.getJSONObject(i).optLong("at") > now) a.getJSONObject(i).put("at", nextAt(a.getJSONObject(i).getString("time"), a.getJSONObject(i).optJSONArray("days"), now)); }
            if (due(o, now, fresh, missed) || moved) prefs(c).edit().putString("clocks", o.toString()).commit();
            for (int i = 0; i < fresh.length(); i++) if (fresh.getJSONObject(i).optString("kind").equals("match")) match(c, fresh.getJSONObject(i)); else sound(c, fresh.getJSONObject(i), true);
            for (int i = 0; i < missed.length(); i++) sound(c, missed.getJSONObject(i), false);
            plan(c, o);
            tell();
        } catch (JSONException ignored) { /* nothing was kept */ }
    }

    /** The first one still ringing, or null. */
    static synchronized JSONObject ringing(Context c) {
        try { return list(new JSONObject(read(c)), "ringing").optJSONObject(0); } catch (JSONException e) { return null; }
    }

    static synchronized void answer(Context c, String id, boolean more) {
        c.getSystemService(NotificationManager.class).cancel(TAG + id, ID);
        try {
            JSONObject o = new JSONObject(read(c));
            JSONArray was = list(o, "ringing"), ringing = new JSONArray(), later = list(o, "later");
            for (int i = 0; i < was.length(); i++) {
                JSONObject r = was.getJSONObject(i);
                if (!r.optString("id").equals(id)) ringing.put(r);
                else if (more) later.put(new JSONObject(r.toString()).put("at", System.currentTimeMillis() + SNOOZE));
            }
            prefs(c).edit().putString("clocks", o.put("ringing", ringing).put("later", later).toString()).commit();
            plan(c, o);
        } catch (JSONException ignored) { /* nothing was kept */ }
        tell();
    }

    /** Nobody answered in a while: it stays written, without its sound. */
    private static synchronized void hush(Context c, String id) {
        try {
            JSONArray was = list(new JSONObject(read(c)), "ringing");
            for (int i = 0; i < was.length(); i++) if (was.getJSONObject(i).optString("id").equals(id)) { JSONObject r = was.getJSONObject(i); answer(c, id, false); sound(c, r, false); return; }
        } catch (JSONException ignored) { /* nothing was kept */ }
    }

    private static void tell() { Runnable r = changed; if (r != null) r.run(); }

    private static PendingIntent does(Context c, String action, String id) {
        return PendingIntent.getBroadcast(c, 0, new Intent(c, Clock.class).setAction(action).setData(Uri.fromParts("phonedeck", id, null)), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** A followed team plays soon: one common notice. */
    private static void match(Context c, JSONObject r) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(MATCH, c.getString(R.string.clock_matches), NotificationManager.IMPORTANCE_HIGH));
        n.notify(TAG + r.optString("id"), ID, new Notification.Builder(c, MATCH).setSmallIcon(R.drawable.ic_gauge).setContentTitle(r.optString("name")).setContentText(c.getString(R.string.clock_soon))
            .setCategory(Notification.CATEGORY_EVENT).setContentIntent(open(c)).setAutoCancel(true).setTimeoutAfter(60 * 60_000).build());
    }

    private static void sound(Context c, JSONObject r, boolean loud) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        String id = r.optString("id"), hour = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(r.optLong("at")));
        boolean alarm = r.optString("kind").equals("alarm");
        NotificationChannel channel = new NotificationChannel(loud ? LOUD : MISSED, c.getString(loud ? R.string.clock_channel : R.string.clock_missed), loud ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_LOW);
        if (loud) {
            Uri tone = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            // As an alarm it sounds with the phone silenced.
            channel.setSound(tone != null ? tone : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 600, 500 });
            channel.setBypassDnd(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        }
        n.createNotificationChannel(channel);
        String name = r.optString("name"), kind = c.getString(alarm ? R.string.clock_alarm : R.string.clock_timer);
        Notification.Builder b = new Notification.Builder(c, loud ? LOUD : MISSED)
            .setSmallIcon(R.drawable.ic_gauge)
            .setContentTitle(name.isEmpty() ? kind : name)
            .setContentText(loud ? kind + " · " + hour : c.getString(R.string.clock_rang, hour))
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(open(c))
            .setAutoCancel(!loud);
        if (loud) b.setOngoing(true).setFullScreenIntent(open(c), true)
            .addAction(new Notification.Action.Builder(null, c.getString(R.string.clock_done), does(c, DONE, id)).build())
            .addAction(new Notification.Action.Builder(null, c.getString(R.string.clock_more), does(c, MORE, id)).build());
        Notification x = b.build();
        if (loud) {
            // Again and again until it is answered.
            x.flags |= Notification.FLAG_INSISTENT;
            c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + ENOUGH, does(c, HUSH, id));
        }
        n.notify(TAG + id, ID, x);
    }
}
