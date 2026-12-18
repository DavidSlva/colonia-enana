# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (2)

- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-18
- ⚡ generador del mundo > es rápido (presupuesto del teléfono: 300 ms; en el servidor, menos de 100) · `core/world/world.test.ts` · desde 2026-12-18

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 21:50](corridas/2026-12-18_215053_rapidas-parcial.md) | ⚡ rápidas (parcial) | 150327d* | 1 / **2** | 47.8 s | 1 arregladas |
| [12-18 21:48](corridas/2026-12-18_214824_rapidas.md) | ⚡ rápidas | 150327d* | 648 / **3** | 12 min 10 s | 3 fallas nuevas, +484 % |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
