# Estado

- **Fase actual:** 3, elementos 3D.
- **Aceptado:** fase 0 publicada (`79a310e`). Historia en `docs/historia.md`. Contrato en `docs/contrato-3d.md`; escenario, luz, calidad, cargador y laboratorio en `src/three/` y `dev/`. Elementos `dough` e `ingredients` completos.
- **Pendiente:** elementos `oven`, `pizza`, `flour`; fases 4 y 5. Repetir con la máquina libre las mediciones de `proof`, `ingredients` y `mix` con los dos elementos. Detalles menores de `ingredients`: escalón leve en la línea de agua del vaso y azúcar algo rosado en oscuro.
- **Agentes activos:** horno (aspecto y cifras aprobados; quita la cavidad translúcida de `bake1` 0.1 y `bake2` 0.12, entrega en `oven/final3` y se acepta), pizza (aspecto aprobado; corrige borde, queso a medio fundir, tomate, aceite y arranque, hace `finish` y para antes de `ideas`, entrega en `pizza/hito2`), harina (termina la primera nube y para, entrega en `flour/hito1`). Reglas comunes de los agentes en la carpeta temporal, `PROYECTO.md`.

## Para el informe final: incoherencias de la receta (sin corregir)

- Los ingredientes de la masa suman unos 818 g, pero 2 bolas de 260 g son 520 g: sobran casi 300 g, más o menos otra bola.
- "~14 h total" incluye 12 h de nevera; con reposos, pliegues, "unas horas" a temperatura ambiente, precalentado y cocción puede quedarse corto.
- "Mida d'un cigró sec / tamaño de un garbanzo seco" para 0,5 g de levadura, y "una punta de cuchara si es seca": no se da la cantidad equivalente en seco.
- "Parmigiano Reggiano" en catalán y "Parmesano Reggiano" en castellano.
