/* Checks every frame: safe zone, minimum text size, and how long each line stays readable once it has settled. */
import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright'); const here = path.dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.goto('file://' + path.join(here, 'index.html')); await p.evaluate(() => window.ready);
const res = await p.evaluate(() => { const o = {}; for (let f = 0; f < 600; f++) for (const x of audit(f / 30)) { if (!(x.settled && x.alpha > .95)) continue; const e = o[x.str] ??= { from: f, to: f, size: x.size, l: 1e4, r: 0, t: 1e4, b: 0 }; e.to = f; if (f / 30 < 2 || f / 30 > 2.75) { e.l = Math.min(e.l, x.x); e.r = Math.max(e.r, x.x + x.w); e.t = Math.min(e.t, x.y); e.b = Math.max(e.b, x.y + x.h); } } return o; });
let bad = 0;
for (const [s, e] of Object.entries(res)) { const hold = (e.to - e.from + 1) / 30, ok = e.l >= 90 && e.r <= 930 && e.t >= 290 && e.b <= 1530 && e.size >= 48 && hold >= 1.79; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', s.padEnd(30), `${e.size}px  x ${e.l.toFixed(0)}-${e.r.toFixed(0)}  y ${e.t.toFixed(0)}-${e.b.toFixed(0)}  ${(e.from / 30).toFixed(2)}s hold ${hold.toFixed(2)}s`); }
await b.close(); console.log(bad ? bad + ' problem(s)' : 'all lines pass'); process.exit(bad ? 1 : 0);
