# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (14)

- ⚡ guardado y costo > la hora del humo y el día del aire con 500 N0 y 10 000 N1 (128×128×10, 40 cuartos con hoguera) · `core/aire.test.ts` · desde 2026-12-22
- ⚡ huertos vivos: costo (meta de la fase 6f) > 500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms · `core/huertos.test.ts` · desde 2026-12-22
- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-22
- ⚡ calidad de los cuartos (regla 6) > cuesta poco: la calidad de un cuarto de 64 casillas, con caché de su geometría · `core/obras-talleres.test.ts` · desde 2026-12-22
- ⚡ el plano de la colonia (ficha 15) > costo (cimiento 7): con 500 enanos y la ventana más grande, la pasada del día cabe en la meta · `core/plano.test.ts` · desde 2026-12-22
- ⚡ eventos: rendimiento > 500 colonos: métricas + encargos + director < 0,1 ms por tick de media, mientras se excava · `core/events/perf.test.ts` · desde 2026-12-22
- ⚡ vida: un siglo > 100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible · `core/people/life.test.ts` · desde 2026-12-22
- ⚡ fase 7, tramo 1: guardar y seguir, costo > con 500 adultos, la pasada del día cuesta poco · `core/sociedad/sociedad.test.ts` · desde 2026-12-22
- ⚡ fase 7, tramo 2: guardar y seguir, costo > con 500 adultos creyentes, la pasada del día sigue costando poco · `core/sociedad/sociedad2.test.ts` · desde 2026-12-22
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-22 19:40](corridas/2026-12-22_194051_rapidas.md) | ⚡ rápidas | 62f0881* | 951 / **9** | 14 min 45 s | 8 fallas nuevas, +93 % |
| [12-22 19:07](corridas/2026-12-22_190717_rapidas-parcial.md) | ⚡ rápidas (parcial) | 7ba5aa9 | 52 / 0 | 34.7 s | 4 arregladas |
| [12-22 19:06](corridas/2026-12-22_190637_rapidas.md) | ⚡ rápidas | 7ba5aa9 | 934 / **4** | 8 min 17 s | 3 fallas nuevas, 1 arregladas, +16 % |
| [12-22 19:01](corridas/2026-12-22_190145_rapidas-parcial.md) | ⚡ rápidas (parcial) | a49cc24* | 1 / 0 | 7.0 s | 1 arregladas |
| [12-22 19:01](corridas/2026-12-22_190132_rapidas.md) | ⚡ rápidas | a49cc24* | 937 / **1** | 6 min 38 s | 1 arregladas, −7 % |
| [12-22 18:47](corridas/2026-12-22_184725_rapidas-parcial.md) | ⚡ rápidas (parcial) | 5d03812* | 11 / 0 | 16.2 s | 2 arregladas |
| [12-22 18:45](corridas/2026-12-22_184534_rapidas.md) | ⚡ rápidas | 5d03812* | 926 / **2** | 7 min 7 s | 2 fallas nuevas, +148 % |
| [12-22 18:38](corridas/2026-12-22_183800_rapidas-parcial.md) | ⚡ rápidas (parcial) | 5d03812* | 186 / 0 | 26.3 s | — |
| [12-19 13:06](corridas/2026-12-19_130631_rapidas.md) | ⚡ rápidas | 1da8bbc* | 925 / 0 | 2 min 52 s | +1 % |
| [12-19 12:12](corridas/2026-12-19_121210_rapidas.md) | ⚡ rápidas | 0a23804* | 925 / 0 | 2 min 51 s | 2 arregladas, −12 % |
| [12-19 12:04](corridas/2026-12-19_120455_rapidas-parcial.md) | ⚡ rápidas (parcial) | 0a23804* | 10 / 0 | 6.2 s | — |
| [12-19 12:01](corridas/2026-12-19_120103_rapidas-parcial.md) | ⚡ rápidas (parcial) | fe8af3a | 23 / 0 | 27.9 s | 2 arregladas |
| [12-19 12:00](corridas/2026-12-19_120013_rapidas.md) | ⚡ rápidas | fe8af3a | 913 / **2** | 3 min 15 s | 2 fallas nuevas, +15 % |
| [12-19 11:34](corridas/2026-12-19_113455_rapidas.md) | ⚡ rápidas | 9a2b821 | 902 / 0 | 4 min 10 s | 2 arregladas, −24 % |
| [12-19 11:34](corridas/2026-12-19_113427_rapidas-parcial.md) | ⚡ rápidas (parcial) | 30aacdd | 10 / 0 | 11.0 s | 1 arregladas |
| [12-19 11:34](corridas/2026-12-19_113410_rapidas.md) | ⚡ rápidas | 30aacdd | 907 / **1** | 4 min 24 s | 1 arregladas, −20 % |
| [12-19 11:25](corridas/2026-12-19_112558_rapidas.md) | ⚡ rápidas | ea7c4aa | 893 / **2** | 5 min 31 s | 1 fallas nuevas, 1 arregladas, +30 % |
| [12-19 11:09](corridas/2026-12-19_110906_rapidas-parcial.md) | ⚡ rápidas (parcial) | a090e99 | 28 / 0 | 14.1 s | 2 arregladas |
| [12-19 11:07](corridas/2026-12-19_110723_rapidas.md) | ⚡ rápidas | a090e99 | 893 / **2** | 4 min 14 s | 1 fallas nuevas, −20 % |
| [12-19 10:57](corridas/2026-12-19_105712_rapidas-parcial.md) | ⚡ rápidas (parcial) | 2248386 | 1 / 0 | 6.8 s | 1 arregladas |
| [12-19 10:56](corridas/2026-12-19_105657_rapidas.md) | ⚡ rápidas | 2248386 | 894 / **1** | 5 min 19 s | 2 arregladas, −37 % |
| [12-19 10:45](corridas/2026-12-19_104521_rapidas-parcial.md) | ⚡ rápidas (parcial) | 32e478a | 34 / 0 | 35.7 s | 3 arregladas |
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
| [12-19 03:37](corridas/2026-12-19_033715_rapidas.md) | ⚡ rápidas | 95a16d8* | 775 / 0 | 1 min 54 s | −12 % |
| [12-19 03:26](corridas/2026-12-19_032659_rapidas.md) | ⚡ rápidas | b1a7aeb* | 785 / 0 | 2 min 9 s | −1 % |
| [12-19 03:20](corridas/2026-12-19_032049_rapidas.md) | ⚡ rápidas | feb1058* | 775 / 0 | 2 min 10 s | −21 % |
| [12-19 03:10](corridas/2026-12-19_031009_rapidas.md) | ⚡ rápidas | 1faf6ee* | 766 / 0 | 2 min 44 s | +9 % |
| [12-19 03:05](corridas/2026-12-19_030554_rapidas.md) | ⚡ rápidas | 27b5c86* | 755 / 0 | 2 min 10 s | +33 % |
| [12-19 03:03](corridas/2026-12-19_030305_rapidas.md) | ⚡ rápidas | 4de592f* | 756 / 0 | 2 min 30 s | +40 % |
| [12-19 02:40](corridas/2026-12-19_024022_rapidas.md) | ⚡ rápidas | 27b5c86* | 752 / 0 | 1 min 47 s | +10 % |
| [12-19 02:36](corridas/2026-12-19_023627_rapidas.md) | ⚡ rápidas | 7a64852* | 744 / 0 | 1 min 46 s | +0 % |
| [12-19 02:26](corridas/2026-12-19_022615_rapidas.md) | ⚡ rápidas | b79ec22* | 744 / 0 | 1 min 46 s | 10 arregladas, +0 % |
| [12-19 02:10](corridas/2026-12-19_021014_rapidas.md) | ⚡ rápidas | b79ec22* | 727 / **10** | 1 min 46 s | 10 fallas nuevas, +2 % |
| [12-19 01:51](corridas/2026-12-19_015138_rapidas.md) | ⚡ rápidas | b79ec22* | 745 / 0 | 1 min 37 s | −6 % |
| [12-19 01:17](corridas/2026-12-19_011718_rapidas.md) | ⚡ rápidas | 4a5298b | 737 / 0 | 1 min 43 s | 1 arregladas, −48 % |
| [12-19 01:14](corridas/2026-12-19_011424_rapidas.md) | ⚡ rápidas | 34daf13* | 730 / 0 | 1 min 46 s | 1 arregladas, −50 % |
| [12-19 01:12](corridas/2026-12-19_011215_rapidas.md) | ⚡ rápidas | 34daf13* | 729 / **1** | 3 min 34 s | 1 arregladas, −13 % |
| [12-19 01:11](corridas/2026-12-19_011150_rapidas.md) | ⚡ rápidas | 513ef27 | 727 / **1** | 3 min 20 s | 1 arregladas, −12 % |
| [12-19 01:05](corridas/2026-12-19_010549_rapidas.md) | ⚡ rápidas | 34daf13* | 726 / **2** | 3 min 47 s | 2 fallas nuevas, 1 arregladas, +83 % |
| [12-19 01:05](corridas/2026-12-19_010517_rapidas.md) | ⚡ rápidas | 34daf13* | 720 / **2** | 4 min 5 s | 2 fallas nuevas, +150 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
