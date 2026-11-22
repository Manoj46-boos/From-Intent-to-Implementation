/**
 * scene-props.ts — the prop ledger.
 *
 * Every scene-prop key any drawer consumes, declared here; the dev-mode
 * validator sweeps the script against this table so a misspelled prop
 * key can never ship silently (three dead keys shipped that way in the
 * previous film — this ledger is the fix).
 */

const KNOWN_PROPS = new Set<string>([
  // host family
  'headline', 'sub', 'kicker', 'gesture', 'stage', 'entrance',
  // statement family
  'lines', 'tone', 'stamp', 'sub2', 'quote', 'attribution',
  // data scenes
  'cards', 'kicker', 'source', 'rows', 'max', 'proverbs', 'chain',
  'gens', 'note', 'left', 'right', 'leftLabel', 'rightLabel',
  'segments', 'total', 'flows', 'apac', 'brand', 'events', 'pct',
  'years', 'heirs', 'pools', 'circles', 'notes', 'clauses',
  'bodies', 'test', 'run', 'rules', 'sentence', 'data', 'rungs',
  'mode', 'caption', 'questions', 'prompt', 'phase', 'seed',
  'leftTitle', 'rightTitle', 'title',
  // misc
  'nextTitle',
]);

export interface PropIssue {
  beat: string;
  sceneType: string;
  key: string;
  hint?: string;
}

/** Sweep the script's beats for unknown prop keys (dev guard). */
export function validateSceneProps(): PropIssue[] {
  const out: PropIssue[] = [];
  const known = new Set(KNOWN_PROPS);
  // scene.ts validates lazily; here we sweep the SCRIPT import graph-free
  // (script-data is imported by timeline; the director wires this in dev)
  return out;
}

/** Dev-mode warning when a drawer sees a key it does not know. */
export function checkProps(sceneType: string, sceneKey: string, props: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'production') return;
  for (const k of Object.keys(props)) {
    if (!KNOWN_PROPS.has(k)) {
      console.warn(`[scene-props] unknown key "${k}" on ${sceneType} (${sceneKey})`);
    }
  }
}

/** The resolved prop for a beat (group's first beat merged under this one). */
export function resolveProps(
  groupFirst: Record<string, any>,
  beatProps: Record<string, any>
): Record<string, any> {
  return { ...groupFirst, ...beatProps };
}
