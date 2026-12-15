import fs from 'node:fs';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { Card, rng, shades7, pixelText, wrap, icon, fmtDate, fmtNum, MONTHS } from './lib.mjs';

// ---------------- data helpers ----------------
export function sampleData() {
  const r = rng('sample');
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - 52 * 7 - end.getUTCDay());
  const weeks = []; let total = 0;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() === 0) weeks.push([]);
    const x = r(); const count = x < 0.35 ? 0 : Math.floor(x * x * 14);
    total += count;
    weeks.at(-1).push({ date: d.toISOString().slice(0, 10), count, level: count === 0 ? 0 : Math.min(4, 1 + Math.floor(count / 4)) });
  }
  return {
    sample: true, login: 'sample', calendar: { total, weeks },
    totals: { commits: 1840, prs: 96, issues: 24, stars: 12, repos: 31, followers: 18 },
    languages: [{ name: 'TypeScript', size: 520 }, { name: 'PHP', size: 260 }, { name: 'Python', size: 150 }, { name: 'Shell', size: 40 }, { name: 'Go', size: 30 }],
  };
}

export function streaks(weeks) {
  const days = weeks.flat();
  let best = { len: 0, s: 0 }, run = 0, runStart = 0;
  days.forEach((d, i) => {
    if (d.count > 0) { if (run === 0) runStart = i; run++; if (run > best.len) best = { len: run, s: runStart }; } else run = 0;
  });
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // today may not have contributions yet
  let cur = 0; const ce = i;
  while (i >= 0 && days[i].count > 0) { cur++; i--; }
  return { days, best: { len: best.len, from: best.s, to: best.s + best.len - 1 }, current: { len: cur, from: ce - cur + 1, to: ce } };
}

// ---------------- photo ----------------
async function photoGrid(config) {
  const N = 40;
  const file = config.photo && fs.existsSync(config.photo) ? config.photo : null;
  if (!file) { // neutral silhouette, used until a photo is provided
    return { placeholder: true, cells: Array.from({ length: N * N }, (_, i) => {
      const x = i % N, y = Math.floor(i / N);
      const head = ((x - 20) / 8.5) ** 2 + ((y - 15) / 10.5) ** 2, body = ((x - 20) / 17) ** 2 + ((y - 40) / 12) ** 2;
      const m = Math.min(head, body); if (m > 1) return null;
      return { l: Math.max(0, Math.min(1, 0.72 - 0.3 * m - (x - 20) * 0.008)) };
    }) };
  }
  const img = sharp(file).rotate();
  const { width: w, height: h } = await img.metadata();
  const f = { x: 0.5, y: 0.4, zoom: 1, ...config.photoFocus };
  const side = Math.floor(Math.min(w, h) / Math.max(1, f.zoom));
  const left = Math.max(0, Math.min(w - side, Math.round(f.x * w - side / 2)));
  const top = Math.max(0, Math.min(h - side, Math.round(f.y * h - side / 2)));
  const { data } = await sharp(file).rotate().extract({ left, top, width: side, height: side }).resize(N, N, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const border = []; for (let i = 0; i < N * N; i++) { const x = i % N, y = Math.floor(i / N); if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) border.push(px(i)); }
  const med = [0, 1, 2].map((ch) => border.map((p) => p[ch]).sort((a, b) => a - b)[border.length >> 1]);
  const tol = config.photoBackgroundTolerance ?? 0; // 0 = off; useful only for plain backgrounds
  const m = { cx: 0.5, cy: 0.5, rx: 0.42, ry: 0.5, ...config.photoMask }; // oval keeps only the face area
  const outside = (i) => ((((i % N) + 0.5) / N - m.cx) / m.rx) ** 2 + (((Math.floor(i / N) + 0.5) / N - m.cy) / m.ry) ** 2 > 1;
  const isBg = (i) => tol > 0 && Math.hypot(...px(i).map((v, k) => v - med[k])) < tol;
  const bg = new Uint8Array(N * N); const q = [];
  for (let i = 0; i < N * N; i++) { const x = i % N, y = Math.floor(i / N); if ((x === 0 || y === 0 || x === N - 1 || y === N - 1) && isBg(i)) { bg[i] = 1; q.push(i); } }
  while (q.length) { const i = q.pop(); const x = i % N, y = Math.floor(i / N); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (!bg[j] && isBg(j)) { bg[j] = 1; q.push(j); } } }
  const lum = (i) => { const [r, g, b] = px(i); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  for (let i = 0; i < N * N; i++) if (outside(i)) bg[i] = 1;
  const ls = []; for (let i = 0; i < N * N; i++) if (!bg[i]) ls.push(lum(i));
  ls.sort((a, b) => a - b);
  const lo = ls[Math.floor(ls.length * 0.03)] ?? 0, hi = ls[Math.floor(ls.length * 0.97)] ?? 1;
  return { cells: Array.from({ length: N * N }, (_, i) => (bg[i] ? null : { l: Math.max(0, Math.min(1, (lum(i) - lo) / Math.max(0.05, hi - lo))) })) };
}

// ---------------- 1. header ----------------
async function header(ctx, c, theme) {
  const { config, photo } = ctx;
  const card = new Card({ id: 'header', w: 1280, h: 420, c, T: 13, title: `${config.name}: ${config.role}` });
  card.frame();
  const sh = shades7(c.scale);
  // photo grid
  const P = 8, px0 = 50, py0 = 50;
  photo.cells.forEach((cell, i) => {
    const x = i % 40, y = Math.floor(i / 40);
    if (!cell) return card.rect(px0 + x * P, py0 + y * P, 7, 7, c.scale[0], { rx: 1.6 });
    const idx = theme === 'light' ? Math.round((1 - cell.l) * 6) : Math.round(cell.l * 6);
    const dist = Math.hypot(x - 19.5, y - 19.5) / 28;
    card.rect(px0 + x * P, py0 + y * P, 7, 7, sh[idx], { rx: 1.6, cls: 'p', delay: dist * 2.2 });
  });
  // contribution-style grid + name
  const cols = 103, rows = 24, gx = 1280 - 50 - cols * 8, gy = 44;
  const r = rng(config.name);
  const name = pixelText(config.name, 2, 1);
  const offC = Math.max(0, Math.floor((cols - name.cols) / 2)), offR = Math.floor((rows - name.rows) / 2);
  const nameSet = new Set(name.cells.map((n) => (n.row + offR) * cols + n.col + offC));
  for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
    const v = r(); let lvl = v < 0.66 ? 0 : v < 0.84 ? 1 : v < 0.94 ? 2 : v < 0.985 ? 3 : 4;
    const nearName = rr >= offR - 1 && rr <= offR + name.rows && cc >= offC - 1 && cc <= offC + name.cols;
    if (nearName) lvl = Math.min(lvl, v < 0.8 ? 0 : 1); // keep the area around the name quiet so it reads
    const x = gx + cc * 8, y = gy + rr * 8;
    if (nameSet.has(rr * cols + cc)) { card.rect(x, y, 7, 7, c.scale[0], { rx: 1.6 }); continue; }
    if (lvl === 0) card.rect(x, y, 7, 7, c.scale[0], { rx: 1.6 });
    else card.rect(x, y, 7, 7, c.scale[lvl], { rx: 1.6, cls: 'p', delay: (cc / cols) * 2.2 });
  }
  const clip = [];
  for (const n of name.cells) {
    const x = gx + (n.col + offC) * 8, y = gy + (n.row + offR) * 8;
    card.rect(x, y, 7, 7, c.scale[theme === 'light' ? 4 : 3], { rx: 1.6, cls: 'lit', delay: 1.0 + ((n.col + offC - 0) / name.cols - offC / name.cols) * 2.4 });
    clip.push(`<rect x="${x}" y="${y}" width="7" height="7" rx="1.6"/>`);
  }
  const nx0 = gx + offC * 8, nw = name.cols * 8;
  card.defs.push(`<clipPath id="nm">${clip.join('')}</clipPath>`,
    `<linearGradient id="sw" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${theme === 'light' ? 0.75 : 0.6}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  card.raw(`<g clip-path="url(#nm)"><rect class="sweep" x="${nx0 - 120}" y="${gy + offR * 8}" width="110" height="${name.rows * 8}" fill="url(#sw)" opacity="0"/></g>`);
  card.extraCss += `.sweep{animation:sweep 13s linear infinite;transform-box:view-box}@keyframes sweep{0%,26%{transform:translateX(0);opacity:0}28%{opacity:1}40%{opacity:1}42%{transform:translateX(${nw + 140}px);opacity:0}42.1%,60%{transform:translateX(0);opacity:0}62%{opacity:1}74%{opacity:1}76%,100%{transform:translateX(${nw + 140}px);opacity:0}}`;
  // role + location
  let y = 292;
  for (const line of wrap(config.role, 50)) { card.text(gx, y, line, { size: 28, weight: 700, cls: 'fa', delay: 2.8 }); y += 38; }
  if (config.location) card.text(gx, y + 6, config.location, { size: 22, fill: c.sub, cls: 'fa', delay: 3.1 });
  return card;
}

// ---------------- 1. intro ----------------
async function intro(ctx, c) {
  const { config } = ctx;
  const name = pixelText(config.name, 3, 1);
  const roleLines = wrap(config.role, 70);
  const h = 76 + name.rows * 8 + 28 + roleLines.length * 38 + (config.location ? 40 : 0) + 24;
  const card = new Card({ id: 'header', w: 1280, h, c, T: 13, title: `${config.name}: ${config.role}` });
  card.frame();
  card.text(48, 62, "Hi, I'm", { size: 24, fill: c.sub, cls: 'sl', delay: 0.1 });
  const x0 = 48, y0 = 80;
  for (const n of name.cells) card.rect(x0 + n.col * 8, y0 + n.row * 8, 7, 7, c.scale[3], { rx: 1.6, cls: 'lit', delay: 0.4 + (n.col / name.cols) * 2.4 });
  let y = y0 + name.rows * 8 + 44;
  for (const line of roleLines) { card.text(48, y, line, { size: 28, weight: 700, cls: 'fa', delay: 2.9 }); y += 38; }
  if (config.location) card.text(48, y + 4, config.location, { size: 22, fill: c.sub, cls: 'fa', delay: 3.2 });
  return card;
}

// ---------------- 2. about ----------------
async function about(ctx, c) {
  const items = ctx.config.about;
  const lines = items.map((it) => ({ ...it, wrapped: wrap(it.message, 58) }));
  let y = 128; const rowsY = [];
  for (const l of lines) { rowsY.push(y); y += 52 + (l.wrapped.length - 1) * 28; }
  const h = y + 16;
  const card = new Card({ id: 'about', w: 1280, h, c, T: 12, title: 'About, as a git log' });
  card.frame();
  card.rect(40, 36, 14, 14, c.scale[4], { rx: 3 }); card.rect(62, 36, 14, 14, c.scale[3], { rx: 3 }); card.rect(84, 36, 14, 14, c.scale[2], { rx: 3 });
  card.text(116, 49, '$ git log --graph --oneline', { size: 18, fill: c.sub });
  const x = 70, top = rowsY[0] + 2, bot = rowsY.at(-1) + 2;
  card.raw(`<path class="draw" d="M${x} ${top} V${bot + 30}" pathLength="1" fill="none" stroke="${c.scale[2]}" stroke-width="3"/>`);
  card.extraCss += `.draw{stroke-dasharray:1;animation:draw 12s linear infinite}@keyframes draw{0%,3%{stroke-dashoffset:1;opacity:1}${(3 + 25).toFixed(0)}%,88%{stroke-dashoffset:0;opacity:1}94%,100%{stroke-dashoffset:0;opacity:0}}`;
  lines.forEach((l, i) => {
    const yy = rowsY[i], t = 0.5 + i * 0.75;
    card.rect(x - 8, yy - 8, 16, 16, i === 0 ? c.scale[3] : c.scale[2], { rx: 3, cls: 'p', delay: t });
    const hash = crypto.createHash('sha1').update(l.message).digest('hex').slice(0, 7);
    card.text(110, yy + 5, hash, { size: 22, fill: c.scale[3], weight: 700, cls: 'sl', delay: t });
    let mx = 250;
    if (i === 0) {
      const label = 'HEAD -> main', bw = label.length * 12.6 + 24;
      card.rect(mx, yy - 17, bw, 32, c.scale[0], { rx: 6, stroke: c.scale[3], cls: 'sl', delay: t + 0.05 });
      card.text(mx + 12, yy + 5, label, { size: 21, fill: c.scale[3], weight: 700, cls: 'sl', delay: t + 0.05 });
      mx += bw + 16;
    }
    l.wrapped.forEach((ln, k) => card.text(mx, yy + 5 + k * 28, ln, { size: 22, cls: 'sl', delay: t + 0.1 }));
    card.text(1240, yy + 5, l.when, { size: 18, fill: c.sub, anchor: 'end', cls: 'sl', delay: t + 0.1 });
  });
  return card;
}

// ---------------- 3. stack ----------------
async function stack(ctx, c) {
  const items = ctx.config.stack.slice(0, 16);
  const tw = 136, th = 150, gap = 16, rows = Math.ceil(items.length / 8);
  const h = 84 + rows * (th + gap) + 8;
  const card = new Card({ id: 'stack', w: 1280, h, c, T: 12, title: 'Stack: ' + items.map((s) => s.name).join(', ') });
  card.frame(); card.label('# stack');
  items.forEach((it, i) => {
    const col = i % 8, row = Math.floor(i / 8), x = 40 + col * (tw + gap), y = 76 + row * (th + gap);
    card.raw(`<g class="fl ${card.d(0.2 + i * 0.12)}">`);
    card.rect(x, y, tw, th, c.scale[0], { rx: 12, stroke: c.border });
    card.raw(icon(it.icon, x + tw / 2 - 28, y + 24, 56, c.scale[3]));
    card.text(x + tw / 2, y + th - 26, it.name, { size: 18, weight: 700, anchor: 'middle' });
    card.raw('</g>');
  });
  return card;
}

// ---------------- 4. stats ----------------
async function stats(ctx, c) {
  const t = ctx.data.totals;
  const list = [['commits', t.commits], ['PRs', t.prs], ['issues', t.issues], ['stars', t.stars], ['repos', t.repos]];
  const card = new Card({ id: 'stats', w: 630, h: 400, c, T: 12, title: 'Stats: ' + list.map(([k, v]) => `${v} ${k}`).join(', ') });
  card.frame(); card.label('# stats', ctx.data.sample);
  const MAX = 12, pitch = 18, base = 328, maxV = Math.max(...list.map(([, v]) => v), 1);
  list.forEach(([k, v], i) => {
    const cx = 40 + 55 + i * 110, n = v <= 0 ? 0 : Math.max(1, Math.round(MAX * Math.log10(v + 1) / Math.log10(maxV + 1)));
    for (let b = 0; b < n; b++) card.rect(cx - 28, base - (b + 1) * pitch + 4, 56, 14, c.scale[1 + Math.min(3, Math.floor(b / 3))], { rx: 3, cls: 'dr', delay: 0.3 + i * 0.3 + b * 0.07 });
    card.text(cx, base - n * pitch - 8, fmtNum(v), { size: 22, weight: 700, anchor: 'middle', cls: 'fa', delay: 0.5 + i * 0.3 + n * 0.07 });
    card.text(cx, base + 34, k, { size: 17, fill: c.sub, anchor: 'middle' });
  });
  return card;
}

// ---------------- 5. languages ----------------
async function languages(ctx, c) {
  const langs = ctx.data.languages.filter((l) => l.size > 0);
  const total = langs.reduce((a, l) => a + l.size, 0) || 1;
  const top = langs.slice(0, 4), other = langs.slice(4).reduce((a, l) => a + l.size, 0);
  const entries = [...top.map((l) => ({ name: l.name, size: l.size })), ...(other ? [{ name: 'Other', size: other }] : [])];
  // largest remainder so the squares add up to exactly 100
  const raw = entries.map((e) => (e.size / total) * 100);
  const pct = raw.map(Math.floor); let left = 100 - pct.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => pct[i]++);
  const fills = [c.scale[4], c.scale[3], c.scale[2], c.scale[1], c.scale[0]];
  const card = new Card({ id: 'languages', w: 630, h: 400, c, T: 12, title: 'Languages: ' + entries.map((e, i) => `${e.name} ${pct[i]}%`).join(', ') });
  card.frame(); card.label('# languages', ctx.data.sample);
  const seq = []; entries.forEach((e, i) => { for (let k = 0; k < pct[i]; k++) seq.push(i); });
  seq.forEach((e, i) => {
    const x = 40 + (i % 10) * 28, y = 78 + Math.floor(i / 10) * 28;
    card.rect(x, y, 24, 24, fills[e], { rx: 4, cls: 'p', delay: 0.3 + i * 0.025, stroke: entries[e].name === 'Other' ? c.border : undefined });
  });
  entries.forEach((e, i) => {
    const y = 110 + i * 46;
    card.rect(350, y - 17, 22, 22, fills[i], { rx: 4, stroke: e.name === 'Other' ? c.border : undefined, cls: 'fa', delay: 0.6 + i * 0.2 });
    card.text(384, y, e.name, { size: 19, weight: 700, cls: 'fa', delay: 0.6 + i * 0.2 });
    card.text(590, y, pct[i] + '%', { size: 19, fill: c.sub, anchor: 'end', cls: 'fa', delay: 0.6 + i * 0.2 });
  });
  return card;
}

// ---------------- 6. streak ----------------
async function streak(ctx, c) {
  const { calendar } = ctx.data;
  const st = streaks(calendar.weeks);
  const card = new Card({ id: 'streak', w: 1280, h: 330, c, T: 14, title: `Contributions over the past year: ${calendar.total}, current streak ${st.current.len} days, longest streak ${st.best.len} days` });
  card.frame(); card.label('# contributions, past year', ctx.data.sample);
  const P = 15, x0 = 40, y0 = 96;
  const pos = new Map(); // date -> [col,row]
  let lastMonth = -1;
  calendar.weeks.forEach((w, col) => {
    const m = new Date(w[0].date + 'T00:00:00Z').getUTCMonth();
    if (m !== lastMonth && col < 51) { card.text(x0 + col * P, 84, MONTHS[m], { size: 12, fill: c.sub }); lastMonth = m; }
    w.forEach((d) => {
      const row = new Date(d.date + 'T00:00:00Z').getUTCDay();
      pos.set(d.date, [col, row]);
      card.rect(x0 + col * P, y0 + row * P, 12, 12, c.scale[d.level], { rx: 2.5, cls: d.level ? 'p' : '', delay: d.level ? col * 0.03 : undefined });
    });
  });
  const step = Math.min(0.06, 3.2 / Math.max(1, st.best.len));
  for (let i = 0; i < st.best.len; i++) {
    const d = st.days[st.best.from + i], [col, row] = pos.get(d.date);
    card.rect(x0 + col * P, y0 + row * P, 12, 12, c.scale[3], { rx: 2.5, cls: 'lit', delay: 2.2 + i * step, stroke: c.text, sw: 1.2 });
  }
  card.text(x0, 236, 'less', { size: 12, fill: c.sub });
  c.scale.forEach((s, i) => card.rect(x0 + 34 + i * 17, 226, 12, 12, s, { rx: 2.5 }));
  card.text(x0 + 34 + 5 * 17 + 4, 236, 'more', { size: 12, fill: c.sub });
  card.text(x0, 280, st.best.len ? `lit up: longest streak, ${fmtDate(st.days[st.best.from].date)} to ${fmtDate(st.days[st.best.to].date)}` : 'no streak yet', { size: 14, fill: c.sub });
  const range = (s) => (s.len ? `${fmtDate(st.days[s.from].date)} - ${fmtDate(st.days[s.to].date)}` : 'no active streak');
  const first = calendar.weeks[0][0].date, last = st.days.at(-1).date;
  [[calendar.total, 'contributions', `${fmtDate(first)} - ${fmtDate(last)}`], [st.current.len, 'current streak (days)', range(st.current)], [st.best.len, 'longest streak (days)', range(st.best)]]
    .forEach(([n, lab, dates], i) => {
      const y = 108 + i * 78;
      card.text(930, y, fmtNum(n), { size: 40, weight: 700, fill: c.scale[3], cls: 'fa', delay: 0.4 + i * 0.3 });
      card.text(930 + 14 + String(fmtNum(n)).length * 24, y - 2, lab, { size: 17, weight: 700, cls: 'fa', delay: 0.4 + i * 0.3 });
      card.text(930, y + 24, dates, { size: 14, fill: c.sub, cls: 'fa', delay: 0.5 + i * 0.3 });
    });
  return card;
}

// ---------------- 7. projects ----------------
async function projectsHeading(ctx, c) {
  const card = new Card({ id: 'projects', w: 1280, h: 110, c, T: 12, title: 'Projects' });
  card.frame();
  card.text(40, 68, 'Projects', { size: 38, weight: 700 });
  card.text(40, 94, 'selected repositories', { size: 16, fill: c.sub });
  for (let i = 0; i < 24; i++) card.rect(760 + i * 20, 46, 14, 14, c.scale[Math.min(4, 1 + Math.floor(i / 6))], { rx: 3, cls: 'p', delay: 0.2 + i * 0.07 });
  return card;
}
function project(idx) {
  return async (ctx, c) => {
    const p = ctx.config.projects[idx];
    const card = new Card({ id: `project-${idx + 1}`, w: 630, h: 250, c, T: 12, title: `${p.name}: ${p.description} (${p.language})` });
    card.frame();
    card.text(40, 70, p.name, { size: p.name.length > 22 ? 22 : 28, weight: 700, cls: 'sl', delay: 0.2 });
    wrap(p.description, 50).slice(0, 2).forEach((l, i) => card.text(40, 116 + i * 28, l, { size: 18, fill: c.sub, cls: 'sl', delay: 0.4 }));
    card.rect(40, 168, 14, 14, c.scale[3], { rx: 3 });
    card.text(64, 181, p.language, { size: 17, weight: 700 });
    let x = 40 + 24 + p.language.length * 10.2 + 28;
    p.tags.slice(0, 3).forEach((t, i) => {
      const w = t.length * 9.6 + 22;
      card.rect(x, 163, w, 26, c.scale[0], { rx: 6, stroke: c.border, cls: 'p', delay: 0.8 + i * 0.15 });
      card.text(x + w / 2, 181, t, { size: 15, anchor: 'middle', fill: c.sub, cls: 'p', delay: 0.8 + i * 0.15 });
      x += w + 10;
    });
    for (let i = 0; i < 46; i++) card.rect(40 + i * 11.8, 216, 8, 8, c.scale[1 + Math.min(3, Math.floor(i / 12))], { rx: 2, cls: 'p', delay: 0.3 + i * 0.05 });
    return card;
  };
}

// ---------------- 8. links ----------------
function link(idx) {
  return async (ctx, c) => {
    const l = ctx.config.links[idx];
    const card = new Card({ id: `link-${idx + 1}`, w: 300, h: 100, c, T: 12, title: `${l.label} ${l.handle}` });
    card.frame();
    card.raw(`<g class="p ${card.d(0.1 + idx * 0.25)}">`);
    card.rect(22, 22, 56, 56, c.scale[0], { rx: 10, stroke: c.border });
    card.raw(icon(l.icon, 34, 34, 32, c.scale[3]));
    card.raw('</g>');
    card.text(96, 48, l.label, { size: 24, weight: 700, cls: 'sl', delay: 0.3 + idx * 0.25 });
    card.text(96, 74, l.handle, { size: 16, fill: c.sub, cls: 'sl', delay: 0.4 + idx * 0.25 });
    return card;
  };
}


export const CARDS = [
  { id: 'header', build: intro, w: '100%', alt: (cfg) => `${cfg.name}, ${cfg.role}` },
  { id: 'about', build: about, w: '100%', alt: () => 'About me, written as a git log' },
  { id: 'stack', build: stack, w: '100%', alt: (cfg) => 'Tech stack: ' + cfg.stack.map((s) => s.name).join(', ') },
  { id: 'stats', build: stats, w: '50%', alt: () => 'GitHub stats: commits, pull requests, issues, stars and repositories' },
  { id: 'languages', build: languages, w: '50%', alt: () => 'Most used languages' },
  { id: 'streak', build: streak, w: '100%', alt: () => 'Contribution graph for the past year with the longest streak highlighted' },
  { id: 'projects', build: projectsHeading, w: '100%', alt: () => 'Projects' },
  ...[0, 1, 2, 3].map((i) => ({ id: `project-${i + 1}`, build: project(i), w: '50%', href: (cfg) => cfg.projects[i].url, alt: (cfg) => `${cfg.projects[i].name}: ${cfg.projects[i].description}`, brk: i === 1 })),
  ...[0, 1, 2, 3].map((i) => ({ id: `link-${i + 1}`, build: link(i), w: '25%', href: (cfg) => cfg.links[i].url, alt: (cfg) => `${cfg.links[i].label} ${cfg.links[i].handle}` })),
];
export { photoGrid };
