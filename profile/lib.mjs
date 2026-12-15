import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const require = createRequire(import.meta.url);
const fontDir = path.dirname(require.resolve('@fontsource/jetbrains-mono/package.json')) + '/files';
const fontFiles = {
  400: fs.readFileSync(path.join(fontDir, 'jetbrains-mono-latin-400-normal.woff2')),
  700: fs.readFileSync(path.join(fontDir, 'jetbrains-mono-latin-700-normal.woff2')),
};
const fontCache = new Map();
async function subset(weight, chars) {
  const key = weight + ':' + chars;
  if (!fontCache.has(key)) fontCache.set(key, (await subsetFont(fontFiles[weight], chars, { targetFormat: 'woff2' })).toString('base64'));
  return fontCache.get(key);
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (let i = 0; i < String(seed).length; i++) { h = Math.imul(h ^ String(seed).charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgb2hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const lerp = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
/** 7 shades of the accent, lightest-to-strongest as defined by the 4 non-empty scale stops. */
export function shades7(scale) {
  const stops = scale.slice(1);
  return Array.from({ length: 7 }, (_, i) => {
    const t = (i / 6) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t));
    return lerp(stops[k], stops[k + 1], t - k);
  });
}

export function wrap(str, max) {
  const lines = []; let cur = '';
  for (const w of String(str).split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
export const fmtNum = (n) => (n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n));

// ---------- 5x7 pixel font ----------
const G = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'], D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'], F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'], J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'], L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'], R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'], T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'], X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'], Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#..##', '#.#.#', '#.#.#', '#.#.#', '##..#', '.###.'], 1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'], 3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'], '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'], ' ': Array(7).fill('.....'),
};
/** Returns {cells:[{col,row}], cols} for a text at 1 font-pixel = scale grid cells. */
export function pixelText(text, scale = 1, gap = 1) {
  const cells = []; let x = 0;
  for (const ch of String(text).toUpperCase()) {
    const g = G[ch] ?? G[' '];
    g.forEach((line, r) => [...line].forEach((v, c) => {
      if (v === '#') for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) cells.push({ col: x + c * scale + dx, row: r * scale + dy });
    }));
    x += (5 + gap) * scale;
  }
  return { cells, cols: Math.max(0, x - gap * scale), rows: 7 * scale };
}

// ---------- icons ----------
const LINE = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 10v6M8 7.5v.01M12 16v-6M12 12.5c0-1.5 1-2.5 2.5-2.5S17 11 17 12.5V16"/>',
  code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
};
/** Draws a 24x24 icon scaled to size at (x,y). simple-icons path when it exists, else a line icon. */
export function icon(name, x, y, size, color) {
  const k = size / 24;
  const brand = si[name];
  if (brand) return `<path transform="translate(${x} ${y}) scale(${k})" d="${brand.path}" fill="${color}"/>`;
  const body = LINE[name] ?? LINE.code;
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

// ---------- card ----------
/** Transparent margin around every card: GitHub strips CSS, so the gap between images lives inside the SVG. */
export const GAP = 12;
export class Card {
  constructor({ id, w, h, c, title, T = 12, extraCss = '' }) {
    Object.assign(this, { id, w, h, c, title, T, extraCss });
    this.body = []; this.chars = { 400: new Set(), 700: new Set() }; this.delays = new Set(); this.defs = [];
  }
  d(sec) { const n = Math.max(0, Math.round(sec / 0.04)); this.delays.add(n); return 'd' + n; }
  cls(cls = '', delay) { const k = [cls, delay != null ? this.d(delay) : ''].filter(Boolean).join(' '); return k ? ` class="${k}"` : ''; }
  raw(s) { this.body.push(s); }
  rect(x, y, w, h, fill, { rx = 0, cls, delay, stroke, sw = 1.5, extra = '' } = {}) {
    const f = (n) => +n.toFixed(2);
    this.body.push(`<rect${this.cls(cls, delay)} x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${rx}"` : ''} fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${extra}/>`);
  }
  text(x, y, str, { size = 20, weight = 400, fill = this.c.text, anchor = 'start', cls, delay } = {}) {
    for (const ch of String(str)) this.chars[weight].add(ch);
    this.body.push(`<text${this.cls(cls, delay)} x="${x}" y="${y}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ''} fill="${fill}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}>${esc(str)}</text>`);
  }
  /** Rounded card frame, drawn first. */
  frame() {
    this.body.unshift(`<rect x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="14" fill="${this.c.card}" stroke="${this.c.border}" stroke-width="2"/>`);
  }
  label(str, sample) {
    this.text(40, 50, str, { size: 16, fill: this.c.sub, weight: 700 });
    if (sample) this.text(this.w - 40, 50, 'Sample data', { size: 14, fill: this.c.sub, anchor: 'end' });
  }
  async svg() {
    const { c, T } = this;
    const s = c.scale;
    let fonts = '';
    for (const wt of [400, 700]) {
      if (!this.chars[wt].size) continue;
      const b64 = await subset(wt, [...this.chars[wt]].join(''));
      fonts += `@font-face{font-family:JB;font-weight:${wt};src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
    }
    const keep = (a) => `opacity:1;${a}`;
    const k = (name, from, over, rest) => `@keyframes ${name}{0%{opacity:0;${from}}2.5%{opacity:1;${over}}4%{${rest}}88%{opacity:1;${rest}}94%,100%{opacity:0;${from}}}`;
    const css = `${fonts}
text{font-family:JB,'JetBrains Mono',ui-monospace,Menlo,monospace}
.p,.dr,.fl,.fa,.sl,.lit{animation-duration:${T}s;animation-iteration-count:infinite;animation-fill-mode:backwards;animation-timing-function:ease-out;transform-box:fill-box;transform-origin:center}
.p{animation-name:pop}.dr{animation-name:drop}.fl{animation-name:flip}.fa{animation-name:fade}.sl{animation-name:slide}.lit{animation-name:lit}
${k('pop', 'transform:scale(.2)', 'transform:scale(1.18)', 'transform:scale(1)')}
${k('drop', 'transform:translateY(-40px)', 'transform:translateY(2px)', 'transform:translateY(0)')}
${k('flip', 'transform:scale(1,0)', 'transform:scale(1,1.07)', 'transform:scale(1,1)')}
${k('fade', '', '', '')}
${k('slide', 'transform:translateX(-14px)', 'transform:translateX(0)', 'transform:translateX(0)')}
@keyframes lit{0%{opacity:0;fill:${s[4]};transform:scale(.3)}2.5%{opacity:1;fill:${s[4]};transform:scale(1.2)}6%{fill:${s[3]};transform:scale(1)}88%{opacity:1;fill:${s[3]}}94%,100%{opacity:0}}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.blink{animation:blink 1s steps(1) infinite}
${this.extraCss}
${[...this.delays].sort((a, b) => a - b).map((n) => `.d${n}{animation-delay:${(n * 0.04).toFixed(2)}s}`).join('')}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w + 2 * GAP}" height="${this.h + 2 * GAP}" viewBox="${-GAP} ${-GAP} ${this.w + 2 * GAP} ${this.h + 2 * GAP}" role="img" aria-label="${esc(this.title)}">
<title>${esc(this.title)}</title>
<style>${css}</style>
${this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''}
${this.body.join('\n')}
</svg>
`;
  }
}
