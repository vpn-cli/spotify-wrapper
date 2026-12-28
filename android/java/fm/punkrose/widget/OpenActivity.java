package fm.punkrose.widget;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** A tap on the widget. It brings punkrose back as it is, so the music plays on. */
public final class OpenActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        SongJob.watch(this);
        MainActivity.wants();
        // The same call as from the icon: Android then shows the app that is open, and does not start a second one.
        startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            .setClass(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
        finish();
    }
}
