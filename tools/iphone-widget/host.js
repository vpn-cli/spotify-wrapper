/*
 * The script side of a small copy of the app Scriptable, for Apple's simulator, which has no App Store.
 * It gives punkrose-widget.js the names that it needs. Host.swift does the work behind `native`: drawing, files, network.
 * It is strict: a name that is not in Scriptable's documentation (scriptable-names.js) stops the script.
 */
(() => {
  const strict = (object, name) => new Proxy(object, {
    get(t, k) { check(name, k); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; },
    set(t, k, v) { check(name, k); t[k] = v; return true; },
  });
  function check(name, k) {
    if (typeof k === 'symbol' || k.startsWith('_') || k === 'then' || k === 'toJSON' || k === 'constructor') return;
    const d = window.DOCS[name];
    if (!d.props.includes(k) && !d.methods.includes(k)) throw new Error(`Not in Scriptable's documentation: ${name}.${k}`);
  }
  const need = (args, n, what) => { if (args.length < n || [...args].slice(0, n).some((a) => a === undefined || Number.isNaN(a))) throw new Error('Missing or bad argument: ' + what); };
  const json = JSON.stringify;

  // ── Small values ──
  class Color {
    constructor(hex, alpha = 1) { if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error('Bad colour ' + hex); this._light = this._dark = { hex, alpha }; }
    static white() { return new Color('#ffffff'); }
    static black() { return new Color('#000000'); }
    static clear() { return new Color('#000000', 0); }
    static dynamic(light, dark) { const c = new Color('#000000'); c._light = light._light; c._dark = dark._dark; return c; }
  }
  const pair = (c) => (c ? { light: c._light, dark: c._dark } : null);
  class Point { constructor(x, y) { need(arguments, 2, 'Point'); this.x = x; this.y = y; } }
  class Size { constructor(width, height) { need(arguments, 2, 'Size'); this.width = width; this.height = height; } }
  class Rect { constructor(x, y, width, height) { need(arguments, 4, 'Rect'); Object.assign(this, { x, y, width, height }); } }
  class LinearGradient { constructor() { this.colors = []; this.locations = []; return strict(this, 'LinearGradient'); } }
  const Font = new Proxy({}, { get: (_, k) => {
    check('Font', k);
    const [, weight] = /^(bold|semibold|medium)RoundedSystemFont$/.exec(k) ?? [];
    if (!weight) throw new Error(`The copy has no Font.${k} yet`);
    return (size) => ({ _size: size, _weight: weight });
  } });

  // ── Pictures: the numbers of pictures that Swift keeps ──
  class Image { constructor(id) { if (!id) throw new Error('No picture'); this._id = id; const [w, h] = native.imageSize(id); this.size = new Size(w, h); } }
  const SFSymbol = { named(name) {
    if (!native.hasSymbol(name)) throw new Error('iOS has no symbol ' + name);
    const image = { _symbol: name, _font: null, size: new Size(20, 20) };
    return strict({ applyFont: (font) => (image._font = font), image }, 'SFSymbol');
  } };
  const xy = (p) => [p.x, p.y], xywh = (r) => [r.x, r.y, r.width, r.height];
  class Path {
    constructor() {
      const ops = (this._ops = []);
      Object.assign(this, {
        move: (p) => ops.push(['move', xy(p)]), addLine: (p) => ops.push(['line', xy(p)]),
        addLines: (all) => ops.push(['lines', all.flatMap(xy)]), addRect: (r) => ops.push(['rect', xywh(r)]),
        addEllipse: (r) => ops.push(['ellipse', xywh(r)]),
        addRoundedRect: (r, w, h) => { need([w, h], 2, 'addRoundedRect'); ops.push(['rounded', [...xywh(r), w, h]]); },
        addQuadCurve: (to, by) => ops.push(['quad', [...xy(to), ...xy(by)]]), addCurve: (to, a, b) => ops.push(['curve', [...xy(to), ...xy(a), ...xy(b)]]),
        closeSubpath: () => ops.push(['close', []]),
      });
      return strict(this, 'Path');
    }
  }
  class DrawContext {
    constructor() {
      Object.assign(this, { size: new Size(200, 200), opaque: true, respectScreenScale: false });
      // One list of steps: a name, numbers, a colour, a path.
      const steps = [], add = (name, numbers = [], more = {}) => void steps.push({ name, numbers, ...more });
      Object.assign(this, {
        setFillColor: (c) => add('fillColour', [], { colour: c._light }), setStrokeColor: (c) => add('strokeColour', [], { colour: c._light }), setLineWidth: (w) => add('lineWidth', [w]),
        fillEllipse: (r) => add('fillEllipse', xywh(r)), strokeEllipse: (r) => add('strokeEllipse', xywh(r)), fillRect: (r) => add('fillRect', xywh(r)),
        addPath: (p) => add('path', [], { path: p._ops.map(([name, numbers]) => ({ name, numbers })) }), fillPath: () => add('fillPath'), strokePath: () => add('strokePath'),
        drawImageInRect: (image, rect, turn = 0) => { if (!(image instanceof Image)) throw new Error('drawImageInRect needs an Image'); add('image', [...xywh(rect), turn], { image: image._id }); },
        getImage: () => new Image(native.draw(json({ width: this.size.width, height: this.size.height, isOpaque: this.opaque, isSharp: this.respectScreenScale, steps }))),
      });
      return strict(this, 'DrawContext');
    }
  }

  // ── The widget: a tree that SwiftUI shows ──
  class Element {
    constructor(kind, doc) { this._kind = kind; this._doc = doc; this._kids = []; }
    _add(kind, doc, values) { const kid = Object.assign(new Element(kind, doc)._ready(), values); this._kids.push(kid); return strict(kid, doc); }
    _ready() {
      Object.assign(this, {
        addText: (text) => { if (typeof text !== 'string') throw new Error('addText needs text, got ' + text); return this._add('text', 'WidgetText', { text }); },
        addDate: (date) => { if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new Error('addDate needs a date'); return this._add('date', 'WidgetDate', { date, applyTimerStyle: () => {} }); },
        addImage: (image) => { if (!image || !(image._id || image._symbol)) throw new Error('addImage needs an Image'); return this._add('image', 'WidgetImage', { image }); },
        addSpacer: (length = null) => this._add('spacer', 'WidgetSpacer', { length }), addStack: () => this._add('stack', 'WidgetStack', {}),
        setPadding: (...a) => { need(a, 4, 'setPadding'); this._padding = a; },
        layoutVertically: () => void (this._isVertical = true), layoutHorizontally: () => void (this._isVertical = false),
        topAlignContent: () => void (this._align = 'top'), centerAlignContent: () => void (this._align = 'center'), bottomAlignContent: () => void (this._align = 'bottom'),
        setAction: (title, options) => { if (!options?.id) throw new Error('setAction needs an id'); this._action = { title, id: options.id }; },
      });
      for (const what of ['Image', 'Text']) for (const side of ['left', 'center', 'right']) this[`${side}Align${what}`] = () => void (this._side = side);
      return this;
    }
    _tree() {
      const g = this.backgroundGradient, size = this.imageSize ?? this.size;
      return {
        kind: this._kind, kids: this._kids.map((kid) => kid._tree()), isVertical: !!this._isVertical, align: this._align ?? 'top', side: this._side ?? null,
        spacing: this.spacing ?? 0, padding: this._padding ?? null, width: size?.width ?? null, height: size?.height ?? null, length: this.length ?? null,
        corner: this.cornerRadius ?? 0, colour: pair(this.backgroundColor), gradient: g ? { colours: g.colors.map(pair), places: g.locations } : null, picture: this.backgroundImage?._id ?? null,
        edge: this.borderWidth ?? 0, edgeColour: pair(this.borderColor), url: this.url ?? null, action: this._action ?? null,
        text: this.text ?? null, time: this.date ? this.date.getTime() / 1000 : null, textSize: this.font?._size ?? null, weight: this.font?._weight ?? null, ink: pair(this.textColor ?? this.tintColor), lines: this.lineLimit ?? null, smallest: this.minimumScaleFactor ?? 1,
        image: this.image?._id ?? null, symbol: this.image?._symbol ?? null, symbolSize: this.image?._font?._size ?? null,
      };
    }
  }
  class ListWidget extends Element {
    constructor() {
      super('widget', 'ListWidget')._ready(); this._isVertical = true; this._raw = this;
      for (const n of ['Small', 'Medium', 'Large', 'AccessoryCircular', 'AccessoryRectangular', 'AccessoryInline']) this['present' + n] = async () => native.present(n, this._json());
      return strict(this, 'ListWidget');
    }
    _json() { return json({ tree: this._tree(), refreshAt: this.refreshAfterDate ? this.refreshAfterDate.getTime() / 1000 : null, hasSoftBackground: !!this.addAccessoryWidgetBackground, isClear: this.backgroundStyle === 'transparent' }); }
  }

  // ── The phone ──
  const files = {
    joinPath: (a, b) => a + '/' + b, cacheDirectory: () => native.cacheFolder(), fileExists: (p) => native.fileExists(p),
    createDirectory: (p, all) => { need([p, all], 2, 'createDirectory'); native.makeFolder(p); },
    readImage: (p) => new Image(native.readImage(p)), writeImage: (p, image) => { if (!native.writeImage(p, image._id)) throw new Error('Not written'); },
    readString: (p) => { const text = native.readText(p); if (text == null) throw new Error('No file ' + p); return text; }, writeString: (p, text) => { if (!native.writeText(p, text)) throw new Error('Not written'); },
    listContents: (p) => native.list(p), modificationDate: (p) => new Date(native.changedAt(p)), remove: (p) => { if (!native.remove(p)) throw new Error('No file ' + p); },
  };
  class Request {
    constructor(url) {
      Object.assign(this, { url, method: 'GET', headers: {}, body: null, timeoutInterval: 60, response: null });
      const load = (kind) => new Promise((ok, no) => native.load(json({ url: this.url, method: this.method, headers: this.headers, body: this.body == null ? null : String(this.body), seconds: this.timeoutInterval, kind }), (error, status, answer) => {
        if (error) return no(new Error(error));
        this.response = { url: this.url, statusCode: status };
        try { ok(kind === 'image' ? new Image(answer) : answer); } catch (e) { no(e); }
      }));
      this.loadImage = () => load('image'); this.loadString = () => load('text');
      return strict(this, 'Request');
    }
  }
  class Timer {
    constructor() {
      Object.assign(this, { timeInterval: 0, repeats: false, schedule: (call) => (this._id = native.startTimer(this.timeInterval, call)), invalidate: () => native.stopTimer(this._id ?? 0) });
      return strict(this, 'Timer');
    }
  }
  class DateFormatter {
    constructor() {
      Object.assign(this, { dateFormat: '', useNoDateStyle: () => {}, useShortTimeStyle: () => void (this._isTime = true) });
      this.string = (date) => { if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new Error('Bad date'); return native.dateText(date.getTime(), this._isTime ? '' : this.dateFormat); };
      return strict(this, 'DateFormatter');
    }
  }
  class Alert {
    constructor() {
      const names = [];
      Object.assign(this, { title: '', message: '', addAction: (name) => void names.push(name), addCancelAction: (name) => void (this._cancel = name) });
      this.presentSheet = () => new Promise((ok) => native.ask(json({ title: this.title, message: this.message, names, cancel: this._cancel ?? null }), ok));
      return strict(this, 'Alert');
    }
  }
  const { family = null, parameter = null, screen, action = null } = JSON.parse(native.start());
  Object.assign(globalThis, {
    Color, Point, Size, Rect, LinearGradient, Font, SFSymbol, Path, DrawContext, ListWidget, Request, Timer, DateFormatter, Alert,
    FileManager: { local: () => strict(files, 'FileManager') },
    Device: strict({ screenSize: () => new Size(...screen) }, 'Device'),
    config: strict({ widgetFamily: family, runsInApp: family === null, runsInWidget: family !== null }, 'config'),
    args: strict({ widgetParameter: parameter, widgetAction: action ? { id: action } : null }, 'args'),
    Script: strict({ setWidget: (widget) => native.setWidget(widget._json()), complete: () => native.complete() }, 'Script'),
  });
})();
