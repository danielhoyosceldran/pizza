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

## Fase 3

- **Masa: una sola malla deformada en el vertex shader**, sin archivos 3D. Domo, columna, pliegue y disco son la misma malla con otros parámetros. Pesa unas decenas de KB en lugar de los 900 previstos, y por eso no hay GLB ni KTX2 en este elemento: no hay recursos que comprimir.
- **Medidas de la masa corregidas** respecto a la propuesta: partir un cuerpo de 0,20 m en dos bolas de 0,10 m perdía más de la mitad del volumen a la vista.
- **El gorro de ducha lo dibuja `dough`**; las tijeras, `pizza`. La mano y la rasqueta no se ven.
- **Relevo de `dough` a `pizza` en `bake1`**, con la forma del disco compartida en `src/three/shared/doughDisc.ts`.
- **Sombras precompiladas en `Stage.mount`:** `compileAsync` ignora los `customDepthMaterial`, que luego bloqueaban el primer fotograma.
- **`frameMs` se mide con la GPU caliente** (mediana de 160 fotogramas). Con pocos fotogramas, la GPU integrada no sube de frecuencia y la cifra se duplicaba, también con la escena de prueba.
- **Horno e ingredientes empiezan antes de cerrar la masa.** Interfaz, material y nivel de realismo ya están fijados; en la masa quedan tres actos por corregir (`divide`, `proof`, `stretch`) de los que esos dos elementos no dependen. Harina y pizza esperan: la pizza parte de la forma del disco.
- **Agua en un vaso bajo de vidrio.** 330 ml en charco medirían unos 29 cm. «Sin bol» era para no tapar la masa, y el vaso sale antes de que aparezca.
- **La cámara del horno se aparta de la historia.** La posición escrita para `bake2` queda por encima del techo: la vista cenital se hace con la bandeja fuera y el gratinado, por debajo del grill. `preheat` añade una salida del horno entre 0,88 y 1.
- **El horno no añade luces de Three.js.** Cambiar el número de luces recompila todos los materiales y daría un tirón.
- **El disco crudo tiene un borde de 16,5 mm y no de 12.** Con 12 mm parecía una tortilla vista desde arriba. Horneado llega a 35 mm, con burbujas de hasta 39.
- **Burbujas de la fermentación en grupos y del color de la masa.** Una grande, sola y más clara parecía una ampolla en la piel.
- **La harina tapa el corte entre la segunda fermentación y el horno.** No había continuidad posible entre las dos bolas y un horno vacío: las motas y un velo de polvo cierran una escena y abren la otra.
- **Sémola de 0,6–1,1 mm, algo mayor que la real.** A tamaño real mediría un píxel y no se leería como grano.
- **El horno entra y sale de cuadro por movimiento, siempre opaco, en `bake1` y `bake2`.** Con un fundido se veía translúcido durante varios fotogramas.
- **La bandeja oscura del tema claro pasa por debajo de la columna de texto.** La tinta oscura baja de 4,5:1 en parte de `preheat`, `bake1` y `bake2`: la maqueta usará tinta clara o un velo en esos tramos. En móvil ocurre en `preheat` 0,45.
- **`shoot.mjs --remount` coloca antes el acto pedido.** Medía el horno oculto y no habría visto una fuga.
- **La harina puede bajar el contraste del texto solo durante la caída inicial** (landing 0,55–1,5, menos de un segundo y una vez). En reposo y hasta `hero` 0,3 debe cumplir 4,5:1.
- **El cambio entre ideas pasa siempre por la base con tomate**, también en las que no llevan. Así se puede interrumpir sin saltos: antes de la mitad, `setIdea(from, next, t)`; después, `setIdea(to, next, 1 - t)`.
- **La maqueta se publica con alturas naturales (`flow`) hasta conectar el 3D.** Los tramos largos fijados no tienen sentido ante una imagen quieta. Se activa con `STORY` en `src/ui/place.ts` y la línea de `index.html`.
- **Imágenes fijas de las propias escenas** (`src/ui/stills/`), una por paso y tema: sirven sin WebGL, sin JavaScript y con movimiento reducido.
- **Sin barra superior.** Chocaba con el texto al pasar; idioma y tema van en la barra inferior.
- **Los pasos hechos usan una clave nueva, `steps-done`.** La antigua `done` se lee una vez y no se modifica.
- **Se retira `src/legacy.js`** (el confeti y las letras que se transformaban al cambiar de idioma). La fase de interfaz decide un cierre propio, con harina.
- **Los cinco elementos 3D quedan montados y solo se ocultan.** Desmontarlos ahorraría memoria, pero volver atrás costaría un tirón. En 5 recorridos la memoria de JS pasa de 10,4 a 11,3 MB; la de GPU no está medida.
- **Sin conexión basta la receta en texto.** Ni las imágenes ni el 3D se precachean.
- **En móvil el texto de cada paso va en dos turnos:** título, tiempo y resumen quietos; después, el detalle. Así el título nunca se corta mientras se lee.
- **Un único velo tras el texto** (`src/story/shade.ts`) con el color del fondo en cada momento. Con uno por paso se veían rectángulos en oscuro.
- **Contorno del color del fondo en «PIZZA» y «nevera»** para cumplir AA donde tocan la masa, la harina o las estrellas.
- **Al completar los 10 pasos, una nube de harina con «Bon profit!» / «¡Buen provecho!»** sustituye al confeti. Dura unos 3 s, no bloquea nada y solo se repite tras reiniciar.
- **En móvil, el paso actual de la barra abre la lista completa.** En escritorio todos los pasos están siempre a la vista.
- **El teclado no dispara animaciones** en el modo cocina ni al cambiar idioma o tema.
- **Icono nuevo: la margarita de la escena 3D sobre el rosa de la paleta.** La descarga para uso sin conexión sube de 239 a 420 KB.
- **La fase 5 se cierra tras un ciclo de revisión, no tres.** Lo pidió el usuario al ver la web publicada. Lo que queda está en `docs/estado.md`.
