# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

<<<<<<< HEAD
## Fallan ahora (15)

- ⚡ huertos vivos: costo (meta de la fase 6f) > 500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms · `core/huertos.test.ts` · desde 2026-12-23
- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-23
- ⚡ costo de lo nuevo > el cuarto de cada cama y la vuelta con los deseos siguen dentro de la meta · `core/obras-cuartos.test.ts` · desde 2026-12-23
- ⚡ calidad de los cuartos (regla 6) > cuesta poco: la calidad de un cuarto de 64 casillas, con caché de su geometría · `core/obras-talleres.test.ts` · desde 2026-12-23
- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-23
- ⚡ vida: un siglo > 100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible · `core/people/life.test.ts` · desde 2026-12-23
- ⚡ fase 7, tramo 3: en el mapa, guardar y seguir, costo > con 500 adultos y cinco leyes, la pasada del día cuesta poco · `core/sociedad/leyes.test.ts` · desde 2026-12-23
- ⚡ fase 7, tramo 1: guardar y seguir, costo > con 500 adultos, la pasada del día cuesta poco · `core/sociedad/sociedad.test.ts` · desde 2026-12-23
- ⚡ fase 7, tramo 2: guardar y seguir, costo > con 500 adultos creyentes, la pasada del día sigue costando poco · `core/sociedad/sociedad2.test.ts` · desde 2026-12-23
=======
## Fallan ahora (7)

- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-23
>>>>>>> origin/main
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 el lugar cambia qué se puede hacer (5 años, estrategia simple y adaptada) > mundo: pradera_seca: la adaptada vive; la simple sufre solo donde la tarjeta avisa · `core/partes/mapa-local.lugar-mundo-pradera-seca.slow.test.ts` · desde 2026-12-22

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
<<<<<<< HEAD
| [12-23 23:37](corridas/2026-12-23_233744_rapidas-parcial.md) | ⚡ rápidas (parcial) | e4d4558* | 1 / 0 | 11.2 s | — |
| [12-23 23:36](corridas/2026-12-23_233605_rapidas.md) | ⚡ rápidas | e4d4558* | 1059 / **9** | 16 min 37 s | 9 fallas nuevas, +127 % |
| [12-23 23:18](corridas/2026-12-23_231830_rapidas-parcial.md) | ⚡ rápidas (parcial) | e4d4558* | 1 / 0 | 12.2 s | — |
| [12-23 23:17](corridas/2026-12-23_231758_rapidas-parcial.md) | ⚡ rápidas (parcial) | e4d4558* | 11 / **1** | 19.5 s | 1 fallas nuevas |
| [12-23 23:16](corridas/2026-12-23_231608_rapidas-parcial.md) | ⚡ rápidas (parcial) | e4d4558* | 33 / 0 | 12.5 s | — |
| [12-23 22:56](corridas/2026-12-23_225629_rapidas-parcial.md) | ⚡ rápidas (parcial) | b2030dd* | 21 / 0 | 4.5 s | — |
=======
| [12-23 23:22](corridas/2026-12-23_232236_rapidas-parcial.md) | ⚡ rápidas (parcial) | ccb017c | 43 / 0 | 12.4 s | — |
| [12-23 23:14](corridas/2026-12-23_231450_rapidas-parcial.md) | ⚡ rápidas (parcial) | 7c970d6 | 200 / 0 | 2 min 19 s | — |
| [12-23 23:09](corridas/2026-12-23_230944_rapidas-parcial.md) | ⚡ rápidas (parcial) | 63168ed* | 1 / 0 | 6.4 s | 1 arregladas |
| [12-23 23:09](corridas/2026-12-23_230933_rapidas-parcial.md) | ⚡ rápidas (parcial) | 63168ed* | 40 / **1** | 39.5 s | 2 arregladas |
| [12-23 23:08](corridas/2026-12-23_230841_rapidas.md) | ⚡ rápidas | 63168ed* | 1046 / **3** | 7 min 35 s | 3 fallas nuevas, +4 % |
>>>>>>> origin/main
| [12-23 22:46](corridas/2026-12-23_224640_rapidas.md) | ⚡ rápidas | 08f072b | 1035 / 0 | 7 min 19 s | 2 arregladas, −12 % |
| [12-23 22:25](corridas/2026-12-23_222555_rapidas-parcial.md) | ⚡ rápidas (parcial) | d5ac449 | 9 / **2** | 32.8 s | — |
| [12-23 22:23](corridas/2026-12-23_222347_rapidas-parcial.md) | ⚡ rápidas (parcial) | d5ac449 | 9 / **2** | 28.6 s | — |
| [12-23 22:21](corridas/2026-12-23_222156_rapidas.md) | ⚡ rápidas | d5ac449 | 1033 / **2** | 8 min 18 s | 2 fallas nuevas, +53 % |
| [12-23 22:12](corridas/2026-12-23_221238_rapidas.md) | ⚡ rápidas | 24b7f23* | 1035 / 0 | 5 min 25 s | 1 arregladas, +18 % |
| [12-23 22:07](corridas/2026-12-23_220709_rapidas-parcial.md) | ⚡ rápidas (parcial) | 24b7f23* | 30 / 0 | 606 ms | 1 arregladas |
| [12-23 22:06](corridas/2026-12-23_220627_rapidas.md) | ⚡ rápidas | 24b7f23* | 1034 / **1** | 4 min 37 s | 1 fallas nuevas, 3 arregladas, −35 % |
| [12-23 20:02](corridas/2026-12-23_200217_rapidas-parcial.md) | ⚡ rápidas (parcial) | 7583c03* | 17 / 0 | 3.3 s | — |
| [12-23 20:01](corridas/2026-12-23_200129_rapidas-parcial.md) | ⚡ rápidas (parcial) | 7583c03 | 23 / 0 | 3.2 s | — |
<<<<<<< HEAD
=======
| [12-23 19:59](corridas/2026-12-23_195955_rapidas-parcial.md) | ⚡ rápidas (parcial) | 4f84839* | 33 / 0 | 36.4 s | 3 arregladas |
>>>>>>> origin/main
| [12-23 19:59](corridas/2026-12-23_195912_rapidas.md) | ⚡ rápidas | 4f84839* | 1008 / **3** | 7 min 3 s | 3 fallas nuevas, +30 % |
| [12-23 19:59](corridas/2026-12-23_195906_rapidas.md) | ⚡ rápidas | 4f84839* | 1000 / **1** | 7 min 3 s | 1 fallas nuevas, +84 % |
| [12-23 19:47](corridas/2026-12-23_194708_rapidas.md) | ⚡ rápidas | 4f84839* | 1011 / 0 | 5 min 25 s | +41 % |
| [12-23 18:42](corridas/2026-12-23_184217_rapidas.md) | ⚡ rápidas | 99bb0f5* | 996 / 0 | 3 min 50 s | +22 % |
| [12-22 20:21](corridas/2026-12-22_202133_rapidas.md) | ⚡ rápidas | c42ae34* | 993 / 0 | 3 min 9 s | 1 arregladas, −11 % |
| [12-22 20:07](corridas/2026-12-22_200745_rapidas.md) | ⚡ rápidas | 47fdd7e | 990 / **1** | 3 min 32 s | 2 arregladas, −56 % |
| [12-22 19:50](corridas/2026-12-22_195034_rapidas.md) | ⚡ rápidas | 07c9f3d | 959 / **2** | 6 min 52 s | 1 fallas nuevas, 1 arregladas, +7 % |
| [12-22 19:50](corridas/2026-12-22_195001_rapidas.md) | ⚡ rápidas | 15b3fcc | 962 / **3** | 8 min 2 s | 2 fallas nuevas, 1 arregladas, +25 % |
| [12-22 19:40](corridas/2026-12-22_194051_rapidas.md) | ⚡ rápidas | 62f0881* | 951 / **9** | 14 min 45 s | 8 fallas nuevas, +93 % |
| [12-22 19:19](corridas/2026-12-22_191932_rapidas.md) | ⚡ rápidas | afdab37 | 955 / **2** | 6 min 24 s | 2 fallas nuevas, 1 arregladas, −3 % |
| [12-22 19:06](corridas/2026-12-22_190637_rapidas.md) | ⚡ rápidas | 7ba5aa9 | 934 / **4** | 8 min 17 s | 3 fallas nuevas, 1 arregladas, +16 % |
| [12-22 19:01](corridas/2026-12-22_190132_rapidas.md) | ⚡ rápidas | a49cc24* | 937 / **1** | 6 min 38 s | 1 arregladas, −7 % |
| [12-22 18:45](corridas/2026-12-22_184534_rapidas.md) | ⚡ rápidas | 5d03812* | 926 / **2** | 7 min 7 s | 2 fallas nuevas, +148 % |
| [12-19 13:06](corridas/2026-12-19_130631_rapidas.md) | ⚡ rápidas | 1da8bbc* | 925 / 0 | 2 min 52 s | +1 % |
| [12-19 12:12](corridas/2026-12-19_121210_rapidas.md) | ⚡ rápidas | 0a23804* | 925 / 0 | 2 min 51 s | 2 arregladas, −12 % |
| [12-19 12:00](corridas/2026-12-19_120013_rapidas.md) | ⚡ rápidas | fe8af3a | 913 / **2** | 3 min 15 s | 2 fallas nuevas, +15 % |
| [12-19 11:34](corridas/2026-12-19_113455_rapidas.md) | ⚡ rápidas | 9a2b821 | 902 / 0 | 4 min 10 s | 2 arregladas, −24 % |
| [12-19 11:34](corridas/2026-12-19_113410_rapidas.md) | ⚡ rápidas | 30aacdd | 907 / **1** | 4 min 24 s | 1 arregladas, −20 % |
| [12-19 11:25](corridas/2026-12-19_112558_rapidas.md) | ⚡ rápidas | ea7c4aa | 893 / **2** | 5 min 31 s | 1 fallas nuevas, 1 arregladas, +30 % |
| [12-19 11:07](corridas/2026-12-19_110723_rapidas.md) | ⚡ rápidas | a090e99 | 893 / **2** | 4 min 14 s | 1 fallas nuevas, −20 % |
| [12-19 10:56](corridas/2026-12-19_105657_rapidas.md) | ⚡ rápidas | 2248386 | 894 / **1** | 5 min 19 s | 2 arregladas, −37 % |
| [12-19 10:44](corridas/2026-12-19_104442_rapidas.md) | ⚡ rápidas | 32e478a | 874 / **3** | 8 min 24 s | 3 fallas nuevas, +185 % |
| [12-19 05:07](corridas/2026-12-19_050729_rapidas.md) | ⚡ rápidas | 088bd3c* | 862 / 0 | 2 min 57 s | +3 % |
| [12-19 04:53](corridas/2026-12-19_045325_rapidas.md) | ⚡ rápidas | a5b9e63 | 851 / 0 | 2 min 52 s | 1 arregladas, +11 % |
| [12-19 04:41](corridas/2026-12-19_044102_rapidas.md) | ⚡ rápidas | 4727f1b | 844 / **1** | 2 min 35 s | 1 fallas nuevas, 1 arregladas, −53 % |
| [12-19 04:33](corridas/2026-12-19_043344_rapidas.md) | ⚡ rápidas | d42a943 | 806 / **1** | 4 min 33 s | 2 arregladas, −44 % |
| [12-19 04:30](corridas/2026-12-19_043057_rapidas.md) | ⚡ rápidas | d4cca5c | 804 / **2** | 5 min 28 s | 2 arregladas, −40 % |
| [12-19 04:30](corridas/2026-12-19_043027_rapidas.md) | ⚡ rápidas | c19d43e* | 806 / **1** | 5 min 28 s | 1 fallas nuevas, 3 arregladas, −32 % |
| [12-19 04:23](corridas/2026-12-19_042316_rapidas.md) | ⚡ rápidas | bf7d7d9* | 793 / **4** | 9 min 12 s | 4 fallas nuevas, +386 % |
| [12-19 04:13](corridas/2026-12-19_041357_rapidas.md) | ⚡ rápidas | 2828c9d | 791 / **3** | 8 min 4 s | 1 fallas nuevas, 2 arregladas, +101 % |
| [12-19 04:00](corridas/2026-12-19_040033_rapidas.md) | ⚡ rápidas | bf7d7d9* | 790 / **4** | 4 min 1 s | 4 fallas nuevas, +112 % |
| [12-19 03:41](corridas/2026-12-19_034103_rapidas.md) | ⚡ rápidas | f720516* | 785 / 0 | 1 min 53 s | −12 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
