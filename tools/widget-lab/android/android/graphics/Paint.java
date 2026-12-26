package android.graphics;

import java.awt.Font;
import java.awt.Shape;
import java.awt.font.FontRenderContext;
import java.awt.font.TextAttribute;
import java.awt.font.TextLayout;
import java.text.AttributedString;

public final class Paint {
    public static final int ANTI_ALIAS_FLAG = 1, FILTER_BITMAP_FLAG = 2;
    public enum Style { FILL, STROKE }
    public enum Cap { BUTT, ROUND }
    public enum Join { ROUND }
    private static final FontRenderContext EXACT = new FontRenderContext(null, true, true);
    int color; boolean isStroke; float width; Cap cap; Shader shader; BlurMaskFilter blur; PorterDuffColorFilter filter; Typeface face; float size = 12;

    public Paint(int flags) { reset(); }
    public void reset() { color = 0xFF000000; isStroke = false; width = 0; cap = Cap.BUTT; shader = null; blur = null; filter = null; face = null; size = 12; }
    public void setFlags(int flags) { }
    public void setColor(int color) { this.color = color; }
    public void setAlpha(int alpha) { color = alpha << 24 | color & 0xFFFFFF; }
    public void setStyle(Style style) { isStroke = style == Style.STROKE; }
    public void setStrokeWidth(float width) { this.width = width; }
    public void setStrokeCap(Cap cap) { this.cap = cap; }
    public void setStrokeJoin(Join join) { }
    public Shader setShader(Shader shader) { return this.shader = shader; }
    public BlurMaskFilter setMaskFilter(BlurMaskFilter blur) { return this.blur = blur; }
    public PorterDuffColorFilter setColorFilter(PorterDuffColorFilter filter) { return this.filter = filter; }
    public Typeface setTypeface(Typeface face) { return this.face = face; }
    public void setTextSize(float size) { this.size = size; }

    private TextLayout layout(String text) {
        AttributedString styled = new AttributedString(text);
        Font own = face.font.deriveFont(size), other = new Font(Font.SANS_SERIF, Font.PLAIN, 1).deriveFont(size);
        for (int i = 0; i < text.length(); i += Character.charCount(text.codePointAt(i)))
            styled.addAttribute(TextAttribute.FONT, own.canDisplay(text.codePointAt(i)) ? own : other, i, i + Character.charCount(text.codePointAt(i)));
        return new TextLayout(styled.getIterator(), EXACT);
    }
    Shape outline(String text) { return layout(text).getOutline(null); }
    public float measureText(String text) { return text.isEmpty() ? 0 : layout(text).getAdvance(); }
    public int breakText(String text, boolean forwards, float most, float[] measured) {
        int length = text.length();
        while (length > 0 && measureText(text.substring(0, length)) > most) length--;
        return length;
    }
}
