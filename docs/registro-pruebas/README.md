# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (6)

- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 13: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-13.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida se parece a jugarlo (gente, y comida contra la persistencia) · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 el lugar cambia qué se puede hacer (5 años, estrategia simple y adaptada) > mundo: pradera_seca: la adaptada vive; la simple sufre solo donde la tarjeta avisa · `core/partes/mapa-local.lugar-mundo-pradera-seca.slow.test.ts` · desde 2026-12-22

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-22 20:21](corridas/2026-12-22_202133_rapidas.md) | ⚡ rápidas | c42ae34* | 993 / 0 | 3 min 9 s | 1 arregladas, −11 % |
| [12-22 20:18](corridas/2026-12-22_201801_lentas-parcial.md) | 🐢 lentas (parcial) | c42ae34 | 2 / 0 | 18.3 s | — |
| [12-22 20:17](corridas/2026-12-22_201742_lentas-parcial.md) | 🐢 lentas (parcial) | c42ae34 | 2 / 0 | 14.0 s | — |
| [12-22 20:17](corridas/2026-12-22_201728_lentas-parcial.md) | 🐢 lentas (parcial) | c42ae34 | 2 / 0 | 13.8 s | — |
| [12-22 20:17](corridas/2026-12-22_201711_lentas-parcial.md) | 🐢 lentas (parcial) | c42ae34 | 0 / **1** | 15.9 s | 1 fallas nuevas |
| [12-22 20:14](corridas/2026-12-22_201416_rapidas-parcial.md) | ⚡ rápidas (parcial) | 47fdd7e | 1 / 0 | 6.1 s | 1 arregladas |
| [12-22 20:07](corridas/2026-12-22_200745_rapidas.md) | ⚡ rápidas | 47fdd7e | 990 / **1** | 3 min 32 s | 2 arregladas, −56 % |
| [12-22 20:04](corridas/2026-12-22_200410_rapidas-parcial.md) | ⚡ rápidas (parcial) | 47fdd7e | 45 / 0 | 14.7 s | — |
| [12-22 19:52](corridas/2026-12-22_195229_rapidas-parcial.md) | ⚡ rápidas (parcial) | 15b3fcc | 41 / 0 | 32.8 s | 3 arregladas |
| [12-22 19:50](corridas/2026-12-22_195034_rapidas.md) | ⚡ rápidas | 07c9f3d | 959 / **2** | 6 min 52 s | 1 fallas nuevas, 1 arregladas, +7 % |
| [12-22 19:50](corridas/2026-12-22_195001_rapidas.md) | ⚡ rápidas | 15b3fcc | 962 / **3** | 8 min 2 s | 2 fallas nuevas, 1 arregladas, +25 % |
| [12-22 19:40](corridas/2026-12-22_194051_rapidas.md) | ⚡ rápidas | 62f0881* | 951 / **9** | 14 min 45 s | 8 fallas nuevas, +93 % |
| [12-22 19:19](corridas/2026-12-22_191932_rapidas.md) | ⚡ rápidas | afdab37 | 955 / **2** | 6 min 24 s | 2 fallas nuevas, 1 arregladas, −3 % |
| [12-22 19:07](corridas/2026-12-22_190717_rapidas-parcial.md) | ⚡ rápidas (parcial) | 7ba5aa9 | 52 / 0 | 34.7 s | 4 arregladas |
| [12-22 19:06](corridas/2026-12-22_190637_rapidas.md) | ⚡ rápidas | 7ba5aa9 | 934 / **4** | 8 min 17 s | 3 fallas nuevas, 1 arregladas, +16 % |
| [12-22 19:01](corridas/2026-12-22_190145_rapidas-parcial.md) | ⚡ rápidas (parcial) | a49cc24* | 1 / 0 | 7.0 s | 1 arregladas |
| [12-22 19:01](corridas/2026-12-22_190132_rapidas.md) | ⚡ rápidas | a49cc24* | 937 / **1** | 6 min 38 s | 1 arregladas, −7 % |
| [12-22 18:47](corridas/2026-12-22_184725_rapidas-parcial.md) | ⚡ rápidas (parcial) | 5d03812* | 11 / 0 | 16.2 s | 2 arregladas |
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

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
