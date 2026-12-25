# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (11)

- ⚡ 11f · la conquista > se alza con guarnición: solo el choque hiere; en calmo nadie muere · `core/conquista/conquista.test.ts` · desde 2026-12-25
- ⚡ 11g · cuentas puras > el cuarto cierra solo sin escaleras, sin techo abierto, bajo tierra y sin pasar del tope · `core/sellado/sellado.test.ts` · desde 2026-12-25
- ⚡ paso de era: datos > el Asentamiento pide 4 hechos y tiene 3 formas con lo que abren, cuestan y pierden; el Bronce se juega y es la última era (sin salida) · `core/eras/paso.test.ts` · desde 2026-12-25
- ⚡ 11·0 · los saberes de las eras 7 a 9 (datos sin abrir) > van al final de SABER_FUTURO, con ids únicos, ninguno indagable hoy, y lo que piden existe · `core/industria/contrato.test.ts` · desde 2026-12-25
- ⚡ 11·0 · los saberes de las eras 7 a 9 (datos sin abrir) > las eras 7 a 9 no están en ERAS y siguen a las de la fase 10 · `core/industria/contrato.test.ts` · desde 2026-12-25
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ECON-01: la comida por cabeza al final del otoño (fase 6f) > semilla 2 · `core/partes/comida.semilla-1+semilla-2.slow.test.ts` · desde 2026-12-24

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-25 02:38](corridas/2026-12-25_023802_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf2f3eb* | 22 / 0 | 11.9 s | — |
| [12-25 02:37](corridas/2026-12-25_023745_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf2f3eb* | 99 / **1** | 46.0 s | 1 fallas nuevas |
| [12-25 02:36](corridas/2026-12-25_023653_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf2f3eb* | 15 / 0 | 26.4 s | — |
| [12-25 02:31](corridas/2026-12-25_023116_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf2f3eb | 230 / **1** | 2 min 38 s | 1 fallas nuevas |
| [12-25 02:22](corridas/2026-12-25_022224_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 28 / 0 | 19.3 s | — |
| [12-25 02:16](corridas/2026-12-25_021657_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 169 / 0 | 35.8 s | — |
| [12-25 02:15](corridas/2026-12-25_021551_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 149 / **2** | 47.6 s | 2 fallas nuevas |
| [12-25 02:10](corridas/2026-12-25_021054_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 32 / 0 | 35.5 s | 1 arregladas |
| [12-25 02:08](corridas/2026-12-25_020811_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 17 / 0 | 17.7 s | — |
| [12-25 02:07](corridas/2026-12-25_020746_rapidas-parcial.md) | ⚡ rápidas (parcial) | 6bcda9c* | 223 / **1** | 4 min 23 s | 1 fallas nuevas |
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
