# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (4)

- ⚡ barrido de marcas por páginas (PERF-MAPA-02) > nadie pone una marca escribiendo map.marks directamente (debe usar setMark) · `core/mapa-grande.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-19 04:46](corridas/2026-12-19_044605_rapidas.md) | ⚡ rápidas | 9cf07b4* | 812 / **1** | 2 min 43 s | 1 fallas nuevas, 1 arregladas, −50 % |
| [12-19 04:30](corridas/2026-12-19_043027_rapidas.md) | ⚡ rápidas | c19d43e* | 806 / **1** | 5 min 28 s | 1 fallas nuevas, 3 arregladas, −32 % |
| [12-19 04:16](corridas/2026-12-19_041621_rapidas-parcial.md) | ⚡ rápidas (parcial) | 2828c9d | 64 / **3** | 1 min 40 s | — |
| [12-19 04:13](corridas/2026-12-19_041357_rapidas.md) | ⚡ rápidas | 2828c9d | 791 / **3** | 8 min 4 s | 1 fallas nuevas, 2 arregladas, +101 % |
| [12-19 04:03](corridas/2026-12-19_040358_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 19 / **2** | 28.2 s | 1 arregladas |
| [12-19 04:03](corridas/2026-12-19_040322_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 26 / 0 | 5.3 s | 1 arregladas |
| [12-19 04:00](corridas/2026-12-19_040033_rapidas.md) | ⚡ rápidas | bf7d7d9* | 790 / **4** | 4 min 1 s | 4 fallas nuevas, +112 % |
| [12-19 03:56](corridas/2026-12-19_035614_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 19 / 0 | 3.0 s | — |
| [12-19 03:55](corridas/2026-12-19_035549_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 0 / **1** | 4.8 s | 1 fallas nuevas |
| [12-19 03:55](corridas/2026-12-19_035534_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 17 / **2** | 1.9 s | 2 fallas nuevas |
| [12-19 03:54](corridas/2026-12-19_035431_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 26 / 0 | 1.7 s | — |
| [12-19 03:41](corridas/2026-12-19_034103_rapidas.md) | ⚡ rápidas | f720516* | 785 / 0 | 1 min 53 s | −12 % |
| [12-19 03:37](corridas/2026-12-19_033748_lentas-parcial.md) | 🐢 lentas (parcial) | 95a16d8* | 8 / 0 | 24.9 s | — |
| [12-19 03:37](corridas/2026-12-19_033715_rapidas.md) | ⚡ rápidas | 95a16d8* | 775 / 0 | 1 min 54 s | −12 % |
| [12-19 03:26](corridas/2026-12-19_032659_rapidas.md) | ⚡ rápidas | b1a7aeb* | 785 / 0 | 2 min 9 s | −1 % |
| [12-19 03:20](corridas/2026-12-19_032049_rapidas.md) | ⚡ rápidas | feb1058* | 775 / 0 | 2 min 10 s | −21 % |
| [12-19 03:10](corridas/2026-12-19_031009_rapidas.md) | ⚡ rápidas | 1faf6ee* | 766 / 0 | 2 min 44 s | +9 % |
| [12-19 03:05](corridas/2026-12-19_030554_rapidas.md) | ⚡ rápidas | 27b5c86* | 755 / 0 | 2 min 10 s | +33 % |
| [12-19 03:04](corridas/2026-12-19_030424_rapidas-parcial.md) | ⚡ rápidas (parcial) | cba73ba* | 143 / 0 | 11.2 s | — |
| [12-19 03:03](corridas/2026-12-19_030305_rapidas.md) | ⚡ rápidas | 4de592f* | 756 / 0 | 2 min 30 s | +40 % |
| [12-19 03:00](corridas/2026-12-19_030001_rapidas-parcial.md) | ⚡ rápidas (parcial) | 4de592f* | 4 / 0 | 424 ms | — |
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
| [12-18 23:13](corridas/2026-12-18_231355_rapidas.md) | ⚡ rápidas | 2a497d7* | 719 / 0 | 2 min 18 s | −8 % |
| [12-18 23:09](corridas/2026-12-18_230931_rapidas.md) | ⚡ rápidas | 2a497d7* | 719 / 0 | 2 min 13 s | +0 % |
| [12-18 23:02](corridas/2026-12-18_230248_rapidas.md) | ⚡ rápidas | 2a497d7* | 719 / 0 | 2 min 31 s | +14 % |
| [12-18 22:55](corridas/2026-12-18_225537_rapidas.md) | ⚡ rápidas | 2a497d7* | 718 / **1** | 2 min 36 s | 1 fallas nuevas, +18 % |
| [12-18 22:30](corridas/2026-12-18_223050_rapidas.md) | ⚡ rápidas | 3616f07 | 719 / 0 | 2 min 13 s | −19 % |
| [12-18 22:26](corridas/2026-12-18_222606_rapidas.md) | ⚡ rápidas | 4928714* | 688 / 0 | 2 min 4 s | −59 % |
| [12-18 22:22](corridas/2026-12-18_222232_rapidas.md) | ⚡ rápidas | 02a766e | 711 / 0 | 2 min 43 s | +3 % |
| [12-18 22:18](corridas/2026-12-18_221832_rapidas.md) | ⚡ rápidas | 5f16336* | 640 / 0 | 2 min 25 s | 4 arregladas, −76 % |
| [12-18 22:16](corridas/2026-12-18_221651_rapidas.md) | ⚡ rápidas | a7414ef | 709 / 0 | 2 min 38 s | +5 % |
| [12-18 22:11](corridas/2026-12-18_221104_rapidas.md) | ⚡ rápidas | b398d27 | 690 / 0 | 2 min 31 s | −51 % |
| [12-18 22:07](corridas/2026-12-18_220723_rapidas.md) | ⚡ rápidas | 5380fd2* | 648 / 0 | 4 min 1 s | 2 arregladas, −59 % |
| [12-18 22:06](corridas/2026-12-18_220643_rapidas.md) | ⚡ rápidas | f4c101f* | 646 / **1** | 3 min 39 s | 1 arregladas, −60 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
