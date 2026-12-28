/*
 * A small stand-in for the app Scriptable, so that the real punkrose-widget.js can draw in a browser.
 * It is not Scriptable: iOS does the real layout. But it is strict: a name that is not in Scriptable's
 * documentation (scriptable-names.js) stops the script, so a wrong call can't hide.
 */
(() => {
  const strict = (object, name) => new Proxy(object, {
    get(t, k) { check(name, k); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; },
    set(t, k, v) { check(name, k); t[k] = v; return true; },
  });
  const used = (window.USED = new Set());
  function check(name, k) {
    if (typeof k === 'symbol' || k.startsWith('_') || k === 'then' || k === 'toJSON' || k === 'constructor') return;
    const d = window.DOCS[name];
    if (!d.props.includes(k) && !d.methods.includes(k)) throw new Error(`Not in Scriptable's documentation: ${name}.${k}`);
    used.add(`${name}.${k}`);
  }
  const need = (args, n, what) => { if (args.length < n || [...args].slice(0, n).some((a) => a === undefined || (typeof a === 'number' && Number.isNaN(a)))) throw new Error('Missing or bad argument: ' + what); };

  class Color { constructor(hex, alpha = 1) { if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('Bad colour ' + hex); this._hex = hex; this._a = alpha; }
    _css(mode) { if (this._pair) return this._pair[mode === 'dark' ? 1 : 0]._css(mode); const n = parseInt(this._hex.slice(1), 16); return `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${this._a})`; } }
  const ColorDoc = new Proxy(Color, { construct: (t, a) => new t(...a), get: (t, k) => ({ white: () => new Color('#ffffff'), black: () => new Color('#000000'), clear: () => new Color('#000000', 0), dynamic: (l, d) => { const c = new Color('#000000'); c._pair = [l, d]; return c; } })[k] ?? (check('Color', k), t[k]) });
  class Point { constructor(x, y) { need(arguments, 2, 'Point'); this.x = x; this.y = y; } }
  class Size { constructor(width, height) { need(arguments, 2, 'Size'); this.width = width; this.height = height; } }
  class Rect { constructor(x, y, width, height) { need(arguments, 4, 'Rect'); Object.assign(this, { x, y, width, height }); } }
  class LinearGradient { constructor() { return strict(this, 'LinearGradient'); } }
  const gradientCss = (g, m) => `linear-gradient(180deg, ${g.colors.map((c, i) => c._css(m) + ' ' + g.locations[i] * 100 + '%').join(', ')})`;
  const Font = new Proxy({}, { get: (_, k) => { check('Font', k); return (size) => ({ _size: size, _weight: /^bold/.test(k) ? 700 : /^semibold/.test(k) ? 600 : 500 }); } });

  class Img { constructor(source, w, h) { this._src = source; this.size = new Size(w, h); } }
  class Path { constructor() { this._ops = []; const o = this._ops, add = (n) => (...a) => { need(a, 1, 'Path.' + n); o.push([n, a]); };
    for (const n of ['move', 'addLine', 'addLines', 'addRect', 'addRoundedRect', 'addEllipse', 'addCurve', 'addQuadCurve']) this[n] = add(n); this.closeSubpath = () => o.push(['closeSubpath', []]); return strict(this, 'Path'); } }
  function trace(x, path) { x.beginPath(); for (const [n, a] of path._ops) {
    if (n === 'move') x.moveTo(a[0].x, a[0].y); if (n === 'addLine') x.lineTo(a[0].x, a[0].y);
    if (n === 'addLines') a[0].forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
    if (n === 'addRoundedRect') { need(a, 3, 'addRoundedRect'); x.roundRect(a[0].x, a[0].y, a[0].width, a[0].height, a[1]); }
    if (n === 'addQuadCurve') { need(a, 2, 'addQuadCurve'); x.quadraticCurveTo(a[1].x, a[1].y, a[0].x, a[0].y); }
    if (n === 'closeSubpath') x.closePath(); } }
  class DrawContext {
    constructor() { this.opaque = true; this.respectScreenScale = false; this._mode = 'light';
      const X = () => { if (!this._x) { const k = this.respectScreenScale ? window.SCREEN_SCALE || 3 : 1; const c = document.createElement('canvas'); c.width = Math.round(this.size.width * k); c.height = Math.round(this.size.height * k); this._x = c.getContext('2d'); this._x.scale(k, k); this._x.imageSmoothingQuality = 'high'; if (this.opaque) { this._x.fillStyle = '#fff'; this._x.fillRect(0, 0, 9e3, 9e3); } } return this._x; };
      const E = (r) => { const x = X(); x.beginPath(); x.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, 7); return x; };
      Object.assign(this, {
        setFillColor: (c) => (X().fillStyle = c._css('light')), setStrokeColor: (c) => (X().strokeStyle = c._css('light')), setLineWidth: (w) => (X().lineWidth = w),
        fillEllipse: (r) => E(r).fill(), strokeEllipse: (r) => E(r).stroke(), fillRect: (r) => X().fillRect(r.x, r.y, r.width, r.height),
        addPath: (p) => (this._p = p), fillPath: () => { trace(X(), this._p); X().fill(); }, strokePath: () => { trace(X(), this._p); X().stroke(); },
        drawImageInRect: (i, r, turn = 0) => { if (!(i instanceof Img)) throw new Error('drawImageInRect needs an Image'); const x = X(); x.save(); x.translate(r.x + r.width / 2, r.y + r.height / 2); x.rotate((turn * Math.PI) / 180); x.drawImage(i._src, -r.width / 2, -r.height / 2, r.width, r.height); x.restore(); },
        getImage: () => new Img(X().canvas, this.size.width, this.size.height) });
      return strict(this, 'DrawContext'); }
  }

  const SYMBOLS = {
    'arrow.clockwise': '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400L19.500 9M19.600 3.800V9.200H14.200"/>',
    'music.note': '<path d="M9 18V5.500l9-2V16"/><ellipse cx="6.500" cy="18" rx="2.700" ry="2.200" fill="currentColor"/><ellipse cx="15.500" cy="16" rx="2.700" ry="2.200" fill="currentColor"/>',
    'moon.zzz': '<path d="M18 15.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 8.500 10.500Z" fill="currentColor"/><path d="M15 4h4.500L15 9.500h4.500" />',
    'play.fill': '<path d="M6.5 4.8L19.5 12 6.5 19.2Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    'pause.fill': '<rect x="5.5" y="4.5" width="4.5" height="15" rx="1.4" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4.5" height="15" rx="1.4" fill="currentColor" stroke="none"/>',
    'backward.fill': '<path d="M12 6.5L3.5 12 12 17.5Z M20.5 6.5L12 12 20.5 17.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    'forward.fill': '<path d="M3.5 6.5L12 12 3.5 17.5Z M12 6.5L20.5 12 12 17.5Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  };
  const SFSymbol = { named: (n) => { if (!SYMBOLS[n]) throw new Error('No picture for symbol ' + n); return strict({ applyFont() {}, image: Object.assign(new Img(null, 20, 20), { _symbol: SYMBOLS[n] }) }, 'SFSymbol'); } };

  // Widgets: a tree first, then HTML
  class Element { constructor(kind, doc) { this._kind = kind; this._doc = doc; this._kids = [];
      const add = (kid) => { this._kids.push(kid); return strict(kid, kid._doc); };
      this.addText = (t) => { if (typeof t !== 'string') throw new Error('addText needs text, got ' + t); return add(Object.assign(new Element('text', 'WidgetText'), { text: t })); };
      this.addDate = (d) => { if (!(d instanceof Date) || isNaN(d)) throw new Error('addDate needs a date');
        const s = Math.abs(Math.round((phoneTime - d) / 1000)), two = (n) => String(n).padStart(2, '0');
        return add(Object.assign(new Element('text', 'WidgetDate'), { text: `${s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`, applyTimerStyle() {} })); };
      this.addImage = (i) => { if (!(i instanceof Img)) throw new Error('addImage needs an Image'); return add(Object.assign(new Element('image', 'WidgetImage'), { image: i })); };
      this.addSpacer = (n = null) => add(Object.assign(new Element('spacer', 'WidgetSpacer'), { _length: n }));
      this.addStack = () => add(new Element('stack', 'WidgetStack'));
      this.setPadding = (...a) => { need(a, 4, 'setPadding'); this._pad = a; };
      this.layoutVertically = () => (this._vertical = true); this.layoutHorizontally = () => (this._vertical = false);
      this.topAlignContent = () => (this._align = 'flex-start'); this.centerAlignContent = () => (this._align = 'center'); this.bottomAlignContent = () => (this._align = 'flex-end');
      this.setAction = (title, o) => { if (!o || !o.id) throw new Error('setAction needs an id'); this._action = { title, id: o.id }; };
      for (const n of ['centerAlignImage', 'leftAlignImage', 'rightAlignImage', 'centerAlignText', 'leftAlignText', 'rightAlignText']) this[n] = () => (this._center = n.startsWith('center')); } }
  class ListWidget extends Element { constructor() { super('widget', 'ListWidget'); this._vertical = true; this._raw = this; for (const n of ['Small', 'Medium', 'Large', 'ExtraLarge', 'AccessoryCircular', 'AccessoryRectangular']) this['present' + n] = async () => void (ListWidget.shown = n); return strict(this, 'ListWidget'); } }
  const grows = (e, axis) => e._kind === 'spacer' ? false : e._kids.some((k) => (k._kind === 'spacer' ? k._length === null && (e._vertical ? 'y' : 'x') === axis : !(k.size?.[axis === 'x' ? 'width' : 'height'] > 0) && grows(k, axis))); // a part with a size of its own never grows

  /** Words that get smaller, or end with dots, when there is less room. */
  const shrinks = (e) => e._kind === 'text' || (!(e.size?.width > 0) && e._kids.some(shrinks));
  /** In a row, iOS offers words only half of the room when a stack that grows stands beside them (seen on the iPhone simulator: "4:..."). A spacer in the same stack waits. */
  function shares(e) {
    const kids = e._vertical ? [] : e._kids.filter((k) => k._kind !== 'spacer'), hungry = kids.find((k) => k._kind === 'stack' && !(k.size?.width > 0) && grows(k, 'x')), words = hungry && kids.find((k) => k !== hungry && shrinks(k));
    if (words) throw new Error(`iOS cuts these words, because an empty stack beside them takes half of the room: ${textOf(words)}`);
  }
  const textOf = (e) => (e._kind === 'text' ? e.text : e._kids.map(textOf).filter(Boolean).join(', '));

  function html(e, mode, parent) {
    const n = document.createElement(e._kind === 'image' && !e.image._symbol ? 'canvas' : 'div'), s = n.style; s.flex = 'none';
    if (e._kind === 'spacer') { if (e._length === null) s.flex = '1 1 0'; else s[parent._vertical ? 'height' : 'width'] = e._length + 'px'; return n; }
    if (e._kind === 'text') { n.className = 'txt'; n.textContent = e.text; s.flex = '0 1 auto'; s.minWidth = 0; s.maxWidth = '100%'; if (e.font) { s.fontSize = e.font._size + 'px'; s.fontWeight = e.font._weight; } if (e.textColor) s.color = e.textColor._css(mode); n.dataset.lines = e.lineLimit || 1; n.dataset.min = e.minimumScaleFactor || 1; return n; }
    if (e._kind === 'image') { const z = e.imageSize || e.image.size; s.width = z.width + 'px'; s.height = z.height + 'px'; if (e._center) s.alignSelf = 'center';
      if (e.image._symbol) { n.className = 'sym'; n.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${e.image._symbol}</svg>`; s.color = e.tintColor ? e.tintColor._css(mode) : 'currentColor'; }
      else { n.className = 'pic'; const k = window.SCREEN_SCALE || 3; n.width = Math.round(z.width * k); n.height = Math.round(z.height * k); const x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(e.image._src, 0, 0, n.width, n.height); } return n; }
    // stack or widget
    shares(e);
    s.display = 'flex'; s.flexDirection = e._vertical ? 'column' : 'row'; s.alignItems = e._vertical ? 'flex-start' : e._align || 'flex-start'; s.position = 'relative'; s.minWidth = 0; s.maxWidth = '100%';
    if (e._kind === 'widget') s.justifyContent = 'center';
    if (e._pad) s.padding = `${e._pad[0]}px ${e._pad[3]}px ${e._pad[2]}px ${e._pad[1]}px`;
    if (e.spacing) s.gap = e.spacing + 'px';
    if (e.size) { if (e.size.width > 0) s.width = e.size.width + 'px'; if (e.size.height > 0) s.height = e.size.height + 'px'; if (e._vertical) s.justifyContent = 'center'; else if (!grows(e, 'x')) s.justifyContent = 'center'; }
    if (e.cornerRadius) { s.borderRadius = e.cornerRadius + 'px'; s.overflow = 'hidden'; }
    if (e.backgroundColor) s.backgroundColor = e.backgroundColor._css(mode);
    if (e.backgroundGradient) s.backgroundImage = gradientCss(e.backgroundGradient, mode);
    if (e.borderWidth) s.boxShadow = `inset 0 0 0 ${e.borderWidth}px ${e.borderColor._css(mode)}`;
    if (parent) { const x = grows(e, 'x'), y = grows(e, 'y') && !(e.size?.height > 0); if (parent._vertical ? x : y) s.alignSelf = 'stretch'; if (parent._vertical && y) s.flex = '1 1 0'; if (!parent._vertical) s.flex = e.size?.width > 0 ? 'none' : x ? '1 1 0' : '0 1 auto'; }
    if (e.backgroundImage) { const b = document.createElement('canvas'), k = window.SCREEN_SCALE || 3, z = e.size; b.className = 'pic back'; b.width = z.width * k; b.height = z.height * k; const i = e.backgroundImage; const x = b.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i._src, 0, 0, b.width, b.height); b.style.cssText = `position:absolute;left:0;top:0;width:${z.width}px;height:${z.height}px`; n.append(b); }
    if (e.backgroundColor && e._kids.length === 1 && e._kids[0].size) n.classList.add('cush');
    if (e._action) { n.setAttribute('role', 'button'); n.setAttribute('aria-label', e._action.title); n.dataset.action = e._action.id; }
    if (e.url) n.dataset.url = e.url;
    for (const k of e._kids) { const c = html(k, mode, e); if (!c.style.position) c.style.position = 'relative'; n.append(c); }
    return n;
  }
  /** Makes long text smaller, down to its smallest scale; after that it ends with three dots. */
  window.fitText = (root) => { const report = []; for (const t of root.querySelectorAll('.txt')) { const lines = +t.dataset.lines, min = +t.dataset.min, size = parseFloat(t.style.fontSize || 16); const one = lines === 1; t.style.lineHeight = '1.2'; t.style.whiteSpace = one ? 'nowrap' : 'normal';
      const over = () => (one ? t.scrollWidth > t.clientWidth + 0.5 : t.scrollHeight > parseFloat(t.style.fontSize) * 1.2 * lines + 1); let k = 1; while (over() && k > min + 0.001) { k -= 0.02; t.style.fontSize = size * k + 'px'; }
      if (over()) { report.push(t.textContent); t.style.overflow = 'hidden'; if (one) t.style.textOverflow = 'ellipsis'; else Object.assign(t.style, { display: '-webkit-box', webkitBoxOrient: 'vertical', webkitLineClamp: lines }); } } return report; };

  window.today = (time) => { const d = new Date(), [h, m, s = 0] = time.split(':'); d.setHours(+h, +m, +s, 0); return d; };
  const store = new Map(), writtenAt = new Map(); let writes = 0, phoneTime = 0, isTwelve = false;
  const put = (p, v) => { store.set(p, v); writtenAt.set(p, phoneTime + ++writes); };
  /** The phone lost power while it wrote: covers that are no picture, and half an answer. */
  window.damageFiles = () => window.keptFiles().forEach((p) => store.set(p, p.endsWith('.json') ? '{"v":1,"state":"pla' : null));
  window.keptFiles = () => [...store.keys()].filter((p) => store.get(p) !== 1);
  const files = { joinPath: (a, b) => a + '/' + b, cacheDirectory: () => '/cache', fileExists: (p) => store.has(p), createDirectory: (p, all) => { need([p, all], 2, 'createDirectory'); store.set(p, 1); }, readImage: (p) => { if (!store.has(p)) throw new Error('No file ' + p); return store.get(p); }, writeImage: put, readString: (p) => store.get(p), writeString: put, listContents: (p) => window.keptFiles().map((f) => f.slice(p.length + 1)), modificationDate: (p) => new Date(writtenAt.get(p) ?? 0), remove: (p) => { if (!store.has(p)) throw new Error('No file ' + p); store.delete(p); } };
  const FileManager = { local: () => strict(files, 'FileManager') };
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(new Img(i, i.naturalWidth, i.naturalHeight)); i.onerror = () => no(new Error('no picture ' + src)); i.src = src; });

  class DateFormatter { constructor() { this.useNoDateStyle = () => {}; this.useShortTimeStyle = () => (this._t = 1); this.string = (d) => { if (!(d instanceof Date) || isNaN(d)) throw new Error('Bad date'); return this._t ? d.toLocaleTimeString(isTwelve ? 'en-US' : 'en-GB', { hour: 'numeric', minute: '2-digit' }).replace(/^0(?=\d:)/, '') : this.dateFormat === 'EEEE' ? d.toLocaleDateString('en-GB', { weekday: 'long' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }; return strict(this, 'DateFormatter'); } }

  /**
   * Runs the real script once. Options: family, mode (light, dark), demo (the Parameter field), feed (the server's answer), status, offline, noCard.
   * A bad network: `feedTakes` and `picturesTake` in seconds. The data comes in small pieces all the time, so the
   * time limit of Request, which counts only the silence, never ends it. `hurry`: how much faster this clock runs (with a real key: the real time).
   * Gives back the widget as HTML, what the script set, and how many seconds it took.
   */
  window.renderWidget = async ({ family, mode = 'light', screen = [393, 852], now = '9:41', demo = '', feed = null, status = 200, offline = false, noCard = false, key = null, keepFiles = false, picturesFail = false, pick = null, twelve = false, feedTakes = 0, picturesTake = 0, hurry = key === null ? 10 : 1, action = null, control = null, controlStatus = null, controlTakes = feedTakes, controlRaw = null, raw = null }) => {
    // Snoopy stays on the phone after the first start, as in the real app.
    if (!keepFiles) for (const file of [...store.keys()]) if (picturesFail || !file.includes('-stickers-')) store.delete(file);
    let widget = null, done = false; const asked = [], requests = [], started = performance.now(), phone = new AbortController();
    const seconds = (n) => new Promise((ready) => setTimeout(ready, (n * 1000) / hurry));
    class Timer { constructor() { this.timeInterval = 0; this.repeats = false; this.schedule = (call) => (this._t = setTimeout(call, this.timeInterval / hurry)); this.invalidate = () => clearTimeout(this._t); return strict(this, 'Timer'); } }
    class Request { constructor(url) { this.url = url; this.method = 'GET'; this.headers = {}; this.body = null; this.timeoutInterval = 60; this.response = {}; const go = async (what) => { asked.push(url + (this.headers?.Authorization ? ' ' + this.headers.Authorization : '')); if (what !== 'image') requests.push({ url, method: this.method || 'GET', body: this.body ?? null }); if (offline) throw new Error('offline'); const isControl = new URL(url, location.href).pathname === '/api/widget/control', takes = what === 'image' ? picturesTake : isControl ? controlTakes : feedTakes; if (takes) await seconds(takes); this.response.statusCode = status; if (picturesFail && what === 'image') throw new Error('no picture');
          if (what === 'image') { this.response.statusCode = 200; return load(url.includes('/stickers/') ? new URL(url).pathname : url.includes('/image/test-') ? '/stickers/snoopy-v1/r2c2.png' : url); }
          if (!this.headers || !this.headers.Authorization.startsWith('Bearer ')) throw new Error('No key was sent');
          if (key === null) {
            if (new URL(url).pathname === '/api/widget/control') {
              this.response.statusCode = controlStatus ?? status;
              if (controlRaw === 'lost') throw new Error('The connection was lost');
              if (controlRaw === 'silent') { await seconds(this.timeoutInterval); throw new Error('The request timed out.'); } // iOS says it itself
              if (controlRaw !== null) return controlRaw;
              const answer = typeof control === 'function' ? await control(JSON.parse(this.body)) : (control ?? feed);
              if (answer.httpStatus) this.response.statusCode = answer.httpStatus;
              return JSON.stringify(answer);
            }
            return raw ?? JSON.stringify(feed);
          }
          // The real server: server.mjs passes this call on to the app.
          const answer = await fetch('/app' + new URL(url).pathname, { method: this.method || 'GET', headers: this.headers, body: this.method === 'GET' ? undefined : this.body, signal: phone.signal }); this.response.statusCode = answer.status; return answer.text(); };
        this.loadImage = () => go('image'); this.loadString = () => go('text'); return strict(this, 'Request'); } }
    const config = strict({ widgetFamily: family, runsInApp: pick !== null, runsInWidget: pick === null }, 'config');
    const args = strict({ widgetParameter: demo, widgetAction: action }, 'args');
    const Script = strict({ setWidget: (w) => (widget = w._raw), complete: () => (done = true) }, 'Script');
    isTwelve = twelve; // a phone that says 9:41 PM
    const NOW = (phoneTime = window.today(now).getTime()); class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } }
    class Menu { constructor() { const actions = []; this.addAction = (t) => actions.push(t); this.addCancelAction = () => {}; this.presentSheet = async () => pick; window.MENU = actions; return strict(this, 'Alert'); } }
    ListWidget.shown = null;
    const Device = strict({ screenSize: () => new Size(...screen) }, 'Device');
    await window.runScript({ key: key ?? (keepFiles || feed || control || controlStatus || status !== 200 || offline ? 'test-key' : ''), noCard }, { ListWidget, DrawContext, Path, Rect, Point, Size, Color: ColorDoc, LinearGradient, Font, SFSymbol, FileManager, Request, DateFormatter, Script, config, args, Device, Date: Clock, Alert: Menu, Timer });
    phone.abort(); // iOS ends the script with its open calls. Without this, a lost network uses up the browser's six connections.
    const took = ((performance.now() - started) * hurry) / 1000;
    if (pick !== null) return { shown: ListWidget.shown, done, set: !!widget };
    if (!done || !widget) throw new Error('The script did not finish');
    const n = html(widget, mode); n.classList.add('widget', family); if (screen[1] < 700) n.classList.add('se'); if (screen[0] >= 428) n.classList.add('max'); if (widget.addAccessoryWidgetBackground) n.classList.add('round'); if (widget.backgroundStyle === 'transparent') { n.style.background = 'none'; }
    return { node: n, asked, requests, took, minutesToRefresh: Math.round((widget.refreshAfterDate - NOW) / 6e4), url: widget.url };
  };
})();
