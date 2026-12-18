# Revisión de jugabilidad · Fase 6a "Se acomodan solos" (y lo nuevo de la 6e)

- **Fecha:** 2026-12-18
- **Qué se revisa:** la 6a (jergones, rincones y nichos que la colonia pone sola, reparto del alba, fantasma con Quitar / No aquí, Pendientes cuando no hay sitio) y lo nuevo de la 6e (manos, brasa dormida, tabla de muescas, primera vez, Libro de inventos, pose acurrucada).
- **Condición de la fase (`docs/diseno.md`, "En qué fase entra"):** *tramo 1:* "en una partida de 30 días sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo; ninguna obra sola pisa una marca, un huerto ni una zona prohibida, ni corta un camino; y el costo cumple la meta". El tramo 1 también pide la habitación deducida, el ajuste de tres niveles y una carta de propuesta (el rincón de tallado). El **tramo 2** "sigue en la misma fase".
- **Cómo se probó:**
  - `npm test`: 612 de 612 (61 archivos). `npm run build`: pasa.
  - `scripts/revision-ui.mjs` en 384×832 y 832×384, contra `vite preview`.
  - **Tres partidas jugadas con Playwright** (384×832, toque, ⏩), sin órdenes de obra. Las cartas se respondieron con la primera opción:
    - `p2`: 12 días, sin hoguera.
    - `p3`: 11 días, sin hoguera. Probé Quitar en el primer fantasma y No aquí → Permitir en el segundo, con toques reales (CDP) y la cámara arrastrada con un dedo.
    - `p4`: 9 días con `?demo=vista` y `demoVista(true)`, que pone una hoguera y da los saberes de la 6e.
  - En las tres partidas se sacó una captura al alba y otra de noche, y otra cuando dormían 3 o más. Al final se revisó la ficha (Ánimo y "Su lugar"), la tarjeta del jergón, Pendientes, la crónica (Registro), el Libro de inventos y el menú de ajustes. Las manos se miraron en `art.html`.
- **Capturas y registros:** fuera del repositorio, en `/tmp/claude-0/s/548215010341/scratchpad/rev6a/`. Ahí están `vertical-384*.png` y `horizontal-832*.png` del script; `p2/`, `p3/` y `p4/` con cada partida, su `play.log` y una foto `.json` por momento; y `art-Lo_que_lleva.png`. Abajo las capturas se nombran por su carpeta, por ejemplo `p3/fantasma2-tarjeta.png`.

## 1. Veredicto

**No apta para cerrar la fase 6a.** Lo que sí está hecho funciona muy bien. Pero faltan tres piezas del tramo 1 que piden el cimiento 13 y la lista V6A, y ninguna tiene una justificación registrada en `docs/decisiones.md`: el ajuste de tres niveles, la carta del rincón de tallado y la habitación deducida. Por la regla de la skill, eso es P0.

**Lo que funciona y se siente bien:**

- **La condición del tramo 1 se cumple.** En las tres partidas, desde el día 8 o 9, 7 de 7 duermen en su lugar (`DURMIENDO 7 en su lugar 7` en `p3/play.log` y `p4/play.log`). La prueba de 30 días de `obras.test.ts` pasa.
- **El fantasma y su tarjeta son de lo mejor del juego en claridad.** Dice "Para Brunilda. Empiezan mañana", con "¿Por qué? Brunilda durmió 2 noches en la piedra pelada" y "¿Por qué aquí? Cerca de donde para la colonia · Lejos del agua". Quitar y No aquí miden 314×44 y la tarjeta se abre en 12 a 25 ms.
- **Quitar y No aquí cumplen.** Quitar avisa "Buscarán otro sitio mañana". No aquí deja un rayado de 5×5 que se lee sin color, y su tarjeta trae Permitir.
- **Su lugar** lleva la cámara al jergón y lo marca.
- **La historia se cuenta sola.** La crónica dice: *"Nadie dio la orden: Gundo Cobrizo vio a Bastián Raíz dormir en la piedra y le hizo un lugar."*
- **Lo nuevo de la 6e se ve:**
  - El contraste entre dormir acurrucado en la piedra y dormir con manta en el jergón se lee en el mapa.
  - La brasa dormida tiene su tira "Primera vez · Brasa dormida — Ruda tapa la brasa con ceniza", con "Ver".
  - La tabla de muescas es reconocible junto al corro.

**Lo que bloquea:** REV6A-01 a 03, en la sección 5.

## 2. Cimientos

| # | Cimiento | Estado | Evidencia |
| --- | --- | --- | --- |
| 1 | Investigar y decidir sin supervisión | ✅ | Hay decisiones con DF, RimWorld e historia real ("Fase 6a, vista y profundidad", "primera tajada", "segunda tajada"). |
| 2 | Exhaustivos y en paralelo | ✅ | La 6a, la 6c y la 6e avanzaron a la vez y se coordinaron (la tabla de muescas no se pisa, `map.setMark`). |
| 3 | Contenido propio | ✅ | Textos propios en `src/content/obras.ts`. "Jergón", "corro" y "Aquí dormía" no se parecen a los textos de DF ni de RimWorld. |
| 4 | Cierre con el procedimiento | ⚠️ | Esta revisión es parte del procedimiento. El tramo 2 no está y no hay decisión que cierre la 6a solo con el tramo 1 (REV6A-05). |
| 5 | Celular primero | ✅ | 0 objetivos < 44 px y 0 textos < 12 px en el script. Botones de la obra 314×44 y de la hoguera 155×44. 0 desbordes en vertical y horizontal. |
| 6 | Sin servidor, determinista, guardar = no guardar | ✅ | `obras.test.ts` ("guardar a mitad y seguir = no guardar", con la vuelta en tajadas) y `vista.test.ts`. |
| 7 | Escala y costo | ✅ (⚠️ teléfono) | `obras.test.ts` mide la tajada más cara con 500 N0 + 10 000 N1 (≤ 0,2 ms de mediana) y pasa. Falta `bench.html` en el teléfono de David. |
| 13 | Construcción con autonomía | ❌ | (a) necesidad sostenida ✅; (b) no pisa marcas, huertos, pasos ni agua ✅ (pruebas); (c) fantasma, por qué, Quitar y No aquí ✅ (Mover y Así no van al tramo 2, como dicen las fichas); **(d) la función del cuarto no se deduce ❌**; reparto diario ✅; **(e) no hay ajuste de tres niveles ❌**; (f) planificador por tajadas ✅; **lo intermedio con carta: no hay ninguna carta ❌**. |
| 14 | El saber vive en las personas | ✅ | No lo toca. El Libro dice cuántos lo saben. |
| 15 | La historia se puede leer | ✅ | Primera obra, primer lugar propio, nicho de pareja (en el código) y primeras veces de la 6e quedan en la crónica, con quién. |
| 16 | Causas claras y avisos antes | ⚠️ | El fantasma avisa un día antes ✅. **Pero algunas causas son falsas:** "Durmió en el corro, entre todos" sale con un jergón solo y sin fuego; "Lleva 2 tallos que sobraban del fuego" sale sin hoguera; y la "piedra pelada" es pasto (REV6A-06). |
| 17 | Poco toque | ✅ | Sin ninguna orden, todos duermen en su lugar desde el día 8–9. |
| 18 | No frustrar | ✅ | Dormir en la piedra da −4, no castiga fuerte, y se ve venir. |
| 19 | Lo que se descubre se ve y tiene historia | ⚠️ | La tabla V6A tiene 2 filas sin hacer (13 y 14) y 2 a medias (10 y 11). Las manos casi no se distinguen en gris. Los nombres del Libro no tienen que ver con el saber. Ver H y la sección 4. |

Los cimientos 8 a 12 no los toca esta fase.

## 3. Tabla de criterios

### A. Las tres pruebas, por sistema nuevo

Columnas: (1) cambia lo que hace algún enano, (2) se entiende en una carta o ficha, (3) genera historias.

| Sistema | (1) | (2) | (3) | Evidencia |
| --- | --- | --- | --- | --- |
| Obras solas (jergón, rincón, nicho) | ✅ | ✅ | ✅ | (1) Con sueño, caminan a su jergón, recuperan +1 de fatiga por pasada y no toman trabajos nuevos (`obras.ts`, `despertar`, `restHook`). (2) `p3/fantasma2-tarjeta.png`, `p3/B-jergon-tarjeta.png`. (3) "Nadie dio la orden: Gundo Cobrizo vio a Bastián Raíz dormir en la piedra y le hizo un lugar." (`p3/B-cronica-registro.png`). |
| Reparto del alba | ✅ | ✅ | ⚠️ | (1) Las parejas comparten lugar y los niños duermen con quien los cuida (`obras.test.ts`). (2) "🛏 Duerme en su jergón, con Bastián." (`p2/B-jergon-tarjeta.png`). (3) No hubo uniones, muertes ni crecimientos en 12 días, así que ninguna mudanza ni "Aquí dormía" salió en una partida real (solo en las pruebas). |
| Quitar / No aquí / Permitir | ✅ | ✅ | ⚠️ | (1) Mueve la obra a otro sitio y veta la casilla un año. (2) `p3/tras-noaqui.png`, `p3/noaqui-tarjeta.png`. (3) Todavía no deja ganchos (6d). Corresponde. |
| Pendientes sin sitio | ✅ | ⚠️ | — | La prueba "si no hay dónde, Pendientes lo dice con la causa" pasa. No salió en las partidas y no tiene captura. El texto dice "rincones" también en la superficie (REV6A-12). |
| Brasa dormida (6e) | ✅ | ✅ | ✅ | (1) Gasta la mitad y alumbra 2 casillas, así que las fieras se acercan. (2) Ficha de la hoguera con "🌙 Que duerma / 🔥 Luz toda la noche / Todas…" (`p4/vista-hoguera-tarjeta.png`). (3) La tira "Ruda tapa la brasa con ceniza: la hoguera duerme" (`p4/vista-noche-0.png`). |
| Tabla de muescas (6e) | ⚠️ | ✅ | ⚠️ | (1) Cambia lo que sabe la pantalla (días exactos), no lo que hace un enano. Va bien como "dato que la pantalla ahora sabe". (2) Tabla con marcas, legible (`p4/zoom-alba-d8.png`). (3) Solo la primera muesca. |
| Primera vez (6e) | — | ✅ | ✅ | Tira con "Ver", una por día. La crónica: "Gundo Vetaoscura cavó por primera vez con un pico de piedra pulida, que brilla y no se mella." |
| Libro de inventos (6e) | — | ✅ | ⚠️ | `p3/B-libro.png`. Las traducciones de los nombres no tienen que ver con el saber: «Ojo para los hongos» se llama «el Primer Fuego» o «la Sangre Callada» según la partida. Todos los saberes de los fundadores dicen solo "Lo sabían los fundadores al llegar" (REV6A-09). |
| Manos (6e) | ✅ | ⚠️ | — | `art-Lo_que_lleva.png`: a la escala del mapa y en gris, a_mano, pico_lasca y pico_pulido difieren en 1 o 2 píxeles, igual que lanza, lanza_palo y arpón (REV6A-08). |
| Pose acurrucada (6e) | ✅ | ✅ | — | `p3/durmiendo-d6.png` (ovillos en el pasto) frente a `p3/durmiendo-d11.png` (acostados con manta y almohada). |

**Resultado A: ✅ con reparos.** Ningún sistema hecho falla una prueba entera. Los que faltan (ajuste, carta, habitaciones) no se pueden evaluar.

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | Script y las tres partidas: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | 384×832 y 832×384, con la pantalla del mundo y el juego. | — |
| Objetivos ≥ 44 px | ✅ | 0 bajo 44 px en el script. Quitar y No aquí miden 314×44, Permitir igual, y "Su lugar" 360×44. | — |
| Ningún texto < 12 px | ✅ | 0 en el script. | — |
| Sin depender solo del color | ✅ | El fantasma lleva contorno de puntos, No aquí un rayado cruzado y el jergón enrollado otra forma (`render.ts`). La pose acurrucada se distingue de la acostada. | — |
| Lo nuevo se ve con la cámara de inicio | ⚠️ | En `p2` los jergones quedan bajo la barra lateral y el panel de Encargos (`p2/noche-d10.png`). En `p3` el primer fantasma nace a medias bajo Encargos (`p3/fantasma1.png`) y su contorno es tenue con casillas de 24 px. | REV6A-04, REV6A-10 |
| Nivel y fecha a la vista | ✅ | Siempre arriba a la izquierda. El contador 🛏 N aparece con obras en marcha. | — |

### C. Respuesta al toque

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| < 100 ms | ✅ | Del toque a la tarjeta: fantasma 11,7 ms, jergón 20–25 ms, hoguera 17 ms. Botón de velocidad: 0,9 ms. | — |
| Destructivas con confirmación o deshacer | ✅ | Quitar no confirma, pero solo deshace una obra sola barata y la necesidad sigue: se rehace en otro sitio. No aquí se deshace con Permitir. | — |
| Gestos | ✅ | Con Elegir, un dedo arrastra la cámara y un toque corto abre la tarjeta (probado con toques reales). Tocar un jergón con un enano encima abre la ficha del enano, como se espera. | — |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Algo con sentido en 3 minutos | ⚠️ | La 6a no aporta en los primeros minutos. **El primer fantasma sale el día 5 y la primera noche en lugar propio, el día 7, en las tres partidas.** Son unos 10 minutos a 1x y 2,5 a 4x en que todos duermen acurrucados con −4. El diseño decía que "se ve en el juego en la primera noche de una partida nueva". | REV6A-07 |
| Pausa ante lo importante | ✅ | La pausa automática ante cartas y peligros sigue igual. La primera vez no pausa, salvo que se pida en "Sonido y avisos" (`p3/B-ajustes.png`). | — |
| Al volver se entiende | ✅ | La barra dice "Mañana hacen 3 lugares para dormir: 3 hogares los necesitan" y el contador 🛏 sigue arriba. | — |
| Sin esperas muertas | ✅ | Las obras solas no piden nada al jugador. | — |

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Cada cambio de ánimo dice su motivo | ⚠️ | Los motivos salen, pero algunos son falsos. En `p3`, sin hoguera, Bastián tiene "Duerme en su jergón." en la ficha y en el ánimo "Durmió en el corro, entre todos +1" (`obras.ts`: todo jergón cuenta como corro, haya fuego o no). Así una pareja también cuenta noches "en el corro" sin fuego. La tarjeta dice "Lleva 2 tallos que sobraban del fuego" y no hay fuego (`p3/B-jergon-tarjeta.png`). La causa "durmió 2 noches en la piedra pelada" sale sobre "Suelo de hierba". | REV6A-06 |
| "¿Por qué?" en dos toques | ✅ | Un toque en la obra abre "¿Por qué?" y "¿Por qué aquí?". Desde la ficha, un toque en "Su lugar" lleva al jergón y otro abre su tarjeta. | — |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ✅ | No cambió: la pista de inicio y los Encargos. La 6a no agrega nada que haya que entender al comienzo. | — |
| No se pierde la colonia en 10 min por algo que no se sabía | ✅ | Dormir en la piedra da −4 pasajero. En 12 días nadie entró en crisis por eso. | — |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| `bench.html` en el teléfono | ⚠️ | Hubo cambios de simulación (la vuelta de obras en 24 tajadas, la vista y la brasa) y de dibujo (jergones, fantasma, rayado, brasa, tabla, manos). En escritorio las pruebas de costo pasan. **Hay que pedirle a David que corra el bench.** | REV6A-13 |
| Fps estables | ✅ | Sin tirones visibles al arrastrar la cámara en Playwright (escritorio). | — |

### H. Lo nuevo se ve y tiene historia (cimiento 19)

Columnas: (1) se ve, (2) trae una mecánica, (3) reemplaza con transición, (4) tiene historia y momento, (5) no abruma.

| Cosa nueva | (1) | (2) | (3) | (4) | (5) | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| Jergón (corro y propio) | ✅ | ✅ | ✅ | ⚠️ | ✅ | `p4/zoom-alba-d8.png` (óvalos de paja), `p3/durmiendo-d11.png`. (3) Reemplaza la piedra pelada: se pasa de la pose acurrucada a la manta. (4) Queda en la crónica, pero sin tira, "Ver" ni brillo (REV6A-04). |
| Rincón y nichos (bajo tierra) | ⚠️ | ✅ | ✅ | ⚠️ | ✅ | Sin órdenes la colonia no baja, así que no se vieron. Están en la prueba "quien está solo recibe un rincón de 1 × 2 y la pareja un nicho de 2 × 2" (REV6A-13). |
| Fantasma | ✅ | ✅ | — | ✅ | ✅ | `p3/fantasma1.png`, con contorno tenue (REV6A-10). Anuncio en la barra y contador 🛏 en la barra de arriba. |
| No aquí | ✅ | ✅ | — | — | ✅ | `p3/tras-noaqui.png`. |
| "Aquí dormía" (jergón enrollado) | ⚠️ | ✅ | ✅ | ✅ | ✅ | Solo en la prueba, sin captura (no hubo muertes). |
| Brasa dormida | ✅ | ✅ | ✅ | ✅ | ✅ | `p4/vista-noche-0.png`: brasa roja con resplandor chico y tira con "Ver". (3) Se quitó el 4/3 invisible y la hoguera de siempre sigue. |
| Tabla de muescas | ✅ | ⚠️ | ✅ | ✅ | ✅ | `p4/zoom-alba-d8.png`. (2) Es un dato que la pantalla ahora sabe mostrar (días exactos en el almacén), como permite el cimiento. |
| Primera vez | ✅ | — | — | ✅ | ✅ | Una por día (prueba en `vista.test.ts`). En `p4` salieron brasa (día 1) y piedra pulida (día 5), en días distintos. |
| Libro de inventos | ✅ | — | — | ⚠️ | ✅ | `p3/B-libro.png`, `p4/vista-libro.png`. Los nombres no tienen relación con el saber (REV6A-09). |
| Manos | ⚠️ | ✅ | ✅ | — | ✅ | `art-Lo_que_lleva.png`: en gris y a 24 px, pico de lasca, pico pulido y a mano casi no se distinguen (REV6A-08). |
| Pose acurrucada | ✅ | ✅ | ✅ | — | ✅ | `p3/durmiendo-d6.png` frente a `p3/durmiendo-d11.png`. |

No hay ❌ en H.1 ni en H.2. Los ⚠️ van como P1 y P2.

## 4. Lista V6A-01 a 17 (cimiento 19, `docs/diseno.md`)

| Fila | Qué | Estado | Captura o prueba |
| --- | --- | --- | --- |
| V6A-01 | Jergones bajo los que duermen | ✅ | `p3/durmiendo-d11.png`, `p4/durmiendo-d9.png` |
| V6A-02 | Pose acurrucada frente a pose en jergón | ✅ | `p3/durmiendo-d6.png` frente a `p3/durmiendo-d11.png` |
| V6A-03 | Corro: jergones en la luz, ninguno pegado a la hoguera | ✅ | `p4/durmiendo-d9.png`: a 2 o 3 casillas, en fila a un lado del fuego más que en ronda |
| V6A-04 | Rincón y nicho con jergón; la tarjeta dice de quién, quién lo hizo y por qué ahí | ⚠️ | Jergón ✅ ("Para Bastián. Lo hizo Gundo el día 5…", `p3/B-jergon-tarjeta.png`). Rincón y nicho solo en la prueba, sin captura. |
| V6A-05 | "Su lugar" en la ficha lleva al jergón | ✅ | `p3/B-ficha-animo.png`, `p3/B-su-lugar.png` |
| V6A-06 | Fantasma un día antes, línea en la barra y contador | ✅ | `p3/fantasma1.png`, `p3/fantasma2-tarjeta.png` (🛏 2) |
| V6A-07 | Tarjeta con ¿Por qué? y ¿Por qué aquí? verdaderos, y botones de 44 px | ✅ | `p3/fantasma2-tarjeta.png`. Ver REV6A-06 para los textos de la obra terminada. |
| V6A-08 | No aquí visible y Permitir | ✅ | `p3/tras-noaqui.png`, `p3/noaqui-tarjeta.png` |
| V6A-09 | Aviso cuando no hay dónde, con causa | ⚠️ | Prueba en `obras.test.ts`, sin captura. Dice "rincones" también en la superficie. |
| V6A-10 | Momento de la primera obra sola (tira, Ver, pista) | ⚠️ | Solo una línea en la barra. No hay tira, "Ver" ni pista (REV6A-04). |
| V6A-11 | Primera noche propia con brillo de un día | ⚠️ | Barra y crónica. No hay brillo ni tira (REV6A-04). |
| V6A-12 | Hechos en la crónica | ⚠️ | Primera obra ✅ y primer lugar propio ✅ (`p3/B-cronica-registro.png`). Pareja que estrena nicho: está en el código, no salió. Va como `Otro` y está registrado. |
| V6A-13 | Carta del rincón de tallado con Sí / Mover / No | ❌ | No existe. `decisiones.md` solo dice "no se hicieron" (REV6A-02). |
| V6A-14 | Ajuste de tres niveles en el menú y en la primera carta | ❌ | No existe: el menú y "Sonido y avisos" no lo tienen (`p3/B-ajustes.png`) (REV6A-01). |
| V6A-15 | Mudanza con motivo en la barra | ⚠️ | Solo en la prueba (no hubo uniones). |
| V6A-16 | "Aquí dormía" | ⚠️ | Solo en la prueba (no hubo muertes). |
| V6A-17 | "Durmió en el corro, entre todos" en el ánimo | ✅ | `p3/B-ficha-animo.png`, `p4/B-ficha-animo.png`. Sale también sin corro (REV6A-06). |

Hay una fila más del tramo 1 que **no está en la lista V6A** pero sí en "En qué fase entra" y en el cimiento 13(d): la **habitación deducida** (dormitorio de familia o común). No hay nada en el código ni en las decisiones (REV6A-03).

## 5. Hallazgos por prioridad

### P0 (bloquean el cierre)

- **REV6A-01 · No hay ajuste "¿Cuánto hacen solos?" (cimiento 13e, V6A-14).** No está en el menú, ni al pie de una carta, ni hay un ícono en la barra. `decisiones.md` (segunda tajada) lo anota como "Pendiente: … no se hicieron", sin motivo ni fase nueva.
- **REV6A-02 · No hay carta de propuesta (cimiento 13, "lo intermedio lo proponen con una carta"; V6A-13).** El rincón de tallado con Sí / Mover / No era la carta que probaba el patrón para la 6b, la 7 y la 7b. Tiene la misma anotación sin justificación.
- **REV6A-03 · La habitación deducida no existe (cimiento 13d, tramo 1).** No hay nada que diga "dormitorio de familia" o "dormitorio común", ni relleno acotado ni función. Ni siquiera está en "Pendiente".

Cada uno se resuelve de una de dos maneras: implementarlo, o registrar en `docs/decisiones.md` que pasa al tramo 2, con su motivo, y ajustar la lista V6A y "En qué fase entra".

### P1

- **REV6A-04 · Las primeras veces de la 6a no tienen su momento (V6A-10 y 11).** La primera obra sola y la primera noche propia son solo una línea en la barra, que se pierde entre cartas ("La colonia decidió sola su primera obra…" llega incluso después de que el jugador ya tocó el fantasma). No pasan por la cola de primeras veces de la 6e (`vistaOf(sim).usar`), que ya trae tira, "Ver", brillo y el tope de una por día. Además, el primer fantasma nace a medias bajo el panel de Encargos.
- **REV6A-05 · El alcance del cierre no está claro.** `diseno.md` dice que el tramo 2 (despensa, leña, tumbas, comedor y talleres deducidos, cartas, deseos, calidad, lente de cuartos, nombres) "sigue en la misma fase". Ninguna decisión dice que la 6a se cierre solo con el tramo 1.
- **REV6A-06 · Causas y pensamientos falsos (cimiento 16).** Todo jergón cuenta como corro, haya fuego o no, así que:
  - quien duerme solo en "su jergón" recibe "Durmió en el corro, entre todos" (+1 en vez de +3);
  - una pareja sin hoguera cuenta noches "en el corro" y puede pedir un nicho.
  
  Además, "Lleva 2 tallos que sobraban del fuego" sale sin hoguera, y "durmió en la piedra pelada" sale sobre pasto.

### P2

- **REV6A-07 · Una semana durmiendo en el suelo antes de ver la 6a.** El primer fantasma sale el día 5 y la primera noche propia el día 7, en 3 de 3 partidas (los enanos duermen con su propio reloj y dos noches seguidas tardan unos 4 días). Son 10 minutos a 1x con −4 cada noche y sin ver el sistema.
- **REV6A-08 · Las manos no se distinguen en gris a la escala del mapa.** a_mano, pico_lasca y pico_pulido difieren en 1 o 2 píxeles; lanza, lanza_palo y arpón también.
- **REV6A-09 · Los nombres del Libro de inventos no cuentan nada.** La traducción sale de `hashString("invento:"+id)` sin relación con el saber: «Ojo para los hongos» se llama «el Primer Fuego» y «Hongo en la piedra», «la Brasa Joven». Los saberes de fundación tienen una página igual a todas: "Lo sabían los fundadores al llegar".
- **REV6A-10 · El fantasma se ve poco.** Contorno de puntos claro sobre pasto, a 24 px. Nace donde la cámara de inicio tiene paneles encima, y la línea de la barra no lleva a él.

### P3

- **REV6A-11 · Orden de la tarjeta.** El título es la casilla ("Suelo de hierba") y la obra va abajo. Quitar va en dorado como acción principal, y deshacer no debería verse como lo que se espera que el jugador haga.
- **REV6A-12 · Detalles de texto.**
  - `SIN_SITIO` dice "rincones" también cuando en la superficie serían jergones.
  - La barra anuncia la primera obra para Ruda y la crónica cuenta como primera la de Tórvalo (`p4`): la primera decidida y la primera hecha no son la misma.
  - La línea "decidió sola su primera obra" llega unos 45 ticks después de que aparece el fantasma.
- **REV6A-13 · Faltan escenarios de revisión.** Sin una demo no se pueden capturar los rincones y nichos bajo tierra, la mudanza por unión, "Aquí dormía", el aviso sin sitio ni la pareja que estrena nicho (V6A-04, 09, 12, 15, 16). Además, hay que pedir a David el `bench.html` en su teléfono.

## 6. Fricciones observadas al jugar, por gravedad

1. **La partida sin hoguera.** Sin órdenes no hay fuego, así que no hay corro ni "Cerca del calor". Aun así la colonia "duerme en el corro, entre todos" y la tarjeta habla de "tallos que sobraban del fuego" (REV6A-06).
2. **Cuatro a seis días acurrucados** antes del primer jergón, sin una pista de que la colonia lo va a resolver sola (REV6A-07).
3. **El momento de la primera obra pasa de largo.** Es una línea entre "Una lluvia trajo setas" y "Los devotos ven aquí la mano de…". Con 2 o 3 cartas por noche, no se lee (REV6A-04).
4. **Hay que buscar los jergones.** Con la cámara de inicio quedan bajo el panel de Encargos o la barra lateral (`p2/noche-d10.png`). "Su lugar" lo resuelve, pero hay que saber que existe.
5. **El fantasma se pierde en el pasto** a 24 px (REV6A-10).
6. Al tocar un jergón con alguien encima se abre la ficha del enano. Es esperable, pero para ver la tarjeta del jergón hay que esperar a que se mueva.

Lo que se siente bien: el ritual de cada noche, con todos caminando a su jergón, acostándose con manta y el contador 🛏 que baja. También la tarjeta del fantasma, la tarjeta de la hoguera con "Que duerma / Luz toda la noche", y la tabla de muescas junto al corro, que dice "esta colonia cuenta los días" sin una palabra.

## 7. Tareas nuevas

Se agregaron al final de `docs/experiencia/backlog.md`, en "Revisión de jugabilidad fase 6a" (REV6A-01 a REV6A-13), cada una con su criterio de aceptación.
