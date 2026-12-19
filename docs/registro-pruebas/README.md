# Registro de pruebas

Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.

## Fallan ahora (7)

- ⚡ huertos vivos: costo (meta de la fase 6f) > 500 N0 + 10 000 N1 en 128×128×10 con 1 200 casillas de bancal secas: < 0,02 ms por tick de media, ninguna pasada > 8 ms · `core/huertos.test.ts` · desde 2026-12-19
- ⚡ sin picos en un mapa grande (PERF-MAPA-01 y PERF-MAPA-03) > 192 × 192 × 24 con 500 N0 + 10 000 N1: asignación, personas y caminos sin ticks largos · `core/mapa-grande.test.ts` · desde 2026-12-19
- ⚡ vida: un siglo > 100 años sin pantalla: no se cuelga, tarda < 60 s y deja una población plausible · `core/people/life.test.ts` · desde 2026-12-19
- ⚡ generador del mundo > es rápido (presupuesto del teléfono: 300 ms; en el servidor, menos de 100) · `core/world/world.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 2026: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-2026.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 42: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-42.slow.test.ts` · desde 2026-12-19
- 🐢 ciudad dormida: fidelidad (lento) > semilla 7: un año dormida y uno despierta quedan a menos de 15 % en gente y comida · `core/ciudades/partes/ciudades.semilla-7.slow.test.ts` · desde 2026-12-19

## Corridas

| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |
|---|---|---|---|---:|---|
| [12-19 04:24](corridas/2026-12-19_042415_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 13 / 0 | 4.9 s | 1 arregladas |
| [12-19 04:23](corridas/2026-12-19_042344_rapidas.md) | ⚡ rápidas | bf7d7d9* | 793 / **5** | 8 min 23 s | 5 fallas nuevas, +344 % |
| [12-19 04:08](corridas/2026-12-19_040858_lentas-parcial.md) | 🐢 lentas (parcial) | bf7d7d9* | 0 / **3** | 27.4 s | 3 fallas nuevas |
| [12-19 04:03](corridas/2026-12-19_040343_lentas-parcial.md) | 🐢 lentas (parcial) | bf7d7d9* | 1 / 0 | 7.4 s | — |
| [12-19 04:03](corridas/2026-12-19_040315_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 1 / 0 | 29.3 s | — |
| [12-19 04:02](corridas/2026-12-19_040232_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 23 / 0 | 10.5 s | — |
| [12-19 04:01](corridas/2026-12-19_040129_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 19 / **4** | 7.9 s | 4 fallas nuevas |
| [12-19 04:00](corridas/2026-12-19_040004_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 52 / **2** | 27.8 s | 2 fallas nuevas |
| [12-19 03:59](corridas/2026-12-19_035918_rapidas-parcial.md) | ⚡ rápidas (parcial) | bf7d7d9* | 48 / **6** | 20.5 s | 6 fallas nuevas |
| [12-19 03:41](corridas/2026-12-19_034103_rapidas.md) | ⚡ rápidas | f720516* | 785 / 0 | 1 min 53 s | −12 % |
| [12-19 03:37](corridas/2026-12-19_033748_lentas-parcial.md) | 🐢 lentas (parcial) | 95a16d8* | 8 / 0 | 24.9 s | — |
| [12-19 03:37](corridas/2026-12-19_033715_rapidas.md) | ⚡ rápidas | 95a16d8* | 775 / 0 | 1 min 54 s | −12 % |
| [12-19 03:26](corridas/2026-12-19_032659_rapidas.md) | ⚡ rápidas | b1a7aeb* | 785 / 0 | 2 min 9 s | −1 % |
| [12-19 03:20](corridas/2026-12-19_032049_rapidas.md) | ⚡ rápidas | feb1058* | 775 / 0 | 2 min 10 s | −21 % |
| [12-19 03:10](corridas/2026-12-19_031009_rapidas.md) | ⚡ rápidas | 1faf6ee* | 766 / 0 | 2 min 44 s | +9 % |
| [12-19 03:05](corridas/2026-12-19_030554_rapidas.md) | ⚡ rápidas | 27b5c86* | 755 / 0 | 2 min 10 s | +33 % |
| [12-19 03:04](corridas/2026-12-19_030424_rapidas-parcial.md) | ⚡ rápidas (parcial) | cba73ba* | 143 / 0 | 11.2 s | — |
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
| [12-18 22:02](corridas/2026-12-18_220206_rapidas.md) | ⚡ rápidas | 2cb0a48* | 648 / 0 | 2 min 9 s | 3 arregladas, −82 % |
| [12-18 21:59](corridas/2026-12-18_215947_rapidas.md) | ⚡ rápidas | eadfb15 | 680 / 0 | 5 min 5 s | 3 arregladas, −52 % |
| [12-18 21:57](corridas/2026-12-18_215751_rapidas.md) | ⚡ rápidas | f4c101f* | 645 / **2** | 9 min 11 s | 2 arregladas, −4 % |

`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.
