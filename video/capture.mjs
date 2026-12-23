/* Real screens from the live demo, 390x844 @3x. node capture.mjs explore|shots */
import { createRequire } from 'module'; import { mkdirSync, rmSync, writeFileSync } from 'fs'; import { fileURLToPath } from 'url'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
export const URL_ = 'https://stranice-restorani.vercel.app/';
const here = path.dirname(fileURLToPath(import.meta.url)), work = process.env.WORK || path.join(here, 'work');
export async function open() {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'hr-HR', timezoneId: 'Europe/Zagreb' });
  const p = await c.newPage();
  p.on('requestfailed', r => console.log('failed', r.url(), r.failure()?.errorText));
  await p.goto(URL_, { waitUntil: 'load' });
  await p.evaluate(async () => {               // walk the page once so every lazy image and reveal has fired
    document.documentElement.style.scrollBehavior = 'auto';
    for (let y = 0; y < document.body.scrollHeight; y += 200) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
    const imgs = [...document.images].filter(i => i.src && i.style.display !== 'none');
    await Promise.all(imgs.map(i => i.complete ? i.decode().catch(() => {}) : new Promise(r => { i.onload = i.onerror = r; })));
    await document.fonts.ready; scrollTo(0, 0);
  });
  await p.waitForTimeout(1200);
  return { b, p };
}
if (process.argv[2] === 'explore') {
  const { b, p } = await open(); const d = path.join(work, 'explore'); mkdirSync(d, { recursive: true });
  await p.screenshot({ path: path.join(d, 'top.png') });
  await p.screenshot({ path: path.join(d, 'full.png'), fullPage: true });
  console.log(JSON.stringify(await p.evaluate(() => ({
    h: document.body.scrollHeight,
    imgs: [...document.images].map(i => [i.src.split('/').pop(), i.naturalWidth, i.naturalHeight]),
    fixed: [...document.querySelectorAll('body *')].filter(e => ['fixed', 'sticky'].includes(getComputedStyle(e).position)).map(e => e.tagName + '.' + e.className),
    dialogs: [...document.querySelectorAll('[role=dialog],dialog,[class*=cookie],[class*=popup],[class*=modal]')].map(e => e.className + ' ' + getComputedStyle(e).display),
    secs: [...document.querySelectorAll('section')].map(s => [s.id, Math.round(s.getBoundingClientRect().top), Math.round(s.offsetHeight)]),
    cards: [...document.querySelectorAll('.jelo-kartica')].map(s => { const r = s.getBoundingClientRect(); return [s.querySelector('h3').textContent, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }),
    st: ['.hero__naziv', '.hero__slogan', '.gumb--puni', '.jelo-kartica__naziv', '.jelo-kartica__opis', 'body', '.jelo-kartica', '.zaglavlje'].map(q => { const s = getComputedStyle(document.querySelector(q)); return [q, s.fontFamily.slice(0, 40), s.fontWeight, s.fontSize, s.color, s.backgroundColor, s.letterSpacing]; })
  })), null, 0));
  await b.close();
}
