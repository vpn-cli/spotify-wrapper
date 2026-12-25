package fm.punkrose.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.widget.RemoteViews;
import java.io.File;

/** The widget: cover, song and one button. The button does what the button of a headset does. */
public final class SongWidget extends AppWidgetProvider {
    private static final String PLAY = "fm.punkrose.widget.PLAY";
    private static final String PAUSE = "fm.punkrose.widget.PAUSE";
    private static final long ANSWER_MS = 3_000;
    /** The page sends a pause or a new song after 3 seconds. */
    private static final long PAGE_SENDS_MS = 5_000;

    static SharedPreferences kept(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static File coverFile(Context context) {
        return new File(context.getFilesDir(), "cover.png");
    }

    static boolean isPlaced(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, SongWidget.class)).length > 0;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        draw(context);
        SongJob.plan(context, 0);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        boolean plays = PLAY.equals(intent.getAction());
        if (!plays && !PAUSE.equals(intent.getAction())) {
            super.onReceive(context, intent);
            return;
        }
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                press(context, plays);
            } finally {
                result.finish();
            }
        }).start();
    }

    /**
     * Play and Pause go to the app that made sound last, as from a headset. No permission is needed for that.
     * The button does what its icon shows: the sound itself can go on for a moment after a pause.
     */
    private static void press(Context context, boolean plays) {
        AudioManager audio = context.getSystemService(AudioManager.class);
        draw(context, plays);
        int code = plays ? KeyEvent.KEYCODE_MEDIA_PLAY : KeyEvent.KEYCODE_MEDIA_PAUSE;
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
        if (plays) {
            long end = SystemClock.elapsedRealtime() + ANSWER_MS;
            while (!audio.isMusicActive() && SystemClock.elapsedRealtime() < end) SystemClock.sleep(150);
            // No sound came: punkrose is closed. Then the button opens it.
            boolean isSilent = !audio.isMusicActive();
            kept(context).edit().putBoolean("isSilent", isSilent).apply();
            if (isSilent) draw(context, false);
        }
        SongJob.plan(context, PAGE_SENDS_MS);
    }

    static void draw(Context context) {
        draw(context, context.getSystemService(AudioManager.class).isMusicActive());
    }

    private static void draw(Context context, boolean isPlaying) {
        SharedPreferences kept = kept(context);
        boolean isConnected = kept.contains("key");
        String title = kept.getString("title", null);
        boolean opens = !isConnected || title == null || (!isPlaying && kept.getBoolean("isSilent", false));

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        views.setTextViewText(R.id.title, !isConnected ? context.getString(R.string.connect_title) : title == null ? context.getString(R.string.empty_title) : title);
        views.setTextViewText(R.id.artist, !isConnected ? context.getString(R.string.connect_words) : title == null ? context.getString(R.string.empty_words) : kept.getString("artist", ""));
        Bitmap cover = isConnected && title != null && kept.contains("cover") ? BitmapFactory.decodeFile(coverFile(context).getPath()) : null;
        if (cover == null) views.setImageViewResource(R.id.cover, R.drawable.app_icon);
        else views.setImageViewBitmap(R.id.cover, cover);
        views.setImageViewResource(R.id.button, opens ? R.drawable.ic_open : isPlaying ? R.drawable.ic_pause : R.drawable.ic_play);
        views.setContentDescription(R.id.button, context.getString(opens ? R.string.open : isPlaying ? R.string.pause : R.string.play));

        Intent toOpen = new Intent(context, isConnected ? OpenActivity.class : MainActivity.class);
        PendingIntent open = PendingIntent.getActivity(context, 0, toOpen, PendingIntent.FLAG_IMMUTABLE);
        Intent toPress = new Intent(context, SongWidget.class).setAction(isPlaying ? PAUSE : PLAY).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        views.setOnClickPendingIntent(R.id.card, open);
        views.setOnClickPendingIntent(R.id.button, opens ? open : PendingIntent.getBroadcast(context, 0, toPress, PendingIntent.FLAG_IMMUTABLE));
        AppWidgetManager.getInstance(context).updateAppWidget(new ComponentName(context, SongWidget.class), views);
    }
}
