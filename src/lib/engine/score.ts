/**
 * score.ts — THE ESTATE SUITE.
 *
 * The new film's original score. Where the old film ran a 92 BPM
 * shaker-and-piano groove, this film scores like the room it paints:
 * slow, felt, unhurried. 66 BPM. A felt piano, a warm string pad, a
 * sub-bass that only breathes, and a cello line for the case chapters.
 * No drums — the silence between notes is the luxury signal.
 *
 * All synthesis data; royalty-free by construction; deterministic.
 */

export const SR_BGM = 24000;
export const BPM = 66;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const LOOP_BARS = 8;
export const LOOP_DUR = BAR * LOOP_BARS;           // ≈ 29.1s
export const LOOP_LEN = Math.round(LOOP_DUR * SR_BGM);

// (U1 / SD-1 — THE RENDERED-EVIDENCE REVIEW) THE LOOP IS RATE-AWARE.
// The composed 66 BPM suite tiles every 29.09 s ONLY when the loop array,
// the reverb delays and the tiling index all derive from ONE rate. The
// shipped mix rendered the beds at SR_BGM (24 kHz) but consumed them at
// the 48 kHz mix clock — the loop played at double speed and an octave
// up (measured autocorrelation period 14.55 s on the delivered film).
// Every consumer now derives its loop length from loopLenAt(rate).
export function loopLenAt(sr: number): number {
  return Math.round(LOOP_DUR * sr);
}

export function midiOf(note: string): number {
  const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(note);
  if (!m) return 60;
  let v = NAMES[m[1]];
  if (m[2] === '#') v += 1;
  if (m[2] === 'b') v -= 1;
  return v + (parseInt(m[3], 10) + 1) * 12;
}

/** Estate chord voicings — extended, low-rooted, warm. */
export const CHORDS: Record<string, { root: string; notes: string[] }> = {
  Am9:   { root: 'A1', notes: ['A2', 'C3', 'G3', 'B3', 'E4'] },
  Fmaj7: { root: 'F1', notes: ['F2', 'A2', 'C3', 'E3', 'A3'] },
  Cadd9: { root: 'C2', notes: ['C3', 'G3', 'E4', 'D4', 'G4'] },
  G6:    { root: 'G1', notes: ['G2', 'B2', 'D3', 'E3', 'B3'] },
  Em7:   { root: 'E2', notes: ['E2', 'G3', 'B3', 'D4'] },
  Dm9:   { root: 'D2', notes: ['D3', 'F3', 'C4', 'E4', 'A4'] },
  Am6:   { root: 'A1', notes: ['A2', 'C3', 'E3', 'F#3'] },
  F6:    { root: 'F2', notes: ['F2', 'A3', 'C4', 'D4'] },
  Csus2: { root: 'C2', notes: ['C3', 'D3', 'G3', 'G4'] },
  Em9:   { root: 'E1', notes: ['E2', 'B2', 'D3', 'F#3', 'G3'] },
};

export type Mood = 'still' | 'recount' | 'ledger' | 'casefile' | 'counsel' | 'endure' | 'resolve';

/** Progressions — the estate's harmonic journeys. */
export const PROGRESSIONS: Record<Mood, string[]> = {
  // the cold open — the reunion, unresolved
  still:    ['Am9', 'Fmaj7', 'Cadd9', 'Em7'],
  // the data chapters — the ledger's patient arithmetic
  recount:  ['Cadd9', 'G6', 'Am9', 'Fmaj7'],
  ledger:   ['Dm9', 'G6', 'Cadd9', 'Am9'],
  // the case files — minor, tense, then the turn
  casefile: ['Am9', 'Em7', 'F6', 'Em9'],
  // the operating system — the builder's resolve
  counsel:  ['Cadd9', 'Am9', 'Csus2', 'Fmaj7'],
  // preparing heirs — the warm turn
  endure:   ['Fmaj7', 'Cadd9', 'Dm9', 'Cadd9'],
  // the close — resolution with one unresolved color
  resolve:  ['Am6', 'Fmaj7', 'Cadd9', 'Csus2'],
};

export const MOODS: Mood[] = ['still', 'recount', 'ledger', 'casefile', 'counsel', 'endure', 'resolve'];

/** Chapter → mood map (9 chapters). */
export const CHAPTER_MOODS: Mood[] = [
  'still',      // ch0 the reunion
  'recount',    // ch1 the broken statistic
  'ledger',     // ch2 the 2026 data
  'casefile',   // ch3 case files
  'ledger',     // ch4 the exception
  'counsel',    // ch5 the operating system
  'endure',     // ch6 preparing heirs
  'still',      // ch7 the case against
  'resolve',    // ch8 the audit + close
];

export function gainFor(mood: Mood, vol: number): number {
  return {
    still: 0.62, recount: 0.78, ledger: 0.8, casefile: 0.72,
    counsel: 0.85, endure: 0.88, resolve: 0.86,
  }[mood] * vol;
}

export type VoiceName = 'felt' | 'pad' | 'sub' | 'cello';

export interface ScoreNote {
  voice: VoiceName;
  midi: number;
  /** start, ms into the loop */
  t: number;
  /** duration, ms */
  d: number;
  /** gain 0..1 */
  g: number;
}

const DUR4 = BAR * 1000;

/**
 * moodScore — the loop's note data. Structure per 8-bar loop:
 *   bars 1-2: the pad lays the chord, the felt piano arpeggiates high
 *   bars 3-4: the piano takes the melody figure, the sub enters
 *   bars 5-6: the cello answers (case/counsel moods), piano softens
 *   bars 7-8: the pad swells once, everything thins to the pickup
 */
export function moodScore(mood: Mood, variant: number): ScoreNote[] {
  const prog = PROGRESSIONS[mood];
  const notes: ScoreNote[] = [];
  const eighth = BEAT * 0.5;
  const arpeggioShapes = [
    [0, 2, 3, 4, 3, 2],          // the patient up-down
    [0, 3, 2, 4, 2, 3],          // the slow turn
    [0, 1, 2, 3, 4, 3],          // the rising answer
    [4, 3, 2, 1, 2, 3],          // the falling thought
  ][variant % 4];

  for (let bar = 0; bar < LOOP_BARS; bar++) {
    const chord = CHORDS[prog[bar % prog.length]];
    const chordMs = bar * DUR4;
    const idx = bar % prog.length;

    // the pad — one whole-bar chord
    for (const n of chord.notes) {
      notes.push({ voice: 'pad', midi: midiOf(n), t: chordMs, d: DUR4 * 0.98, g: 0.16 });
    }
    // the sub — the root, one breath per two bars
    if (bar % 2 === 0) {
      notes.push({ voice: 'sub', midi: midiOf(chord.root), t: chordMs, d: DUR4 * 1.9, g: 0.30 });
    }
    // the felt piano — the arpeggio figure
    const shape = arpeggioShapes;
    for (let s = 0; s < 6; s++) {
      const ni = chord.notes[shape[s] % chord.notes.length];
      const tOff = chordMs + s * (DUR4 / 6) * (bar % 2 === 1 ? 0.92 : 1);
      const octave = s >= 3 && bar % 4 === 3 ? 12 : 0;
      notes.push({
        voice: 'felt',
        midi: midiOf(ni) + octave,
        t: tOff,
        d: eighth * 2.6,
        g: 0.20 + (s === 0 ? 0.06 : 0) + (s === 5 ? 0.03 : 0),
      });
    }
    // the cello — the answering line (case/counsel/endure moods only)
    if ((mood === 'casefile' || mood === 'counsel' || mood === 'endure') && bar % 2 === 1) {
      const line = [chord.notes[1], chord.notes[2], chord.notes[0]];
      line.forEach((n, i) => {
        notes.push({
          voice: 'cello',
          midi: midiOf(n),
          t: chordMs + i * (DUR4 / 3),
          d: DUR4 / 3 * 0.94,
          g: 0.16 + i * 0.02,
        });
      });
    }
    // the resolve mood's final chord bell
    if (mood === 'resolve' && bar === LOOP_BARS - 1) {
      notes.push({ voice: 'felt', midi: midiOf(chord.notes[4] ?? chord.notes[2]), t: chordMs + DUR4 * 0.5, d: BAR * 800, g: 0.24 });
    }
  }
  return notes;
}

export function scaledScore(mood: Mood, variant: number, vol: number): ScoreNote[] {
  return moodScore(mood, variant);
}

// ── The theme (the film's signature 20s theme over the cold open) ───────────
export const THEME_BARS = 8;
export const THEME_DUR = BAR * THEME_BARS;

/**
 * themeScore — the estate theme: the piano states the melody the arps
 * only imply, the cello carries it down, the pad swells under. Played
 * once over the reunion's opening line.
 */
export function themeScore(bars = THEME_BARS): ScoreNote[] {
  const notes: ScoreNote[] = [];
  const prog = PROGRESSIONS.still;
  // the melody — the estate's four-bar phrase, stated then answered
  const phrase: { n: string; t: number; d: number; g: number }[] = [
    { n: 'E4', t: 0.0, d: 1.5, g: 0.26 },
    { n: 'C4', t: 1.5, d: 1.0, g: 0.24 },
    { n: 'A3', t: 2.5, d: 1.5, g: 0.26 },
    { n: 'B3', t: 4.0, d: 1.4, g: 0.22 },
    { n: 'G3', t: 5.5, d: 1.2, g: 0.24 },
    { n: 'A3', t: 6.8, d: 1.6, g: 0.26 },
    { n: 'C4', t: 8.0, d: 1.2, g: 0.25 },
    { n: 'B3', t: 9.2, d: 0.8, g: 0.2 },
    { n: 'A3', t: 10.0, d: 2.2, g: 0.27 },
    { n: 'E4', t: 12.0, d: 1.4, g: 0.25 },
    { n: 'D4', t: 13.4, d: 1.2, g: 0.23 },
    { n: 'C4', t: 14.6, d: 1.8, g: 0.24 },
  ];
  for (const ph of phrase) {
    notes.push({ voice: 'felt', midi: midiOf(ph.n), t: ph.t * BEAT * 1000, d: ph.d * BEAT * 1000 * 0.96, g: ph.g });
  }
  // the pad under, the cello answer in bars 5-8
  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[prog[bar % prog.length]];
    const chordMs = bar * DUR4;
    for (const n of chord.notes) {
      notes.push({ voice: 'pad', midi: midiOf(n), t: chordMs, d: DUR4 * 0.97, g: 0.13 });
    }
    if (bar % 2 === 0) {
      notes.push({ voice: 'sub', midi: midiOf(chord.root), t: chordMs, d: DUR4 * 1.85, g: 0.26 });
    }
    if (bar >= 4) {
      notes.push({ voice: 'cello', midi: midiOf(chord.notes[0]) , t: chordMs, d: DUR4 * 1.4, g: 0.15 });
    }
  }
  return notes;
}

/** The close's final chord — one long Am6→Cadd9 release for the end card. */
export function themeCoda(): ScoreNote[] {
  const out: ScoreNote[] = [];
  const A = CHORDS.Am6;
  const C = CHORDS.Cadd9;
  for (const n of A.notes) {
    out.push({ voice: 'pad', midi: midiOf(n), t: 0, d: BAR * 900, g: 0.13 });
    out.push({ voice: 'felt', midi: midiOf(n) + 12, t: 120, d: BAR * 820, g: 0.14 });
  }
  out.push({ voice: 'sub', midi: midiOf(A.root), t: 0, d: BAR * 1900, g: 0.3 });
  for (const n of C.notes) {
    out.push({ voice: 'felt', midi: midiOf(n), t: BAR * 1000, d: BAR * 2400, g: 0.2 });
    out.push({ voice: 'pad', midi: midiOf(n), t: BAR * 1000, d: BAR * 2200, g: 0.16 });
  }
  out.push({ voice: 'sub', midi: midiOf(C.root), t: BAR * 1000, d: BAR * 2200, g: 0.3 });
  out.push({ voice: 'cello', midi: midiOf('C3'), t: BAR * 1000, d: BAR * 2000, g: 0.17 });
  return out;
}
