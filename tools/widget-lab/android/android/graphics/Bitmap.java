package android.graphics;

import java.awt.image.BufferedImage;

public final class Bitmap {
    public enum Config { ARGB_8888 }
    public final BufferedImage image;
    public Bitmap(BufferedImage image) { this.image = image; }
    public static Bitmap createBitmap(int w, int h, Config config) { return new Bitmap(new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB)); }
    public static Bitmap createBitmap(int[] colors, int w, int h, Config config) {
        Bitmap made = createBitmap(w, h, config);
        made.image.setRGB(0, 0, w, h, colors, 0, w);
        return made;
    }
    public int getWidth() { return image.getWidth(); }
    public int getHeight() { return image.getHeight(); }

    /** The colour between four pixels, not multiplied with its alpha. */
    int at(double x, double y, boolean repeats) {
        x -= .5; y -= .5;
        int x0 = (int) Math.floor(x), y0 = (int) Math.floor(y);
        double fx = x - x0, fy = y - y0, a = 0, r = 0, g = 0, b = 0;
        for (int i = 0; i < 4; i++) {
            double part = ((i & 1) == 1 ? fx : 1 - fx) * (i > 1 ? fy : 1 - fy);
            int c = pixel(x0 + (i & 1), y0 + (i >> 1), repeats), alpha = c >>> 24;
            a += part * alpha; r += part * alpha * (c >> 16 & 255); g += part * alpha * (c >> 8 & 255); b += part * alpha * (c & 255);
        }
        return a <= 0 ? 0 : (int) Math.round(a) << 24 | (int) Math.round(r / a) << 16 | (int) Math.round(g / a) << 8 | (int) Math.round(b / a);
    }
    private int pixel(int x, int y, boolean repeats) {
        int w = image.getWidth(), h = image.getHeight();
        return repeats ? image.getRGB(Math.floorMod(x, w), Math.floorMod(y, h)) : image.getRGB(Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y)));
    }
}
