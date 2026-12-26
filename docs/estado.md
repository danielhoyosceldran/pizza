# Estado

- **Fase actual:** 3, elementos 3D.
- **Aceptado:** fase 0 publicada (`79a310e`). Historia en `docs/historia.md`. Contrato en `docs/contrato-3d.md`; escenario, luz, calidad, cargador y laboratorio en `src/three/` y `dev/`. Elementos `dough`, `ingredients` y `oven` completos.
- **Pendiente:** elementos `pizza`, `flour`; fases 4 y 5. Texto sobre la bandeja en `preheat`, `bake1` y `bake2` sin contraste AA en tema claro (fase 4). Tarea larga de 300–480 ms al arrancar en escritorio, origen sin identificar. `flour` debe llamar a `visibleSpecks(n, theme)` una vez por tema. Repetir con la máquina libre las mediciones de `proof`, `ingredients` y `mix` con los dos elementos. Detalles menores de `ingredients`: escalón leve en la línea de agua del vaso y azúcar algo rosado en oscuro.
- **Agentes activos:** pizza (`stretch`, `bake1`, `bake2` y `finish` aprobados; grupo A de `ideas` aprobado; termina las 6 restantes, entrega en `pizza/final`), harina (`hero` aprobado con retoques; hace el resto de actos sin parar, entrega en `flour/final`; puede tocar solo la sombra de `dough` en `hero`). Reglas comunes de los agentes en la carpeta temporal, `PROYECTO.md`.

## Para el informe final: incoherencias de la receta (sin corregir)

- Los ingredientes de la masa suman unos 818 g, pero 2 bolas de 260 g son 520 g: sobran casi 300 g, más o menos otra bola.
- "~14 h total" incluye 12 h de nevera; con reposos, pliegues, "unas horas" a temperatura ambiente, precalentado y cocción puede quedarse corto.
- "Mida d'un cigró sec / tamaño de un garbanzo seco" para 0,5 g de levadura, y "una punta de cuchara si es seca": no se da la cantidad equivalente en seco.
- "Parmigiano Reggiano" en catalán y "Parmesano Reggiano" en castellano.
