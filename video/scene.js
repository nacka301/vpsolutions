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

/* ---------- prompt typing ---------- */
const PROMPT = 'Make an ad for this restaurant site. Use real screenshots. No fake screens.';
const TYPE = { start: 2.35, end: 3.55, size: 62, lh: 84 };
const typed = (() => {                // fixed rhythm: full stops and spaces take longer
  const w = [...PROMPT].map((c, i) => c === '.' ? 3.2 : c === ' ' ? 1.5 : 1 + ((i * 7) % 5) * .12);
  const sum = w.reduce((a, b) => a + b, 0); let acc = 0;
  return w.map(v => TYPE.start + (acc += v) / sum * (TYPE.end - TYPE.start));
})();
let promptLines = null;
function wrap(maxW) {
  setFont(TYPE.size, F.body, F.bodyWeight);
  const out = []; let cur = '', from = 0, pos = 0;
  for (const word of PROMPT.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (g.measureText(next).width > maxW && cur) { out.push({ s: cur, from }); from = pos; cur = word; } else cur = next;
    pos += word.length + 1;
  }
  out.push({ s: cur, from }); return out;
}

/* ---------- layout ---------- */
const BZ = 12;
const HOOK = { size: 152, lh: 156, a: [715, 871], b: [1085, 1241], scroll: 671 };
const BOX = { x: 90, y: 690, w: 840, h: 590, r: 44 };
const BTN = { dx: 840 - 44 - 104, dy: 590 - 40 - 104, s: 104 };
const MAIN = phoneRect(CX, 1024, 470, BZ);
const WIDE = { x: 90, y: MAIN.y, w: 840, h: MAIN.h, r: 54 };
const TRIO = { w: 266, bz: 7, cy: 1080, gap: 21 };
const END = { x: 90, y: 600, w: 840, h: 440, r: 44 };
const HL = { size: 96, l1: 388, l2: 492 };

/* ---------- the film ---------- */
function render(t) {
  boxes = [];
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.fillStyle = C.bg; g.fillRect(0, 0, 1080, 1920);

  /* 0.0 - 5.0  hook, then the page glides up to the prompt box */
  if (t < 5.4) {
    const up = at(t, 2.0, .7, MOVE) * HOOK.scroll;
    const gone = at(t, 4.68, .5);
    const aFade = clamp((HOOK.a[0] - up - 400) / 220);
    const drift = 1 + .012 * clamp(t / 2);
    g.save(); g.translate(CX, 910); g.scale(drift, drift); g.translate(-CX, -910);
    if (aFade > 0) ['I typed', 'one prompt.'].forEach((s, i) => line(s, CX, HOOK.a[i] - up, HOOK.size, C.text, 1, 0, { alpha: aFade }));
    ['Claude made', 'this ad.'].forEach((s, i) => line(s, CX, HOOK.b[i] - up, HOOK.size, C.accent, at(t, 1.0 + i * .08, .5), gone));
    g.restore();
  }

  /* 2.0 -> 16.4  one shell: prompt box -> phone -> dish close-up -> phone -> trio */
  const boxIn = (1 - at(t, 2.0, .7, MOVE)) * 900;
  if (t >= 2.0 && t < 4.68) {
    const press = at(t, 4.52, .08, lin) - at(t, 4.62, .06, lin);
    const r = { ...BOX, y: BOX.y + boxIn };
    shell(r, 0, C.panel, C.line, () => promptContent(t, r, press));
    pointer(t, r, press);
  } else if (t >= 4.68 && t < 14.5) {
    const m1 = at(t, 4.68, .8, MOVE);                                   // box -> phone
    const wide = at(t, 11.5, .8, MOVE), back = at(t, 13.0, .8, MOVE);   // phone -> close-up -> phone
    const calm = 1 + .012 * clamp((t - 5.5) / 6) * (1 - wide) ;
    let r = mixRect(BOX, MAIN, m1);
    r.y += Math.sin(m1 * Math.PI) * 60;                                 // grows from below, then settles
    r = mixRect(r, WIDE, wide * (1 - back));
    r = scaled(r, calm);
    shell(r, BZ * m1, mixCol(C.panel, C.phone, m1), C.line, i => {
      if (m1 < 1) { g.save(); g.globalAlpha = 1 - at(t, 4.68, .22, lin); promptContent(t, { ...r }, 0); g.restore(); }
      const show = at(t, 4.78, .3, lin);
      if (t < 8) view(A.hero, i, FULL, show);
      else if (t < 13.8) {
        const f = A.scroll[clamp(Math.round((t - 8) * 30), 0, A.scroll.length - 1)];
        const D = T.dish, zoom = { x: D.x, y: D.y, w: D.w };
        const creep = clamp((t - 11.5) / 2.3);                          // slow push-in
        const tight = { x: D.x + D.w * .03 * creep, y: D.y + D.w * .03 * creep, w: D.w * (1 - .06 * creep) };
        const v = { x: lerp(0, tight.x, wide), y: lerp(0, tight.y, wide), w: lerp(390, tight.w, wide) };
        const push = back * i.w;
        view(f, { ...i, x: i.x - push * .35 }, v);
        if (back > 0) view(A.order, { ...i, x: i.x + i.w - push }, FULL);
      } else view(A.order, i, FULL);
    });
  } else if (t >= 14.5 && t < 17.3) {
    /* 14.5  camera pulls back to three phones; 16.45 they close into the prompt box */
    const k = at(t, 14.5, .8, MOVE), close = at(t, 16.45, .75, MOVE);
    const mid = mixRect(scaled(MAIN, 1), phoneRect(CX, TRIO.cy, TRIO.w, TRIO.bz), k);
    const s = mid.w / TRIO.w, off = (TRIO.w + TRIO.gap) * s;            // neighbours share the same camera
    const breathe = 1 + .012 * clamp((t - 15.3) / 1.2) * (1 - close);
    const side = (dir, img) => {
      const p = scaled({ ...mid, x: mid.x + dir * off * (1 - close) }, 1);
      shell(p, TRIO.bz * s, C.phone, C.line, i => view(img, i, FULL), 1 - at(t, 16.5, .3, lin));
    };
    if (t < 16.9) { side(-1, A.hero); side(1, A.menu); }
    const c = mixRect(mid, END, close);
    shell(c, lerp(TRIO.bz * s, 0, close), mixCol(C.phone, C.panel, close), C.line, i => view(A.order, i, FULL, 1 - at(t, 16.5, .28, lin)));
  } else if (t >= 17.3) shell(END, 0, C.panel, C.line, null);

  /* headlines of the product scenes */
  const h2 = (a, b, tin, tout, o = {}) => {
    if (t < tin || t > tout + .5) return;
    const out = at(t, tout, .5), S = o.size || HL.size;
    line(a, CX, o.l1 || HL.l1, S, C.text, at(t, tin, .55), out);
    line(b, CX, o.l2 || HL.l2, S, o.col || C.accent, at(t, tin + .1, .55), out);
  };
  if (t >= 5.1 && t < 8.5) {
    const words = ['Scan.', 'Order.', 'Done.'], S = T.scanSize || 98, out = at(t, 8.0, .5);
    setFont(S); const gap = g.measureText(' ').width, ws = words.map(w => g.measureText(w).width);
    let x = CX - (ws.reduce((a, b) => a + b, 0) + gap * 2) / 2;
    words.forEach((w, i) => { line(w, x, 440, S, i === 2 ? C.accent : C.text, at(t, 5.2 + i * .2, .55), out, { align: 'left' }); x += ws[i] + gap; });
  }
  h2('Your menu.', 'Always up to date.', 8.25, 11.5);
  h2('Takeaway orders', 'on your own site.', 11.75, 14.3);
  h2('One prompt.', 'Real screens.', 14.45, 16.75, { size: 132, l1: 512, l2: 652 });

  /* 16.5 - 20.0  end card, completely still from 17.5 */
  if (t >= 16.9) {
    line('Drop your', CX, END.y + 200, 150, C.text, at(t, 16.9, .5));
    line('shop link.', CX, END.y + 352, 150, C.accent, at(t, 16.96, .5));
    line("I'll pick one and make the ad.", CX, END.y + END.h + 108, 56, C.text, at(t, 17.0, .5), 0, { fam: F.body, weight: F.bodyWeight });
  }
}

function promptContent(t, r, press) {
  const pad = 56, x = r.x + pad;
  promptLines = promptLines || wrap(BOX.w - pad * 2);
  let n = typed.findIndex(v => v > t); if (n < 0) n = PROMPT.length;
  let cx = x, cy = r.y + 100;
  promptLines.forEach((L, i) => {
    const s = L.s.slice(0, clamp(n - L.from, 0, L.s.length)), base = r.y + 104 + i * TYPE.lh;
    if (n >= L.from) { setFont(TYPE.size, F.body, F.bodyWeight); cx = x + g.measureText(s).width; cy = base; }
    if (s) {
      setFont(TYPE.size, F.body, F.bodyWeight); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = C.text;
      g.fillText(s, x, base);
      boxes.push({ str: s, x, y: base - TYPE.size * .76, w: g.measureText(s).width, h: TYPE.size, size: TYPE.size, settled: t > TYPE.end, alpha: 1 });
    }
  });
  const typing = t >= TYPE.start && t < TYPE.end + .1;
  if (typing || Math.floor(t * 30 / 14) % 2 === 0) { g.fillStyle = C.accent; g.fillRect(cx + 5, cy - TYPE.size * .8, 5, TYPE.size * 1.02); }
  /* enter key */
  const s = BTN.s * (1 - .09 * press), bx = r.x + BTN.dx + BTN.s / 2, by = r.y + BTN.dy + BTN.s / 2, u = s / 104;
  rr({ x: bx - s / 2, y: by - s / 2, w: s, h: s, r: 26 * u });
  g.fillStyle = n >= PROMPT.length ? C.accent : C.line2; g.fill();
  g.strokeStyle = n >= PROMPT.length ? C.onAccent : C.text; g.lineWidth = 7 * u; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(bx + 24 * u, by - 24 * u); g.lineTo(bx + 24 * u, by + 8 * u); g.lineTo(bx - 24 * u, by + 8 * u);
  g.moveTo(bx - 8 * u, by - 9 * u); g.lineTo(bx - 25 * u, by + 8 * u); g.lineTo(bx - 8 * u, by + 25 * u); g.stroke();
}

function pointer(t, r, press) {
  const k = at(t, 3.65, .75); if (k <= 0) return;
  const tx = r.x + BTN.dx + 56, ty = r.y + BTN.dy + 58;
  const s = 3.1 * (1 - .1 * press);
  g.save(); g.globalAlpha = at(t, 3.65, .2, lin);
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
  for (const k of ['hero', 'menu', 'order']) A[k] = await load(T.img[k]);
  A.scroll = await Promise.all(Array.from({ length: T.scroll.count }, (_, i) => load(T.scroll.pattern.replace('%', String(i).padStart(4, '0')))));
  render(0); return true;
})();
window.audit = t => { render(t); return boxes; };
if (location.hash === '#play') window.ready.then(() => { let f = 0; const s = () => { render((f++ % 600) / 30); requestAnimationFrame(() => requestAnimationFrame(s)); }; s(); });
