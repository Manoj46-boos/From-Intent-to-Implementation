/**
 * engine-files.mjs — THE ONE COMPILE LIST (F-40 / TD-1).
 *
 * The engine's file set used to be duplicated in 3+ tools (frame-dump,
 * kaggle-render, sweep-audit, the evidence renderers) — and the copies had
 * already DRIFTED (sweep-audit compiled scenes-cast but missed
 * scene-props/audio; a new engine file silently did not exist for any tool
 * that wasn't updated). Every tool now imports ENGINE_FILES from here: one
 * list, the full engine, no drift. A new engine file is added HERE, once.
 */
import path from 'node:path';

export const ENGINE_FILE_NAMES = [
  'easing', 'theme', 'stage', 'collision', 'composition', 'effects', 'particles',
  'stickman', 'stickman-v3', 'charts', 'textfx', 'scene-context', 'scene-props',
  'score', 'audio', 'timeline', 'script-data', 'scenes-host', 'scenes-data', 'scenes-text',
  'scenes-cast', 'scene-registry', 'director',
];

export function engineFiles(repoDir) {
  return ENGINE_FILE_NAMES.map((f) => path.join(repoDir, 'src', 'lib', 'engine', f + '.ts'));
}

/** The shared tsc invocation — the same compiler contract every tool uses. */
export function tscArgs(repoDir, outDir) {
  return [
    ...engineFiles(repoDir),
    '--outDir', outDir,
    '--module', 'commonjs', '--moduleResolution', 'node',
    '--target', 'es2022', '--skipLibCheck', '--esModuleInterop', '--strict',
  ];
}
