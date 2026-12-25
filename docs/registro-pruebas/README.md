# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (10)

- ⚡ 11f · la conquista > se alza con guarnición: solo el choque hiere; en calmo nadie muere · `core/conquista/conquista.test.ts` · desde 2026-12-25
- ⚡ 11g · cuentas puras > el cuarto cierra solo sin escaleras, sin techo abierto, bajo tierra y sin pasar del tope · `core/sellado/sellado.test.ts` · desde 2026-12-25
- ⚡ auditoría fase 2: personas > solo quedan sin emitir los pensamientos marcados como pendientes (#11) · `core/people/auditoria.test.ts` · desde 2026-12-25
- ⚡ estaciones: sin órdenes se sufre, pero con aviso > con un huerto (lo que alcanza la piedra) no hay aviso y nadie muere en un año · `core/systems/estaciones.test.ts` · desde 2026-12-25
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ECON-01: la comida por cabeza al final del otoño (fase 6f) > semilla 2 · `core/partes/comida.semilla-1+semilla-2.slow.test.ts` · desde 2026-12-24

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-25 03:08](corridas/2026-12-25_030832_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 149 / 0 | 1 min 32 s | 2 arregladas |
| [12-25 03:04](corridas/2026-12-25_030417_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 5 / **1** | 9.1 s | — |
| [12-25 03:04](corridas/2026-12-25_030404_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 59 / **2** | 16.2 s | 1 fallas nuevas |
| [12-25 02:58](corridas/2026-12-25_025849_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 0 / **1** | 6.2 s | 1 fallas nuevas |
| [12-25 02:58](corridas/2026-12-25_025842_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 2 / **1** | 6.0 s | 1 fallas nuevas |
| [12-25 02:58](corridas/2026-12-25_025827_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 245 / **2** | 1 min 13 s | 2 fallas nuevas, 2 arregladas |
| [12-25 02:56](corridas/2026-12-25_025637_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 5 / **1** | 15.6 s | — |
| [12-25 02:56](corridas/2026-12-25_025612_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 46 / **1** | 1 min 9 s | — |
| [12-25 02:51](corridas/2026-12-25_025129_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 0 / **1** | 10.0 s | 1 fallas nuevas |
| [12-25 02:50](corridas/2026-12-25_025059_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6f850dc* | 163 / **2** | 1 min 58 s | 2 fallas nuevas, 2 arregladas |
| [12-25 00:56](corridas/2026-12-25_005647_rapidas.md) | ⚡ rápidas | 35002ab* | 1549 / **7** | 22 min 8 s | 7 fallas nuevas, +157 % |
| [12-24 20:58](corridas/2026-12-24_205806_rapidas.md) | ⚡ rápidas | a0d92f9 | 1552 / 0 | 8 min 37 s | −14 % |
| [12-24 20:25](corridas/2026-12-24_202531_rapidas.md) | ⚡ rápidas | 01d76ed | 1550 / 0 | 10 min 2 s | 1 arregladas, +11 % |
| [12-24 19:44](corridas/2026-12-24_194435_rapidas.md) | ⚡ rápidas | e3a24c0 | 1521 / **7** | 19 min 34 s | 3 fallas nuevas, 1 arregladas, +13 % |
| [12-24 19:09](corridas/2026-12-24_190949_rapidas.md) | ⚡ rápidas | 44f0340 | 1495 / **5** | 17 min 22 s | 12 arregladas, −76 % |
| [12-24 15:34](corridas/2026-12-24_153408_rapidas.md) | ⚡ rápidas | 6667acb | 1431 / **11** | 47 min 9 s | 1 fallas nuevas, 2 arregladas, +75 % |
| [12-24 14:26](corridas/2026-12-24_142650_rapidas.md) | ⚡ rápidas | 9932e18 | 1419 / **12** | 26 min 56 s | 12 fallas nuevas, +265 % |
| [12-24 12:31](corridas/2026-12-24_123106_rapidas.md) | ⚡ rápidas | 94fdf3e | 1416 / 0 | 7 min 22 s | 1 arregladas, −6 % |
| [12-24 11:11](corridas/2026-12-24_111100_rapidas.md) | ⚡ rápidas | 951b0a3 | 1415 / **1** | 7 min 52 s | 1 fallas nuevas, −0 % |
| [12-24 09:24](corridas/2026-12-24_092438_rapidas.md) | ⚡ rápidas | 9214c11* | 1413 / 0 | 7 min 53 s | +2 % |
| [12-24 08:28](corridas/2026-12-24_082855_rapidas.md) | ⚡ rápidas | dd4a4a9* | 1413 / 0 | 7 min 44 s | 4 arregladas, −5 % |
| [12-24 05:51](corridas/2026-12-24_055148_rapidas.md) | ⚡ rápidas | 71ee6cd | 1391 / **4** | 8 min 10 s | 2 fallas nuevas, 1 arregladas, +3 % |
| [12-24 05:42](corridas/2026-12-24_054202_rapidas.md) | ⚡ rápidas | a2d104e* | 1380 / **3** | 7 min 55 s | 4 arregladas, −0 % |
| [12-24 05:26](corridas/2026-12-24_052627_rapidas.md) | ⚡ rápidas | a2d104e | 1376 / **7** | 7 min 56 s | 7 fallas nuevas, 1 arregladas, +16 % |
| [12-24 03:41](corridas/2026-12-24_034158_rapidas.md) | ⚡ rápidas | efcea27* | 1330 / **1** | 6 min 51 s | +5 % |
| [12-24 01:02](corridas/2026-12-24_010222_rapidas.md) | ⚡ rápidas | 507d189 | 1167 / **6** | 8 min 58 s | 5 fallas nuevas, 1 arregladas, +26 % |
| [12-23 23:08](corridas/2026-12-23_230841_rapidas.md) | ⚡ rápidas | 63168ed* | 1046 / **3** | 7 min 35 s | 3 fallas nuevas, +4 % |
| [12-23 22:46](corridas/2026-12-23_224640_rapidas.md) | ⚡ rápidas | 08f072b | 1035 / 0 | 7 min 19 s | 2 arregladas, −12 % |
| [12-23 22:21](corridas/2026-12-23_222156_rapidas.md) | ⚡ rápidas | d5ac449 | 1033 / **2** | 8 min 18 s | 2 fallas nuevas, +53 % |
| [12-23 22:12](corridas/2026-12-23_221238_rapidas.md) | ⚡ rápidas | 24b7f23* | 1035 / 0 | 5 min 25 s | 1 arregladas, +18 % |
| [12-23 22:06](corridas/2026-12-23_220627_rapidas.md) | ⚡ rápidas | 24b7f23* | 1034 / **1** | 4 min 37 s | 1 fallas nuevas, 3 arregladas, −35 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
