package fm.punkrose.widget;

import android.graphics.Color;

/** The colours of a widget. The album owns them, as in the app: all are mixed from the one colour of the cover. */
final class Palette {
    static final int PINK = 0xFFF585B1;

    final boolean isDark;
    final int base, on, bg, light, muted, ink, ink2, paper, edge, face1, face2, lip, paperLip, shadow, tape, ring, cardEdge;

    Palette(int base, boolean isDark) {
        this.isDark = isDark;
        this.base = base;
        on = brightness(base) > 0.3 ? mix(base, 0xFF000000, .3f) : 0xFFFFFFFF;
        bg = isDark ? mix(base, 0xFF1D1626, .13f) : mix(base, 0xFFFFFFFF, .10f);
        light = isDark ? mix(base, 0xFF251B30, .21f) : mix(base, 0xFFFFFFFF, .24f);
        muted = isDark ? mix(base, 0xFF372C42, .34f) : mix(base, 0xFFFFFFFF, .42f);
        ink = isDark ? mix(base, 0xFFFFFFFF, .12f) : mix(base, 0xFF000000, .36f);
        ink2 = isDark ? mix(base, 0xFFDCD2E2, .34f) : mix(ink, bg, .79f);
        paper = isDark ? mix(base, 0xFF2C2238, .15f) : 0xFFFFFFFF;
        edge = isDark ? 0xFFF9F1F6 : 0xFFFFFFFF;
        face1 = isDark ? mix(base, 0xFF3A2D48, .30f) : mix(base, 0xFFFFFFFF, .14f);
        face2 = isDark ? mix(base, 0xFF261C32, .20f) : mix(base, 0xFFFFFFFF, .38f);
        lip = isDark ? mix(base, 0xFF1C0F22, .50f) : mix(base, ink, .55f);
        paperLip = isDark ? mix(base, 0xFF120C19, .24f) : mix(base, 0xFFFFFFFF, .34f);
        shadow = isDark ? 0xFF050308 : mix(base, 0xFF1D1026, .22f);
        tape = isDark ? mix(base, 0xFF3A2C42, .48f) : mix(base, 0xFFFFFFFF, .40f);
        ring = isDark ? 0 : mix(base, 0xFFFFFFFF, .36f);
        cardEdge = isDark ? mix(base, 0xFF4A3C47, .26f) : 0xFFFFFFFF;
    }

    /** `part` of a, the rest of b. */
    static int mix(int a, int b, float part) {
        return Color.rgb(
            Math.round(Color.red(a) * part + Color.red(b) * (1 - part)),
            Math.round(Color.green(a) * part + Color.green(b) * (1 - part)),
            Math.round(Color.blue(a) * part + Color.blue(b) * (1 - part)));
    }

    int withWhite(float part) {
        return mix(base, 0xFFFFFFFF, part);
    }

    static int alpha(int colour, float alpha) {
        return (Math.round(alpha * 255) << 24) | (colour & 0xFFFFFF);
    }

    private static double brightness(int colour) {
        return 0.2126 * linear(Color.red(colour)) + 0.7152 * linear(Color.green(colour)) + 0.0722 * linear(Color.blue(colour));
    }

    private static double linear(int part) {
        double v = part / 255.0;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
}
