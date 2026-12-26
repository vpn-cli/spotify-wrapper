package fm.punkrose.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Puts what the app knows on all widgets: each one by its own size, for the light and the dark mode of the phone. */
final class Board {
    /** Android takes pictures of 1.5 screens for one widget, and no more. The buttons need a part of it. */
    private static final double SCREENS = 1.5 * 0.88;
    /** The picture for the phone turned on its side. It is seldom seen. */
    private static final float OTHER_WAY = 0.55f;

    private final Context context;
    private final News news;
    private final Typeface bold, medium;
    private final Map<String, Bitmap> stickers = new HashMap<>();

    static void draw(Context context) {
        boolean isPlaying = SongWidget.isPlaying(context);
        // Another app makes sound now, and Play would go to that app.
        boolean isTaken = !isPlaying && SongWidget.hasSound(context);
        draw(context, isPlaying, isTaken || (!isPlaying && SongWidget.kept(context).getBoolean("isSilent", false)));
    }

    /** One at a time: a button and a new song can come together. */
    static synchronized void draw(Context context, boolean isPlaying, boolean opens) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Board board = null;
        for (Class<?> kind : SongWidget.KINDS) {
            for (int id : manager.getAppWidgetIds(new ComponentName(context, kind))) {
                if (board == null) board = new Board(context, isPlaying, opens);
                manager.updateAppWidget(id, board.views(sizes(manager, id, context.getResources().getDisplayMetrics().density)));
            }
        }
    }

    private Board(Context context, boolean isPlaying, boolean opens) {
        this.context = context;
        bold = context.getResources().getFont(R.font.fredoka_bold);
        medium = context.getResources().getFont(R.font.fredoka);
        news = news(isPlaying, opens);
    }

    private News news(boolean isPlaying, boolean opens) {
        SharedPreferences kept = SongWidget.kept(context);
        News made = new News();
        boolean isConnected = kept.contains("key");
        made.hasSong = isConnected && kept.contains("title");
        made.isPlaying = made.hasSong && isPlaying;
        made.opens = opens;
        made.title = made.hasSong ? kept.getString("title", "") : context.getString(isConnected ? R.string.empty_title : R.string.connect_title);
        made.words = made.hasSong ? kept.getString("artist", "") : context.getString(isConnected ? R.string.empty_words : R.string.connect_words);
        made.colour = made.hasSong ? kept.getInt("colour", Palette.PINK) : Palette.PINK;
        if (made.hasSong && kept.contains("cover")) made.cover = BitmapFactory.decodeFile(SongWidget.coverFile(context).getPath());
        long startedAt = kept.getLong("startedAt", 0), length = kept.getLong("endsAt", 0) - startedAt;
        long at = made.isPlaying ? System.currentTimeMillis() : kept.getLong("heardAt", startedAt);
        made.done = length > 0 ? Math.max(0, Math.min(1, (at - startedAt) / (float) length)) : 0;

        made.memoryTitle = context.getString(R.string.memory_title);
        made.memory = kept.getString("memory", context.getString(R.string.memory_empty));
        made.memoryDate = kept.getString("memoryDate", null);
        if (kept.contains("memoryCover")) made.memoryCover = BitmapFactory.decodeFile(SongWidget.memoryFile(context).getPath());
        return made;
    }

    // ── Sizes ────────────────────────────────────────────
    /** The sizes that the launcher can give this widget, in dp: for the phone upright, and on its side. */
    private static List<SizeF> sizes(AppWidgetManager manager, int id, float density) {
        Bundle options = manager.getAppWidgetOptions(id);
        List<SizeF> sizes = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 31) {
            for (SizeF size : exactSizes(options)) if (size.getWidth() > 0 && size.getHeight() > 0 && !sizes.contains(size)) sizes.add(size);
        }
        if (sizes.isEmpty()) {
            int narrow = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), wide = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
            int low = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), high = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            if (narrow > 0 && high > 0) sizes.add(new SizeF(narrow, high));
            if (wide > 0 && low > 0 && (wide != narrow || low != high)) sizes.add(new SizeF(wide, low));
        }
        if (sizes.isEmpty()) {
            AppWidgetProviderInfo info = manager.getAppWidgetInfo(id);
            sizes.add(info == null ? new SizeF(320, 160) : new SizeF(info.minWidth / density, info.minHeight / density));
        }
        return sizes;
    }

    @SuppressWarnings("deprecation") // the typed call came with Android 13
    private static List<SizeF> exactSizes(Bundle options) {
        List<SizeF> sizes = Build.VERSION.SDK_INT >= 33
            ? options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, SizeF.class)
            : options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
        return sizes == null ? new ArrayList<>() : sizes;
    }

    private RemoteViews views(List<SizeF> sizes) {
        DisplayMetrics screen = context.getResources().getDisplayMetrics();
        boolean isUpright = screen.heightPixels >= screen.widthPixels;
        SizeF main = sizes.get(0);
        for (SizeF size : sizes) if (isUpright == size.getWidth() < main.getWidth()) main = size;

        double pixels = 0;
        for (SizeF size : sizes) {
            float density = screen.density * (size == main ? 1 : OTHER_WAY);
            pixels += 2.0 * size.getWidth() * size.getHeight() * density * density; // light and dark
        }
        float fits = (float) Math.min(1, Math.sqrt(SCREENS * screen.widthPixels * screen.heightPixels / pixels));

        Map<SizeF, RemoteViews> all = new HashMap<>();
        for (SizeF size : sizes) all.put(size, both(size, screen.density * fits * (size == main ? 1 : OTHER_WAY), screen.density));
        if (all.size() == 1) return all.get(main);
        if (Build.VERSION.SDK_INT >= 31) return new RemoteViews(all);
        SizeF upright = sizes.get(0), onItsSide = sizes.get(1);
        return new RemoteViews(all.get(onItsSide), all.get(upright));
    }

    // ── One widget ───────────────────────────────────────
    /** The launcher shows one of the two: res/values(-night)/styles.xml. So the widget follows the phone at once. */
    private RemoteViews both(SizeF size, float sharp, float density) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        views.removeAllViews(R.id.day);
        views.addView(R.id.day, one(size, sharp, density, false));
        views.removeAllViews(R.id.night);
        views.addView(R.id.night, one(size, sharp, density, true));
        return views;
    }

    private RemoteViews one(SizeF size, float sharp, float density, boolean isDark) {
        Look look = new Look(news, size.getWidth(), size.getHeight(), sharp, isDark, bold, medium, this::sticker);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_side);
        boolean isConnected = SongWidget.kept(context).contains("key");
        PendingIntent open = PendingIntent.getActivity(context, isConnected ? 0 : 1,
            new Intent(context, isConnected ? OpenActivity.class : WidgetActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);

        String said = news.words.isEmpty() ? news.title : context.getString(R.string.said_song, news.title, news.words);
        if (look.kind == Look.Kind.MEMORY) said = context.getString(R.string.said_memory, said, news.memoryTitle, news.memory, news.memoryDate == null ? "" : news.memoryDate);
        views.setImageViewBitmap(R.id.paper, look.paper);
        views.setContentDescription(R.id.paper, said);
        views.setOnClickPendingIntent(R.id.paper, open);

        boolean opens = !news.hasSong || news.opens;
        part(views, R.id.button_box, R.id.button, look.button, look.buttonAt, size, density,
            opens ? open : tap(news.isPlaying ? SongWidget.PAUSE : SongWidget.PLAY), opens ? R.string.open : news.isPlaying ? R.string.pause : R.string.play);
        part(views, R.id.back_box, R.id.back, look.back, look.backAt, size, density, tap(SongWidget.BACK), R.string.back);
        part(views, R.id.next_box, R.id.next, look.next, look.nextAt, size, density, tap(SongWidget.NEXT), R.string.next);
        return views;
    }

    /** A widget has no free places. The box around the part fills the widget, and its padding pushes the part to its place. */
    private void part(RemoteViews views, int box, int part, Bitmap picture, RectF at, SizeF size, float density, PendingIntent onTap, int name) {
        if (picture == null) {
            views.setViewVisibility(box, View.GONE);
            return;
        }
        views.setViewPadding(box, Math.round(at.left * density), Math.round(at.top * density),
            Math.round((size.getWidth() - at.right) * density), Math.round((size.getHeight() - at.bottom) * density));
        views.setImageViewBitmap(part, picture);
        views.setContentDescription(part, context.getString(name));
        views.setOnClickPendingIntent(part, onTap);
    }

    private PendingIntent tap(String action) {
        Intent press = new Intent(context, SongWidget.class).setAction(action).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        return PendingIntent.getBroadcast(context, 0, press, PendingIntent.FLAG_IMMUTABLE);
    }

    private Bitmap sticker(String name) {
        return stickers.computeIfAbsent(name, of -> {
            BitmapFactory.Options asItIs = new BitmapFactory.Options();
            asItIs.inScaled = false;
            return BitmapFactory.decodeResource(context.getResources(), switch (of) {
                case "scooter" -> R.drawable.sticker_scooter;
                case "sitting" -> R.drawable.sticker_sitting;
                case "sleeping" -> R.drawable.sticker_sleeping;
                case "flower" -> R.drawable.sticker_flower;
                case "kitty" -> R.drawable.sticker_kitty;
                default -> R.drawable.sticker_tulips;
            }, asItIs);
        });
    }
}
