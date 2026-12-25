# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (8)

- ⚡ 11f · la conquista > se alza con guarnición: solo el choque hiere; en calmo nadie muere · `core/conquista/conquista.test.ts` · desde 2026-12-25
- ⚡ 11g · cuentas puras > el cuarto cierra solo sin escaleras, sin techo abierto, bajo tierra y sin pasar del tope · `core/sellado/sellado.test.ts` · desde 2026-12-25
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ECON-01: la comida por cabeza al final del otoño (fase 6f) > semilla 2 · `core/partes/comida.semilla-1+semilla-2.slow.test.ts` · desde 2026-12-24

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-25 01:18](corridas/2026-12-25_011824_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 117 / 0 | 1 min 3 s | — |
| [12-25 01:17](corridas/2026-12-25_011716_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 15 / 0 | 5.5 s | — |
| [12-25 01:17](corridas/2026-12-25_011705_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 149 / **1** | 19.2 s | 1 fallas nuevas |
| [12-25 01:15](corridas/2026-12-25_011556_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 17 / 0 | 7.0 s | — |
| [12-25 01:15](corridas/2026-12-25_011543_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 0 / **1** | 5.1 s | 1 fallas nuevas |
| [12-25 01:15](corridas/2026-12-25_011529_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 16 / **1** | 5.7 s | 1 fallas nuevas |
| [12-25 01:15](corridas/2026-12-25_011513_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 15 / **2** | 6.6 s | 2 fallas nuevas |
| [12-25 01:14](corridas/2026-12-25_011450_rapidas-parcial.md) | ⚡ rápidas (parcial) | 1eb853d* | 7 / **10** | 4.9 s | 10 fallas nuevas |
| [12-25 00:58](corridas/2026-12-25_005853_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 30 / 0 | 10.3 s | — |
| [12-25 00:57](corridas/2026-12-25_005705_rapidas-parcial.md) | ⚡ rápidas (parcial) | d289e4a* | 26 / 0 | 10.1 s | — |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
