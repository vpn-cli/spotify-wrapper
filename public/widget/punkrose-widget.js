// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: music;

/*
 * punkrose for the iPhone Home Screen and Lock Screen.
 * It runs in the free app Scriptable 1.8 or newer, on iOS 17 or newer.
 *
 * It only reads: the last song and one memory a day, from punkrose. It never sees your Spotify login.
 * With an empty KEY it shows a demo, and it asks the server for nothing but Snoopy.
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
const COVERS_KEPT = 20;
// iOS gives a widget about 30 seconds. After these times it is drawn with what is there.
const FEED_SECONDS = 10, CONTROL_SECONDS = 15, PICTURES_SECONDS = 7;
// iPhones have three groups of widget sizes: a small widget is 148, 155 to 159, or 170 points wide.
const screen = Device.screenSize();
const TALL = Math.max(screen.width, screen.height), WIDE = Math.min(screen.width, screen.height);
// iPads have more: 141 points on a mini, 146 to 150 on the 10-inch ones, 155 to 162 on the 11-inch ones, and 170 or more.
const K_IPAD = WIDE < 800 ? 0.85 : TALL < 1150 ? 0.91 : WIDE < 1000 ? 1 : 1.07;
const K = WIDE > 500 ? K_IPAD : TALL < 700 ? 0.93 : WIDE >= 428 ? 1.07 : 1;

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

/** A file can be damaged, and the phone can be full. The widget is drawn anyway. */
function onDisk(work) {
  try {
    return work();
  } catch (error) {
    return null;
  }
}
/** The time limit of a Request counts only the silence. A weak network that drips never reaches it. */
function inTime(work, seconds) {
  const timer = new Timer();
  const late = new Promise((_, reject) => {
    timer.timeInterval = seconds * 1000;
    timer.schedule(() => reject(new Error("too slow")));
  });
  return Promise.race([work, late]).finally(() => timer.invalidate());
}
async function picture(address) {
  if (!address) return null;
  const file = disk.joinPath(folder, address.replace(/[^a-z0-9]+/gi, "-").slice(-90));
  const kept = onDisk(() => (disk.fileExists(file) ? disk.readImage(file) : null));
  if (kept) return kept;
  try {
    const request = new Request(address);
    request.timeoutInterval = PICTURES_SECONDS;
    const image = await inTime(request.loadImage(), PICTURES_SECONDS);
    if (request.response.statusCode !== 200) return null;
    onDisk(() => disk.writeImage(file, image));
    return image;
  } catch (error) {
    return null; // the widget is drawn without it
  }
}
/** The covers of old songs go. Snoopy and the last answer stay. */
function forgetOldCovers() {
  const covers = disk.listContents(folder).filter((name) => !name.includes("-stickers-") && !name.endsWith(".json"));
  covers
    .map((name) => disk.joinPath(folder, name))
    .map((file) => ({ file, at: disk.modificationDate(file).getTime() }))
    .sort((a, b) => b.at - a.at)
    .slice(COVERS_KEPT)
    .forEach(({ file }) => disk.remove(file));
}
// Snoopy, one for each state. All come at the first start, so the sleeping one is there when the internet is gone.
const SNOOPY = {
  playing: "snoopy-v2/guitar.webp",
  paused: "snoopy-v1/r5c3.png", // on the moon
  asleep: "snoopy/snoopy-sleeping.webp",
  nothing: "snoopy-v1/r2c2.png", // with a flower
  login: "snoopy-v1/r4c3.png", // with a letter
  memory: "snoopy-v1/r3c4.png", // with tulips
};
const snoopy = {};
async function fetchSnoopy() {
  const names = Object.keys(SNOOPY);
  const pictures = await Promise.all(names.map((name) => picture(`${SITE}/stickers/${SNOOPY[name]}`)));
  names.forEach((name, i) => { snoopy[name] = pictures[i]; });
}
const snoopyFor = (news) => snoopy[news.state] || snoopy.asleep;
/** Draws a picture as large as the place allows, in the middle of it. */
function fit(c, image, x, y, w, h) {
  if (!image) return;
  const { width, height } = image.size, k = Math.min(w / width, h / height);
  c.drawImageInRect(image, box(x + (w - width * k) / 2, y + (h - height * k) / 2, width * k, height * k));
}

// ── The feed ─────────────────────────────────────────────
// A tap runs the script twice: once with the name of the button, and once to draw. Both files carry the outcome over.
const CONTROL_ACTIONS = ["back", "play", "pause", "next"], TAP_MS = 12000;
// iOS stops the script after about 30 seconds. A tap that gets lost in the first 8 of them is sent once more.
const REPEAT_WITHIN_SECONDS = 8, REPEAT_AFTER_SECONDS = 2, REPEAT_SECONDS = 6, SOON = "The song changes soon";
const answerFile = () => disk.joinPath(folder, "last-answer.json");
const tapFile = () => disk.joinPath(folder, "tap-note.json");
function demo(state) {
  const minutes = (n) => new Date(Date.now() + n * 60000).toISOString();
  if (state === "nothing" || state === "login") return { state };
  return {
    state,
    paused: state === "last",
    colour: PINK,
    buttons: "on",
    song: {
      title: "Street Lamp Radio", artist: "The Quiet Corner", cover: "demo:radio", url: "https://open.spotify.com",
      startedAt: minutes(-2), endsAt: minutes(2), heardAt: minutes(-150),
    },
    memory: { note: "Golden hour walk around the lake.", dateLabel: "Nov 2025", cover: "demo:lake" },
  };
}
function readLast() {
  const file = answerFile();
  return onDisk(() => {
    if (!disk.fileExists(file)) return null;
    const data = JSON.parse(disk.readString(file));
    return { ...data, checkedAt: data.tappedAt ? new Date(data.tappedAt) : disk.modificationDate(file) };
  });
}
/** The tap changed nothing: the song stays, with a word about it. */
function keepSong(note, extra) {
  const last = readLast(), other = cameMeanwhile();
  // A quicker tap worked: its song is right, without a word. But when this tap changes the song soon, only a later one counts.
  if (note && other && other.pressed && (note !== SOON || other.askedAt > BEGAN)) return other;
  if (last && last.song && !EMPTY[last.state]) {
    const { checkedAt, ...saved } = last;
    onDisk(() => {
      if (extra && extra.buttons) disk.writeString(answerFile(), JSON.stringify({ ...saved, buttons: extra.buttons }));
      disk.writeString(tapFile(), JSON.stringify({ at: Date.now(), ...(note ? { note } : {}), ...extra }));
    });
    return { ...last, ...(extra || {}), ...(note ? { note } : {}) };
  }
  const state = (extra && extra.state) || (extra ? "nothing" : "offline");
  onDisk(() => disk.writeString(tapFile(), JSON.stringify({ at: Date.now(), state, ...(note ? { note } : {}) })));
  return { state };
}
/** Two runs of the script can overlap: quick taps, or a tap while iOS looks by itself. */
const BEGAN = Date.now(), AT_BEGIN = readLast() || {};
/** The answer that another run wrote during this one, or null. */
function cameMeanwhile() {
  const last = readLast();
  return last && last.askedAt !== AT_BEGIN.askedAt ? last : null;
}
function keepAnswer(answer, isTap, isPress) {
  // A look may have read the song from before the press, so only a later press counts more than a press.
  const other = cameMeanwhile(), isLater = other && other.askedAt > BEGAN;
  // Two presses: the one that Spotify did last is right. A tap that was sent again can be older and still be the last one.
  const heard = ({ song }) => (song && Date.parse(song.heardAt)) || 0;
  const isNewerPress = other && other.pressed && (heard(other) - heard(answer) || other.askedAt - BEGAN) > 0;
  if (other && (isPress ? isNewerPress : other.pressed || isLater)) return other;
  const kept = { ...answer, askedAt: BEGAN, ...(isTap ? { tappedAt: Date.now() } : {}), ...(isPress ? { pressed: true } : {}) };
  onDisk(() => disk.writeString(answerFile(), JSON.stringify(kept)));
  return { ...answer, checkedAt: new Date() };
}
function forgetTapNote() {
  onDisk(() => { if (disk.fileExists(tapFile())) disk.remove(tapFile()); });
}
function wait(seconds) {
  return new Promise((done) => {
    const timer = new Timer();
    timer.timeInterval = seconds * 1000;
    timer.schedule(done);
  });
}
/** Null when no whole answer came: a lost connection, or the login page of a hotel. */
async function askControl(key, tap, seconds) {
  try {
    const request = new Request(`${SITE}/api/widget/control`);
    request.method = "POST";
    request.headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" };
    request.body = JSON.stringify({ ...tap, waits: seconds });
    request.timeoutInterval = seconds;
    const text = await inTime(request.loadString(), seconds), code = request.response.statusCode;
    return { code, answer: code === 200 ? JSON.parse(text) : onDisk(() => JSON.parse(text)) };
  } catch (error) {
    return null;
  }
}
/** Each tap has a number. After a fault the same tap goes out once more, and punkrose knows it: "next" never happens twice. */
async function sendTap(key, action) {
  const tap = { do: action, tap: `${BEGAN.toString(36)}-${Math.random().toString(36).slice(2, 12)}` };
  let hasTime = true;
  const late = new Timer();
  late.timeInterval = REPEAT_WITHIN_SECONDS * 1000;
  late.schedule(() => { hasTime = false; });
  const first = await askControl(key, tap, CONTROL_SECONDS);
  late.invalidate();
  const isDone = first && first.code < 500 && !(first.code === 200 && first.answer.unsure);
  if (isDone || !hasTime) return first;
  await wait(REPEAT_AFTER_SECONDS);
  const second = await askControl(key, tap, REPEAT_SECONDS);
  // The first answer said that Spotify took the tap. An error now does not change that.
  return second && (second.code === 200 || !first || first.code !== 200) ? second : first;
}
async function sendControl(key, action) {
  const file = answerFile(), reply = await sendTap(key, action);
  if (reply && reply.code === 401) {
    onDisk(() => {
      if (disk.fileExists(file)) disk.remove(file);
      disk.writeString(tapFile(), JSON.stringify({ at: Date.now(), state: "login" }));
    });
    return { state: "login" };
  }
  if (reply && reply.code === 409) {
    const needs = reply.answer && reply.answer.needs;
    if (needs === "login") return keepSong(null, { buttons: "off" });
    if (needs === "player") return keepSong("Open punkrose first");
    if (needs === "premium") return keepSong("Needs Spotify Premium");
  }
  if (!reply || reply.code !== 200) return keepSong("No connection, try again");
  const { unsure, ...answer } = reply.answer;
  const kept = unsure && !answer.song ? null : keepAnswer(answer, true, !unsure);
  // Spotify took the tap, but does not show the new song yet.
  if (unsure) return keepSong(SOON);
  forgetTapNote();
  return kept;
}
/** `isTap`: the round arrow. It always asks the server, and the drawing after it does not ask again. */
async function readFeed(key, isTap) {
  const file = answerFile(), noteFile = tapFile();
  if (!isTap) {
    if (disk.fileExists(noteFile)) {
      // iOS draws all widgets of the Home Screen after a tap. Each size says the word once.
      const tap = onDisk(() => JSON.parse(disk.readString(noteFile)));
      const family = config.widgetFamily || "large", saidBy = (tap && tap.saidBy) || [], isNew = !saidBy.includes(family);
      onDisk(() => (tap ? disk.writeString(noteFile, JSON.stringify({ ...tap, saidBy: [...saidBy, family] })) : disk.remove(noteFile)));
      if (tap && isNew && Date.now() >= tap.at && Date.now() - tap.at < TAP_MS) {
        if (tap.state) return { state: tap.state };
        const last = readLast();
        if (last && last.song && !EMPTY[last.state]) {
          return { ...last, ...(tap.buttons ? { buttons: tap.buttons } : {}), ...(tap.note ? { note: tap.note } : {}) };
        }
      }
    }
    const last = readLast();
    if (last && last.tappedAt && Date.now() >= last.tappedAt && Date.now() - last.tappedAt < TAP_MS) return last;
  } else onDisk(() => { if (disk.fileExists(noteFile)) disk.remove(noteFile); });
  try {
    const request = new Request(`${SITE}/api/widget/feed`);
    request.headers = { Authorization: `Bearer ${key}`, Accept: "application/json" };
    request.timeoutInterval = FEED_SECONDS;
    const text = await inTime(request.loadString(), FEED_SECONDS), code = request.response.statusCode;
    if (code === 401) {
      if (disk.fileExists(file)) disk.remove(file); // the key was withdrawn: forget the last answer too
      return { state: "login" };
    }
    if (code !== 200) throw new Error("no answer");
    const kept = keepAnswer(JSON.parse(text), isTap);
    if (isTap) forgetTapNote(); // a quicker tap failed
    return kept;
  } catch (error) {
    // A quicker look worked: its song, and the drawing after this tap does not ask again.
    if (isTap && cameMeanwhile()) return keepSong(null, {});
    // No connection: show the last answer again, with the time at which it was true.
    const last = readLast(), isYoung = last && Date.now() - last.checkedAt.getTime() <= KEEP_FOR_DAYS * 864e5;
    // The drawing after a tap does not wait again. Without a song there is no line for a word, so the whole card says it.
    if (isTap) return isYoung && last.song && !EMPTY[last.state] ? keepSong("No connection, try again", {}) : keepSong(null, { state: "offline" });
    return isYoung ? last : { state: "offline" };
  }
}
async function getNews() {
  const parameter = (args.widgetParameter || "").trim().toLowerCase();
  const wantsDemo = parameter.startsWith("demo") || !KEY;
  const action = args.widgetAction ? args.widgetAction.id : null;
  const news = wantsDemo
    ? demo(parameter.replace("demo", "").trim() || "playing")
    : CONTROL_ACTIONS.includes(action)
      ? await sendControl(KEY, action)
      : await readFeed(KEY, action === "refresh");
  news.checkedAt = news.checkedAt || new Date();
  news.colour = /^#[0-9a-f]{6}$/i.test(news.colour || "") ? news.colour : PINK;
  if (!EMPTY[news.state] && !news.song) news.state = "nothing";
  // The song's end is past: do not say that it plays.
  if (news.state === "playing" && news.song.endsAt && new Date(news.song.endsAt).getTime() + 90000 < Date.now()) news.state = "last";
  return news;
}
/** All pictures of this size at the same time, so that a weak network makes the person wait only once. */
async function loadPictures(news, family) {
  // The Lock Screen shows only white shapes, so it needs no picture.
  if (family.startsWith("accessory")) return;
  // A cover that can't load is painted. "demo:" is no address, so the demo always paints.
  const load = async (address, kind) => ((address || "").startsWith("https://") && (await picture(address))) || demoCover(kind);
  const showsMemory = news.memory && family !== "small" && family !== "medium";
  const [cover, memory] = await Promise.all([news.song && load(news.song.cover, "radio"), showsMemory && load(news.memory.cover, "lake"), fetchSnoopy()]);
  if (cover) news.song.image = cover;
  if (memory) news.memory.image = memory;
  onDisk(forgetOldCovers);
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
/** Nothing plays: "Paused", or when the song was heard if it ran out or if it is of another day. */
function stopped(news) {
  const isToday = new Date(news.song.heardAt || news.song.startedAt).toDateString() === new Date().toDateString();
  return news.state === "last" && news.paused && isToday ? "Paused" : when(news);
}
const EMPTY = {
  nothing: { title: "What shall we play?", text: "Your next song shows up here." },
  login: { title: "Hello again", text: "This script is old. Hold the widget, tap Edit Widget and choose your new one. Or copy it again:" },
  offline: { title: "No connection", text: "I look again in a while." },
};

/** Nothing plays: the card goes to night, on a light phone and on a dark one. */
function night(base) {
  return {
    ...palette(base),
    top: hue(mix(base, "#1b1838", 0.16)), middle: hue(mix(base, "#1f1b3d", 0.2)), bottom: hue(mix(base, "#2a2450", 0.3)),
    ink: hue(mix(base, "#ffffff", 0.12)), ink2: hue(mix(base, "#dcd2e2", 0.3)),
    paper: hue("#ffffff", 0.14),
  };
}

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
/** A button as a rose, cut out of paper like the stickers. The pink one has the colour of the album, the other one is white. */
function rose(parent, p, name, size, album) {
  const flower = parent.addStack();
  flower.size = new Size(size + 4, size + 7);
  flower.backgroundImage = draw(size + 4, size + 7, (c) => {
    const m = size / 2 + 2, r = size / 2, ink = mix(p.base, "#000000", 0.36);
    const petals = (y, radius, color) => {
      for (let i = 0; i < 6; i++) dot(c, m + Math.cos(((i + 0.5) * Math.PI) / 3) * radius * 0.6, y + Math.sin(((i + 0.5) * Math.PI) / 3) * radius * 0.6, radius * 0.4, color);
      dot(c, m, y, radius * 0.74, color);
    };
    for (const grow of [1.6, 0.8]) petals(m + 3.6, r + grow - 0.6, hue("#1d1026", 0.05));
    petals(m + 3, r, hue(mix(p.base, album ? ink : "#ffffff", album ? 0.6 : 0.42)));
    if (!album) petals(m, r + 0.7, hue(mix(p.base, "#ffffff", 0.42)));
    petals(m, r, Color.white());
    if (!album) return;
    petals(m, r - 2.2, hue(p.base));
    dot(c, m, m, r * 0.62, hue(mix(p.base, "#ffffff", 0.76)));
  });
  flower.setPadding(0, 0, 3, 0);
  flower.centerAlignContent();
  symbol(flower, name, size * 0.38, hue(album ? p.on : mix(p.base, "#000000", 0.36)));
  return flower;
}
/** Until when the song plays. Scriptable can't stop a time that moves, so after the end of the song it would be wrong. */
function songEnd(parent, news, p, size) {
  const starts = Date.parse(news.song.startedAt), ends = Date.parse(news.song.endsAt);
  if (news.state !== "playing" || news.note || !(ends > starts) || ends < Date.now()) return false;
  const row = parent.addStack();
  row.centerAlignContent();
  symbol(row, "music.note", size - 2, p.ink2);
  row.addSpacer(5);
  say(row, "until", size, "medium", p.ink2);
  row.addSpacer(4);
  say(row, clock(new Date(ends)), size, "bold", p.ink);
  return true;
}
/** When the widget asked punkrose. A tap always changes it, also when the song is still the same. */
const checked = (news) => `Checked ${clock(news.checkedAt)}`;
/** The line in the place of the time: a moon and "Paused", or a note such as "No connection, try again". */
function songLine(parent, news, p, line) {
  if (news.state !== "last" || news.note) return say(parent, line, 12, "medium", p.ink2);
  const row = parent.addStack();
  row.centerAlignContent();
  row.spacing = 5;
  symbol(row, "moon.zzz", 13, p.ink);
  say(row, line, 13, "bold", p.ink);
}
function refreshButton(parent, p, news, height = 0) {
  const button = felt(parent.addStack());
  button.size = new Size(0, height); // 0: as high as it needs
  button.centerAlignContent();
  button.spacing = 4;
  rose(button, p, "arrow.clockwise", 32);
  say(button, clock(news.checkedAt), 12.5, "semi", p.ink2);
  button.setAction(LOOK, { id: "refresh" }); // the script runs again, and reads the feed
  return button;
}

// ── Taps ─────────────────────────────────────────────────
// A tap beside the buttons looks for the song again. It can't open the installed punkrose: iOS gives every address to
// the browser. So the card has no empty place: its parts lie side by side, and none lies in another one, because
// VoiceOver finds no button in a button.
const LOOK = "Look for the song again", REFRESH = "Refresh";
/** iOS feels a tap only where something is drawn, so the ground has a colour that nobody sees. */
function felt(part) {
  part.backgroundColor = hue("#000000", 0.001);
  return part;
}
/** VoiceOver reads only the name of a button, so the words in it belong to the name. */
const aloud = (...words) => [...words, REFRESH].join(". ");
function looks(part, title = REFRESH) {
  felt(part).setAction(title, { id: "refresh" });
  return part;
}
/** The empty place over, under or beside something: as wide and as high as there is room. */
function filler(parent) {
  const place = looks(parent.addStack());
  place.layoutVertically();
  place.addSpacer();
  place.addStack().addSpacer();
}
const canPress = (news) => news.buttons === "on" && (news.state === "playing" || news.state === "last");
/** Back, Pause or Play, and Next. The gaps between them belong to them, and the rest of the line looks again. */
function musicButtons(parent, p, news, { sizes: [side, middle], gap, edge = 0, inTheRest }) {
  const on = news.state === "playing", row = parent.addStack();
  row.centerAlignContent();
  const each = [["Back", "backward.fill", side], [on ? "Pause" : "Play", on ? "pause.fill" : "play.fill", middle], ["Next", "forward.fill", side]];
  each.forEach(([title, name, size], i) => {
    const place = felt(row.addStack());
    place.centerAlignContent();
    place.setPadding(0, i ? gap / 2 : edge, 0, gap / 2);
    place.size = new Size(size + 4 + (i ? gap / 2 : edge) + gap / 2, middle + 7);
    rose(place, p, name, size, i === 1);
    place.setAction(title, { id: title.toLowerCase() });
  });
  if (inTheRest) return inTheRest(row);
  const rest = looks(row.addStack());
  rest.size = new Size(0, middle + 7);
  rest.addSpacer();
}

// ── Pictures ─────────────────────────────────────────────
/** Little Record: the cover on the plate, with the arm down while it plays. */
function littleRecord(parent, p, news) {
  const W = 132, D = 94, d = 84, inset = (D - d) / 2, on = news.state === "playing", has = !!news.song;
  const k = K * 0.9; // room for the title under it
  // The arm and Snoopy lie over the record and over the plate, so both pictures draw them, at the same place.
  const front = (c, dx, dy) => {
    arm(c, 116 - dx, 24 - dy, on || !has ? 55 : 30, on ? 35 : 3, p.base); // a short one leaves room for the moon
    if (has && on) fit(c, snoopy.playing, 88 - dx, 49 - dy, 44, 48);
    if (has && !on) fit(c, snoopy.paused, 84 - dx, 50 - dy, 46, 46);
  };
  const plate = draw(W, D + 4, (c) => {
    for (const grow of [2, 1, 0]) dot(c, D / 2, D / 2 + 2.5, D / 2 - 0.5 + grow * 0.6, hue("#1d1026", 0.06));
    dot(c, D / 2, D / 2, D / 2 - 0.5, hue(mix(p.base, "#ffffff", 0.34)));
    dot(c, D / 2, D / 2, D / 2 - 1.4, hue(mix(p.base, "#ffffff", 0.1)));
    for (let i = 0; i < 60; i++) dot(c, D / 2 + (D / 2 - 3.2) * Math.cos(i * 0.10472), D / 2 + (D / 2 - 3.2) * Math.sin(i * 0.10472), 0.75, hue(mix(p.base, "#ffffff", 0.62)));
    front(c, 0, 0);
  });
  const stage = parent.addStack();
  stage.size = new Size(W * k, (D + 4) * k);
  stage.backgroundImage = plate;
  stage.setPadding(inset * k, inset * k, (inset + 4) * k, 0);
  stage.topAlignContent();
  const disc = stage.addStack();
  disc.size = new Size(d * k, d * k);
  disc.cornerRadius = (d * k) / 2; // this makes the square cover round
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
    } else if (snoopyFor(news)) fit(c, snoopyFor(news), m - 32, m - 33, 64, 66);
    else face(c, m, m - 1, 30, false, hue(INK), hue(mix(p.base, "#ffffff", 0.4)));
    front(c, inset, inset);
  }), d * k, d * k);
  stage.addSpacer();
}
/** A small music note, for the air around the guitar. */
function note(c, x, y, size, color) {
  dot(c, x, y, size * 0.28, color);
  rounded(c, box(x + size * 0.14, y - size * 0.85, size * 0.14, size * 0.87), size * 0.07, color);
  rounded(c, box(x + size * 0.14, y - size * 0.85, size * 0.42, size * 0.2), size * 0.1, color);
}
/** Paper Player: the sleeve, and the record that comes out of it. */
function paperPlayer(news) {
  const on = news.state === "playing";
  return draw(148, 124, (c) => {
    darkRecord(c, on ? 98 : 78, 64, 47, news.colour);
    c.drawImageInRect(sleeve(news.song.image, 102), box(1, 9, 110, 112), -3);
    c.drawImageInRect(tape(news.colour, 50, 15), box(17, 4.5, 50, 15), -7);
    if (on) {
      note(c, 134, 52, 11, Color.white());
      note(c, 121, 42, 8, Color.white());
      fit(c, snoopy.playing, 92, 66, 54, 58);
      return;
    }
    c.drawImageInRect(draw(94, 98, (d) => rounded(d, box(0, 0, 94, 98), 9, hue("#17132e", 0.42))), box(9, 15, 94, 98), -3);
    for (const [x, y, r] of [[128, 14, 1.3], [142, 30, 1], [112, 8, 1]]) dot(c, x, y, r, Color.white());
    fit(c, snoopy.paused, 84, 58, 62, 64);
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
    fit(c, snoopy.memory, 98, 91, 50, 54);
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
/** What a tap on the widget opens: punkrose, or its widget steps when this script is too old. */
const home = (news) => (news.state === "login" ? `${SITE}/?widget=steps` : SITE);
function card(news, p) {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [p.top, p.middle, p.bottom];
  g.locations = [0, 0.5, 1];
  w.backgroundGradient = g;
  if (NO_CARD) w.backgroundStyle = "transparent";
  w.url = home(news);
  return w;
}
function small(news, p) {
  const w = card(news, p), empty = EMPTY[news.state], size = K < 1 ? 13 : 14;
  const hasButtons = canPress(news);
  w.setPadding(0, 0, 0, 0);
  // Without a song a tap opens punkrose, as the words say.
  const ground = (part) => (empty ? part : looks(part));
  const top = empty ? w.addStack() : looks(w.addStack(), aloud(news.song.title, news.song.artist));
  top.layoutVertically();
  top.setPadding(12, 13, 0, 13);
  littleRecord(top, p, news);
  top.addSpacer();
  const title = top.addStack(); // alone in its line: Apple's letters are wide
  if (!empty) say(title, news.song.title, size, "bold", p.ink);
  title.addSpacer();
  const row = w.addStack();
  row.centerAlignContent();
  const left = ground(row.addStack());
  left.setPadding(0, 13, 11, 5);
  left.centerAlignContent();
  if (!empty) left.size = new Size(0, 44); // as high as the button beside it
  const words = left.addStack();
  words.layoutVertically();
  if (empty) say(words, empty.title, size, "bold", p.ink, 2);
  const below = !empty ? (news.note || (news.state === "playing" ? news.song.artist : stopped(news))) : news.state === "login" ? "Tap to get a key" : "";
  if (below) say(words, below, 11.5, "medium", p.ink2, news.note ? 2 : 1).minimumScaleFactor = 0.7; // "Heard at 10:38 PM" on an iPad mini
  if (!empty && !news.note) say(words, checked(news), 11, "medium", p.ink2);
  left.addSpacer();
  if (hasButtons) {
    const on = news.state === "playing", place = felt(row.addStack());
    place.setPadding(0, 1, 11, 13); // 44 points wide, for a finger
    rose(place, p, on ? "pause.fill" : "play.fill", 26, true);
    place.setAction(on ? "Pause" : "Play", { id: on ? "pause" : "play" });
  } else if (news.state !== "login") {
    const place = looks(row.addStack(), LOOK);
    place.setPadding(0, 1, 11, 13); // 44 points wide, for a finger
    rose(place, p, "arrow.clockwise", 26, true);
  }
  return w;
}
/** The cover opens the song in Spotify. It has a fixed size, so that a long title can't push it. */
function coverPart(parent, news, width, height, [top, right, bottom, left], fills) {
  const place = felt(parent.addStack());
  place.url = news.song.url || SITE;
  place.layoutVertically();
  place.setPadding(top, left, bottom, right);
  place.size = new Size(width + left + right, fills ? 0 : height + top + bottom);
  if (fills) place.addSpacer();
  put(place, paperPlayer(news), width, height);
  if (fills) place.addSpacer();
}
/** The song and its buttons. It takes the whole height, or `height` when there is something under it. */
function songPart(parent, news, p, pad, height) {
  const hasButtons = canPress(news);
  const row = parent.addStack();
  row.centerAlignContent();
  if (height) row.size = new Size(0, pad + height);
  coverPart(row, news, 148 * K, 124 * K, [pad, 8, height ? 0 : pad, 14], true);
  const side = row.addStack();
  side.layoutVertically();
  filler(side);
  const line = news.note || stopped(news);
  const words = looks(side.addStack(), hasButtons ? aloud(news.song.title, news.song.artist) : aloud(news.song.title, news.song.artist, line));
  words.layoutVertically();
  words.setPadding(height ? pad : 0, 4, 2, 14);
  say(words, news.song.title, 18, "bold", p.ink, 2);
  words.addSpacer(2);
  const artist = words.addStack();
  say(artist, news.song.artist, 13, "medium", p.ink2);
  artist.addSpacer();
  const below = looks(side.addStack(), hasButtons ? LOOK : REFRESH);
  below.centerAlignContent();
  below.setPadding(0, 4, hasButtons ? 7 : 12, 14);
  if (hasButtons) {
    below.spacing = 6;
    // After a tap the line shows the time of the look, also when it finds the same old song.
    const isPaused = line === "Paused", isTapped = Date.now() - (news.tappedAt || 0) < TAP_MS;
    const isPlain = !news.note && !isPaused && (news.state === "playing" || isTapped);
    if (!isPlain) songLine(below, news, p, line);
    if (isPlain || (K >= 1 && !news.note)) { // longer words, and a small screen, need the whole line
      const arrow = below.addStack();
      arrow.size = new Size(20, 20);
      arrow.cornerRadius = 10;
      arrow.backgroundColor = Color.white();
      arrow.centerAlignContent();
      symbol(arrow, "arrow.clockwise", 10, hue(mix(p.base, "#000000", 0.36)));
    }
    if (isPlain || isPaused) say(below, isPlain ? checked(news) : clock(news.checkedAt), 12, "medium", p.ink2);
  } else if (!songEnd(below, news, p, 13)) songLine(below, news, p, line);
  below.addSpacer();
  if (hasButtons) musicButtons(side, p, news, { sizes: [32, 42], gap: 8, edge: 4 });
  else {
    const buttons = side.addStack(), open = felt(buttons.addStack());
    buttons.centerAlignContent();
    open.setPadding(0, 4, 0, 8);
    open.size = new Size(58, 49);
    open.url = SITE;
    rose(open, p, "music.note", 42, true);
    // The rest of the line belongs to it. In a stack of its own it would take half of the room, and iOS would cut the time.
    refreshButton(buttons, p, news, 49).addSpacer();
  }
  filler(side);
}
function emptyPart(parent, news, p) {
  const empty = EMPTY[news.state], art = snoopyFor(news);
  const row = parent.addStack();
  row.centerAlignContent();
  if (art) {
    const k = K * Math.min(112 / art.size.width, 104 / art.size.height);
    put(row, art, art.size.width * k, art.size.height * k);
    row.addSpacer(18);
  }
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
    go.button.url = news.state === "login" ? home(news) : `${SITE}/?screen=mix`;
  }
  buttons.centerAlignContent();
  if (news.state !== "login") refreshButton(buttons, p, news);
  row.addSpacer();
}
const hasSong = (news) => Boolean(news.song) && !EMPTY[news.state];
function medium(news, p) {
  const w = card(news, p), has = hasSong(news);
  if (has) w.setPadding(0, 0, 0, 0);
  else w.setPadding(12, 14, 12, 14);
  if (has) songPart(w, news, p, 12);
  else emptyPart(w, news, p);
  return w;
}
const dashes = (long, isUpright, colour) => draw(isUpright ? 3 : long, isUpright ? long : 3, (c) => {
  for (let at = 2; at < long; at += 8) rounded(c, isUpright ? box(0.8, at, 1.5, 4.5) : box(at, 0.8, 4.5, 1.5), 0.7, hue(colour, 0.5));
});
function memoryWords(parent, news, p, lines) {
  say(parent, "Today's memory", 12, "semi", p.ink2);
  parent.addSpacer(4);
  say(parent, news.memory.note, 18, "bold", p.ink, lines);
  parent.addSpacer(5);
  if (news.memory.dateLabel) say(parent, news.memory.dateLabel, 13, "medium", p.ink2);
}
function large(news, p) {
  const w = card(news, p), has = hasSong(news);
  // With a song every part brings its own edge, so that a tap on the edge counts too.
  if (has) w.setPadding(0, 0, 0, 0);
  else w.setPadding(14, 14, 14, 14);
  if (has) songPart(w, news, p, 14, news.memory ? Math.max(124 * K, 141) : 0);
  else emptyPart(w, news, p);
  if (!news.memory) return w;
  const between = has ? looks(w.addStack()) : w.addStack();
  between.layoutVertically();
  between.addSpacer();
  const middle = between.addStack();
  middle.addSpacer();
  put(middle, dashes(300, false, news.colour), 300 * K, 3 * K);
  middle.addSpacer();
  between.addSpacer();
  const row = has ? looks(w.addStack(), aloud("Today's memory", news.memory.note)) : w.addStack();
  if (has) row.setPadding(0, 14, 14, 14);
  else row.url = `${SITE}/?screen=memories`;
  row.centerAlignContent();
  const words = row.addStack();
  words.layoutVertically();
  memoryWords(words, news, p, 4);
  row.addSpacer(10);
  row.addSpacer();
  put(row, memoryPrint(news), 148 * K, 146 * K);
  return w;
}
/** The widest size, only on an iPad: the song on the left, the memory on the right. */
function wide(news, p) {
  if (!hasSong(news)) return large(news, p);
  const w = card(news, p), hasButtons = canPress(news);
  w.setPadding(0, 0, 0, 0);
  const halves = w.addStack();
  halves.centerAlignContent();
  const left = halves.addStack();
  left.layoutVertically();
  filler(left);
  const top = left.addStack();
  top.centerAlignContent();
  coverPart(top, news, 196 * K, 164 * K, [0, 14, 18, 22], false);
  const line = news.note || stopped(news);
  const words = looks(top.addStack(), aloud(news.song.title, news.song.artist, line));
  words.layoutVertically();
  words.setPadding(0, 0, 18, 10);
  words.size = new Size(0, 164 * K + 18);
  say(words, news.song.title, 24, "bold", p.ink, 3);
  words.addSpacer(4);
  say(words, news.song.artist, 16, "medium", p.ink2, 2);
  words.addSpacer(8);
  const below = words.addStack();
  if (!songEnd(below, news, p, 15)) songLine(below, news, p, line);
  below.addSpacer();
  const look = (row) => {
    const place = looks(row.addStack(), LOOK);
    place.size = new Size(0, 66 * K + 7);
    place.centerAlignContent();
    place.setPadding(0, hasButtons ? 12 : 22, 0, 12);
    const pill = place.addStack();
    pill.centerAlignContent();
    pill.spacing = 7;
    pill.setPadding(8, 11, 8, 14);
    pill.cornerRadius = 19;
    pill.backgroundColor = p.paper;
    symbol(pill, "arrow.clockwise", 15, p.ink);
    const time = pill.addStack();
    time.layoutVertically();
    say(time, "Checked", 10.5, "medium", p.ink2);
    say(time, clock(news.checkedAt), 13, "bold", p.ink);
    place.addSpacer(); // the rest of the line
  };
  if (hasButtons) musicButtons(left, p, news, { sizes: [52 * K, 66 * K], gap: 14, edge: 22, inTheRest: look });
  else {
    const row = left.addStack();
    row.centerAlignContent();
    look(row);
  }
  filler(left);
  if (!news.memory) return w;
  const right = looks(halves.addStack(), aloud("Today's memory", news.memory.note));
  right.layoutVertically();
  right.addSpacer();
  const inside = right.addStack();
  inside.centerAlignContent();
  put(inside, dashes(270, true, news.colour), 3 * K, 270 * K);
  inside.addSpacer(18);
  const memory = inside.addStack();
  memory.layoutVertically();
  memory.size = new Size(208 * K, 0);
  const print = memory.addStack();
  put(print, memoryPrint(news), 188 * K, 186 * K);
  print.addSpacer(); // as wide as its place, so that iOS doesn't put the words in the middle
  memory.addSpacer(8);
  memoryWords(memory, news, p, 2);
  inside.addSpacer(18);
  right.addSpacer();
  return w;
}
// The Lock Screen shows no memory: other people can read it.
function lockCircle(news) {
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  w.url = home(news);
  put(w, lockRecord(62, news), 62, 62).centerAlignImage();
  return w;
}
function lockRow(news) {
  const w = new ListWidget(), empty = EMPTY[news.state];
  w.url = home(news);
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
  w.url = home(news);
  w.addImage(SFSymbol.named(news.state === "playing" ? "music.note" : "moon.zzz").image);
  w.addText(empty ? empty.title : news.song.title);
  return w;
}
function build(family, news) {
  const p = news.state === "last" && !NO_CARD ? night(news.colour) : palette(news.colour);
  if (family === "accessoryCircular") return lockCircle(news);
  if (family === "accessoryRectangular") return lockRow(news);
  if (family === "accessoryInline") return lockLine(news);
  if (family === "small") return small(news, p);
  if (family === "medium") return medium(news, p);
  if (family === "extraLarge") return wide(news, p);
  return large(news, p);
}

// ── Start ────────────────────────────────────────────────
const news = await getNews();
await loadPictures(news, config.widgetFamily || "large");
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
  if (news.note === SOON) widget.refreshAfterDate = new Date(Date.now() + 15000);
  else widget.refreshAfterDate = new Date(Math.max(Date.now() + 5 * 60000, songEnds || Date.now() + 15 * 60000));
  Script.setWidget(widget);
}
Script.complete();
