/* Deterministic ad. render(t) paints the whole frame; every value derives from t only. */
const cv = document.getElementById('c');
const g = cv.getContext('2d');
const T = window.TOKENS, C = T.color, F = T.font;
const CX = 510;                       // centre of the safe zone (90..930)
const SAFE = { x0: 90, x1: 930, y0: 290, y1: 1530 };

/* ---------- maths ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const bez = (x1, y1, x2, y2) => x => {          // css cubic-bezier, bisection solve
  if (x <= 0) return 0; if (x >= 1) return 1;
  let lo = 0, hi = 1, s = x;
  for (let i = 0; i < 40; i++) {
    s = (lo + hi) / 2;
    const v = 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s ** 3;
    v < x ? lo = s : hi = s;
  }
  return 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s * s * y2 + s ** 3;
};
const OUT = bez(.16, 1, .3, 1);       // strong ease-out: text, small moves
const MOVE = bez(.3, .85, .15, 1);    // strong ease-out with a soft launch: big shapes
const lin = x => x;
const at = (t, start, dur, e = OUT) => e(clamp((t - start) / dur));
const mixRect = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k), r: lerp(a.r, b.r, k) });
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixCol = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], k))).join(',')})`; };
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;

/* ---------- drawing ---------- */
let boxes = [];                       // text boxes of the current frame, read by the audit
const rr = (r) => { g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, Math.min(r.r, r.w / 2, r.h / 2)); };
const setFont = (size, fam = F.head, weight = F.headWeight) => { g.font = `${weight} ${size}px ${fam}`; g.letterSpacing = fam === F.head ? `${(F.headTracking || 0) * size}px` : '0px'; };

/* One line of text rising out of an invisible edge. k: 0 hidden .. 1 set. out: 0 .. 1 leaving upwards. */
function line(str, x, base, size, col, k = 1, out = 0, o = {}) {
  if (k <= 0 || out >= 1) return;
  g.save();
  setFont(size, o.fam, o.weight);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const w = g.measureText(str).width, left = o.align === 'left' ? x : x - w / 2;
  if (k < 1 || out > 0) { g.beginPath(); g.rect(0, base - size * .98, 1080, size * 1.27); g.clip(); }
  const dy = (1 - k) * size * 1.15 - out * size * 1.15;
  g.globalAlpha = (o.alpha ?? 1) * (1 - out);
  g.fillStyle = col;
  g.fillText(str, left, base + dy);
  g.restore();
  boxes.push({ str, x: left, y: base - size * .76 + dy, w, h: size * .98, size, settled: k > .995 && out === 0, alpha: (o.alpha ?? 1) * (1 - out) });
}

/* Image drawn so that css-pixel region `v` of a 390-wide screen fills rect d (top-left anchored). */
function view(img, d, v, alpha = 1) {
  if (!img || alpha <= 0) return;
  const px = img.width / T.screen.w, s = d.w / v.w;           // s: canvas px per css px
  g.save(); g.globalAlpha *= alpha;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, d.x - v.x * s, d.y - v.y * s, img.width / px * s, img.height / px * s);
  g.restore();
}
const FULL = { x: 0, y: 0, w: 390 };

/* Phone / panel shell. paint(inner) draws the content, clipped to the screen. */
function shell(r, bez, fill, edge, paint, alpha = 1) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = alpha;
  rr(r); g.fillStyle = fill; g.fill();
  const i = { x: r.x + bez, y: r.y + bez, w: r.w - 2 * bez, h: r.h - 2 * bez, r: Math.max(0, r.r - bez) };
  if (paint) { g.save(); rr(i); g.clip(); paint(i); g.restore(); }
  rr({ x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2, r: r.r - 1 }); g.lineWidth = 2; g.strokeStyle = edge; g.stroke();
  g.restore();
}
const scaled = (r, s, cx = r.x + r.w / 2, cy = r.y + r.h / 2) => ({ x: cx + (r.x - cx) * s, y: cy + (r.y - cy) * s, w: r.w * s, h: r.h * s, r: r.r * s });
const phoneRect = (cx, cy, w, bz) => { const h = (w - 2 * bz) * T.screen.h / T.screen.w + 2 * bz; return { x: cx - w / 2, y: cy - h / 2, w, h, r: w * .115 }; };

/* ---------- the guest's message, typed ---------- */
const LINES = ['Are you open Friday?', 'Can I see the menu?', 'Table for two at 19:30?'];
const TYPE = { start: 2.25, end: 3.1, size: 64, lh: 98 };
const FROM = LINES.map((_, i) => LINES.slice(0, i).join('').length), LEN = LINES.join('').length;
const typed = (() => {                // fixed rhythm: spaces and question marks take longer
  const w = [...LINES.join('')].map((c, i) => c === '?' ? 3 : c === ' ' ? 1.4 : 1 + ((i * 7) % 5) * .12);
  const sum = w.reduce((a, b) => a + b, 0); let acc = 0;
  return w.map(v => TYPE.start + (acc += v) / sum * (TYPE.end - TYPE.start));
})();

/* ---------- layout ---------- */
const BZ = 12;
const HOOK = { size: 150, lh: 152, a: [700, 852], sizeB: 118, b: [1066, 1192], scroll: 654 };
const BOX = { x: 90, y: 690, w: 840, h: 560, r: 44 };
const BTN = { x: 840 - 44 - 108, y: 560 - 40 - 108, s: 108 };
const MAIN = phoneRect(CX, 1038, 462, BZ);
const WIDE = { x: CX - 400, y: MAIN.y, w: 800, h: MAIN.h, r: 54 };
const TRIO = { w: 266, bz: 7, cy: 1090, gap: 21 };
const END = { x: 90, y: 690, w: 840, h: 440, r: 44 };
const HL = { size: 94, l1: 372, l2: 476 };

const EDGE = '#5e5347';               // the site's border colour, lifted 28% towards its muted text colour
const mixView = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k) });
const bookView = t => mixView(T.book.from, T.book.to, clamp((t - K.book) / (K.pull - K.book)));

/* ---------- timing (s) ---------- */
const K = { box: 2.0, press: 4.7, morph: 4.85, scroll: 8.0, dish: 10.4, book: 11.6, pick: 13.0, pull: 14.3, close: 16.65, still: 17.5 };

/* ---------- the film ---------- */
function render(t) {
  boxes = [];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.fillStyle = C.bg; g.fillRect(0, 0, 1080, 1920);

  /* hook, then the page glides up to the message box */
  if (t < K.morph + .6) {
    const up = at(t, K.box, .7, MOVE) * HOOK.scroll, gone = at(t, K.morph, .5);
    const aFade = clamp((HOOK.a[0] - up - 380) / 240);
    if (aFade > 0) ['Restaurant', 'owner?'].forEach((s, i) => line(s, CX, HOOK.a[i] - up, HOOK.size, C.text, 1, 0, { alpha: aFade }));
    if (t < K.box + .5 && aFade > 0) {                                  // the caret waits after the first line
      setFont(HOOK.size); const w = g.measureText('owner?').width, on = Math.floor(t * 30 / 14) % 2 === 0;
      if (on && t < 1.0) { g.globalAlpha = aFade; g.fillStyle = C.accent; g.fillRect(CX + w / 2 + 14, HOOK.a[1] - up - 112, 10, 132); g.globalAlpha = 1; }
    }
    ['Let your site', 'answer this.'].forEach((s, i) => line(s, CX, HOOK.b[i] - up, HOOK.sizeB, C.accent, at(t, 1.0 + i * .08, .55), gone));
  }

  /* one shell all the way: message box -> phone -> dish -> phone -> three phones -> message box */
  if (t >= K.box && t < K.morph) {
    const press = at(t, K.press - .08, .08, lin) - at(t, K.press + .03, .08, lin);
    const r = { ...BOX, y: BOX.y + (1 - at(t, K.box, .7, MOVE)) * 900 };
    shell(r, 0, C.panel, C.line, () => message(t, r, press));
    pointer(t, r, press);
  } else if (t >= K.morph && t < K.pull) {
    const m = at(t, K.morph, .8, MOVE), wide = at(t, K.dish, .8, MOVE), next = at(t, K.book, .8, MOVE);
    let r = mixRect(BOX, MAIN, m);
    r.y += Math.sin(m * Math.PI) * 46;                                  // grows from below, then settles
    r = mixRect(r, WIDE, wide);
    const drift = .985 + .015 * clamp((t - K.morph) / (K.dish - K.morph));   // slow breath while the phone stays put
    r = scaled(r, lerp(1, drift, m));
    shell(r, BZ * m, mixCol(C.panel, C.phone, m), mixCol(C.line, EDGE, m), i => {
      if (t < K.morph + .1) { g.save(); g.globalAlpha = 1 - at(t, K.morph, .1, lin); message(t, r, 0); g.restore(); }
      if (t < K.scroll) return view(A.hero, i, FULL, at(t, K.morph + .07, .2, lin));
      const f = Math.round((t - K.scroll) * 30), creep = clamp((t - K.dish) / (K.book + .5 - K.dish));
      const tight = mixView(T.dish.from, T.dish.to, creep);             // slow push-in on the dish
      if (next < 1) view(wide > 0 ? A.dish : A.scroll[Math.min(f, A.scroll.length - 1)], { ...i, x: i.x - next * i.w * .35 }, mixView(FULL, tight, wide));
      if (next > 0) {                                                   // the booking step slides over it
        const j = { ...i, x: i.x + i.w * (1 - next) }, v = bookView(t);
        if (t < K.pick + .2) view(A.book1, j, v);
        if (t >= K.pick) view(A.book2, j, v, at(t, K.pick, .2, lin));
      }
    });
  } else if (t >= K.pull && t < K.close + .85) {
    /* the camera pulls back to three phones, then they close into the box */
    const k = at(t, K.pull, .8, MOVE), close = at(t, K.close, .75, MOVE);
    const trio = scaled(phoneRect(CX, TRIO.cy, TRIO.w, TRIO.bz), 1);
    const mid = mixRect(WIDE, trio, k), bzl = lerp(BZ, TRIO.bz, k), s = mid.w / TRIO.w, off = (TRIO.w + TRIO.gap) * s;
    const float = Math.sin(clamp((t - K.pull) / (K.close - K.pull)) * Math.PI) * -7 * k;
    mid.y += float;
    [[-1, A.hero], [1, A.menu]].forEach(([dir, img]) => shell({ ...mid, x: mid.x + dir * off * (1 - close) }, bzl, C.phone, EDGE, i => view(img, i, FULL), 1 - at(t, K.close, .16, lin)));
    const c = mixRect(mid, END, close);
    shell(c, lerp(bzl, 0, close), mixCol(C.phone, C.panel, close), mixCol(EDGE, C.line, close), i => view(A.book2, i, mixView(bookView(K.pull), FULL, k), 1 - at(t, K.close + .05, .28, lin)));
  } else if (t >= K.close + .85) shell(END, 0, C.panel, C.line, null);

  /* headlines */
  const h2 = (a, b, tin, tout, o = {}) => {
    if (t < tin || t > tout + .5) return;
    const out = at(t, tout, .5), S = o.size || HL.size;
    line(a, CX, o.l1 || HL.l1, S, C.text, at(t, tin, .55), out);
    line(b, CX, o.l2 || HL.l2, S, C.accent, at(t, tin + .08, .55), out);
  };
  h2('One link answers', 'all three.', 5.35, 7.95);
  h2('Your menu.', 'Always up to date.', 8.2, 11.45);
  h2('Guests pick', 'their own table.', 11.7, 14.2);
  h2('I build these', 'for restaurants.', 14.4, 16.85, { size: 108, l1: 470, l2: 590 });

  /* end card, completely still from 17.5 */
  if (t >= 16.9) {
    line('Drop your', CX, END.y + 196, 146, C.text, at(t, 16.92, .5));
    line('site link.', CX, END.y + 346, 146, C.accent, at(t, 16.98, .5));
    line("I'll show you what I'd fix.", CX, END.y + END.h + 112, 62, C.text, at(t, 17.0, .5), 0, { fam: F.body, weight: 500 });
  }
}

function message(t, r, press) {
  const x = r.x + 60;
  let n = typed.findIndex(v => v > t); if (n < 0) n = LEN;
  let cx = x, cy = r.y + 124;
  setFont(TYPE.size, F.body, F.bodyWeight); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  LINES.forEach((L, i) => {
    const s = L.slice(0, clamp(n - FROM[i], 0, L.length)), base = r.y + 124 + i * TYPE.lh;
    if (n > FROM[i] || i === 0) { cx = x + g.measureText(s).width; cy = base; }
    if (!s) return;
    g.fillStyle = C.text; g.fillText(s, x, base);
    boxes.push({ str: s, x, y: base - TYPE.size * .76, w: g.measureText(s).width, h: TYPE.size, size: TYPE.size, settled: t > TYPE.end, alpha: 1 });
  });
  if (t < TYPE.end + .1 || Math.floor(t * 30 / 14) % 2 === 0) { g.fillStyle = C.accent; g.fillRect(cx + 6, cy - TYPE.size * .8, 5, TYPE.size * 1.02); }
  /* enter key */
  const s = BTN.s * (1 - .09 * press), bx = r.x + BTN.x + BTN.s / 2, by = r.y + BTN.y + BTN.s / 2, u = s / 104, ready = n >= LEN;
  rr({ x: bx - s / 2, y: by - s / 2, w: s, h: s, r: 26 * u });
  g.fillStyle = ready ? C.accent : C.line; g.fill();
  g.strokeStyle = ready ? C.onAccent : C.muted; g.lineWidth = 7 * u; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(bx + 24 * u, by - 24 * u); g.lineTo(bx + 24 * u, by + 8 * u); g.lineTo(bx - 24 * u, by + 8 * u);
  g.moveTo(bx - 8 * u, by - 9 * u); g.lineTo(bx - 25 * u, by + 8 * u); g.lineTo(bx - 8 * u, by + 25 * u); g.stroke();
}

function pointer(t, r, press) {
  const k = at(t, 3.75, .75); if (k <= 0) return;
  const tx = r.x + BTN.x + 58, ty = r.y + BTN.y + 62;
  const s = 3.1 * (1 - .1 * press);
  g.save(); g.globalAlpha = at(t, 3.75, .2, lin);
  g.translate(lerp(tx - 250, tx, k), lerp(ty + 150, ty, k)); g.scale(s, s);
  g.beginPath(); [[0, 0], [0, 21], [5, 16.4], [8.6, 24.4], [12.2, 22.8], [8.7, 15], [15.4, 15]].forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = C.bg; g.stroke(); g.fillStyle = C.text; g.fill();
  g.restore();
}

/* ---------- preload: everything is decoded before the first frame ---------- */
const A = { scroll: [] };
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => createImageBitmap(i).then(ok, no); i.onerror = () => no(new Error('missing ' + src)); i.src = src; });
window.ready = (async () => {
  for (const f of F.files) { const ff = new FontFace(f.family, `url(${f.src})`, { weight: f.weight, style: 'normal', unicodeRange: f.range || 'U+0-10FFFF' }); await ff.load(); document.fonts.add(ff); }
  for (const k of Object.keys(T.img)) A[k] = await load(T.img[k]);
  A.scroll = await Promise.all(Array.from({ length: T.scroll.count }, (_, i) => load(T.scroll.pattern.replace('%', String(i).padStart(4, '0')))));
  render(0); return true;
})();
window.audit = t => { render(t); return boxes; };
if (location.hash === '#play') window.ready.then(() => { let f = 0; const s = () => { render((f++ % 600) / 30); requestAnimationFrame(() => requestAnimationFrame(s)); }; s(); });
