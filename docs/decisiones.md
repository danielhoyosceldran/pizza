# Decisiones

## Fase 0

- **Punto de partida: lo publicado (`36dedd1`), no el `v1` local.** El clon local iba tres commits por detrás. El tag `pre-refactor` apunta a `36dedd1`.
- **Receta: 10 pasos, uniendo las dos versiones.** El encargo pide 10 pasos; lo publicado los resume en 8 (el 2 junta reposo y pliegues, el 8 junta las dos cocciones). Se usa el texto detallado de 10 pasos de `86cbb67` y se conserva la frase corta publicada como resumen "de un vistazo". Así no se pierde ningún dato.
- **Se conservan las 10 ideas de pizzas y los pasos marcables.** No estaban en el encargo, pero existen en la web publicada y sirven para cocinar.
- **El progreso guardado (`localStorage.done`, pasos 1–8) se traducirá a los 10 pasos nuevos** cuando se cambie la maquetación.
- **`PRODUCT.md` decía "sin build ni dependencias pesadas".** El encargo lo sustituye. El resto de sus principios sigue vigente.
- **Service worker con `injectManifest`** en vez de `generateSW`: hace falta código propio para borrar las cachés `pizza-pas-a-pas-*` y recargar una sola vez las páginas abiertas con la versión antigua.
- **`pizza-paso-a-paso.html` y `Main.dc.html` dejan de publicarse.** Siguen en el repositorio sin cambios, pero Pages ahora sirve solo `dist/`. No había enlaces a ellos desde la web.
- **`npm audit`: 4 avisos moderados** en `glob`/`minimatch`, dependencias de `workbox-build`. Solo se usan al compilar, no llegan a la web. La corrección propuesta baja de versión `vite-plugin-pwa`; no se aplica.
