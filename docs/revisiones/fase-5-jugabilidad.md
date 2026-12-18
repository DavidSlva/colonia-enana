# Revisión de jugabilidad · Fase 5 "Conocimiento y primera transición"

- **Fecha:** 2026-12-18
- **Versión revisada:** commit `45f18c8`. El juego se construyó con `npm run build` (el árbol de trabajo solo tenía `CLAUDE.md` cambiado) y se sirvió con `npx vite preview --port 4185`. Las partidas sin pantalla se jugaron en un worktree limpio de `45f18c8` (borrado al terminar). Mientras tanto, otra sesión cambiaba el código en paralelo (auditoría AUD5-*). Esos cambios **no** entran en esta revisión, y algunos puntos de este informe pueden estar ya cambiados en el árbol (ver la columna "Notas" de las tareas).
- **Condición de cierre (`docs/diseno.md`, fase 5):** "se puede pasar de era, y también fallar y retroceder".
- **Cómo se probó:**
  - `npm test` (460 pruebas en 49 archivos) y `npm run build` pasan.
  - `scripts/revision-ui.mjs` en 384×832 y 832×384: 0 errores, 0 objetivos chicos, 0 textos chicos y 0 desbordes.
  - **Partida nueva con toque real** en Pixel 7 (7 min a 4×, hasta el día 14) y en 384×832 (hasta el día 3, abrir Saber, elegir quién, asignar y ver Colonos).
  - **Partidas sin pantalla en el mapa del juego** (128×128×10, 7 fundadores y el lugar sugerido 1 del mundo, como `worker.ts`) con `strategyDay` y `strategyInquiries`, respondiendo las cartas, 6 años: mundo 777 con las semillas 1, 2 y 3, mundo 1, mundo 2026, mundo 777 sin indagar, mundo 777 descuidada, y mundo 777 con hambruna forzada en el Asentamiento (comida a 0 cada día). En los momentos clave se guardó la partida (3/5, 4/5, transición, Asentamiento, retroceso) y luego se **importó en el navegador**.
  - **En el navegador, con ⏩ y toque real:** (a) partida en la transición (semilla 3, Pixel 7): fracasa, se reintenta, pasa las tres crisis y llega la carta de la nueva era; (b) partida en 4/5 (semilla 2, 384×832) hasta la tercera crisis; (c) partida en retroceso con 15 días (Pixel 7): la cuenta atrás se frena sola.
  - `?demo=saber` y `demoEra()` en Pixel 7, 384×832 y 832×384: cerca, transición, nueva era, bajo el piso, retroceso, caída y Pendientes.
- **Capturas y notas:** fuera del repositorio, en `/tmp/claude-0/s/548215010341/scratchpad/rev5/` (`play-*.txt` son las partidas sin pantalla; `c3b.txt`, `c2-*`, `rt.txt` y `*-demo.txt` son las del navegador).

## 1. Veredicto

**No apta para cerrar la fase hasta arreglar 1 P0 chico. Después de eso, queda apta con reparos.**

**La condición se cumple.** En el mapa del juego, la estrategia que indaga llega a la Era del Asentamiento en 2 de 5 partidas (años 3,8 y 4,0). La semilla 3 **fracasa** el primer intento, porque "Aguantar el frío" baja la energía bajo el umbral, olvida Cuenta de las lunas y vuelve a intentarlo. Con hambre en el Asentamiento, la colonia recibe el aviso, la cuenta atrás de 30 días y **retrocede** a la Piedra Viva, y olvida 5 saberes. En el navegador se vio todo: la transición con sus tres crisis, la carta "Una nueva era", el fracaso con su pérdida, la cuenta atrás y "La era se sostuvo". Los paneles nuevos se leen bien en 384 px (0 textos chicos, 0 objetivos chicos, 0 desbordes, en vertical y en horizontal), y responden al toque en 10 ms ("elegir quién") y 18 ms (asignar).

**Lo que bloquea:**

- **P0 (REV5-01). Al abrir una partida guardada faltan el indicador de era y el botón Saber.** Pasa al recargar la app (que es como empieza cada sesión después de la primera) y al importar. La partida abre en pausa y, mientras está en pausa, los dos botones no aparecen. Con la partida en marcha, solo aparecen cuando cambia algo: 7 a 12 s a 4× al recargar. Después de importar, a 1×, el indicador **no apareció en 5 minutos** en dos partidas. La causa está en `main.ts`: el worker manda la foto con `saber` y `era` al cargar, y el mensaje `loaded` llega **después** y llama a `resetSaberEra()`, que oculta todo. El worker no vuelve a mandar nada mientras la vista no cambie.

**Reparos importantes (P1):**

- **El ritmo es casi el doble del medido (REV5-02).** En el mapa real, con el lugar sugerido, la era cambia en el año 3,8 a 4,0, y no 2,6. En 3 de 5 partidas no cambia en 6 años, porque la población no llega (7 fundadores y "nacidos en la colonia", que vale 30 puntos). Además, ⏩ se detiene en **cada** carta, también en las buenas, y por eso avanza unos 3 días por minuto (20 min por año). Con eso, la transición llega a los 75–80 min de ⏩, no a los ~40.
- **"Lo que falta" no se ve en las razones del medidor (REV5-03).** Las partes que valen 0 no se muestran. En Población se lee "11 enanos +34 · lugar para todos +20" y "falta 6", pero no aparece "nacidos en la colonia (0 de 2): hasta +30", que es justo lo que falta. En Energía falta "años con excedente", que vale 35 y es lo que más demora la transición.
- **La carta "Solo X sabe…" sale después de cada descubrimiento, pausa y da una causa falsa (REV5-04).** Hubo entre 7 y 9 por partida, siempre al día siguiente de descubrir algo, con "¿Por qué? Murieron o se fueron los demás que sabían…", cuando nadie murió. En 9 partidas de 6 años no se perdió ningún saber por muerte: la enseñanza automática siempre llegó antes. El aviso que debía anunciar la pérdida termina siendo ruido.
- **El panel dice que una línea sin nadie "no avanza" y la marca "detenida", pero sí avanza (REV5-05).** En la partida de Pixel 7, "Hierba de la herida" estaba en 27 % "· detenida" al día 14, sin nadie asignado. Sin indagar, la colonia descubre lo mismo, pero más tarde: 14 saberes al día 332 en lugar del día 71. Nada en la pantalla explica qué es una línea ni para qué asignar a alguien: no hay pista ni entrada en la Guía (REV5-06).
- **Las decisiones de las crisis pesan, pero no se ve cuánto (REV5-07).** "Aguantar el frío" resta 10 a la energía, y en la semilla 3 hizo fracasar el cambio al día siguiente. La carta solo muestra el texto de cada opción. Mientras el cambio flaquea, el panel no dice cuántos días quedan para recuperarlo: en ⏩ fueron 65 s reales entre "El cambio flaquea" y "fracasó".
- **El saber se agota mucho antes de la transición (REV5-08).** Con la estrategia que indaga, no quedan líneas desde el día 80 (año 1,3) en el mundo 777, y desde el día 170 a 280 en otros. Durante 1,5 a 4,5 años el panel Saber no tiene ninguna decisión.

## 2. Tabla de criterios

### A. Las tres pruebas del diseño, por sistema nuevo de la fase

Las columnas son: (1) cambia lo que hace algún enano, (2) se entiende en una carta o ficha del celular, (3) genera historias que el jugador querría contar.

| Sistema | (1) | (2) | (3) | Evidencia y comentario |
| --- | --- | --- | --- | --- |
| Portadores y enseñanza | ✅ | ✅ | ✅ | Sin portador no se arma hoguera, no se talla, no se planta. La enseñanza es automática y se puede pedir ("Que lo enseñe a alguien", con los más jóvenes primero: `n384-demo-saber-ensenar.png`). El panel ordena de lo más frágil a lo más seguro y dice "Solo lo sabe Agna, que tiene 71 años". Historia: "Selma Vetaoscura, 61 años, era la única que sabía encerrar hozadores". |
| Pérdida de un saber | ✅ | ❌ | ⚠️ | Lo que habilitaba deja de andar. **Pero** el aviso "Solo X sabe" sale después de cada descubrimiento, pausa y da una causa falsa (REV5-04). En 9 partidas no hubo ninguna pérdida natural: solo las forzadas por fracaso o retroceso, y esas dicen "En el desorden de estos días y nadie más aprendió…" de saberes que sabían 14 enanos (REV5-12). |
| Líneas de indagación | ✅ | ⚠️ | ✅ | Quien indaga trabaja al 70 % y aparece "Indagando: hierba de la herida" en Colonos (`n384-asig-colonos.png`). Cada línea es una carta grande con la chispa ("Doran vio a un hozador herido revolcarse en el mismo musgo"), lo que abre y un botón de 48 px (`pixel7-saber.png`). **Pero** "detenida / no avanza" es falso (REV5-05), nada explica qué es una línea (REV5-06), y la lista de quién usa dos escalas distintas ("puede · ~6 días" y "●○○ poca") (REV5-11). |
| Medidores y transición | ✅ | ⚠️ | ✅ | La transición cambia la partida: crisis, pausas y pérdida si fracasa. El panel muestra cinco barras con el umbral, valor/umbral y "falta N" (`n384-demo-era-0.png`, `c3b-carta-a-era-49.png`). **Pero** las razones no muestran lo que falta (REV5-03). Historia: "El primer intento se cayó porque decidimos aguantar el frío, y olvidamos la cuenta de las lunas". |
| Crisis de la transición | ⚠️ | ⚠️ | ✅ | Las decisiones solo mueven ánimo y los medidores, por unos días. "Todos a juntar combustible" no manda a nadie a juntar, y "Una sola hoguera" no apaga ninguna: el resultado dice "Se apagan las hogueras pequeñas", pero el mapa no cambia (REV5-09, para la auditoría). No se ve el peso de cada opción (REV5-07). |
| Retroceso | ✅ | ✅ | ✅ | Aviso a los 3 días bajo el piso, cuenta atrás visible ("↓ 14 d" con borde rojo, "Energía ▼ bajo el piso 24/75": `rt-era.png`), "La era se sostuvo" cuando se recupera, y la carta "La colonia retrocede". Al retroceder salen 6 cartas que pausan en el mismo tick (REV5-10). |
| Carta de nueva era | — | ⚠️ | ✅ | Es un momento a pantalla casi completa (`c3b-momento-53.png`), pero no dice qué cambia: ahora hay piso y riesgo de retroceso, y las metas suben (el texto del núcleo, "Ahora sostenerla cuesta más", se pierde). Además dice "◇ Legado" y debajo "(sin legado especial)" (REV5-13). |

**Resultado A: ❌**, porque la pérdida no se entiende en su carta: el aviso tiene una causa falsa y llega siempre (REV5-04). No es P0 porque no rompe la partida, pero hay que arreglarlo antes de cerrar o dejar documentado por qué se acepta.

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | `revision-ui.mjs`, la demostración y todas las partidas: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | En vertical y en horizontal: juego, Saber, elegir quién, enseñar, panel de la era, la carta de nueva era y Pendientes. | — |
| Objetivos táctiles ≥ 44 px | ✅ | 0 en todas las pantallas nuevas (medido también con `summary` de los medidores). | — |
| Ningún texto < 12 px | ✅ | 0 en todas. | — |
| Sin depender solo del color | ✅ | Riesgo con forma y palabra (⚠ En peligro, ◐ Frágil, ● Seguro), medidores con "✓ listo / falta N / ▼ bajo el piso", indicador con "3/5", "→ 21 d", "↓ 16 d" y "⚠ piso". | — |
| Nivel, fecha y era siempre a la vista | ❌ | **Al abrir una partida guardada, el indicador de era y el botón Saber no aparecen** (REV5-01). En horizontal, con Era, Colonos, Trabajo, Saber y Cartas, el último botón termina en y = 370 de 384: entra justo. | REV5-01. |

### C. Respuesta al toque

| Criterio | Estado | Evidencia |
| --- | --- | --- |
| < 100 ms | ✅ | Medido en la página (del `click` al siguiente cuadro): tocar "Nadie indaga: elegir quién" tarda 10 ms y asignar, 18 ms. La interfaz midió 14 ms al abrir la era y 18 ms al abrir Saber (decisión "Interfaz de la fase 5"). |
| Destructivas con confirmación | ✅ | No hay acciones destructivas nuevas. Asignar se deshace con "Nadie". |
| Gestos | ✅ | Sin cambios en esta fase. |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Algo con sentido en 3 min | ✅ | Al día 3 (≈ 1 min a 4×) salen las primeras ideas, y asignar a alguien toma dos toques. | — |
| Pausa ante lo importante | ✅ con exceso | El inicio de la transición y del retroceso pausan, y cada crisis pausa. **Pero** también pausan 7 a 9 avisos "Solo X sabe" por partida (REV5-04) y, al retroceder, 6 cartas en el mismo tick (REV5-10). | REV5-04, REV5-10. |
| Al volver se entiende qué pasó | ❌ | Faltan el indicador y Saber (REV5-01). Pendientes sí muestra "Retroceso de era: quedan 13 días" (rango 3) y la crisis en curso. | REV5-01. |
| Sin esperas muertas largas | ⚠️ | La transición llega en el año 3,8–4,0 en el mapa real, o no llega en 6 años (3 de 5). El saber se acaba entre el año 1,3 y el 4,7. En el Asentamiento no hay salida ni líneas (está previsto: la Era del Bronce no se juega todavía). | REV5-02, REV5-08. |

**Mediciones del ritmo** (partidas sin pantalla, mapa real, lugar sugerido 1):

| Partida | Inicio de la transición | Nueva era | Lo que faltaba al año 6 |
| --- | --- | --- | --- |
| Mundo 777, semilla 1 | — | — | población 45/60 y energía 27/60 (la estrategia no sostiene el fuego) |
| Mundo 777, semilla 2 | año 3,3 | año 3,8 (normal) | — |
| Mundo 777, semilla 3 | año 2,7 (fracasa), 3,5 | año 4,0 (normal) | — |
| Mundo 1, semilla 1 | — | — | población 54/60 |
| Mundo 2026, semilla 1 | — | — | población 57/60 |

En el navegador, ⏩ avanzó 64 días en 1300 s (≈ 3 días por minuto) porque se detiene en cada carta ("⏩ Novedad: Una figura en la piedra"). Es decir, unos 20 minutos por año de juego. El año 3,8 son **unos 75 min de ⏩**, y en las partidas que no llegan, más de 2 horas.

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Cada crisis, pérdida y cambio con su motivo | ⚠️ | Las cartas de la era tienen "¿Por qué?" y "⏳ Ver la era y sus medidores", y las del saber, "💭 Ver en Saber". El fracaso dice "Energía no se sostuvo… Se perdió Cuenta de las lunas". **Pero** "Solo X sabe" da una causa falsa (REV5-04); "La era se sostuvo" responde "¿Por qué?" con la causa del problema ("Algún medidor lleva días bajo el piso", REV5-15); y las razones del medidor no muestran lo que falta (REV5-03). | REV5-03, REV5-04, REV5-15. |
| "¿Por qué?" en dos toques | ✅ | Carta → "Ver la era" → medidor → razones son 3 toques, pero la causa principal ya está en la carta (2 toques). | — |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ✅ | La carta de llegada y la primera pista no cambian. Los botones nuevos esperan: el indicador muestra "Piedra Viva 1/5" y Saber aparece sin número. | — |
| No se pierde por algo imposible de saber | ✅ | Nada de la fase 5 mata ni quita algo en los primeros 10 minutos. El retroceso no existe en la primera era. | — |
| Los avisos nuevos no abruman | ⚠️ | En los primeros 14 días sin asignar, lo nuevo son el número ámbar de Saber, una tostada ("💭 Nueva idea: Hierba de la herida (y 2 más)") y **el primer puesto de Pendientes al día 3: "💭 3 ideas sin nadie que las indague"**, que queda por encima del encargo "Llenar la despensa" (`n384-asig-badge.png`). Si el jugador asigna, desde el día 7 llega un descubrimiento cada ~5 días, cada uno seguido de "Solo X sabe" con pausa. Ninguna pista explica qué es el Saber, qué es una línea ni qué significa "1/5" (REV5-06). | REV5-06, REV5-14. |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia |
| --- | --- | --- |
| `bench.html` | ⚠️ no medido aquí | La auditoría en paralelo midió el saber con 500 N0 + 10 000 N1 y ya cambió la foto lenta (AUD5-01, AUD5-03). Hace falta que David corra `bench.html` en su teléfono después de esos cambios. |
| fps estables | ✅ | Sin tirones visibles en las capturas. Abrir los paneles no frena el juego. |

## 3. Fricciones al jugar, en orden de gravedad

1. **Volví a la partida y no estaban ni la era ni el Saber** (REV5-01). Al importar la partida de la transición, el indicador apareció recién después de varios segundos corriendo. A 1×, en dos partidas importadas, no apareció en 5 minutos.
2. **"¿Qué me falta para la Población?"** (REV5-03). Decía "falta 6" y mostraba solo lo que ya sumaba. La palabra "nacidos" no aparece en ninguna parte hasta que nace el primero.
3. **"Solo Erza sabe hierba de la herida… Murieron o se fueron los demás"** al día siguiente de que Erza lo descubriera (REV5-04). Pausa, baja a 1× y se repite con cada descubrimiento.
4. **"27 % · detenida"** en una línea que avanzaba sola (REV5-05). No se entiende si asignar es necesario o solo acelera.
5. **Elegí "Aguantar el frío" y la transición fracasó** (REV5-07). Nada en la carta decía que restaba 10 a la energía, y la energía estaba en 63/60. Con ⏩, entre "El cambio flaquea" y "fracasó" pasaron 65 s.
6. **Casi 4 años con el panel Saber vacío** (REV5-08), mientras se espera que la población llegue a 16.
7. **Al retroceder, 5 cartas "Se perdió: …" y "La colonia retrocede", todas con pausa**, más la carta de la caída (REV5-10). Las pérdidas dicen "nadie más aprendió" de saberes que sabía toda la colonia (REV5-12).
8. **En Pendientes queda "Crisis: Segunda crisis: el fuego no alcanza" durante 10 días** después de responderla, y el texto repite "Crisis: … crisis" (REV5-14, REV5-16).
9. **La carta "Una nueva era" no dice qué cambia** y muestra a la vez "◇ Legado" y "(sin legado especial)" (REV5-13).
10. **En el menú, "⭐ Camino de la era" son los hitos**, no la era ni sus medidores (REV5-16).

## 4. Hallazgos

| Id | Prioridad | Hallazgo |
| --- | --- | --- |
| REV5-01 | **P0** | El indicador de era y el botón Saber desaparecen al abrir o importar una partida. |
| REV5-02 | P1 | El ritmo real es de 3,8 a más de 6 años, no de 2,6: la población de 7 fundadores no llega, y ⏩ se detiene en cada carta. |
| REV5-03 | P1 | Las razones del medidor no muestran lo que falta ni el máximo de cada parte. |
| REV5-04 | P1 | "Solo X sabe" sale después de cada descubrimiento, pausa y da una causa falsa. |
| REV5-05 | P1 | "Sin nadie, la línea no avanza" y "detenida" son falsos. |
| REV5-06 | P1 | No hay pista ni Guía para el Saber, las líneas y la era. |
| REV5-07 | P1 | No se ve el peso de las decisiones de crisis, ni los días que quedan cuando el cambio flaquea. |
| REV5-08 | P1 | Las líneas se agotan entre el año 1,3 y el 4,7, antes de la transición. |
| REV5-09 | P2 | Las decisiones de crisis no cambian lo que hace ningún enano (para la auditoría). |
| REV5-10 | P2 | El retroceso dispara 6 cartas con pausa en el mismo tick. |
| REV5-11 | P2 | La lista de quién indaga usa dos escalas de chance. |
| REV5-12 | P2 | El texto de las pérdidas forzadas no es justo ni claro. |
| REV5-13 | P2 | La carta "Una nueva era" no dice qué cambia, y su legado se contradice. |
| REV5-14 | P2 | Pendientes: "ideas sin nadie" en primer lugar al día 3, y la crisis ya respondida queda 10 días. |
| REV5-15 | P3 | "La era se sostuvo" responde "¿Por qué?" con la causa del problema. |
| REV5-16 | P3 | Textos repetidos ("Crisis: Primera crisis:", "Etapa 1 de 3: Primera crisis:") y "Camino de la era" para los hitos. |

Las tareas, con su criterio de aceptación, están en `docs/experiencia/backlog.md`, en "Revisión fase 5".

## 5. Para la auditoría

- **Crisis (REV5-09):** fallan la prueba (1). Darles un efecto en el mundo ("Todos a juntar combustible" pone la prioridad de recolección alta unos días, y "Una sola hoguera" apaga las demás) o reescribir los resultados para que no prometan lo que el mapa no muestra.
- **Era del Asentamiento:** sin salida ni líneas, es una meseta sin decisiones propias. Está previsto (la Era del Bronce no se juega), pero conviene decirlo en la carta de la nueva era, o abrir líneas del Asentamiento.
