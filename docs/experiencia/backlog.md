# Backlog de experiencia de juego

Tareas pequeñas e implementables para llevar al juego lo decidido en `docs/experiencia/jugabilidad.md`. Están en orden de prioridad y ubicadas en las fases de `docs/diseno.md`. Las revisiones (`revision-jugabilidad`, `auditoria-eliminar-mejorar`) agregan sus tareas al final, en "Tareas de revisiones".

**Formato:** id · título · fase · tamaño (S: menos de medio día de agente, M: un día, L: varios) · depende de. Cada tarea trae su **criterio de aceptación** (CA), que debe comprobarse con una prueba de vitest o con Playwright en 384×832.

**Contenido ya listo** (no hace falta escribirlo): `src/content/` con tipos, 29 eventos, 15 encargos, 7 hitos, 30 pistas y los ajustes del director, validados por `src/content/content.test.ts`.

**Cambio de fase propuesto:** `docs/diseno.md` pone el director de eventos en la fase 8, pero la fase 3 pide 40 plantillas de eventos, y sin director no tienen ritmo. Decidimos adelantar a la fase 3 un **director v1** (solo la era 1, sin historia previa ni mundo exterior) y dejar para la fase 8 el director completo. Hay que registrarlo en `docs/decisiones.md` y actualizar la lista de fases.

---

## Prioridad 1: cerrar la fase 2 con cartas legibles y sesiones cortas

Estas tareas usan lo que ya existe (cartas `EventCard`, registro, guardado al ocultar) y mejoran mucho la sesión sin esperar al director.

### EXP-01 · Siempre abrir en pausa con "Resumen al volver" · fase 2 · S
- Al cargar una partida, la simulación arranca en pausa. Si pasaron más de 2 minutos reales desde el último guardado, se muestra una carta sin opciones con la fecha, la estación, las últimas 3 líneas del registro y lo primero de Pendientes (o las cartas sin resolver, mientras no exista EXP-04). Botón **Seguir**.
- La partida nueva arranca en pausa con la **carta de llegada** (título "Llegada a la montaña", texto de dos líneas con la estación y el número de colonos) y el botón **Empezar**.
- **CA:** con Playwright, recargar la página deja el juego en pausa y muestra la carta; tocar Seguir la cierra y el tick avanza. Guardar la hora real en el guardado no cambia la simulación (prueba de determinismo intacta).
- ✅ **Hecho (2026-12-18).** El worker siempre arranca en pausa (`new` y `load`). La partida nueva abre con la carta "Llegada a la montaña" (botón Empezar); la guardada, con el "Resumen al volver" (fecha, reservas, las 3 últimas líneas del registro, crisis y cartas pendientes; botón Seguir). Se muestra al abrir la app siempre (así lo pide el CA al recargar) y al volver de segundo plano tras más de 2 minutos. La hora real del último guardado va en `localStorage` (`colonia-enana:guardado-en`), fuera de la partida: no toca la simulación. Comprobado con Playwright en Pixel 7: al recargar, el tick no avanza hasta tocar Seguir.

### EXP-02 · Cartas v2: gravedad, color y "¿Por qué?" · fase 2 · M
- Extender `EventCard` (`src/core/people/api.ts`) con `gravedad: "buena" | "neutra" | "mala" | "amenaza"`, `causa?: string`, `personIds?: number[]` y `optionCosts?: string[]`.
- La carta muestra un borde y un ícono según la gravedad (no solo color: forma también, regla B de `revision-jugabilidad`) y un botón **¿Por qué?** que despliega la causa en la misma carta.
- **CA:** prueba de protocolo que serializa una carta con todos los campos. Captura a 384 px con una carta de cada gravedad legible sin desborde. "¿Por qué?" se abre en un toque.
- ✅ **Hecho (2026-12-18).** Botón **¿Por qué?** que despliega `card.cause` en la carta (no se cierra al llegar la lista nueva) y `cardTone` (`src/feel`) usa `gravity`; las palabras quedan de respaldo. Gravedad con color, forma y palabra desde EXP-03.

### EXP-03 · Pausa automática por gravedad y ajustes · fase 2 · S · depende de EXP-02
- Reglas de la tabla de `jugabilidad.md` §3.4. Ajustes en el menú: "pausar en malas" (sí), "pausar en crisis" (sí), "pausar en todo" (no). Se guardan en `localStorage` (son preferencias del jugador, no de la partida).
- A 4× o más, una carta ámbar o roja también vuelve la velocidad a 1×.
- Carta con opciones sin responder: tras 2 días de juego se aplica la primera opción, y queda anotado en el registro.
- **CA:** pruebas de la simulación: una carta roja pausa siempre; una azul no pausa; una carta con opciones sin respuesta aplica la primera a los 2400 ticks. Repetir con la misma semilla y las mismas órdenes da el mismo resultado.
- ✅ **Hecho (2026-12-18).** `src/core/autopause.ts` (funciones puras con pruebas en `autopause.test.ts`) y `stepAndCheck` en `worker.ts`: el worker pausa en el mismo tick de la carta, muerte o crisis, y a 4× o más vuelve a 1× con cartas ámbar o rojas. Las amenazas abren su carta. Ajustes "pausar en malas", "en crisis" y "en todo" en Menú → Sonido y avisos (`localStorage`). Las cartas con opciones sin respuesta se resuelven solas con la primera opción a los 2400 ticks (`Sim.expireCards`, sin pasar por `commandLog`; prueba de determinismo). `EventCard.gravity` (de EXP-02) ya existe; la carta muestra gravedad con forma y palabra (✦ Buena, ● Aviso, ▲ Mala, ⚠ Amenaza) y borde de color. Falta de EXP-02 el botón "¿Por qué?".

### EXP-04 · Cola "Pendientes" · fase 2 · M · depende de EXP-02
- El worker calcula la lista con los 9 rangos de `jugabilidad.md` §3.5 en la foto de ~2 veces por segundo (`Snapshot.pending: {rango, texto, accion}[]`). La pantalla reemplaza `#alert` por un botón con la primera línea y el total; al tocarlo abre la lista.
- **CA:** con una partida de prueba sin comida aparece "Comida para menos de 1 día" en rango 3; al tocarlo se selecciona 🌱 Huerto. Cada elemento desaparece solo al resolverse. Objetivos táctiles de al menos 44 px.
- ✅ **Hecho (2026-12-18).** `src/client/pending.ts` (pura, con pruebas) arma la cola en la pantalla con lo que manda el worker en `Snapshot.slow` (heridos graves, ociosos, marcas que nadie alcanza, encargos). `#alert` ya no existe: la crisis y la comida están en la cola. Aviso de comida con histéresis (pausa al bajar de 3 días y otra vez solo si baja de medio día o hay hambre crítica). Un elemento: el toque va directo; varios: lista. "Nadie llega al nivel −N" lleva la cámara a ese nivel y elige 🪜.

### EXP-05 · Botón ⏩ "Hasta que pase algo" · fase 2 · S · depende de EXP-04
- Nueva velocidad en el ciclo del botón de velocidad: corre a 4× (u 8× si `simMs` medio < 1 ms) y vuelve a pausa ante un elemento nuevo de rango 1 a 6 en Pendientes, una carta que pausa, un encargo cumplido o tras 2 días de juego.
- **CA:** prueba en el worker: con ⏩ activo y una carta ámbar en el tick T, la simulación queda en pausa en T. Sin novedades, se detiene a los 2400 ticks.
- ✅ **Hecho (2026-12-18).** Cuarta posición del botón de velocidad, a 8× (`FAST_FORWARD_X`). El worker para ante carta nueva, muerte, crisis, encargo cumplido, herida grave, comida < 1 día, marcas nuevas inalcanzables o a los 2400 ticks. Comprobado con Playwright: para en el tick de la carta y a los 2400 ticks sin novedades. Falta una prueba automática del worker (hoy no se puede importar fuera del navegador).

### EXP-06 · Pistas contextuales v1 · fase 2 · M
- Motor en el cliente que lee `PISTAS` (`src/content/hints.ts`): dispara por `momento` (eventos de la interfaz) o por `si` (métricas que manda el worker, ver EXP-08). Una a la vez, 40 s entre pistas, una vez por partida, "Ya sé esto" silencia el tema. Burbuja junto a su `ancla` (un mapa de ancla → id de elemento del DOM).
- Menú → **Guía**: lista de pistas vistas.
- Estado de pistas vistas y temas silenciados en `localStorage` (por jugador, no por partida).
- **CA:** Playwright, partida nueva: en los primeros 30 s aparece `pista_bienvenida` y, tras cerrarla y esperar, `pista_escalera` señalando el botón 🪜. Nunca hay dos burbujas a la vez. Ninguna burbuja tapa una carta abierta.
- ✅ **Hecho (2026-12-18).** `src/client/hints.ts` (motor con pruebas) y burbuja `#tip` con flecha hacia su ancla y "Ya sé esto". Momentos conectados: inicio, primera carta, crisis, muerte, mineral, encargo cumplido, ocioso, inalcanzable, ficha, trabajo, bajar de nivel, volver a la app, cambio de estación y huerto sin piedra. Menú → Guía. Falta `velocidad_maxima` (sin pista que la use).

### EXP-07 · Arreglo del registro para el teléfono · fase 2 · S
- Líneas de hasta 60 caracteres con sujeto y verbo (guía de estilo §6.4). Tocar el registro abre el registro completo (últimas 100 líneas) con la fecha de cada una.
- **CA:** captura a 384 px sin texto cortado en el registro; el panel completo se abre y se cierra con un toque.

---

## Prioridad 2: fase 3, director v1, encargos y crónica

### EXP-08 · Métricas de la colonia · fase 3 · M
- Módulo `src/core/colony/metrics.ts`: calcula todas las `Metrica` de `src/content/types.ts` cada 300 ticks a partir de contadores (no recorrer el mapa entero en cada pasada). `sala_mayor` y `agua_expuesta` se actualizan al cambiar el mapa (`map.version`), reutilizando las regiones de `src/core/path`.
- Se envían a la pantalla en la foto lenta (para pistas y encargos).
- **CA:** pruebas por métrica con mapas pequeños hechos a mano. Costo medio menor a 0,1 ms por pasada en `perf.test.ts` con 500 colonos.
- ✅ **Hecho (2026-12-18).** `src/core/events/metrics.ts` (no en `core/colony`): recorre solo los niveles que cambiaron (registro de cambios del mapa), sin usar las regiones de `path`. Pruebas en `events/events.test.ts`; `events/perf.test.ts` mide unos 22 µs por tick para eventos completos con 500 colonos. Falta mandarlas en la foto lenta (interfaz): `colonyMetrics(sim)`.

### EXP-09 · Evaluador de condiciones y elección de actores · fase 3 · M · depende de EXP-08
- Funciones puras: `cumple(cond: Condicion, ctx)`, `elegirActores(actores, ctx, rng)`. Sin crear objetos en bucles calientes. El rng es `sim.stream("director")`.
- **CA:** pruebas de cada tipo de `Condicion` y de cada forma de `elegir`. Misma semilla → mismos actores.
- ✅ **Hecho (2026-12-18).** `src/core/events/conditions.ts`, con vuelta atrás cuando un rol depende de otro (`relacion`). Pruebas en `events/events.test.ts`.

### EXP-10 · Aplicar efectos · fase 3 · M · depende de EXP-09
- Implementar los `Efecto` que no tocan el mapa: recurso, recursoAzar, animo (pensamiento dinámico con etiqueta y duración), pensamiento, experiencia, relación, pausa, crisis, bandera (con vencimiento), encadenar, tensión, encargo.
- Sustitución de variables en los textos (§6.3), con `{a.o}` resuelto si el módulo de personas guarda el género; si no, "o".
- **CA:** prueba que aplica cada efecto de las 29 plantillas sin errores. Una carta generada no contiene llaves sin resolver.
- ✅ **Hecho (2026-12-18).** `events/effects.ts`, `events/text.ts` y, adelantando EXP-15, `events/mapfx.ts` (los 5 cambios de mapa). Heridas, pausas y obras mínimas (EXP-17, EXP-20 y EXP-21 siguen abiertas para su versión completa). La prueba dispara cada plantilla y cada opción en un escenario armado.

### EXP-11 · Director v1 · fase 3 · L · depende de EXP-09, EXP-10, EXP-02
- Sistema en `src/core/systems/director.ts` cada 300 ticks: ciclo del ritmo, riqueza, presupuesto, adaptación, tensión, enfriamientos y red de seguridad, exactamente como `jugabilidad.md` §5 y `src/content/director.ts`.
- Su estado (fase del ciclo, adaptación, últimos eventos por id, familia y actor, cadenas pendientes, banderas) se guarda en la partida: subir `SAVE_VERSION`.
- **CA:** (1) prueba de 200 semillas × 20 días sin órdenes en Crónica: ningún evento mata antes del día 5 y ninguna amenaza sale antes del día 8. (2) Con Viejo Martillo, entre 0,6 y 1,2 eventos por día de media. (3) Con ánimo medio bajo −25 no salen malas personales ni sociales. (4) Determinismo: misma semilla, mismos eventos, también tras guardar y cargar.
- ✅ **Hecho (2026-12-18).** `src/core/events/director.ts` (no en `systems/`), instalado por `registerSystems` (opción `events`). Estado en el bloque "eventos" del guardado (partida v3) y en `stateHash`. Pruebas: `events/seguridad.test.ts` (200 semillas) y `events/events.test.ts` (ritmo, espiral, determinismo, guardar y cargar).

### EXP-12 · Pantalla de partida nueva: ritmo y dureza · fase 3 · S · depende de EXP-11
- Dos filas de tarjetas con nombre y lema, ya elegidas en Viejo Martillo y Crónica. Se puede empezar en un toque.
- **CA:** captura a 384 px; los dos ajustes se guardan en la partida y el director los usa.

### EXP-13 · Encargos v1 · fase 3 · M · depende de EXP-08, EXP-09, EXP-10
- Sistema que mantiene hasta 3 encargos de `METAS_ERA1` según §4.1: sorteo con `sim.stream("encargos")`, orden por urgencia, vencimiento sin castigo, descarte de uno por día (nueva orden `{type: "discard_goal"}` registrada en `commandLog`), recompensas y crónica.
- Interfaz: barra plegable con tres renglones y progreso; tocar uno muestra su descripción y dispara su `pista`.
- **CA:** partida nueva ofrece `enc_primera_escalera` y `enc_primer_huerto`. Al cumplir uno se sortea otro en menos de 1 segundo real. Un descarte reproduce lo mismo al repetir el registro de órdenes.
- ✅ **Hecho en la simulación (2026-12-18).** `src/core/events/goals.ts`, orden `discard_goal`, vistas `goalsView` y `hitosView`. **Falta la interfaz** (barra plegable, tocar → descripción y pista) y agregar `discard_goal` a `PlayerCommand` en `protocol.ts`.
- ✅ **Interfaz hecha (2026-12-18).** Barra plegable `#goals` (hasta 3 renglones con progreso), detalle con descripción, plazo, pista, "Mostrar dónde" y "Descartar" (uno por día, según `lastDiscardDay` del motor). `discard_goal` está en `PlayerCommand` y el worker la valida.

### EXP-14 · Red de seguridad de comida y primeros días · fase 3 · S · depende de EXP-11
- Comprobar en simulación lo de `jugabilidad.md` §2.4. Si la prueba muestra muertes de hambre en los primeros 5 días sin órdenes, ajustar `tuning.ts` (plantas de la superficie o el peso de "Setas tras la lluvia").
- **CA:** prueba de 200 semillas sin órdenes: nadie muere de hambre antes del día 5 en Crónica.

### EXP-15 · Efectos sobre el mapa · fase 3 · M · depende de EXP-10
- `derrumbe` (rellena con roca suelta un círculo dentro de la sala mayor, nunca sobre una escalera), `inundacion` (convierte en agua casillas abiertas junto al agua), `veta` (convierte roca en mineral), `hueco` (abre una caverna con hongos), `setas` (hongos comestibles en la superficie). Todos deterministas, con `setTile` (sube `map.version`) y con actualización de la conectividad.
- **CA:** prueba por efecto en un mapa pequeño. Un colono atrapado por un derrumbe queda herido, no "dentro de la roca".

### EXP-16 · Columnas: dejar roca sin cavar y levantar columnas · fase 3 · M
- Hoy no hay respuesta posible a un derrumbe. Agregar una herramienta **Columna** (construir una casilla de roca con 2 piedras) y que `sala_mayor` cuente las salas divididas por columnas. Es la respuesta jugable a `enc_columnas` y `subsuelo_derrumbe`.
- **CA:** prueba: una sala de 40 casillas con una columna en el medio que la separa en dos de menos de 30 deja de ser candidata a derrumbe.

### EXP-17 · Heridas y convalecencia mínimas · fase 3 · M
- Heridas leve y grave en el módulo de personas: la leve baja la velocidad de trabajo un 30 % durante 2 días; la grave impide trabajar 4 días y, en durezas donde los eventos matan, puede matar si el colono no descansa. Pensamientos con motivo visible.
- **CA:** prueba: una herida leve sana sola; una grave con descanso sana; la ficha muestra la herida y su efecto.

### EXP-18 · Crónica v0 y resumen de estación · fase 3 · M · depende de EXP-11
- Registro de hechos con fecha, importancia, ids de actores y causa. Menú → **Crónica**, filtrable por colono. Al cambiar de estación, carta con los 3 hechos más importantes, colonos y comida (pausa, ajustable).
- **CA:** tras una partida de prueba de 2 estaciones aparecen 2 resúmenes, cada uno con 3 hechos o menos. La crónica se guarda en la partida.
- 🟡 **Parcial (2026-12-18).** Menú → Crónica con `chronicleOf` (por estación, ★ para importancia 3). Faltan el filtro por colono y la carta de resumen de estación.

### EXP-19 · Hitos y "Camino de la era" · fase 3 · S · depende de EXP-13
- Panel en el menú con los 7 hitos de la era 1, su progreso y la explicación de la salida de la era.
- **CA:** captura a 384 px. Al cumplirse un hito queda en la crónica con importancia 3.
- ✅ **Hecho en la interfaz (2026-12-18).** Menú → Camino de la era con `hitosView` (progreso y cumplidos) y la explicación de la salida de la era.

### EXP-20 · Arrebato creador y obras · fase 3 · M · depende de EXP-10, EXP-17
- Efecto `artefacto`: crea una obra con nombre (gramática simple: material + forma + nombre del autor), guardada en la partida y visible en la ficha del autor y en la crónica. Un colono tiene a lo sumo un arrebato en su vida.
- **CA:** prueba con semilla fija que llega a `arrebato_obra`; la obra aparece en la ficha. Un segundo `arrebato_inicio` con el mismo colono es imposible.

### EXP-21 · Llegada de colonos · fase 3 · S · depende de EXP-10
- Efecto `llegaColono`: aparece en el borde del mapa, con persona nueva creada por `people.create`.
- **CA:** prueba: la población sube y la ficha del recién llegado existe.

### EXP-22 · Fin de un capítulo · fase 3 · S · depende de EXP-18
- Si no queda nadie vivo: pantalla con la crónica, las 3 causas principales (de la crónica) y dos botones: "Otra colonia en esta montaña" (misma semilla) y "Otra montaña".
- **CA:** Playwright con una partida de prueba sin colonos: aparece la pantalla y los dos botones funcionan.

### EXP-23 · Prueba de guion "primeros 10 minutos" · fase 3 · S · depende de EXP-01 a EXP-06, EXP-13
- Guion de Playwright a 384×832 que juega como un jugador nuevo: lee la carta de llegada, sigue las pistas, cumple los tres primeros encargos a 2× y anota tiempos.
- **CA:** el guion cumple los tres primeros encargos en menos de 6 minutos reales, sin pasos que no estén indicados por una pista o un encargo. Se ejecuta dentro de la revisión de jugabilidad de cada fase.

### EXP-24 · Llegar a 40 plantillas de eventos · fase 3 · M · depende de EXP-11
- Faltan 11 para la meta de la fase 3. Prioridad: salud (intoxicación por hongos, fiebre), personales de relación (romance, celos, duelo), subsuelo (bolsa de gas, grieta) y más arrebatos (de cocina y construcción). Siguen la lista de control de `jugabilidad.md` §6.5.
- **CA:** `npx vitest run src/content` pasa con 40 o más plantillas; ninguna familia con menos de 5.

---

## Prioridad 3: pulido y medición

### EXP-25 · Medidor de ritmo local · fase 3 · S
- En modo de desarrollo, una prueba que simula 100 semillas × 60 días con un "jugador automático" simple (marca huertos y excava) y escribe la curva de tensión, eventos por día y gravedad por ritmo. Sirve para ajustar `director.ts` con datos.
- **CA:** la prueba genera una tabla resumida (texto) y falla si algún ritmo tiene más de 2 amenazas en 6 días.

### EXP-26 · Animación de recompensa de encargo · fase 3 · S
- Un destello en la barra de encargos y los "+N motivo" flotando sobre los colonos durante 2 segundos. Es el "momento de alegría" de la primera sesión (sección 1.3).
- **CA:** se ve en Playwright; no baja los fps del mapa.
- 🟡 **Mínimo (2026-12-18).** Destello de la barra de encargos (respeta "reducir movimiento") y aviso con el título. Faltan los "+N motivo" flotando sobre los colonos.

### EXP-27 · Revisar los textos con la guía de estilo · cada fase · S
- Revisar todo texto nuevo de la interfaz y del contenido con `jugabilidad.md` §6. Incluye los textos ya existentes de `people/data.ts` y de los avisos (`sim.say`).
- **CA:** lista de cambios aplicada; ningún texto de pantalla con voseo, "vosotros" ni términos de otros juegos.

---

## Decisiones de David

Preguntas abiertas de `docs/diseno.md` y pendientes de `docs/decisiones.md` que afectan a la experiencia. Mientras no responda, se usa el valor por defecto (regla de `CLAUDE.md`: investigar, decidir y seguir).

| # | Pregunta | Qué cambia en la experiencia | Valor por defecto que usamos |
|---|---|---|---|
| Pregunta 8 | Tono: serio o con humor negro | La voz de todas las cartas, la crónica y las pistas | **Sobrio con humor seco**, sin crueldad gratuita. Las cartas actuales están escritas así; cambiar el tono es reescribir textos, no código |
| Pregunta 4 | Magia y criaturas | Si "Huesos de piedra", las pesadillas o la caverna tienen consecuencias sobrenaturales | **Ambiguo:** lo extraño es creencia de los colonos (banderas como `reliquia_fosil`), sin efectos mágicos. Se puede volver real después sin romper nada |
| Pregunta 3 | Cómo termina | Si los hitos llevan a un final | **Abierto:** los hitos marcan el camino, no un final |
| Pregunta 6 | Legado entre partidas | La pantalla de "Fin de un capítulo" | **Misma semilla, colonia nueva** hasta la fase 8; luego, ruinas de la anterior |
| Decisiones, "avanzar con la app cerrada" | Avance seguro opcional con la app cerrada | Sesiones cortas | **No hace falta:** lo reemplazan el resumen al volver y ⏩ (EXP-01, EXP-05) |
| Nueva | Notificaciones | Volver a la app | **Ninguna:** sin servidor no hay qué avisar, y la simulación se detiene con la app cerrada |
| Nueva | Director v1 en la fase 3 en vez de la 8 | Ritmo de la fase 3 | **Adelantarlo** (ver arriba). Registrar en `docs/decisiones.md` |
| Pregunta 10 | Nombre del juego | Carta de llegada y textos | "Colonia Enana" mientras tanto |

---

## Tareas de revisiones

(Las agregan `revision-jugabilidad` y `auditoria-eliminar-mejorar`.)

## Auditoría fase 2

Origen: `docs/revisiones/fase-2-auditoria.md` (2026-12-18). El número entre paréntesis es la fila de la tabla.

### AUD2-01 · Guardar las cartas de evento · P0 · S (#1)
- Agregar `cards` y `nextCardId` al guardado (`save.ts`) y subir `SAVE_VERSION`.
- **CA:** prueba en `save.test.ts`: una carta con opciones sobrevive a guardar y cargar, con el mismo id. Una carta nueva después de cargar no repite el id.
- ✅ **Hecho (2026-12-18).** `SAVE_VERSION` 3 (junto con el bloque "eventos").

### AUD2-02 · `stateHash` con el estado de la fase 2 · P0 · S (#2)
- Mezclar el bloque "sistemas" (prioridades y reclutados) y las cartas en `hash.ts`.
- **CA:** en `determinism.test.ts`, una orden `priority` o `draft` distinta cambia la huella, y la misma secuencia da la misma huella.
- ✅ **Hecho (2026-12-18).** La huella mezcla los bloques "sistemas" y "eventos", las cartas y `nextCardId`.

### AUD2-03 · Respaldo de la partida incompatible · P0 · S (#3)
- Si la carga falla al arrancar, copiar los datos a una ranura `respaldo` antes de `newGame()` y ofrecer "Exportar partida anterior" en el menú.
- **CA:** con un guardado de otra versión, después de 60 s el respaldo sigue en IndexedDB y se puede exportar.
- ✅ **Hecho (2026-12-18).** `storage.ts`: ranura `respaldo` con `{data, at, version, reason}` que nunca se pisa con una partida más vieja. Si la carga falla al arrancar, `main.ts` respalda los bytes antes de `newGame()`, la carta de llegada lo avisa con un botón "Exportar la partida anterior" y el menú muestra "Exportar partida anterior (versión N)". Comprobado con Playwright (guardado de versión 1 → respaldo en IndexedDB y descarga).

### AUD2-04 · Importar no deja una simulación rota · P1 · S (#4)
- En `worker.ts`, asignar `sim` solo si `registerSystems` terminó sin error. Autoguardar la partida importada al recibir la primera foto, no con `setTimeout`.
- **CA:** importar un archivo con el bloque de personas dañado deja la partida anterior intacta en pantalla y en IndexedDB.
- ✅ **Parte de la simulación hecha (2026-12-18):** `registerSystems` valida los bloques "personas", "sistemas" y "eventos" antes de tocar la simulación y lanza sin dejar nada a medio instalar (prueba en `save.test.ts`). El `worker.ts` ya adopta la sim solo si `registerSystems` termina; queda revisar el autoguardado de la importada.
- ✅ **Hecho (2026-12-18) (cliente).** El worker solo adopta la sim si `loadSim` y `registerSystems` terminan; responde `loaded` o `error` con la etiqueta (`boot`/`import`). Al importar, la partida actual sigue si falla ("Sigues con tu partida") y el autoguardado de la importada se hace recién al llegar `loaded`.

### AUD2-05 · Arreglar la necesidad de compañía · P1 · S (#5)
- ✅ **Hecho (2026-12-18).** `Math.floor`; prueba en `src/core/people/auditoria.test.ts`.
- `people.ts`, `updateNeeds`: `Math.floor(tick / 10) % 2 === 0`.
- **CA:** un colono aislado durante 2000 ticks baja su compañía. Una prueba lo cubre.

### AUD2-06 · Prioridades solo de oficios con trabajos · P1 · S (#6)
- ✅ **Hecho (2026-12-18).** `ACTIVE_SKILLS` en `systems/worktypes.ts` (minería y construcción); `people-ui.ts` muestra solo esas columnas y "Aún sin trabajos: …". En 384 px la tabla entra sin desplazamiento horizontal (comprobado con Playwright).
- La tabla y la pestaña Habilidades muestran botones de prioridad solo para los oficios que tienen tipos de trabajo (hoy, minería).
- **CA:** en Pixel 7 (412 px) y en 384 px, la tabla entra sin desplazamiento horizontal. Al agregar un trabajo de agricultura, aparece su columna sin tocar la interfaz.

### AUD2-07 · El ánimo creativo no bloquea al enano · P1 · S (#7)
- ✅ **Hecho (2026-12-18).** Inspiración: +25 % de velocidad durante 1 día, carta buena, sin alerta ni evento de crisis; ya no sale del estrés. Pruebas en `src/core/systems/auditoria.test.ts`.
- Separar la inspiración de la crisis: trabaja, obedece y no dispara la alerta 💢.
- **CA:** un enano con ánimo creativo toma trabajos y se puede reclutar. La alerta roja no aparece.

### AUD2-08 · Cadáveres: entierro mínimo · P1 · M (#8)
- ✅ **Hecho (2026-12-18), como trabajo:** entierro `JOB_BURY` de construcción que retira el cuerpo, con aviso y "Le dimos sepultura" (`systems/burial.ts`). Queda pendiente la casilla de tumba visible.
- El cuerpo se convierte en tumba 1 día después de la muerte, con un aviso. "Vio un cadáver" deja de repetirse.
- **CA:** 3 días después de una muerte, ningún vivo tiene el motivo "Vio un cadáver".

### AUD2-09 · Verificar la conectividad por bloques · P1 · L (#9)
- Otro agente está cambiando `path/index.ts`. Correr `path.test.ts` y `perf.test.ts`, comparar el peor tick con los 17,9 ms y registrar la decisión. Agregar el tope de búsquedas por tiempo.
- **CA:** el peor tick de `perf.test.ts` baja de 17,9 ms y queda registrado en `decisiones.md`.

### AUD2-10 · Huida con efecto visible · P1 · S (#10, #26)
- ✅ **Hecho (2026-12-18).** `systems/flight.ts`: se aleja 10 casillas más del grupo y vuelve al terminar. Textos de Rabieta y Melancolía ajustados.
- El enano en huida se aleja de los demás. Ajustar los textos de Rabieta y Melancolía a lo que se ve.
- **CA:** durante una huida, la distancia del enano al grupo aumenta. Cada texto de crisis describe algo visible en el mapa.

### AUD2-11 · Pensamientos sin uso · P1 · S (#11)
- ✅ **Hecho (2026-12-18).** Se emiten `excavo`, `reclutado` y `creo_algo`; los demás quedan `pending` en `data.ts` (no se borran: el índice se guarda). Prueba que lo verifica.
- Emitir `excavo` al excavar roca y `reclutado` al reclutar. Quitar `comio_favorita`, `comio_mal` y `creo_algo` hasta que existan sus sistemas.
- **CA:** un enano al que le gusta el granito recibe "material favorito" al excavar roca. La búsqueda de pensamientos sin uso devuelve solo los anotados como pendientes.

### AUD2-12 · Quitar los respaldos del worker · P2 · S (#12)
- Borrar `fallbackPrio`, `minimalCard`, `ACTIVITY_LABEL`, el `sys` opcional y los `try/catch`.
- **CA:** `worker.ts` importa las funciones de los sistemas directamente. `npm test` y `npm run build` en verde.

### AUD2-13 · Reemplazar `restoreSimAdapter` · P2 · M (#13)
- `new Sim({ restore })` y `Agents.rebuildFreeList()`.
- **CA:** cargar no genera ningún mapa. `save.test.ts` en verde.

### AUD2-14 · `commandLog` acotado · P2 · S (#14, #25)
- Guardar solo las órdenes desde la última carga, junto con la huella de la partida al cargar. Guardar los cursores y `busyUntil`.
- **CA:** el tamaño del guardado no crece con las órdenes antiguas. Queda registrada la decisión.

### AUD2-15 · Ajustes baratos de rendimiento · P2 · S (#15, #16, #18, #28)
- `taskLabel` con `breakLabel`. Cuadros animados por crisis a 15 fps. La orden directa comprueba antes si el objetivo se alcanza. Búferes reutilizables en `sync` y `chat`.
- **CA:** con un enano en crisis, el redibujo baja a 15 fps o menos. Una orden directa a un objetivo inalcanzable no expande nodos.

### AUD2-16 · Autoguardado desde el worker · P2 · S (#17)
- El worker escribe en IndexedDB directamente.
- **CA:** cerrar la app justo después de un cambio conserva el cambio al volver (prueba en Playwright con `visibilitychange`).

### AUD2-17 · Pulido de datos de personas · P2/P3 · S (#19, #20, #21, #23, #24, #27)
- Limpiar `drafted` al morir. El tope de cartas descarta primero las que no tienen opciones. Metas imposibles con peso 0 en esta fase. Un solo `NUM_SKILLS`. Borrar las exportaciones sin uso. Gustos que no pesan, fuera de la ficha.
- **CA:** ningún muerto aparece como reclutado. Ninguna meta asignada es imposible con los sistemas actuales.

## Revisión fase 2

Tareas de `docs/revisiones/fase-2-jugabilidad.md` (revisión de jugabilidad del 2026-12-18, commit `4e4ddc7`). Las P0 bloquean el cierre de la fase 2.

### REV2-01 · No morir de hambre sin aviso · P0 · S
- Hoy, sin huerto, los 7 enanos mueren de hambre entre los días 8 y 9 (~4 min a 4×), sin alerta ni pausa. Hay que hacer tres cosas: (a) un enano con hambre come los hongos de la superficie que tenga a mano, sin necesidad de marca, como recolección mínima (`src/core/systems/needs.ts` y `jobs.ts`); (b) una alerta "🍄 Comida para ~N días: planta un huerto 🌱" cuando la comida alcance para menos de 3 días, que pausa como una carta mala (`main.ts`, `#alert`); (c) en la ficha, "Pasa hambre" como motivo y "Buscando comida" como tarea en vez de "Sin hacer nada".
- **CA:** prueba de vitest con 50 semillas y sin órdenes: nadie muere antes del día 10. Con Playwright en 384×832, partida nueva sin órdenes a 4×: la alerta de comida aparece al menos 2 días de juego antes de la primera muerte y pausa el juego.
- ✅ **Hecho en la simulación (2026-12-18), parte (a) y la etiqueta de (c).** `systems/forage.ts`: recolección automática de hongos silvestres (agricultura, en `ACTIVE_SKILLS`) cuando la comida no alcanza para 1,5 días; rinde 2 en primavera y verano y 1 en otoño e invierno. Con poca comida, la tarea dice "Buscando comida" en vez de "Sin hacer nada". Semillas 11 y 2026 sin órdenes ni director: los 7 viven 60 días con 11 a 13 de comida. En 50 semillas nadie muere antes del día 10 (`systems/revision2.test.ts`). **Falta la interfaz:** la alerta (b), con histéresis, y "Pasa hambre" como motivo en la ficha.
- ✅ **Parte del cliente hecha (2026-12-18).** Alerta "🍄 Comida para ~N días: planta un huerto 🌱" (o "🍽 N con hambre y sin comida") cuando la comida alcanza para menos de 3 días o hay enanos con hambre crítica (`Snapshot.hungry`); la primera vez pausa si "pausar en malas" está activo; tocarla elige 🌱 Huerto. La ficha dice "Buscando comida" o "Hambriento: no hay comida" en lugar de "Sin hacer nada". La recolección automática la hace otro agente en el núcleo.
- **Interfaz (2026-12-18):** el aviso de comida vive en Pendientes con histéresis (no repite la pausa mientras la recolección mantiene la comida bajo 3 días) y las casillas con recolección automática pendiente llevan un punto claro en el mapa.

### REV2-02 · Textos de al menos 12 px · P0 · S
- `style.css`: `#z-label small`, `#sidebar button` y `#prio-table .pn small` a 12 px como mínimo. `#s-perf` solo se muestra con `?debug`.
- **CA:** `scripts/revision-ui.mjs` devuelve `textosChicos: []` en vertical y en horizontal, también con la ficha y la tabla de prioridades abiertas.
- ✅ **Hecho (2026-12-18).** Todos a 12 px o más; `#s-perf` solo con `?debug`. Playwright en 384×832 y 832×384 con la ficha abierta: sin textos chicos.

### REV2-03 · Nivel siempre visible · P0 · S
- Hoy la ficha tapa la etiqueta del nivel (`#z-label`) en vertical y en horizontal. Mostrar "Nivel −N" en el HUD junto a la fecha (`index.html`, `main.ts`, `updateZ`), o mantener `#zbar` por encima de la hoja.
- **CA:** con Playwright en 384×832 y en 832×384, con la ficha abierta en media y en completa, el texto del nivel está dentro de la pantalla y no lo cubre ningún otro elemento (`elementFromPoint` sobre su centro devuelve el propio elemento).
- ✅ **Hecho (2026-12-18).** "Superficie" o "Nivel −N" junto a la fecha en el HUD (`#s-level`). Playwright: `elementFromPoint` devuelve el propio elemento con la ficha abierta, en vertical y en horizontal.

### REV2-04 · Avisar de marcas que nadie alcanza y no pisar escaleras · P1 · S
- Pintar Excavar sobre una casilla marcada como Escalera conserva la escalera (`sim.ts`, `designate`). Si quedan marcas que ningún enano puede alcanzar durante más de 1 día de juego, aparece un aviso "Nadie puede llegar a lo marcado en el nivel −N: falta una escalera" que lleva a ese lugar con un toque.
- **CA:** en vitest, marcar la escalera en z=1 y después una sala que la cubre deja la marca de escalera intacta y la sala se cava en menos de 3000 ticks. Con marcas aisladas sin acceso, el aviso aparece antes de 1300 ticks.
- ✅ **Hecho en la simulación (2026-12-18).** `Sim.designate` conserva la escalera marcada. `systems/reach.ts` avisa en el registro "Nadie puede llegar a lo marcado en el nivel −N: falta una escalera." tras 1000 ticks sin acceso. Las pruebas del CA están en `systems/revision2.test.ts`. **Falta la interfaz:** que el aviso lleve con un toque a ese lugar.
- **Interfaz (2026-12-18):** "Nadie llega al nivel −N" aparece en Pendientes a medio día (el registro avisa a un día) y lleva la cámara a ese nivel con 🪜 elegida.

### REV2-05 · Muerte con causa: ficha y carta · P1 · S · se apoya en EXP-03
- Cada muerte abre una carta "Murió X" con la causa y quiénes la lloran. La ficha de un muerto muestra "Murió de hambre el día 8 de primavera" en lugar de "Nada en particular", y oculta Ordenar y Reclutar (`people.ts`, `people-ui.ts`). Con 0 vivos aparece la carta "Fin de un capítulo" (adelantar lo mínimo de EXP-22) y la simulación se pausa.
- **CA:** con Playwright, en una partida sin comida, la primera muerte deja una carta con la palabra "hambre", y la ficha del muerto la muestra en 2 toques como máximo desde la lista de colonos. Con 0 vivos el tick deja de avanzar.
- ✅ **Hecho en la simulación (2026-12-18).** Carta mala "Murió X" con la causa y quiénes lo lloran; `PersonCard.death` con "Murió de hambre el día N de …" (personas formato 2); carta amenaza "Fin de un capítulo" con 0 vivos. **Falta la interfaz:** mostrar `death` en la ficha y ocultar Ordenar y Reclutar.
- ✅ **Parte del cliente hecha (2026-12-18).** La ficha de un muerto oculta Ordenar y Reclutar y dice "Murió de hambre, día 8 de primavera, año 1" (causa tomada de los hechos `death` del núcleo). Con 0 vivos el worker pausa y aparece "Fin de un capítulo" con las causas, la crónica y los botones "Otra colonia en esta montaña" (misma semilla) y "Otra montaña". La carta de muerte la agrega otro agente en el núcleo.
- **Reverificación fase 2, P3 (2026-12-18):** la ficha del muerto ya no muestra barra de ánimo ni estrés ni "Nada en particular": la barra queda solo con "🪦 Murió de …" y la pestaña Ánimo, solo con la frase de la muerte.
- **Interfaz (2026-12-18):** la ficha del muerto muestra `PersonCard.death` ("🪦 Murió de …" en la barra de ánimo y el texto con la fecha en la pestaña Ánimo); Ordenar y Reclutar siguen ocultos. La muerte nueva queda en Pendientes hasta abrir su ficha.

### REV2-06 · Nombres con mayúscula en las cartas · P1 · S
- `people.ts:889` pasa a minúscula todo el motivo y con él los nombres ("murió ivar hondo"). Bajar solo la primera letra del motivo y solo si no empieza con un nombre propio, o mejor, no tocar las mayúsculas.
- **CA:** prueba de vitest: la carta de crisis causada por la muerte de un familiar contiene el nombre del muerto con sus mayúsculas.
- ✅ **Hecho (2026-12-18).** `lowerFirst` en `people.ts`, con prueba de la carta de crisis.

### REV2-07 · Metas de vida que no se cumplen al llegar · P1 · S
- Hoy "Formar una familia" se cumple en el tick 161 para los fundadores que ya llegan con pareja. Esa meta no se asigna a quien ya tiene pareja, o solo cuenta una pareja formada en la colonia (`people.ts`, metas).
- **CA:** en 50 semillas, ninguna meta se cumple antes del día 3.
- ✅ **Hecho (2026-12-18).** Quien llega con pareja no recibe "Formar una familia", y nadie recibe "Hacer florecer la tierra" si ya llega con el nivel que la cumple. Prueba con 50 semillas en `systems/revision2.test.ts`.

### REV2-08 · Crisis y hambre en el mapa con forma, no solo color · P1 · S
- `render.ts`: un ícono o forma propia para la crisis (por ejemplo, un rayo sobre la cabeza) y para el hambre grave (plato vacío), además del color.
- **CA:** captura a 384 px en escala de grises en la que se distinguen un enano en crisis, uno con hambre, uno reclutado y uno muerto.
- ✅ **Hecho (2026-12-18).** Con el arte nuevo cada estado tiene su ícono sobre la cabeza (crisis: signo de exclamación que parpadea; hambre: plato; reclutado: escudo; ánimo bajo: cara), y el sprite cambia de forma (reclutado con casco y escudo, muerto tendido en gris). En zoom lejano: crisis = rombo, hambre = punto hueco, muerto = cruz.

### REV2-09 · Fecha a 14 px y pestañas de 44 px · P2 · S
- `#s-date` a 14 px y `#f-tabs button` con `min-height: 44px`.
- **CA:** `revision-ui.mjs`, con la ficha abierta, no lista ninguna pestaña en `objetivosChicos`.
- ✅ **Pestañas hechas (2026-12-18):** `#f-tabs button` a 44 px. La fecha sigue a 13 px para dejar lugar al nivel.

### REV2-10 · Tocar para mover con un reclutado · P2 · S
- En `onMapTap` (`main.ts`), con un reclutado elegido, tocar a otro enano solo lo elige si el toque cae dentro de su casilla. Si cae afuera, el reclutado se mueve.
- **CA:** con Playwright, reclutado elegido y otro enano a 1 casilla del destino: tocar el destino mueve al reclutado.

### REV2-11 · Deshacer al cancelar una zona grande · P2 · S
- Al cancelar más de 9 marcas aparece un aviso con un botón "Deshacer" durante 5 s (`main.ts`).
- **CA:** con Playwright, cancelar 30 marcas y tocar Deshacer devuelve las 30.

### REV2-12 · "Seleccionar" sin cortarse · P2 · S
- La etiqueta "Seleccionar" se sale de su botón en 384 px. Cambiarla por un texto más corto ("Elegir") o ajustar su tamaño (`index.html`, `style.css`).
- **CA:** en 384×832 ningún botón de `#tools` tiene `scrollWidth > clientWidth`.
- ✅ **Hecho (2026-12-18).** La herramienta se llama "👆 Elegir" (y la pista `pista_tocar_colono` dice "Con 👆 Elegir…"). Comprobado con Playwright en 384×832, Pixel 7 y 832×384: ningún botón de `#tools` desborda.

## Fase 3: caza, fuego y piedra

Lo de la simulación está hecho (decisión del 2026-12-18 "Fase 3: fauna y caza, fuego y piedra tallada"). Falta la interfaz. Los datos salen de `stoneAgeView(sim)` (`src/core/systems/stoneage.ts`, exportada desde `systems/index.ts`); hay que sumarlos a la foto en `protocol.ts` y al worker.

### F3-CAZA-01 · Dibujar los animales · P1 · S
- `render.ts`: dibujar cada animal de `stoneAgeView().animals` con `creatureSprite(species, frame)` (`src/art/creatures.ts`, 12×12, dos cuadros de paso). Las fieras con un borde rojo o el ícono `alert` cuando acechan (`state === "acecha"`); los marcados para cazar, con una mira encima.
- **CA:** captura a 384 px con un corzuelo, un garrón y un animal marcado, distinguibles en escala de grises.
- ✅ **Hecho (2026-12-18).** `Snapshot.fauna` (5 valores por animal del nivel visible: ranura, especie, x, y y banderas `FA_*` de `protocol.ts`) y `Snapshot.hearths`, en cada foto. `render.ts` dibuja los animales con `creatureSprite` desde una hoja hecha una vez (crías más chicas, miran hacia donde caminan), fieras con anillo rojo discontinuo sobre uno oscuro, ícono `alert` si acechan y una mira nueva (`hunt` en `icons.ts`) si se van a cazar. Zoom lejano: rombo (fiera) o círculo (mansa). Comprobado en gris a 384 px (corzuelo, cría, garrón y corzuelo marcado).

### F3-CAZA-02 · Marcar caza con un toque · P1 · S
- Tocar un animal abre una tarjeta chica: nombre, descripción (`species[i].desc`), "Cazar" / "No cazar" (orden `{ type: "hunt", animal: id, on }`) y la política de la especie con tres botones: Nunca / Si falta comida / Siempre (orden `{ type: "hunt_species", species, level }`).
- **CA:** con Playwright, tocar un corzuelo y "Cazar" crea un trabajo de caza (la ficha de un enano dice "Siguiendo el rastro de una presa" o "Cazando").
- ✅ **Hecho (2026-12-18).** Tarjeta `dlg-thing` (`src/client/stone-ui.ts`): nombre, mansa/fiera con forma y palabra, qué hace, descripción, lo que da o el riesgo, "🎯 Cazar" / "Marcado · Quitar", aviso si la marcó la defensa o la regla, y Nunca / Si falta comida / Siempre para toda la especie. El colono tiene prioridad sobre el animal al tocar. Comprobado con Playwright: tocar un corzuelo y Cazar → un enano "Cazando" en unos segundos.

### F3-FUEGO-01 · Herramienta "Hoguera" · P1 · S
- Botón en `#tools` (ícono de llama). Tocar una casilla libre manda `{ type: "hearth", x, y, z }`; tocar una hoguera ofrece quitarla (`remove: true`). Mostrar el costo (3 de piedra) y el aviso si queda pegada a hongos o a un huerto.
- `render.ts`: la casilla `Kind.Hearth` ya está en el atlas; animar la llama alternando variantes como el agua y dibujar un círculo de luz cálida (`HEARTH_RADIUS` = 5) bajo las hogueras encendidas (`hearths[i].lit`); apagada, sin luz y con la llama gris.
- **CA:** captura nocturna en la superficie con una hoguera encendida y otra apagada, distinguibles.
- ✅ **Hecho (2026-12-18).** La barra sigue con 5 botones: Huerto pasó a **🔨 Construir** (menú con 🌱 Huerto y 🔥 Hoguera, costo a la vista; el botón muestra la herramienta elegida). 🔥 es de toque (`TAP_TOOLS` en `input.ts`): arrastrar mueve la cámara; un toque en suelo libre manda `hearth` (aviso si queda pegada a hongos o huerto, "no se puede" si no es suelo libre o falta piedra); tocar una hoguera abre su tarjeta con "Quitar hoguera". Mientras está elegida, una barra lo explica y se ve el borde de la luz de cada hoguera. Llama animada con las variantes del atlas; apagada, ceniza gris y sin luz. Luz: un degradado prerrenderizado una vez, aditivo, 0,14 bajo tierra y hasta 0,4 de noche arriba. Captura nocturna en Pixel 7 comprobada.

### F3-FUEGO-02 · Recursos nuevos en la barra · P2 · S
- Mostrar combustible, cuero, hueso, herramientas (guardadas/en uso) y raciones cocinadas en la hoja de reservas (no en la barra principal: poca información a la vez). Aviso "Las hogueras se apagan: falta combustible" con histéresis.
- **CA:** en 384 px la barra principal no gana elementos; la hoja muestra los 5 valores.
- ✅ **Hecho (2026-12-18).** Tocar las reservas del HUD (con un ▾ como pista) abre **Almacén**: comida (y raciones cocinadas), piedra, mineral, combustible (hogueras encendidas de cuántas), cuero (cuántos abriga), hueso y herramientas (guardadas + en uso), cada uno con una línea de para qué sirve, y la caza por especie de las que hay en el mapa. `SlowInfo.stone` en la foto lenta. Hogueras apagadas sin combustible: aviso único (se rearma con 4 de combustible) y renglón en Pendientes que abre el Almacén.

### F3-FUEGO-03 · Pistas de la fase 3 · P2 · S
- Pistas (`src/content/hints.ts`, coordinar con el agente de contenido): primer invierno sin hoguera ("Hace frío arriba: una hoguera 🔥 calienta y aleja a las fieras"), primera fiera a la vista, primera hoguera sin combustible ("Excavar tierra u hongos da combustible").
- **CA:** cada pista sale una vez y en el momento que dice.
- ✅ **Hecho (2026-12-18).** Seis pistas nuevas (temas `fuego` y `caza`) con momentos que dispara `main.ts`: invierno sin hoguera encendida con gente en los niveles 0–2, primera fiera a la vista, primer animal a la vista, primera hoguera, hoguera apagada sin combustible y primer cuero/hueso/herramienta/ración. Anclas nuevas `herramienta_construir` y `almacen`; `herramienta_huerto` apunta ahora a 🔨. Sonido: eventos `hunt.kill`, `injury`, `hearth.lit` y `hearth.out` (recetas propias en `sfx.ts`), deducidos en la pantalla por `StoneWatcher` (registro, cartas y hogueras de la foto), con pruebas en `stone-ui.test.ts`.

## Fase 3: tradición y espíritus

La simulación está hecha (`src/core/lore`, decisión en `docs/decisiones.md`). Faltan las pantallas. Las vistas son datos simples y se exportan desde `src/core/events`: `storiesOf(sim, persona)`, `beliefOf(sim, persona)`, `traditionView(sim)` y `pantheonView(sim)`. Hay que mandarlas en la instantánea o pedirlas al abrir cada panel (protocolo).

### F3-TRAD-01 · Relatos en la ficha · P1 · S
- Pestaña o sección "Relatos" en la ficha del enano: título, etapa ("Fiel", "Exagerado", "Confuso", "Mito") con un ícono por tono (orgullo, miedo, pena, asombro) y el texto de su versión al tocar. Arriba, `beliefOf(...).etiqueta` ("Cree en Rigro").
- **CA:** a 384 px, una ficha con 8 relatos muestra los títulos sin cortar y el texto completo en 1 toque. Un enano que no sabe relatos muestra "No sabe relatos todavía".
- ✅ **Hecho (2026-12-18).** Pestaña **Relatos** en la ficha: arriba la creencia (`beliefOf`, "🗿 Cree en Krubil · devoción 71"), después cada relato plegable (`<details>`, 48 px) con ícono y palabra de tono, título y etapa con forma (● Fiel, ◐ Exagerado, ◌ Confuso, ✶ Mito); al tocar, su versión, tono, fidelidad y a quién se atribuye. Sin relatos: "No sabe relatos todavía". Viajan en `PersonMsg.stories/belief` (solo con la ficha abierta). Los relatos abiertos no se cierran con el refresco.

### F3-TRAD-02 · Menú "Tradición" · P1 · M
- En el menú, junto a la Crónica: lista de relatos vivos (`traditionView`) ordenados por cuántos los saben, con "Lo saben N", la etapa, "Enseña: Valora el trabajo duro" si `ensena`, y una marca de "En peligro" (`enPeligro`). Al final, "Relatos perdidos: N" con los últimos títulos.
- **CA:** con Playwright, en una partida de 30 días, el menú muestra al menos los 3 mitos de origen y un relato con la marca "En peligro" cuando solo lo sabe un enano.
- ✅ **Hecho (2026-12-18).** Menú → **📜 Tradición** (consulta `query: "tradition"`, se repide cada 3 s con el panel abierto): resumen "N vivos · ⚠ M en peligro", relatos por cuántos los saben con "lo saben N · año A", etapa, "Enseña: …", marca "⚠ en peligro" con borde ámbar, y al final "Relatos perdidos: N" con los últimos títulos.

### F3-TRAD-03 · Panteón · P1 · M
- Pantalla "Espíritus" (`pantheonView`): una tarjeta por espíritu con nombre, epíteto, esferas, forma, mito, temperamento, estado ("Enojado"…"Complacido") como barra con color y forma (no solo color), cuántos creen en él y la última señal. Arriba, creyentes y escépticos.
- **CA:** a 384 px caben las tres tarjetas con 1 desplazamiento como máximo; el estado se distingue en escala de grises.
- ✅ **Hecho (2026-12-18).** Menú → **🗿 Espíritus** (`query: "pantheon"`): creyentes y escépticos arriba; una tarjeta por espíritu con nombre, epíteto, forma, esferas, favor como marcador sobre una barra (−100..100) con forma y palabra (▼▼ Enojado … ▲▲ Complacido), cuántos lo veneran, temperamento, última señal y "Mito y carácter" plegado. A 384 px las tres caben con un desplazamiento (827 px de contenido en 656 visibles).

### F3-TRAD-04 · Señales visibles · P2 · S
- Cuando un evento se lee como señal (registro "Los devotos ven aquí la mano de X."), la carta del evento muestra una línea extra "Los devotos lo leen como una señal de X" bajo "¿Por qué?". Hace falta que el núcleo agregue el espíritu a la carta (p. ej. `card.spirit`); hoy solo está en el registro y en `pantheonView().espiritus[i].ultimaSenal`.
- **CA:** tras un temblor, la carta nombra al espíritu de la montaña de esa partida.
- ✅ **Hecho (2026-12-18), sin tocar el núcleo.** El worker agrega `spirit` a la carta (`UICard` en `protocol.ts`) si un espíritu tiene `ue === card.source` y `ut === card.tick` (la señal se anota en el mismo tick que la carta). La carta muestra "🗿 Los devotos lo leen como una señal de X." bajo "¿Por qué?" (o "Sería una señal de X, pero hoy nadie en la colonia cree en los espíritus."). Comprobado con «Setas tras la lluvia».

### F3-TRAD-05 · Pistas de tradición · P2 · S
- Pistas nuevas en `src/content/hints.ts`: la primera vez que aparece una carta de relato ("Los relatos que cuentan tus enanos están en Menú › Tradición") y la primera de un espíritu ("Los espíritus son lo que creen tus enanos: Menú › Espíritus"). Requieren momentos nuevos en `MOMENTOS` o condiciones `relatos`/`espiritu`.
- **CA:** cada pista sale una sola vez y se puede silenciar con "ya sé esto".
- ✅ **Hecho (2026-12-18).** Momentos `primer_relato` (primera carta `tradicion_*`) y `primera_senal` (carta con espíritu o `espiritu_*`), tema nuevo `tradicion`, ancla nueva `menu` (botón ☰).

## Fase 3: vida

Interfaz hecha el 2026-12-18 (salvo F3-VIDA-05). Además: el pronóstico del invierno (`winterOutlookOf`) va en `SlowInfo.winter`; el HUD muestra "❄8/15" junto a la comida solo cuando no alcanza (desde el verano) y el Almacén da la cuenta entera (pista `pista_cuenta_invierno`).

La simulación está hecha (`src/core/people/life.ts` y la sección "Vida" de `people.ts`; decisión en `docs/decisiones.md`). Faltan las pantallas. Todo viaja en `PersonCard` (campos opcionales) y en `People.growthStatus()`.

### F3-VIDA-01 · Etapa, linaje y embarazo en la ficha · P1 · S
- Debajo del nombre: edad con la etapa ("12 años · Adulta") y `stage.text` en gris. Sección "Familia": `lineage.text`, con padres e hijos como enlaces que abren su ficha (los difuntos con †), y la generación. `pregnancy.text` si hay embarazo, y `inherited` como una línea "Heredó: …".
- **CA:** a 384 px, la ficha de un niño con padres vivos muestra etapa y padres sin desplazar; tocar a un padre abre su ficha en 1 toque.
- ✅ **Hecho (2026-12-18).** Cabecera: "10 años · Niña · tarea" (🤰 si espera un hijo). La pestaña Relaciones pasa a **Familia**: etapa y qué puede hacer, embarazo, Padres / Pareja / Hijos como enlaces (`PersonMsg.kin`, persona → colono; difuntos con †), generación, "Heredó: …" y debajo las demás relaciones. A los niños no se les ofrece Ordenar ni Reclutar. Comprobado con Playwright: la ficha de una niña muestra etapa y padres sin desplazar y tocar a la madre abre su ficha.

### F3-VIDA-02 · Niños en el mapa y en la lista · P1 · S
- Dibujar a los niños más pequeños (escala 0,7) y, en la lista de enanos, separarlos ("Niños (3)") sin botones de prioridad ni de reclutar: no trabajan (los de 6 a 11 solo recolectan) y `draft` no tiene efecto con ellos. Tarea: "Jugando y aprendiendo" o "Siguiendo a los mayores".
- **CA:** en una partida con niños, la lista no ofrece reclutar a un niño y el mapa los distingue sin leer texto.
- ✅ **Hecho (2026-12-18).** La etapa viaja en la foto: bits `FLAG_CHILD` y `FLAG_ELDER` de `A_FLAGS` y `stage`/`age` en `ColonistSummary` (`protocol.ts`, `worker.ts`, desde `PeopleAPI.lifeStage`). **Mapa:** en vez de escalar a 0,7 (rompería la escala entera de píxeles), los niños tienen su propio sprite de 12×12 (`src/art/dwarf.ts`, opción `stage`): 7 px de alto en vez de 11, cabeza grande, sin barba y con gorrito del color de su sombrero; sombra de contacto más chica, ícono de estado más bajo y, en zoom lejano, un punto más chico. Nunca llevan casco ni escudo. Los ancianos tienen pelo y barba canosos (no se nota en quien ya era rubio claro). Se ven en `art.html` → "Etapas de la vida" (con versión en gris). **Lista:** con niños se agrupa en "Adultos (N)", "Niños (N)" (con una nota: juegan y aprenden, no se reclutan ni se ordenan) y "Muertos (N)"; cada fila dice la edad ("7 años · Jugando y aprendiendo", "82 años · mayor · …"). La tabla de Trabajo no muestra a los niños y lo aclara al pie. Comprobado con Playwright (Pixel 7, 384×832 y 832×384) sobre una partida con 3 niños, un anciano y un muerto: la ficha de una niña no ofrece Ordenar ni Reclutar y en la captura del mapa (también en gris) los niños se distinguen por tamaño. Prueba en `art.test.ts`.

### F3-VIDA-03 · Crecimiento de la colonia · P1 · S
- En la hoja de reservas: "Familias: lugar para N (vivos M)" con `growthStatus().housing` y, si `reason` no es null, la causa en ámbar ("No queda lugar para más familias: hay que excavar más salas."). Con histéresis, como la alerta de comida.
- **CA:** con la colonia en el cupo, la hoja muestra la causa; al excavar 8 casillas bajo tierra, sube el cupo en 1.
- ✅ **Hecho (2026-12-18).** Almacén → **Familias**: "Lugar para N (vivos M)" y, con `reason`, "⚠ Crecimiento frenado: …" en ámbar; con poco lugar, cómo se gana (1 por cada 8 casillas). Un aviso único al pasar de "crece" a "frenado" (se rearma con lugar y comida). `SlowInfo.growth`, recalculado cada 50 ticks (recorre el mapa).

### F3-VIDA-04 · Sonido y efectos de nacimiento y muerte de vejez · P2 · S
- Hoy no hay `SimEvent` para nacimientos (solo la carta y el registro). Agregar `{ type: "birth"; person }` en `sim.ts` (lo dispara `giveBirth`) y un sonido suave; la muerte de vejez ya emite `death` con `cause: "vejez"` y debería sonar distinto de una muerte mala.
- **CA:** nacer y morir de viejo suenan distinto de un derrumbe o una muerte de hambre.
- ✅ **Hecho (2026-12-18).** `GameEvent` `birth` (del `SimEvent`) → efecto `birth` (arpegio suave, destello cálido, chispas y 👶, subtítulo) y `death` con causa "vejez" → `death.old` (campana en mayor, sin sacudida ni destello negro). Los nacimientos entran en Menú → Crónica ("👶 Nació …, hija de … Generación N del clan."): el worker los arma desde `born`/`mother`/`father`/`gen` de People al pedir la crónica. Pista `pista_nacimiento`.

### F3-VIDA-05 · Árbol familiar en la crónica · P2 · M
- Vista simple de linaje (padres → persona → hijos, sin árbol completo) desde `lineage(id)`, para la crónica de la fase 6.
- **CA:** desde un fundador se llega a un tataranieto en ≤ 4 toques.
- 🟡 **En parte (2026-12-18).** La pestaña Familia ya navega padres ↔ hijos con un toque cada uno (de un fundador a un tataranieto en 4 toques), pero solo para quien tiene colono detallado (N0); falta la vista de linaje en la crónica para difuntos lejanos y N1.

## Auditoría fase 3

Origen: `docs/revisiones/fase-3-auditoria.md` (2026-12-18). El número entre paréntesis es la fila de la tabla. No hubo P0.

### AUD3-01 · Cerrar las cartas informativas · P1 · S (#1)
- Orden `dismiss_card` en el núcleo (registrada) para quitar de `sim.cards` una carta sin opciones; el cliente la manda al cerrar una carta leída. Las cartas sin opciones con más de 2 días se quitan solas. Al llenarse el tope de 20, se descartan primero las informativas.
- **CA:** tras leer todas las cartas, Pendientes no muestra ninguna carta sin opciones (prueba como `pendientes.ts`, 240 días y 3 semillas). El contador de cartas baja al cerrarlas. Al volver a abrir la app, las cartas leídas no vuelven como "sin leer".
- ✅ **Hecho (2026-12-18).** Orden nueva `read_card` (en `Sim.apply`, queda en el registro): marca `read` en la carta informativa, que se guarda con la partida (va en el JSON de cartas y en la huella). Una informativa leída se va sola a los 2 días; una sin leer, a los 4 (REV3-05). Al pasar el tope de 20 se descartan primero las leídas, luego las informativas sin leer y solo al final una con opciones. La pantalla manda `read_card` al mostrar la carta; Pendientes no muestra ninguna informativa leída, sea roja o ámbar (`pending.ts`, `cardRead`); el número del botón 📜 cuenta solo lo que pide algo (`unreadCardCount`) y se oculta en 0; las leídas siguen en la pila para releerlas. Pruebas: `src/core/cartas.test.ts` (240 días × semillas 11, 2026 y 7 leyendo cada día: ninguna informativa queda en Pendientes y nunca se llega al tope) y `pending-hints.test.ts`. Comprobado con Playwright (Pixel 7): se importan 4 cartas, se leen, el contador baja 5→4→3→2→1 y tras el autoguardado y recargar la página siguen leídas.

### AUD3-02 · Combustible que alcance para la hoguera · P1 · S (#2)
- Recolectar un hongo silvestre da 1 de combustible (los tallos), igual que excavarlo; cosechar un huerto da algo cada N pasadas. Si no alcanza, agregar "ramas secas" en la superficie.
- **CA:** con `testing/estrategia.ts`, la hoguera está encendida al menos el 80 % del tiempo durante 2 años en las semillas 11, 2026 y 7. "Las hogueras se apagan" no queda fijo en Pendientes.
- ✅ **Hecho (2026-12-18).** Trabajo nuevo `JOB_FUEL` "Juntar tallos secos" (agricultura, parado sobre un huerto, 60 ticks, +3 de combustible, el huerto queda): el fuego lo crea cuando el combustible guardado y en camino no llega a 3 días por hoguera, sobre el huerto más cercano a una hoguera, hasta 1 por hoguera (máx. 2). Además, recolectar hongos silvestres da sus tallos (+1, como excavarlos). La carta del invierno solo aconseja cocinar si hay hoguera con combustible o huertos para tallos; si no hay hoguera y alcanza la piedra, aconseja armarla. Medido con `testing/estrategia.ts` en 240 días: encendida el 100 % del tiempo y del invierno en las semillas 11, 2026 y 7 (antes 24–31 %). Prueba: `systems/combustible.test.ts` (≥ 80 % en 2 años y en invierno, 3 semillas). Ver la decisión "Combustible que alcance".

### AUD3-03 · Validar el bloque "piedra" antes de instalar · P2 · S (#3)
- `parseStoneBlob` en la validación previa de `registerSystems`.
- **CA:** en `save.test.ts`, un bloque "piedra" dañado da `LoadError` con "El archivo está dañado o incompleto.".
- ✅ **Hecho (2026-12-18).** `registerSystems` valida "piedra" (`StoneAge.deserialize`) junto a los demás antes de instalar nada; el error sale por `friendlyLoadError`. `save.test.ts`: "piedra" dañado o truncado da `DAMAGED_SAVE` y no instala sistemas; el bucle de bloques dañados cubre también "piedra" y "tradicion".

### AUD3-04 · `stateHash` con todos los bloques · P2 · S (#4)
- Recorrer `sim.saveHooks` ordenado por nombre, en vez de usar una lista fija.
- **CA:** una prueba registra un hook nuevo y la huella cambia.
- ✅ **Hecho (2026-12-18).** `stateHash` recorre `sim.saveHooks` ordenado por nombre (salvo "personas", que entra por `serialize`). Pruebas en `determinism.test.ts`: un hook nuevo cambia la huella sin tocar `hash.ts`, y cambiar el contenido de cualquier bloque registrado cambia la huella.

### AUD3-05 · Director, métricas y nombres a la escala meta · P2 · M (#5)
- Actores y censo solo entre los N0, censo incremental o diario y muestreo acotado de candidatos. Un `Set` de nombres en la `Sim` para `founderName`.
- **CA:** con 500 N0 y 10 000 N1 reales, ningún tick pasa de 10 ms en el servidor, y crear 10 000 colonos tarda menos de 1 s.
- ✅ **Hecho (2026-12-18).** Listas por nivel en `Agents`, censo y actores solo de N0 (`hayActores` corta al primer candidato), `NameIndex` para nombres, vida y N1 por tajadas, menos basura. Servidor, 500 N0 + 10 000 N1, 2 días: máximo 2,7–8,3 ms según el ruido (antes 50,7 ms), media 0,21–0,25 ms; crear 10 000 colonos 0,13 s (antes 8,7 s). Ver `decisiones.md`, «Escala real».

### AUD3-06 · Bench con N1 reales y un día completo · P2 · S (#6)
- La meta de `bench.html` usa `Tier.Simple` de la simulación (no `N1World`). Calentar 1 día y medir al menos 1 día. Pedir a David la medición en el teléfono.
- **CA:** el resumen del bench incluye pasadas del director, de la tradición y de la vida, y queda anotado en `decisiones.md` con el resultado del teléfono.
- ✅ **Hecho (2026-12-18)**, salvo la medición en el teléfono. `bench.html` arma la colonia real con todos los sistemas y N1 de la simulación, calienta 1 día y mide 2; reporta media, p95, p99, máximo, ticks de más de 8 ms y costo por sistema (director, tradición y vida incluidos). Falta que David lo corra y anotar el resultado.

### AUD3-07 · Qué hace un N1 en la era 1 · P2 · M (#7)
- Registrar la decisión ("en reposo", contados en el HUD) o implementar el movimiento grueso. Mientras tanto, la foto no dibuja a los N1 quietos.
- **CA:** `decisiones.md` y el código dicen lo mismo sobre N1; una colonia con más de 500 no muestra enanos inmóviles.
- ✅ **Hecho (2026-12-18).** La cuadrilla N1 (`src/core/systems/n1.ts`): pasean cerca de su frente, trabajan en grupo los trabajos libres del tablero, recolectan comida y suben a N0 cuando importan. Decisión en `decisiones.md`, «N1 real y barato».

### AUD3-08 · Quitar los respaldos del worker (resto de AUD2-12) · P2 · S (#8)
- Borrar el `sys` opcional, `fallbackPrio`, `ACTIVITY_LABEL`, `minimalCard` y los `try/catch` vacíos.
- **CA:** `worker.ts` importa directamente de los sistemas. `npm test` y `npm run build` en verde.
- ✅ **Hecho (2026-12-18).** `worker.ts` importa `registerSystems`, `prioritiesOf`, `isDrafted` y `currentTaskLabel` directamente; se borraron `sys`, `fallbackPrio`, `ACTIVITY_LABEL`, `minimalCard` y todos los `try/catch` vacíos (personas, etapa, edad, crisis, invierno, crecimiento, relatos, creencia y creyentes). Las comprobaciones de módulo usan `instanceof People`.

### AUD3-09 · Reemplazar `restoreSimAdapter` (AUD2-13) · P2 · M (#9)
- **CA:** cargar no genera ningún mapa. `save.test.ts` en verde.
- ✅ **Hecho (2026-12-18).** `new Sim({ restore })` adopta el mapa, los colonos, los nombres, el azar y la reserva sin generar nada; `Agents.rebuildFreeList()` rehace las ranuras libres. `restoreSimAdapter` y su comentario ADAPTADOR se borraron; `SimRestoreData` vive en `sim.ts`.

### AUD3-10 · Una sola copia de cada regla · P2 · S (#10)
- El worker usa del núcleo la regla de caza con hambre, el enum `Beast`, las marcas que nadie alcanza y el conteo de N0. Un solo `esc`.
- **CA:** la búsqueda de `function livingDetailed`, `huntHungry`, `BEAST_FLEE` y `const esc` da una sola definición de cada una.
- ✅ **Hecho (2026-12-18).** Una sola copia: `foodLowForHunt` (stoneage.ts) para la caza y la marca de presa del worker; `Beast` exportado desde `systems` (el worker ya no copia el enum); `ReachWatch.unreachable(minTicks)` + `unreachableLevels(sim, minTicks)` reemplazan `accessOf`/`unreachableList` del worker (guarda una casilla de muestra por nivel); `Agents.livingDetailed()` reemplaza las dos `livingDetailed` (forage y stoneage); un solo `esc` en `colony-ui.ts` (people-ui y main lo importan). Queda: el conteo de N0 de `people.ts` (`:1569`, `:1727`, `:1750`), no tocado porque otro agente trabaja ahí en la escala de N1; cuando termine, que use `ag.livingDetailed()`.

### AUD3-11 · Presión de comida después del primer año · P2 · M (#11)
- Decidir e implementar una merma simple de la comida guardada (menos con una despensa cavada), registrar la decisión y medir el siglo.
- **CA:** en `npm run test:lento`, la comida a los 10 años no pasa de 60 días por enano y la población sigue creciendo.

### AUD3-12 · `SimEvent` de caza, herida e incendio · P2 · S (#12)
- Emitirlos en `stoneage.ts` y quitar las deducciones equivalentes de `feel/snapshot-events.ts`.
- **CA:** la herida suena y se ve en la casilla donde ocurrió.

### AUD3-13 · `CLAUDE.md` al día · P2 · S (#15)
- Estructura con `people`, `events`, `lore`, `testing`, `content`, `art`, `audio` y `feel`; `npm run test:lento`; la regla de `saveHooks` y `stateHash`.
- **CA:** cada carpeta de `src/` aparece en la sección Estructura.

### AUD3-14 · Limpieza menor (P3) · S (#13, #14, #16, #17, #18, #19, #20, #21)
- `commandLog` acotado o fuera del guardado (#13). Validar `z` y las coordenadas en `designate` y `farm` antes de registrar la orden (#14). Marcar en `decisiones.md` los pendientes resueltos, corregir 48 → 49 plantillas y aclarar la escala en `diseno.md` (#16). Cabeceras de `systems/index.ts` y `events/index.ts` (#17). Borrar `directorView` y las variables sin uso, y activar `noUnusedLocals` (#18). Textos propios en lugar de "Durmió en el suelo", "Vio un cadáver", "Estuvo en un lugar hermoso", "Se desahogó" y "Polvo y Ceniza" (#19). Órdenes de la fase 3 en `determinism.test.ts` (#20). Lugar libre del director igual al cupo de la ficha (#21).
- **CA:** `npx tsc --noEmit --noUnusedLocals` sin avisos; `fuzz.ts` sin excepciones con `z` fuera del mapa; la prueba de determinismo usa `hearth`, `hunt_species` y `choose`.

## Revisión fase 3

Tareas de `docs/revisiones/fase-3-jugabilidad.md` (revisión de jugabilidad del 2026-12-18, commit `07d4795`). Las P0 bloquean el cierre de la fase 3.
- 🟡 **En parte (2026-12-18).** Hecho: #14 (`Sim.apply` descarta `designate`/`farm` con `z` fuera de `0..d-1` o coordenadas no enteras antes de registrarlas; `designate` también se protege; prueba en `cartas.test.ts`), #16 (pendientes resueltos marcados con ✅ en `decisiones.md`, 48 → 49 plantillas, nota de escala en `diseno.md`), #18 (`directorView` borrada; `cb` y `plane` quitadas; 66 `export` sin uso fuera de su archivo quitados, sin tocar `director.ts`, `people.ts`, `names.ts` ni `src/bench`; `noUnusedLocals` activado en `tsconfig.json`), #19 en parte (pensamientos con voz propia: "Durmió sobre la piedra pelada", "Pasó junto a un muerto sin sepultura", "No se saca de la cabeza al muerto", "Soltó lo que llevaba adentro", "Una sala digna de los ancestros", "Le pesa vivir entre escombros"; renombrar la dureza "Polvo y Ceniza" en `src/content/director.ts` **hecho el 2026-12-18: "Montaña Hambrienta"**, que no toqué porque otro agente trabaja en `src/content`; propuesta: "Montaña Hambrienta", manteniendo el id `polvo_y_ceniza` por las partidas guardadas, y actualizar `jugabilidad.md`), #20 (`determinism.test.ts` usa `hearth`, `hunt`, `hunt_species`, `discard_goal`, `choose` y `read_card`, comprueba que se aplicaron, que cambian la huella y que el registro las repite), #21 (la métrica cuenta las hogueras como lugar abierto, igual que `growthStatus`: `lugar_libre + población` = cupo; prueba en `cartas.test.ts`). Falta: #13 (`commandLog` sin tope) y #17 (cabeceras).

### REV3-01 · El arrebato solo sale si se puede cumplir · P0 · S
- `arrebato_inicio` y `arrebato_vision` (`src/content/events-era1.ts`) piden `mineral >= 3`, pero "Darle el mineral" pide 6. Con 3 a 5 de mineral, la carta solo ofrece "No hay mineral para eso" y la cadena termina en `arrebato_fracaso` (crisis y −15 de ánimo). Hay que subir la condición a `mineral >= 6` y agregar un enfriamiento **por persona** (por ejemplo, 2 años sin otro arrebato para quien fracasó) para que el mismo artesano no fracase una vez y otra.
- **CA:** con `testing/estrategia.ts`, 100 años en las semillas 777, 2026 y 42: nadie pierde "la obra de su vida" más de 2 veces, y ninguna carta de arrebato aparece con una sola opción. (Hoy: Tilda Pedernal 82 veces, Tormo Vetaoscura 66 y Coldo Guijarro 63.)
- ✅ **Hecho (2026-12-18).** La condición y la opción piden lo mismo (≥ 4 de mineral, "Darle el mineral (−4 mineral)"). Con 6, la carta casi no salía y `variedad.test.ts` llegaba a 0,626. Filtro `arrebato: true` (`arrebatoPosible`, `conditions.ts`): nadie con artefacto, nadie con 2 obras perdidas y nadie antes de 120 días desde la última pérdida. Otras 4 plantillas tenían una sola opción posible y ahora tienen una salida gratis (filtración, ofrenda pedida, enojo del espíritu, primer altar). Prueba de contenido en `content.test.ts` (≥ 2 opciones garantizadas por las condiciones). Medido en `revision3.slow.test.ts` (777, 42 y 3; 100 años): ninguna carta de arrebato con menos de 2 opciones; obras perdidas por persona, máximo 0.

### REV3-02 · Los sueños respetan el tope de relatos repetidos · P0 · S
- El efecto `mito` de `src/core/lore/index.ts` (los sueños de "Un sueño con dueño") llama directo a `addStory`, sin el tope `MAX_SAME_EVENT` ni `uniqueTitle`. Hay que pasarlo por el mismo camino que los demás hechos: como mucho 2 relatos vivos de sueños de la misma persona; el siguiente se funde con el último. Además, la plantilla no debería elegir al mismo soñador si ya tiene un relato vivo.
- **CA:** 100 años en las semillas 3, 42, 777 y 2026: ningún título (sin el paréntesis del año) se repite más de 2 veces entre los relatos vivos. (Hoy: "Lo que soñó Gaspar Roblehondo" 27 de 40 y "Lo que soñó Nardo Guijarro" 22 de 40.)
- ✅ **Hecho (2026-12-18).** El efecto `mito` funde el sueño en el último del mismo soñador si ya tiene 2, usa `uniqueTitle` y un tope de 3 sueños en total. Además, como mucho 3 relatos de muerte y 3 relatos vivos por protagonista principal. Medido (100 años, 777, 42 y 3, cada década): ninguna plantilla ni protagonista pasa de 3 relatos vivos (de 15 a 28 relatos; tope ≤ 15 % o 3). Pruebas: `lore.test.ts` y `revision3.slow.test.ts`.

### REV3-03 · Muertes en la Crónica y lápida del difunto · P1 · M
- La Crónica arma los nacimientos en el worker (`birthEntries` en `src/client/worker.ts`), pero no las muertes. Hay que agregar `deathEntries` con "🪦 Murió X, de <causa>, a los N años. Lo lloran …" desde `deathTick`/`deathCause` de People. En la pestaña Familia (`src/client/lore-ui.ts`, `kinLink`), un difunto se abre en una **ficha de lápida**: nombre, fechas, causa, padres, hijos y relatos que lo nombran. La lista de colonos conserva "Muertos (N)" después del entierro, con un toque hacia la lápida.
- **CA:** en la partida armada del año 30 (semilla 11), Menú › Crónica muestra la muerte de Hilda Martillo (año 5) con su causa, y desde Familia de un nieto se llega a su lápida en 2 toques o menos.
- ✅ **Hecho (2026-12-18).** Registro de difuntos (`src/client/graves.ts`, consultas `graves` y `grave`). "Difuntos (N)" al final de la lista de colonos. Lápida (`grave-ui.ts`) con causa, "¿Por qué?", familia y relatos. En Familia, el pariente con † abre su lápida. Crónica con "🪦 Murió …" y un botón "Lápida". "Ver ficha" en una carta de muerte abre la lápida si ya se enterró. Comprobado con Playwright (Pixel 7) en una partida de la semilla 42 al año 45: "Difuntos (6)", la lápida desde la lista, desde Familia de un vivo (2 toques), desde la pareja muerta y desde la Crónica; "Ver ficha" de "Murió Erza Vetaoscura" ya enterrada; sin errores, botones ≥ 44 px, texto ≥ 12 px y sin desborde.

### REV3-04 · "¿Por qué?" de una muerte con la cadena de causas · P1 · S
- Hoy dice "Murió de hambre." en la carta y en "¿Por qué?". `kill` (`src/core/systems/needs.ts`) debe armar la causa con datos: para el hambre, "La comida se acabó el día N de invierno; había X huertos y ninguno bajo tierra"; para la vejez, la edad y la esperanza de vida. Con más de 40 vivos (`CARD_POP_LIMIT`, `src/core/people/life.ts`), las muertes por vejez de la estación se juntan en una sola carta neutra.
- **CA:** la carta de muerte por hambre de la semilla 3 sin órdenes nombra el día en que se acabó la comida y qué faltó. En una colonia de 60, una estación con 2 muertes por vejez deja 1 carta con los 2 nombres.
- ✅ **Hecho (2026-12-18).** `kill` arma el porqué y lo guarda (`deathWhy`; lo muestran la carta, la ficha, la lápida y la Crónica). Hambre: días sin comer, fecha de la última comida, huertos y "un huerto bajo tierra da comida todo el año". Vejez: edad y esperanza de vida. Heridas: origen y lo que faltó. Con más de 40 vivos, la vejez no tiene carta, pero queda en la Crónica y en la lápida (no se juntan en una carta por estación). Prueba en `heridas.test.ts`.

### REV3-05 · Cartas pendientes: la más nueva primero y sin datos vencidos · P1 · S
- Al volver o con ⏩, las cartas se abren de la más vieja a la más nueva, aunque tengan datos que ya no valen ("con la panza llena" durante una hambruna; "Hoy hay 107 de comida" con 1). En `src/main.ts`, abrir primero las amenazas y las muertes, después las más nuevas. Las cartas de pronóstico ("Se acerca el invierno", "El invierno está cerca", `src/core/systems/seasons.ts`) se reemplazan con la nueva o se quitan al empezar el invierno. Se complementa con AUD3-01.
- **CA:** importar `nada-3` en el día 50 y usar ⏩: la primera carta que se abre es la de comida o la de invierno vigente; ninguna carta abierta durante la hambruna habla de comida de sobra.
- ✅ **Hecho (2026-12-18).** La pila de cartas se ordena (`orderCards` en `pending.ts`): amenazas, muertes, cartas con opciones e informativas sin leer, **la más nueva primero** en cada grupo; las leídas al final. La carta a la vista no se mueve aunque llegue otra. Una carta de más de un día dice "de ayer" o "de hace N días" junto a la fecha. Las informativas sin leer caducan a los 4 días (leídas, a los 2). Los pronósticos del invierno (`source: "pronostico_invierno"`) se reemplazan entre sí y se quitan el primer día del invierno. Tras "Entendido", sigue con la próxima solo si pide algo. El resumen al volver solo nombra cartas sin leer o con opciones. Comprobado con Playwright: con 4 cartas importadas se abre primero "¡Derrumbe!" (la más nueva y amenaza), después la muerte, después "Helada negra"; "Cuentos junto al fuego" (la más vieja) sale última con "de ayer".

### REV3-06 · El hambre no mata a todos en el mismo tick · P1 · S
- Sin comida, los 10 de la semilla 3 mueren en el tick 66 409, y los 10 de la semilla 42 en el año 0,90. La resistencia al hambre debe variar por persona: edad, rasgos y una semilla por persona en `src/core/systems/needs.ts`. Así las muertes se reparten en 2 o 3 días, y la primera es el último aviso real.
- **CA:** semillas 3 y 42 sin órdenes: entre la primera y la última muerte de hambre pasan al menos 2 días de juego, y la primera pausa el juego.
- ✅ **Hecho (2026-12-18).** Los adultos se debilitan cada 2 a 4 pasadas según un hash de su id y de la semilla. Los niños y los ancianos, cada 2. Prueba `heridas.test.ts` (semillas 3 y 42 sin comida): al menos 2 días entre la primera y la última muerte, y la primera carta es mala, así que pausa.

### REV3-07 · Una tercera causa de muerte que se entienda · P1 · M
- En 5 semillas × 100 años, las 86 muertes son todas de vejez. Los 1170 derrumbes, los garrones y el frío nunca matan (`injure` en `src/core/events/effects.ts`; `kill` solo se llama con "hambre" y "vejez"). Hay que terminar EXP-17: una herida grave sin descanso (o un segundo derrumbe en la misma sala sin columnas) puede matar fuera de la red de seguridad, con aviso en la ficha ("Herida grave: necesita reposo") y una carta que nombre la causa evitable ("La sala grande no tenía columnas"). Registrar la decisión en `docs/decisiones.md`.
- **CA:** con `testing/estrategia.ts` (que no deja columnas), en 3 semillas × 100 años hay al menos una muerte que no es de vejez, y su carta dice qué la habría evitado. Con columnas, ninguna muerte por derrumbe.
- ✅ **Hecho (2026-12-18).** `src/core/events/heridas.ts`: una herida grave puede complicarse con fiebre (aviso con carta y en la ficha, qué ayuda) y matar 2 días después, menos con hoguera o curandero. Un anciano a la intemperie en invierno recibe la carta "se está helando" y muere de frío al segundo día, como mucho uno por día. Respeta la red de seguridad y Refugio. Medido (777, 42 y 3; 100 años): vejez 42 y heridas 14 en la última corrida (entre 38–46 y 9–14 en 4 corridas); sin extinciones y con porqué en cada muerte. Decisión en `decisiones.md`.

### REV3-08 · Menos repetición de cartas sociales · P2 · S
- Por siglo, "La voz de los viejos" sale entre 460 y 631 veces, "Amistad de pico y pala" entre 517 y 606, y "Una figura en la piedra" hasta 500. Subir el enfriamiento de esas plantillas en `src/content/events-era1.ts` y `src/content/director.ts`, o que a partir de la tercera vez solo dejen una línea en el registro, sin carta.
- **CA:** ninguna plantilla supera 2 cartas por año de juego en las semillas 11, 2026 y 777.
- ✅ **Hecho (2026-12-18).** Tope de 2 por plantilla en 60 días y nadie repite protagonista de una plantilla en ese lapso (`director.ts`). En 20 años de las semillas 11, 2026 y 777, ninguna carta de sorteo supera 2 por año (solo la línea "relato perdido" y el derrumbe encadenado). Prueba en `events/repeticion.test.ts`.

### REV3-09 · La respuesta automática no gasta comida en una hambruna · P2 · S
- "Sin respuesta a «Algo para Valvaul»: se eligió «Dejar la ofrenda (−3 comida)»" con la comida en 0. Con comida para menos de 3 días, la opción automática (`src/core/events/director.ts`) debe ser la que no cuesta comida. Además, "Pasos en la ladera" ("la colonia tiene comida de sobra") no debe salir si el pronóstico de invierno no alcanza (`src/core/events/conditions.ts`).
- **CA:** semilla 3 sin órdenes: ninguna respuesta automática resta comida desde que aparece "Se acerca el invierno" con déficit, y no llegan migrantes en ese otoño.
- ✅ **Hecho (2026-12-18).** En hambruna (menos de 3 raciones por colono, hambre o pronóstico de invierno con déficit) la respuesta automática elige la opción que menos comida cuesta (recibir a alguien cuenta 15 por boca) y no salen cartas que traen gente. Semilla 3 sin órdenes: ninguna automática gasta comida después del pronóstico y nadie llega ese otoño.

### REV3-10 · Escalera de dos niveles y piedra del primer huerto · P2 · S
- Si se marca la escalera solo en la superficie y la sala abajo, "Nadie llega al nivel −1" dura días y la pista dice "Hace falta una escalera" aunque ya se ve una. Al tocar 🪜 en la superficie, agregar la marca de escalera en el nivel −1 de la misma casilla, o decir "Marca también la escalera de abajo" (`src/main.ts`, `src/content/hints.ts`). El huerto que deja la piedra en 0 debe avisar: "Quedan 0 🪨: excava roca para tener más".
- **CA:** partida nueva en 384×832: escalera en la superficie y sala en −1, sin más órdenes; la sala empieza a cavarse en menos de 1 día de juego, o el aviso dice exactamente qué falta.
- 🟡 **En parte (2026-12-18).** Escalera: al marcarla en un nivel sin escalera encima, también se marca la casilla de abajo si es roca que se puede cavar (`designate`, `sim.ts`; prueba en `heridas.test.ts`). Falta el aviso de piedra en 0 del primer huerto.

### REV3-11 · Textos y pistas sueltos · P2 · S
- "Llegaron un garrón a la montaña" → "Llegó un garrón…" (`src/core/systems/stoneage.ts:653`). Las pistas de principiante ("Esta es tu colonia…", "Con ▲ y ▼ cambias de nivel") no deben salir en una partida importada con más de un año (`src/client/hints.ts`, `setGame`). Todas las cartas de muerte deben tener "Ver ficha", aunque el cuerpo ya no esté (`src/main.ts`).
- **CA:** importar la partida del año 30: no aparece ninguna pista de primeros pasos; las 11 cartas de la hambruna de la semilla 3 tienen "Ver ficha".
- 🟡 **En parte (2026-12-18).** "Llegó un garrón a la montaña" (singular y plural). Las pistas de primeros pasos (momentos de inicio, primer nivel, primera carta, ficha, etc., y las de métricas como cómo excavar o acelerar) no salen en una partida que se abre con más de un año (`HintEngine.setGame(seed, tick)`); las de problemas concretos sí (prueba en `pending-hints.test.ts`). **"Ver ficha" en cartas de muerte de enterrados: hecho el 2026-12-18 (abre la lápida, REV3-03).** Antes: en el núcleo todas las cartas de muerte traen `personId` y el colono existe al morir (comprobado con la semilla 3 sin órdenes, 10 muertes); el botón falta cuando el cuerpo ya se enterró y el colono salió de la lista. Abrir la ficha de un difunto enterrado es lo mismo que REV3-03/04 (otro agente): cuando exista, `renderCard` puede mostrar el botón siempre que haya `personId`.

### REV3-12 · Volver a la velocidad anterior después de frenar · P2 · S
- Después de algunas cartas, la pausa automática deja el juego en 1× y no vuelve a 4× (`autoPause.slowDown` en `src/main.ts`). Al cerrar la carta, ofrecer "Seguir a 4×" o recordar la velocidad anterior.
- **CA:** a 4×, después de "Algo para Mibo" y "Entendido", el juego sigue a 4×.
- ✅ **Hecho (2026-12-18).** Si una carta baja la velocidad a 1×, la pantalla recuerda la velocidad anterior y vuelve a ella al cerrar la carta (o a los 8 s, si no se abrió ninguna carta), con un aviso "Sigue a 4x". Si el jugador cambia la velocidad o pausa mientras tanto, no se restaura.

## Fase 4: mundo

### MUNDO-01 · Pantalla de elegir lugar · P0 · M
- Antes de la partida nueva: mapa del mundo (`newWorldChoice(seed)` en `src/core/world`: `view.biome`, `view.elevation`, `view.water`, `view.river`, nombres de regiones, ríos y clanes) a pantalla completa en vertical (40 × 56 celdas, ≈ 9 px). Tres botones grandes con las sugerencias ("Lugar tranquilo", "Riqueza en la roca", "Desafío") y tocar cualquier celda. Al elegir, una hoja de abajo con `evaluateSite(world, x, y)`: título, una línea de resumen, fila de 6 íconos con 0..3 puntos y hasta 3 ventajas y 3 riesgos; botón "Fundar aquí" (deshabilitado con `reason` si `canSettle` es falso). Fundar crea la `Sim` con `site: siteAt(world, x, y)`; el mundo se instala solo desde `sim.site.worldSeed`.
- **CA:** en 384×832, de abrir el juego a fundar en menos de 3 toques usando una sugerencia; ningún texto de la hoja pasa de 2 líneas; los colores del bioma se distinguen también en gris (patrón por bioma).
- ✅ **Hecho (2026-12-18).** Pantalla `#world-screen` (`src/client/world-ui.ts`, `src/art/world.ts`): el worker genera el mundo (`ToSim` "world" → `WorldMsg` con la vista compacta transferida y las 3 sugerencias ya evaluadas) y evalúa cualquier celda ("site"). Mapa a escala entera de píxeles del teléfono, una tesela de 8×8 con forma propia por bioma (pinos, matas en V, rayas de nieve, dunas, juncos, picos nevados, copas redondas, olas) y tres bandas de brillo por altura; costa clara, ríos como árbol de cauces, nombres de 12 px con contorno, clanes como casa (en paz) o torre (belicoso). La primera sugerencia viene elegida: abrir el juego → "Fundar aquí" es **un toque**. Tocar o deslizar el dedo mueve la selección; tocar un aspecto explica su nivel. "🎲 Otro mundo" da otra semilla; Menú → Nueva partida abre esta pantalla con "‹" para volver (la partida se borra solo al fundar). Fin de capítulo: "Otra colonia en esta montaña" repite semilla y celda (`Snapshot.world`); "Otra montaña" abre el mismo mundo para elegir otro lugar. Comprobado con Playwright (Pixel 7, 384×832, 832×384): sin objetivos < 44 px ni textos < 12 px; `scripts/revision-ui.mjs` mide la pantalla del mundo y, tras fundar, la del juego. Pruebas: `src/art/world.test.ts` (formas distintas en gris) y `src/client/world-ui.test.ts`.

### MUNDO-02 · Mapa del mundo durante la partida · P1 · S
- Un botón "Mundo" abre `worldViewOf(sim)`: la colonia marcada, los clanes con su relación (`relationLabel`) y los visitantes acampados. Tocar un clan: ficha corta con población, valores (`values`), espíritu, distancia, migrantes y tratos.
- **CA:** se entiende de dónde vino cada migrante (su clan se resalta al abrir su ficha).
- ✅ **Hecho (2026-12-18).** Menú → 🗺 Mundo (pausa mientras está abierto): el mapa con la colonia (puerta con bandera y anillo), tienda si hay visitantes, clanes con el techo del color de su relación; abajo, la colonia, las visitas ("se van en N días") y los clanes por distancia con relación en signo y palabra (♥ + ≈ − ✕) y cuántos vinieron de cada uno. Tocar un clan (en el mapa o la lista) abre su ficha: relación, población por cohortes, camino, tierra, migrantes con nombres, tratos, cultura y espíritu.

### MUNDO-03 · Visitantes y migrantes legibles · P2 · S
- Las cartas `source` "mundo:comerciantes" y "mundo:viajeros" usan el ícono de caravana; "¿Por qué?" muestra `cause`. La ficha de un migrante dice "Llegó del clan X" (apellido del clan; la cultura es la de su clan).
- **CA:** en 2 años de la semilla 31 se ven al menos 3 visitas y cada una explica de dónde viene.
- ✅ **Hecho (2026-12-18).** Las cartas `mundo:comerciantes` (🐂) y `mundo:viajeros` (🎒) llevan una línea "Del clan X, de su región · a N días · trato: …" con "🗺 Ver en el mapa" (`UICard.clan`, armado en el worker). La ficha de un migrante (`PersonMsg.origin`: sin padres, no fundador y con el apellido de un clan del mundo) dice en Familia "Origen: Llegó del clan X" con "🗺 Ver", que abre el mapa con su clan resaltado. Semilla 31, primera sugerencia, 2 años: 5 visitas, cada una con su causa (script de verificación, no queda como prueba porque vive en `src/core`). Falta verlo en pantalla con una visita real (tarda una estación de juego).

## Fase 4: mapa local

Tareas de interfaz que salen de "Mapa local según el lugar" (`docs/decisiones.md`). El núcleo ya genera y guarda un material por casilla (`GameMap.mats`, `src/core/materials.ts`), el clima del lugar (`src/core/systems/clima.ts`) y la fauna del lugar; falta mostrarlo.

### MAPA-01 · Materiales en la foto y en el dibujo · P1 · M
- `src/client/worker.ts` debe mandar `mats` del nivel visible en la foto (como `tiles`; agregar el campo opcional a `Snapshot` en `src/core/protocol.ts`), y `src/client/render.ts` debe pintar con `paintMaterialTile(kind, mask, variant, size, pal, mat)` (`src/art/materials.ts`), cacheando por (tipo, material). Los árboles y matorrales son `Tile.Soil` en la superficie con material árbol o matorral: se dibujan como césped con copa.
- **CA:** en 384 px, un mapa de tundra ígnea se ve con nieve y roca oscura (basalto), uno de desierto con arena y arenisca rojiza; las paredes se siguen leyendo como paredes (misma forma, solo cambia el tono). El costo de dibujo no sube más de 10 % en `bench.html`.
- ✅ **Hecho (2026-12-18).** `Snapshot.mats` (solo cuando cambia el nivel o `map.version`; se transfiere) y `Renderer.bakeTile` pinta con `paintMaterialTile`, cacheado por (tipo, máscara, variante, material); el color plano del zoom lejano se mezcla con el tinte. Falta medir el costo en `bench.html` en el teléfono.

### MAPA-02 · Qué es esta casilla · P1 · S
- Al tocar una casilla, la ficha dice el material ("Granito: piedra moteada y durísima. Cuesta, pero no se cae.", `MATERIAL_DEFS[m].desc`) y cuánto tarda excavarla comparado con la piedra común ("lenta", "rápida"). Un árbol dice "Árbol: talarlo da leña"; la hulla, que da fuego y no mineral. Las tareas ya dicen "Excavando granito" y "Talando un árbol" (`currentTaskLabel`).
- **CA:** tocar una pared de diorita y una de arenisca muestra dos frases distintas con su dureza.
- ✅ **Hecho en parte (2026-12-18).** Con la herramienta Elegir y nada seleccionado, tocar una casilla muestra un aviso con el material, su frase (`MATERIAL_DEFS[m].desc`) y si se pica rápido o lento. Falta una tarjeta propia en vez del aviso.

### MAPA-03 · El almacén cuenta la piedra y el mineral por tipo · P2 · S
- `sim.mined` (casillas excavadas por material) se puede mostrar en el almacén: "Mineral: 12 (cobre 7, plata 3, cuarzo ahumado 2)". Va en la foto lenta.
- **CA:** después de excavar una veta de cobre, el almacén lo nombra.
- ✅ **Hecho (2026-12-18).** `SlowInfo.mined`; el almacén muestra "Excavado hasta ahora" por grupo (piedra, mineral y gemas, para el fuego, tierra) con los 4 materiales principales.

### MAPA-04 · Clima del lugar visible · P2 · S
- La pantalla de la colonia muestra el clima del lugar (`climateFor(site).label`: "frío: otoño helado e invierno largo", "cálido, sin invierno", "sequía en verano"). La cuenta del invierno ("Se acerca el invierno") ya usa el clima; la pista del invierno debe decir "aquí el otoño también hiela" en la tundra y no hablar de helada en la selva.
- **CA:** en una partida de selva no aparece ningún texto de helada; en la tundra, el primer día del otoño hay una línea en el registro y una pista.
- ✅ **Hecho en parte (2026-12-18).** El almacén muestra el lugar y su clima (`SlowInfo.place`, `climateOf(sim).label`) y la llegada dice "Llegada a {región}". Falta revisar los textos de la pista del invierno por bioma.

### MAPA-05 · Cavernas y acuífero a la vista · P2 · M
- Los estratos de cavernas y el acuífero solo se descubren excavando. Al llegar a un nivel con cavernas (primer hueco abierto en la roca), carta "Una caverna" que explique setas, trotahongos y tragaluces; el agua del acuífero, una pista "La roca está empapada: rodéala o baja por otro lado".
- **CA:** la primera vez que se abre una caverna sale una carta con qué hay y qué cuidar; el nivel del acuífero tiene una pista que no se repite.

## Fase 4: el lugar importa

Tareas que salen de "El lugar aprieta" (`docs/decisiones.md`, 2026-12-18): huertos secos lejos del agua, comida cruda que se pudre según el calor y fieras según la zona.

- ✅ **Hecho (2026-12-18).** Tarjeta del lugar con los mismos umbrales que la simulación (agua, frío, peligro, "Se pudre rápido", "El frío conserva"); celdas de mar y lago sin bioma de tierra. Cartas "Huertos secos" y "La comida se echa a perder" con causa; líneas al cambiar de estación; el hambre y el aviso de invierno nombran los huertos secos y lo que se pudre. Almacén con "🍄 Se pudre" y "🌱 Huertos". Tocar un huerto dice si tiene agua cerca. Pistas `pista_huerto_seco` y `pista_se_pudre`.

### LUGAR-01 · Ver dónde rinde un huerto · P1 · S
- Al elegir la herramienta 🌱, teñir las casillas que tienen agua a 3 casillas en el mismo nivel (`FARM_WATER_RADIUS`), solo si el lugar tiene `dryFarmPct < 100`.
- **CA:** en un desierto, al tocar 🌱 se ve una franja clara junto al agua; en un bosque no cambia nada.

### LUGAR-02 · Tarjeta propia del huerto · P2 · S
- Tocar un huerto abre una tarjeta (no un aviso) con su rendimiento por día, si es seco y por qué, y la estación.
- **CA:** un huerto seco en tierra seca dice "da la cuarta parte: no hay agua a 3 casillas".

### LUGAR-03 · Guardar comida en lugares cálidos · P2 · M
- Una respuesta del jugador al calor (despensa honda bajo tierra que pudre la mitad, o ahumadero que pasa crudo a cocido). Hoy solo cocinar evita que se pudra.
- **CA:** en la selva, con la respuesta construida, lo que se pudre en un año baja al menos a la mitad.

### LUGAR-04 · El peligro se ve en la partida · P2 · S
- Contar en el almacén o en Pendientes las fieras que rondan y los zarpazos del año, para que el ícono de peligro de la tarjeta tenga su espejo en la partida.
- **CA:** en la selva, el número de fieras visible coincide con las que hay en el mapa.
