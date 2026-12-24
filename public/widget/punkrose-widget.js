// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: music;

/*
 * punkrose for the iPhone Home Screen and Lock Screen.
 * It runs in the free app Scriptable 1.8 or newer, on iOS 17 or newer.
 *
 * It only reads: the last song and one memory a day, from punkrose. It never sees your Spotify login.
 * With an empty KEY it shows a demo, and it asks the server for nothing. Every picture but the covers is drawn here.
 * To see another state in the demo, write one of these in the widget's Parameter field:
 *   demo playing, demo last, demo nothing, demo login
 */

// ── Settings ─────────────────────────────────────────────
const KEY = ""; // your widget key from punkrose, between the quotes
const SITE = "https://punkrose.vercel.app";
const NO_CARD = false; // true: no card behind the pictures, only your wallpaper (iOS 27.2 or newer)
// ─────────────────────────────────────────────────────────

const PINK = "#f585b1";
const INK = "#4a1f31";
const KEEP_FOR_DAYS = 7;
// iPhones have three groups of widget sizes: a small widget is 148, 155 to 159, or 170 points wide.
const screen = Device.screenSize();
const TALL = Math.max(screen.width, screen.height), WIDE = Math.min(screen.width, screen.height);
const K = TALL < 700 ? 0.93 : WIDE >= 428 ? 1.07 : 1;

// ── Colours: the album owns them, as in the app ──────────
function mix(a, b, part) {
  const at = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(at(a, i) * part + at(b, i) * (1 - part)).toString(16).padStart(2, "0")).join("");
}
function isLight(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3;
}
const hue = (hex, alpha = 1) => new Color(hex, alpha);
const both = (light, dark) => Color.dynamic(hue(light), hue(dark));
function palette(base) {
  const ink = mix(base, "#000000", 0.36);
  return {
    base,
    on: isLight(base) ? INK : "#ffffff",
    top: both("#ffffff", mix(base, "#2f2541", 0.14)),
    middle: both(mix(base, "#ffffff", 0.12), mix(base, "#211a2e", 0.11)),
    bottom: both(mix(base, "#ffffff", 0.27), mix(base, "#291e38", 0.19)),
    ink: both(ink, mix(base, "#ffffff", 0.12)),
    ink2: both(mix(ink, mix(base, "#ffffff", 0.1), 0.8), mix(base, "#dcd2e2", 0.3)),
    paper: both("#ffffff", mix(base, "#3a2f47", 0.16)),
    paperEdge: both(mix(base, "#ffffff", 0.36), mix(base, "#54455f", 0.3)),
    lip: both(mix(base, ink, 0.6), mix(base, "#1c0f22", 0.5)),
    buttonEdge: both("#ffffff", "#f9f1f6"),
  };
}

// ── Drawing ──────────────────────────────────────────────
const box = (x, y, w, h) => new Rect(x, y, w, h);
function draw(width, height, paint) {
  const c = new DrawContext();
  c.size = new Size(width, height);
  c.opaque = false;
  c.respectScreenScale = true;
  paint(c);
  return c.getImage();
}
function dot(c, x, y, r, color) {
  c.setFillColor(color);
  c.fillEllipse(box(x - r, y - r, r * 2, r * 2));
}
function ring(c, x, y, r, width, color) {
  c.setStrokeColor(color);
  c.setLineWidth(width);
  c.strokeEllipse(box(x - r, y - r, r * 2, r * 2));
}
function shape(c, points, color) {
  const p = new Path();
  p.addLines(points.map(([x, y]) => new Point(x, y)));
  p.closeSubpath();
  c.addPath(p);
  c.setFillColor(color);
  c.fillPath();
}
function line(c, points, width, color) {
  const p = new Path();
  p.addLines(points.map(([x, y]) => new Point(x, y)));
  c.addPath(p);
  c.setStrokeColor(color);
  c.setLineWidth(width);
  c.strokePath();
}
function bow(c, from, to, control, width, color) {
  const p = new Path();
  p.move(new Point(...from));
  p.addQuadCurve(new Point(...to), new Point(...control));
  c.addPath(p);
  c.setStrokeColor(color);
  c.setLineWidth(width);
  c.strokePath();
  for (const [x, y] of [from, to]) dot(c, x, y, width / 2, color); // round ends
}
function rounded(c, rect, radius, color) {
  const p = new Path();
  p.addRoundedRect(rect, radius, radius);
  c.addPath(p);
  c.setFillColor(color);
  c.fillPath();
}
function softShadow(c, x, y, w, h, radius) {
  for (const grow of [3, 2, 1, 0]) rounded(c, box(x - grow, y - grow + 2.5, w + grow * 2, h + grow * 2), radius + grow, hue("#1d1026", 0.07));
}
/** A piece of light on the record, from `from` to `to` degrees. */
function shine(c, x, y, r1, r2, from, to, alpha) {
  const at = (r, deg) => [x + r * Math.cos((deg * Math.PI) / 180), y + r * Math.sin((deg * Math.PI) / 180)];
  for (let i = 0; i < 4; i++) {
    const a = from + i * 3, b = to - i * 3, outer = [], inner = [];
    for (let d = a; d <= b; d += 2) { outer.push(at(r2, d)); inner.unshift(at(r1, d)); }
    shape(c, [...outer, ...inner], hue("#ffffff", alpha / 4));
  }
}
function face(c, x, y, r, awake, ink, cheek) {
  const u = r / 16, width = 1.9 * u;
  if (cheek) for (const s of [-1, 1]) dot(c, x + s * 8.6 * u, y + 3 * u, 2.2 * u, cheek);
  for (const s of [-1, 1]) {
    if (awake) dot(c, x + s * 5 * u, y - 1 * u, 2 * u, ink);
    else bow(c, [x + s * 5 * u - 2.4 * u, y - 1 * u], [x + s * 5 * u + 2.4 * u, y - 1 * u], [x + s * 5 * u, y + 2 * u], width, ink);
  }
  bow(c, [x - 2.7 * u, y + 3.2 * u], [x + 2.7 * u, y + 3.2 * u], [x, y + 6.6 * u], width, ink);
}
/** The dark record that comes out of the sleeve. */
function darkRecord(c, x, y, r, base) {
  for (const grow of [2.5, 1.5, 0.5]) dot(c, x, y + 2.5, r + grow, hue("#1d1026", 0.08));
  dot(c, x, y, r, hue(mix(base, "#170d18", 0.16)));
  for (let g = r * 0.42; g < r - 1; g += 2.4) ring(c, x, y, g, 0.8, hue(mix(base, "#3b2539", 0.24), 0.75));
  shine(c, x, y, r * 0.38, r * 0.97, -62, -18, 0.34);
  shine(c, x, y, r * 0.38, r * 0.97, 118, 162, 0.2);
  dot(c, x, y, r * 0.36, hue(mix(base, "#ffffff", 0.5)));
  dot(c, x, y, r * 0.33, hue(base));
  dot(c, x, y, r * 0.05, Color.white());
  ring(c, x, y, r - 0.5, 1, hue("#ffffff", 0.16));
}
function tape(base, width, height) {
  return draw(width, height, (c) => {
    const right = [], left = [], teeth = 6;
    for (let i = 0; i <= teeth; i++) {
      const y = (height / teeth) * i, tooth = i % 2 ? 2.2 : 0;
      right.push([width - tooth, y]);
      left.unshift([tooth, y]);
    }
    shape(c, [...right, ...left], hue(mix(base, "#ffffff", 0.42), 0.96));
    for (let x = 4; x < width - height - 3; x += 8) shape(c, [[x + height, 0], [x + height + 4, 0], [x + 4, height], [x, height]], hue("#ffffff", 0.32));
  });
}
/** The cover in a white paper frame. The whole cover shows: Spotify does not want it cut. */
function sleeve(cover, side) {
  return draw(side + 8, side + 10, (c) => {
    softShadow(c, 4, 3, side, side + 2, 11);
    rounded(c, box(4, 3, side, side + 2), 11, Color.white());
    c.drawImageInRect(cover, box(8, 7, side - 8, side - 8));
    const p = new Path();
    p.addRoundedRect(box(6.4, 5.4, side - 4.8, side - 4.8), 9, 9);
    c.addPath(p);
    c.setStrokeColor(Color.white());
    c.setLineWidth(4.6);
    c.strokePath();
  });
}
/** The arm of the toy record player. `turn` in degrees: 0 hangs straight down. */
function arm(c, x, y, length, turn, base) {
  const t = (turn * Math.PI) / 180;
  const at = (side, down) => [x + side * Math.cos(t) - down * Math.sin(t), y + side * Math.sin(t) + down * Math.cos(t)];
  const bend = [at(0, -2), at(0, length * 0.64), at(-length * 0.1, length * 0.86)];
  const move = (points, by) => points.map(([px, py]) => [px + by * 0.5, py + by]);
  const head = [at(-length * 0.08, length * 0.8), at(-length * 0.17, length * 1.04)];
  line(c, move(bend, 2.5), 6, hue("#1d1026", 0.16));
  line(c, move(head, 2.5), 11, hue("#1d1026", 0.16));
  line(c, [at(0, -4), at(0, -19)], 13, Color.white());
  line(c, [at(0, -5.5), at(0, -17)], 9, hue(mix(base, "#ffffff", 0.66)));
  dot(c, x, y + 1.5, 11.5, hue("#1d1026", 0.12));
  dot(c, x, y, 11.5, Color.white());
  ring(c, x, y, 11.5, 0.8, hue(mix(base, "#ffffff", 0.45)));
  dot(c, x, y, 7.4, hue(mix(base, "#ffffff", 0.26)));
  line(c, bend, 6.6, hue(mix(base, "#ffffff", 0.5)));
  dot(c, ...bend[1], 3.3, hue(mix(base, "#ffffff", 0.5)));
  line(c, bend, 4.4, Color.white());
  dot(c, ...bend[1], 2.2, Color.white());
  line(c, head, 11, Color.white());
  line(c, [at(-length * 0.092, length * 0.835), at(-length * 0.158, length * 1.005)], 7.2, hue(base));
  dot(c, x, y, 4.4, Color.white());
  dot(c, x, y, 3.2, hue(base));
}

/** The friend: a small cassette. mood: awake, asleep, singing (a note), waiting (a key). */
function cassette(base, mood) {
  const awake = mood !== "asleep", ink = hue(INK);
  return draw(84, 70, (c) => {
    for (const x of [27, 57]) rounded(c, box(x - 7, 58, 14, 8), 4, hue(mix(base, "#170d18", 0.4)));
    softShadow(c, 6, 14, 72, 46, 13);
    rounded(c, box(6, 14, 72, 46), 13, Color.white());
    rounded(c, box(9, 17, 66, 40), 10.5, hue(mix(base, "#ffffff", 0.78)));
    rounded(c, box(15, 21, 54, 25), 8, hue("#fffafc"));
    shape(c, [[28, 57], [33, 50], [51, 50], [56, 57]], hue(mix(base, "#170d18", 0.4), 0.55));
    for (const x of [27, 57]) {
      dot(c, x, 38, 3.4, hue(mix(base, "#ffffff", 0.42)));
      if (awake) {
        dot(c, x + (x < 42 ? 3 : -3), 31, 3.6, ink);
        dot(c, x + (x < 42 ? 4.2 : -1.8), 29.8, 1.2, Color.white());
      } else bow(c, [x + (x < 42 ? -1 : -7), 30.5], [x + (x < 42 ? 7 : 1), 30.5], [x + (x < 42 ? 3 : -3), 35], 2.2, ink);
    }
    bow(c, [38.5, 36], [45.5, 36], [42, awake ? 42 : 39], 2.2, ink);
    if (mood === "asleep") for (const [x, y, z] of [[66, 7, 5], [75, 1.5, 3.6]]) line(c, [[x, y], [x + z, y], [x, y + z], [x + z, y + z]], 1.7, hue(mix(base, "#170d18", 0.5)));
    if (mood === "singing") {
      line(c, [[74, 13], [74, 2], [80, 4.5]], 2.2, hue(mix(base, "#170d18", 0.55)));
      dot(c, 71.4, 13, 3.1, hue(mix(base, "#170d18", 0.55)));
    }
    if (mood === "waiting") {
      ring(c, 69, 7, 4, 2.4, hue(mix(base, "#170d18", 0.55)));
      line(c, [[64.5, 7], [53, 7], [53, 11]], 2.4, hue(mix(base, "#170d18", 0.55)));
      line(c, [[57.5, 7], [57.5, 10]], 2.4, hue(mix(base, "#170d18", 0.55)));
    }
  });
}

// ── The demo needs no server, so it paints its own covers ─
function demoCover(kind) {
  const lake = kind === "lake", S = 200;
  return draw(S, S, (c) => {
    const [a, b] = lake ? ["#ffd9a0", "#f59a9a"] : ["#6d5fb3", "#f6a9c4"];
    for (let i = 0; i < 50; i++) {
      c.setFillColor(hue(mix(b, a, i / 49)));
      c.fillRect(box(0, i * 4, S, 5));
    }
    if (lake) {
      dot(c, 100, 92, 34, hue("#fff1c9"));
      shape(c, [[0, 112], [52, 74], [104, 112]], hue("#8f6d9e"));
      shape(c, [[84, 112], [150, 62], [200, 100], [200, 112]], hue("#7a5c90"));
      c.setFillColor(hue("#6fa9c4"));
      c.fillRect(box(0, 112, S, 88));
      for (const [x, y, w] of [[76, 120, 48], [84, 131, 32], [66, 143, 68], [90, 156, 22], [22, 150, 30], [146, 168, 34]]) rounded(c, box(x, y, w, 4.5), 2.2, hue("#fff1c9", 0.8));
    } else {
      dot(c, 152, 46, 24, hue("#fff3d6"));
      for (const [x, y] of [[28, 30], [66, 54], [98, 22], [120, 74], [40, 86], [182, 92]]) dot(c, x, y, 2, hue("#fff3d6"));
      dot(c, 40, 224, 96, hue("#5b4a94"));
      dot(c, 168, 232, 92, hue("#4a3b80"));
      for (const r of [40, 31, 22]) dot(c, 44, 78, r, hue("#ffe9a8", 0.16));
      line(c, [[44, 78], [44, 170]], 5, hue("#2f2556"));
      rounded(c, box(34, 64, 20, 24), 6, hue("#ffe08a"));
      line(c, [[31, 63], [57, 63]], 5, hue("#2f2556"));
      line(c, [[104, 118], [128, 88]], 3, hue("#2f2556"));
      rounded(c, box(76, 112, 92, 62), 18, hue("#fff7fb"));
      rounded(c, box(82, 118, 80, 50), 13, hue(PINK));
      dot(c, 122, 143, 20, hue("#fff7fb"));
      face(c, 122, 142, 18, true, hue(INK), hue("#f9b9d2"));
    }
  });
}

// ── Pictures from the internet, kept on the phone ────────
const disk = FileManager.local();
const folder = disk.joinPath(disk.cacheDirectory(), "punkrose");
if (!disk.fileExists(folder)) disk.createDirectory(folder, true);

async function picture(address) {
  if (!address) return null;
  const file = disk.joinPath(folder, address.replace(/[^a-z0-9]+/gi, "-").slice(-90));
  try {
    if (disk.fileExists(file)) return disk.readImage(file);
    const request = new Request(address);
    request.timeoutInterval = 8;
    const image = await request.loadImage();
    if (request.response.statusCode !== 200) return null;
    disk.writeImage(file, image);
    return image;
  } catch (error) {
    return null; // the widget is drawn without it
  }
}
// ── The feed ─────────────────────────────────────────────
function demo(state) {
  const minutes = (n) => new Date(Date.now() + n * 60000).toISOString();
  if (state === "nothing" || state === "login") return { state };
  return {
    state,
    colour: PINK,
    song: {
      title: "Street Lamp Radio", artist: "The Quiet Corner", cover: "demo:radio", url: "https://open.spotify.com",
      startedAt: minutes(-2), endsAt: minutes(2), heardAt: minutes(-150),
    },
    memory: { note: "Golden hour walk around the lake.", dateLabel: "Nov 2025", cover: "demo:lake" },
  };
}
async function readFeed(key) {
  const file = disk.joinPath(folder, "last-answer.json");
  try {
    const request = new Request(`${SITE}/api/widget/feed`);
    request.headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
    request.timeoutInterval = 10;
    const text = await request.loadString();
    if (request.response.statusCode === 401) {
      if (disk.fileExists(file)) disk.remove(file); // the key was withdrawn: forget the last answer too
      return { state: "login" };
    }
    if (request.response.statusCode !== 200) throw new Error("no answer");
    const answer = JSON.parse(text);
    disk.writeString(file, text);
    return { ...answer, checkedAt: new Date() };
  } catch (error) {
    // No connection: show the last answer again, with the time at which it was true.
    if (!disk.fileExists(file)) return { state: "offline" };
    const checkedAt = disk.modificationDate(file);
    if (Date.now() - checkedAt.getTime() > KEEP_FOR_DAYS * 864e5) return { state: "offline" };
    return { ...JSON.parse(disk.readString(file)), checkedAt };
  }
}
async function getNews() {
  const parameter = (args.widgetParameter || "").trim().toLowerCase();
  const wantsDemo = parameter.startsWith("demo") || !KEY;
  const news = wantsDemo ? demo(parameter.replace("demo", "").trim() || "playing") : await readFeed(KEY);
  news.checkedAt = news.checkedAt || new Date();
  news.colour = /^#[0-9a-f]{6}$/i.test(news.colour || "") ? news.colour : PINK;
  if (!EMPTY[news.state] && !news.song) news.state = "nothing";
  // The song's end is past: do not say that it plays.
  if (news.state === "playing" && news.song.endsAt && new Date(news.song.endsAt).getTime() + 90000 < Date.now()) news.state = "last";
  // A cover that can't load is painted. "demo:" is no address, so the demo always paints.
  const load = async (address, kind) => ((address || "").startsWith("https://") && (await picture(address))) || demoCover(kind);
  if (news.song) news.song.image = await load(news.song.cover, "radio");
  if (news.memory) news.memory.image = await load(news.memory.cover, "lake");
  return news;
}

// ── Words ────────────────────────────────────────────────
function clock(date) {
  const f = new DateFormatter();
  f.useNoDateStyle();
  f.useShortTimeStyle();
  return f.string(date);
}
/** A clock time is always true, also when iOS draws the widget again an hour later. */
function when(news) {
  if (news.state === "playing") return `Started at ${clock(new Date(news.song.startedAt))}`;
  const heard = new Date(news.song.heardAt || news.song.startedAt);
  if (heard.toDateString() === new Date().toDateString()) return `Heard at ${clock(heard)}`;
  const f = new DateFormatter();
  f.dateFormat = Date.now() - heard.getTime() < 6 * 864e5 ? "EEEE" : "d MMM";
  return `Heard on ${f.string(heard)}`;
}
const EMPTY = {
  nothing: { title: "What shall we play?", text: "Your next song shows up here.", mood: "singing" },
  login: { title: "Hello again", text: "Get a new widget key in punkrose, then paste it in the script.", mood: "waiting" },
  offline: { title: "No connection", text: "I look again in a while.", mood: "asleep" },
};

// ── Small helpers for the layout ─────────────────────────
function say(parent, text, size, weight, color, lines = 1) {
  const t = parent.addText(text);
  t.font = weight === "bold" ? Font.boldRoundedSystemFont(size) : weight === "semi" ? Font.semiboldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.8;
  return t;
}
function put(parent, image, width, height) {
  const i = parent.addImage(image);
  i.imageSize = new Size(width, height);
  return i;
}
function symbol(parent, name, size, color) {
  const s = SFSymbol.named(name);
  s.applyFont(Font.boldRoundedSystemFont(size));
  const i = parent.addImage(s.image);
  i.imageSize = new Size(size, size);
  i.tintColor = color;
  return i;
}
/** A soft button with a white edge and a dark lip, as in the app. */
function cushion(parent, p, width, height, album) {
  const lip = parent.addStack();
  lip.backgroundColor = album ? p.lip : p.paperEdge;
  lip.cornerRadius = height / 2 + 1;
  lip.size = new Size(width, height + 3);
  lip.setPadding(0, 0, 3, 0);
  const top = lip.addStack();
  top.size = new Size(width, height);
  top.cornerRadius = height / 2;
  top.centerAlignContent();
  top.spacing = 5;
  top.borderWidth = album ? 2.5 : 1;
  top.borderColor = album ? p.buttonEdge : p.paperEdge;
  if (album) {
    const g = new LinearGradient();
    g.colors = [hue(mix(p.base, "#ffffff", 0.72)), hue(p.base)];
    g.locations = [0, 0.7];
    top.backgroundGradient = g;
  } else top.backgroundColor = p.paper;
  return { button: lip, inside: top };
}
function refreshButton(parent, p, news, size, withTime) {
  const { button, inside } = cushion(parent, p, withTime ? 78 : size, size, !withTime);
  symbol(inside, "arrow.clockwise", withTime ? 12 : 13, withTime ? p.ink : hue(p.on));
  if (withTime) say(inside, clock(news.checkedAt), 12.5, "semi", p.ink);
  button.setAction("Look for the song again", { id: "refresh" }); // the script runs again, and reads the feed
}

// ── Pictures ─────────────────────────────────────────────
/** Little Record: the cover on the plate, with the arm down while it plays. */
function littleRecord(parent, p, news, friend) {
  const W = 132, D = 94, d = 84, inset = (D - d) / 2, on = news.state === "playing", has = !!news.song;
  // The arm and the friend lie over the record and over the plate, so both pictures draw them, at the same place.
  const front = (c, dx, dy) => {
    arm(c, 116 - dx, 24 - dy, 55, on ? 35 : 3, p.base);
    if (has) c.drawImageInRect(friend, box(88 - dx, 60 - dy, 44, 36.7));
  };
  const plate = draw(W, D + 4, (c) => {
    for (const grow of [2, 1, 0]) dot(c, D / 2, D / 2 + 2.5, D / 2 - 0.5 + grow * 0.6, hue("#1d1026", 0.06));
    dot(c, D / 2, D / 2, D / 2 - 0.5, hue(mix(p.base, "#ffffff", 0.34)));
    dot(c, D / 2, D / 2, D / 2 - 1.4, hue(mix(p.base, "#ffffff", 0.1)));
    for (let i = 0; i < 60; i++) dot(c, D / 2 + (D / 2 - 3.2) * Math.cos(i * 0.10472), D / 2 + (D / 2 - 3.2) * Math.sin(i * 0.10472), 0.75, hue(mix(p.base, "#ffffff", 0.62)));
    front(c, 0, 0);
  });
  const stage = parent.addStack();
  stage.size = new Size(W * K, (D + 4) * K);
  stage.backgroundImage = plate;
  stage.setPadding(inset * K, inset * K, (inset + 4) * K, 0);
  stage.topAlignContent();
  const disc = stage.addStack();
  disc.size = new Size(d * K, d * K);
  disc.cornerRadius = (d * K) / 2; // this makes the square cover round
  if (has) disc.backgroundImage = news.song.image;
  put(disc, draw(d, d, (c) => {
    const m = d / 2;
    if (has) {
      for (let g = 20; g < m - 2; g += 2.6) ring(c, m, m, g, 0.6, hue("#ffffff", 0.12));
      for (const g of [0.62, 0.82]) ring(c, m, m, m * g, 0.8, hue("#ffffff", 0.3));
      shine(c, m, m, 17, m - 1, -66, -24, 0.42);
      shine(c, m, m, 17, m - 1, 114, 156, 0.26);
      dot(c, m, m + 1, 17, hue("#1d1026", 0.2));
      dot(c, m, m, 16.4, hue(mix(p.base, "#ffffff", 0.34)));
      dot(c, m, m, 15.4, Color.white());
      face(c, m, m - 0.6, 14, on, hue(INK), hue(mix(p.base, "#ffffff", 0.55)));
      ring(c, m, m, m - 1.3, 2.6, Color.white());
    } else {
      const s = friend.size, k = Math.min(62 / s.width, 66 / s.height);
      c.drawImageInRect(friend, box(m - (s.width * k) / 2, m - (s.height * k) / 2, s.width * k, s.height * k));
    }
    front(c, inset, inset);
  }), d * K, d * K);
  stage.addSpacer();
}
/** Paper Player: the sleeve, and the record that comes out of it. */
function paperPlayer(news) {
  const on = news.state === "playing", friend = cassette(news.colour, on ? "singing" : "asleep");
  return draw(148, 124, (c) => {
    darkRecord(c, on ? 98 : 78, 64, 47, news.colour);
    c.drawImageInRect(sleeve(news.song.image, 102), box(1, 9, 110, 112), -3);
    c.drawImageInRect(tape(news.colour, 50, 15), box(17, 4.5, 50, 15), -7);
    c.drawImageInRect(friend, box(92, 79, 54, 45));
  });
}
function memoryPrint(news) {
  return draw(148, 146, (c) => {
    const print = (image) => draw(120, 138, (d) => {
      softShadow(d, 4, 3, 112, 128, 4);
      rounded(d, box(4, 3, 112, 128), 4, hue("#fffafc"));
      if (image) d.drawImageInRect(image, box(11, 10, 98, 98));
      else { d.setFillColor(hue(mix(news.colour, "#ffffff", 0.4))); d.fillRect(box(11, 10, 98, 98)); }
    });
    c.drawImageInRect(print(null), box(14, 7, 119, 137), 6);
    c.drawImageInRect(print(news.memory.image), box(5, 9, 118, 136), -3.5);
    c.drawImageInRect(tape(news.colour, 52, 16), box(33, 4.5, 52, 16), -7);
    c.drawImageInRect(cassette(news.colour, "awake"), box(95, 101, 52, 43.3));
  });
}
/** For the Lock Screen: only white, because iOS gives it the colour. */
function lockRecord(size, news) {
  return draw(size, size, (c) => {
    const m = size / 2, white = Color.white();
    ring(c, m, m, m - 1.6, 2.4, white);
    ring(c, m, m, m * 0.78, 1, hue("#ffffff", 0.55));
    shine(c, m, m, m * 0.66, m * 0.9, -68, -22, 0.6);
    shine(c, m, m, m * 0.66, m * 0.9, 112, 158, 0.6);
    dot(c, m, m, m * 0.6, hue("#ffffff", 0.26));
    face(c, m, m - 0.5, m * 0.62, news.state === "playing", white, null);
  });
}

// ── Widgets ──────────────────────────────────────────────
function card(p) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [p.top, p.middle, p.bottom];
  g.locations = [0, 0.5, 1];
  w.backgroundGradient = g;
  if (NO_CARD) w.backgroundStyle = "transparent";
  w.url = SITE;
  return w;
}
function small(news, p) {
  const w = card(p), empty = EMPTY[news.state];
  w.setPadding(12, 13, 11, 13);
  littleRecord(w, p, news, cassette(news.colour, empty ? empty.mood : news.state === "playing" ? "singing" : "asleep"));
  w.addSpacer();
  const row = w.addStack();
  row.centerAlignContent();
  const words = row.addStack();
  words.layoutVertically();
  say(words, empty ? empty.title : news.song.title, K < 1 ? 12.5 : 14, "bold", p.ink, empty ? 2 : 1);
  const below = !empty ? (news.state === "playing" ? news.song.artist : when(news)) : news.state === "login" ? "Tap to get a key" : "";
  if (below) say(words, below, 11.5, "medium", p.ink2);
  row.addSpacer(6);
  row.addSpacer();
  if (news.state !== "login") refreshButton(row, p, news, 27, false);
  return w;
}
function songPart(parent, news, p) {
  const row = parent.addStack();
  row.centerAlignContent();
  const cover = row.addStack();
  cover.size = new Size(148 * K, 124 * K); // a fixed size, so that a long title can't push it
  cover.url = news.song.url || SITE;
  put(cover, paperPlayer(news), 148 * K, 124 * K);
  row.addSpacer(12);
  const words = row.addStack();
  words.layoutVertically();
  say(words, news.song.title, 18, "bold", p.ink, 2);
  words.addSpacer(2);
  say(words, news.song.artist, 13, "medium", p.ink2);
  words.addSpacer(2);
  say(words, when(news), 12, "medium", p.ink2);
  words.addSpacer(12);
  const buttons = words.addStack();
  buttons.spacing = 8;
  const open = cushion(buttons, p, 62, 29, true);
  say(open.inside, "Open", 13, "bold", hue(p.on));
  open.button.url = SITE;
  refreshButton(buttons, p, news, 29, true);
  row.addSpacer();
}
function emptyPart(parent, news, p) {
  const empty = EMPTY[news.state], art = cassette(news.colour, empty.mood);
  const row = parent.addStack();
  row.centerAlignContent();
  put(row, art, 112 * K, 93.3 * K);
  row.addSpacer(18);
  const words = row.addStack();
  words.layoutVertically();
  say(words, empty.title, 18, "bold", p.ink, 2);
  words.addSpacer(3);
  say(words, empty.text, 13, "medium", p.ink2, 4);
  words.addSpacer(12);
  const buttons = words.addStack();
  buttons.spacing = 8;
  if (news.state !== "offline") {
    const go = cushion(buttons, p, news.state === "login" ? 118 : 62, 29, true);
    say(go.inside, news.state === "login" ? "Open punkrose" : "Mix", 13, "bold", hue(p.on));
    go.button.url = news.state === "login" ? SITE : `${SITE}/?screen=mix`;
  }
  if (news.state !== "login") refreshButton(buttons, p, news, 29, true);
  row.addSpacer();
}
function medium(news, p) {
  const w = card(p);
  w.setPadding(12, 14, 12, 14);
  if (news.song && !EMPTY[news.state]) songPart(w, news, p);
  else emptyPart(w, news, p);
  return w;
}
function large(news, p) {
  const w = card(p);
  w.setPadding(14, 14, 14, 14);
  if (news.song && !EMPTY[news.state]) songPart(w, news, p);
  else emptyPart(w, news, p);
  if (!news.memory) return w;
  w.addSpacer();
  put(w, draw(300, 3, (c) => { for (let x = 2; x < 300; x += 8) rounded(c, box(x, 0.8, 4.5, 1.5), 0.7, hue(news.colour, 0.5)); }), 300 * K, 3 * K).centerAlignImage();
  w.addSpacer();
  const row = w.addStack();
  row.url = `${SITE}/?screen=memories`;
  row.centerAlignContent();
  const words = row.addStack();
  words.layoutVertically();
  say(words, "Today's memory", 12, "semi", p.ink2);
  words.addSpacer(4);
  say(words, news.memory.note, 18, "bold", p.ink, 4);
  words.addSpacer(5);
  if (news.memory.dateLabel) say(words, news.memory.dateLabel, 13, "medium", p.ink2);
  row.addSpacer(10);
  row.addSpacer();
  put(row, memoryPrint(news), 148 * K, 146 * K);
  return w;
}
// The Lock Screen shows no memory: other people can read it.
function lockCircle(news) {
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  w.url = SITE;
  put(w, lockRecord(62, news), 62, 62).centerAlignImage();
  return w;
}
function lockRow(news) {
  const w = new ListWidget(), empty = EMPTY[news.state];
  w.url = SITE;
  const row = w.addStack();
  row.centerAlignContent();
  put(row, lockRecord(46, news), 46, 46);
  row.addSpacer(8);
  const words = row.addStack();
  words.layoutVertically();
  say(words, empty ? empty.title : news.song.title, 14.5, "bold", Color.white(), empty ? 2 : 1);
  if (!empty) {
    say(words, news.song.artist, 12.5, "medium", hue("#ffffff", 0.85));
    say(words, when(news), 12.5, "medium", hue("#ffffff", 0.85));
  }
  row.addSpacer();
  return w;
}
function lockLine(news) {
  const w = new ListWidget(), empty = EMPTY[news.state];
  w.url = SITE;
  w.addImage(SFSymbol.named(news.state === "playing" ? "music.note" : "moon.zzz").image);
  w.addText(empty ? empty.title : news.song.title);
  return w;
}
function build(family, news) {
  const p = palette(news.colour);
  if (family === "accessoryCircular") return lockCircle(news);
  if (family === "accessoryRectangular") return lockRow(news);
  if (family === "accessoryInline") return lockLine(news);
  if (family === "small") return small(news, p);
  if (family === "medium") return medium(news, p);
  return large(news, p);
}

// ── Start ────────────────────────────────────────────────
const news = await getNews();
if (config.runsInApp) {
  const menu = new Alert();
  menu.title = "punkrose widget";
  menu.message = KEY ? "Your key is in the script." : "No key yet, so this is the demo.";
  for (const name of ["Small", "Medium", "Large", "Lock Screen, round", "Lock Screen, wide"]) menu.addAction(name);
  menu.addCancelAction("Close");
  const pick = await menu.presentSheet();
  if (pick === 0) await build("small", news).presentSmall();
  if (pick === 1) await build("medium", news).presentMedium();
  if (pick === 2) await build("large", news).presentLarge();
  if (pick === 3) await build("accessoryCircular", news).presentAccessoryCircular();
  if (pick === 4) await build("accessoryRectangular", news).presentAccessoryRectangular();
} else {
  const widget = build(config.widgetFamily || "large", news);
  // iOS decides the real moment. These are only "not before" times.
  const songEnds = news.state === "playing" && news.song.endsAt ? new Date(news.song.endsAt).getTime() + 15000 : 0;
  widget.refreshAfterDate = new Date(Math.max(Date.now() + 5 * 60000, songEnds || Date.now() + 15 * 60000));
  Script.setWidget(widget);
}
Script.complete();
