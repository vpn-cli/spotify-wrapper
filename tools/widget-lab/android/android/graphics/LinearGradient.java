package android.graphics;

public final class LinearGradient extends Shader {
    private final float x, y, dx, dy; private final int[] colors; private final float[] stops;
    public LinearGradient(float x0, float y0, float x1, float y1, int[] colors, float[] stops, TileMode mode) { x = x0; y = y0; dx = x1 - x0; dy = y1 - y0; this.colors = colors; this.stops = stops; }
    public LinearGradient(float x0, float y0, float x1, float y1, int from, int to, TileMode mode) { this(x0, y0, x1, y1, new int[] {from, to}, new float[] {0, 1}, mode); }
    @Override int at(double px, double py) { return between(colors, stops, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy)); }
}
