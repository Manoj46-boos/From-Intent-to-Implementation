/**
 * script-data.ts — THE SCRIPT.
 *
 * "Family Governance & Succession — The Soft Side of Wealth" (a standalone
 * film — no episode numbering in the packaging or on screen).
 * Every beat carries the verbatim narration and the scene it paints.
 * Chapter structure mirrors the script's retention architecture: the
 * cold open plants three loops, Act I retires the 70% statistic, Act II
 * brings the verified 2026 data, Acts III-IV are the case files, Act V
 * is the operating system, Act VI the heirs, Act VII the steelman, and
 * the close lands the five-question audit — the save artifact.
 */

export interface BeatSpec {
  /** narration, verbatim */
  vo: string;
  /** ms of silence after this beat */
  pauseAfter?: number;
  /** scene props; sceneKey groups consecutive beats into one continuous scene */
  scene: { type: string; sceneKey: string; [k: string]: unknown };
  /** vocal direction: calm/urgent/reveal shift the read */
  voStyle?: 'calm' | 'neutral' | 'urgent' | 'reveal' | 'quote';
  /** duck the bed to a breath before this beat's payoff */
  dropOut?: boolean;
}

export interface ChapterSpec {
  id: string;
  title: string;
  beats: BeatSpec[];
}

const P = (type: string, sceneKey: string, props: Record<string, unknown> = {}) => ({
  type,
  sceneKey,
  ...props,
});

export const AUDIT_QUESTIONS: { q: string; kicker: string }[] = [
  // (U-P5) THE COPY FITS THE FLOOR. The questions were 60-100 characters
  // — the card could only render them at 24-30px, under the film's own
  // type law, and the fit loop silently dropped third lines. The copy is
  // cut to the one-line law (the report's example line kept): the type
  // floor holds at 32px and the question still says what it said.
  { kicker: 'DECISION RIGHTS', q: 'Can you name one accountable owner per decision?' },
  { kicker: 'THE MONDAY TEST', q: 'Does a written document say what happens Monday?' },
  { kicker: 'REAL REPS', q: 'When did the heirs last control real money?' },
  { kicker: 'THE SENTENCE', q: 'Can every owner finish \u201cthis capital exists to\u2026\u201d?' },
  { kicker: 'THE EXIT', q: 'Is the exit written down \u2014 with the right to leave?' },
];

/**
 * (UPG-10c / TITLE DISCIPLINE) THE PACKAGING TITLE. The niche's data says
 * number-led titles out-pull concept titles in this band — the film ships
 * as the report's own example, with the concept title as the subtitle.
 * The kaggle-render metadata (and any packaging copy) reads this constant;
 * the film is a STANDALONE video — no series/episode numbering in the
 * packaging, the cards or the end screen.
 */
export const FILM_TITLE = 'The 50% Ring That Saved Herm\u00e8s \u2014 Family Governance & Succession';

export const SCRIPT: ChapterSpec[] = [
  // ────────────────────────────────────────────────────────────────────────────
  // THE COLD OPEN — the reunion. Cinematic, no thesis yet. The estate
  // theme plays over the portraits; the fortune visibly dims beat by beat.
  {
    id: 'ch0',
    title: 'The reunion',
    beats: [
      // (U9) THE FIRST 30 SECONDS ARE HARDENED. The cold open used to
      // spend its first ~8s on portrait frames before the first number
      // landed — the benchmarks put the highest-leverage acquisition
      // number at >75% of viewers alive at 0:30, and the film opened on
      // a wall. The '100M → DILUTED' beat now OPENS the film (the number
      // lands inside the first 6s) and the reunion context follows it;
      // beat 0's pause trims to 120ms so the contract line arrives a
      // step earlier.
      {
        // (U5 / F-06) THE HOOK'S FIRST HARD CUT LANDS ~9s. The old cold open
        // held one 21s dim-wall shot before the beat boundary — the report's
        // retention pass: "first hard cut by ~9s; retire the ghost-portrait
        // wall as the opening state". Beat 0a carries ONLY the fortune line
        // (the $100M payload lands inside its own shot), and beat 0b — a
        // separate sceneKey, so computeGroups cannot merge them — cuts HARD
        // to the cause line at the sentence boundary. Both beats keep the
        // dim phase (the fortune card + the demoted salon), so the cut is a
        // camera re-stage, not a register change.
        vo: 'Ninety-six years earlier, the Commodore had died leaving roughly one hundred million dollars \u2014 the largest private fortune in America.',
        pauseAfter: 120,
        voStyle: 'reveal',
        scene: P('portraitWall', 'c0-reunion', { phase: 'dim', seed: 2 }),
      },
      {
        vo: 'No crash did this. No revolution. No single catastrophic trade. What did it was four generations of excellent lawyers, mediocre decisions, and conversations that never happened.',
        pauseAfter: 120,
        voStyle: 'reveal',
        scene: P('portraitWall', 'c0-cause', { phase: 'dim', seed: 5 }),
      },
      {
        vo: 'In 1973, one hundred and twenty descendants of Cornelius Vanderbilt gathered at Vanderbilt University for a family reunion. The family\u2019s own historian recorded what came next: among all one hundred and twenty of them, there was not a single millionaire.',
        pauseAfter: 900,
        voStyle: 'reveal',
        scene: P('portraitWall', 'c0-reunion', { phase: 'gather', seed: 1 }),
      },
      {
        vo: 'This video is about those conversations \u2014 the governance of families, the unglamorous paperwork that decides whether a fortune is an inheritance or a family fight.',
        pauseAfter: 500,
        voStyle: 'calm',
        scene: P('host', 'c0-host-a', {
          headline: 'The conversations\nthat never happened.',
          sub: 'The governance of families \u2014 and the paperwork that decides whether a fortune is an inheritance or a family fight.',
          kicker: 'FAMILY GOVERNANCE & SUCCESSION',
          gesture: 'counsel',
        }),
      },
      {
        vo: 'And two warnings before we start. First: the most famous statistic in this entire field does not survive scrutiny. Second: later, a family that did the exact opposite \u2014 and won anyway.',
        pauseAfter: 400,
        voStyle: 'calm',
        scene: P('host', 'c0-host-b', {
          tokens: ['I', 'II'], // (SB-2/U9) the two warnings become two gold tokens on the desk
          headline: 'Two warnings.',
          sub: 'A broken statistic. A family that won by breaking the rules.',
          kicker: 'FAMILY GOVERNANCE & SUCCESSION',
          gesture: 'weigh',
        }),
      },
      {
        vo: 'Let\u2019s start with the number everyone quotes.',
        pauseAfter: 400,
        scene: P('bigText', 'c0-pivot', { lines: ['The number', 'everyone quotes.'], tone: 'gold', stamp: false }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT I — the broken statistic.
  {
    id: 'ch1',
    title: 'The statistic everyone quotes',
    beats: [
      {
        vo: 'Every culture has a version of the proverb. In English: shirtsleeves to shirtsleeves in three generations. In Chinese: wealth never passes three generations. In Portuguese: rich father, noble son, poor grandson. When a folk saying exists in every language, it usually points at something real. The question is whether the number attached to it is real.',
        pauseAfter: 500,
        voStyle: 'calm',
        scene: P('proverbRow', 'c1-proverbs', {
          proverbs: [
            { text: 'Shirtsleeves to shirtsleeves in three generations.', lang: 'ENGLISH' },
            { text: '\u5bcc\u4e0d\u8fc7\u4e09\u4ee3', lang: '\u4e2d\u6587' },
            { text: 'Pai rico, filho nobre, neto pobre.', lang: 'PORTUGU\u00caS' },
          ],
        }),
      },
      {
        vo: 'Here is the number. Seventy percent of wealthy families lose their wealth by the second generation. Ninety percent by the third. It comes from the Williams Group \u2014 a twenty-year study of roughly three thousand two hundred and fifty affluent families, published in the book Preparing Heirs in 2003. It is quoted by banks, law firms, and consultants in every financial capital on earth. It is the load-bearing statistic of the entire family-governance industry.',
        pauseAfter: 650,
        scene: P('statCards', 'c1-claim', {
          cards: [
            { big: '70%', label: 'lose the wealth by the 2nd generation', tone: 'fail' },
            { big: '90%', label: 'by the 3rd', tone: 'fail' },
          ],
          template: 'A', // (U-P4) ladder: hero + reach
          kicker: 'THE CLAIM',
          source: 'Williams Group \u00b7 Preparing Heirs (2003) \u00b7 ~3,250 families, 20 years',
        }),
      },
      {
        vo: 'And when an industry quotes one number for twenty years, someone should eventually check the footnote. In 2022, someone did.',
        pauseAfter: 800,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('host', 'c1-host', {
          ledger: true, // (P2.2d) the act-start gag: the Principal slams the ledger open
          headline: 'Someone checked\nthe footnote.',
          sub: 'Twenty years of quotation. One paper, 2022.',
          kicker: 'ACT I',
          gesture: 'weigh',
        }),
      },
      {
        vo: 'Doctor James Grubman \u2014 a psychologist who advises ultra-wealthy families \u2014 traced every citation of the seventy percent claim back to its origin, in the International Family Offices Journal. The trail ends at a 1987 study by John Ward: two hundred manufacturing companies, in one American state \u2014 Illinois. Ward found that roughly thirty percent survived the transition to the next generation. Subtract thirty from one hundred, and you get the most quoted number in wealth management.',
        pauseAfter: 500,
        voStyle: 'calm',
        scene: P('citeCollapse', 'c1-collapse', {
          chain: [
            { label: 'Banks \u00b7 law firms \u00b7 consultants', sub: 'every financial capital' },
            { label: 'Preparing Heirs (2003)', sub: 'Williams Group \u00b7 20-year study' },
            { label: 'Ward (1987)', sub: '200 manufacturers \u00b7 one state: Illinois \u00b7 30% survived' },
          ],
        }),
      },
      {
        vo: 'That\u2019s the footnote. A study of Midwestern manufacturers, generalized to every wealthy family on earth \u2014 a generalization that was never validated, repeated until it became folklore.',
        pauseAfter: 550,
        voStyle: 'reveal',
        dropOut: true, // (U6) silence on every payoff beat
        scene: P('stampCard', 'c1-stamp', { stamp: 'RETIRE IT', sub: 'a footnote about Illinois manufacturers' }),
      },
      {
        vo: 'And there\u2019s a second problem: arithmetic. One fortune, three children, nine grandchildren. Even with flawless investing, wealth per descendant falls by two-thirds in a single generation. Add philanthropy \u2014 which this industry\u2019s own framing counts as wealth lost \u2014 and the fortune disappeared starts to look less like a curse and more like a spreadsheet. A 2011 study in Family Business Review made the point rigorously: track families instead of companies, and the picture changes. The original business dies; the family builds another one. Ward\u2019s method counted that as failure. You and I might call it entrepreneurship.',
        pauseAfter: 450,
        scene: P('treeCollapse', 'c1-tree', {
          gens: [
            { count: 1, label: 'the founder', tone: 'gold' },
            { count: 3, label: 'the children', tone: 'steel' },
            { count: 9, label: 'the grandchildren', tone: 'steel' },
          ],
          note: 'wealth per descendant falls by two-thirds each generation \u2014 even with flawless investing',
        }),
      },
      {
        vo: 'So: retire the seventy. But keep the anatomy \u2014 because this is where it gets interesting.',
        pauseAfter: 400,
        scene: P('host', 'c1-host2', {
          register: 'statement', // (U-P4) one lectern per act becomes a full-frame statement
          headline: 'Retire the seventy.\nKeep the anatomy.',
          sub: 'The number dies. The failure pattern does not.',
          kicker: 'ACT I',
          gesture: 'pointR',
        }),
      },
      {
        vo: 'When Williams and Preisser asked why transfers failed, the answers were strikingly consistent. Sixty percent: breakdown of trust and communication inside the family. Twenty-five percent: heirs who were never prepared. Most of the remainder: no shared purpose for the money. And the technical failures \u2014 the tax, the legal structuring, the things families pay professionals the most to worry about \u2014 under five percent. Their sample, their definitions; treat it as direction, not physics. But the direction is now confirmed, independently, by every major survey of 2026.',
        pauseAfter: 300,
        scene: P('failureBars', 'c1-bars', {
          rows: [
            { label: 'Breakdown of trust & communication', value: 60, tone: 'fail' },
            { label: 'Heirs never prepared', value: 25, tone: 'fail' },
            { label: 'No shared purpose for the money', value: 10, tone: 'steel' },
            { label: 'Technical failures \u2014 tax, legal, structuring', value: 5, tone: 'gold' },
          ],
          max: 60,
          source: 'Williams & Preisser \u00b7 their sample, their definitions \u2014 direction, not physics',
        }),
      },
      {
        vo: 'And those surveys are the part that should actually worry you.',
        pauseAfter: 600,
        scene: P('bigText', 'c1-pivot', { lines: ['The surveys', 'should worry you.'], tone: 'gold' }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT II — what the 2026 data actually shows.
  {
    id: 'ch2',
    title: 'What the 2026 data shows',
    beats: [
      {
        vo: 'Citi\u2019s 2026 Global Family Office Report surveyed three hundred and fifty-one family offices worldwide. About one-third expect a leadership transition within five years. Only seventeen percent describe their family as well prepared for it.',
        pauseAfter: 450,
        scene: P('statCards', 'c2-citi', {
          cards: [
            { big: '1/3', label: 'expect a leadership transition within 5 years', tone: 'steel' },
            { big: '17%', label: 'call their family well prepared', tone: 'fail' },
          ],
          template: 'B', // (U-P4) ladder: split-pair + gap tag (1/3 vs 17%)
          kicker: 'CITI \u00b7 2026 GLOBAL FAMILY OFFICE REPORT',
          source: 'Citi Wealth, 2026 Global Family Office Report (n=351)',
        }),
      },
      {
        vo: 'One in three see the handover coming. Fewer than one in five think they\u2019re ready. That gap is this entire video.',
        pauseAfter: 500,
        voStyle: 'reveal',
        // (VFX-REVIEW FIX-Q / F-16 / U-7) THE COMPOSITION LADDER GAINS ITS
        dropOut: true, // (U6) silence on every payoff beat
        // THIRD HERO FAMILY. Acts I\u2013II leaned on one ivory-plate-plus-
        // giant-numeral template for ~40% of data time \u2014 statCards at
        // 283s handed straight to gapBars at 301s, the same composition
        // twice back-to-back (the report's measured tell). This beat was
        // that second plate; it now stages the h51 vault ring \u2014 the
        // gauge the film already owns \u2014 completing to exactly one
        // third while the VO says "one in three", with the counter-stat
        // on the term chip and the beat's own source docked. Same VO,
        // same duration (the word clock rebuilds the timeline), one more
        // register in the rotation.
        scene: P('h51Lock', 'c2-gap-ring', {
          pct: 33,
          cap: 'SEE THE HANDOVER COMING',
          chip: 'FEWER THAN 1 IN 5 FEEL READY',
          syncNumeral: true,
          source: 'Citi Wealth, 2026 Global Family Office Report (n=351)',
        }),
      },
      {
        vo: 'UBS\u2019s 2026 report \u2014 three hundred and seven family offices, average net worth two-point-seven billion dollars \u2014 found that these are not amateur operations. Sixty percent run investment committees. Sixty-eight percent have formal performance measurement. Institutional-grade portfolios. And then: only thirty-five percent have a defined succession plan for the office itself. Only twenty-seven percent have any structured process to educate and prepare their heirs. Fewer than half have board-level governance.',
        pauseAfter: 500,
        scene: P('contrastColumns', 'c2-contrast', {
          left: { title: 'Investment operations', rows: [['Investment committees', 60], ['Formal performance measurement', 68]], tone: 'endure' },
          right: { title: 'Family governance', rows: [['Defined succession plan', 35], ['Structured next-gen education', 27], ['Board-level governance', 48]], tone: 'fail' },
          source: 'UBS Global Family Office Report 2026 (n=307, avg. net worth $2.7B)',
        }),
      },
      {
        vo: 'Read that again. Families running nine- and ten-figure portfolios with institutional discipline are handing them over with family-grade improvisation. The rigor stops at the balance sheet.',
        pauseAfter: 450,
        voStyle: 'reveal',
        scene: P('host', 'c2-host', {
          ledger: true, // (P2.2d) the act-start gag
          headline: 'The rigor stops\nat the balance sheet.',
          sub: 'Institutional discipline. Family-grade improvisation.',
          kicker: 'ACT II',
          gesture: 'weigh',
        }),
      },
      {
        vo: 'And the heirs themselves? UBS and Agreus\u2019s governance study, published in February \u2014 one hundred and six families, average net worth two-point-four billion \u2014 asked the blunt question: is the next generation ready? Nine percent said highly prepared. Twenty-five percent said unprepared. Nearly half said somewhat \u2014 which in succession, as in surgery, is not a category you want to be in.',
        pauseAfter: 450,
        scene: P('readinessSplit', 'c2-split', {
          segments: [
            { value: 9, label: 'highly prepared', tone: 'endure' },
            { value: 14, label: 'prepared', tone: 'endure' },
            { value: 45, label: 'somewhat', tone: 'gold' },
            { value: 25, label: 'unprepared', tone: 'fail' },
            { value: 7, label: 'unsure', tone: 'steel' },
          ],
          source: 'UBS \u00d7 Agreus, Family Enterprise Governance Report, Feb 2026 (n=106, avg. $2.4B)',
        }),
      },
      {
        vo: 'One honest caveat before we go further \u2014 because this channel shows you the whole board. These are surveys. Self-reported. And the families that adopt governance are probably the families that already talk to each other. Correlation, not causation. Hold that thought; it comes back at the end, and it matters.',
        pauseAfter: 400,
        voStyle: 'calm',
        scene: P('host', 'c2-host2', {
          register: 'statement', // (U-P4) one lectern per act becomes a full-frame statement
          headline: 'One honest caveat.',
          sub: 'Surveys. Self-reported. Correlation, not causation.',
          kicker: 'THE WHOLE BOARD',
          gesture: 'leanIn',
        }),
      },
      {
        vo: 'Now the scale. Cerulli projects one hundred and twenty-four trillion dollars will change hands in the United States alone through 2048 \u2014 a hundred and five trillion to heirs, eighteen trillion to charity. In Asia-Pacific, an estimated five-point-eight trillion moves by 2030. This is the largest peaceful transfer of private capital in history \u2014 and the survey data says most of the receiving end has never run a budget.',
        pauseAfter: 450,
        scene: P('wealthRiver', 'c2-river', {
          total: 124,
          flows: [
            { value: 105, label: 'to heirs', tone: 'gold' },
            { value: 18, label: 'to philanthropy', tone: 'steel' },
          ],
          apac: 5.8,
          source: 'Cerulli Associates, Dec 2024 \u00b7 APAC: est. $5.8T by 2030',
        }),
      },
      {
        vo: 'Asia is where the gap between intention and action is widest \u2014 and most honest about itself. Sun Life\u2019s October 2026 survey of Asian family businesses found seventy-eight percent of owners say the next generation is willing to take over. Only twenty-six percent have a fully developed succession plan.',
        pauseAfter: 400,
        dropOut: true, // (U6) silence on every payoff beat
        scene: P('gapBars', 'c2-asia', { left: 78, right: 26, leftLabel: 'say next gen is willing', rightLabel: 'have a full plan', kicker: 'SUN LIFE ASIA \u00b7 OCT 2026' }),
      },
      {
        vo: 'Willingness is not the constraint. Paperwork is. And the cultural layer is real: in much of Asia, raising succession means asking a father to schedule his own irrelevance \u2014 filial piety makes the conversation feel like disrespect, so it waits for a health scare to force it. In the West the taboo is subtler, and the outcome is identical: the founder\u2019s identity is the company, so the conversation keeps getting deferred to a healthier quarter.',
        pauseAfter: 400,
        scene: P('duoCounsel', 'c2-duo', {
          mode: 'defer',
          caption: 'The conversation keeps getting deferred \u2014 East and West.',
        }),
      },
      {
        vo: 'And if you think this is an emerging-markets problem \u2014 Lombard Odier and HEC Paris studied French family businesses this year. Only fourteen to twenty percent actually pass within the family, against more than fifty percent in Germany and sixty in Italy. Same continent. Same tax consultants. Radically different outcomes. Culture doesn\u2019t change the problem. It changes the excuse.',
        pauseAfter: 400,
        scene: P('passRates', 'c2-france', {
          rows: [
            { label: 'France', range: [14, 20], tone: 'fail' },
            { label: 'Germany', range: [50, 56], tone: 'endure' },
            { label: 'Italy', range: [60, 66], tone: 'endure' },
          ],
          max: 80,
          source: 'Lombard Odier \u00d7 HEC Paris, 2026 \u00b7 family pass-through rates',
        }),
      },
      {
        vo: 'Nobody in these surveys is ignorant. They know. The gap between intention and action isn\u2019t an information problem \u2014 it\u2019s an identity problem. Succession is the only corporate transaction where the incumbent\u2019s exit date is set by his own obituary. So it waits. And waiting is a position. It\u2019s just an unhedged one.',
        pauseAfter: 600,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('bigText', 'c2-pivot', {
          lines: ['Waiting is a position.', 'It\u2019s just an unhedged one.'],
          tone: 'gold',
        }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT III — case files: Gucci vs Hermès.
  {
    id: 'ch3',
    title: 'Case files: Gucci vs Herm\u00e8s',
    beats: [
      {
        vo: 'Case file one: Gucci. Founded in Florence in 1921. By the 1980s, the family had achieved something remarkable: every branch was at war with every other branch. Cousins sued cousins. Paolo Gucci fought his own father, Aldo \u2014 and helped put him in prison for tax evasion at eighty-one. Maurizio Gucci fought everyone, lost his grip on the boardroom, and in 1993 sold his remaining shares to Investcorp, a Bahrain-based fund. After seventy-two years, no Gucci owned any of Gucci. Two years later, Maurizio was shot dead outside his Milan office. His ex-wife was convicted of hiring the killer.',
        pauseAfter: 700,
        dropOut: true,
        voStyle: 'quote',
        scene: P('caseTimeline', 'c3-gucci', {
          brand: 'GUCCI',
          events: [
            { year: '1921', text: 'founded in Florence', tone: 'gold' },
            { year: '1980s', text: 'every branch at war with every other', tone: 'fail' },
            { year: '1986', text: 'Aldo \u2014 prison at 81, tax evasion', tone: 'fail' },
            { year: '1993', text: 'Maurizio sells to Investcorp \u00b7 72 years of family control ends', tone: 'fail' },
            { year: '1995', text: 'Maurizio shot dead in Milan', tone: 'fail' },
          ],
        }),
      },
      {
        vo: 'Here\u2019s the point that matters for this channel: the brand survived. Under new owners it became more valuable than ever. What died was the family\u2019s claim on it. Governance failure rarely destroys the asset \u2014 it destroys your ownership of the asset. The market didn\u2019t take Gucci from the Guccis. They handed it over, one lawsuit at a time.',
        pauseAfter: 500,
        scene: P('host', 'c3-host', {
          ledger: true, // (P2.2d) the act-start gag
          headline: 'Governance failure\ndoesn\u2019t kill the asset.',
          sub: 'It kills your ownership of the asset.',
          kicker: 'CASE FILE \u00b7 GUCCI',
          gesture: 'weigh',
        }),
      },
      {
        vo: 'Case file two: the opposite outcome, same industry. In 2010, Bernard Arnault\u2019s LVMH quietly accumulated a stake in Herm\u00e8s \u2014 over twenty percent \u2014 using equity swaps that concealed the position from the market and from the family. The playbook was familiar: creep, pressure, and wait for the heirs to fight.',
        pauseAfter: 400,
        scene: P('caseTimeline', 'c3-hermes', {
          brand: 'HERM\u00c8S',
          events: [
            { year: '2010', text: 'LVMH builds >20% via concealed equity swaps', tone: 'fail' },
            { year: '2011', text: 'the Dutch ruling goes public \u2014 H51 answers in December', tone: 'endure' },
            { year: '2011', text: '50.2% of family shares locked for 20 years', tone: 'endure' },
            { year: '2014', text: 'LVMH backs down \u00b7 distributes its Herm\u00e8s stake', tone: 'endure' },
          ],
        }),
      },
      {
        vo: 'Except the Herm\u00e8s heirs didn\u2019t fight. In 2011, a Dutch court forced LVMH\u2019s hand into the open \u2014 and by December the family had answered: a holding structure called H51, locking fifty-point-two percent of the family\u2019s shares for twenty years, with rights of first refusal keeping stock inside the bloodline. More than a hundred heirs \u2014 sixth and seventh generation \u2014 signed away the right to sell to the highest bidder. By 2014, LVMH backed down, agreeing to distribute its Herm\u00e8s shares to its own shareholders. The family still controls the company today.',
        pauseAfter: 500,
        dropOut: true, // (U6) silence on every payoff beat
        scene: P('h51Lock', 'c3-lock', {
          pct: 50.2,
          years: 20,
          heirs: '100+ heirs \u00b7 6th & 7th generation',
          source: 'NYT 2011 \u00b7 Family Business Magazine \u00b7 AMF proceedings',
        }),
      },
      {
        vo: 'Same predator. Same industry. Same multi-generation heir problem. Opposite ending. The difference was not wealth, and it was not love \u2014 I\u2019m sure the Herm\u00e8s family has its tensions. The difference was a structure signed before the war, not during it.',
        pauseAfter: 450,
        voStyle: 'reveal',
        dropOut: true, // (U6) silence on every payoff beat
        scene: P('bigText', 'c3-pivot', {
          lines: ['A structure signed', 'before the war.'],
          tone: 'gold',
        }),
      },
      {
        vo: 'That is what governance actually is. Not administration. Pre-commitment. Deciding now \u2014 while you\u2019re calm and rich \u2014 what you will not be allowed to do later, when you\u2019re angry and rich. Odysseus tied to the mast. The constitution is the rope.',
        pauseAfter: 550,
        voStyle: 'reveal',
        scene: P('quoteCard', 'c3-odyssseus', {
          quote: 'Odysseus tied to the mast.',
          attribution: 'The constitution is the rope.',
        }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT IV — the Pritzker exception.
  {
    id: 'ch4',
    title: 'The exception that breaks the scoreboard',
    beats: [
      {
        vo: 'Now the case that breaks the industry\u2019s favorite narrative \u2014 the one I promised at the start. The Pritzkers: Hyatt hotels, one of America\u2019s great fortunes. When Jay Pritzker died in 1999, the family was already executing a private agreement to divide the empire. Then it went wrong. Two members \u2014 Robert Pritzker and his daughter Liesel \u2014 sued, alleging the offshore trusts had been quietly drained. The settlement, in 2005, was reported at roughly nine hundred million dollars. And then the family finished the job: the fortune was split into eleven separate pools, one per branch.',
        pauseAfter: 500,
        voStyle: 'quote',
        scene: P('caseTimeline', 'c4-pritzker', {
          brand: 'PRITZKER',
          events: [
            { year: '1999', text: 'Jay Pritzker dies \u00b7 the private division agreement begins', tone: 'gold' },
            { year: '2002', text: 'Liesel & Robert sue \u2014 trusts allegedly drained', tone: 'fail' },
            { year: '2005', text: 'settlement \u2248 $900M (reported)', tone: 'fail' },
            { year: '2011', text: 'the split completes: 11 pools, one per branch', tone: 'steel' },
            { year: '2009', text: 'Hyatt IPO', tone: 'endure' },
          ],
          source: 'NYT, Jan 2005 \u00b7 Forbes, 2006',
        }),
      },
      {
        vo: 'By the industry\u2019s scoreboard, that\u2019s a failure. The pile didn\u2019t stay together. Now look at the family. J.B. Pritzker: billionaire governor of Illinois. Penny Pritzker: former US Commerce Secretary. Thomas Pritzker: executive chairman of a public Hyatt. Eleven pools \u2014 and the Pritzker name is worth more than ever.',
        pauseAfter: 450,
        scene: P('poolGrid', 'c4-pools', { pools: 11, note: 'governor \u00b7 commerce secretary \u00b7 Hyatt chairman \u2014 the name is worth more than ever' }),
      },
      {
        vo: 'So here\u2019s the question I want you to fight about in the comments \u2014 genuinely, I read them: is a family that splits the fortune cleanly and stays powerful a failure \u2014 and a family that keeps the pile intact but stops speaking to each other a success? The industry has a default answer. I don\u2019t think it survives contact with the Pritzkers.',
        pauseAfter: 400,
        scene: P('reckoning', 'c4-paradox', {
          // (B18) the paradox-resolve beat finally ships the reckoning
          // stage — the host standing between the two colliding claims
          // with the seal stamping the synthesis. The scene was built for
          // exactly this beat and referenced by zero script lines.
          claims: [
            { text: 'The pile stays intact', tone: 'fail' },
            { text: 'The family still functions', tone: 'endure' },
          ],
          synthesis: 'WHICH FAMILY SUCCEEDED?',
        }),
      },
      {
        vo: 'And the Rockefellers \u2014 the industry\u2019s favorite success story \u2014 make the same point from the other direction. The family office, founded in 1882. The famous 1934 trusts. The family meetings, the philanthropy, the governance. And also: the original Standard Oil fortune, largely given away and divided among roughly two hundred descendants. No Rockefeller is near the top of today\u2019s rich lists. If success means the pile stays intact, the Rockefellers failed too. If success means six generations later, the family still functions as an institution \u2014 with capital, purpose, and a name that opens doors \u2014 they are the benchmark.',
        pauseAfter: 450,
        scene: P('duoCounsel', 'c4-rockefeller', { mode: 'definition', caption: 'Two definitions of success \u2014 pick one before you buy anything.' }),
      },
      {
        vo: 'Pick your definition of success before you buy anyone\u2019s governance package. The definition is the strategy.',
        pauseAfter: 600,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('stampCard', 'c4-stamp', { stamp: 'THE DEFINITION IS THE STRATEGY', sub: 'success, defined before the purchase' }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT V — the operating system.
  {
    id: 'ch5',
    title: 'The operating system',
    beats: [
      {
        vo: 'So what do the families that endure actually build? Three layers. I\u2019ll keep this at the level of decision rights \u2014 because that\u2019s where the bodies are buried.',
        pauseAfter: 350,
        voStyle: 'calm',
        scene: P('host', 'c5-host', {
          ledger: true, // (P2.2d) the act-start gag
          headline: 'Three layers,\nat decision rights.',
          sub: 'Where the bodies are buried.',
          kicker: 'ACT V \u00b7 THE OPERATING SYSTEM',
          gesture: 'presentR',
        }),
      },
      {
        vo: 'Layer zero is a diagnosis. In 1978, two Harvard professors \u2014 Renato Tagiuri and John Davis \u2014 drew three overlapping circles: family, ownership, business. Every conflict you\u2019ve ever watched at a family dinner table lives in the overlap. The sibling who runs the company wants reinvestment. The cousin who owns shares but works as a surgeon wants dividends. Neither is wrong \u2014 they\u2019re standing in different circles. Most personality conflicts in wealthy families are actually unlabeled role conflicts. The first job of governance is to label them.',
        pauseAfter: 400,
        scene: P('threeCircle', 'c5-circles', {
          circles: ['FAMILY', 'OWNERSHIP', 'BUSINESS'],
          notes: [
            { at: 'family\u2229ownership', text: 'dividends vs reinvestment' },
            { at: 'ownership\u2229business', text: 'who leads, on what terms' },
            { at: 'family\u2229business', text: 'roles \u2014 earned or not' },
          ],
          source: 'Tagiuri & Davis, Harvard, 1978',
        }),
      },
      {
        vo: 'Layer one: the family constitution. Understand what it is \u2014 and what it isn\u2019t. It is not legally binding. Your lawyer will tell you this, and your lawyer is missing the point. The will tells your family what happens to the assets. The constitution tells your family how to behave while they own them. Who counts as family, for governance purposes. Who can work in the business, and on what terms. How leaders are chosen. How shares can be sold, and to whom. How disputes are resolved. And \u2014 the clause everyone forgets \u2014 how the document itself gets amended. It\u2019s a social contract with a revision procedure.',
        pauseAfter: 400,
        scene: P('constitutionDoc', 'c5-constitution', {
          clauses: [
            'Who counts as family, for governance purposes',
            'Who can work in the business, and on what terms',
            'How leaders are chosen',
            'How shares can be sold, and to whom',
            'How disputes are resolved',
            'How this document itself gets amended',
          ],
          note: 'The will says what happens to the assets. The constitution says how to behave while you own them.',
        }),
      },
      {
        vo: 'And the data says it works: in the UBS\u2013Agreus study, families with constitutions were twice as likely to rate their communication effective, and one-and-a-half times more likely to make effective joint decisions. With the caveat I promised: self-selected, self-reported. A constitution doesn\u2019t make a family talk. It\u2019s evidence the family already decided to.',
        pauseAfter: 400,
        scene: P('statCards', 'c5-data', {
          cards: [
            { big: '2\u00d7', label: 'communication rated effective', tone: 'endure' },
            { big: '1.5\u00d7', label: 'effective joint decisions & oversight', tone: 'endure' },
          ],
          template: 'C', // (U-P4) ladder: magnifier
          kicker: 'UBS \u00d7 AGREUS \u00b7 FEB 2026',
          source: 'self-selected, self-reported \u2014 selection effects apply',
        }),
      },
      {
        vo: 'Layer two: bodies. A family assembly \u2014 every adult member, once or twice a year, for identity and information, not decisions. A family council \u2014 elected, small, sets family policy. And a real board or investment committee for the capital, with at least one genuinely independent member whose job is to say the unsayable. UBS says sixty percent of offices have investment committees. Fine. The test is simpler: who can fire the CIO? If the answer is nobody \u2014 or everyone \u2014 you don\u2019t have governance. You have a mood.',
        pauseAfter: 400,
        scene: P('orgBodies', 'c5-bodies', {
          bodies: [
            { title: 'FAMILY ASSEMBLY', sub: 'every adult \u00b7 twice a year \u00b7 identity', tone: 'gold' }, // (U-P5) the copy fits the floor
            { title: 'FAMILY COUNCIL', sub: 'elected \u00b7 small \u00b7 family policy', tone: 'steel' },
            { title: 'BOARD / IC', sub: 'one genuinely independent seat', tone: 'endure' }, // (U-P5)
          ],
          test: 'Who can fire the CIO? Nobody \u2014 or everyone \u2014 is not governance. It\u2019s a mood.',
        }),
      },
      {
        vo: 'Layer three: decision rights. For every major decision \u2014 selling the operating business, hiring and firing the CIO, approving distributions, admitting a family member to a role \u2014 exactly one accountable owner. Not a committee. Not the family. One name, written down. And here\u2019s a subtlety that separates serious families from theatrical ones: when you give a twenty-four-year-old an observer seat on the investment committee, that seat is informed \u2014 not consulted. They watch, they learn, they don\u2019t vote, and everyone knows it. Fake authority is worse than no authority. It teaches the next generation that governance is a performance.',
        pauseAfter: 450,
        scene: P('decisionMatrix', 'c5-matrix', {
          rows: [
            { decision: 'Sell the operating business', who: 'ONE OWNER', tone: 'gold' },
            { decision: 'Hire / fire the CIO', who: 'THE BOARD', tone: 'gold' },
            { decision: 'Approve distributions', who: 'ONE OWNER', tone: 'gold' },
            { decision: 'Family employment', who: 'THE COUNCIL', tone: 'gold' },
          ],
          note: 'exactly one accountable name per row \u2014 written down',
        }),
      },
      {
        vo: 'The single highest-leverage page in the whole document is the family employment policy. Lee Kum Kee \u2014 the sauce empire, founded in 1888, now in its fifth generation \u2014 survived two internal splits, and rebuilt itself around a family council and rules like these: spouses don\u2019t work in the group. Mandatory retirement at sixty-five for business roles, seventy for the family council. Non-family members can be chairman or CEO.',
        pauseAfter: 400,
        scene: P('ruleCards', 'c5-lkk', {
          brand: 'LEE KUM KEE',
          rules: [
            { rule: 'Spouses do not work in the group' },
            { rule: 'Retirement: 65 business \u00b7 70 council' },
            { rule: 'Non-family chairman / CEO permitted' },
          ],
          note: 'est. 1888 \u00b7 5th generation \u00b7 survived two splits \u00b7 council est. 2002, quarterly',
          source: 'Forbes case study, Aug 2023',
        }),
      },
      {
        vo: 'Read those again. Every one of them removes a decision from the dinner table and puts it in the document \u2014 where it can\u2019t be confused with love.',
        pauseAfter: 400,
        scene: P('host', 'c5-host2', {
          register: 'statement', // (U-P4) one lectern per act becomes a full-frame statement
          headline: 'Removed from the\ndinner table.',
          sub: 'Into the document \u2014 where it can\u2019t be confused with love.',
          kicker: 'THE HIGHEST-LEVERAGE PAGE',
          gesture: 'warm',
        }),
      },
      {
        vo: 'And above all of it, one sentence: what is the money for? This sounds like the softest part. It\u2019s the hardest. AlTi Tiedemann and Campden Wealth\u2019s 2026 research found forty-eight percent of family offices have now formally defined their purpose \u2014 up from thirty-three percent a year earlier \u2014 and the main driver they cite is guiding the next generation. Because don\u2019t lose it is not a mission. It\u2019s an anxiety. Nobody volunteers their life for an anxiety.',
        pauseAfter: 600,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('purposeSentence', 'c5-purpose', {
          sentence: 'What is the capital for?',
          data: '48% now formally define their purpose \u2014 up from 33% (AlTi \u00d7 Campden, 2026)',
        }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT VI — preparing heirs, not inheritances.
  {
    id: 'ch6',
    title: 'Preparing heirs, not inheritances',
    beats: [
      {
        vo: 'Which brings us to the heirs. The line the industry repeats \u2014 prepare the heirs for the wealth, not the wealth for the heirs \u2014 is correct, and almost universally violated. UBS: only twenty-seven percent have any structured process at all. Everything else is osmosis and hope.',
        pauseAfter: 400,
        voStyle: 'calm',
        scene: P('statCards', 'c6-ubs', {
          cards: [
            { big: '27%', label: 'have any structured next-gen process at all', tone: 'fail' },
          ],
          template: 'D', // (U-P4) ladder: annotated numeral
          kicker: 'THE LINE EVERYONE VIOLATES',
          source: 'UBS Global Family Office Report 2026',
        }),
      },
      {
        vo: 'Start with the fact nobody says out loud at the family meeting. Lombard Odier and HEC Paris, this year: sixty-eight percent of next-generation members want a different career path. A small study \u2014 eighty-five respondents in France \u2014 so treat it as a signal, not a census. But the signal matches what every advisor privately reports.',
        pauseAfter: 400,
        scene: P('statCards', 'c6-heirs', {
          cards: [
            { big: '68%', label: 'of next-gen members want a different career path', tone: 'gold' },
          ],
          template: 'A', // (U-P4) ladder cycles back to the hero
          kicker: 'LOMBARD ODIER \u00d7 HEC PARIS \u00b7 2026',
          source: 'n=85, France \u2014 a signal, not a census',
        }),
      },
      {
        vo: 'Read that as a threat, and you\u2019ll force a reluctant CEO onto a company that deserves a willing one. Read it correctly, and it\u2019s fine \u2014 because ownership and management are different jobs. Your daughter can be a superb owner \u2014 capital allocator, culture carrier, board member \u2014 while someone else\u2019s daughter runs operations. The families that endure write freedom-to-choose into the constitution: you can leave the business without leaving the family, and without being financially punished for it. In the UBS\u2013Agreus data, families that actually do succession planning are four times more likely to consider their heirs prepared. Planning doesn\u2019t constrain the next generation. It\u2019s what produces them.',
        pauseAfter: 400,
        scene: P('duoCounsel', 'c6-roles', {
          mode: 'roles',
          caption: 'Owner and manager are different jobs \u2014 write the freedom to choose into the document.',
        }),
      },
      {
        vo: 'The ladder that works has four rungs. Literacy \u2014 statements, structures, fees, long before inheritance. Observation \u2014 seats without votes, honestly labeled. Real money \u2014 a philanthropy budget or a small sleeve they control outright, with the right to lose it. Philanthropy is the best dojo ever invented for this: real decisions, real consequences, bounded downside, and a purpose bigger than themselves. Then \u2014 and only then \u2014 a vote. Lee Kum Kee\u2019s fifth generation sits as board trainees in the venture arm, sources deals, pitches investments. Real work, real stakes, voluntary gravity. You cannot inherit commitment. You can only invite it.',
        pauseAfter: 400,
        scene: P('heirsLadder', 'c6-ladder', {
          rungs: [
            { title: 'LITERACY', sub: 'statements \u00b7 structures \u00b7 fees \u2014 long before inheritance' },
            { title: 'OBSERVATION', sub: 'seats without votes \u2014 honestly labeled' },
            { title: 'REAL MONEY', sub: 'a controlled sleeve \u2014 with the right to lose it' },
            { title: 'A VOTE', sub: 'then \u2014 and only then' },
          ],
        }),
      },
      {
        vo: 'The failure mode is the family that runs education for twenty years and never hands over a single real decision. The next generation isn\u2019t stupid. They know when they\u2019re observers in a charade \u2014 and they leave.',
        pauseAfter: 400,
        scene: P('duoCounsel', 'c6-leave', { mode: 'leave', caption: 'They know when they\u2019re observers in a charade \u2014 and they leave.' }),
      },
      {
        vo: 'And understand the wiring gap. The founder\u2019s relationship with money was built in scarcity \u2014 every dollar carries a memory of risk. The heir\u2019s was built in abundance \u2014 every dollar carries a memory of safety. Neither is wrong. But they will never agree on what prudent means until someone makes the difference explicit. That conversation is governance too.',
        pauseAfter: 500,
        scene: P('wiringGap', 'c6-wiring', {
          left: { title: 'THE FOUNDER', sub: 'money built in scarcity \u2014 every dollar a memory of risk', tone: 'steel' },
          right: { title: 'THE HEIR', sub: 'money built in abundance \u2014 every dollar a memory of safety', tone: 'gold' },
        }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // ACT VII — the case against all of this.
  {
    id: 'ch7',
    title: 'The case against all of this',
    beats: [
      {
        vo: 'Now the other side \u2014 because this channel doesn\u2019t sell governance, it audits it. Three honest objections.',
        pauseAfter: 500,
        voStyle: 'neutral',
        scene: P('host', 'c7-host', {
          ledger: true, // (P2.2d) the act-start gag
          headline: 'Three honest\nobjections.',
          sub: 'This channel doesn\u2019t sell governance. It audits it.',
          kicker: 'ACT VII',
          gesture: 'leanBack',
        }),
      },
      {
        vo: 'One: governance theater. Consultants sell binders. Families perform meetings. Nothing changes. The UBS\u2013Agreus data cuts both ways, and I\u2019ll show you the cut: even among these sophisticated families, only twenty-eight percent rate their oversight of decision-makers as effective. Paper is cheap. Behavior is expensive. A constitution that nobody reads is an expensive way to feel organized.',
        pauseAfter: 450,
        scene: P('statCards', 'c7-theater', {
          cards: [
            { big: '28%', label: 'rate their oversight of decision-makers effective', tone: 'fail' },
          ],
          template: 'C', // (U-P4) ladder: the magnifier, 17min from its sibling
          kicker: 'OBJECTION ONE \u00b7 GOVERNANCE THEATER',
          source: 'UBS \u00d7 Agreus, Feb 2026 \u2014 the data cuts both ways',
        }),
      },
      {
        vo: 'Two: speed. Consensus is a tax on every decision \u2014 and the founder\u2019s autocracy is not a bug; it is often the alpha. One of the most-cited studies in this field \u2014 Anderson and Reeb, Journal of Finance, 2003 \u2014 found family firms in the S&P 500 outperforming non-family firms. Concentrated control, long horizons, patient capital: that\u2019s an edge, and heavy governance can dull it. The twenty-something founder deciding in an afternoon is a feature. The eleven-cousin committee deciding in a quarter is not.',
        pauseAfter: 450,
        scene: P('duoCounsel', 'c7-speed', {
          mode: 'speed',
          caption: 'The founder deciding in an afternoon is a feature. The eleven-cousin committee is not.',
          source: 'Anderson & Reeb, Journal of Finance, 2003 \u2014 family firms outperform in the S&P 500',
        }),
      },
      {
        vo: 'Three: ossification. Committees can institutionalize mediocrity. A family that governs beautifully and creates nothing has built a very elegant museum.',
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('quoteCard', 'c7-museum', {
          quote: 'A very elegant museum.',
          attribution: 'governing beautifully, creating nothing',
        }),
      },
      {
        vo: 'So here\u2019s the honest synthesis. Governance is not an investment. It\u2019s insurance. It doesn\u2019t generate returns; it truncates the left tail \u2014 the lawsuit, the forced sale, the heir who signs what he shouldn\u2019t. And like insurance, the premium should scale with exposure: number of owners, number of generations, illiquidity of the assets. Two heirs and a liquid portfolio? A one-page decision-rights sheet and an annual meeting will do. An operating company, eleven cousins, three jurisdictions, and a fourth generation arriving? You need the full stack \u2014 and you needed it yesterday.',
        pauseAfter: 450,
        scene: P('tailChart', 'c7-tail', {
          note: 'governance truncates the left tail \u2014 the premium scales with exposure',
        }),
      },
      {
        vo: 'The mistake isn\u2019t under-governing. It\u2019s governing the wrong family \u2014 the one in the consultant\u2019s template, instead of the one at your table.',
        pauseAfter: 550,
        voStyle: 'reveal',
        scene: P('bigText', 'c7-pivot', {
          lines: ['Governing the wrong family', 'is the mistake.'],
          tone: 'gold',
        }),
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────────────────
  // THE CLOSE — the five-question audit.
  {
    id: 'ch8',
    title: 'The five-question audit',
    beats: [
      {
        vo: 'Which leaves you with five questions. This is the part to save \u2014 run them at your next family meeting. Or honestly, your next dinner.',
        pauseAfter: 400,
        scene: P('auditCard', 'c8-audit', { mode: 'intro', questions: AUDIT_QUESTIONS }),
      },
      {
        vo: 'One: for each major decision \u2014 the CIO, the sale, the distributions \u2014 can you name the single accountable person?\nTwo: if the patriarch\u2019s plane doesn\u2019t land tomorrow, does a written document tell anyone what happens Monday morning?\nThree: when did the next generation last control real money, with real consequences \u2014 not a simulation?\nFour: can every owner finish the sentence this capital exists to\u2026 the same way?\nFive: is the exit written down \u2014 divorce, death, dispute, a change of heart \u2014 including the right to leave without being punished?',
        pauseAfter: 800,
        voStyle: 'calm',
        scene: P('auditCard', 'c8-audit', { mode: 'walk', questions: AUDIT_QUESTIONS }),
      },
      {
        vo: 'If you failed two or more, you don\u2019t have a wealth problem. You have a governance problem wearing a wealth problem\u2019s clothes.',
        // (U7c / AD-2 FIX) THE AUDIT RECAP TAIL TRIMS. The verdict beat
        // re-drew the completed card for its whole tail after the red
        // band had already landed — a static recap plate on the film's
        // best save-artifact. The pauseAfter drops to 200ms, handing the
        // reclaimed seconds to the end screen's 14s hold instead.
        pauseAfter: 200,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('auditCard', 'c8-audit', { mode: 'verdict', questions: AUDIT_QUESTIONS }),
      },
      {
        vo: 'In 1973, a hundred and twenty Vanderbilts gathered, and the fortune was gone. The Commodore left them a hundred million dollars and no system. The system is the inheritance. Everything else is just money.',
        pauseAfter: 800,
        voStyle: 'reveal',
        scene: P('portraitWall', 'c0-reunion', { phase: 'legacy', seed: 9 }),
      },
      {
        vo: 'If you\u2019ve lived through a succession \u2014 smooth or ugly \u2014 tell me in the comments which of the five questions your family would have failed. No names needed. Those comments make this channel sharper. And if someone in your family keeps saying we\u2019ll deal with all this later \u2014 send them this video. Later is a strategy only if you\u2019re immortal.',
        pauseAfter: 400,
        scene: P('commentPrompt', 'c8-comment', {
          prompt: 'Which of the five questions would your family fail? No names needed.',
        }),
      },
      {
        vo: 'Next in this series: The Trust Nobody Audits. And the full source ledger \u2014 every report, every study, every number in this video \u2014 is in the description. Check my footnotes. That\u2019s the whole point.',
        pauseAfter: 300,
        voStyle: 'calm',
        dropOut: true, // (U6) silence on every payoff beat
        scene: P('host', 'c8-close', {
          headline: 'Check my footnotes.',
          sub: 'The full source ledger is in the description.',
          kicker: 'THE DEAL THIS CHANNEL RUNS ON',
          gesture: 'bow',
        }),
      },
      {
        vo: '',
        pauseAfter: 0,
        scene: P('endScreen', 'c8-end', { nextTitle: 'THE TRUST NOBODY AUDITS' }),
      },
    ],
  },
];


export const CHANNEL_NAME = 'The Estate Ledger';
export const NEXT_VIDEO_TITLE = 'The Trust Nobody Audits';

/**
 * (FRAME-AUDIT U1) THE BROKEN STORY LOOP IS REPAIRED. The old cut dropped
 * SCRIPT[2] — the 2026-data act — while the narration announces it ("The
 * surveys should worry you." pivots the film at its exact midpoint): an
 * open loop announced and never paid off on screen. The act returns in
 * trimmed form (its first 8 beats: Citi, the gap, UBS, the rigor host,
 * the readiness split, the caveat, the Cerulli scale, Sun Life Asia) and
 * the cut lands inside the 10–15-minute band the top-quartile AVD
 * numbers pay for. All five chapters keep their `id`, and director.ts /
 * theme.ts key room tone + family to that id (see TONE_BY_ID/FAM_BY_ID),
 * so the audit close renders the gold estate study, never the courtroom.
 */
// (U4) THE ACT ENDS ON ITS LINE. The old slice(0,8) kept Citi..Sun Life
// and dropped BOTH the cultural-layer duo beat AND the act pivot — so the
// debut cut ended Act II on a survey statistic, mid-argument, and the
// pivot line the narration architecture promises never played (retention
// graphs exit at act boundaries that end on data, not on a line). The cut
// now keeps beats 0-7 (Citi..Sun Life) AND beat 10 (the pivot); it drops
// 8-9 (duo + France). The pivot closes the intention-action gap and hands
// the Gucci case file its springboard. Cost: ~4s of runtime.
const ch2Trimmed: ChapterSpec = {
  ...SCRIPT[2],
  // (U13 / S-12a) ONE DUO BEAT RESTORED. The debut staged zero
  // multi-character scenes — the Skeptic and Heir variants and the casting
  // system the engine ships never appeared in film one. The c2-duo caveat
  // beat (the report's own pick: "the natural host relief") returns between
  // the Asia gap and the pivot, so the debut carries the duo without
  // re-opening the runtime law (the word clock rebuilds the timeline).
  beats: [...SCRIPT[2].beats.slice(0, 9), SCRIPT[2].beats[10]],
};

export const FIRST_UPLOAD_CUT: ChapterSpec[] = [
  SCRIPT[0],
  SCRIPT[1],
  ch2Trimmed,
  SCRIPT[3],
  SCRIPT[8],
];
