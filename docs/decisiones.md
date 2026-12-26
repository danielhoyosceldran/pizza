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

## Fase 1

- **Historia: C ("Una sola respiración") como base.** Es la que mejor resuelve la masa, que es la pieza principal, y su escenario vacío permite realismo en tiempo real sin luz precalculada.
- **De B ("Un centímetro"):** las motas que son estrellas y resultan ser el esmalte del horno; proporciones reales entre ingredientes. Se descarta su masa (parecía roca) y la barra de escala.
- **De A ("La sombra"):** la explosión de harina a contraluz, los trazos de estrellas, la anchura de la letra como duración y su modo cocina. Se descarta la cocina completa: dependía de luz calculada con path tracer, con mucho peso y riesgo en móvil.
- **Sin bol.** Taparía al protagonista. El texto lo menciona y el gorro de ducha sí aparece.
- **Dos sacos de harina en Ingredientes**, como pide el encargo, aunque la propuesta C no los tenía.

## Fase 2

- **Lienzo transparente y fondo en CSS.** El color bajo el texto es exacto (contraste comprobable), funciona sin WebGL y ahorra un pase. A cambio, no hay `transmission` ni postprocesado.
- **`setProgress(progress, act)`** en lugar de `setProgress(progress)`: un mismo cuerpo atraviesa ocho escenas y no debe duplicarse.
- **Cámara y luz las sugiere cada elemento** (`framing`, `lighting`) y la integración puede cambiarlas. Así se prueban en el laboratorio con el encuadre real.
- **La calidad solo baja.** Con el navegador limitado a la frecuencia de pantalla no se puede saber si sobra margen, y subir y bajar se notaría.
- **`NeutralToneMapping`:** conserva el tono de la masa sobre fondos muy saturados mejor que ACES.
- **`VSMShadowMap`:** Three.js ha retirado `PCFSoftShadowMap`.
