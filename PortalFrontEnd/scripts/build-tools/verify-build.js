/**
 * Build Integrity Verification Script
 * ====================================
 * Runs after `vite build` to verify that critical API payload keys are
 * present in the built JavaScript output.  If a key is missing, the build
 * fails — this prevents silently deploying stale code that drops financial
 * reconciliation data.
 *
 * Usage:  node scripts/build-tools/verify-build.js
 * Exit 0 = all checks pass; Exit 1 = one or more checks failed.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const DIST_DIR = resolve(import.meta.dirname, '..', '..', '..', 'Website_Portal', 'frontend_dist', 'assets');

/**
 * Keys that MUST appear (as string literals) somewhere in the built output.
 * These are JSON payload keys — they survive minification.
 */
const REQUIRED_PAYLOAD_KEYS = [
  // Cashier close-session payload (all three reconciliation modes)
  'actual_cash',
  'actual_momo',
  'actual_bank',
  // Summary shape
  'opening_float',
  'total_momo_collected',
  'total_bank_collected',
];

/**
 * Keys that MUST NOT appear (cleanup evidence — verify dead code was removed).
 */
const FORBIDDEN_KEYS = [
  'validate_reconciliation',    // Deleted dead method — must not exist in fresh build
];

/**
 * Keys expected in the NEXT frontend release (Phase 3+).
 * Run `node scripts/build-tools/verify-build.js --next` to check these too.
 */
const NEXT_RELEASE_KEYS = [
  'reconciled_modes',
  'momo_variance_tolerance',
  'bank_variance_tolerance',
];

// ---

let exitCode = 0;
const checkNext = process.argv.includes('--next');

const files = readdirSync(DIST_DIR).filter(f => f.endsWith('.js'));
const combined = files.map(f => readFileSync(join(DIST_DIR, f), 'utf-8')).join('\n');

console.log(`🔍 Scanning ${files.length} JS chunks (${(combined.length / 1024).toFixed(1)} KB total)...\n`);

for (const key of REQUIRED_PAYLOAD_KEYS) {
  if (combined.includes(key)) {
    console.log(`  ✅  "${key}" — present`);
  } else {
    console.error(`  ❌  "${key}" — MISSING from build output`);
    exitCode = 1;
  }
}

for (const key of FORBIDDEN_KEYS) {
  if (combined.includes(key)) {
    console.error(`  ❌  "${key}" — STILL PRESENT (should have been removed)`);
    exitCode = 1;
  } else {
    console.log(`  ✅  "${key}" — absent (confirmed removed)`);
  }
}

if (checkNext) {
  console.log('\n--- Next-release checks (--next) ---\n');
  for (const key of NEXT_RELEASE_KEYS) {
    if (combined.includes(key)) {
      console.log(`  ✅  "${key}" — present (ready for next release)`);
    } else {
      console.warn(`  ⚠️  "${key}" — not yet in build (expected in next frontend release)`);
      // WARNING only — does not fail the build for forward-looking keys.
    }
  }
}

console.log(exitCode === 0 ? '\n✅ All build integrity checks passed.' : '\n❌ Build integrity checks FAILED.');
process.exit(exitCode);