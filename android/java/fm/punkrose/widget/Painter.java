package fm.punkrose.widget;

import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;
import android.graphics.Typeface;
import java.util.Random;

/** The paper, tape, records and stickers of punkrose. One unit is one point of the drawing; the canvas is scaled. */
final class Painter {
    private static final int WHITE = 0xFFFFFFFF;
    private static final Bitmap GRAIN = grain();

    final Canvas canvas;
    final Palette p;
    private final Typeface bold, medium;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    Painter(Canvas canvas, Palette palette, Typeface bold, Typeface medium) {
        this.canvas = canvas;
        this.p = palette;
        this.bold = bold;
        this.medium = medium;
    }

    // ── Small tools ──────────────────────────────────────
    private Paint fill(int colour) {
        paint.reset();
        paint.setFlags(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        paint.setColor(colour);
        return paint;
    }

    private Paint fill(Shader shader) {
        Paint made = fill(0xFF000000);
        made.setShader(shader);
        return made;
    }

    private Paint stroke(int colour, float width) {
        Paint made = fill(colour);
        made.setStyle(Paint.Style.STROKE);
        made.setStrokeWidth(width);
        made.setStrokeCap(Paint.Cap.ROUND);
        made.setStrokeJoin(Paint.Join.ROUND);
        return made;
    }

    /** `blur` as in a CSS shadow. */
    private Paint blurred(int colour, float alpha, float blur) {
        Paint made = fill(Palette.alpha(colour, alpha));
        float radius = (blur / 2 - .5f) / .57735f;
        if (radius > 0) made.setMaskFilter(new BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL));
        return made;
    }

    private void rounded(float x, float y, float w, float h, float radius, Paint with) {
        canvas.drawRoundRect(x, y, x + w, y + h, radius, radius, with);
    }

    private static Shader down(float y, float h, int top, int bottom) {
        return new LinearGradient(0, y, 0, y + h, top, bottom, Shader.TileMode.CLAMP);
    }

    /** Very light noise, so that the paper looks like paper. */
    private static Bitmap grain() {
        int size = 96;
        int[] dots = new int[size * size];
        Random random = new Random(7);
        for (int i = 0; i < dots.length; i++) {
            int strength = random.nextInt(16);
            dots[i] = strength << 24 | (random.nextBoolean() ? 0xFFFFFF : 0x3A1030);
        }
        return Bitmap.createBitmap(dots, size, size, Bitmap.Config.ARGB_8888);
    }

    private Shader grainShader() {
        BitmapShader shader = new BitmapShader(GRAIN, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT);
        Matrix smaller = new Matrix();
        smaller.setScale(.5f, .5f);
        shader.setLocalMatrix(smaller);
        return shader;
    }

    /** The whole picture in a box with round corners. */
    private void picture(Bitmap picture, float x, float y, float size, float radius) {
        BitmapShader shader = new BitmapShader(picture, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        float scale = size / Math.min(picture.getWidth(), picture.getHeight());
        Matrix place = new Matrix();
        place.setScale(scale, scale);
        place.postTranslate(x - (picture.getWidth() * scale - size) / 2, y - (picture.getHeight() * scale - size) / 2);
        shader.setLocalMatrix(place);
        rounded(x, y, size, size, radius, fill(shader));
    }

    // ── Words ────────────────────────────────────────────
    Paint letters(boolean isBold, float size, int colour) {
        Paint made = fill(colour);
        made.setTypeface(isBold ? bold : medium);
        made.setTextSize(size);
        return made;
    }

    /** One line. It ends in three dots when it is too long. `y` is the line that the letters stand on. */
    void line(String text, float x, float y, float width, Paint with) {
        canvas.drawText(cut(text, width, with), x, y, with);
    }

    static String cut(String text, float width, Paint with) {
        if (with.measureText(text) <= width) return text;
        int length = with.breakText(text, true, width - with.measureText("…"), null);
        // Never half of an emoji.
        if (length > 0 && Character.isHighSurrogate(text.charAt(length - 1))) length--;
        return text.substring(0, length).trim() + "…";
    }

    /** Several lines, broken between words. Gives the line after the last one. */
    float lines(String text, float x, float y, float width, float step, int most, Paint with) {
        String rest = text.trim().replaceAll("\\s+", " ");
        for (int i = 1; !rest.isEmpty(); i++) {
            int length = with.breakText(rest, true, width, null);
            if (i == most || length >= rest.length()) {
                line(rest, x, y, width, with);
                return y + step;
            }
            int space = rest.lastIndexOf(' ', length);
            if (space > 0) length = space;
            if (length < 1) length = 1;
            canvas.drawText(rest.substring(0, length).trim(), x, y, with);
            rest = rest.substring(length).trim();
            y += step;
        }
        return y;
    }

    // ── Paper ────────────────────────────────────────────
    void card(float x, float y, float w, float h, float radius) {
        rounded(x + 1, y + 7, w - 2, h - 2, radius, blurred(p.isDark ? 0xFF000000 : p.shadow, p.isDark ? .6f : .34f, 8));
        rounded(x, y + 4, w, h, radius, fill(p.paperLip));
        if (p.ring != 0) rounded(x - 1, y - 1, w + 2, h + 2, radius + 1, fill(p.ring));
        rounded(x, y, w, h, radius, fill(p.cardEdge));
        float slant = h * .2f;
        rounded(x + 3, y + 3, w - 6, h - 6, radius - 3, fill(new LinearGradient(x + w / 2 - slant / 2, y, x + w / 2 + slant / 2, y + h,
            new int[] {p.paper, p.bg, p.light}, new float[] {0, .46f, 1}, Shader.TileMode.CLAMP)));
        rounded(x + 3, y + 3, w - 6, h - 6, radius - 3, fill(grainShader()));
        rounded(x + 3.5f, y + 3.5f, w - 7, h - 7, radius - 3.5f, stroke(p.isDark ? 0x14FFFFFF : Palette.alpha(p.base, .16f), 1));
    }

    /** A piece of tape with teeth at both ends. x and y are its middle. */
    void tape(float x, float y, float w, float h, float turn) {
        canvas.save();
        canvas.rotate(turn, x, y);
        canvas.translate(x - w / 2, y - h / 2);
        Path piece = new Path();
        int teeth = 6;
        piece.moveTo(0, 0);
        for (int i = 0; i <= teeth; i++) piece.lineTo(w - (i % 2) * 2.5f, h / teeth * i);
        for (int i = teeth; i >= 0; i--) piece.lineTo((i % 2) * 2.5f, h / teeth * i);
        piece.close();
        canvas.save();
        canvas.translate(0, 1.2f);
        canvas.drawPath(piece, blurred(0xFF1E0A1E, .24f, 2.4f));
        canvas.restore();
        canvas.drawPath(piece, fill(p.tape));
        canvas.clipPath(piece);
        Paint stripe = stroke(p.isDark ? 0x17FFFFFF : 0x57FFFFFF, 2.8f);
        stripe.setStrokeCap(Paint.Cap.BUTT);
        for (float at = -h; at < w + h; at += 5.66f) canvas.drawLine(at, h, at + h, 0, stripe);
        canvas.restore();
    }

    /** Tape with words on it. */
    void label(String text, float x, float y, float w, float h, float turn, float size) {
        tape(x, y, w, h, turn);
        canvas.save();
        canvas.rotate(turn, x, y);
        Paint with = letters(true, size, p.ink);
        String shown = cut(text, w - 16, with);
        canvas.drawText(shown, x - with.measureText(shown) / 2, y + size * .34f, with);
        canvas.restore();
    }

    void dashes(float x, float y, float w) {
        Paint with = stroke(p.muted, 2.5f);
        for (float at = x; at < x + w; at += 9) canvas.drawLine(at, y, Math.min(at + 4, x + w), y, with);
    }

    /** A cut sticker with a soft shadow. `size` is its width. */
    void sticker(Bitmap sticker, float x, float y, float size) {
        if (sticker == null) return;
        float high = size * sticker.getHeight() / sticker.getWidth();
        Paint shade = fill(0xFF000000);
        shade.setColorFilter(new PorterDuffColorFilter(0xFF1E0A1E, PorterDuff.Mode.SRC_IN));
        shade.setAlpha(9);
        for (int i = 0; i < 12; i++) {
            float dx = (float) Math.cos(i * Math.PI / 6) * 1.7f, dy = (float) Math.sin(i * Math.PI / 6) * 1.7f + 2.2f;
            canvas.drawBitmap(sticker, null, new RectF(x + dx, y + dy, x + dx + size, y + dy + high), shade);
        }
        shade.setAlpha(60);
        canvas.drawBitmap(sticker, null, new RectF(x, y + .9f, x + size, y + .9f + high), shade);
        canvas.drawBitmap(sticker, null, new RectF(x, y, x + size, y + high), fill(0xFF000000));
    }

    // ── The cover in its sleeve, and the dark record behind it ──
    void sleeve(Bitmap cover, float x, float y, float size, float turn) {
        float edge = size * .036f, radius = size * .127f;
        canvas.save();
        canvas.rotate(turn, x + size / 2, y + size / 2);
        rounded(x + 3, y + 11, size - 6, size - 6, radius, blurred(p.shadow, .5f, 14));
        rounded(x, y + 2, size, size + 2, radius, blurred(p.shadow, .3f, 2.4f));
        rounded(x - .8f, y - .8f, size + 1.6f, size + 3.6f, radius, fill(Palette.alpha(p.shadow, .14f)));
        rounded(x, y, size, size + 2, radius, fill(p.edge));
        float inner = size - 2 * edge;
        if (cover != null) picture(cover, x + edge, y + edge, inner, radius - edge);
        else rounded(x + edge, y + edge, inner, inner, radius - edge, fill(down(y, size, p.withWhite(.5f), p.withWhite(.8f))));
        rounded(x + edge, y + edge, inner, inner, radius - edge, fill(new LinearGradient(x, y, x + size * .8f, y + size,
            new int[] {0x61FFFFFF, 0x52FFFFFF, 0x00FFFFFF, 0x00140519, 0x29140519}, new float[] {0, .1f, .34f, .78f, 1}, Shader.TileMode.CLAMP)));
        canvas.restore();
    }

    void record(float x, float y, float radius, float turn) {
        canvas.drawCircle(x, y + 6, radius - 2, blurred(p.shadow, .5f, 9));
        canvas.drawCircle(x, y + 1.6f, radius, blurred(p.shadow, .34f, 2.4f));
        canvas.drawCircle(x, y, radius, fill(Palette.mix(p.base, 0xFF170D18, .16f)));
        int groove = Palette.mix(p.base, 0xFF33202F, .26f);
        for (float r = radius * .38f; r < radius - 1; r += 2.6f) canvas.drawCircle(x, y, r, stroke(groove, 1));
        canvas.save();
        canvas.rotate(turn - 60, x, y);
        shine(x, y, radius, .34f, .2f);
        canvas.restore();
        canvas.drawCircle(x, y, radius * .35f, fill(p.withWhite(.5f)));
        canvas.drawCircle(x, y, radius * .325f, fill(p.base));
        canvas.drawCircle(x, y, radius * .045f, fill(WHITE));
        canvas.drawCircle(x, y, radius - .5f, stroke(0x24FFFFFF, 1));
    }

    /** Two pieces of light on a record. */
    private void shine(float x, float y, float radius, float strong, float weak) {
        int one = Palette.alpha(WHITE, strong), two = Palette.alpha(WHITE, weak), none = 0x00FFFFFF;
        canvas.drawCircle(x, y, radius, fill(new SweepGradient(x, y,
            new int[] {none, none, one, none, none, two, none, none}, new float[] {0, .07f, .13f, .2f, .57f, .635f, .7f, 1})));
    }

    // ── Buttons ──────────────────────────────────────────
    /** The strip of paper that the buttons lie on. */
    void deck(float x, float y, float w, float h) {
        rounded(x + 2, y + 8, w - 4, h - 4, h / 2, blurred(p.shadow, .3f, 8));
        rounded(x, y + 3, w, h, h / 2, fill(p.paperLip));
        rounded(x - 1, y - 1, w + 2, h + 2, h / 2 + 1, fill(p.muted));
        rounded(x, y, w, h, h / 2, fill(down(y, h, p.paper, Palette.mix(p.base, p.paper, .07f))));
    }

    /** What stays when a finger presses the round button: its lip and its shadow. */
    void buttonBed(float x, float y, float size) {
        rounded(x, y + 6, size, size, size / 2, blurred(p.isDark ? 0xFF000000 : p.shadow, .45f, 6));
        rounded(x, y + 4, size, size, size / 2, fill(p.lip));
    }

    /** The part that goes down with the finger. */
    void buttonFace(float x, float y, float size, int icon) {
        float r = size / 2, cx = x + r, cy = y + r;
        if (!p.isDark) canvas.drawCircle(cx, cy, r + 1, fill(p.withWhite(.4f)));
        canvas.drawCircle(cx, cy, r, fill(p.edge));
        canvas.drawCircle(cx, cy, r - 3, fill(new RadialGradient(cx, y, size * 1.02f,
            new int[] {p.withWhite(.74f), p.base, Palette.mix(p.base, 0xFF000000, .9f)}, new float[] {0, .58f, 1}, Shader.TileMode.CLAMP)));
        canvas.save();
        canvas.translate(cx - size * .23f, cy - size * .23f);
        canvas.scale(size * .46f / 24, size * .46f / 24);
        icon(icon, p.on);
        canvas.restore();
    }

    static final int PLAY = 0, PAUSE = 1, OPEN = 2, BACK = 3, NEXT = 4;

    /** An icon of 24 by 24. */
    void icon(int icon, int colour) {
        if (icon == PAUSE) {
            rounded(5.4f, 4, 4.8f, 16, 1.9f, fill(colour));
            rounded(13.8f, 4, 4.8f, 16, 1.9f, fill(colour));
            return;
        }
        Path shape = new Path();
        if (icon == OPEN) {
            shape.moveTo(4, 12);
            shape.lineTo(19, 12);
            shape.moveTo(13, 5.5f);
            shape.lineTo(19.5f, 12);
            shape.lineTo(13, 18.5f);
            canvas.drawPath(shape, stroke(colour, 3.4f));
            return;
        }
        float tip = icon == PLAY ? 20.6f : icon == NEXT ? 15 : 9, back = icon == PLAY ? 8.2f : icon == NEXT ? 5 : 19;
        float high = icon == PLAY ? 7.4f : 8;
        shape.moveTo(back, 12 - high);
        shape.lineTo(tip, 12);
        shape.lineTo(back, 12 + high);
        shape.close();
        canvas.drawPath(shape, fill(colour));
        canvas.drawPath(shape, stroke(colour, 2.2f));
        if (icon != PLAY) canvas.drawLine(24 - back, 4.4f, 24 - back, 19.6f, stroke(colour, 2.8f));
    }

    /** How far the song is. */
    void track(float x, float y, float w, float done) {
        rounded(x, y, w, 7, 3.5f, fill(Palette.mix(p.base, p.paper, .34f)));
        rounded(x + .5f, y + .5f, w - 1, 6, 3, stroke(Palette.alpha(p.shadow, .12f), 1));
        int top = p.isDark ? WHITE : Palette.mix(p.ink, WHITE, .8f), bottom = p.isDark ? p.withWhite(.5f) : p.ink;
        rounded(x, y, Math.max(7, w * done), 7, 3.5f, fill(down(y, 7, top, bottom)));
    }

    // ── The photo of the memory ──────────────────────────
    void photo(Bitmap picture, float x, float y, float w, float h, float turn) {
        canvas.save();
        canvas.rotate(turn, x + w / 2, y + h / 2);
        rounded(x + 2, y + 9, w - 4, h - 4, 4, blurred(p.shadow, .48f, 8));
        rounded(x, y + 2, w, h, 4, blurred(p.shadow, .22f, 2.4f));
        rounded(x - .75f, y - .75f, w + 1.5f, h + 1.5f, 4.5f, fill(Palette.alpha(p.shadow, .18f)));
        rounded(x, y, w, h, 4, fill(down(y, h, p.isDark ? 0xFFFBF3F7 : WHITE, p.isDark ? 0xFFEEE2E9 : 0xFFFBF6F8)));
        float size = w - 14;
        if (picture != null) picture(picture, x + 7, y + 7, size, 2);
        else rounded(x + 7, y + 7, size, size, 2, fill(down(y, size, p.withWhite(.22f), p.withWhite(.46f))));
        rounded(x + 7, y + 7, size, size, 2, fill(new LinearGradient(x, y, x + w * .5f, y + w * .4f, 0x52FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP)));
        rounded(x + 7.4f, y + 7.4f, size - .8f, size - .8f, 2, stroke(0x29140519, .75f));
        canvas.restore();
    }

    // ── The toy record player ────────────────────────────
    void plinth(float x, float y, float w, float h) {
        rounded(x + 1, y + 10, w - 2, h - 2, 39, blurred(p.isDark ? 0xFF000000 : p.shadow, p.isDark ? .6f : .4f, 9));
        if (!p.isDark) rounded(x - 1, y + 5, w + 2, h + 2, 41, fill(p.withWhite(.66f)));
        rounded(x, y + 6, w, h, 40, fill(p.isDark ? Palette.mix(p.base, 0xFF2A1E36, .4f) : p.withWhite(.58f)));
        if (p.ring != 0) rounded(x - 1, y - 1, w + 2, h + 2, 41, fill(p.ring));
        rounded(x, y, w, h, 40, fill(p.edge));
        rounded(x + 4, y + 4, w - 8, h - 8, 36, fill(new RadialGradient(x + w * .18f, y, w * 1.25f,
            new int[] {Palette.mix(p.face1, WHITE, p.isDark ? .88f : .6f), p.face1, p.face2}, new float[] {0, .34f, 1}, Shader.TileMode.CLAMP)));
        rounded(x + 4, y + 4, w - 8, h - 8, 36, fill(grainShader()));
    }

    void platter(float x, float y, float radius) {
        canvas.drawCircle(x, y + 2, radius, blurred(p.shadow, .26f, 3));
        canvas.drawCircle(x, y, radius + 1, fill(p.muted));
        int near = p.isDark ? Palette.mix(p.base, 0xFF54444F, .3f) : WHITE, far = p.isDark ? Palette.mix(p.base, 0xFF2D222B, .26f) : p.withWhite(.16f);
        canvas.drawCircle(x, y, radius, fill(new RadialGradient(x - radius * .2f, y - radius * .4f, radius * 1.3f, near, far, Shader.TileMode.CLAMP)));
        Paint dot = fill(p.withWhite(.62f));
        int dots = Math.round(radius * 2);
        for (int i = 0; i < dots; i++) {
            double at = i * 2 * Math.PI / dots;
            canvas.drawCircle(x + (float) Math.cos(at) * (radius - 2.6f), y + (float) Math.sin(at) * (radius - 2.6f), .8f, dot);
        }
    }

    /** The cover as a record. */
    void disc(Bitmap cover, float x, float y, float radius, float turn) {
        canvas.drawCircle(x, y + 7, radius - 2, blurred(p.shadow, .52f, 11));
        canvas.drawCircle(x, y + 2, radius, blurred(p.shadow, .3f, 2.4f));
        canvas.drawCircle(x, y, radius + .75f, fill(Palette.alpha(p.shadow, .18f)));
        canvas.drawCircle(x, y, radius, fill(p.edge));
        float r = radius - 3;
        canvas.save();
        canvas.rotate(turn, x, y);
        if (cover != null) picture(cover, x - r, y - r, r * 2, r);
        else canvas.drawCircle(x, y, r, fill(down(y - r, r * 2, p.withWhite(.6f), p.base)));
        canvas.restore();
        for (float part = .4f; part < .98f; part += .064f) canvas.drawCircle(x, y, r * part, stroke(0x1AFFFFFF, .8f));
        canvas.drawCircle(x, y, r * .47f, stroke(0x57FFFFFF, .8f));
        canvas.drawCircle(x, y, r * .645f, stroke(0x47FFFFFF, .8f));
        canvas.drawCircle(x, y, r * .825f, stroke(0x3DFFFFFF, .8f));
        canvas.save();
        canvas.rotate(-66, x, y);
        shine(x, y, r, .4f, .26f);
        canvas.restore();
        canvas.drawCircle(x, y, r - .5f, stroke(0x1A000000, 1));
    }

    /** The middle of the record: awake while the music plays. */
    void face(float x, float y, float radius, boolean isAwake) {
        canvas.drawCircle(x, y + 1.5f, radius, blurred(0xFF140519, .28f, 3));
        canvas.drawCircle(x, y, radius + .75f, fill(p.muted));
        canvas.drawCircle(x, y, radius, fill(WHITE));
        canvas.drawCircle(x, y, radius - 2.6f, stroke(p.withWhite(.26f), 3.2f));
        canvas.save();
        canvas.translate(x - radius * .82f, y - radius * .82f);
        canvas.scale(radius * 1.64f / 32, radius * 1.64f / 32);
        int ink = Palette.mix(p.base, 0xFF000000, .3f);
        Paint blush = fill(p.withWhite(.55f));
        canvas.drawOval(4.9f, 17.8f, 10.3f, 21, blush);
        canvas.drawOval(21.7f, 17.8f, 27.1f, 21, blush);
        Path lines = new Path();
        if (isAwake) {
            canvas.drawCircle(11, 15, 1.9f, fill(ink));
            canvas.drawCircle(21, 15, 1.9f, fill(ink));
        } else {
            for (float at : new float[] {8.8f, 18.8f}) {
                lines.moveTo(at, 15.2f);
                lines.quadTo(at + 2.2f, 17.2f, at + 4.4f, 15.2f);
            }
        }
        lines.moveTo(13.4f, 19.3f);
        lines.quadTo(16, 21.9f, 18.6f, 19.3f);
        canvas.drawPath(lines, stroke(ink, 1.9f));
        canvas.restore();
    }

    /** The arm: on the record while the music plays. x and y are its upper left corner, 40 by 104 in its own drawing. */
    void arm(float x, float y, float width, float turn) {
        canvas.save();
        canvas.translate(x, y);
        canvas.scale(width / 40, width / 40);
        int line = p.withWhite(.45f);
        Path pipe = new Path();
        pipe.moveTo(20, 20);
        pipe.lineTo(20, 66);
        pipe.lineTo(15.5f, 82);
        canvas.save();
        canvas.translate(0, 3.4f);
        canvas.rotate(turn, 20, 20);
        Paint shade = blurred(p.shadow, .34f, 5);
        shade.setStyle(Paint.Style.STROKE);
        shade.setStrokeWidth(8);
        shade.setStrokeCap(Paint.Cap.ROUND);
        canvas.drawPath(pipe, shade);
        canvas.restore();
        canvas.drawCircle(20, 20, 13.5f, fill(p.muted));
        canvas.drawCircle(20, 20, 12.5f, fill(p.edge));
        canvas.drawCircle(20, 20, 8, fill(p.withWhite(.22f)));
        canvas.rotate(turn, 20, 20);
        rounded(12.1f, .1f, 15.8f, 13.8f, 5.4f, fill(WHITE));
        rounded(13.9f, 1.9f, 12.2f, 10.2f, 3.8f, fill(p.withWhite(.66f)));
        canvas.drawPath(pipe, stroke(line, 7.4f));
        canvas.drawPath(pipe, stroke(WHITE, 5));
        canvas.save();
        canvas.rotate(15.7f, 13.3f, 89.7f);
        rounded(5.1f, 77.9f, 16.4f, 23.4f, 6.4f, fill(line));
        rounded(5.9f, 78.7f, 14.8f, 21.8f, 5.8f, fill(WHITE));
        rounded(8.3f, 81.2f, 10, 17, 3.8f, fill(p.base));
        rounded(10, 83.2f, 2.2f, 6.5f, 1.1f, fill(0x99FFFFFF));
        canvas.restore();
        canvas.drawCircle(20, 20, 5.8f, fill(WHITE));
        canvas.drawCircle(20, 20, 4.2f, fill(p.base));
        canvas.drawCircle(18.4f, 18.2f, 1.4f, fill(0xD9FFFFFF));
        canvas.restore();
    }
}
