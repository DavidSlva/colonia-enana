# Revisión de jugabilidad · Fase 2 "Enanos como personas"

- **Fecha:** 2026-12-18
- **Versión revisada:** `main` en el commit `4e4ddc7`. Se exportó a una carpeta aparte, se construyó y se sirvió con `vite preview`. Los cambios sin commit que había en el árbol de trabajo, como la pausa automática (`src/core/autopause.ts`) que otro agente estaba escribiendo, **no** entran en esta revisión.
- **Cómo se probó:** `npm test` (94 pruebas) y `npm run build` pasan. Se corrió `scripts/revision-ui.mjs` y se jugó con Playwright en 384×832 con toque, en Pixel 7 (412×839) y en horizontal (832×384). Hubo una partida a 4× de 150 s, una partida sin órdenes hasta que murió toda la colonia y una simulación sin pantalla con dos semillas (11 y 2026) durante 5, 20 y 30 días, con y sin plan.
- **Capturas y notas:** `docs/revisiones/capturas/2026-12-18-fase-2/` (archivos `notas-*.txt` con las mediciones).

## 1. Veredicto

**No apta para cerrar la fase.** Hay un ❌ en F y otro en B.

- **F:** si el jugador no planta un huerto, toda la colonia muere de hambre entre los días 8 y 9. A 4× eso son unos 4 minutos. No hay ningún aviso antes, ni pausa, ni causa visible en la ficha.
- **B:** hay textos de 11 px, y el nivel actual queda tapado cada vez que se abre la ficha.

Las dos cosas se arreglan rápido. Lo demás funciona: la ficha, las prioridades, reclutar y las cartas responden en menos de 50 ms, los gestos no se confunden, no hay errores de página y la app se pausa sola al ocultarse.

La condición de cierre de la fase 2 ("dos colonias con distinta semilla se sienten distintas por sus habitantes") se cumple solo **en la ficha**. Una vez que la colonia está estable casi no pasa nada que se vea: en 30 días con huerto hubo 2 cartas con la semilla 11 y 0 con la 2026.

## 2. Tabla de criterios

### A. Las tres pruebas del diseño, por sistema nuevo

Las columnas son: (1) cambia lo que hace algún enano, (2) se entiende en una ficha o carta del celular, (3) genera historias.

| Sistema | (1) Cambia lo que hace | (2) Se entiende en el celular | (3) Historias | Evidencia y comentario |
| --- | --- | --- | --- | --- |
| Prioridades de trabajo | ✅ | ⚠️ | — | `assign.ts` recorre los niveles 1→4. La tabla (`09-prioridades.png`) tiene 8 oficios y solo **minería** tiene trabajos hoy. Las otras 7 columnas no hacen nada y obligan a desplazarse a lo ancho (510/384 px). Ya está en el backlog como AUD2-06. |
| Órdenes directas ("Ordenar") | ✅ | ⚠️ | — | `control.test.ts`. Si no hay marcas, la pista dice "Toca una casilla marcada" aunque no exista ninguna (`07-ordenar-sin-marcas.png`). |
| Reclutar y mover | ✅ | ✅ | — | El colono se movió 4 casillas a la orden (`28-reclutado-mover-izquierda.png`). Con la hoja a media altura queda el 45 % del mapa para tocar (`26-…`). |
| Habilidades y velocidad de trabajo | ✅ | ✅ | ⚠️ | `people.workSpeed` y `control.ts`. La pestaña es clara (`03-ficha-3-habilidades.png`), pero a media altura se ven solo 3 de 8 oficios. |
| Rasgos | ⚠️ | ⚠️ | ✅ | Los rasgos solo mueven el ánimo, el estrés, la charla y el tipo de crisis; no cambian ninguna acción directa. Hay fichas con 9 rasgos y con pares que suenan contradictorios ("Colérico" e "Imperturbable" en Tórvalo Piedrafría, semilla 11). |
| Valores y cultura del clan | ⚠️ | ✅ | ⚠️ | Solo pesan en la calidad de las charlas. Las semillas sí difieren: la 11 da un clan que "Respeta la tradición" y la 2026 uno que "Respeta la ley". Las decisiones dejan "negarse a órdenes" como pendiente. |
| Gustos y miedos | ⚠️ | ✅ | ⚠️ | Solo dan pensamientos. "Se quedó solo y tiene miedo −6" apareció en el día 1 con todos juntos (semilla 2026, Hilda Musgo). |
| Necesidades por personalidad | ✅ | ✅ | ⚠️ | Hay pensamientos como "Rezó en calma +4". La compañía tiene un problema conocido (AUD2-05). |
| Estrés y crisis | ✅ | ✅ | ✅ | La crisis suelta el trabajo (`needs.ts`, `assign.ts`). La carta nombra el motivo principal. **Huida** dice "se aleja sin rumbo", pero no hay código que lo mueva (AUD2-10). Las cartas escriben los nombres en minúscula: "Lo que más le pesa: murió **ivar hondo**, de su sangre" (`people.ts:889`, `worst.label.toLowerCase()`). |
| Recuerdos | ✅ | ✅ | ✅ | En una colonia que se moría de hambre quedaron "Los cuerpos sin enterrar", "La muerte de Ruda Cobrizo, de su sangre" y "Los días de hambre". |
| Relaciones | ✅ | ✅ | ✅ | "Tórvalo Piedrafría lo insultó −8". Una pareja nueva abre una carta (semilla 11, día 3 de verano). |
| Metas de vida | ⚠️ | ✅ | ❌ | **Se cumplen en el día 1:** "Tórvalo Musgo cumplió… formar una familia" en el tick 161 (`34-carta-meta-cumplida.png`). La semilla 5 sin pantalla dio lo mismo. La familia o pareja de fundador ya cuenta para la meta, así que esta se regala. |
| Cartas de evento | — | ✅ | ⚠️ | Se leen bien en 384 px. Todas traen solo "Entendido" y no hay ninguna decisión. Una muerte no abre carta. |

**Resultado A: ⚠️.** Ningún sistema falla las tres pruebas, pero las metas de vida fallan la (3) y los rasgos, los valores y los gustos pasan la (1) solo de forma indirecta. Se mandan a la auditoría como candidatos a mejorar (ya hay tareas AUD2 sobre varios).

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | Script y las tres partidas: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | `desbordeHorizontal: false` en vertical y horizontal, también con ficha y diálogos abiertos. | — |
| Objetivos táctiles ≥ 44 px | ⚠️ | Las pestañas de la ficha miden **40 px** de alto (`#f-tabs button`, 68×40…110×40). Todo lo demás llega a 44 o más. | `style.css`: `#f-tabs button { min-height: 44px }`. P2. |
| Ningún texto < 12 px | ❌ | 11 px en: "superficie" (`#z-label small`), "Colonos" y "Trabajo" (`#sidebar button`), los apellidos de la tabla de prioridades (`.pn small`) y el costo por tick (`#s-perf`). | Subirlos a 12 px como mínimo y sacar `#s-perf` de la vista normal (que solo se vea con `?debug`). **P0** (bloquea el cierre y es trivial). |
| Textos de estado importantes ≥ 14 px | ⚠️ | La fecha (`#s-date`) mide 12 px con opacidad .8. | Fecha a 14 px. P1. |
| Botones sin cortes | ⚠️ | "Seleccionar" se sale de su botón en 384 px (`01-inicio-384.png`, `vertical-384.png`). | Etiqueta corta ("Tocar" o "Elegir") o `font-size` adaptable. P2. |
| Estados sin depender solo del color | ⚠️ | Reclutado (escudo) y muerto (⊗) se ven bien (`26-…`, `31-…`). **La crisis** solo cambia el punto de ánimo a rojo, y **el hambre** solo cambia el borde a rojo (`render.ts:299-308`). Los 7 colonos son círculos iguales; en la captura no hay forma de distinguirlos. | En el mapa, ícono 💢 o forma de rayo para la crisis y un ícono de plato vacío para el hambre. P1. |
| Nivel y fecha siempre a la vista | ❌ | La fecha sí. **El nivel queda tapado por la ficha** en vertical (Pixel 7: la etiqueta está en y=406–433 y la hoja empieza en y=381) y en horizontal (la hoja cubre `#zbar`) (`21-pixel7-ficha.png`, `21-horiz-ficha.png`, `02-ficha-animo.png`). | Poner "Nivel −1" junto a la fecha en el HUD (`index.html`, `main.ts`, `updateZ`) o subir `#zbar` por encima de la hoja. **P0**. |

### C. Respuesta al toque

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Respuesta < 100 ms | ✅ | Desde el toque hasta el cambio en el DOM o el canvas: tocar un colono 9,5 ms; pestañas 1,9–8,8 ms; Reclutar 23 ms; lista 17 ms; prioridades 13 ms; tocar una prioridad 4,9 ms; velocidad 2,4 ms; bajar de nivel 1,8 ms; vista previa al pintar 24–48 ms (`notas-juego.txt`, `notas-flujo.txt`). Todo queda dentro del cuadro siguiente. | — |
| Acciones destructivas con confirmación o deshacer | ⚠️ | "Nueva partida" pide confirmación (`19-confirmar-nueva.png`). **Cancelar zona** borra 30 marcas sin confirmar y sin deshacer. | Botón "Deshacer" en un aviso durante 5 s tras cancelar más de 9 casillas (`main.ts`). P2. |
| Un dedo pinta, dos mueven | ✅ | Con Excavar activo, un gesto de dos dedos movió la cámara (cx 64,4 → 61,0) y no agregó marcas (1 → 1). | — |
| Toque de mover con reclutado | ⚠️ | Con un reclutado elegido, tocar cerca de otro enano (radio de 26 px, más que una casilla de 24 px) **cambia la selección** en vez de mover. En la partida el colono no se movió (`06-…`, `27-…`). | Con un reclutado elegido, tocar a otro enano solo lo elige si el toque cae dentro de su casilla. Si cae afuera, se mueve (`main.ts`, `onMapTap`). P2. |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Algo con sentido en 3 minutos | ✅ | El huerto se planta al instante y la escalera de la superficie se cava en ~25 s a 1× (tick 266). | — |
| Pausa al ocultarse | ✅ | `visibilitychange` oculto: el tick queda en 372, 372, 372. | — |
| Pausa ante algo importante | ❌ | No hay pausa ante crisis ni muertes: cinco enanos murieron sin pausa y sin alerta (`notas-hambre.txt`, `31-primera-muerte.png`). Lo está implementando otro agente (EXP-03, sin commit). | Terminar EXP-03 y que cubra **muertes** y **comida baja**. P1 (en curso). |
| Al volver se entiende qué pasó | ⚠️ | El registro muestra 3 líneas y guarda 8. Las muertes no dejan carta. Con 0 vivos el juego sigue corriendo sin ningún mensaje (`35-colonia-muerta.png`). | Carta de muerte con su causa. Carta "Fin de un capítulo" con 0 vivos (EXP-22, adelantarla). P1. |
| Sin esperas muertas largas | ⚠️ | Con el huerto plantado y la sala sin poder alcanzarse, pasaron **150 s a 4× (5,5 días)** con 0 cartas, 0 líneas nuevas y los 7 colonos "Sin hacer nada" (`16-tras-jugar.png`). Sin pantalla, en 30 días con huerto hubo 2 cartas (semilla 11) y 0 (semilla 2026). | Eventos del director (fase 3) y, mientras tanto, la tarea REV2-04 (avisar de marcas que nadie alcanza). P1. |

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Cambio de ánimo con su motivo | ✅ | "Por qué se siente así" con valores (`02-ficha-animo.png`, `26-…`). | — |
| Crisis con su motivo | ✅ | La carta dice "Lo que más le pesa: …". Falla la mayúscula de los nombres (ver A). | Arreglar `toLowerCase` (REV2-06). P1. |
| Muerte con su motivo | ❌ | La causa sale **solo** en una línea del registro que se pierde enseguida (5 muertes entre dos lecturas). La ficha del muerto dice "Difunto (−15)… Nada en particular" y sigue ofreciendo Ordenar y Reclutar (`33-ficha-muerto.png`). | En la ficha del muerto: "Murió de hambre el día 8 de primavera" y sin botones de acción. Carta de muerte. P1. |
| "¿Por qué pasó?" en ≤ 2 toques | ⚠️ | Ánimo: 1 toque (la ficha abre en Ánimo) ✅. Crisis: 2 toques (Cartas → carta) ✅. Muerte: no se puede responder desde la ficha ❌. | Igual que arriba. |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ⚠️ | La pantalla inicial (`01-inicio-384.png`) muestra pasto, 7 círculos y el registro "La expedición llega a la montaña". No hay objetivo ni pista. Excavar sobre pasto no hace nada. El camino útil (escalera, luego bajar, luego escalera abajo, luego excavar) no se ve. | EXP-06 (pistas) con `pista_bienvenida` y `pista_huerto` antes de la escalera. P1. |
| No perder la colonia en 10 min por algo imposible de saber | ❌ | **Sin huerto, todos mueren de hambre:** primera muerte en el día 8, la colonia entera en el día 9 (semillas 11, 2026 y la partida en el navegador). A 4× son ~3,8 min de juego real; a 1×, unos 16 min. La comida baja de 30 a 0 sin alerta, los enanos hambrientos figuran como "Sin hacer nada" y nadie se come los hongos morados de la superficie aunque son comestibles (solo dan comida si se marcan para excavar, y nada lo dice). Con 2 huertos plantados al inicio, la colonia vive 30 días con 314 de comida. | REV2-01. **P0**. |
| Error común que deja la colonia quieta | ⚠️ | Si se marca la escalera del nivel −1 y después la sala encima, la marca de excavar **pisa** la de escalera (Mark 2 → 1). La sala queda sin acceso y no hay ningún aviso: los colonos quedan "Sin hacer nada" para siempre (`24-…`, `25-…`, `notas-flujo.txt`). Comprobado sin pantalla: con la escalera marcada después, la sala se cava sin problema. | REV2-04. P1. |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| `bench.html` en ✅ | ⚠️ | No se pudo correr en el teléfono. La fase 2 suma el módulo de personas: la prueba da 0,063 ms/tick de media con 500 personas (peor tick 8,2 ms) y el costo por tick del HUD se mantiene entre 0,03 y 0,7 ms. | **Pedir a David que corra `/colonia-enana/bench.html` en su teléfono** (hubo un cambio grande en la simulación). |
| FPS estables al mover la cámara | ✅ | Chromium sin pantalla a 60 Hz: quieto, media 16,67 ms (p95 16,7, máx 16,8); moviendo con un dedo, media 16,67 ms (máx 16,8). Sin tirones. | — |

## 3. Fricciones observadas al jugar (de más a menos grave)

1. **La colonia muere de hambre sin aviso** (días 8–9, ~4 min a 4×). La única señal es el 🍄 del HUD, que baja hasta 0. No hay alerta ni pausa, y la ficha de los muertos no dice de qué murieron (F, E).
2. **La sala del nivel −1 nunca se cava** si la escalera de abajo se marcó antes que la sala: la sala pisa la escalera y nadie avisa. 150 s a 4× con todos "Sin hacer nada" (F, D).
3. **No hay pausa ni carta ante muertes**, y una colonia con 0 vivos sigue corriendo como si nada (D).
4. **La ficha tapa el nivel actual**, y en el nivel −1 no se ve con claridad dónde baja la escalera de arriba (`24-…`) (B).
5. **Las metas de vida se cumplen el día 1** para los fundadores con pareja, así que la carta "Una meta cumplida" pierde peso (A3).
6. **Tabla de prioridades con 7 columnas que no hacen nada.** Hay que desplazarse a lo ancho para ver oficios sin trabajos (AUD2-06).
7. **Nombres en minúscula en las cartas de crisis** ("murió ivar hondo").
8. **Con un reclutado elegido, tocar cerca de otro enano cambia la selección** en vez de mover.
9. **La crisis y el hambre en el mapa se ven solo por color**, y los colonos son círculos idénticos.
10. Detalles: textos de 11 px, pestañas de 40 px, "Seleccionar" cortado, la pista de reclutar tapa a dos enanos (`26-…`), "Huida" no hace lo que dice su texto (AUD2-10), fichas con hasta 9 rasgos y algunos que parecen contradictorios, y nombres de pila repetidos (tres "Hilda" en la semilla 2026; dos "Tórvalo" en la 11 y en otra partida).

## 4. Tareas nuevas

Quedaron en `docs/experiencia/backlog.md`, sección "Revisión fase 2", con su criterio de aceptación:

- **REV2-01 · No morir de hambre sin aviso · P0**
- **REV2-02 · Textos de al menos 12 px · P0**
- **REV2-03 · Nivel siempre visible · P0**
- REV2-04 · Avisar de marcas que nadie alcanza y no pisar escaleras · P1
- REV2-05 · Muerte con causa: ficha y carta · P1
- REV2-06 · Nombres con mayúscula en las cartas · P1
- REV2-07 · Metas de vida que no se cumplen al llegar · P1
- REV2-08 · Crisis y hambre en el mapa con forma, no solo color · P1
- REV2-09 · Fecha a 14 px y pestañas de 44 px · P2
- REV2-10 · Tocar para mover con un reclutado · P2
- REV2-11 · Deshacer al cancelar una zona grande · P2
- REV2-12 · "Seleccionar" sin cortarse · P2

Se apoyan en tareas que ya existen: EXP-03 (pausa automática, en curso), EXP-06 (pistas), EXP-22 (fin de un capítulo), AUD2-06 (prioridades) y AUD2-10 (huida).
