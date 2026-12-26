package android.graphics;

public final class RadialGradient extends Shader {
    private final float x, y, radius; private final int[] colors; private final float[] stops;
    public RadialGradient(float x, float y, float radius, int[] colors, float[] stops, TileMode mode) { this.x = x; this.y = y; this.radius = radius; this.colors = colors; this.stops = stops; }
    public RadialGradient(float x, float y, float radius, int from, int to, TileMode mode) { this(x, y, radius, new int[] {from, to}, new float[] {0, 1}, mode); }
    @Override int at(double px, double py) { return between(colors, stops, Math.hypot(px - x, py - y) / radius); }
}
