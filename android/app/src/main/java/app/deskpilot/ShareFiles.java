package app.deskpilot;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Lets the app chosen in the "share" menu read the one file being shared, and nothing else. */
public class ShareFiles extends ContentProvider {
    static final String APK = "application/vnd.android.package-archive";

    static File folder(Context c) {
        File dir = new File(c.getCacheDir(), "share");
        dir.mkdirs();
        return dir;
    }

    static Uri uri(String name) { return new Uri.Builder().scheme("content").authority("app.deskpilot.share").appendPath(name).build(); }

    private File file(Uri uri) throws FileNotFoundException {
        String name = uri.getLastPathSegment();
        if (uri.getPathSegments().size() != 1 || name == null || name.contains("/") || name.equals("..") || name.equals(".")) throw new FileNotFoundException();
        File f = new File(folder(getContext()), name);
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    /** What was left from the last time is not kept. */
    @Override public boolean onCreate() {
        File[] old = folder(getContext()).listFiles();
        if (old != null) for (File f : old) f.delete();
        return true;
    }
    @Override public String getType(Uri uri) { return String.valueOf(uri.getLastPathSegment()).endsWith(".apk") ? APK : "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri, String[] columns, String where, String[] args, String order) {
        try {
            File f = file(uri);
            MatrixCursor c = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
            c.addRow(new Object[] { f.getName(), f.length() });
            return c;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String where, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) { return 0; }
}
