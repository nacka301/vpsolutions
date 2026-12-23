/* Colours and font families are the demo's own (site-en/css/varijable.css). */
window.TOKENS = {
  color: { bg: '#171310', panel: '#262019', phone: '#100d0b', line: '#3a3128', text: '#f3ede3', muted: '#b9ac98', accent: '#d6ab63', onAccent: '#171310' },
  font: { head: 'Georgia', headWeight: 700, headTracking: -.03, body: 'Roboto', bodyWeight: 400, files: [
    { family: 'Georgia', src: 'assets/fonts/georgiab.ttf', weight: '700' },
    { family: 'Roboto', src: 'assets/fonts/roboto-latin-400-normal.woff2', weight: '400' },
    { family: 'Roboto', src: 'assets/fonts/roboto-latin-500-normal.woff2', weight: '500' } ] },
  screen: { w: 390, h: 844 },
  img: { hero: 'assets/hero.webp', menu: 'assets/menu.webp', book1: 'assets/book1.webp', book2: 'assets/book2.webp', dish: 'assets/dish.webp' },
  scroll: { count: 73, pattern: 'assets/scroll/%.webp' },
  /* framings inside the real screens, css px */
  dish: { from: { x: 189.8, y: 222.7, w: 195 }, to: { x: 192.3, y: 227.2, w: 190 } },
  book: { from: { x: 0, y: 128, w: 390 }, to: { x: 6, y: 134, w: 378 } },
};
