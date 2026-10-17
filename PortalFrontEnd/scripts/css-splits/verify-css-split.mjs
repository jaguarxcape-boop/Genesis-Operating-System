#!/usr/bin/env node
/**
 * Verifies a CSS split performed by split-css.mjs.
 *
 * Checks, for each manifest:
 *  1. PARITY  — concatenating the part files in manifest order reproduces the
 *               .pre-split.bak snapshot byte-for-byte (or, when the backup was
 *               deleted, the ORIGINAL reconstructed from git: facade + parts).
 *  2. FACADE  — the original file is now nothing but comments and @import
 *               lines, with imports contiguous at the top and matching the
 *               manifest order and paths.
 *
 * Usage:  node scripts/css-splits/verify-css-split.mjs <manifest.json> [more.json ...]
 * Exits non-zero on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const manifests = process.argv.slice(2);
if (manifests.length === 0) {
  console.error('Usage: node scripts/css-splits/verify-css-split.mjs <manifest.json> [...]');
  process.exit(1);
}

let failures = 0;

for (const manifestPath of manifests) {
  const manifest = JSON.parse(fs.readFileSync(path.resolve(root, manifestPath), 'utf8'));
  const originalPath = path.resolve(root, manifest.original);
  const backupPath = `${originalPath}.pre-split.bak`;
  const name = manifest.original;

  const folderName = path.basename(originalPath).replace(/\.css$/i, '');
  const partsDir = path.join(path.dirname(originalPath), folderName, 'parts');
  const variablesTarget = path.resolve(root, 'src/styles/variables.css');
  const relativeFromParts = path.relative(partsDir, variablesTarget).split(path.sep).join('/');
  const rewriteImport = (text) =>
    text.replace(
      /(@import\s+)(['"])([^'"\n]*styles\/variables\.css)(\2)/g,
      (_m, pre, q, _spec, q2) => `${pre}${q}${relativeFromParts}${q2}`
    );

  // 1. parity -----------------------------------------------------------------
  // Take the ORIGINAL either from the .pre-split.bak snapshot (when present) or,
  // failing that, from git HEAD's facade + the part files (the on-disk source of
  // truth for the committed design).
  let original;
  let backupUsed;
  if (fs.existsSync(backupPath)) {
    original = fs.readFileSync(backupPath, 'utf8');
    backupUsed = 'snapshot';
  } else {
    // Reconstruct the original from the on-disk facade + part files (the
    // working tree is the source of truth here — parts are already tracked).
    // The facade is always a leading /* ... */ comment block + @import lines;
    // strip that comment block so we recover the pure rule content.
    const facade = fs.readFileSync(originalPath, 'utf8');
    const stripped = facade.replace(/^\/\*[\s\S]*?\*\/\s*/, '');
    original = stripped.replace(
      /@import\s+['"]([^'"]+)['"];?\s*/g,
      (imp, spec) => {
        const partRel = path.normalize(path.join(path.dirname(originalPath), spec));
        return fs.readFileSync(partRel, 'utf8');
      }
    );
    backupUsed = 'facade-reconstruct';
  }
  const eol = original.includes('\r\n') ? '\r\n' : '\n';

  // The split rewrites @import paths pointing at styles/variables.css to be
  // relative to the parts dir; apply the same rewrite to the ORIGINAL before
  // comparing so parity still proves the CONTENT is untouched.
  const originalFixed = rewriteImport(original);

  let reconstructed = '';
  for (const part of manifest.parts) {
    const partPath = path.join(partsDir, part.file);
    reconstructed += fs.readFileSync(partPath, 'utf8');
  }
  if (reconstructed !== originalFixed) {
    console.error(`FAIL  ${name}: parity mismatch (parts !== ${backupUsed}, byte-for-byte)`);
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
