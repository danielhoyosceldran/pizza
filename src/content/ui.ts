import type { Localized } from './recipe';

/** Interface texts. The recipe itself lives in recipe.ts. */
export const ui = {
  siteTitle: { ca: 'Pizza, pas a pas', es: 'Pizza, paso a paso' },
  skip: { ca: 'Ves a la recepta', es: 'Ir a la receta' },
  sections: { ca: 'Seccions', es: 'Secciones' },
  language: { ca: 'Español', es: 'Català' },
  darkTheme: { ca: 'Tema fosc', es: 'Tema oscuro' },
  reset: { ca: 'Tornar a començar', es: 'Empezar de nuevo' },
  cook: { ca: 'Mode cuina', es: 'Modo cocina' },
  close: { ca: 'Tancar', es: 'Cerrar' },
  done: { ca: 'Fet', es: 'Hecho' },
  previous: { ca: 'Anterior', es: 'Anterior' },
  next: { ca: 'Següent', es: 'Siguiente' },
} satisfies Record<string, Localized>;
