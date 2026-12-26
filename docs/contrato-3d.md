# Contrato 3D

La interfaz está en `src/three/types.ts` y manda sobre este documento. Cada elemento es una carpeta `src/three/elements/<id>/` cuyo `index.ts` exporta por defecto una `ElementFactory`. No hay que registrarlo en ningún sitio: el cargador lo encuentra y lo separa en su propio chunk.

## Elementos y actos

Un acto es una escena donde el elemento actúa. `setProgress(progress, act)` recibe 0..1 dentro de ese acto.

| Elemento | Actos |
|---|---|
| `dough` | `hero`, `mix`, `rest`, `folds`, `cold`, `divide`, `proof`, `stretch` |
| `flour` | `hero`, `ingredients` (0–0,2: la nube cae sobre los montones y se apaga), `mix` (solo polvo suelto), `cold` (motas como estrellas), `proof` (motas que se acercan), `preheat` (estrellas), `stretch` (sémola) |
| `ingredients` | `ingredients`, `mix` |
| `oven` | `preheat`, `bake1`, `bake2` |
| `pizza` | `stretch` (tomate, sal, aceite), `bake1`, `bake2`, `finish`, `ideas` |

Varios elementos comparten escena. Los tramos de progreso de `docs/historia.md` son comunes, así que quedan sincronizados sin hablarse entre ellos.

## Reglas

- **Todo depende del progreso.** `setProgress` es función pura: mismo valor, misma imagen, en cualquier orden y hacia atrás. Sin acumular estado, sin simulación paso a paso, sin `Math.random()` (usa una semilla fija) y sin reservar memoria.
- **`update` es solo vida ambiental** (respiración, vapor, temblor). Con `reducedMotion` no se llama nunca: la imagen debe quedar bien sin él.
- **`live`** vale `true` solo cuando el acto actual tiene vida ambiental. Si no, el escenario no dibuja.
- **Continuidad.** El final de un acto y el principio del siguiente son la misma imagen salvo cámara y luz.
- **Metros.** `y = 0` es el suelo. La base del cuerpo está en el origen. Medidas en `docs/historia.md`.
- **El escenario es de todos:** ningún elemento cambia renderer, tone mapping, sombras, entorno ni cámara, ni añade luces globales. Las resistencias del horno pueden añadir como mucho 2 `PointLight` o `RectAreaLight` propias, sin sombras.
- **Lienzo transparente.** El fondo es CSS (`src/styles/backdrop.css`), para que el color bajo el texto sea exacto. Consecuencias: sin `transmission` ni `scene.background`; sin postprocesado (el antialias es el del navegador); los materiales transparentes usan mezcla normal o premultiplicada, y la mezcla aditiva solo sobre algo opaco.
- **Color:** espacio de trabajo lineal, salida sRGB, `NeutralToneMapping`. Las texturas de color llevan `SRGBColorSpace`; las de datos, ninguno. Los `ShaderMaterial` propios incluyen `<tonemapping_fragment>` y `<colorspace_fragment>`.
- **Sombras:** `castShadow` y `receiveShadow` en lo que toque. El suelo que las recibe ya existe. Para el contacto, `src/three/shared/contactShadow.ts`.
- **Shader de masa compartido:** `src/three/shared/doughMaterial.ts`. Lo escribe el elemento `dough` y lo reutiliza `pizza`. Nadie más lo toca.
- **Uniformes compartidos** (`ctx.uniforms`) por referencia, nunca copiados.
- **`dispose`** libera todo. Se comprueba con `--remount`: geometrías y texturas deben volver al valor inicial.

## Calidad

Tres niveles. El escenario elige uno al empezar y baja, nunca sube, si la media de 75 fotogramas queda por debajo de 50 fps en escritorio o 32 en táctil.

| Nivel | Pixel ratio máx. | Sombra | Geometría y partículas |
|---|---|---|---|
| `high` | 2 | 1024 | 100 % |
| `medium` | 1,5 | 1024 | 50–60 % |
| `low` | 1 | 512 | 25–35 % |

`setQuality` cambia de nivel en caliente, sin recargar la página.

## Presupuesto global

Límites de lo que se ve en pantalla en un momento dado, **contando el pase de sombras** (es lo que da `renderer.info`): menos de 100 llamadas y 200.000 triángulos. Carga inicial de 3D (hero: three + escenario + `dough` + `flour`): menos de 3 MB.

| Elemento | Llamadas | Triángulos en pantalla (`high`) | Descarga con compresión, código y recursos |
|---|---|---|---|
| Escenario y Three.js | 6 | 4 | 250 KB |
| `dough` | 14 | 70.000 | 900 KB en total; 400 KB lo que necesita el hero |
| `flour` | 8 | 12.000, más hasta 20.000 puntos | 150 KB |
| `ingredients` | 24 | 45.000 | 500 KB |
| `oven` | 20 | 25.000 | 300 KB |
| `pizza` | 28 | 75.000 | 900 KB |

Coste por fotograma (`frameMs` del laboratorio, en `high` a 1440 × 900): menos de 6 ms para `dough` y `pizza`, menos de 4 ms para el resto.

La geometría se genera al vuelo o se guarda en `public/3d/<id>/`. Si se guarda: cuantizada, comprimida, y con el script que la genera en `scripts/3d/<id>/`. Texturas grandes, en KTX2; las pequeñas de ruido, por código. Un `init` no bloquea el hilo principal más de 50 ms seguidos: reparte el trabajo o usa un worker.

## Laboratorio

Página aislada, solo en desarrollo: no entra en el build.

    npx vite --port <puerto propio> --strictPort
    http://localhost:<puerto>/pizza/dev/lab.html?el=dough&act=folds&p=0.4&theme=dark&quality=high&yaw=30

Capturas, cifras y fugas (usa la GPU real del equipo):

    node scripts/shoot.mjs --port <puerto> --el dough --act folds --p 0,0.2,0.4 --out <carpeta>
    node scripts/shoot.mjs --port <puerto> --el dough --bench
    node scripts/shoot.mjs --port <puerto> --el dough --remount

Puertos 4311–4319 para agentes. Los 5200, 5300, 5357 y 8080 están ocupados o reservados en Windows. Las capturas van fuera del proyecto.

`window.lab` en la consola: `set({act, p, theme, quality, yaw, pitch, zoom})`, `stats()`, `bench()`, `remount()`.

## Coordinación entre elementos

- **Varios a la vez en el laboratorio:** `?el=ingredients&with=dough` o `--with dough`. Manda la cámara y la luz de `el`; los demás se ocultan en los actos que no tienen.
- **Un solo elemento manda en cámara y luz por acto:** `dough` en `hero`, `mix`, `rest`, `folds`, `cold`, `divide`, `proof` y `stretch`; `ingredients` en `ingredients`; `oven` en `preheat`, `bake1` y `bake2`; `pizza` en los actos que quedan.
- **Horno:** pizza y bandeja no se mueven; se mueve la cavidad. `y = 0` es la superficie de la bandeja. El horno no añade luces: la pizza recibe el grill por `lighting()`.
- **Sombra del suelo:** `Lighting.darkShadow` (0..1) lleva la sombra teñida del suelo a casi negro cuando el suelo es la bandeja. Lo usa `oven` en `bake1` y `bake2`.
- **Esmalte y estrellas:** `src/three/shared/enamel.ts` (lo escribe `oven`) da las posiciones de las motas. `oven` dibuja lo pegado a la pared y `flour` lo que flota.
- **Harina en `mix`:** los brazos sólidos son de `ingredients`; el polvo suelto, de `flour`.
