# Revisión de jugabilidad · Fase 4 "Mundo generado"

- **Fecha:** 2026-12-18
- **Versión revisada:** commit `87995f5`, en un worktree aparte (borrado al terminar), construido y servido con `npx vite preview --port 4209`. Los cambios sin commit del árbol de trabajo **no** entran en esta revisión. Algunos de esos cambios parecen arreglar puntos de este informe (ver REV4-01 y REV4-02). Hay que comprobarlos cuando lleguen a un commit.
- **Condición de cierre (`docs/diseno.md`, fase 4):** "la ubicación elegida cambia de verdad qué se puede hacer".
- **Cómo se probó:**
  - `npm test` (379 pruebas en 42 archivos) y `npm run build` pasan.
  - `scripts/revision-ui.mjs` en 384×832 y 832×384, con la pantalla de elegir lugar y la partida.
  - **Elegir lugar** con toques reales (eventos táctiles por CDP) en **Pixel 7** (412×839) y **384×832**: las 3 sugerencias, celdas a mano (desierto, tundra, selva, centro y mar), deslizar el dedo, tocar un aspecto y "Otro mundo". Mundos 777, 1 y 2026, más uno al azar.
  - **Partidas de unos 10 minutos a 4×** con toque real: un lugar fácil (Vega Quieta, mundo 777, sugerencia 1) en Pixel 7; un desierto (Yermo de Veligund, celda 11,40) en 384×832, con órdenes y sin órdenes; y una tundra (Tierras Blancas de la Larga Noche, celda 38,6) en Pixel 7. Las órdenes fueron las que pide la carta de llegada: huerto en la superficie, escalera, sala en el nivel −1, huerto abajo si alcanza la piedra, tocar el huerto, Almacén, Pendientes y Menú → Mundo.
  - **Partidas sin pantalla** con `src/core/testing/estrategia.ts` y `lugares.ts`, en el **mapa real del juego** (128×128×10 y 7 fundadores, como `worker.ts`). Las pruebas lentas usan 64×64×4 con 10 colonos. Se jugaron 3 años en desierto, tundra, selva, bosque y pradera seca del mundo, en el desierto a mano y en las 3 sugerencias del mundo 1, con la estrategia simple y la adaptada. Además, 10 años en selva y tundra. Las partidas del año 10 se guardaron y se **importaron en el navegador** para ver el Almacén, Pendientes y Menú → Mundo.
  - Un recorrido de 30 mundos (90 sugerencias) y 66 lugares secos: niveles de la tarjeta, agua bajo tierra y distancia del campamento al agua.
- **Capturas y notas:** `docs/revisiones/capturas/2026-12-18-fase-4/`. Los archivos `notas-*.txt` tienen los textos y las mediciones de cada partida.

## 1. Veredicto

**No apta para cerrar la fase hasta arreglar 2 P0 chicos.** Después de eso, queda **apta con reparos**.

**La condición de la fase se cumple en lo grueso.** En el mapa real, la estrategia simple (la de un jugador que no lee la tarjeta) pierde 4 a 6 enanos de hambre en el desierto y 5 en la tundra. En el bosque, la selva y los lugares sugeridos no pierde ninguno. La estrategia adaptada (huertos junto al agua, caza en el frío) vive sin hambre en los 7 lugares. Cada lugar excava su propia piedra (arenisca y arcilla en la selva, esquisto y tierra helada en la tundra). Los clanes vecinos mandan migrantes con su apellido ("3 llegaron a la colonia: Ulvar, Yrsa y Lunda Turbaalta") y comerciantes con trato. La pantalla de elegir lugar se lee bien en 384 px: 0 textos chicos, 0 objetivos chicos, 0 desbordes y 0 errores, y responde al toque en 8 a 36 ms.

**Lo que bloquea:**

- **P0-1 (REV4-01). "Huertos secos" pausa el juego cada día.** Las cartas "Huertos secos" y "La comida se echa a perder" debían salir una vez por partida, pero salen **todos los días**. La bandera vence en el mismo tick (`lugar.ts`: `flags.set(FLAG, sim.tick)`) y el director la borra. "Huertos secos" es una carta mala y **pausa el juego**: en el desierto hubo **35 pausas en 13 minutos**, 31 de ellas por "Huertos secos" (una cada ~32 s). Pendientes se llena con la misma carta repetida. Sin pantalla, "Huertos secos" sale 180 veces en 3 años, y "La comida se echa a perder" entre 121 y 590 veces en 3 a 10 años.
- **P0-2 (REV4-02). El contador del invierno rompe el HUD.** Desde el verano, con huertos secos, el HUD muestra "❄6.428571428571429/15". El texto se sale de la barra y queda debajo del botón de velocidad (`p72-tundra-m08.png`, `p72-tundra-carta-Huertos_secos.png`). El Almacén dice "cubrirá 6.6 de 15 días". La causa: los huertos secos dan comida fraccionaria y `winterChip` no redondea.

**Reparos importantes (P1):**

- **El desierto mata en el primer verano, antes de los 10 minutos de juego (REV4-03).** Lo que mata es la **sequía de verano**, y la tarjeta no la menciona. El aviso que llega es el del invierno, y llega tarde.
- **Las pruebas y la estrategia usan un mapa 4 veces más chico que el del juego (REV4-04).** En el mapa real, el agua más cercana a un lugar seco está a 18 casillas (mediana) y no hay forma de verla.
- **El ⚔️ de la tarjeta casi no se nota en el mapa real (REV4-05).** En la selva (●●●) hubo 14 zarpazos en 10 años. En la tundra (●○○), 107.
- **La tarjeta de la selva no dice "Se pudre rápido" (REV4-06).** El tope de 3 riesgos deja esa línea afuera, y en 10 años se pudrieron 8946 de comida.
- **El mapa cambia de tamaño al tocar una celda (REV4-07).** Pasa de 240×336 a 360×504 px y la celda bajo el dedo se mueve.
- **Textos de clima que contradicen el lugar (REV4-08).**

## 2. Tabla de criterios

### A. Las tres pruebas del diseño, por sistema nuevo de la fase

Las columnas son: (1) cambia lo que hace algún enano, (2) se entiende en una carta o ficha del celular, (3) genera historias que el jugador querría contar.

| Sistema | (1) | (2) | (3) | Evidencia y comentario |
| --- | --- | --- | --- | --- |
| Elegir lugar y tarjeta del lugar | ✅ | ⚠️ | ✅ | La tarjeta tiene 6 aspectos con puntos, ventajas y riesgos, y tocar 💧 explica el nivel (`p7-elegir-777-desierto.png`). Funda con un toque, porque la sugerencia 1 ya viene elegida. **Pero** no menciona la sequía de verano en el desierto (REV4-03), corta "Se pudre rápido" en la selva (REV4-06), y "Ningún clan cerca" no se cumple (REV4-10). Historia: "Fundamos en el Yermo de Veligund y el primer verano seco nos mató a los siete". |
| Mapa local por bioma, geología y cavernas | ✅ | ✅ | ⚠️ | Selva: arenisca 190 y arcilla roja 286. Tundra: esquisto 268, tierra helada 198, y hierro, cuarzo ahumado, cobre y estaño (`notas-v-tundra-a10.txt`). Tocar una casilla nombra el material. En 10 minutos no se llega a ninguna caverna, así que no hay historia de cavernas (MAPA-05 sigue pendiente). |
| Huertos secos (agua → huertos) | ✅ | ❌ | ✅ | Rinden 25 o 50 %. Tocar el huerto dice "Huerto seco: sin agua a 3 casillas, aquí rinde el 25 %" (`v2-desierto-toque-huerto.png`). **(2) falla:** la carta se repite y pausa cada día (P0-1), dice "2 huertos **bajo tierra**" cuando están en la superficie, y no hay forma de ver dónde está el agua (REV4-04). |
| La comida se pudre (calor y humedad) | ⚠️ | ⚠️ | ⚠️ | Pone un techo a la comida: la selva se estabiliza en ~480 y la tundra en ~2200 en 10 años. **Pero** ningún enano hace nada distinto: no hay despensa ni ahumadero (LUGAR-03). El Almacén lo explica bien ("Se pudren ~15 por día (3,5 %)…"), pero la carta se repite (P0-1) y la tarjeta de la selva no lo dice (REV4-06). |
| Fieras según el peligro | ⚠️ | ✅ | ⚠️ | El Almacén muestra "⚠ Ojoverdes (3)" en la caza de la selva. En el mapa real, el ⚔️ de la tarjeta no anticipa lo que pasa: selva ●●● = 14 zarpazos en 10 años, tundra ●○○ = 107 (REV4-05). |
| Clanes como poblaciones resumidas | ✅ | ✅ | ✅ | Los migrantes llevan el apellido y la cultura del clan. La ficha del clan dice "Población 314: 108 niños, 179 adultos, 27 ancianos" y "Migrantes: 1 llegaron a la colonia: Nelda Pizarravieja" (`p7-selva-a10-mundo-clan.png`). La relación se lee sin color (≈, −, ♥). |
| Visitantes y comerciantes | ✅ | ✅ | ⚠️ | La carta trae su causa: "El clan Pizarravieja vive a 5 días de camino y su trato con la colonia es: indiferente". El trato cambia el almacén. **Pero** los visitantes "acampan en la ladera" y en la ladera no se ve a nadie: solo aparecen en Menú → Mundo (REV4-11). |

**Resultado A: ❌** porque "Huertos secos" no se entiende si sale y pausa cada día. Se arregla con REV4-01.

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | `revision-ui.mjs` y todas las partidas: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | En vertical, en horizontal y en la pantalla de elegir lugar. | — |
| Objetivos táctiles ≥ 44 px | ✅ | 0 objetivos chicos en la pantalla de elegir lugar (26 botones) y en la partida. | — |
| Ningún texto < 12 px | ✅ | 0 textos chicos. Los nombres del mapa del mundo miden 12 px y tienen contorno. | — |
| Sin depender solo del color | ✅ | Sugerencias con número dentro de un círculo. Clanes con 🏠, 🏰 o ruina. Relación con signo (≈ − ♥ ✕). Aspectos con puntos llenos o vacíos. | — |
| Nivel y fecha a la vista | ❌ | El contador "❄6.428571428571429/15" rompe el HUD y tapa el botón de velocidad (`p72-tundra-m08.png`). | **REV4-02 (P0).** |
| Pantalla estable al tocar | ⚠️ | En 384 px el mapa mide 240×336 con la tarjeta de un lugar y 360×504 con la de una celda de mar (en Pixel 7, 259×363 y 396×555). Pasa lo mismo al abrir la ficha de un clan (`p7-facil-mundo.png` y `p7-facil-mundo-clan.png`). En Pixel 7, la línea de la roca queda tapada por "Fundar aquí" (`p7-elegir-777-desierto.png`). | **REV4-07 (P1).** |

### C. Respuesta al toque

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Respuesta < 100 ms | ✅ | Desde el toque de una celda hasta el cambio de la tarjeta: 8 a 36 ms (`notas-elegir-*.txt`). El mundo está listo en 311 a 319 ms. Tocar un huerto da el aviso al instante. | — |
| Destructivas con confirmación | ✅ | Menú → Partida nueva pide confirmación y abre "Elige dónde fundar" con ‹ para volver: la partida anterior sigue hasta fundar. | — |
| Gestos | ✅ | Al elegir lugar, deslizar un dedo hace que la selección siga al dedo. Con Excavar, un dedo pinta la sala. | — |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Algo con sentido en 3 minutos | ✅ | "Encargo cumplido: Sembrar hongos" llega al plantar. "Entrar en la montaña" y "Un hueco seco", antes de 1 minuto. | — |
| Pausa al ocultarse y en lo importante | ❌ | Pausa demasiado: en el desierto y la tundra, "Huertos secos" pausa una vez por día de juego (35 pausas en 13 min). Después de algunas pausas automáticas la velocidad queda en 1× (en el lugar fácil se jugaron 3 días en 6 minutos). | **REV4-01 (P0)**, REV3-12 y REV4-12. |
| Al volver se entiende qué pasó | ⚠️ | "Resumen al volver" está bien (año 11 importado). Pero Pendientes muestra "La comida se echa a perder" 4 veces (`p7-selva-a10-pendientes.png`) y "Huertos secos" varias veces (`v2-desierto-pendientes.png`). | REV4-01. |
| Sin esperas muertas | ✅ | En los primeros 10 minutos siempre hubo algo para decidir. | — |

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Muertes y crisis con motivo | ⚠️ | Cada muerte de hambre tiene carta. Pero "Fin de un capítulo" dice "3 murieron de hambre" cuando murieron los 7, y la crónica cierra con "Encargo cumplido: Un huerto por boca" porque ya no quedan bocas (`notas-v2-desierto.txt`). | REV4-12. |
| "¿Por qué?" en ≤ 2 toques | ⚠️ | "Huertos secos" → "¿Por qué?" → "Llueve poco en este lugar (lluvia 40 de 100) y la roca no guarda agua". Bien. Pero lo que mata en el desierto es la sequía de verano, y no hay carta que la explique. El aviso que llega es "Se acerca el invierno", el día 6 de verano, cuando el primer enano ya murió (día 4 de verano). | **REV4-03.** |
| Textos que coinciden con el lugar | ❌ | "En invierno … los huertos de la superficie dan la mitad", en una tundra donde la misma carta dice "8 por día (0 en invierno)". "INVIERNO … (16 con la helada)" en un lugar "cálido, sin invierno". "Setas tras la lluvia" y "Un otoño generoso: llovió lo justo" en el desierto con sequía. "Helada negra" en un lugar de invierno suave. | **REV4-08 (P1).** |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ✅ | La sugerencia 1 ya viene elegida, con su tarjeta. "Fundar aquí" → "Llegada a Vega Quieta: … Marca roca para excavar (⛏) y planta huertos (🌱)". | — |
| No se pierde la colonia en 10 min | ⚠️ | **Lugar fácil y tundra: sí se cumple** (7 vivos, comida 127 y 50). **Desierto:** con las órdenes de la carta de llegada, el primer enano muere el día 19 (día 4 de verano) y la colonia se extingue el día 22 (13 min reales con 35 pausas; unos 8 min a 4× sin pausas). Sin órdenes se extingue el día 22. La tarjeta avisaba "Casi nada crece" y "Tierra seca", pero no la sequía de verano. La sedimentaria da tierra y no piedra, así que no alcanza para más huertos (5 🪨 cada casilla). Ninguna sugerencia lleva al desierto: el jugador tiene que elegirlo a mano. | **REV4-03 (P1).** |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| bench.html | ⚠️ | No se corrió en el teléfono. La fase cambió el dibujo (materiales) y la simulación (mapa por lugar). | **Pedirle a David** que corra `bench.html` (AUD4-07). |
| Fps estables | ✅ | Sin tirones en las capturas. Sin pantalla, 10 años en el mapa real tardan 28 a 43 s. | — |

## 3. Fricciones observadas al jugar, por gravedad

1. **Pausa cada día por la misma carta (P0-1).** En el desierto y la tundra, "Huertos secos" pausa el juego cada ~32 s reales. El botón vuelve a ▶, el jugador lo toca y a los 30 s se pausa otra vez. Pendientes se llena de copias de "Huertos secos". En partidas largas, "La comida se echa a perder" se acumula igual (4 copias en la pila del año 11).
2. **El HUD se rompe en verano (P0-2).** "❄6.428571428571429/15" pasa por debajo del botón 4×.
3. **El desierto mata sin avisar lo que mata.** Al hacer lo que dice la carta de llegada (huerto en la superficie, escalera y sala), la comida baja de 42 a 13 entre los días 3 y 16. El día 16 llega "Llegó el verano seco: la ladera no da nada". Del día 19 al 22 mueren los 7. La única carta de pronóstico es la del invierno, y llega el día 21.
4. **No hay forma de saber dónde está el agua.** La carta dice "Junto a una charca o al agua de lo hondo, rinde entero", pero bajo tierra el agua más cercana suele estar a 18 casillas o más, fuera de la pantalla. Además, cavar en sedimentaria da tierra y casi nada de piedra para el huerto nuevo.
5. **El mapa del mundo salta al tocar.** Una celda de mar achica la tarjeta y agranda el mapa. El siguiente toque cae en otro lugar.
6. **Textos de invierno y lluvia en lugares sin invierno ni lluvia.** Hacen dudar de la tarjeta, que justamente promete "lo mismo que pasa en el juego".
7. **"Lugar tranquilo" con un clan belicoso a 3 días** (mundo 777, Vega Quieta). Y en 30 mundos, el "Desafío" fue una montaña o tundra helada en 26 casos. Nunca fue un desierto ni una selva (REV4-09).
8. **Los visitantes no se ven en la colonia.** La carta dice "acampan en la ladera", pero en el mapa local no aparece nada.
9. **La velocidad vuelve a 1× después de una pausa automática.** Ya está anotado en REV3-12.
10. **Pocos nacimientos en el mapa real.** Hubo 1 o 2 nacimientos en 10 años con 7 fundadores, en selva y tundra: la colonia crece casi solo con migrantes. No es de esta fase, pero conviene revisarlo con la misma métrica que usa `playSite`.

## 4. Tareas nuevas (en `docs/experiencia/backlog.md`, sección "Revisión fase 4")

| Id | Tarea | Prioridad | Archivo principal |
| --- | --- | --- | --- |
| REV4-01 | Las cartas del lugar salen una vez y no pausan cada día | **P0** | `src/core/systems/lugar.ts` (`runPlace`: banderas con −1), prueba en `lugar-aprieta.test.ts` |
| REV4-02 | El contador del invierno, en números enteros | **P0** | `src/client/lore-ui.ts` (`winterChip`, `lifeStoreHtml`) |
| REV4-03 | El desierto avisa la sequía y da una salida | P1 | `src/core/world/eval.ts`, `src/content/mundo.ts`, `src/core/systems/seasons.ts` |
| REV4-04 | Probar el lugar en el mapa real y mostrar dónde está el agua | P1 | `src/core/mapa-local.slow.test.ts`, `src/core/testing/estrategia.ts`, `src/main.ts` (LUGAR-01) |
| REV4-05 | El ⚔️ de la tarjeta se nota en el mapa real | P1 | `src/core/systems/fauna.ts` (`faunaPlan`), `src/core/world/eval.ts` (`beastPressure`) |
| REV4-06 | "Se pudre rápido" siempre en la tarjeta | P1 | `src/core/world/eval.ts` (`evaluateSite`, `top`) |
| REV4-07 | El mapa del mundo no cambia de tamaño al tocar | P1 | `src/style.css`, `src/main.ts` (`layoutWorld`) |
| REV4-08 | Textos de clima y eventos según el lugar | P1 | `src/core/systems/seasons.ts:160`, `src/client/lore-ui.ts`, `src/content/events-era1.ts` |
| REV4-09 | Sugerencias más variadas y "tranquilo" sin belicosos al lado | P2 | `src/core/world/eval.ts` (`suggestSites`) |
| REV4-10 | "Ningún clan cerca" con el mismo radio que las visitas | P2 | `src/core/world/eval.ts`, `src/core/world/index.ts` |
| REV4-11 | Los visitantes se ven en la ladera | P2 | `src/client/render.ts`, `src/client/worker.ts` |
| REV4-12 | Resumen del fin de capítulo y encargos con la colonia muerta | P2 | `src/main.ts` (`dlg-chapter`), `src/core/events/` (encargos) |

Se apoyan en tareas que ya existen: LUGAR-01 (teñir dónde rinde el huerto), LUGAR-03 (despensa o ahumadero), MAPA-04 (clima visible), MAPA-05 (cavernas), REV3-12 (velocidad después de frenar), AUD4-07 (bench) y AUD4-10. AUD4-10 encontró la misma repetición de cartas que REV4-01; su arreglo todavía no está en un commit.
