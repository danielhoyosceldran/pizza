# Estado

- **Fase actual:** 3, elementos 3D.
- **Aceptado:** fase 0 publicada (`79a310e`). Historia en `docs/historia.md`. Contrato en `docs/contrato-3d.md`; escenario, luz, calidad, cargador y laboratorio en `src/three/` y `dev/`. Elementos `dough` e `ingredients` completos.
- **Pendiente:** elementos `oven`, `pizza`, `flour`; fases 4 y 5. Repetir con la máquina libre las mediciones de `proof`, `ingredients` y `mix` con los dos elementos. Detalles menores de `ingredients`: escalón leve en la línea de agua del vaso y azúcar algo rosado en oscuro.
- **Agentes activos:** horno (`preheat` en oscuro aceptado; corrige tema claro y encuadres), pizza (construyendo; para tras `bake2` para revisión), harina (construyendo; para tras la primera nube para revisión). Reglas comunes de los agentes en la carpeta temporal, `PROYECTO.md`.

## Para el informe final: incoherencias de la receta (sin corregir)

- Los ingredientes de la masa suman unos 818 g, pero 2 bolas de 260 g son 520 g: sobran casi 300 g, más o menos otra bola.
- "~14 h total" incluye 12 h de nevera; con reposos, pliegues, "unas horas" a temperatura ambiente, precalentado y cocción puede quedarse corto.
- "Mida d'un cigró sec / tamaño de un garbanzo seco" para 0,5 g de levadura, y "una punta de cuchara si es seca": no se da la cantidad equivalente en seco.
- "Parmigiano Reggiano" en catalán y "Parmesano Reggiano" en castellano.
