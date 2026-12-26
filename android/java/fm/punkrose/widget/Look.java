package fm.punkrose.widget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.RectF;
import android.graphics.Typeface;

/**
 * One widget as pictures: the paper with everything on it, and the parts that go down under a finger.
 * Android lets a widget show only simple views and no font of our own, so punkrose draws it.
 */
final class Look {
    /** Pictures of the friends, by their names in android/build.sh. */
    interface Stickers {
        Bitmap get(String name);
    }

    enum Kind { STRIP, RECORD, PLAYER, MEMORY }

    /** The sizes in the drawings of the look. A real widget is scaled to them, and a card fills what is left. */
    private static final float PLAYER_W = 360, PLAYER_H = 176, MEMORY_H = 384, STRIP_H = 88, RECORD_W = 176, RECORD_H = 188;

    final Kind kind;
    final Palette palette;
    Bitmap paper, button, back, next;
    /** Where the parts are, in dp. Null when the widget does not have it. */
    RectF buttonAt, backAt, nextAt;

    private final News news;
    private final Stickers stickers;
    private final Typeface bold, medium;
    private final float scale, density;
    private float left, top;
    private Painter paint;

    /** The height where the drawing is as wide as a place of `w` dp. */
    static float wholeHeight(Kind kind, float w) {
        return switch (kind) {
            case PLAYER -> w * PLAYER_H / PLAYER_W;
            case MEMORY -> w * MEMORY_H / PLAYER_W;
            case RECORD -> w * RECORD_H / RECORD_W;
            case STRIP -> STRIP_H;
        };
    }

    /** w and h in dp. `density` is the pixels in one dp. */
    Look(Kind kind, News news, float w, float h, float density, boolean isDark, Typeface bold, Typeface medium, Stickers stickers) {
        this.kind = kind;
        this.news = news;
        this.stickers = stickers;
        this.bold = bold;
        this.medium = medium;
        this.density = density;
        palette = new Palette(news.colour, isDark);
        scale = switch (kind) {
            case STRIP -> Math.min(1.25f, h / STRIP_H);
            case RECORD -> Math.min(w / RECORD_W, h / RECORD_H);
            case PLAYER -> Math.min(w / PLAYER_W, h / PLAYER_H);
            case MEMORY -> Math.min(w / PLAYER_W, h / MEMORY_H);
        };
        paper = Bitmap.createBitmap(Math.max(1, Math.round(w * density)), Math.max(1, Math.round(h * density)), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(paper);
        canvas.scale(density * scale, density * scale);
        paint = new Painter(canvas, palette, bold, medium);
        float wide = w / scale, high = h / scale;
        switch (kind) {
            case STRIP -> strip(wide, high);
            case RECORD -> record(wide, high);
            case PLAYER -> player(wide, (high - PLAYER_H) / 2, high - PLAYER_H);
            case MEMORY -> {
                float more = high - MEMORY_H;
                player(wide, 4 + more * .3f, more * .4f);
                paint.dashes(28, 187 + more * .5f, wide - 56);
                memory(wide, more * .75f);
            }
        }
    }

    private int icon() {
        return !news.hasSong || news.opens ? Painter.OPEN : news.isPlaying ? Painter.PAUSE : Painter.PLAY;
    }

    private void move(float x, float y) {
        left += x;
        top += y;
        paint.canvas.translate(x, y);
    }

    private RectF place(float x, float y, float w, float h) {
        return new RectF((left + x) * scale, (top + y) * scale, (left + x + w) * scale, (top + y + h) * scale);
    }

    private interface Drawing {
        void on(Painter painter);
    }

    /** A picture of its own for a part that a finger moves. */
    private Bitmap part(float w, float h, Drawing drawing) {
        Bitmap made = Bitmap.createBitmap(Math.max(1, Math.round(w * scale * density)), Math.max(1, Math.round(h * scale * density)), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(made);
        canvas.scale(density * scale, density * scale);
        drawing.on(new Painter(canvas, palette, bold, medium));
        return made;
    }

    private void button(float x, float y, float size) {
        paint.buttonBed(x, y, size);
        buttonAt = place(x - 2, y - 2, size + 4, size + 4);
        button = part(size + 4, size + 4, painter -> painter.buttonFace(2, 2, size, icon()));
    }

    /** x and y are the middle. The place for the finger is larger than the icon. */
    private void smallButton(boolean isNext, float x, float y, float w, float h) {
        if (news.opens) {
            // Nobody listens now. A tap there opens punkrose, as a tap on the paper does.
            smallIcon(paint, isNext, x, y, Palette.mix(palette.ink, palette.paper, .3f));
            return;
        }
        RectF at = place(x - w / 2, y - h / 2, w, h);
        Bitmap made = part(w, h, painter -> smallIcon(painter, isNext, w / 2, h / 2, palette.ink));
        if (isNext) {
            next = made;
            nextAt = at;
        } else {
            back = made;
            backAt = at;
        }
    }

    private static void smallIcon(Painter painter, boolean isNext, float x, float y, int colour) {
        painter.canvas.save();
        painter.canvas.translate(x - 9, y - 9);
        painter.canvas.scale(18 / 24f, 18 / 24f);
        painter.icon(isNext ? Painter.NEXT : Painter.BACK, colour);
        painter.canvas.restore();
    }

    // ── 4 x 2: the paper player ──────────────────────────
    private void player(float wide, float down, float more) {
        move(0, down);
        if (news.hasSong) song(wide, Math.min(60, more));
        else empty(wide);
        move(0, -down);
    }

    /** `more` is the height that is left. The cover grows with it, and the words and the buttons move apart. */
    private void song(float wide, float more) {
        boolean on = news.isPlaying;
        float size = 110 + more * .3f, col = 68 + size, w = wide - col - 20, up = more * .2f;
        paint.record(20 + size * (on ? .84f : .68f), 80, size * .455f, on ? 20 : 0);
        paint.sleeve(news.cover, 20, 80 - size / 2, size, -3);
        paint.tape(70, 68 - size / 2, 56, 16, -5);
        paint.line(news.title, col, 37 - up, w + 4, paint.letters(true, 19, palette.ink));
        paint.line(news.words, col, 55 - up, w, paint.letters(false, 13.5f, palette.ink2));
        move(0, up);
        paint.track(col, 91, w, news.done);
        float at = Math.max(4, Math.min(w - 10, w * news.done));
        if (on) paint.sticker(stickers.get("scooter"), col + at - 14, 62.5f, 27);
        else paint.sticker(stickers.get("sitting"), col + at - 15, 60, 29);
        paint.deck(col, 109, w, 38);
        smallButton(false, col + w * .16f, 128, w * .32f, 42);
        smallButton(true, col + w * .84f, 128, w * .32f, 42);
        button(col + w / 2 - 24.5f, 103, 49);
        move(0, -up);
    }

    /** Without a song, or before the app is connected. */
    private void empty(float wide) {
        float col = 158, w = wide - col - 24;
        paint.record(88, 84, 52, 20);
        paint.sticker(stickers.get("flower"), 54, 38, 70);
        paint.tape(70, 13, 56, 16, -5);
        paint.line(news.title, col, 48, w, paint.letters(true, 19, palette.ink));
        paint.lines(news.words, col, 69, w, 17.5f, 2, paint.letters(false, 14, palette.ink2));
        button(wide - 72, 101, 47);
    }

    // ── 4 x 1: the same player on one line ───────────────
    private void strip(float wide, float high) {
        float down = (high - STRIP_H) / 2;
        move(0, down);
        // The name of the song is worth more than the Next button.
        boolean hasNext = news.hasSong && !news.opens && wide > 300;
        float buttonX = hasNext ? wide - 114 : wide - 68;
        if (news.hasSong) {
            paint.record(news.isPlaying ? 69 : 62, 42, 28, 20);
            paint.sleeve(news.cover, 18, 11, 60, -3);
        } else {
            paint.record(48, 42, 27, 20);
            paint.sticker(stickers.get("flower"), 30, 17, 38);
        }
        float from = news.hasSong ? 107 : 88, w = buttonX - from - 8;
        if (w > 40) {
            paint.line(news.title, from, 38, w, paint.letters(true, 16, palette.ink));
            paint.line(news.words, from, 55, w, paint.letters(false, 13, palette.ink2));
        }
        button(buttonX, 18, 44);
        if (hasNext) {
            paint.deck(wide - 60, 21, 38, 38);
            smallButton(true, wide - 41, 40, 42, 46);
        }
        move(0, -down);
    }

    // ── 2 x 2: the little record player ──────────────────
    private void record(float wide, float high) {
        move((wide - RECORD_W) / 2, (high - RECORD_H) / 2);
        boolean on = news.isPlaying;
        paint.plinth(10, 18, 156, 147);
        paint.platter(78, 87, 63);
        if (news.hasSong) {
            paint.disc(news.cover, 78, 87, 58, on ? -14 : 0);
            paint.face(78, 87, 18.5f, on);
        } else {
            paint.sticker(stickers.get("kitty"), 34, 53, 88);
        }
        paint.arm(126, 25, 33, news.hasSong && on ? 25 : -4);
        if (news.hasSong && !on) paint.sticker(stickers.get("sleeping"), 36, 1, 74);
        paint.label(news.title, 66.5f, 163, 127, 23, -2, 12);
        button(123, 124, 47);
        move(-(wide - RECORD_W) / 2, -(high - RECORD_H) / 2);
    }

    // ── The lower half of 4 x 4: the memory of the day ───
    private void memory(float wide, float down) {
        move(0, down);
        float w = wide - 212;
        paint.line(news.memoryTitle, 30, 238, w, paint.letters(false, 14, palette.ink2));
        boolean isLong = news.memory.length() > 44;
        float size = isLong ? 16 : 19, step = size * 1.2f;
        float after = paint.lines(news.memory, 30, 248 + size * .84f, w, step, isLong ? 5 : 3, paint.letters(true, size, palette.ink));
        if (news.memoryDate != null) paint.line(news.memoryDate, 30, after + 5, w, paint.letters(false, 14, palette.ink2));
        paint.photo(null, wide - 154, 206, 122, 146, 6);
        paint.photo(news.memoryCover, wide - 168, 204, 126, 150, -3.5f);
        if (news.memoryCover == null) paint.sticker(stickers.get("kitty"), wide - 150, 236, 88);
        paint.tape(wide - 109, 204, 58, 17, -7);
        paint.sticker(stickers.get("tulips"), wide - 70, 300, 50);
        move(0, -down);
    }
}
