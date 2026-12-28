package android.graphics;

public abstract class Shader {
    public enum TileMode { CLAMP, REPEAT }
    abstract int at(double x, double y);

    static int between(int[] colors, float[] stops, double t) {
        if (t <= stops[0]) return colors[0];
        for (int i = 1; i < stops.length; i++) {
            if (t > stops[i]) continue;
            double part = (t - stops[i - 1]) / Math.max(1e-6, stops[i] - stops[i - 1]);
            // Skia mixes colours that are multiplied with their alpha.
            int a = colors[i - 1], b = colors[i];
            double aa = (a >>> 24) * (1 - part), ba = (b >>> 24) * part, alpha = aa + ba;
            if (alpha <= 0) return 0;
            int made = (int) Math.round(alpha) << 24;
            for (int shift = 0; shift <= 16; shift += 8) made |= (int) Math.round(((a >> shift & 255) * aa + (b >> shift & 255) * ba) / alpha) << shift;
            return made;
        }
        return colors[colors.length - 1];
    }
}
