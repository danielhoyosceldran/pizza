/** Curves of the interface, the same as in base.css. */
export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

const quiet = matchMedia('(prefers-reduced-motion: reduce)');
export const isStill = (): boolean => quiet.matches;

/** Enter, space or an arrow, not a finger or a mouse: whoever uses the keyboard does not wait for anything to move. */
export const byKeyboard = (event: Event): boolean => (event as MouseEvent).detail === 0;
