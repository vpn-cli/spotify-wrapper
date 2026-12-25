package fm.punkrose.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Shader;
import android.media.AudioManager;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Asks punkrose which song plays. While there is sound it asks about every 45 seconds, and soon after the end of
 * the song. Without sound it stops, and Android starts it again each half hour (res/xml/song_widget.xml).
 */
public final class SongJob extends JobService {
    private static final int ID = 1;
    private static final long STEP_MS = 45_000;
    private static final long SHORTEST_MS = 10_000;
    /** The page sends the next song 3 seconds after it starts. */
    private static final long AFTER_SONG_MS = 6_000;
    private static final int COVER_PX = 300;
    private static final int MAX_BYTES = 4_000_000;

    static void plan(Context context, long delayMs) {
        if (!SongWidget.isPlaced(context) || !SongWidget.kept(context).contains("key")) return;
        context.getSystemService(JobScheduler.class).schedule(
            new JobInfo.Builder(ID, new ComponentName(context, SongJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setMinimumLatency(delayMs)
                .setOverrideDeadline(delayMs + 5_000)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                ask(this);
            } catch (IOException | JSONException | RuntimeException e) {
                Log.w("punkrose", "No answer. The widget keeps its last song.", e);
            }
            SongWidget.draw(this);
            // First the end of this job: a new plan with the same number would stop it.
            jobFinished(params, false);
            planNext(this);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    private static void planNext(Context context) {
        SharedPreferences kept = SongWidget.kept(context);
        long now = System.currentTimeMillis();
        boolean hasSound = context.getSystemService(AudioManager.class).isMusicActive();
        if (hasSound) kept.edit().putBoolean("isSilent", false).apply();
        if (!hasSound && now > kept.getLong("watchUntil", 0)) return;
        long left = kept.getLong("endsAt", 0) - now;
        plan(context, Math.max(SHORTEST_MS, left > 0 ? Math.min(STEP_MS, left + AFTER_SONG_MS) : STEP_MS));
    }

    private static void ask(Context context) throws IOException, JSONException {
        SharedPreferences kept = SongWidget.kept(context);
        String key = kept.getString("key", null);
        if (key == null) return;
        HttpURLConnection call = connect(Site.URL + "/api/widget/feed");
        call.setRequestProperty("Authorization", "Bearer " + key);
        int status = call.getResponseCode();
        if (status == 401) {
            // Turned off in punkrose, or connected again with a new key.
            kept.edit().clear().apply();
            SongWidget.coverFile(context).delete();
            return;
        }
        if (status != 200) throw new IOException("The feed answered " + status);
        JSONObject song = new JSONObject(new String(read(call), StandardCharsets.UTF_8)).optJSONObject("song");
        if (song == null) return;
        String cover = song.isNull("cover") ? null : song.getString("cover");
        SharedPreferences.Editor edit = kept.edit()
            .putString("title", song.getString("title"))
            .putString("artist", song.optString("artist"))
            .putLong("endsAt", Instant.parse(song.getString("endsAt")).toEpochMilli());
        if (cover == null) {
            edit.remove("cover");
        } else if (!cover.equals(kept.getString("cover", null))) {
            try {
                keepCover(context, read(connect(cover)));
                edit.putString("cover", cover);
            } catch (IOException e) {
                Log.w("punkrose", "No cover", e);
                edit.remove("cover");
            }
        }
        edit.apply();
    }

    private static HttpURLConnection connect(String address) throws IOException {
        HttpURLConnection call = (HttpURLConnection) new URL(address).openConnection();
        call.setConnectTimeout(8_000);
        call.setReadTimeout(8_000);
        // The key must not follow a redirect to another place.
        call.setInstanceFollowRedirects(false);
        return call;
    }

    private static byte[] read(HttpURLConnection call) throws IOException {
        try (InputStream in = call.getInputStream()) {
            java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream();
            byte[] part = new byte[16_384];
            for (int n; (n = in.read(part)) > 0; ) {
                all.write(part, 0, n);
                if (all.size() > MAX_BYTES) throw new IOException("Too large");
            }
            return all.toByteArray();
        } finally {
            call.disconnect();
        }
    }

    /** The whole cover with the white paper edge of punkrose. */
    private static void keepCover(Context context, byte[] bytes) throws IOException {
        Bitmap picture = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (picture == null) throw new IOException("Not a picture");
        float edge = COVER_PX * 0.045f;
        float size = COVER_PX - 2 * edge;
        Bitmap sticker = Bitmap.createBitmap(COVER_PX, COVER_PX, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(sticker);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setColor(Color.WHITE);
        canvas.drawRoundRect(0, 0, COVER_PX, COVER_PX, COVER_PX * 0.2f, COVER_PX * 0.2f, paint);
        Bitmap scaled = Bitmap.createScaledBitmap(picture, Math.round(size), Math.round(size), true);
        paint.setShader(new BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        canvas.translate(edge, edge);
        canvas.drawRoundRect(0, 0, size, size, COVER_PX * 0.16f, COVER_PX * 0.16f, paint);
        File made = new File(context.getFilesDir(), "cover.new");
        try (FileOutputStream out = new FileOutputStream(made)) {
            sticker.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        if (!made.renameTo(SongWidget.coverFile(context))) throw new IOException("The cover was not kept");
    }
}
