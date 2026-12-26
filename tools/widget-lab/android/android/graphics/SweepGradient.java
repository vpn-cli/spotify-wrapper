package android.graphics;

public final class SweepGradient extends Shader {
    private final float x, y; private final int[] colors; private final float[] stops;
    public SweepGradient(float x, float y, int[] colors, float[] stops) { this.x = x; this.y = y; this.colors = colors; this.stops = stops; }
    @Override int at(double px, double py) { double t = Math.atan2(py - y, px - x) / (2 * Math.PI); return between(colors, stops, t < 0 ? t + 1 : t); }
}
