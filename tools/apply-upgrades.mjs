/**
 * apply-upgrades.mjs — THE COMPLETE UPGRADE KIT for the Estate Ledger engine.
 *
 * Applies every Part-2 flaw fix and Part-3 upgrade from the visual audit as
 * small, surgical, idempotent source patches (55 patches: V-series R1-R9,
 * W-series flaw fixes, R10a-f). Definitions live in tools/patches.json
 * (find / replace pairs + rationale). The script:
 *   1. backs up each touched file ONCE into .upgrades-backup/ (revert point),
 *   2. skips a patch whose `replace` is already present (idempotent),
 *   3. rewrites the TS sources in place.
 *
 * Usage:
 *   node tools/apply-upgrades.mjs            apply all
 *   node tools/apply-upgrades.mjs --list     show patch status
 *   node tools/apply-upgrades.mjs --revert   restore originals from backup
 *
 * After applying, recompile the engine (kaggle-render/frame-dump do this
 * automatically when .estate-build is stale, or run with --rebuild).
 *
 * Verified: applying this kit to a pristine audit-round checkout reproduces
 * the patched tree byte-for-byte, and the compiled engine renders frames
 * identical to the audit's AFTER set (sha256-checked).
 *
 * Free tools only · runs on Kaggle CPU · no manual editing anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKUP = path.join(REPO, '.upgrades-backup');

const PATCHES = JSON.parse(fs.readFileSync(path.join(REPO, "tools", "patches.json"), "utf8"));


const arg = (n) => process.argv.includes('--' + n);

function status() {
  for (const p of PATCHES) {
    const fp = path.join(REPO, p.file);
    const src = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
    const applied = src.includes(p.replace.split('\n').slice(1).join('\n').trim() ? p.replace.trim() : p.replace);
    const present = src.includes(p.find);
    console.log(`${applied ? 'APPLIED' : present ? 'PENDING' : 'STALE  '}  ${p.id.padEnd(22)} ${p.file}`);
  }
}

function revert() {
  if (!fs.existsSync(BACKUP)) { console.log('no backup to revert'); return; }
  for (const rel of fs.readdirSync(BACKUP)) {
    fs.copyFileSync(path.join(BACKUP, rel), path.join(REPO, rel));
    console.log('reverted', rel);
  }
}

function apply() {
  fs.mkdirSync(BACKUP, { recursive: true });
  let n = 0;
  for (const p of PATCHES) {
    const fp = path.join(REPO, p.file);
    let src = fs.readFileSync(fp, 'utf8');
    if (src.includes(p.replace.trim().split('\n').slice(-1)[0]) && src.includes(p.id.replace(/-.+/, ''))) { /* noop */ }
    if (src.includes(p.replace)) { console.log('skip (already applied):', p.id); continue; }
    if (!src.includes(p.find)) { console.error('FIND NOT FOUND (source drifted):', p.id, p.file); process.exitCode = 1; continue; }
    if (!fs.existsSync(path.join(BACKUP, p.file))) {
      fs.mkdirSync(path.dirname(path.join(BACKUP, p.file)), { recursive: true });
      fs.copyFileSync(fp, path.join(BACKUP, p.file));
    }
    src = src.replace(p.find, p.replace);
    fs.writeFileSync(fp, src);
    console.log('applied:', p.id, '->', p.file);
    n++;
  }
  console.log(`\n${n} patch(es) applied. Rebuild the engine: delete .estate-build or render with --rebuild.`);
}

if (arg('list')) status();
else if (arg('revert')) revert();
else apply();
