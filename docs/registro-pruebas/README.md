# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (7)

- ⚡ 11f · la conquista > se alza con guarnición: solo el choque hiere; en calmo nadie muere · `core/conquista/conquista.test.ts` · desde 2026-12-25
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ECON-01: la comida por cabeza al final del otoño (fase 6f) > semilla 2 · `core/partes/comida.semilla-1+semilla-2.slow.test.ts` · desde 2026-12-24

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-25 01:19](corridas/2026-12-25_011926_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 69 / 0 | 52.7 s | — |
| [12-25 00:58](corridas/2026-12-25_005853_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 30 / 0 | 10.3 s | — |
| [12-25 00:57](corridas/2026-12-25_005705_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 26 / 0 | 10.1 s | — |
| [12-25 00:56](corridas/2026-12-25_005646_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 37 / 0 | 16.2 s | — |
| [12-25 00:56](corridas/2026-12-25_005610_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 51 / 0 | 1 min 32 s | — |
| [12-25 00:55](corridas/2026-12-25_005551_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 77 / **1** | 1 min 10 s | 1 fallas nuevas |
| [12-25 00:54](corridas/2026-12-25_005407_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 2 / 0 | 10.3 s | — |
| [12-25 00:53](corridas/2026-12-25_005341_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 11 / 0 | 14.4 s | — |
| [12-25 00:53](corridas/2026-12-25_005329_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 28 / 0 | 22.0 s | — |
| [12-25 00:53](corridas/2026-12-25_005315_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 1 / 0 | 14.2 s | — |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
