# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

<<<<<<< HEAD
## Fallan ahora (8)
=======
## Fallan ahora (5)
>>>>>>> origin/main

- ⚡ guardado y costo > la hora del humo y el día del aire con 500 N0 y 10 000 N1 (128×128×10, 40 cuartos con hoguera) · `core/aire.test.ts` · desde 2026-12-19
- ⚡ huertos vivos: costo (meta de la fase 6f) > 500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms · `core/huertos.test.ts` · desde 2026-12-19
- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-19
- ⚡ ciudad dormida: tasas y paso diario > fidelidad (semilla 1): un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/ciudades.test.ts` · desde 2026-12-19
- ⚡ saber: rendimiento > 500 N0 + 10 000 N1: la pasada diaria es barata y no crece con lo que se guarda · `core/saber/saber.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
<<<<<<< HEAD
| [12-19 11:30](corridas/2026-12-19_113010_rapidas.md) | ⚡ rápidas | c8e6a32* | 890 / **5** | 5 min 54 s | 3 fallas nuevas, +39 % |
=======
| [12-19 11:34](corridas/2026-12-19_113427_rapidas-parcial.md) | ⚡ rápidas (parcial) | 30aacdd | 10 / 0 | 11.0 s | 1 arregladas |
| [12-19 11:34](corridas/2026-12-19_113410_rapidas.md) | ⚡ rápidas | 30aacdd | 907 / **1** | 4 min 24 s | 1 arregladas, −20 % |
| [12-19 11:25](corridas/2026-12-19_112558_rapidas.md) | ⚡ rápidas | ea7c4aa | 893 / **2** | 5 min 31 s | 1 fallas nuevas, 1 arregladas, +30 % |
>>>>>>> origin/main
| [12-19 11:09](corridas/2026-12-19_110906_rapidas-parcial.md) | ⚡ rápidas (parcial) | a090e99 | 28 / 0 | 14.1 s | 2 arregladas |
| [12-19 11:07](corridas/2026-12-19_110723_rapidas.md) | ⚡ rápidas | a090e99 | 893 / **2** | 4 min 14 s | 1 fallas nuevas, −20 % |
| [12-19 10:57](corridas/2026-12-19_105712_rapidas-parcial.md) | ⚡ rápidas (parcial) | 2248386 | 1 / 0 | 6.8 s | 1 arregladas |
| [12-19 10:56](corridas/2026-12-19_105657_rapidas.md) | ⚡ rápidas | 2248386 | 894 / **1** | 5 min 19 s | 2 arregladas, −37 % |
| [12-19 10:45](corridas/2026-12-19_104521_rapidas-parcial.md) | ⚡ rápidas (parcial) | 32e478a | 34 / 0 | 35.7 s | 3 arregladas |
| [12-19 10:44](corridas/2026-12-19_104442_rapidas.md) | ⚡ rápidas | 32e478a | 874 / **3** | 8 min 24 s | 3 fallas nuevas, +185 % |
| [12-19 05:07](corridas/2026-12-19_050729_rapidas.md) | ⚡ rápidas | 088bd3c* | 862 / 0 | 2 min 57 s | +3 % |
| [12-19 04:55](corridas/2026-12-19_045504_lentas-parcial.md) | 🐢 lentas (parcial) | a5b9e63 | 1 / 0 | 3.7 s | — |
| [12-19 04:53](corridas/2026-12-19_045325_rapidas.md) | ⚡ rápidas | a5b9e63 | 851 / 0 | 2 min 52 s | 1 arregladas, +11 % |
| [12-19 04:41](corridas/2026-12-19_044116_rapidas-parcial.md) | ⚡ rápidas (parcial) | 4727f1b | 10 / 0 | 9.3 s | 1 arregladas |
| [12-19 04:41](corridas/2026-12-19_044102_rapidas.md) | ⚡ rápidas | 4727f1b | 844 / **1** | 2 min 35 s | 1 fallas nuevas, 1 arregladas, −53 % |
| [12-19 04:36](corridas/2026-12-19_043631_rapidas-parcial.md) | ⚡ rápidas (parcial) | 9cf07b4* | 1 / 0 | 4.8 s | — |
| [12-19 04:36](corridas/2026-12-19_043621_rapidas-parcial.md) | ⚡ rápidas (parcial) | 9cf07b4* | 63 / **1** | 45.7 s | 1 fallas nuevas |
| [12-19 04:35](corridas/2026-12-19_043537_rapidas-parcial.md) | ⚡ rápidas (parcial) | d4cca5c | 11 / 0 | 12.7 s | 2 arregladas |
| [12-19 04:33](corridas/2026-12-19_043344_rapidas.md) | ⚡ rápidas | d42a943 | 806 / **1** | 4 min 33 s | 2 arregladas, −44 % |
| [12-19 04:30](corridas/2026-12-19_043057_rapidas.md) | ⚡ rápidas | d4cca5c | 804 / **2** | 5 min 28 s | 2 arregladas, −40 % |
| [12-19 04:30](corridas/2026-12-19_043027_rapidas.md) | ⚡ rápidas | c19d43e* | 806 / **1** | 5 min 28 s | 1 fallas nuevas, 3 arregladas, −32 % |
| [12-19 04:23](corridas/2026-12-19_042316_rapidas.md) | ⚡ rápidas | bf7d7d9* | 793 / **4** | 9 min 12 s | 4 fallas nuevas, +386 % |
| [12-19 04:16](corridas/2026-12-19_041621_rapidas-parcial.md) | ⚡ rápidas (parcial) | 2828c9d | 64 / **3** | 1 min 40 s | — |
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
| [12-19 00:51](corridas/2026-12-19_005135_rapidas.md) | ⚡ rápidas | 34daf13* | 727 / **1** | 2 min 4 s | 1 fallas nuevas, +27 % |
| [12-19 00:10](corridas/2026-12-19_001058_rapidas.md) | ⚡ rápidas | ea06b76* | 721 / 0 | 1 min 38 s | −8 % |
| [12-18 23:52](corridas/2026-12-18_235226_rapidas.md) | ⚡ rápidas | 8e78207 | 721 / 0 | 1 min 47 s | +6 % |
| [12-18 23:47](corridas/2026-12-18_234725_rapidas.md) | ⚡ rápidas | 8e78207 | 721 / 0 | 1 min 41 s | −13 % |
| [12-18 23:29](corridas/2026-12-18_232947_rapidas.md) | ⚡ rápidas | db8cb49 | 719 / 0 | 1 min 55 s | 1 arregladas, −26 % |
| [12-18 23:26](corridas/2026-12-18_232652_rapidas.md) | ⚡ rápidas | 2a497d7* | 721 / 0 | 1 min 58 s | −11 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
