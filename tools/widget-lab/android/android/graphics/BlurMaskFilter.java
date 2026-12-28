package android.graphics;

public final class BlurMaskFilter {
    public enum Blur { NORMAL }
    /** As Skia counts it. */
    final double sigma;
    public BlurMaskFilter(float radius, Blur style) { sigma = .57735 * radius + .5; }
}
