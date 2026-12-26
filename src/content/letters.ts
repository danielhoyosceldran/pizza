import type { StepId } from './recipe';

/** Width and weight of Anybody. */
export type Cut = readonly [width: number, weight: number];

/** The width of the time is its duration: 30 seconds is a thin column, 12 hours a long quiet line. */
export const timeCuts: Partial<Record<StepId, Cut>> = {
  mix: [50, 800],
  rest: [78, 700],
  folds: [92, 700],
  cold: [150, 200],
  divide: [100, 520],
  proof: [135, 380],
  preheat: [105, 900],
  bake1: [62, 800],
  bake2: [58, 800],
};

/** Titles set as blocks, one line per entry: how many words each line takes. */
export const blockTitles: Partial<Record<StepId, readonly { words: number; cut: Cut }[]>> = {
  folds: [{ words: 1, cut: [118, 900] }, { words: 2, cut: [100, 900] }],
  stretch: [{ words: 1, cut: [150, 900] }, { words: 2, cut: [120, 900] }, { words: 1, cut: [140, 900] }],
  bake2: [{ words: 2, cut: [84, 900] }, { words: 1, cut: [120, 900] }],
};

/** PIZZA under the weight of the dough, which rests on both Z: what a letter loses in height it gains in width. */
export const heroLetters: readonly { cut: Cut; height: number }[] = [
  { cut: [86, 900], height: 1 },
  { cut: [86, 900], height: 1 },
  { cut: [136, 900], height: 0.68 },
  { cut: [150, 900], height: 0.62 },
  { cut: [92, 900], height: 1 },
];
export const heroLines: readonly Cut[] = [[92, 900], [112, 900]];

/** An amount weighs what it weighs: from 0.5 g, narrow and thin, to 330 g, wide and black. */
export function amountCut(amount: string): Cut {
  const grams = parseFloat(amount.replace(',', '.'));
  const t = Math.log(grams / 0.5) / Math.log(330 / 0.5);
  return [Math.round(62 + 88 * t ** 2), Math.round(280 + 620 * t)];
}
