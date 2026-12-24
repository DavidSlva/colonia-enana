# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (27)

- ⚡ vista 3D: el registro de marcas no cambia la partida > mirar en 3D, guardar y seguir es igual a no mirar ni guardar (stateHash) · `client/tres-worker.test.ts` · desde 2026-12-24
- ⚡ guardado y costo > la hora del humo y el día del aire con 500 N0 y 10 000 N1 (128×128×10, 40 cuartos con hoguera) · `core/aire.test.ts` · desde 2026-12-24
- ⚡ la colonia baja y abre sus salas (cava.ts) > costo (cimiento 7): la pasada del día y la validación caben con 500 enanos · `core/cava.test.ts` · desde 2026-12-24
- ⚡ CAVA-02: mover una sala con el dedo > la prueba no cambia la partida y dice lo que bloquea; confirmar la mueve, empieza enseguida y la cavan ahí · `core/cava2.test.ts` · desde 2026-12-24
- ⚡ huertos vivos: costo (meta de la fase 6f) > 500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms · `core/huertos.test.ts` · desde 2026-12-24
- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-24
- ⚡ mapa local: lugar por defecto > se genera rápido (128×128×10, la meta en el teléfono es < 500 ms) · `core/mapa-local.test.ts` · desde 2026-12-24
- ⚡ calidad de los cuartos (regla 6) > cuesta poco: la calidad de un cuarto de 64 casillas, con caché de su geometría · `core/obras-talleres.test.ts` · desde 2026-12-24
- ⚡ costo (cimiento 7) > con 500 camas: la hoguera (13 × 13) y la revisión de la tina caben de sobra en el día · `core/sitio.test.ts` · desde 2026-12-24
- ⚡ fauna fantástica (C1): guardar y seguir, determinismo, guardado y costo > costo: fauna fantástica llena con 500 colonos · `core/criaturas/fauna.test.ts` · desde 2026-12-24
- ⚡ C5b–d · guardar y seguir, determinismo, sin criaturas y costo > cuesta poco: la foto 3D y la materia del trato · `core/criaturas/piezas.test.ts` · desde 2026-12-24
- ⚡ costo (prueba 10, cimiento 7) > un choque de 60 contra 40 con 500 N0 + 10 000 N1: el tick con lance y la media del día · `core/defensa/defensa.test.ts` · desde 2026-12-24
- ⚡ MD1 · la escalera: aviso con sus días, castigo espejo, expiar (T3 corta) > una ofensa con el dios enojado avisa; el castigo llega a los días de la dificultad, después del aviso · `core/dioses/dioses.test.ts` · desde 2026-12-24
- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-24
- ⚡ REV3-09: hambruna (en calmo; un juego desquiciado, 2026-12-24: clásico y Desquiciado no frenan) > C3 en clásico: en hambruna la carta sola sigue siendo la prudente (la que menos comida cuesta) · `core/events/repeticion.test.ts` · desde 2026-12-24
- ⚡ historia previa: el generador > cuesta poco: la historia larga (1000 años) en menos de 300 ms aquí (el teléfono, unas 4 veces más) · `core/historia/historia.test.ts` · desde 2026-12-24
- ⚡ vida: un siglo > 100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible · `core/people/life.test.ts` · desde 2026-12-24
- ⚡ fase 7, tramo 3: en el mapa, guardar y seguir, costo > con 500 adultos y cinco leyes, la pasada del día cuesta poco · `core/sociedad/leyes.test.ts` · desde 2026-12-24
- ⚡ fase 7, tramo 1: guardar y seguir, costo > con 500 adultos, la pasada del día cuesta poco · `core/sociedad/sociedad.test.ts` · desde 2026-12-24
- ⚡ fase 7, tramo 2: guardar y seguir, costo > con 500 adultos creyentes, la pasada del día sigue costando poco · `core/sociedad/sociedad2.test.ts` · desde 2026-12-24
- … y 7 más

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-24 17:28](corridas/2026-12-24_172832_rapidas.md) | ⚡ rápidas | ada5d90* | 1411 / **22** | 79 min 14 s | 11 fallas nuevas, 1 arregladas, +194 % |
| [12-24 14:31](corridas/2026-12-24_143133_rapidas-parcial.md) | ⚡ rápidas (parcial) | 9932e18 | 0 / **10** | 56.6 s | — |
| [12-24 14:30](corridas/2026-12-24_143030_lentas-parcial.md) | 🐢 lentas (parcial) | 9932e18 | 0 / 0 | 17.0 s | — |
| [12-24 14:30](corridas/2026-12-24_143011_rapidas-parcial.md) | ⚡ rápidas (parcial) | 9932e18 | 1 / **10** | 1 min 24 s | 1 arregladas |
| [12-24 14:26](corridas/2026-12-24_142650_rapidas.md) | ⚡ rápidas | 9932e18 | 1419 / **12** | 26 min 56 s | 12 fallas nuevas, +265 % |
| [12-24 13:55](corridas/2026-12-24_135535_rapidas-parcial.md) | ⚡ rápidas (parcial) | ed703c9* | 43 / 0 | 36.3 s | — |
| [12-24 12:31](corridas/2026-12-24_123106_rapidas.md) | ⚡ rápidas | 94fdf3e | 1416 / 0 | 7 min 22 s | 1 arregladas, −6 % |
| [12-24 11:13](corridas/2026-12-24_111329_rapidas-parcial.md) | ⚡ rápidas (parcial) | 951b0a3 | 0 / **1** | 731 ms | — |
| [12-24 11:11](corridas/2026-12-24_111100_rapidas.md) | ⚡ rápidas | 951b0a3 | 1415 / **1** | 7 min 52 s | 1 fallas nuevas, −0 % |
| [12-24 11:03](corridas/2026-12-24_110303_rapidas-parcial.md) | ⚡ rápidas (parcial) | 951b0a3 | 118 / 0 | 1 min 19 s | — |
| [12-24 10:08](corridas/2026-12-24_100818_rapidas-parcial.md) | ⚡ rápidas (parcial) | 4592c2d* | 205 / 0 | 17.1 s | — |
| [12-24 10:05](corridas/2026-12-24_100558_rapidas-parcial.md) | ⚡ rápidas (parcial) | 4592c2d* | 30 / 0 | 928 ms | — |
| [12-24 09:24](corridas/2026-12-24_092438_rapidas.md) | ⚡ rápidas | 9214c11* | 1413 / 0 | 7 min 53 s | +2 % |
| [12-24 08:28](corridas/2026-12-24_082855_rapidas.md) | ⚡ rápidas | dd4a4a9* | 1413 / 0 | 7 min 44 s | 4 arregladas, −5 % |
| [12-24 08:12](corridas/2026-12-24_081237_rapidas-parcial.md) | ⚡ rápidas (parcial) | 9fdd445 | 112 / 0 | 2 min 28 s | — |
| [12-24 08:08](corridas/2026-12-24_080825_lentas-parcial.md) | 🐢 lentas (parcial) | 9fdd445 | 1 / 0 | 2 min 8 s | — |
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

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
