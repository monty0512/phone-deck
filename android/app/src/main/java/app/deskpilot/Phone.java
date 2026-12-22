package app.deskpilot;

import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.util.Size;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** What the batch 4 widgets need from the phone itself: its albums, speech, place names and Google Home. */
final class Phone {
    private Phone() { }

    /** Two short buzzes, for an alert. */
    static void buzz(Context c) {
        android.os.Vibrator v = c.getSystemService(android.os.Vibrator.class);
        if (v != null && v.hasVibrator()) v.vibrate(android.os.VibrationEffect.createWaveform(new long[] { 0, 120, 80, 120 }, -1));
    }

    /** The touch of a button. */
    static void tick(Context c) {
        android.os.Vibrator v = c.getSystemService(android.os.Vibrator.class);
        if (v != null && v.hasVibrator()) v.vibrate(android.os.VibrationEffect.createPredefined(android.os.VibrationEffect.EFFECT_CLICK));
    }

    /** Opens Phone Deck's own page in the phone's browser, and no other. */
    static boolean browse(Context c, String url) {
        if (url == null || !url.matches("https://github\\.com/monty0512/phone-deck(/[\\w./-]*)?")) return false;
        try { c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; } catch (Exception e) { return false; }
    }

    private static boolean canReadPhotos(Context c) {
        String need = android.os.Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE;
        return c.checkSelfPermission(need) == PackageManager.PERMISSION_GRANTED;
    }

    /** The phone's albums: [{id, name, count}], or {"need":"permission"} after asking for it. */
    static String albums(Context c, Runnable ask) {
        if (!canReadPhotos(c)) { ask.run(); return "{\"need\":\"permission\"}"; }
        Map<String, JSONObject> found = new LinkedHashMap<>();
        String[] cols = { MediaStore.Images.Media.BUCKET_ID, MediaStore.Images.Media.BUCKET_DISPLAY_NAME };
        try (Cursor k = c.getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols, null, null, MediaStore.Images.Media.DATE_TAKEN + " DESC")) {
            while (k != null && k.moveToNext()) {
                String id = k.getString(0), name = k.getString(1);
                if (id == null) continue;
                JSONObject a = found.get(id);
                if (a == null) found.put(id, a = new JSONObject().put("id", id).put("name", name == null ? "" : name).put("count", 0));
                a.put("count", a.optInt("count") + 1);
            }
        } catch (Exception ignored) { }
        return new JSONArray(found.values()).toString();
    }

    /** The photos of one album, newest first: [{id, taken}], at most 3000. */
    static String photos(Context c, String album) {
        JSONArray out = new JSONArray();
        if (!canReadPhotos(c) || album == null || !album.matches("-?\\d{1,20}")) return out.toString();
        String[] cols = { MediaStore.Images.Media._ID, MediaStore.Images.Media.DATE_TAKEN };
        try (Cursor k = c.getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols,
                MediaStore.Images.Media.BUCKET_ID + "=?", new String[] { album }, MediaStore.Images.Media.DATE_TAKEN + " DESC")) {
            while (k != null && k.moveToNext() && out.length() < 3000)
                out.put(new JSONObject().put("id", k.getLong(0)).put("taken", k.isNull(1) ? JSONObject.NULL : k.getLong(1)));
        } catch (Exception ignored) { }
        return out.toString();
    }

    /** One gallery photo made small (Android turns it upright), for /phone-photo/<id>. */
    static WebResourceResponse photo(Context c, String id, String maxText) {
        try {
            if (!canReadPhotos(c) || !id.matches("\\d{1,20}")) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            int max = 1600;
            try { max = Math.max(200, Math.min(2400, Integer.parseInt(maxText))); } catch (Exception ignored) { }
            Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, Long.parseLong(id));
            Bitmap b = c.getContentResolver().loadThumbnail(uri, new Size(max, max), null);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.JPEG, 84, out);
            b.recycle();
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Cache-Control", "private, max-age=3600");
            return new WebResourceResponse("image/jpeg", null, 200, "OK", headers, new ByteArrayInputStream(out.toByteArray()));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    /** The town (or area) at a point, from Android's geocoder; "" when it doesn't know. */
    @SuppressWarnings("deprecation")
    static String place(Context c, double lat, double lon, String lang) {
        try {
            if (!android.location.Geocoder.isPresent() || Math.abs(lat) > 90 || Math.abs(lon) > 180) return "";
            Locale l = lang != null && lang.matches("[a-z]{2}") ? new Locale(lang) : Locale.getDefault();
            java.util.List<android.location.Address> found = new android.location.Geocoder(c, l).getFromLocation(lat, lon, 1);
            if (found == null || found.isEmpty()) return "";
            android.location.Address a = found.get(0);
            String town = a.getLocality() != null ? a.getLocality() : a.getSubAdminArea() != null ? a.getSubAdminArea() : a.getAdminArea();
            return town == null ? "" : town;
        } catch (Exception e) { return ""; }
    }

    private static TextToSpeech voice;
    private static boolean voiceReady;
    private static String waiting, waitingLang;

    /** Reads a translation aloud in its language, with the phone's own voice. */
    static void speak(Context c, String text, String lang) {
        if (text == null || text.isEmpty() || text.length() > 2000) return;
        if (voice == null) {
            waiting = text; waitingLang = lang;
            voice = new TextToSpeech(c.getApplicationContext(), status -> {
                voiceReady = status == TextToSpeech.SUCCESS;
                if (voiceReady && waiting != null) { say(waiting, waitingLang); waiting = null; }
            });
            return;
        }
        if (voiceReady) say(text, lang); else { waiting = text; waitingLang = lang; }
    }
    private static void say(String text, String lang) {
        if (lang != null && lang.matches("[a-z]{2,3}(-[A-Za-z]{2,4})?")) voice.setLanguage(Locale.forLanguageTag(lang));
        voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "phonedeck");
    }

    /** Opens the Google Home app, or its page in the Play Store when it isn't installed. */
    static boolean openHome(Context c) {
        String pkg = "com.google.android.apps.chromecast.app";
        Intent open = c.getPackageManager().getLaunchIntentForPackage(pkg);
        try {
            if (open == null) open = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(open);
            return true;
        } catch (Exception e) { return false; }
    }
}
