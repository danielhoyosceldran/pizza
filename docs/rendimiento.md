# Rendimiento

Lighthouse 'mobile' emula un móvil con CPU y red limitadas; no es un móvil real. Mediana de 3 pasadas en móvil, 1 en escritorio. "Local" es `vite preview`, sin CDN ni compresión, así que no se compara directamente con la URL publicada.

| Fecha | Versión | Dónde | Perfil | Rend. | Acces. | LCP | FCP | CLS | TBT | Peso |
|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-26 | `pre-refactor` | publicada | móvil | 95 | 100 | 2,75 s | 1,67 s | 0 | 0 ms | 72 KB |
| 2026-12-26 | `pre-refactor` | publicada | escritorio | 99 | 100 | 0,88 s | 0,56 s | 0 | 0 ms | 72 KB |
| 2026-12-26 | migración a Vite | local | móvil | 97 | 100 | 2,55 s | 1,47 s | 0 | 0 ms | 70 KB |
| 2026-12-26 | migración a Vite | local | escritorio | 100 | 100 | 0,80 s | 0,47 s | 0 | 0 ms | 70 KB |
| 2026-12-26 | migración a Vite (`79a310e`) | publicada | móvil | 95 | 100 | 2,76 s | 1,67 s | 0 | 0 ms | 71 KB |
| 2026-12-26 | migración a Vite (`79a310e`) | publicada | escritorio | 99 | 100 | 0,89 s | 0,57 s | 0 | 0 ms | 71 KB |
| 2026-12-26 | masa 3D sin enlazar (mismo paquete que `178bbd1`) | local, 1 pasada | móvil | 97 | 100 | 2,55 s | 1,47 s | 0 | 0 ms | 70 KB |

## Elementos 3D

Medido en el laboratorio con la GPU integrada de este PC, calidad `high`, 1440 × 900, con otros agentes usando la misma GPU. `frameMs` es la mediana del coste de un fotograma; los 57 fps parecen el tope del navegador de pruebas. **Ningún dato es de un móvil real.**

| Elemento | Acto | fps | frameMs | p95 | Llamadas | Triángulos |
|---|---|---|---|---|---|---|
| `dough` | `mix` | 57 | 2,9 | 3,7 | 9 | 59.528 |
| `dough` | `folds` | 57 | 3,3 | 3,7 | 7 | 44.552 |
| `dough` | `divide` | 57 | 2,9 | 4,1 | 13 | 68.684 |
| `dough` | `proof` | 57 | 2,8 | 3,4 | 10 | 63.754 |
| `dough` | `stretch` | 57 | 4,2 | 5,5 | 10 | 63.754 |
| `ingredients` | `ingredients` | 56 | 3,7 | 4,5 | 18 | 44.890 |
| `ingredients` | `mix` | 57 | 3,1 | 6,4 | 14 | 43.706 |
| `dough` + `ingredients` + `flour` | `mix` | 57 | 3,7 | 4,3 | 18 | 101.798 |
| `oven` | `preheat` | 57 | 3,8 | 5,5 | 9 | 23.678 |
| `oven` | `bake1` | 57 | 3,5 | 3,9 | 10 | 23.696 |
| `oven` | `bake2` | 57 | 3,4–4,0 | 6,3 | 10 | 23.696 |
| `flour` | `hero` | 57 | 3,0 (4,0–4,3 en 0,80–0,84) | 4,8 | 8 | 190 + 16.000 puntos |
| `flour` | `ingredients` | 57 | 2,0 | 3,9 | 7 | 60 + puntos |
| `flour` | `mix` | 57 | 2,8 | 4,0 | 6 | 50 + puntos |
| `flour` | `cold` | 57 | 2,1 | 2,5 | 6 | 8 + 5.760 puntos |
| `pizza` | `bake2` | 47–49 | 3,7 | 4,6 | 18 | 64.508 |
| `pizza` | `finish` | 57 | 4,1 | 4,7 | 25 | 73.194 |
| `pizza` | `ideas` | 57 | 3,9 | 4,3 | 20 | 68.936 |
| `pizza` + `dough` | `stretch` | 57 | 4,1 | 4,8 | 15 | 72.852 |
| `pizza` + `oven` + `dough` | `bake2` | 57 | 5,0 | 5,2 | 23 | 88.196 |

`ingredients`: 23 KB comprimidos según el agente, sin recursos externos, sin fugas al remontar. **Provisional:** con otros agentes en la GPU, tres pasadas dieron 6,0, 5,2 y 3,9 ms, y la escena de referencia pasó de 2,3 a 4,7. Repetir con la máquina libre.

`dough`: 20 KB comprimidos, sin recursos externos; montaje 193 ms, primer fotograma 5 ms, sin fugas al remontar. `proof` dio 3,0 ms al agente y 5,4 a mí con más carga: repetir con la máquina libre.

`pizza` sola en `bake2` pierde fotogramas en el bench justo después de cargar (media de 47–49 fps con fotogramas de 3,7 ms). No se reproduce al recorrer el acto fotograma a fotograma: causa sin demostrar, se repite con la página integrada.

## Maqueta (antes de conectar el 3D)

| Lighthouse local, 1 pasada | Rendimiento | Accesibilidad | LCP | CLS | TBT | Peso |
|---|---|---|---|---|---|---|
| Móvil simulado | 100 | 100 | 1,73 s | 0 | 0 ms | 204 KB |
| Escritorio | 100 | 100 | 0,39 s | 0 | 0 ms | 325 KB |

La página antigua daba en móvil 95, LCP 2,75 s y 72 KB. Pesa más por las letras y las imágenes, y aun así pinta antes.
