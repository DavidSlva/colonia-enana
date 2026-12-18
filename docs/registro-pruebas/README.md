# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

**Nada falla ahora.**

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 22:18](corridas/2026-12-18_221832_rapidas.md) | ⚡ rápidas | 5f16336* | 640 / 0 | 2 min 25 s | 4 arregladas, −76 % |
| [12-18 21:55](corridas/2026-12-18_215554_rapidas.md) | ⚡ rápidas | 5f16336* | 636 / **4** | 9 min 58 s | 3 fallas nuevas, +122 % |
| [12-18 20:53](corridas/2026-12-18_205309_rapidas.md) | ⚡ rápidas | 5f16336* | 637 / **1** | 4 min 30 s | 1 fallas nuevas, 1 arregladas, +74 % |
| [12-18 20:47](corridas/2026-12-18_204736_rapidas.md) | ⚡ rápidas | 5f16336 | 637 / **1** | 2 min 36 s | 1 fallas nuevas, 2 arregladas, +16 % |
| [12-18 19:58](corridas/2026-12-18_195820_rapidas.md) | ⚡ rápidas | 2cb0a48* | 636 / **2** | 2 min 14 s | 2 fallas nuevas, +7 % |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
