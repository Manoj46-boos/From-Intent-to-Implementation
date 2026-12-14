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
  // the reckoning's paradox plate (c4-paradox) — the wired validator
  // surfaced these two real keys on its first script walk (T3)
  'claims', 'synthesis',
  // misc
  'nextTitle',
  // (U-P4) the composition ladder: the statCards template rotation, the
  // host statement register and the act-start ledger gag (P2.2d)
  'template', 'register', 'ledger',
]);

export interface PropIssue {
  beat: string;
  sceneType: string;
  key: string;
  hint?: string;
}

/** Sweep the script's beats for unknown prop keys (dev guard).
 *  (T3) THE LEDGER IS WIRED. The old sweep returned [] unconditionally —
 *  the "prop validator" protected nothing while the header claimed a
 *  full script walk (the audit's honesty-drift class). It now walks the
 *  real SCRIPT: every beat's scene props are checked against the
 *  KNOWN_PROPS ledger, misspelled keys report with their beat + scene. */
export function validateSceneProps(): PropIssue[] {
  const out: PropIssue[] = [];
  const known = new Set(KNOWN_PROPS);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { SCRIPT } = require('./script-data') as {
    SCRIPT: { id: string; title: string; beats: { vo: string; scene: { type: string; sceneKey: string; [k: string]: unknown } }[] }[];
  };
  SCRIPT.forEach((chapter, ci) => {
    chapter.beats.forEach((beat, bi) => {
      const { type, sceneKey, ...props } = beat.scene;
      for (const k of Object.keys(props)) {
        if (!known.has(k)) {
          out.push({
            beat: `${chapter.id}#${bi} (${sceneKey})`,
            sceneType: type,
            key: k,
            hint: `unknown prop key on ${type} — add it to KNOWN_PROPS or fix the spelling (chapter ${ci + 1}, beat ${bi + 1})`,
          });
        }
      }
    });
  });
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
