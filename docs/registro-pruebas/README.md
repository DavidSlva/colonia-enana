# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

**Nada falla ahora.**

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 22:02](corridas/2026-12-18_220206_rapidas.md) | ⚡ rápidas | 2cb0a48* | 648 / 0 | 2 min 9 s | 3 arregladas, −82 % |
| [12-18 21:59](corridas/2026-12-18_215954_rapidas-parcial.md) | ⚡ rápidas (parcial) | 2cb0a48* | 31 / 0 | 35.7 s | 3 arregladas |
| [12-18 21:44](corridas/2026-12-18_214422_rapidas.md) | ⚡ rápidas | 2cb0a48* | 645 / **3** | 12 min 9 s | 3 fallas nuevas, +483 % |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
