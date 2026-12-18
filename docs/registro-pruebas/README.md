# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (2)

- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-18
- ⚡ generador del mundo > es rápido (presupuesto del teléfono: 300 ms; en el servidor, menos de 100) · `core/world/world.test.ts` · desde 2026-12-18

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 21:46](corridas/2026-12-18_214603_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 0 / **2** | 12.0 s | — |
| [12-18 21:24](corridas/2026-12-18_212417_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 29 / **2** | 1 min 21 s | 1 arregladas |
| [12-18 21:22](corridas/2026-12-18_212247_rapidas.md) | ⚡ rápidas | e10d5b3* | 643 / **3** | 10 min 35 s | 1 fallas nuevas, +42 % |
| [12-18 21:03](corridas/2026-12-18_210322_rapidas.md) | ⚡ rápidas | e10d5b3* | 643 / **3** | 7 min 27 s | 3 fallas nuevas, +258 % |
| [12-18 20:53](corridas/2026-12-18_205314_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 8 / 0 | 2.8 s | — |
| [12-18 20:53](corridas/2026-12-18_205302_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 23 / **1** | 3.7 s | 1 fallas nuevas |
| [12-18 20:50](corridas/2026-12-18_205017_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 4 / 0 | 3.7 s | — |
| [12-18 20:49](corridas/2026-12-18_204959_rapidas-parcial.md) | ⚡ rápidas (parcial) | e10d5b3* | 14 / **2** | 5.1 s | 2 fallas nuevas |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
