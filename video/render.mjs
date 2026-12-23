/* node render.mjs stills | frames N,N | video */
import { createRequire } from 'module'; import { mkdirSync, rmSync } from 'fs'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url'; import path from 'path';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), work = process.env.WORK || path.join(here, 'work'), FPS = 30, N = 600;
const mode = process.argv[2] || 'stills';
const list = mode === 'stills' ? Array.from({ length: 20 }, (_, i) => i * 30) : mode === 'frames' ? process.argv[3].split(',').map(Number) : Array.from({ length: N }, (_, i) => i);
const dir = path.join(work, mode); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const b = await chromium.launch();
const jobs = mode === 'video' ? 3 : 1;
await Promise.all(Array.from({ length: jobs }, async (_, j) => {
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.goto('file://' + path.join(here, 'index.html')); await p.evaluate(() => window.ready);
  await p.context().setOffline(true);
  for (let i = j; i < list.length; i += jobs) {
    await p.evaluate(t => render(t), list[i] / FPS);
    await p.screenshot({ path: path.join(dir, String(list[i]).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 95 });
  }
}));
await b.close();
if (mode === 'video') {
  const out = path.join(here, '..', 'out', 'video.mp4'); mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=in_range=pc:in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', '30', '-an', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('wrote', out);
}
console.log(mode, list.length, 'frames in', dir);
