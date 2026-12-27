import type { Localized } from './recipe';

/** Interface texts. The recipe itself lives in recipe.ts. */
export const ui = {
  siteTitle: { ca: 'Pizza, pas a pas', es: 'Pizza, paso a paso' },
  skip: { ca: 'Ves a la recepta', es: 'Ir a la receta' },
  sections: { ca: 'Seccions', es: 'Secciones' },
  language: { ca: 'Español', es: 'Català' },
  darkTheme: { ca: 'Tema fosc', es: 'Tema oscuro' },
  reset: { ca: 'Tornar a començar', es: 'Empezar de nuevo' },
  undo: { ca: 'Desfer', es: 'Deshacer' },
  /** After the figure: «3/10 fets». */
  tally: { ca: 'fets', es: 'hechos' },
  allDone: { ca: 'Els deu passos, fets. Bon profit!', es: 'Los diez pasos, hechos. ¡Buen provecho!' },
  cheer: { ca: 'Bon profit!', es: '¡Buen provecho!' },
  cook: { ca: 'Mode cuina', es: 'Modo cocina' },
  /** Followed by the number of the step. */
  backTo: { ca: 'Tornar al pas', es: 'Volver al paso' },
  close: { ca: 'Tancar', es: 'Cerrar' },
  done: { ca: 'Fet', es: 'Hecho' },
  previous: { ca: 'Anterior', es: 'Anterior' },
  next: { ca: 'Següent', es: 'Siguiente' },
} satisfies Record<string, Localized>;
