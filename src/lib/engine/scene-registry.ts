/**
 * scene-registry.ts — the dispatch table: scene type → drawer.
 */

import { SceneCtx } from './scene-context';

// host register
import { hostScene, duoCounselScene, reckoningScene, commentPromptScene, endScreenScene } from './scenes-host';
// text register
import { bigTextScene, quoteCardScene, stampCardScene, auditCardScene } from './scenes-text';
// data register
import {
  portraitWallScene, proverbRowScene, statCardsScene, citeCollapseScene,
  treeCollapseScene, failureBarsScene, gapBarsScene, contrastColumnsScene,
  readinessSplitScene, wealthRiverScene, passRatesScene, caseTimelineScene,
  h51LockScene, poolGridScene, threeCircleScene, constitutionDocScene,
  orgBodiesScene, decisionMatrixScene, ruleCardsScene, purposeSentenceScene,
  heirsLadderScene, wiringGapScene, tailChartScene,
} from './scenes-data';

export const SCENE_TABLE: Record<string, (g: SceneCtx) => void> = {
  // host
  host: hostScene,
  duoCounsel: duoCounselScene,
  reckoning: reckoningScene,
  commentPrompt: commentPromptScene,
  endScreen: endScreenScene,
  // text
  bigText: bigTextScene,
  quoteCard: quoteCardScene,
  stampCard: stampCardScene,
  auditCard: auditCardScene,
  // data
  portraitWall: portraitWallScene,
  proverbRow: proverbRowScene,
  statCards: statCardsScene,
  citeCollapse: citeCollapseScene,
  treeCollapse: treeCollapseScene,
  failureBars: failureBarsScene,
  gapBars: gapBarsScene,
  contrastColumns: contrastColumnsScene,
  readinessSplit: readinessSplitScene,
  wealthRiver: wealthRiverScene,
  passRates: passRatesScene,
  caseTimeline: caseTimelineScene,
  h51Lock: h51LockScene,
  poolGrid: poolGridScene,
  threeCircle: threeCircleScene,
  constitutionDoc: constitutionDocScene,
  orgBodies: orgBodiesScene,
  decisionMatrix: decisionMatrixScene,
  ruleCards: ruleCardsScene,
  purposeSentence: purposeSentenceScene,
  heirsLadder: heirsLadderScene,
  wiringGap: wiringGapScene,
  tailChart: tailChartScene,
};
