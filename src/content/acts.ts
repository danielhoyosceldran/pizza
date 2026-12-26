import { recipe, type Step, type StepId } from './recipe';

export type ActId = 'hero' | 'ingredients' | StepId | 'finish' | 'ideas';
export type ActMood = 'ambient' | 'cold' | 'fire';

export interface Act {
  id: ActId;
  /** Screens of scroll in story mode, the pinned part included. 0 = natural height. */
  height: number;
  mood: ActMood;
  /** Focal point of the scene in landscape, -1..1 from the centre. Places the still like the canvas. */
  anchor: number;
  step?: Step;
}

const LAYOUT: Record<ActId, [height: number, mood: ActMood, anchor: number]> = {
  hero: [2.5, 'ambient', 0.05],
  ingredients: [2, 'ambient', 0.37],
  mix: [2, 'ambient', 0.36],
  rest: [1, 'ambient', 0.42],
  folds: [3, 'ambient', 0.42],
  cold: [2, 'cold', 0.42],
  divide: [1.5, 'ambient', 0.4],
  proof: [1, 'ambient', 0.42],
  preheat: [2, 'fire', 0],
  stretch: [2.5, 'ambient', 0.4],
  bake1: [1.5, 'fire', 0.36],
  bake2: [2.5, 'fire', 0.36],
  finish: [1.5, 'ambient', 0.36],
  ideas: [0, 'ambient', 0.36],
};

/** Page order. */
export const acts: Act[] = (['hero', 'ingredients', ...recipe.steps.map((step) => step.id), 'finish', 'ideas'] as ActId[]).map((id) => {
  const [height, mood, anchor] = LAYOUT[id];
  const step = recipe.steps.find((other) => other.id === id);
  return { id, height, mood, anchor, ...(step && { step }) };
});
