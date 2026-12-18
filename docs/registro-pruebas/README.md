# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (2)

- ⚡ variedad del director > 10 semillas × 60 días: ≥ 15 plantillas por semilla y poco solapamiento · `core/events/variedad.test.ts` · desde 2026-12-18
- ⚡ vida: un siglo > 100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible · `core/people/life.test.ts` · desde 2026-12-18

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-18 19:58](corridas/2026-12-18_195820_rapidas.md) | ⚡ rápidas | 2cb0a48* | 636 / **2** | 2 min 14 s | 2 fallas nuevas, +7 % |
| [12-18 19:44](corridas/2026-12-18_194444_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 5 s | −1 % |
| [12-18 19:42](corridas/2026-12-18_194207_lentas.md) | 🐢 lentas | 93edd82* | 51 / 0 | 11 min 27 s | primera |
| [12-18 19:29](corridas/2026-12-18_192948_rapidas.md) | ⚡ rápidas | 93edd82* | 638 / 0 | 2 min 7 s | primera |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
