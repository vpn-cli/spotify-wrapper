package android.graphics;

import java.awt.geom.AffineTransform;

public final class Matrix {
    final AffineTransform at = new AffineTransform();
    public void setScale(float x, float y) { at.setToScale(x, y); }
    public void postTranslate(float x, float y) { at.preConcatenate(AffineTransform.getTranslateInstance(x, y)); }
}
