# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (1)

- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-18

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 22:06](corridas/2026-12-18_220643_rapidas.md) | ⚡ rápidas | f4c101f* | 646 / **1** | 3 min 39 s | 1 arregladas, −60 % |
| [12-18 21:57](corridas/2026-12-18_215751_rapidas.md) | ⚡ rápidas | f4c101f* | 645 / **2** | 9 min 11 s | 2 arregladas, −4 % |
| [12-18 21:15](corridas/2026-12-18_211541_rapidas.md) | ⚡ rápidas | f4c101f | 643 / **4** | 9 min 36 s | 4 fallas nuevas, +361 % |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
