package fm.punkrose.widget;

import android.graphics.Bitmap;

/** What a widget shows, ready to draw. */
final class News {
    /** The large words and the small words: a song, or what to do without one. */
    String title, words;
    /** False without a song: then the button opens punkrose. */
    boolean hasSong;
    boolean isPlaying;
    /** An arrow in place of Play: only punkrose itself can start the music now. */
    boolean opens;
    Bitmap cover;
    int colour = Palette.PINK;
    /** How much of the song is over, from 0 to 1. */
    float done;

    String memoryTitle, memory, memoryDate;
    Bitmap memoryCover;
}
