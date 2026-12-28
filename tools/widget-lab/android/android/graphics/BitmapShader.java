package android.graphics;

import java.awt.geom.AffineTransform;
import java.awt.geom.NoninvertibleTransformException;
import java.awt.geom.Point2D;

public final class BitmapShader extends Shader {
    private final Bitmap bitmap; private final boolean repeats; private AffineTransform back = new AffineTransform();
    public BitmapShader(Bitmap bitmap, TileMode x, TileMode y) { this.bitmap = bitmap; repeats = x == TileMode.REPEAT; }
    public void setLocalMatrix(Matrix matrix) { try { back = matrix.at.createInverse(); } catch (NoninvertibleTransformException e) { throw new IllegalArgumentException(e); } }
    @Override int at(double x, double y) { Point2D p = back.transform(new Point2D.Double(x, y), null); return bitmap.at(p.getX(), p.getY(), repeats); }
}
