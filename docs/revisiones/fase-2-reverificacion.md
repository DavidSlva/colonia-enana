# Reverificación de la fase 2: ¿se arreglaron los bloqueantes?

- **Fecha:** 2026-12-18
- **Versión revisada:** commit `4cf4803`, exportado a una carpeta aparte (`git worktree`) porque otros agentes estaban cambiando el árbol principal. Lo que no está en ese commit no entra en esta revisión.
- **Qué se revisó:** los P0 y los P1 de `fase-2-jugabilidad.md` (REV2-01 a REV2-08) y de `fase-2-auditoria.md` (#1 a #11).
- **Cómo se probó:**
  - `npm test`: 196 pruebas en 22 archivos, todas en verde. `npm run build`: en verde.
  - `scripts/revision-ui.mjs` contra `vite preview`: sin errores, sin objetivos chicos, sin textos chicos y sin desborde, en vertical (384×832) y en horizontal (832×384).
  - Playwright propio en Pixel 7, 384×832 y 832×384: ficha abierta en cada pestaña, ficha completa, tabla de prioridades, partidas importadas con estados preparados (muerto, reclutado, en crisis, con hambre y 0 vivos), respaldo de una partida incompatible, importación de archivos dañados y marcas sin acceso.
  - Dos partidas en el navegador sin órdenes, a 4×, durante 7 minutos reales: semilla 11 en Pixel 7 y semilla 2026 en 384×832. Se partió de un guardado del tick 1 de cada semilla.
  - Simulación sin pantalla de 20 días sin órdenes con las semillas 11 y 2026, con el director de eventos y sin él. También se compararon las cartas de 6 semillas.
- **Capturas y notas:** `docs/revisiones/capturas/2026-12-18-fase-2-reverificacion/`. Las miré todas.

## Veredicto

**Todavía no se puede cerrar la fase 2, pero falta muy poco.** Queda un solo punto P0 sin cumplir del todo:

- **REV2-02 (textos de 12 px o más):** en la pestaña **Habilidades** de la ficha, el texto "aún sin trabajos" mide **11 px**. Lo fija un estilo escrito en línea, `style="font-size:11px"`, en `src/client/people-ui.ts:226`. El criterio de aceptación pedía que no hubiera textos chicos "también con la ficha abierta". Se arregla cambiando una línea.

Todo lo demás P0 y P1 está arreglado y comprobado. Con ese cambio y una nueva pasada de `revision-ui.mjs` sobre la ficha, la fase se puede cerrar.

## P0

| Punto | Estado | Evidencia |
| --- | --- | --- |
| **REV2-01** No morir de hambre sin aviso | ✅ | **Simulación sin pantalla, 20 días sin órdenes:** con la semilla 11 viven los 7 sin director (comida mínima 4) y 8 con director, porque llegó un enano nuevo (comida mínima 4). Con la 2026 pasa lo mismo: 7 sin director y 8 con director (comida mínima 5). No muere nadie. La recolección de hongos silvestres se activa sola ("Queda poca comida: los enanos salen a recolectar hongos silvestres…"). Las pruebas `revision2.test.ts` pasan: 50 semillas sin muertes antes del día 10. **En el navegador, 4× sin órdenes:** la semilla 11 llegó al día 12 y la 2026 al día 15, las dos con 8 vivos y sin ninguna muerte. En la 2026, el aviso **pausó el juego** en el día 13,5 con "⏸ Queda poca comida" (17 de comida para 8 enanos), y luego apareció en Pendientes "🍄 Comida para ~1 día" (`play-2026-v384-2.png`, `notas-partida-2026.json`). La tarea de un hambriento dice "Hambriento: no hay comida" y no "Sin hacer nada". |
| **REV2-02** Textos ≥ 12 px | ❌ | `revision-ui.mjs`: `textosChicos: []` en vertical y en horizontal. Con la ficha abierta, en Ánimo, Necesidades, Personalidad, Relaciones y Recuerdos, tampoco hay textos chicos. **En Habilidades sí:** "aún sin trabajos" mide 11 px (3 veces en Pixel 7 y 2 en 384 px; `notas-ui.json`). La causa es el estilo en línea de `people-ui.ts:226`. `#s-perf` ya no se ve. |
| **REV2-03** Nivel siempre visible | ✅ | Ahora "Superficie" o "Nivel −N" aparece en el HUD junto a la fecha (`#s-level`). Con la ficha a media altura y completa, en Pixel 7, 384×832 y 832×384, `elementFromPoint` sobre su centro devuelve el propio elemento (`v384-03-ficha.png`, `h832-05-ficha-completa.png`). Solo lo tapan los diálogos modales, como la lista o las prioridades, y eso es correcto. |
| **AUD #1** Cartas guardadas | ✅ | `save.ts` guarda `cards` y `nextCardId`, y `SAVE_VERSION` pasó a 3. Hay una prueba en `save.test.ts` (carta con opciones, mismo id después de cargar). En el navegador, al importar una partida, las cartas pendientes siguen ahí: "Cartas 2" y "Murió Olaf Piedrafría". |
| **AUD #2** `stateHash` con el estado de la fase | ✅ | `hash.ts` mezcla los bloques "sistemas" y "eventos", las cartas y `nextCardId`. Las pruebas de `determinism.test.ts` pasan: "una prioridad o un reclutamiento distinto cambia la huella" y "las cartas pendientes entran en la huella". La de 10 años también pasa. |
| **AUD #3** Respaldo de la partida incompatible | ✅ | Puse un guardado de versión 2 en IndexedDB y recargué. La carta de llegada dice "Tu partida anterior no se pudo abrir… Quedó a salvo", con el botón "Exportar la partida anterior" (`b-01-arranque.png`). **35 s después**, con el autoguardado ya hecho, la ranura `respaldo` seguía con la versión 2 (334 492 bytes) y `auto` ya tenía la versión 3. El menú muestra "Exportar partida anterior (versión 2)" y la descarga se llama `colonia-enana-respaldo-v2.colonia`. |

## P1

| Punto | Estado | Evidencia |
| --- | --- | --- |
| **REV2-04** Marcas que nadie alcanza | ✅ | Marqué excavación en el nivel −2 sin escalera. En el tick 655 (antes de 1300), Pendientes mostró "🪜 Nadie llega al nivel −2". Al tocarlo, la cámara va a esas marcas en el nivel −2, se elige la herramienta Escalera y aparece "🪜 Marca una escalera hasta ese nivel para que lleguen" (`r-02-tras-tocar.png`). Que la escalera marcada no se pise lo cubre `revision2.test.ts`. |
| **REV2-05** Muerte con causa | ✅ | La ficha del muerto, a 2 toques desde Colonos, muestra "🪦 Murió de hambre el día 1 de primavera." y ya **no** ofrece Ordenar ni Reclutar, solo "Ver" (`e-04-ficha-muerto.png`). Cada muerte abre la carta "Murió X", con gravedad mala. Con 0 vivos aparece "Fin de un capítulo" (amenaza): "No queda nadie… 7 murieron de hambre", con la crónica. **El tick no avanza:** 665 → 665 después de 3 s y de tocar ▶ (`f-01-fin.png`). |
| **REV2-06** Nombres con mayúscula | ✅ | `lowerFirst` y la prueba "la carta de crisis por la muerte de un familiar conserva el nombre del muerto" pasan. |
| **REV2-07** Metas que no se cumplen al llegar | ✅ | La prueba de 50 semillas pasa (ninguna meta se cumple antes del día 3). En 20 días sin órdenes con las semillas 11 y 2026 no se cumplió ninguna meta. |
| **REV2-08** Estados en el mapa con forma | ✅ | Probé en escala de grises, con zoom (`zz-todos.png`): el enano con hambre lleva un plato sobre la cabeza, el que está en crisis lleva un "!" que parpadea (se ve en un cuadro y en el siguiente no) y el reclutado lleva casco y escudo. En Pendientes, la crisis sale con "💢". El muerto estaba en la misma casilla que el hambriento y no pude aislarlo en la captura. |
| **AUD #4** Importar un archivo dañado | ✅ | Importé un archivo ajeno de 4 bytes y otro truncado. Las dos veces apareció "No se pudo importar… Sigues con tu partida", y la partida (semilla y nombres) siguió igual. Que `registerSystems` valide antes de tocar la simulación lo cubre `save.test.ts`. |
| **AUD #5** Compañía | ✅ | `people/auditoria.test.ts`: "un colono aislado pierde compañía con el tiempo". |
| **AUD #6** Prioridades solo de oficios con trabajos | ✅ | La tabla muestra Minería, Agricultura y Construcción, y abajo "Aún sin trabajos: Cocina, Artesanía…". En 384 px, `scrollWidth` es igual a `clientWidth` (384), sin desplazamiento a lo ancho (`v384-06-prio.png`). En Pixel 7 da 412 = 412. |
| **AUD #7** Ánimo creativo | ✅ | `systems/auditoria.test.ts`: trabaja más rápido, obedece, se puede reclutar y su carta es buena. |
| **AUD #8** Cadáveres | ✅ | Ahora existe el trabajo de entierro (`burial.ts`) y su prueba pasa: "deja de dar 'Vio un cadáver'". Falta la casilla de tumba visible, que está anotada como pendiente. |
| **AUD #9** Conectividad por bloques | ⚠️ (no bloquea) | La decisión quedó registrada en `decisiones.md` ("Caminos: conectividad incremental por bloques…"), con la medición. En `systems/perf.test.ts` el **peor tick** varía de 11,8 a 27,8 ms entre corridas y siempre cae en el tick 91, cuando el código todavía no está optimizado por el navegador. Si se repite el mismo escenario en el mismo proceso, ya optimizado, el peor tick baja a **8,7 ms y luego a 4,0 ms**, menos que los 17,9 ms de antes. La media por tick es de 0,44 a 0,61 ms. El criterio literal ("el peor tick de `perf.test.ts` baja de 17,9 ms") no siempre se cumple porque la prueba mide en frío. Conviene que mida después de un calentamiento. El tope por tiempo se reemplazó por un tope de nodos, que mantiene el determinismo. |
| **AUD #10** Huida visible | ✅ | `systems/auditoria.test.ts`: "el enano en huida se aleja del grupo y vuelve al terminar". |
| **AUD #11** Pensamientos sin uso | ✅ | Hay pruebas de `excavo`, `reclutado` y `creo_algo`. Los pensamientos que quedan sin emitir están marcados como pendientes. |

## Condición de la fase: "dos colonias con semillas distintas se sienten distintas"

**✅ Se cumple en los habitantes. ⚠️ En los eventos, todavía poco.**

- Existe la prueba automática `people.test.ts`: "dos colonias con distinta semilla se sienten distintas".
- **Cultura del clan** (valores medios):
  - Semilla 11: tradición +30, fe +27, saber +20 y paz +14. Es un clan tradicional y creyente.
  - Semilla 2026: ley +34, naturaleza −31 y paz −19. Es un clan legalista, que desprecia la naturaleza y no busca la paz.
- **Fundadores** (en la semilla 11, por ejemplo):
  - Tórvalo Piedrafría tiene 9 rasgos ("Terco, Bromista, Soñador… Colérico") y quiere "crear una obra maestra".
  - Brunilda Martillo es minera 11 y "Ansía riquezas 47".
  - En la 2026, Gundo Vetaoscura es "Alegre, Cortés", combate 9, "Desdeña la naturaleza −41" y teme "la oscuridad de las profundidades".
  - Hilda Musgo e Ivar Martillo temen la soledad.
- **Lo que pasa en 20 días sin órdenes, con el director:**
  - Semilla 11: 13 cartas. Ruda Cobrizo talla figuras, Doran Martillo cuenta historias, Brunilda y Tórvalo Cobrizo se hacen amigos y llega Hilda Hondo. La carta propia de esta semilla es **"El mejor pico"**: Brunilda y Tórvalo Piedrafría pelean por el pico.
  - Semilla 2026: 14 cartas. Las cartas propias de esta semilla son **"Un canto para el pico"** (Gundo Vetaoscura) y **"Poco para tantos"** (falta de comida, con 3 opciones). Llega Selma Hondo.
- **Lo que falta:** las dos colonias reciben casi las mismas cartas en los mismos días: Setas (día 1), Figura (día 3), Cuentos y Amistad (día 4), Pasos en la ladera (día 7) y Consejo del fuego (día 11). En 6 semillas aparecen siempre las mismas 9 plantillas de las 29 que hay. La diferencia está en **quién** protagoniza cada carta, no en **qué** pasa. No bloquea la fase 2, porque la condición habla de los habitantes, pero es lo primero que hay que mejorar en el director (fase 3).

## Otros hallazgos (no bloquean)

1. **P2 · Eventos que repiten un "primero":** en una misma partida, "Ruda Cobrizo talló la **primera** figura de la colonia" sale dos veces (días 3 y 11). Lo mismo pasa con "Nació la canción de Gundo Vetaoscura" (días 6 y 13). Esos eventos deberían ser únicos, o su texto debería cambiar la segunda vez (`src/content/events-era1.ts:34` y `:228`).
2. **P2 · Mensaje técnico al importar:** con un archivo truncado se ve "No se pudo importar: Unterminated string in JSON at position 6428". Debería decir algo como "El archivo está dañado".
3. **P2 · "Seleccionar" sigue cortado** en 384 px (REV2-12, `vertical-384.png`). ✅ Resuelto el 2026-12-18: la herramienta pasa a llamarse "👆 Elegir".
4. **P2 · En horizontal, la ficha tapa una pista** ("Esta es tu… pellizca"), que queda cortada debajo de la hoja (`h832-05-ficha-completa.png`). ✅ Resuelto el 2026-12-18: con la ficha abierta, una pista sin ancla se ubica en el mapa libre (a la izquierda de la hoja en horizontal, angostándose si hace falta; por encima en vertical) y se reubica cuando la hoja cambia de tamaño (`placeTip` en `main.ts`).
5. **P2 · Nombres de pila repetidos y demasiados rasgos:** la semilla 2026 tiene tres "Hilda" y la 11, dos "Tórvalo". Tórvalo Piedrafría sigue con 9 rasgos, entre ellos "Colérico" e "Imperturbable".
6. **P3 · La ficha de un muerto** sigue mostrando la barra de ánimo amarilla (+12), Estrés y "Nada en particular" (`e-04-ficha-muerto.png`). ✅ Resuelto el 2026-12-18: sin barra de ánimo ni estrés; solo la causa y la frase de la muerte.
7. **P3 · La fecha** mide 13 px, no 14 (REV2-09). Está aceptado para dejar lugar al nivel.
8. **Nota:** después de una pausa por carta, la partida de la semilla 11 terminó a 1× aunque la había puesto a 4×. Conviene revisar si una pausa automática vuelve la velocidad a 1×.

## Qué falta para cerrar

1. **REV2-02:** quitar `font-size:11px` en `src/client/people-ui.ts:226`, dejar el texto en 12 px o más y volver a pasar `revision-ui.mjs` con la ficha abierta en Habilidades.
2. Recomendado, sin bloquear: hacer que `systems/perf.test.ts` mida el peor tick después de calentar (AUD #9), y anotar en el backlog los puntos 1 a 8 de la sección anterior y la falta de variedad de eventos entre semillas.
