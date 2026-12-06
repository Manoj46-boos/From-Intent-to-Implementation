/**
 * frame-gate.mjs — (U7) THE PRE-UPLOAD FRAME GATE.
 *
 * Runs the full-film sweep through the collision guard and fails when the
 * violation count exceeds the recorded baseline — so a regression like the
 * four Criticals (the ruleCards overprint, the auditCard row collision, the
 * chapter-card double exposure, the wealthRiver chip-on-hero) can never
 * reach a push unnoticed: each of them failed this gate on the pre-fix
 * code.
 *
 * Baseline: 54 sampled-frame violations, all pre-existing classes carried
 * from the audited cut (wiring-right 28, gap-card-1 16, duo-caption 5,
 * endScreen caption-zone 3, gap-1 1, cite-link-1 1). The fixes removed the
 * 20 contrast-1-0 flags and added none.
 *
 * Usage:
 *   node tools/frame-gate.mjs                 # sweep 4000ms, guard on
 *   BASELINE=54 node tools/frame-gate.mjs     # explicit baseline
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = Number(process.env.BASELINE ?? 54);
const STEP = process.env.SWEEP_STEP ?? 4000;

// compile fresh — the gate must judge the current source
if (!fs.existsSync(path.join(REPO, '.estate-build', 'director.js'))) {
  const r = spawnSync('node', ['tools/frame-dump.mjs', '--rebuild', '--at', '42000', '--out', '/tmp/gate-probe.png'], {
    stdio: 'inherit', cwd: REPO,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const r = spawnSync('node', ['tools/frame-dump.mjs', '--sweep', String(STEP), '--out-dir', '/tmp/gate-sweep', '--guard'], {
  encoding: 'utf8',
  maxBuffer: 1 << 28,
});
const log = (r.stderr ?? '') + (r.stdout ?? '');
const violations = [...log.matchAll(/GUARD VIOLATION/g)].length;
const kinds = {};
for (const m of log.matchAll(/GUARD VIOLATION @ \d+ms\s+(\S+)\s+(\S+)/g)) {
  const kind = `${m[1]}`;
  kinds[kind] = (kinds[kind] ?? 0) + 1;
}
console.log(`frame-gate: ${violations} guard violations across the sweep (baseline ${BASELINE})`);
for (const [k, v] of Object.entries(kinds).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${v}\t${k}`);
}
if (violations > BASELINE) {
  console.error(`frame-gate FAIL — ${violations} > baseline ${BASELINE}. Fix the regression before pushing.`);
  process.exit(1);
}
console.log('frame-gate PASS');
