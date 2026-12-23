/* Real screens of the running demo (site-en), 390x844 @3x. node capture.mjs explore|all
   Everything is driven by scrolling and real clicks; no screen is drawn or retouched. */
import { createRequire } from 'module'; import { mkdirSync, rmSync } from 'fs'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url'; import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), work = process.env.WORK || path.join(here, 'work');
const URL_ = process.env.SITE || 'file://' + path.join(here, 'site-en', 'index.html');
async function open(b, dsf = 3) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf, isMobile: true, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/Zagreb' });
  const p = await c.newPage(); p.on('pageerror', e => console.log('page error', e.message));
  await p.goto(URL_, { waitUntil: 'domcontentloaded' });
  await p.evaluate(async () => {                     // walk the page so every lazy image and reveal has fired
    document.documentElement.style.scrollBehavior = 'auto';
    for (let y = 0; y < document.body.scrollHeight; y += 200) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
    await Promise.all([...document.images].filter(i => i.src && i.id !== 'lightbox-slika').map(i => i.complete ? i.decode().catch(() => {}) : new Promise(r => { i.onload = i.onerror = r; })));
    await document.fonts.ready; scrollTo(0, 0);
  });
  await p.waitForTimeout(1200); return p;
}
const shot = (p, f, o = {}) => p.screenshot({ path: f, animations: 'disabled', ...o });
const goY = (p, y) => p.evaluate(y => new Promise(r => { scrollTo(0, y); requestAnimationFrame(() => requestAnimationFrame(r)); }), y);
const click = (p, sel, text) => p.evaluate(([s, t]) => [...document.querySelectorAll(s)].find(e => !t || e.textContent.trim().startsWith(t)).click(), [sel, text]);   // no hover state left behind
const topOf = (p, sel) => p.evaluate(s => document.querySelector(s).getBoundingClientRect().top + scrollY, sel);
const b = await chromium.launch();
if (process.argv[2] === 'explore') {
  const d = path.join(work, 'explore'); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
  const p = await open(b); await shot(p, path.join(d, 'a-hero.png'));
  console.log(await p.evaluate(() => [...document.querySelectorAll('.jelo-kartica')].map(s => { const r = s.getBoundingClientRect(), q = s.querySelector('.jelo-kartica__opis').getBoundingClientRect(), c = s.querySelector('.jelo-kartica__cijena').getBoundingClientRect(); return [s.querySelector('h3').textContent, Math.round(r.left), Math.round(r.top + scrollY), Math.round(r.height), 'desc+' + Math.round(q.top - r.top), c.right > r.right - 6 ? 'PRICE CLIPPED' : 'ok'].join(' | '); }).join('\n')));
  const m = await topOf(p, '#jelovnik'); console.log('menu top', m);
  for (const [i, y] of [m, m + 420, m + 800, m + 1150].entries()) { await goY(p, y); await p.waitForTimeout(300); await shot(p, path.join(d, `b${i}-menu.png`)); }
  await click(p, '.rez-kalendar__strelica[aria-label="Next month"]'); await click(p, '.rez-kalendar__dan', '15'); await p.waitForTimeout(400);
  await goY(p, await topOf(p, '#rez-kalendar') - 60); await p.waitForTimeout(300); await shot(p, path.join(d, 'd-cal.png'));
  await click(p, '.termin-opcija', '19:30'); await p.waitForTimeout(300); await goY(p, await topOf(p, '#rez-termini-polje') - 60); await p.waitForTimeout(400); await shot(p, path.join(d, 'e-time.png'));
  await click(p, '.rez-stol'); await p.waitForTimeout(400); await shot(p, path.join(d, 'f-table.png'));
}

if (process.argv[2] === 'all') {
  const raw = path.join(work, 'raw'); rmSync(raw, { recursive: true, force: true }); mkdirSync(path.join(raw, 'scroll'), { recursive: true });
  const A = path.join(here, 'assets'); mkdirSync(path.join(A, 'scroll'), { recursive: true });
  const p = await open(b); await shot(p, path.join(raw, 'hero.png'));
  const M = Math.round(await topOf(p, '#jelovnik')), card = await p.evaluate(() => { const k = [...document.querySelectorAll('.jelo-kartica')].find(e => e.textContent.includes('Beef & gnocchi')); return k.getBoundingClientRect().top + scrollY; });
  const E = Math.round(card - 230);
  /* one position per video frame, 8.0 s to 11.6 s: past the intro, then slowing down through the menu */
  const T1 = .8, T2 = 1.6, v1 = 2 * (E - M) / T2;
  const y = u => { if (u <= T1) { const x = u / T1; return M * (3 * x * x - 2 * x ** 3) + v1 * T1 * (x ** 3 - x * x); } const x = Math.min(1, (u - T1) / T2); return M + (E - M) * (1 - (1 - x) ** 2); };
  const n = Math.round((T1 + T2) * 30) + 1;
  for (let i = 0; i < n; i++) { await goY(p, Math.round(y(i / 30) * 3) / 3); if (i === 0) await p.waitForTimeout(200); await shot(p, path.join(raw, 'scroll', String(i).padStart(4, '0') + '.png')); }
  await goY(p, M); await p.waitForTimeout(300); await shot(p, path.join(raw, 'menu.png'));
  await click(p, '.rez-kalendar__strelica[aria-label="Next month"]'); await click(p, '.rez-kalendar__dan', '15'); await p.waitForTimeout(400);
  await click(p, '.termin-opcija', '19:30'); await p.waitForTimeout(400); await goY(p, Math.round(await topOf(p, '#rez-termini-polje') - 40)); await p.waitForTimeout(400);
  await shot(p, path.join(raw, 'book1.png'));
  await click(p, '.rez-stol', '2'); await p.waitForTimeout(500); await shot(p, path.join(raw, 'book2.png'));
  const q = await open(b, 6); await goY(q, E); await q.waitForTimeout(500); await shot(q, path.join(raw, 'dish.png'));
  const enc = (i, o, w) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', i, '-vf', `scale=${w}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '95', '-compression_level', '4', ...(o.includes('%') ? ['-start_number', '0'] : []), o]);
  for (const k of ['hero', 'menu', 'book1', 'book2']) enc(path.join(raw, k + '.png'), path.join(A, k + '.webp'), 1170);
  enc(path.join(raw, 'dish.png'), path.join(A, 'dish.webp'), 2340);
  enc(path.join(raw, 'scroll', '%04d.png'), path.join(A, 'scroll', '%04d.webp'), 892);
  console.log(JSON.stringify({ frames: n, menuTop: M, end: E, cardInView: card - E }));
}
await b.close();
