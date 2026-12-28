package fm.punkrose.widget;

import java.util.ArrayList;
import java.util.List;

/**
 * Which looks Android gets for a widget. A launcher can report far more height than it gives (72 dp on one phone), so
 * no single look is right: Android 12 and newer gets a few, and takes the highest one that fits the real place.
 */
final class Sizes {
    static final class Choice {
        final Look.Kind kind;
        final float w, h;
        /** All pictures share one limit of memory. The looks that are seldom seen are less sharp. */
        float sharp = 1;

        Choice(Look.Kind kind, float w, float h) {
            this.kind = kind;
            this.w = w;
            this.h = h;
        }
    }

    /** The lowest part of the reported height that a launcher gives. */
    private static final float LEAST = 0.6f;
    private static final float[] SHARP = { 1, 0.9f, 0.75f };

    private Sizes() { }

    /** From the lowest to the highest. */
    private static List<Choice> all(float w) {
        List<Choice> list = new ArrayList<>();
        list.add(new Choice(Look.Kind.STRIP, w, 64));
        if (w < 250) {
            float whole = Look.wholeHeight(Look.Kind.RECORD, w);
            for (float part : new float[] { 0.72f, 0.86f, 1 }) list.add(new Choice(Look.Kind.RECORD, w, whole * part));
            return list;
        }
        list.add(new Choice(Look.Kind.STRIP, w, 88));
        steps(list, Look.Kind.PLAYER, w, 120, 30, 60);
        steps(list, Look.Kind.MEMORY, w, 270, 60);
        return list;
    }

    /** From `least` up to the height where the look is as wide as the place, and then some with more air. */
    private static void steps(List<Choice> list, Look.Kind kind, float w, float least, float... more) {
        float whole = Look.wholeHeight(kind, w);
        for (float h = least; h < whole * 0.92f; h *= 1.2f) list.add(new Choice(kind, w, h));
        list.add(new Choice(kind, w, whole));
        for (float air : more) list.add(new Choice(kind, w, whole + w * air / 360));
    }

    /** The looks for Android 12 and newer. The strips and the lowest player are always there: a phone on its side is low. */
    static List<Choice> forMap(float w, float told) {
        List<Choice> kept = new ArrayList<>();
        boolean hasPlayer = false;
        for (Choice choice : all(w)) {
            boolean isLowest = choice.kind == Look.Kind.STRIP || choice.kind == Look.Kind.PLAYER && !hasPlayer;
            if (!kept.isEmpty() && choice.h > told + 8) break;
            if (!isLowest && choice.h < told * LEAST) continue;
            kept.add(choice);
            hasPlayer |= choice.kind == Look.Kind.PLAYER;
        }
        for (int i = 0; i < kept.size(); i++) kept.get(kept.size() - 1 - i).sharp = SHARP[Math.min(i, SHARP.length - 1)];
        return kept;
    }

    /** The one look for Android before 12. */
    static Choice one(float w, float told) {
        Choice best = null;
        for (Choice choice : all(w)) if (best == null || choice.h <= told * 0.8f) best = choice;
        return best;
    }

    /** What Android 12 and newer shows in a real place of `w` by `h` dp, when the launcher reports the height `told`. */
    static Choice fit(float w, float h, float told) {
        Choice best = null;
        for (Choice choice : forMap(w, told)) if (best == null || choice.h <= h + 1) best = choice;
        return best;
    }
}
