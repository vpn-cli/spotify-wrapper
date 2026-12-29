interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; isStar: boolean }
interface Rocket { x: number; y: number; top: number; vy: number; color: string }

const GRAVITY = 210;

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.48 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
}

/** Fireworks of paper dots and stars on one canvas. It ends by itself; the answer stops it earlier. `onBurst` hears each one go off. */
export function runFireworks(canvas: HTMLCanvasElement, colors: string[], durationMs: number, onBurst?: () => void): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  const rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  const reach = Math.min(1.5, Math.max(0.8, Math.min(w, h) / 420));
  const start = performance.now();
  let last = start;
  let nextLaunch = 0;
  let launched = 0;
  let frame = 0;

  const burst = (r: Rocket) => {
    onBurst?.();
    const kind = launched % 3;
    const count = kind === 1 ? 30 : 38;
    const second = colors[(launched * 3 + 1) % colors.length];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.1;
      // One wide ring, a double ring, or a full ball.
      const speed = (kind === 0 ? 205 + Math.random() * 25 : kind === 1 ? (i % 2 ? 215 : 120) : 70 + Math.random() * 170) * reach;
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, age: 0, life: 1.25 + Math.random() * 0.6, size: 2.4 + Math.random() * 2, color: i % 3 ? r.color : second, isStar: i % 4 === 0 });
    }
  };

  const tick = (now: number) => {
    const t = now - start;
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (t > nextLaunch && t < durationMs - 1600) {
      const pair = launched > 2 && Math.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < pair; i++) {
        const top = h * (0.12 + Math.random() * 0.34);
        rockets.push({ x: w * (0.14 + Math.random() * 0.72), y: h + 6, top, vy: -(h - top) / 0.72, color: colors[launched++ % colors.length] });
      }
      nextLaunch = t + 330 + Math.random() * 420;
    }
    ctx.clearRect(0, 0, w, h);
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y += r.vy * dt;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x, r.y + 20);
      ctx.stroke();
      if (r.y <= r.top) {
        burst(r);
        rockets.splice(i, 1);
      }
    }
    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) {
      const drag = Math.pow(0.24, dt);
      s.vx *= drag;
      s.vy = s.vy * drag + GRAVITY * dt * 0.55;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const left = 1 - s.age / s.life;
      ctx.globalAlpha = Math.min(1, left * 1.9);
      ctx.fillStyle = s.color;
      if (s.isStar) star(ctx, s.x, s.y, s.size * 1.9);
      else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (0.55 + left * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (t < durationMs || sparks.length || rockets.length) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
