import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS, photoGrid, sampleData } from './cards.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
process.chdir(root);
const config = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
const dataFile = path.join(dir, 'data', 'github.json');
const real = fs.existsSync(dataFile);
const data = real ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : sampleData();
if (!real) console.log('No profile/data/github.json: using sample data (cards say "Sample data").');
const ctx = { config, data, photo: await photoGrid(config) };
if (ctx.photo.placeholder) console.log('No photo found at ' + config.photo + ': using a neutral silhouette.');

const out = path.join(dir, 'cards');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const theme of ['light', 'dark']) {
  for (const def of CARDS) {
    const card = await def.build(ctx, config.colors[theme], theme);
    fs.writeFileSync(path.join(out, `${def.id}-${theme}.svg`), await card.svg());
  }
}

// ---- README + preview share one layout ----
const layout = (img) => {
  let html = ''; let prev = null;
  for (const def of CARDS) {
    const alt = def.alt(config).replace(/"/g, '&quot;');
    let tag = img(def, alt);
    if (def.href) tag = `<a href="${def.href(config)}">${tag}</a>`;
    const pair = def.w !== '100%';
    if (!pair && prev) html += '\n';
    html += (pair && prev === def.w ? '' : prev && pair ? '\n' : '') + tag + (pair ? '' : '\n');
    prev = pair ? def.w : null;
    if (def.brk) html += '\n';
  }
  return html;
};
const readmeBody = layout((def, alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${def.id}-dark.svg"><img src="profile/cards/${def.id}-light.svg" alt="${alt}" width="${def.w}"></picture>`);

fs.writeFileSync('README.md', `<div align="center">\n\n${readmeBody}\n</div>\n`.replace(/\n{3,}/g, '\n\n'));

const pane = (theme, bg, fg) => `<section style="background:${bg};color:${fg}"><h2>${theme}</h2><div class="md">${layout((def, alt) => `<img src="/profile/cards/${def.id}-${theme}.svg" alt="${alt}" width="${def.w}">`)}</div></section>`;
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, 'data', 'preview.html'), `<!doctype html><meta charset="utf-8"><title>Profile preview</title>
<style>body{margin:0;display:flex;gap:24px;padding:24px;background:#888;font:14px system-ui}section{padding:16px;border-radius:8px}h2{margin:0 0 8px;font-size:13px;opacity:.6}
.md{width:888px;text-align:center;line-height:0}.md img{vertical-align:top}.md a{display:contents}.md{line-height:1}.md img{margin:0}</style>
${pane('light', '#ffffff', '#1f2328')}${pane('dark', '#0d1117', '#e6edf3')}`);
console.log('Rendered ' + CARDS.length * 2 + ' cards into profile/cards/, wrote README.md');
