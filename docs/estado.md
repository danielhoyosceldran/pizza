# Estado

- **Fase actual:** 4, integración. Los cinco elementos 3D están aceptados.
- **Aceptado:** fase 0 publicada (`79a310e`). Historia en `docs/historia.md`. Contrato en `docs/contrato-3d.md`; escenario, luz, calidad, cargador y laboratorio en `src/three/` y `dev/`. Elementos `dough`, `ingredients`, `oven`, `flour` y `pizza` completos.
- **Pendiente:** fases 4 y 5. Para la fase 5: en oscuro, el limitador de brillo de la harina corta el tono sobre el montón de `ingredients` 0,1 y a la izquierda de `mix` y `stretch`; `folds` 1 → `cold` 0 no empalma del todo (1–2 % de píxeles, viene de `dough`); `dough` falla si se llama a `setProgress` antes de acabar `init`; sin hacer «pasa la luna» en `cold`. Texto sobre la bandeja en `preheat`, `bake1` y `bake2` sin contraste AA en tema claro (fase 4). Tarea larga de 300–480 ms al arrancar en escritorio, origen sin identificar. Tirón de `pizza` tras cargar, sin causa demostrada. Detalles menores de `ingredients`: escalón leve en la línea de agua del vaso y azúcar algo rosado en oscuro.
- **Agentes activos:** fase 5, ciclo 1, dos revisores que no han construido nada: funcionamiento y rendimiento (`revision/funcional`), y crítica visual y de animación (`revision/visual`), en la carpeta temporal. Fase 4 cerrada y publicada. Pendiente conocido: tirones al hacer scroll nada más cargar; pausa de unos 250 ms al marcar el primer paso; bandeja como rectángulo tenue en bake2 0,97 claro; en 320×568 no caben enteros folds, stretch y bake2.

## Para el informe final: incoherencias de la receta (sin corregir)

- Los ingredientes de la masa suman unos 818 g, pero 2 bolas de 260 g son 520 g: sobran casi 300 g, más o menos otra bola.
- "~14 h total" incluye 12 h de nevera; con reposos, pliegues, "unas horas" a temperatura ambiente, precalentado y cocción puede quedarse corto.
- "Mida d'un cigró sec / tamaño de un garbanzo seco" para 0,5 g de levadura, y "una punta de cuchara si es seca": no se da la cantidad equivalente en seco.
- "Parmigiano Reggiano" en catalán y "Parmesano Reggiano" en castellano.
