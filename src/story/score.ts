import type { ActId } from '../content/acts';
import type { ElementId } from '../three/types';

/** How one act is played. */
export interface Part {
  /** Who is on stage. The first one owns the camera and the light. */
  cast: readonly [ElementId, ...ElementId[]];
  /**
   * Progress of the scene when the text settles on the screen and when it starts to leave. Between both, the text is still.
   * An act of one screen has no still part: there both are the same.
   */
  pinned: readonly [from: number, to: number];
  /** The same when the act is longer than usual, because its text takes two turns on a phone. */
  held?: readonly [from: number, to: number];
  /** Progress to show after jumping straight to this act: the action is over and the text can be read. */
  read: number;
  /** Height of the screen, 0..1 from the top, where the act takes over from the one before. */
  line?: number;
  /** The same in portrait, where each step starts before the one above has gone: see --seam in acts.css. */
  tall?: number;
}

/** Page order. The end of each act and the start of the next are the same picture: see docs/contrato-3d.md. */
export const SCORE: Readonly<Record<ActId, Part>> = {
  hero: { cast: ['dough', 'flour'], pinned: [0, 0.75], read: 0 },
  ingredients: { cast: ['ingredients', 'flour'], pinned: [0.17, 0.84], read: 0.72, tall: 0.5 },
  mix: { cast: ['dough', 'ingredients', 'flour'], pinned: [0.1, 0.96], read: 0.97 },
  rest: { cast: ['dough'], pinned: [0.58, 0.58], held: [0.45, 0.7], read: 0.7 },
  folds: { cast: ['dough'], pinned: [0.04, 0.97], read: 0.97 },
  cold: { cast: ['dough', 'flour'], pinned: [0.12, 0.88], read: 0.8 },
  divide: { cast: ['dough'], pinned: [0.16, 0.95], read: 0.95 },
  proof: { cast: ['dough', 'flour'], pinned: [0.55, 0.55], held: [0.4, 0.64], read: 0.62 },
  preheat: { cast: ['oven', 'flour'], pinned: [0.2, 0.86], read: 0.82 },
  stretch: { cast: ['dough', 'flour', 'pizza'], pinned: [0.07, 0.998], read: 1 },
  bake1: { cast: ['oven', 'pizza'], pinned: [0.24, 0.8], read: 0.72 },
  bake2: { cast: ['oven', 'pizza'], pinned: [0.06, 0.9], read: 0.88 },
  finish: { cast: ['pizza'], pinned: [0.12, 0.9], read: 0.88 },
  // The scene before ends early, so the pizza is ready when its list arrives.
  ideas: { cast: ['pizza'], pinned: [1, 1], read: 1, line: 0.92, tall: 0.78 },
};
export const ACTS = Object.keys(SCORE) as ActId[];
export const lineOf = (act: ActId, tall: boolean): number => (tall ? SCORE[act].tall ?? 0.32 : SCORE[act].line ?? 0.5);
