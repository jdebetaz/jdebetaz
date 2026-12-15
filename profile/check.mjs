import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cards');
let bad = 0;
const fail = (f, m) => { bad++; console.error(`FAIL ${f}: ${m}`); };
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.svg')).sort()) {
  const file = path.join(dir, f), svg = fs.readFileSync(file, 'utf8');
  try { execFileSync('xmllint', ['--noout', file], { stdio: 'pipe' }); } catch (e) { if (e.code !== 'ENOENT') fail(f, 'not well-formed XML: ' + e.stderr); }
  try { await sharp(file).png().toBuffer(); } catch (e) { fail(f, 'does not render: ' + e.message); }
  if (/<script|\son\w+=|<image|<foreignObject/i.test(svg)) fail(f, 'script, handler or external element');
  if (/(href|src)=["'](?!#|data:)/i.test(svg) || /url\((?!#|data:)/i.test(svg) || /@import/.test(svg)) fail(f, 'outside file reference');
  if (!/@font-face/.test(svg)) fail(f, 'no embedded font');
  if (!/prefers-reduced-motion/.test(svg)) fail(f, 'no reduced-motion rule');
}
console.log(bad ? `${bad} problem(s)` : 'All SVGs are valid, self-contained and renderable.');
process.exit(bad ? 1 : 0);
