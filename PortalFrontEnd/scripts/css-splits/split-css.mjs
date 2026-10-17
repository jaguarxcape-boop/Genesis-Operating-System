#!/usr/bin/env node
/**
 * Splits a large CSS file into ordered part files and rewrites the original
 * as a thin @import facade. Content is moved verbatim; byte-for-byte parity
 * is verified afterwards by verify-css-split.mjs against the .pre-split.bak
 * snapshot that this script writes before touching anything.
 *
 * Usage:
 *   node scripts/css-splits/split-css.mjs scripts/css-splits/<manifest.json>
 *                                                perform the split
 *   node scripts/css-splits/split-css.mjs --scan <relative.css>
 *                                                print section banner
 *                                                    candidates (line: title)
 *
 * Manifest shape (paths relative to the PortalFrontEnd root):
 * {
 *   "original": "src/pages/Admin/MockExamManager.css",
 *   "header": "optional custom header comment for the facade",
 *   "parts": [
 *     { "file": "core.css", "from": 1, "to": 768 },
 *     { "file": "sessions-list.css", "from": 769, "to": 1243 }
 *   ]
 * }
 *
 * Rules enforced:
 *  - parts must exactly cover the file (1..lineCount), contiguously, no gaps
 *    or overlaps
 *  - the original file is first snapshotted to <original>.pre-split.bak
 *  - the facade contains only comments + @import lines, in manifest order
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const args = process.argv.slice(2);

if (args[0] === '--scan') {
  const cssPath = path.resolve(root, args[1]);
  const text = fs.readFileSync(cssPath, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(eol);
  lines.forEach((line, i) => {
    if (/^\/\*\s*(=+|═+|[^*])/.test(line)) {
      // for full-width banners, print the title line that follows
      const isBanner = /^\/\*\s*(=+|═+)/.test(line);
      const title = isBanner ? (lines[i + 1] || '').trim() : '';
      console.log(`${i + 1}: ${line.trim()}${isBanner && title ? ` | ${title}` : ''}`);
    }
  });
  process.exit(0);
}

const [manifestPath] = args;
if (!manifestPath) {
  console.error('Usage: node scripts/css-splits/split-css.mjs scripts/css-splits/<manifest.json> | --scan <file.css>');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.resolve(root, manifestPath), 'utf8'));
const originalPath = path.resolve(root, manifest.original);
const src = fs.readFileSync(originalPath, 'utf8');
const eol = src.includes('\r\n') ? '\r\n' : '\n';
const lines = src.split(eol);
const total = lines.length;

// --- validate ranges -------------------------------------------------------
const parts = manifest.parts;
let cursor = 1;
for (const part of parts) {
  if (part.from !== cursor) {
    console.error(`FAIL: part "${part.file}" starts at ${part.from}, expected ${cursor}`);
    process.exit(1);
  }
  if (part.to === undefined || part.to === null) part.to = total; // "to end of file"
  if (part.to < part.from || part.to > total) {
    console.error(`FAIL: part "${part.file}" range ${part.from}-${part.to} invalid for ${total} lines`);
    process.exit(1);
  }
  cursor = part.to + 1;
}
if (cursor !== total + 1) {
  console.error(`FAIL: parts end at line ${cursor - 1} but file has ${total} lines`);
  process.exit(1);
}

// --- snapshot ---------------------------------------------------------------
const backupPath = `${originalPath}.pre-split.bak`;
if (!fs.existsSync(backupPath)) {
  fs.writeFileSync(backupPath, src);
}

// --- write parts ------------------------------------------------------------
const originalName = path.basename(originalPath);
const folderName = originalName.replace(/\.css$/i, '');
const partsDir = path.join(path.dirname(originalPath), folderName, 'parts');
fs.mkdirSync(partsDir, { recursive: true });

// Parts live one folder deeper than the original file, so a @import of
// styles/variables.css (or any path ending in styles/variables.css) must be
// re-pointed relative to the parts directory.
const variablesTarget = path.resolve(root, 'src/styles/variables.css');
const variablesRel = path.relative(partsDir, variablesTarget).split(path.sep).join('/');
const fixVariablesImport = (text) => text.replace(
  /(@import\s+)(['"])([^'"\n]*styles\/variables\.css)(\2)/g,
  (_m, pre, q, _spec, q2) => `${pre}${q}${variablesRel}${q2}`
);

for (const part of parts) {
  const content = fixVariablesImport(lines.slice(part.from - 1, part.to).join(eol)) +
    (part.to < total ? eol : '');
  fs.writeFileSync(path.join(partsDir, part.file), content);
  console.log(`wrote parts/${part.file} (${part.from}-${part.to}, ${part.to - part.from + 1} lines)`);
}

// --- write facade ------------------------------------------------------------
const header =
  manifest.header ??
  ` Facade: ${originalName} was split into section parts under ./${folderName}/parts/.\n   The @import order below preserves the original cascade order exactly.\n Content parity is verified by scripts/css-splits/verify-css-split.mjs. Do not add rules here.`;

const facadeLines = [
  '/*',
  ...header.split(/\r?\n/).map((l) => ` * ${l}`),
  ' */',
  ...parts.map((p) => `@import './${folderName}/parts/${p.file}';`),
  '',
];
fs.writeFileSync(originalPath, facadeLines.join(eol));
console.log(`rewrote ${manifest.original} as facade importing ${parts.length} parts`);
console.log(`snapshot saved at ${manifest.original}.pre-split.bak`);
