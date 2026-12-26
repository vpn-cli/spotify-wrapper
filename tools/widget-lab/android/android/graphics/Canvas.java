package android.graphics;

import java.awt.BasicStroke;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Area;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Line2D;
import java.awt.geom.NoninvertibleTransformException;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.util.ArrayDeque;
import java.util.Deque;

/** Draws as Android's canvas does, as far as the painter of the widget needs it. */
public final class Canvas {
    private record State(AffineTransform at, Area clip) { }
    private final BufferedImage target;
    private final Deque<State> kept = new ArrayDeque<>();
    private AffineTransform at = new AffineTransform();
    private Area clip;

    public Canvas(Bitmap bitmap) { target = bitmap.image; }
    public int save() { kept.push(new State(new AffineTransform(at), clip)); return kept.size(); }
    public void restore() { State last = kept.pop(); at = last.at; clip = last.clip; }
    public void translate(float x, float y) { at.translate(x, y); }
    public void scale(float x, float y) { at.scale(x, y); }
    public void rotate(float degrees, float x, float y) { at.rotate(Math.toRadians(degrees), x, y); }
    public boolean clipPath(Path path) {
        Area next = new Area(at.createTransformedShape(path.shape));
        if (clip != null) next.intersect(clip);
        clip = next;
        return true;
    }

    public void drawRoundRect(float l, float t, float r, float b, float rx, float ry, Paint paint) { draw(new RoundRectangle2D.Float(l, t, r - l, b - t, rx * 2, ry * 2), paint); }
    public void drawCircle(float x, float y, float radius, Paint paint) { draw(new Ellipse2D.Float(x - radius, y - radius, radius * 2, radius * 2), paint); }
    public void drawOval(float l, float t, float r, float b, Paint paint) { draw(new Ellipse2D.Float(l, t, r - l, b - t), paint); }
    public void drawLine(float x0, float y0, float x1, float y1, Paint paint) { draw(new Line2D.Float(x0, y0, x1, y1), paint); }
    public void drawPath(Path path, Paint paint) { draw(path.shape, paint); }
    public void drawText(String text, float x, float y, Paint paint) {
        if (!text.isEmpty()) draw(AffineTransform.getTranslateInstance(x, y).createTransformedShape(paint.outline(text)), paint);
    }
    public void drawBitmap(Bitmap bitmap, Rect from, RectF to, Paint paint) {
        BitmapShader shader = new BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        Matrix place = new Matrix();
        place.setScale((to.right - to.left) / bitmap.getWidth(), (to.bottom - to.top) / bitmap.getHeight());
        place.postTranslate(to.left, to.top);
        shader.setLocalMatrix(place);
        paint.setShader(shader);
        draw(new Rectangle2D.Float(to.left, to.top, to.right - to.left, to.bottom - to.top), paint);
        paint.setShader(null);
    }

    private void draw(Shape shape, Paint paint) {
        if (paint.isStroke) shape = new BasicStroke(paint.width, paint.cap == Paint.Cap.ROUND ? BasicStroke.CAP_ROUND : BasicStroke.CAP_BUTT, BasicStroke.JOIN_ROUND).createStrokedShape(shape);
        shape = at.createTransformedShape(shape);
        double sigma = paint.blur == null ? 0 : paint.blur.sigma * Math.sqrt(Math.abs(at.getDeterminant()));
        int more = (int) Math.ceil(sigma * 3) + 2;
        Rectangle box = shape.getBounds();
        box.grow(more, more);
        box = box.intersection(new Rectangle(-more, -more, target.getWidth() + 2 * more, target.getHeight() + 2 * more));
        if (box.isEmpty()) return;
        float[] mask = mask(shape, box);
        if (sigma > 0) mask = blur(mask, box.width, box.height, sigma);
        float[] inside = clip == null ? null : mask(clip, box);
        AffineTransform back;
        try {
            back = at.createInverse();
        } catch (NoninvertibleTransformException e) {
            return;
        }
        double[] point = new double[2];
        for (int y = Math.max(0, box.y); y < Math.min(target.getHeight(), box.y + box.height); y++) {
            for (int x = Math.max(0, box.x); x < Math.min(target.getWidth(), box.x + box.width); x++) {
                int i = (y - box.y) * box.width + x - box.x;
                float cover = mask[i] * (inside == null ? 1 : inside[i]);
                if (cover <= .001f) continue;
                int color = paint.color;
                if (paint.shader != null) {
                    point[0] = x + .5;
                    point[1] = y + .5;
                    back.transform(point, 0, point, 0, 1);
                    color = paint.shader.at(point[0], point[1]);
                    cover *= (paint.color >>> 24) / 255f;
                    if (paint.filter != null) color = color & 0xFF000000 | paint.filter.color & 0xFFFFFF;
                }
                target.setRGB(x, y, over(color, cover, target.getRGB(x, y)));
            }
        }
    }

    private static int over(int color, float cover, int below) {
        double a = (color >>> 24) / 255.0 * cover, b = (below >>> 24) / 255.0 * (1 - a), all = a + b;
        if (all <= 0) return 0;
        int made = (int) Math.round(all * 255) << 24;
        for (int shift = 0; shift <= 16; shift += 8) made |= (int) Math.round(((color >> shift & 255) * a + (below >> shift & 255) * b) / all) << shift;
        return made;
    }

    private static float[] mask(Shape shape, Rectangle box) {
        BufferedImage image = new BufferedImage(box.width, box.height, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = image.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
        g.translate(-box.x, -box.y);
        g.setColor(java.awt.Color.WHITE);
        g.fill(shape);
        g.dispose();
        byte[] bytes = ((java.awt.image.DataBufferByte) image.getRaster().getDataBuffer()).getData();
        float[] mask = new float[bytes.length];
        for (int i = 0; i < mask.length; i++) mask[i] = (bytes[i] & 255) / 255f;
        return mask;
    }

    private static float[] blur(float[] from, int w, int h, double sigma) {
        int reach = (int) Math.ceil(sigma * 3);
        float[] weight = new float[reach + 1];
        double sum = 0;
        for (int i = 0; i <= reach; i++) sum += (weight[i] = (float) Math.exp(-i * i / (2 * sigma * sigma))) * (i == 0 ? 1 : 2);
        float[] side = new float[from.length], made = new float[from.length];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            float all = 0;
            for (int d = Math.max(-reach, -x); d <= Math.min(reach, w - 1 - x); d++) all += from[y * w + x + d] * weight[Math.abs(d)];
            side[y * w + x] = (float) (all / sum);
        }
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            float all = 0;
            for (int d = Math.max(-reach, -y); d <= Math.min(reach, h - 1 - y); d++) all += side[(y + d) * w + x] * weight[Math.abs(d)];
            made[y * w + x] = (float) (all / sum);
        }
        return made;
    }
}
