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
