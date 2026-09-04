#!/usr/bin/env node
/**
 * Verifies a CSS split performed by split-css.mjs.
 *
 * Checks, for each manifest:
 *  1. PARITY  — concatenating the part files in manifest order reproduces the
 *               .pre-split.bak snapshot byte-for-byte.
 *  2. FACADE  — the original file is now nothing but comments and @import
 *               lines, with imports contiguous at the top and matching the
 *               manifest order and paths.
 *
 * Usage:  node scripts/verify-css-split.mjs <manifest.json> [more.json ...]
 * Exits non-zero on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const manifests = process.argv.slice(2);
if (manifests.length === 0) {
  console.error('Usage: node scripts/verify-css-split.mjs <manifest.json> [...]');
  process.exit(1);
}

let failures = 0;

for (const manifestPath of manifests) {
  const manifest = JSON.parse(fs.readFileSync(path.resolve(root, manifestPath), 'utf8'));
  const originalPath = path.resolve(root, manifest.original);
  const backupPath = `${originalPath}.pre-split.bak`;
  const name = manifest.original;

  if (!fs.existsSync(backupPath)) {
    console.error(`FAIL  ${name}: no .pre-split.bak snapshot found`);
    failures++;
    continue;
  }

  const backup = fs.readFileSync(backupPath, 'utf8');
  const eol = backup.includes('\r\n') ? '\r\n' : '\n';

  // 1. parity -----------------------------------------------------------------
  // The split rewrites @import paths pointing at styles/variables.css to be
  // relative to the parts dir; apply the same rewrite to the snapshot before
  // comparing so parity still proves the CONTENT is untouched.
  const folderName = path.basename(originalPath).replace(/\.css$/i, '');
  const partsDir = path.join(path.dirname(originalPath), folderName, 'parts');
  const variablesTarget = path.resolve(root, 'src/styles/variables.css');
  const variablesRel = path.relative(partsDir, variablesTarget).split(path.sep).join('/');
  const backupFixed = backup.replace(
    /(@import\s+)(['"])([^'"\n]*styles\/variables\.css)(\2)/g,
    (_m, pre, q, _spec, q2) => `${pre}${q}${variablesRel}${q2}`
  );

  let reconstructed = '';
  for (const part of manifest.parts) {
    const partPath = path.join(partsDir, part.file);
    reconstructed += fs.readFileSync(partPath, 'utf8');
  }
  // parts are written so that their concatenation reproduces the snapshot exactly
  if (reconstructed !== backupFixed) {
    console.error(`FAIL  ${name}: parity mismatch (parts !== snapshot, byte-for-byte)`);
    failures++;
    continue;
  }

  // 2. facade -----------------------------------------------------------------
  const facade = fs.readFileSync(originalPath, 'utf8');
  const facadeLines = facade.split(eol).filter((l) => l.trim() !== '');
  const importLines = facadeLines.filter((l) => l.trim().startsWith('@import'));
  const nonImportLines = facadeLines.filter((l) => !l.trim().startsWith('@import'));
  const badNonImport = nonImportLines.filter(
    (l) => !(l.trim().startsWith('/*') || l.trim().startsWith('*') || l.trim().startsWith('*/'))
  );

  const expectedImports = manifest.parts.map(
    (p) => `@import './${folderName}/parts/${p.file}';`
  );
  const importsOk =
    importLines.length === expectedImports.length &&
    importLines.every((l, i) => l.trim() === expectedImports[i]);

  if (badNonImport.length > 0) {
    console.error(`FAIL  ${name}: facade contains non-comment/non-import lines: ${badNonImport[0].trim()}`);
    failures++;
    continue;
  }
  if (!importsOk) {
    console.error(`FAIL  ${name}: facade @import list does not match manifest order/paths`);
    failures++;
    continue;
  }

  console.log(
    `OK    ${name}: ${manifest.parts.length} parts, ${reconstructed.length} bytes, parity + facade verified`
  );
}

if (failures > 0) {
  console.error(`\n${failures} manifest(s) FAILED`);
  process.exit(1);
}
console.log('\nAll manifests verified.');
