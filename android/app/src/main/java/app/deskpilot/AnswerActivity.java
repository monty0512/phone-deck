package app.deskpilot;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Before Android 12 a notification's button cannot ask for the unlock by itself, but Android does ask before it
 * opens a screen from a locked phone. This one shows nothing: it hands the answer to the service and closes.
 */
public class AnswerActivity extends Activity {
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent i = getIntent();
        if (saved == null && Watcher.ANSWER.equals(i.getAction())) {
            try { startService(new Intent(i).setClass(this, LinkService.class)); } catch (IllegalStateException ignored) { /* the PC left */ }
        }
        finish();
    }
}
