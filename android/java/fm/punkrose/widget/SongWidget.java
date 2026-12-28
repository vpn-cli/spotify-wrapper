package fm.punkrose.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import java.io.File;

/**
 * The player widget. The three widgets differ only in the size that they start with: each one can be made larger and
 * smaller, and the look follows its size (Look.java). The buttons do what the buttons of a headset do.
 */
public class SongWidget extends AppWidgetProvider {
    static final String PLAY = "fm.punkrose.widget.PLAY", PAUSE = "fm.punkrose.widget.PAUSE";
    static final String NEXT = "fm.punkrose.widget.NEXT", BACK = "fm.punkrose.widget.BACK";
    static final Class<?>[] KINDS = {SongWidget.class, MemoryWidget.class, RecordWidget.class};
    private static final long ANSWER_MS = 3_000;
    /** The next song can start a moment after the end of this one. */
    private static final long BETWEEN_SONGS_MS = 15_000;
    /** After a pause Chrome holds its sound open for 10 seconds more. That is not the sound of another app. */
    static final long CHROME_LETS_GO_MS = 13_000;

    static SharedPreferences kept(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static File coverFile(Context context) {
        return new File(context.getFilesDir(), "cover");
    }

    static File memoryFile(Context context) {
        return new File(context.getFilesDir(), "memory");
    }

    static boolean isPlaced(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Class<?> kind : KINDS) if (manager.getAppWidgetIds(new ComponentName(context, kind)).length > 0) return true;
        return false;
    }

    static boolean hasSound(Context context) {
        return context.getSystemService(AudioManager.class).isMusicActive();
    }

    /** The sound can be a video, or another music app. It is ours only while punkrose says that its song plays. */
    static boolean isPlaying(Context context) {
        SharedPreferences kept = kept(context);
        return kept.getBoolean("isPlaying", false) && System.currentTimeMillis() < kept.getLong("endsAt", 0) + BETWEEN_SONGS_MS && hasSound(context);
    }

    /** Play would go to that app, and not to punkrose. */
    static boolean isOtherAppPlaying(Context context) {
        long pausedAt = kept(context).getLong("pausedAt", 0), now = System.currentTimeMillis();
        boolean isOurRest = now >= pausedAt && now < pausedAt + CHROME_LETS_GO_MS;
        return hasSound(context) && !isPlaying(context) && !isOurRest;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        aside(() -> Board.draw(context));
        SongJob.plan(context, 0);
    }

    /** Made larger or smaller, or the phone was turned. */
    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        aside(() -> Board.draw(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = String.valueOf(intent.getAction());
        switch (action) {
            case PLAY -> aside(() -> play(context));
            case PAUSE -> aside(() -> pause(context));
            case NEXT, BACK -> aside(() -> skip(context, action.equals(NEXT)));
            default -> super.onReceive(context, intent);
        }
    }

    /** Off the main thread: a picture takes a moment. */
    private void aside(Runnable work) {
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                work.run();
            } finally {
                if (result != null) result.finish();
            }
        }).start();
    }

    private static void press(Context context, int code) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
    }

    /**
     * Play goes to the app that made sound last, as from a headset. No permission is needed for that. The button
     * does what its icon shows: the sound itself can go on for a moment after a pause.
     */
    private static void play(Context context) {
        if (isOtherAppPlaying(context)) {
            // The button becomes an arrow that opens punkrose.
            Board.draw(context);
            return;
        }
        keep(context, true);
        Board.draw(context, true, false);
        press(context, KeyEvent.KEYCODE_MEDIA_PLAY);
        long end = SystemClock.elapsedRealtime() + ANSWER_MS;
        while (!hasSound(context) && SystemClock.elapsedRealtime() < end) SystemClock.sleep(150);
        // No sound came: punkrose is closed. Then the button opens it.
        boolean isSilent = !hasSound(context);
        kept(context).edit().putBoolean("isSilent", isSilent).apply();
        if (isSilent) {
            keep(context, false);
            Board.draw(context, false, true);
        }
        SongJob.lookSoon(context);
    }

    private static void pause(Context context) {
        keep(context, false);
        Board.draw(context, false, false);
        press(context, KeyEvent.KEYCODE_MEDIA_PAUSE);
        SongJob.lookSoon(context);
    }

    private static void skip(Context context, boolean isNext) {
        press(context, isNext ? KeyEvent.KEYCODE_MEDIA_NEXT : KeyEvent.KEYCODE_MEDIA_PREVIOUS);
        SongJob.lookSoon(context);
    }

    /** What the button just did, until punkrose itself tells it. The time in the song stands still during a pause. */
    private static void keep(Context context, boolean isPlaying) {
        SharedPreferences kept = kept(context);
        long now = System.currentTimeMillis(), startedAt = kept.getLong("startedAt", now), endsAt = kept.getLong("endsAt", now);
        SharedPreferences.Editor edit = kept.edit().putBoolean("isPlaying", isPlaying).putLong("heardAt", now).putLong("pressedAt", now);
        if (!isPlaying) edit.putLong("pausedAt", now);
        if (isPlaying) {
            long pause = Math.max(0, now - kept.getLong("heardAt", now));
            edit.putLong("startedAt", startedAt + pause).putLong("endsAt", endsAt + pause);
        }
        edit.apply();
    }
}
