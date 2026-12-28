package fm.punkrose.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.PowerManager;
import android.util.Log;
import java.io.ByteArrayOutputStream;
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
 * Asks punkrose which song plays: when the person leaves punkrose, after a button, about every 45 seconds while the
 * song plays and the screen is on, and soon after its end. Without sound it stops, and Android starts it again each half hour
 * (res/xml/*_widget.xml).
 */
public final class SongJob extends JobService {
    private static final int ID = 1;
    private static final long STEP_MS = 45_000;
    /** While another app plays, only a look now and then: the person can change to punkrose. */
    private static final long SLOW_STEP_MS = 120_000;
    private static final long SHORTEST_MS = 5_000;
    /** The page sends the next song 3 seconds after it starts, and a pause as well. */
    private static final long PAGE_SENDS_MS = 4_000;
    private static final long AFTER_SONG_MS = 6_000;
    private static final long BUTTON_WINS_MS = 20_000;
    private static final long WATCH_MS = 20 * 60_000;
    private static final long FIRST_LOOK_MS = 15_000;
    private static final int MAX_BYTES = 4_000_000;

    /** punkrose opens: a song can start in the next minutes, so the job goes on without sound for a while. */
    static void watch(Context context) {
        SongWidget.kept(context).edit().putBoolean("isSilent", false).putLong("watchUntil", System.currentTimeMillis() + WATCH_MS).apply();
        plan(context, FIRST_LOOK_MS);
    }

    /** The person leaves punkrose, maybe to look at the widget. The last tap there can still be on its way. */
    static void lookNow(Context context) {
        SongWidget.kept(context).edit().putLong("soonUntil", System.currentTimeMillis() + PAGE_SENDS_MS).apply();
        plan(context, 0);
    }

    static void lookSoon(Context context) {
        SongWidget.kept(context).edit().putLong("soonUntil", System.currentTimeMillis() + 2 * PAGE_SENDS_MS).apply();
        plan(context, PAGE_SENDS_MS);
    }

    static void plan(Context context, long delayMs) {
        if (!SongWidget.isPlaced(context) || !SongWidget.kept(context).contains("key")) return;
        context.getSystemService(JobScheduler.class).schedule(
            new JobInfo.Builder(ID, new ComponentName(context, SongJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setMinimumLatency(delayMs)
                .setOverrideDeadline(delayMs + 5_000)
                .build());
    }

    /** Nobody sees the widget while the screen is off. Then the battery pays only for a new song. */
    private static boolean canRest(Context context) {
        SharedPreferences kept = SongWidget.kept(context);
        long now = System.currentTimeMillis();
        return !context.getSystemService(PowerManager.class).isInteractive() && SongWidget.isPlaying(context)
            && now < kept.getLong("endsAt", 0) && now > kept.getLong("soonUntil", 0);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            if (!canRest(this)) {
                try {
                    ask(this);
                } catch (IOException | JSONException | RuntimeException e) {
                    Log.w("punkrose", "No answer. The widget keeps its last song.", e);
                }
                Board.draw(this);
            }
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
        boolean hasSound = SongWidget.hasSound(context), isPlaying = SongWidget.isPlaying(context), isSoon = now < kept.getLong("soonUntil", 0);
        if (isPlaying) kept.edit().putBoolean("isSilent", false).apply();
        if (!hasSound && !isSoon && now > kept.getLong("watchUntil", 0)) return;
        long step = isSoon ? SHORTEST_MS : hasSound && !isPlaying ? SLOW_STEP_MS : STEP_MS;
        long left = kept.getLong("endsAt", 0) - now;
        if (isPlaying) step = Math.min(step, Math.max(0, left) + AFTER_SONG_MS);
        plan(context, Math.max(SHORTEST_MS, step));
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
            SongWidget.memoryFile(context).delete();
            return;
        }
        if (status != 200) throw new IOException("The feed answered " + status);
        JSONObject feed = new JSONObject(new String(read(call), StandardCharsets.UTF_8));
        SharedPreferences.Editor edit = kept.edit();
        JSONObject song = feed.optJSONObject("song"), memory = feed.optJSONObject("memory");
        if (song != null) {
            edit.putString("title", song.getString("title")).putString("artist", song.optString("artist"))
                .putInt("colour", colour(feed.isNull("colour") ? "" : feed.optString("colour")));
            long pressedAt = kept.getLong("pressedAt", 0), heardAt = time(song, "heardAt");
            // The page did not tell yet what the button of the widget did a moment ago.
            boolean isOld = heardAt < pressedAt && System.currentTimeMillis() < pressedAt + BUTTON_WINS_MS;
            if (!isOld) {
                boolean isPlaying = "playing".equals(feed.optString("state"));
                // A pause that the button did not make. The time is of this phone, as the server's clock can be ahead of it.
                boolean isNews = kept.getBoolean("isPlaying", false) || heardAt > kept.getLong("heardAt", 0) + SongWidget.CHROME_LETS_GO_MS;
                if (!isPlaying && isNews) edit.putLong("pausedAt", System.currentTimeMillis());
                edit.putBoolean("isPlaying", isPlaying).putLong("heardAt", heardAt)
                    .putLong("startedAt", time(song, "startedAt")).putLong("endsAt", time(song, "endsAt"));
            }
            keepPicture(kept, edit, "cover", song.isNull("cover") ? null : song.getString("cover"), SongWidget.coverFile(context));
        }
        if (memory != null) {
            edit.putString("memory", memory.getString("note")).putString("memoryDate", memory.optString("dateLabel"));
            keepPicture(kept, edit, "memoryCover", memory.isNull("cover") ? null : memory.getString("cover"), SongWidget.memoryFile(context));
        }
        edit.apply();
    }

    private static long time(JSONObject song, String name) throws JSONException {
        return Instant.parse(song.getString(name)).toEpochMilli();
    }

    private static int colour(String hex) {
        return hex.matches("#[0-9a-fA-F]{6}") ? Color.parseColor(hex) : Palette.PINK;
    }

    /** A picture is loaded once. Without it the widget paints its own. */
    private static void keepPicture(SharedPreferences kept, SharedPreferences.Editor edit, String name, String address, File file) {
        if (address != null && address.equals(kept.getString(name, null)) && file.exists()) return;
        edit.remove(name);
        if (address == null) return;
        File made = new File(file.getPath() + ".new");
        try {
            byte[] bytes = read(connect(address));
            BitmapFactory.Options look = new BitmapFactory.Options();
            look.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, look);
            if (look.outWidth < 1 || look.outWidth > 2_000 || look.outHeight > 2_000) throw new IOException("Not a cover");
            try (FileOutputStream out = new FileOutputStream(made)) {
                out.write(bytes);
            }
            if (!made.renameTo(file)) throw new IOException("The picture was not kept");
            edit.putString(name, address);
        } catch (IOException e) {
            Log.w("punkrose", "No picture", e);
        }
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
            ByteArrayOutputStream all = new ByteArrayOutputStream();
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
}
