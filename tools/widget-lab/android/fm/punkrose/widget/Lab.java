package fm.punkrose.widget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import java.awt.Font;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import javax.imageio.ImageIO;

/** Draws the Android widget on a computer, with the painter of the app itself. See tools/widget-lab/android.mjs. */
public final class Lab {
    private record Shot(String name, float w, float h, boolean isDark) { }

    public static void main(String[] args) throws Exception {
        Path in = Path.of(args[0]), out = Path.of(args[1]);
        float density = Float.parseFloat(args[2]);
        Typeface bold = font(in, "fredoka_bold"), medium = font(in, "fredoka");
        List<String> states = args[3].equals("all") ? List.of("playing", "paused", "opens", "nothing", "connect", "long", "teal", "yellow", "dim", "hindi") : List.of(args[3]);
        for (String state : states) {
            News news = news(state, in);
            // All cores of the computer: a picture takes a third of a second.
            List.of(new Shot("4x4", 360, 384, false), new Shot("4x2", 360, 176, false), new Shot("2x2", 176, 188, false), new Shot("4x1", 360, 88, false),
                new Shot("4x4", 360, 384, true), new Shot("4x2", 360, 176, true), new Shot("2x2", 176, 188, true), new Shot("4x1", 360, 88, true),
                new Shot("4x2-pixel", 368, 226, false), new Shot("4x4-tall", 344, 470, false), new Shot("3x2", 270, 210, false), new Shot("2x1", 170, 96, false), new Shot("4x1-low", 330, 62, false), new Shot("wide", 620, 180, false), new Shot("2x2-tall", 160, 226, false)).parallelStream().forEach(shot -> {
                Look look = new Look(news, shot.w, shot.h, density, shot.isDark, bold, medium, name -> bitmap(in, name));
                File file = out.resolve(state + "-" + shot.name + (shot.isDark ? "-dark" : "") + ".png").toFile();
                try {
                    ImageIO.write(whole(look, density).image, "png", file);
                } catch (java.io.IOException e) {
                    throw new java.io.UncheckedIOException(e);
                }
            });
        }
    }

    /** The parts in their places, as the widget puts them. */
    private static Bitmap whole(Look look, float density) {
        Canvas canvas = new Canvas(look.paper);
        put(canvas, look.button, look.buttonAt, density);
        put(canvas, look.back, look.backAt, density);
        put(canvas, look.next, look.nextAt, density);
        return look.paper;
    }

    private static void put(Canvas canvas, Bitmap part, RectF at, float density) {
        if (part != null) canvas.drawBitmap(part, null, new RectF(at.left * density, at.top * density, at.right * density, at.bottom * density), new Paint(0));
    }

    private static News news(String state, Path in) {
        News news = new News();
        news.hasSong = !state.equals("nothing") && !state.equals("connect");
        news.isPlaying = !state.equals("paused") && !state.equals("opens") && news.hasSong;
        news.opens = state.equals("opens");
        news.title = state.equals("connect") ? "Almost there" : news.hasSong ? "Street Lamp Radio" : "What shall we play?";
        news.words = state.equals("connect") ? "Tap to connect me to your music" : news.hasSong ? "The Quiet Corner" : "Your next song shows up here";
        news.cover = bitmap(in, "cover-radio");
        news.done = .44f;
        news.memoryTitle = "Today's memory";
        news.memory = "Golden hour walk around the lake.";
        news.memoryDate = "Nov 2025";
        news.memoryCover = bitmap(in, "cover-dock");
        switch (state) {
            case "long" -> {
                news.title = "The very long title of a song that never wants to end (Remastered 2011)";
                news.words = "Somebody, Somebody Else, And The Orchestra Of Everybody";
                news.memory = "We drove through the rain for three hours, sang every song on this album twice, and then the sun came out over the sea and nobody said a word until we were home again.";
                news.done = 1;
            }
            case "teal" -> { news.colour = 0xFF1F7F88; news.done = 0; }
            case "yellow" -> news.colour = 0xFFF2C84B;
            case "dim" -> { news.colour = 0xFF7D5FB8; news.cover = null; news.memoryCover = null; }
            case "hindi" -> { news.title = "तुम ही हो 💛 Tum Hi Ho"; news.words = "अरिजीत सिंह"; }
            case "nothing" -> { news.memory = "Save a moment with a song, and it comes back here."; news.memoryDate = null; news.memoryCover = null; }
            default -> { }
        }
        return news;
    }

    private static Typeface font(Path in, String name) throws Exception {
        return new Typeface(Font.createFont(Font.TRUETYPE_FONT, in.resolve(name + ".ttf").toFile()));
    }

    private static Bitmap bitmap(Path in, String name) {
        try {
            var read = ImageIO.read(in.resolve(name + ".png").toFile());
            var image = new java.awt.image.BufferedImage(read.getWidth(), read.getHeight(), java.awt.image.BufferedImage.TYPE_INT_ARGB);
            image.getGraphics().drawImage(read, 0, 0, null);
            return new Bitmap(image);
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }
}
