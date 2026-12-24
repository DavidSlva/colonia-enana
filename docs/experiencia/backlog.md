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
- ✅ **Hecho (2026-12-18).** Con 👆 Elegir, tocar una casilla abre su tarjeta (`dlg-thing`, `src/client/place-ui.ts`): el worker responde `ToSim` `query tile` con `TileMsg` (tipo, material y frase, dureza como % del tiempo de la piedra común con su palabra —"muy rápida" a "muy lenta"— y qué da al excavarla: 🪨 piedra, ✨ mineral o gema, 🪵 combustible de la hulla "no es mineral", 🪵 leña del árbol "🪓 Talar", 🍄 comida de los hongos). Diorita: "muy lenta: 150 %"; arenisca: "rápida: 70 %" (prueba en `place-ui.test.ts`). El agua dice que no se excava y que riega huertos a 3 casillas. El suelo libre sin material no abre nada. Una planta (árbol o mata) que no está sobre `Tile.Soil` no se nombra (AUD4-01).

### MAPA-03 · El almacén cuenta la piedra y el mineral por tipo · P2 · S
- `sim.mined` (casillas excavadas por material) se puede mostrar en el almacén: "Mineral: 12 (cobre 7, plata 3, cuarzo ahumado 2)". Va en la foto lenta.
- **CA:** después de excavar una veta de cobre, el almacén lo nombra.
- ✅ **Hecho (2026-12-18).** `SlowInfo.mined`; el almacén muestra "Excavado hasta ahora" por grupo (piedra, mineral y gemas, para el fuego, tierra) con los 4 materiales principales.

### MAPA-04 · Clima del lugar visible · P2 · S
- La pantalla de la colonia muestra el clima del lugar (`climateFor(site).label`: "frío: otoño helado e invierno largo", "cálido, sin invierno", "sequía en verano"). La cuenta del invierno ("Se acerca el invierno") ya usa el clima; la pista del invierno debe decir "aquí el otoño también hiela" en la tundra y no hablar de helada en la selva.
- **CA:** en una partida de selva no aparece ningún texto de helada; en la tundra, el primer día del otoño hay una línea en el registro y una pista.
- ✅ **Hecho en parte (2026-12-18).** El almacén muestra el lugar y su clima (`SlowInfo.place`, `climateOf(sim).label`) y la llegada dice "Llegada a {región}". **Textos por bioma (2026-12-18):** `SlowInfo.cold` (estaciones en que hiela); la pista "Hace frío arriba" sale cuando hiela en ese lugar (en la tundra también en otoño, en la selva nunca), y la tundra tiene su pista propia el primer día del otoño (`pista_otono_helado`: "Aquí el otoño también hiela…"; la línea del registro ya la ponía el núcleo). El almacén no dice "con la helada" ni "no se hielan" donde el invierno no hiela; el encargo "Antes de la helada" pasa a "Antes del invierno". La cuenta del invierno muestra días enteros (antes "❄7.142857142857143/15"). Comprobado con Playwright: tundra del mundo 1 (31,0) al llegar el otoño, línea del registro y pista; selva (1,47) en invierno, el almacén sin "helad". **Falta:** la plantilla de evento "Helada negra" (`natural_helada`, invierno) puede salir en la selva: hace falta una condición de clima en `src/core/events/conditions.ts` (núcleo).
- ✅ **Helada negra solo donde hiela (2026-12-18, núcleo).** Condición nueva `{ hiela: true }` (`src/content/types.ts`, `src/core/events/conditions.ts`: `climateOf(sim).cold` de la estación de hoy) en `natural_helada`. En la selva no se cumple (prueba en `src/core/auditoria4.test.ts`).

### MAPA-05 · Cavernas y acuífero a la vista · P2 · M
- Los estratos de cavernas y el acuífero solo se descubren excavando. Al llegar a un nivel con cavernas (primer hueco abierto en la roca), carta "Una caverna" que explique setas, trotahongos y tragaluces; el agua del acuífero, una pista "La roca está empapada: rodéala o baja por otro lado".
- **CA:** la primera vez que se abre una caverna sale una carta con qué hay y qué cuidar; el nivel del acuífero tiene una pista que no se repite.
- ✅ **Hecho (2026-12-18).** `SlowInfo.deep` (worker): cavernas a las que un colono vivo ya llega caminando (una casilla de cada estrato, en su componente más grande, y `PathFinder.componentOf` de los colonos), nivel del acuífero y lo más hondo que pisa un colono. La primera caverna abre la carta "🕳 Una caverna" (setas, charcas, trotahongos mansos y tragaluces que atacan en lo oscuro; una hoguera en la entrada) con "Ir a verla"; sale una vez por partida (`localStorage`, como las pistas) y espera a que se cierre el resumen al cargar. Al llegar al nivel de arriba del acuífero, pista `pista_acuifero` ("Más abajo la roca está empapada…"), una sola vez. Es una carta de la pantalla, no de la simulación (no va a la crónica): para eso haría falta tocar el núcleo. Comprobado con Playwright (tundra con escalera a la caverna del nivel 5; caliza con un colono en el nivel 1).
- ✅ **Crónica (2026-12-18, núcleo).** `src/core/systems/cavernas.ts` (sistema "cavernas", una vez por día, solo si el lugar tiene estratos): cuando un colono N0 vivo está en el componente caminable más grande de un nivel de cavernas (≥ 10 % del nivel), entrada "La colonia llegó a una caverna a N niveles bajo la superficie…" en la crónica (importancia 2, id `caverna_abierta`, con el colono) y una línea en el registro; bandera para siempre `lugar:caverna:z`. Sin estado propio (sale del mapa y de los colonos).

## Fase 4: el lugar importa

Tareas que salen de "El lugar aprieta" (`docs/decisiones.md`, 2026-12-18): huertos secos lejos del agua, comida cruda que se pudre según el calor y fieras según la zona.

- ✅ **Hecho (2026-12-18).** Tarjeta del lugar con los mismos umbrales que la simulación (agua, frío, peligro, "Se pudre rápido", "El frío conserva"); celdas de mar y lago sin bioma de tierra. Cartas "Huertos secos" y "La comida se echa a perder" con causa; líneas al cambiar de estación; el hambre y el aviso de invierno nombran los huertos secos y lo que se pudre. Almacén con "🍄 Se pudre" y "🌱 Huertos". Tocar un huerto dice si tiene agua cerca. Pistas `pista_huerto_seco` y `pista_se_pudre`.

### LUGAR-01 · Ver dónde rinde un huerto · P1 · S
- Al elegir la herramienta 🌱, teñir las casillas que tienen agua a 3 casillas en el mismo nivel (`FARM_WATER_RADIUS`), solo si el lugar tiene `dryFarmPct < 100`.
- **CA:** en un desierto, al tocar 🌱 se ve una franja clara junto al agua; en un bosque no cambia nada.
- ✅ **Hecho (2026-12-18).** Al elegir 🌱 la pantalla avisa al worker (`ToSim` "farmwater"); mientras está elegida y el lugar tiene `dryFarmPct < 100`, la foto trae `farmWater` (máscara del nivel visible, solo cuando cambia el nivel o el mapa; `src/client/farm-water.ts`, dos pasadas O(w·h), igual casilla a casilla a `waterNear`, prueba en `place-ui.test.ts`). El dibujante aclara las casillas con agua a 3, oscurece el resto y traza el borde de la franja; la barra de aviso dice "🌱 Claro: agua a 3 casillas, el huerto rinde entero. Lejos, el 25 %." con "Listo". En el bosque no llega máscara ni aviso. Comprobado con Playwright en el desierto del mundo 1 (5,34), nivel −6.

### LUGAR-02 · Tarjeta propia del huerto · P2 · S
- Tocar un huerto abre una tarjeta (no un aviso) con su rendimiento por día, si es seco y por qué, y la estación.
- **CA:** un huerto seco en tierra seca dice "da la cuarta parte: no hay agua a 3 casillas".
- ✅ **Hecho (2026-12-18).** Es la tarjeta de casilla de MAPA-02 con un bloque "Este huerto": comida por día ahora (y la de uno entero), "Da la cuarta parte: no hay agua a 3 casillas" o "rinde entero", lo que le hace la estación en la superficie (helada o sequía) y el % del año (`farmTilePct`). El suelo libre, donde la falta de agua importa, muestra "Si plantas un huerto aquí". Reemplaza el aviso de antes y la copia `waterNearIn` de `main.ts` (AUD4-12).

### LUGAR-03 · Guardar comida en lugares cálidos · P2 · M
- Una respuesta del jugador al calor (despensa honda bajo tierra que pudre la mitad, o ahumadero que pasa crudo a cocido). Hoy solo cocinar evita que se pudra.
- **CA:** en la selva, con la respuesta construida, lo que se pudre en un año baja al menos a la mitad.
- ⏳ **Sin hacer.** Es una mecánica del núcleo (despensa o ahumadero en `src/core/systems/`), fuera de esta tanda de interfaz.
- ⏳ **Recomendación (2026-12-18, núcleo): no se hizo en esta tanda.** Pide un edificio o casilla nueva, un trabajo y su interfaz. Lo más barato que cumple el CA: un **ahumadero como modo de la hoguera** (sin casilla nueva): con pudrición ≥ 30 ‰/día, la hoguera pide trabajos de cocina (`JOB_COOK`) también por encima de `COOK_TARGET_DAYS`, hasta dejar a lo sumo 30 días de crudo; lo cocinado ya no se pudre. Medir en la selva (`playSite`, 1 año) que lo podrido baja a la mitad. La despensa honda (pudre la mitad bajo z ≥ 3) queda como segunda opción: necesita saber dónde está guardada la comida, que hoy no existe.

### LUGAR-04 · El peligro se ve en la partida · P2 · S
- Contar en el almacén o en Pendientes las fieras que rondan y los zarpazos del año, para que el ícono de peligro de la tarjeta tenga su espejo en la partida.
- **CA:** en la selva, el número de fieras visible coincide con las que hay en el mapa.
- ✅ **Hecho en parte (2026-12-18).** `SlowInfo.danger`: el almacén tiene "Peligro" con las fieras vivas de todo el mapa por especie ("4 rondan ahora: 4 ojoverdes") y los heridos graves por fieras que todavía sanan (`injuries` con origen "Fue el ataque…"); sale si hay fieras, heridos o el peligro del lugar es ≥ 34. Selva del mundo 1 (1,47) en invierno: 4 en el almacén = 4 ojoverdes en `stone.animals`. **Falta:** los zarpazos del año (acertados y esquivados) no se cuentan en ninguna parte guardada; hace falta un contador en el núcleo (`stoneage.ts` `attack`, guardado con la partida).
- ✅ **Zarpazos del año (2026-12-18, núcleo).** `StoneAge.attacksYear` y `woundsYear` (con `attackYear`) cuentan en `attack` cada ataque de fiera (también los esquivados) y cada herida; vuelven a 0 al cambiar de año. Van en el bloque "vivo" (StoneAge ya está registrado) y salen en `stoneAgeView(sim).attacksYear/woundsYear`, listos para el almacén (falta mostrarlos en la pantalla).

## Auditoría fase 4

Tareas de `docs/revisiones/fase-4-auditoria.md` (2026-12-18). Los scripts que muestran cada bug están en `/tmp/claude-0/s/548215010341/scratchpad/auditoria4/`.

### AUD4-01 · Talar un árbol cambia el dibujo y la ficha · P1 · S
- Al excavar una casilla cuyo material es de tipo `"planta"` (árbol o matorral), el material pasa a la cubierta del bioma: en `jobs.ts`, con `coverOf(site)` exportado de `worldgen.ts`. `paintMaterialTile` dibuja la copa solo sobre `Tile.Soil` en la superficie.
- **CA:** después de talar un árbol, la casilla se ve como suelo y la ficha no dice "Árbol". Un huerto o una escalera puestos ahí se ven como huerto o escalera. Hay una prueba que lo comprueba con `paintMaterialTile`.
- 🟡 **Parte de dibujo hecha (2026-12-18).** `drawnMaterial(kind, mat)` (`src/art/materials.ts`): árbol y mata solo se dibujan sobre `Kind.Soil`; sobre suelo, huerto, escalera u hongo la casilla va sin material (`paintMaterialTile` y `render.ts` `bakeTile`). La tarjeta de casilla tampoco los nombra fuera de `Tile.Soil`. Prueba en `art.test.ts`. Falta el cambio del material al talar en el núcleo (otro agente).
- ✅ **Núcleo hecho (2026-12-18, núcleo).** `GameMap.setTile`: si la casilla tenía material de planta (árbol o matorral) y deja de ser `Tile.Soil` (talada, huerto, escalera, hongo, hoguera o un evento), el material pasa a `map.cover` (la cubierta del bioma, `coverOf(site)` de `worldgen.ts`) y sube `map.matsVersion`. `completeJob` toma el material antes de `setTile`: talar sigue contando como árbol en `sim.mined` y dando su leña. Determinista (entra en la huella como siempre). Prueba en `src/core/auditoria4.test.ts`.

### AUD4-02 · Sin árboles fantasma en las partidas v3 · P1 · S
- En `save.ts`, al leer una v3, después de regenerar los materiales, toda casilla cuyo tipo guardado no sea el del mapa regenerado toma el material que corresponde a su tipo real. Una planta fuera de `Tile.Soil` pasa a hierba.
- **CA:** una partida v3 de 128×128×10 (semillas 7 y 2026) carga con 0 casillas de material árbol o matorral fuera de `Tile.Soil`. Hay una prueba que lo comprueba.
- ✅ **Hecho (2026-12-18, núcleo).** `repairMaterials` (`worldgen.ts`): donde el tipo guardado difiere del regenerado, una casilla sólida toma el material de su tipo y una abierta conserva la piedra salvo que fuera agua o planta (entonces, el de suelo abierto); al final ninguna planta queda fuera de `Tile.Soil`. Se aplica a v3, a v5 de otro generador y, como saneo, a v4 (partidas v4 guardadas tras cargar una v3). Las partidas de prueba (`src/core/testing/partidas/v3-seed7.bin.gz`, `v3-seed2026.bin.gz`, `v4a.bin.gz`) cargan con 0 plantas fuera de la tierra (antes 216+53 y 195+58).

### AUD4-03 · `CLAUDE.md` con la estructura de la fase 4 · P1 · S
- Agregar a Estructura: `world/` (mundo, lugar, evaluación, clanes y visitas), `materials.ts`, `lugar.ts`, `vivo.ts`, `systems/clima.ts`, `systems/lugar.ts`, `systems/vivo.ts`, `testing/guardado.ts`, `testing/lugares.ts`, `client/world-ui.ts`, `art/world.ts` y `art/materials.ts`. Agregar la regla "el estado nuevo de un sistema se registra con `liveRegister`".
- **CA:** cada archivo nuevo de la fase 4 aparece en Estructura con una línea.

### AUD4-04 · Sin leña de más en hongos que rebrotan · P2 · S
- En `stoneage.ts` (`dug`), sumar el combustible del material solo si la casilla era `Tile.Soil` o `Tile.Ore` (además de AUD4-01).
- **CA:** recolectar un hongo que rebrotó donde hubo un árbol da +1 de combustible, como cualquier hongo.
- ✅ **Hecho (2026-12-18, núcleo).** `digHook(tile, a, i, mat)` recibe el material de antes de excavar; `dug` suma el combustible del material solo si la casilla era `Tile.Soil` o `Tile.Ore`. Un hongo sobre material de árbol da +1 como cualquier hongo (antes +4; matorral +2). Prueba en `mapa-local.test.ts`.

### AUD4-05 · Partida guardada más liviana · P2 · M
- Formato v5: no guardar la capa de materiales y rehacerla con `generateMap(semilla, lugar)`, guardando la versión del generador local en el bloque `sitio`. Otra opción, o además: comprimir el archivo con `CompressionStream("gzip")`. Las v3 y v4 se siguen leyendo.
- **CA:** una partida de 128×128×10 en el día 70 pesa menos que la v3 (357 KB) o menos de 100 KB si se comprime. Guardar y seguir sigue igual byte a byte.
- ✅ **Hecho (2026-12-18, núcleo).** `SAVE_VERSION` 5: cuerpo comprimido con DEFLATE crudo propio (`src/core/deflate.ts`, sincrónico y determinista; lo lee zlib/`DecompressionStream("deflate-raw")` y lee lo de ellos, prueba de ida y vuelta con zlib) detrás de la interfaz `SaveCodec`; materiales solo donde difieren de `generateMap(semilla, lugar)` (con `LOCAL_GEN_VERSION` en la cabecera); bloques en binario, no en base64. Partida v3 de 128×128×10 del día 70 (semilla 7) + 3 días: **v4 611 795 B → v5 38 570 B** (gzip de la v4: 69 162 B; el archivo v3 original: 357 588 B). Guardar ~28 ms, cargar ~42 ms (servidor, en caliente; el primer guardado genera el mapa base, ~110 ms). Se leen v3, v4 y v5; guardar y seguir sigue igual byte a byte.

### AUD4-06 · Comparar la versión del generador del mundo al cargar · P2 · S
- En `installWorld`, si el bloque `mundo` trae `g` distinto de `WORLD_GEN_VERSION`, rechazar con `LoadError` (la partida va al respaldo) o usar el generador de esa versión.
- **CA:** una prueba con un bloque `g: 0` no instala un mundo distinto sin avisar.
- ✅ **Hecho (2026-12-18, núcleo).** `installWorld`: si el bloque `mundo` trae `g` distinto de `WORLD_GEN_VERSION`, lanza `LoadError` ("La partida es de un mundo hecho con otra versión del juego…"): `registerSystems` la deja pasar tal cual y la partida va al respaldo. Prueba con `g: 0`.

### AUD4-07 · Dibujo de materiales barato · P2 · M
- Que `tintSprite` no cree arreglos por píxel. Una caché de casillas teñidas por paleta que no se vacíe en cada cambio de nivel o de estación, con un tope de entradas.
- **CA:** hornear un nivel con materiales cuesta a lo sumo el doble que sin ellos (`costo-materiales.ts`). En `bench.html`, en el teléfono, el dibujo no sube más de 10 % (criterio de MAPA-01).
- 🟡 **Hecho en parte (2026-12-18).** `tintSprite` con enteros sobre el `Uint32Array` (misma salida píxel a píxel, prueba en `art.test.ts`; 200 casillas teñidas: el tinte pasa de ~5 ms a ~1 ms en el servidor). `Renderer` guarda atlas, colores planos y casillas con material de las últimas 12 paletas (nivel y estación): volver a un nivel o estación ya vistos no repinta ninguna casilla. Falta medir en `bench.html` en el teléfono.

### AUD4-08 · Tarjeta de piedra y mineral fiel al mapa · P2 · S
- En `aspectLevels`, sacar 🪨 de la parte de tierra de la geología y ⛏️ solo de la geología (la altura suma solo en Montaña). O hacer que la altura cambie el subsuelo en `generateMap`.
- **CA:** en 80 lugares de 3 mundos, el orden de 🪨 sigue el % de roca en z = 1..3 y el de ⛏️ sigue las casillas de mena (una prueba lo comprueba).
- ✅ **Hecho (2026-12-18, núcleo).** 🪨 y ⛏️ salen solo de la geología (`PIEDRA_GEO` sedimentaria 1, ígnea 3, metamórfica 2, caliza 2; `MINERAL_GEO` 1, 3, 2, 1). Medido en 84 lugares de 3 mundos (64×64×10): roca en z = 1..3 51–53 %, 83–84 %, 65–67 %, 66–70 %; mena 817–1083, 2351–2586, 1526–1890, 1042–1163. Pares fuera de orden: piedra 592 → 0, mineral 151 → 0 (prueba en `auditoria4.test.ts`).

### AUD4-09 · El estado vivo ignora los campos que ya no existen · P2 · S
- En `applyObject` (`vivo.ts`), saltar las claves que no existan en una instancia de clase. Los diccionarios planos se mantienen.
- **CA:** una prueba con un campo quitado del código: al cargar no vuelve, y el archivo guardado ya no lo trae.
- ✅ **Hecho (2026-12-18, núcleo).** `applyObject` ignora las claves que no existen en el objeto registrado y en las instancias de clase; los objetos planos de adentro (diccionarios) se escriben enteros. Prueba con un campo quitado: no vuelve y el guardado no lo trae.

### AUD4-10 · Textos de lugar exactos · P3 · S
- La carta "Huertos secos" no dice "bajo tierra" (o separa arriba y abajo). "La comida se echa a perder" menciona a los comerciantes solo si hay mundo.
- **CA:** en una partida sin mundo la carta no nombra comerciantes. Con un huerto seco en la superficie, la carta no dice "bajo tierra".
- ✅ **Hecho (2026-12-18, núcleo).** La carta "Huertos secos" ya no dice "bajo tierra"; "La comida se echa a perder" nombra a los comerciantes solo con mundo (`worldOf`). Además: las dos cartas eran "de una vez" pero su bandera vencía en el mismo tick y el director la borraba: salían 50–60 veces al año (desierto y selva, semilla 5). Ahora la bandera es para siempre (−1); prueba en `auditoria4.test.ts`.

### AUD4-11 · Mapa local en enteros y materiales solo cuando cambian · P3 · S
- `worldgen.ts` usa `world/noise.ts` en lugar de su `hash3` y `valueNoise` con flotantes, y una tabla entera para el río (sin `Math.sin`). Esto va con la versión del generador local de AUD4-05. Los materiales se envían con la clave `${z}|matsVersion` en lugar de `map.version`.
- **CA:** no queda `Math.sin` ni ruido con flotantes en `src/core/worldgen.ts`. Excavar roca no reenvía los materiales en la foto.
- 🟡 **Materiales en la foto hechos (2026-12-18).** Sin tocar el núcleo: al cambiar `map.version`, el worker compara los materiales del nivel con su copia de los últimos enviados y solo los manda si cambió alguno (excavar no los reenvía; talar, cuando cambie el material, sí). Falta lo de `worldgen.ts`.
- ✅ **Núcleo hecho (2026-12-18, núcleo).** `worldgen.ts` usa `hash3`/`valueNoise` enteros de `world/noise.ts` (capas, cavernas, acuífero, vetas con `pick` entero) y una tabla entera `RIVER_SWAY` para el río; `LOCAL_GEN_VERSION` = 2. Cambian los mapas nuevos (las partidas guardadas no: v4 trae su capa, v5 se corrige si el generador difiere). `map.matsVersion` sube cuando cambia un material: sirve de clave para el worker (no se tocó el cliente).

### AUD4-12 · Limpieza de la fase 4 · P3 · S
- Borrar `materialColor` y la variable `i` sin uso (`world-ui.ts:231`). Quitar el `export` de lo que solo se usa adentro. Que `main.ts` use la función del núcleo para el agua cerca del huerto, en vez de `waterNearIn`. Corregir los comentarios viejos (`gen.ts:72`, `art/materials.ts:10`, grupo de `TierraHelada` en `materials.ts`). Marcar como superados los puntos 7 y 10 de "Mapa local según el lugar" y el pendiente "celda de mar" en `decisiones.md`. Que `medirDibujo` vuelva a pasar los materiales al terminar.
- **CA:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` sin avisos. Ningún comentario nombra archivos que no existen.
- 🟡 **Núcleo hecho (2026-12-18, núcleo).** Sin `export`: `cavernDepthsAt`, `beastPressure`, `spoilAverage`, `WORLD_PERIOD`, `spoilCause` (`worldView`, `liveSerialize` y `farmOutput` siguen: los usan pruebas). Comentarios: `gen.ts:72`, `TierraHelada` en `materials.ts`; puntos superados marcados en `decisiones.md`. Falta en el cliente: la `i` de `world-ui.ts:231` (único aviso de `--noUnusedLocals --noUnusedParameters`), `materialColor`, `art/materials.ts:10`, `medirDibujo`.

### AUD4-13 · Guardar y seguir en un lugar que aprieta · P3 · S
- Agregar a `guardar-seguir.test.ts` un caso con `realSite("desierto")` y `newStrategy(true)` (10 000 ticks, 2 guardados).
- **CA:** la prueba corre en menos de 20 s y falla si se quitan del bloque `vivo` los campos de huertos secos.
- ✅ **Hecho (2026-12-18, núcleo).** `hardSiteCase` (`testing/guardado.ts`): desierto del mundo, estrategia adaptada, 10 000 ticks y 2 guardados, ~14 s. **No** falla si se quitan del bloque "vivo" los campos de huertos secos: lo probé y no diverge, porque esos campos son derivados (el recuento por tajadas los rehace antes de usarlos). Sí cubre huertos secos, cartas de lugar y fieras.

## Revisión fase 4

Tareas de `docs/revisiones/fase-4-jugabilidad.md` (2026-12-18, commit `87995f5`). Capturas y notas en `docs/revisiones/capturas/2026-12-18-fase-4/`.

### REV4-01 · Las cartas del lugar salen una vez y no pausan cada día · P0 · S
- En `runPlace` (`src/core/systems/lugar.ts`), las banderas `lugar:pudre` y `lugar:huerto_seco` se guardan con `-1` (para siempre) y no con `sim.tick`: el director borra las que vencen (`u >= 0 && u <= now`), y por eso las cartas salen cada día. "Huertos secos" pausa el juego (gravedad "mala"): que avise sin pausar, o que pause solo la primera vez. Misma causa que AUD4-10.
- **CA:** en el desierto del mundo (estrategia simple, 3 años, mapa de 128×128×10) "Huertos secos" sale 1 vez, y en la selva (10 años) "La comida se echa a perder" sale 1 vez. Hoy salen 180 y 590 veces. En el navegador, 10 minutos en el desierto con huerto en la superficie dan a lo sumo 1 pausa por "Huertos secos" (hoy 31). Hay una prueba que cuenta las cartas.
- ✅ **Hecho (2026-12-18, núcleo).** Banderas `lugar:pudre` y `lugar:huerto_seco` con `-1`. Medido en 1 año: "Huertos secos" en el desierto 60 → 1 y "La comida se echa a perder" en la selva 50 → 1. Prueba en `auditoria4.test.ts` ("Huertos secos" sale 1 vez en 12 días; con la bandera vieja salía 12). La misma causa hacía que la crónica de MAPA-05 saliera dos veces. Lo de no pausar queda a la interfaz.

### REV4-02 · El contador del invierno, en números enteros · P0 · S
- `winterChip` y `lifeStoreHtml` (`src/client/lore-ui.ts`) redondean hacia abajo los días que cubre la comida. Hoy, con huertos secos, el HUD muestra "❄6.428571428571429/15" y tapa el botón de velocidad. Agregar una prueba con `coverDays` fraccionario.
- **CA:** con huertos secos en verano, el HUD dice "❄6/15" y no pasa por debajo de los botones en 384 px ni en Pixel 7. El Almacén dice "6 de 15 días".
- ✅ **Hecho (2026-12-18, interfaz).** `winterChip` y `lifeStoreHtml` redondean hacia abajo (`Math.floor`); el aviso de `seasons.ts` ya lo hacía. Prueba en `lore-ui.test.ts` con `coverDays` 6.43 y 6.6 ("❄6/15", "cubrirá 6 de 15 días", sin decimales largos). Medido con Playwright (partida de verano con 5 de 15): el chip termina en x = 108 px y el botón de velocidad empieza en 162 (384×832); en Pixel 7, 155 y 190.

### REV4-03 · El desierto avisa la sequía y da una salida · P1 · M
- Tarjeta: si el clima tiene sequía (`lluvia < 25`), agregar el riesgo "Sequía en verano: la ladera no da nada" (`eval.ts`, `src/content/mundo.ts`), con prioridad sobre "Casi sin vetas".
- Partida: un pronóstico "Se acerca la sequía" el día 8 de primavera, con la misma cuenta que el del invierno (`seasons.ts`, días que cubre la comida en el verano seco).
- Salida: que la expedición traiga más piedra o comida donde la tarjeta marca 🍄 0 y 💧 0, o que la primera sala se proponga junto al agua (ver REV4-04).
- **CA:** en el Yermo de Veligund (mundo 777, 11,40), con las órdenes de la carta de llegada, hay una carta de sequía antes del día 12 con la cuenta de días. Nadie muere antes del día 30 (hoy el primero muere el día 19 y la colonia se extingue el 22).
- ✅ **Hecho en el núcleo (2026-12-18).** Tarjeta: riesgo `TEXTO_SEQUIA` con la prioridad más alta (5) cuando `climateFor(site).drought`. Partida: `droughtWarning` (`seasons.ts`) el día 6 de primavera (`DROUGHT_WARN_SPRING_DAY`), con la cuenta de días que cubre la comida (huertos de primavera hasta el verano, luego los de verano). Si no alcanza, sale la carta "Se acerca la sequía", con la cuenta y qué hacer; si alcanza, solo una línea. Medido en el Yermo de Veligund: sin órdenes, la carta sale el día 6 y la primera muerte es el día 20; con escalera, sala bajo tierra y huertos, nadie muere en 45 días. No di más provisiones: +28 de comida no movía la primera muerte, porque la red de seguridad de "setas" salía menos. Prueba (`auditoria4.test.ts`): en el desierto real (64×64) la carta llega antes del día 12.

### REV4-04 · Probar el lugar en el mapa real y mostrar dónde está el agua · P1 · M
- `mapa-local.slow.test.ts` y `lugar-aprieta.test.ts` juegan en 64×64×4 con 10 colonos. El juego usa 128×128×10 con 7 fundadores (`worker.ts`). Agregar al menos 4 lugares (desierto, tundra, selva y bosque) en el tamaño real. `estrategia.ts` usa una cuadrícula fija en la esquina (`GRID`): centrarla en el campamento.
- En el mapa real, el agua más cercana a un lugar seco está a 18 casillas (mediana en 66 lugares, niveles 0 a 3). Con 🌱 elegido, además de teñir lo que rinde entero (LUGAR-01), marcar la dirección y la distancia del agua más cercana en el nivel visible ("💧 a 22 casillas al este").
- **CA:** la prueba lenta corre también en 128×128×10. Con 🌱 en el desierto se ve hacia dónde está el agua aunque esté fuera de la pantalla.
- ◐ **Hecho en el núcleo (2026-12-18).** `GRID` de `estrategia.ts` ahora va relativa al centro del campamento (en 64×64 da lo mismo de antes). `playSite(..., size)` con `REAL_SITE` (128×128×10, 7 fundadores). En `mapa-local.slow.test.ts`, desierto, tundra, selva y bosque a 3 años en tamaño real: la estrategia adaptada no pasa hambre y la simple sufre solo donde 💧 ≤ 1 o ❄ = 3 (semilla 5: desierto 6 muertes de hambre y tundra 3; adaptada sin muertes). Falta la flecha "💧 a N casillas", que es de la interfaz.

### REV4-05 · El ⚔️ de la tarjeta se nota en el mapa real · P1 · M
- En el mapa real, la selva (⚔️ ●●●) tuvo 3 zarpazos en 3 años y 14 en 10. La tundra (⚔️ ●○○) tuvo 9 en 3 años con la estrategia simple y 107 en 10 con la que caza siempre. Los topes de fauna (`faunaPlan`) no crecen con el área del mapa, y las fieras se reparten en 4 veces más superficie. Escalar el tope con el área, o hacer que las fieras ronden cerca de la colonia. Que `beastPressure` cuente también el riesgo de cazar presas peligrosas.
- **CA:** en el mapa real, con la estrategia simple y 5 años, los zarpazos siguen el orden del ⚔️ de la tarjeta en selva, bosque, tundra y desierto.
- ⏸ **Medido, sin cambiar (2026-12-18).** Tamaño real, 5 años, semilla 5, zarpazos (esquivados + heridas) con estrategia simple / adaptada: selva ⚔️3 3/3 (todos de ojoverde), bosque ⚔️1 0/0, tundra ⚔️1 10/29 (todos de garrón, en invierno), desierto ⚔️0 0/0, pradera seca ⚔️1 2/0, montaña ⚔️1 0/0. La venganza al cazar solo la hacen las fieras peligrosas (`HUNT_REVENGE_PCT`), no el lanudo, así que contar "el riesgo de cazar" en `beastPressure` no explica la tundra. La diferencia viene de la simulación: en la tundra la superficie no da nada en invierno y los colonos salen a cazar justo cuando están los garrones (tope 5 con `danger` 40); en la selva los ojoverdes (tope 3) rondan 25 % del tiempo en un mapa 4 veces más grande. Recomendación: (1) escalar los topes de fieras con el área (`faunaPlan(site, arrive, depth, area)`, `FAUNA_CAP` = 48 alcanza) y medir de nuevo; (2) en `beastPressure`, pesar las fieras de invierno por la falta de comida en la ladera (`forageYield[3] === 0`); (3) probar el orden con 3 semillas, porque con una sola los números de la selva son 2–3 zarpazos. No lo hice: cambia la partida en todos los biomas y pide recalibrar `lugar-aprieta` y el director de eventos.

### REV4-06 · "Se pudre rápido" siempre en la tarjeta · P1 · S
- En `evaluateSite` (`eval.ts`), el tope de 3 riesgos deja afuera "Se pudre rápido (X %)" en la selva, porque los recursos en 0 pesan más. En 10 años, en la selva se pudrieron 8946 de comida y quedaron 476. Darle a esa línea un peso mayor, o mostrar el pudrimiento como un séptimo aspecto (ícono con puntos).
- **CA:** las celdas de selva de los mundos 777 y 1 muestran "Se pudre rápido" en la tarjeta. Una prueba recorre 3 mundos y comprueba que todo lugar con `spoilAverage ≥ 30` lo dice.
- ✅ **Hecho (2026-12-18).** Riesgos por peso real: sequía 5, se pudre 4 (antes 2), recurso en 0 → 3. Prueba en `auditoria4.test.ts`: en 3 mundos (1, 777, 2026), todo lugar con pudrimiento medio ≥ 30 ‰ dice "Calor y humedad…" y todo lugar con sequía dice `TEXTO_SEQUIA`.

### REV4-07 · El mapa del mundo no cambia de tamaño al tocar · P1 · S
- La caja del mapa (`#w-map-box`) toma el alto que deja la tarjeta. Por eso el mapa mide 240×336 con la tarjeta de un lugar y 360×504 con la de una celda de mar (en 384 px), y cambia también al abrir la ficha de un clan. Fijar el reparto (por ejemplo, el mapa con un alto fijo y la tarjeta con desplazamiento propio) en `style.css` y `layoutWorld`.
- **CA:** tocar una sugerencia, una celda de tierra, una de mar y un clan deja el lienzo con el mismo tamaño y en la misma posición (±1 px), en 384×832 y en Pixel 7. En Pixel 7, la línea de la roca no queda tapada por "Fundar aquí".
- ✅ **Hecho (2026-12-18, interfaz).** `.w-side` tiene alto fijo (`height: 50dvh`, la tarjeta se desplaza sola) y la caja del mapa toma el resto; en apaisado sigue el reparto en columnas. Medido con toques reales: sugerencias 1–3, mar, centro, tierra, Menú → Mundo y la ficha de un clan dan el mismo lienzo, 244×341 en (70, 65) en 384×832 y en (84, 65) en Pixel 7. En Pixel 7 la línea de la roca se ve entera sobre "Fundar aquí". `revision-ui.mjs` sin objetivos ni textos chicos.

### REV4-08 · Textos de clima y eventos según el lugar · P1 · M
- "Se acerca el invierno" (`seasons.ts:160`) dice "los huertos de la superficie dan la mitad". Debe usar `farmSurfaceEvery[3]` del clima ("no dan nada" en la tundra, nada sobre el invierno donde no hiela).
- El Almacén (`lore-ui.ts`) no habla de "helada" donde el clima no hiela.
- Los eventos "Setas tras la lluvia", "Un otoño generoso" y "Helada negra" (`events-era1.ts`) necesitan una condición de clima: no salen en verano seco, en sequía ni donde el invierno es suave.
- **CA:** en un desierto con sequía y en una selva, 3 años sin pantalla no dan ninguna carta ni línea que hable de lluvia en verano ni de helada. En la tundra, la carta del invierno dice que la superficie no da nada en invierno.
- ◐ **Hecho en el núcleo (2026-12-18).** "Se acerca el invierno" sale de `forageYield[3]` y `farmSurfaceEvery[3]` (en la tundra, "no dan nada"), y "bajo tierra no se hiela" solo donde hiela. Eventos: Helada negra `{hiela:true}`, Setas tras la lluvia `{brota:true}`, Otoño generoso `{seco:false},{brota:true}` (condiciones nuevas en `conditions.ts`). "¡Crecida!" ya no habla de deshielo. Las cartas de huertos secos ya no dicen "bajo tierra" y solo nombran mercaderes si hay mundo. Falta el Almacén (`lore-ui.ts`, interfaz) y una prueba de 3 años que busque "lluvia" o "helada" en todas las líneas.

### REV4-09 · Sugerencias más variadas y "tranquilo" sin belicosos al lado · P2 · S
- En 30 mundos, "Lugar tranquilo" y "Riqueza en la roca" tienen siempre 💧 3, y "Desafío" fue una montaña o tundra helada en 26 casos (nunca desierto ni selva). En `suggestSites`, que el desafío alterne según la semilla entre frío, seco y salvaje, y que "tranquilo" reste puntos por un clan belicoso a menos de 6 días (mundo 777: Vega Quieta, con Gredadura a 3 días).
- **CA:** en 30 mundos, el desafío es seco en al menos 5 y salvaje en al menos 5, y ningún "tranquilo" tiene un clan belicoso a menos de 6 días.
- ✅ **Hecho (2026-12-18).** `suggestSites` (`eval.ts`, cambio mínimo): el desafío elige según la semilla entre frío (la fórmula de antes), seco (`rainfall < 25`) y salvaje (⚔️ alto, sin frío); "tranquilo" descarta celdas con un clan belicoso a menos de 6 días. En 30 mundos: seco 8, salvaje 12, frío 12, tranquilos junto a belicosos 0 (antes 3). Prueba en `src/core/world/sugerencias.test.ts`. Lo de 💧 3 en tranquilo y rico no se tocó.

### REV4-10 · "Ningún clan cerca" con el mismo radio que las visitas · P2 · S
- La tarjeta dice "Ningún clan cerca: pocas visitas y pocos migrantes" con un radio de 6 (`eval.ts`), pero las visitas llegan desde 12 (`VISIT_RANGE`). La tundra "sin clanes" tuvo 32 visitas y 6 migrantes en 10 años. La selva, "con clan cerca", tuvo 41 y 6. Usar el mismo radio, o hacer que la probabilidad de visita baje con la distancia.
- **CA:** en 10 años sin pantalla, un lugar con "Ningún clan cerca" tiene a lo sumo la mitad de visitas que uno con "vive cerca".
- ✅ **Hecho (2026-12-18).** `TEXTO_SOLO` = "Ningún clan cerca: no llegarán visitas", y sale solo si no hay ningún clan a `VISIT_RANGE` (12, ahora exportado de `eval.ts` y usado también por `world/index.ts`). Como las visitas exigen `d ≤ VISIT_RANGE`, la frase es exacta. Prueba en `auditoria4.test.ts` (3 mundos).

### REV4-11 · Los visitantes se ven en la ladera · P2 · M
- La carta dice "acampan en la ladera", pero en el mapa local no aparece nada. Dibujar una tienda y 1 a 4 figuras junto al campamento mientras dura la visita. Tocarlas abre la carta de la visita.
- **CA:** con comerciantes de visita, en la superficie se ven su tienda y sus figuras, y desaparecen el día que se van.
- ✅ **Hecho (2026-12-18, interfaz).** `SlowInfo.visitors` (`VisitorCamp` en `protocol.ts`): el worker elige una casilla libre de la superficie a 7 del centro, del lado del clan, y hasta 4 casillas para las figuras; el lugar queda fijo mientras dura la visita y se borra cuando el módulo del mundo la despide. `render.ts` dibuja la tienda (triángulo con borde y banderín; naranja comerciantes, azul viajeros) y enanos de otro clan con un banderín sobre la cabeza; de lejos, solo la tienda. Tocar la tienda o una figura abre la carta de la visita, o el clan en Menú → Mundo si ya se respondió. Visto en Pixel 7 con una partida importada (viajeros de Pizarravieja). Arreglo de paso: el click que el navegador manda después de un toque en el mapa caía en la carta recién abierta y elegía una opción sola; ahora se descartan los clicks fuera del mapa durante 400 ms después de un toque.

### REV4-12 · Resumen del fin de capítulo y encargos con la colonia muerta · P2 · S
- "Fin de un capítulo" dice "3 murieron de hambre" cuando murieron los 7 del desierto. Y la crónica cierra con "Encargo cumplido: Un huerto por boca" porque ya no quedan bocas. El resumen debe contar todas las muertes de la partida, y los encargos no se cumplen con 0 vivos.
- **CA:** en el desierto con las órdenes de la carta de llegada, "Fin de un capítulo" dice "7 murieron de hambre" y no aparece ningún encargo cumplido después de la última muerte.
- ◐ **Núcleo hecho (2026-12-18).** Con 0 vivos no corren los sistemas "eventos-encargos" ni "eventos-director" (`events/index.ts`). Prueba en `auditoria4.test.ts`: sin la guarda, una colonia muerta recibía "Pájaros de paso", "Pasos en la ladera"…; con ella, nada. El recuento de muertes de la carta es de la interfaz (`grave-ui.ts`).
- ◐ **Hecho en la interfaz (2026-12-18).** `chapterSummary` (`grave-ui.ts`): las causas salen de la lista de difuntos de toda la partida (consulta "graves"; antes, de las 8 líneas del registro), con "N más por otras causas" si hay más de 3, y la crónica oculta "Encargo/Hito cumplido" posteriores a la última muerte. Con 0 vivos no se muestra el aviso de encargo cumplido. Prueba en `src/client/chapter.test.ts`. **Falta en el núcleo:** que `goals.ts` no cumpla encargos con 0 vivos (hoy "Un huerto por boca" se cumple con 0 bocas; basta con salir de la revisión de metas si no queda nadie vivo).

## Auditoría fase 5

Tareas de `docs/revisiones/fase-5-auditoria.md` (2026-12-18). Las medidas y los scripts están en `/tmp/claude-0/s/548215010341/scratchpad/aud5/`. No hay P0.

### AUD5-01 · El saber y la era viajan a la pantalla solo cuando cambian · P1 · M
- Hoy `addSaberEra` (`worker.ts`) recalcula `saber.views()`, `eras.view()` y dos `JSON.stringify` en cada foto lenta (2 por segundo). Con 500 N0 + 10 000 N1 son 3,5–8 ms por foto en escritorio, entre el 18 y el 41 % del costo de la simulación con ⏩. Agregar un contador `version` al saber (sube en `run`, `command`, `lose`, `regain` y `complete`) y otro a las eras. El worker arma los datos solo si cambió el contador. Los candidatos de las líneas se calculan solo al pedirlos (consulta `candidates`).
- **CA:** con `perf5.ts` (500 N0 + 10 000 N1), el costo medio de la foto lenta por el saber y la era baja a menos de 0,3 ms en los segundos sin cambios. El panel sigue mostrando el avance del día. La huella de la partida no cambia.
- ✅ **Hecho (2026-12-18).** `version` en el saber y en las eras; `SaberEraFeed` (`src/client/saber-data.ts`) arma los datos solo si cambió; candidatos al pedirlos. Foto sin cambios: 0,006 ms de media (500 N0 + 10 000 N1). La huella no cambia (prueba en `saber-data.test.ts`). Ver "Auditoría fase 5 en el saber y las eras" en `docs/decisiones.md`.

### AUD5-02 · `CLAUDE.md` con la estructura de la fase 5 · P1 · S
- Hacer commit del cambio en curso (`saber/`, `eras/`, `saber-ui.ts`, `eras-ui.ts`) y agregar `saber-bridge.ts` (provisional, ver AUD5-04), `saber-fixtures.ts`, `testing/eras.ts` (`playEras`), `saber/testkit.ts` y `strategyInquiries`. Agregar la regla: "un bloque nuevo en `saveHooks` no obliga a subir `SAVE_VERSION`; si cambia el formato de un bloque, sube su `FORMAT`".
- **CA:** cada archivo nuevo de la fase 5 aparece en Estructura con una línea.
- ✅ **Hecho (2026-12-18).** Estructura de `CLAUDE.md` con `saber-data.ts`, `saber-fixtures.ts`, `testing/eras.ts`, `saber/testkit.ts`, `strategyInquiries`, `foodCeiling`, `content/asentamiento.ts` y la regla de los bloques (`FORMAT` por bloque). Falta el commit (lo hace el coordinador).

### AUD5-03 · `autoTeach` sin recorridos vacíos · P2 · S
- En `saber/index.ts`, cortar `visit` cuando no quedan maestros libres (suma de `freeN` en 0) y saltar a las personas para quienes ningún descubrimiento tiene maestro. No hace falta repartir la pasada en tajadas.
- **CA:** en `perf-fases.ts`, la pasada diaria con 500 N0 + 10 000 N1 baja de ~3,4 ms a ≤ 1,5 ms de media (sin contar los dos primeros días). Las pruebas de huella y de guardar y seguir siguen iguales.
- ✅ **Hecho (2026-12-18), más allá del CA.** Primero el corte de `autoTeach` (pasada diaria de ~3,4 a 1,34 ms de media en `perf-fases.ts`, misma huella); después, por el bench del teléfono, la pasada va en 24 tajadas con el estado de la vuelta en el bloque (formato 2): peor llamada sin ruido 0,32 ms con 10 000 N1 y 0,27 ms con 50 000 N1 (antes 1,4 y 3,3 ms). Guardar entre tajadas y seguir = no guardar (prueba). Ver "Auditoría fase 5 en el saber y las eras" en `docs/decisiones.md`.

### AUD5-04 · Imports directos en lugar de `saber-bridge.ts` · P2 · S
- El worker importa `saberOf` y `erasOf`. Borrar `saber-bridge.ts` y `agentResolver` (que traduce ids por nombre), usar `id` (colono) y `person` de las vistas y quitar los `as unknown as Command`. Marcar como superado el punto 9 de "Interfaz de la fase 5" en `docs/decisiones.md`.
- **CA:** `saber-bridge.ts` ya no existe y `import.meta.glob` no aparece en `src/client`. `npm test` y `npm run build` pasan. En Pixel 7, la ficha de un portador, la orden de enseñar y la de asignar siguen funcionando.
- ◐ **Hecho en el código (2026-12-18).** `saber-bridge.ts` borrado; sin `import.meta.glob` en `src/client`; sin `agentResolver` ni casts. `npm test` y `npm run build` pasan. **Falta:** comprobar en Pixel 7 con Playwright la ficha de un portador, enseñar y asignar.

### AUD5-05 · Una sola fuente para candidatos y saberes de la ficha · P2 · M
- La consulta `candidates` la responde el núcleo, con todos los adultos N0 libres ordenados por `speedOf`, con `noteOf` y `etaDays`. Borrar `rankCandidates`, `DOMINIO_OFICIO`, `mergeCandidates` y `Candidate.chance`. Dejar una sola lista de saberes para la ficha (`personSaberesOf` del worker) y borrar `personSaberes` de `saber-ui.ts`.
- **CA:** en las líneas Humo que guarda, Corral, Acequia, Brasa dormida y Galería apuntalada, la lista completa usa el oficio del descubrimiento (cocina, combate, construcción, cocina y minería). Los días de cada candidato coinciden con los de las tarjetas de sugeridos. Hay una prueba que lo comprueba.
- ✅ **Hecho (2026-12-18).** `candidates` en el núcleo (todos los adultos N0, libres primero, por `speedOf`, con `noteOf` y `etaDays`); `personSaberesOf` en el worker. Prueba en `saber.test.ts` con las cinco líneas.

### AUD5-06 · Textos del saber que dicen lo que pasa · P2 · S
- Quitar (o no mostrar) `risk` de Barro cocido y Horno de barro mientras indagar no tenga riesgo. Reescribir los textos de Rito de la última piedra y Ronda de los mayores para que digan su efecto real (suman al medidor de instituciones), o darles efecto: `ritos` baja el estrés del duelo y `consejo` acorta las peleas.
- **CA:** ningún texto de `content/saber.ts` promete un efecto que no tenga una prueba. `saber.test.ts` lista las claves con efecto y las que solo cuentan para el medidor.
- ✅ **Hecho (2026-12-18).** Sin `risk` en barro y horno; `ritos` quita el duelo colectivo por una muerte lejana y `consejo` deja la mitad de rencor en una discusión (pruebas); muescas y lunas dicen que cuentan para instituciones. `saber.test.ts` lista las claves con efecto y las de solo medidor.

### AUD5-07 · El director sabe en qué era está · P2 · M
- `director.ts` y `goals.ts` toman la era de `erasOf(sim)?.current()` en vez de `ERA = 1`. Etiquetar como `[1, 2]` los eventos y encargos de la era 1 que siguen teniendo sentido en el Asentamiento. Sacar `hito_excedente` y `hito_hogar_fijo` de la categoría "era" y quitar el comentario de "salida". Registrar en `docs/decisiones.md` que el contenido propio del Asentamiento llega con la fase 7 (Sociedad).
- **CA:** prueba que fuerza el cambio de era y comprueba que el director sigue sacando cartas, que ningún hito de la Piedra Viva queda como "de la era" y que los nuevos se filtran con la era 2.
- ✅ **Hecho (2026-12-18).** `ctx.eraNum()`; plantillas, encargos e hitos por era; sin hitos de "era"; `era_transicion` la usa "Dos caminos"; `content/asentamiento.ts` (6 eventos, 2 encargos y 4 hitos de la era 2). Prueba en `eras.test.ts`.

### AUD5-08 · Crisis de la transición más variadas · P2 · S
- En `fireCrisis`, bajar el sesgo por etapa (+40) a +15, o elegir solo entre las dos crisis de la etapa, por gravedad. Medir con `playEras` en el desierto, la tundra y la selva.
- **CA:** en 6 partidas (3 lugares × 2 semillas) salen al menos 4 crisis distintas en la primera etapa o en la segunda. Hoy, en 3 semillas del lugar de prueba, la secuencia siempre es fuego, propiedad y viejos.
- ✅ **Hecho (2026-12-18).** Sorteo con peso por gravedad (+10 a la etapa). En 8 partidas (4 lugares × 2 semillas): 4 crisis distintas en las dos primeras etapas (antes siempre fuego → propiedad → viejos). Ver "Auditoría fase 5 en el saber y las eras" en `docs/decisiones.md`.

### AUD5-09 · Sin claves de `unlocks` huérfanas · P3 · S
- `recolectar`, `relatos` y `cuerda` no los consulta nadie: dejar `unlocks: []` o anotar que son solo de datos. Anotar que `conteo`, `ritos`, `consejo` y `calendario` solo cuentan para el medidor de instituciones.
- **CA:** prueba en `saber.test.ts` que falla si una clave de `unlocks` no aparece en ningún sistema ni en `INSTITUTION_KEYS`.
- ✅ **Hecho (2026-12-18).** `recoleccion`, `relato` y `trenzado` con `unlocks: []`; prueba que falla con una clave huérfana.

### AUD5-10 · La demostración del saber fuera del bundle · P3 · S
- `main.ts` carga `saber-fixtures.ts` con `import()` solo si la URL tiene `?demo=saber`. Corregir los comentarios que dicen "mientras el núcleo no existe".
- **CA:** después de `npm run build`, `main-*.js` no contiene "Brasaroja". `?demo=saber` sigue mostrando los datos de ejemplo.
- ✅ **Hecho (2026-12-18).** `import()` de `saber-fixtures.ts` solo con `?demo=saber`; "Brasaroja" solo en el trozo `saber-fixtures-*.js`.

### AUD5-11 · Limpieza de código muerto de la fase 5 · P3 · S
- Borrar `eraView(sim)` e `InstalledEras` (`eras/index.ts`), `void pe;` (`saber/index.ts`) y el respaldo `installSaber` de `testing/eras.ts`. Usar `DEATH_CAUSES.indexOf("vejez")` en `eras/index.ts` en lugar de `OLD_AGE_CAUSE = 4`. Usar el id de colono en `killCarriers` (`eras.slow.test.ts`). Actualizar los comentarios "se escriben en paralelo".
- **CA:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` no da ningún aviso nuevo y la búsqueda de cada símbolo borrado no encuentra nada. Las pruebas siguen en verde.
- ✅ **Hecho (2026-12-18).** Borrados los símbolos; `tsc --noUnusedLocals --noUnusedParameters` solo da el aviso viejo de `world-ui.ts:231`.

### AUD5-12 · Bloque de eras de otro formato · P3 · S
- `ErasState.deserialize` lanza un error con otro `ERAS_FORMAT`, y la partida no carga. El comentario dice que debería empezar de cero. Hacer lo que dice el comentario: un estado nuevo y, si se puede, conservar `era` y `history`.
- **CA:** una partida con el bloque `eras` en `f: 0` carga, sigue y su era vuelve a medirse desde ese día. Hay una prueba.
- ✅ **Hecho (2026-12-18).** Otro formato: estado nuevo en la era guardada con su historial; prueba en `eras.test.ts`.

### AUD5-13 · Un aviso por descubrimiento · P3 · S
- Si hay una carta del núcleo con `source` `saber:…`, la pantalla no muestra la tostada "La colonia aprendió…" ni "Se perdió…".
- **CA:** con Playwright, un descubrimiento muestra la carta y un solo sonido, sin tostada. Una línea nueva sigue mostrando su tostada.
- ◐ **Hecho en el código (2026-12-18).** Sin tostada ni sonido de la pantalla si hay carta `saber:` o `saber:perdido:`. **Falta:** la comprobación con Playwright.

### AUD5-14 · Una línea no queda huérfana · P3 · S
- En `runLines`, si la chispa murió y nadie indaga, se elige otra chispa (`pickSpark`) o se cierra la línea para que se abra otra.
- **CA:** prueba que mata a la chispa de una línea sin asignar: a los 2 días la línea avanza con otra chispa o fue reemplazada. La huella es determinista.
- ✅ **Hecho (2026-12-18).** La línea sin chispa vuelve a sortearla en la vuelta siguiente o se cierra; prueba determinista en `saber.test.ts`.

### AUD5-15 · Documentos de la fase 5 al día · P3 · S
- En `docs/decisiones.md`, poner los costos medidos del saber (después de AUD5-01 y AUD5-03) y marcar como superado el puente con `import.meta.glob`. Borrar `.rev5-play.ts` de la raíz antes del commit de cierre (o agregar `.rev*` a `.gitignore`).
- **CA:** las cifras de la decisión coinciden con `perf-fases.ts`, y `git status` está limpio después del cierre.
- ✅ **Hecho (2026-12-18).** Costos en `docs/decisiones.md` ("Auditoría fase 5 en el saber y las eras") y el punto 9 de "Interfaz de la fase 5" marcado como superado. `.rev*` y `.aud*` en `.gitignore` (no se borró `.rev5-play.ts`).

## Revisión fase 5

Tareas de `docs/revisiones/fase-5-jugabilidad.md` (2026-12-18, commit `45f18c8`). Las capturas y las partidas están en `/tmp/claude-0/s/548215010341/scratchpad/rev5/`. 1 P0.

### REV5-01 · El indicador de era y Saber al abrir una partida · P0 · S
- En `main.ts`, el mensaje `loaded` llama a `resetSaberEra()` **después** de que llegó la foto con `saber` y `era` (el worker la manda en `start`). El worker no vuelve a mandarla mientras la vista no cambie, así que el indicador y el botón quedan ocultos: en pausa, siempre; corriendo, hasta que cambie un medidor (7–12 s a 4× al recargar, más de 5 min a 1× tras importar). Resetear antes de cargar (al mandar `load`), o que el worker reenvíe el saber y la era después de `loaded`, o pedirlos con una consulta al recibir `loaded`.
- **CA:** con Playwright en Pixel 7: (a) recargar la app con una partida guardada muestra el indicador de era y el botón Saber en menos de 1 s, **en pausa**; (b) importar una partida hace lo mismo; (c) una prueba del cliente simula el orden foto → `loaded` y comprueba que los datos siguen.
- ✅ **Hecho (2026-12-18).** `SaberEraLoadGate` (`src/client/load-gate.ts`): al pedir la carga se guarda lo que llega del saber y la era, y con `loaded` se reinicia la pantalla y se aplica lo de la partida nueva. Playwright (Pixel 7 y 384×832): al importar, el indicador y Saber a los 16–32 ms del aviso; al recargar, a ~0,5 s, en pausa, y siguen tras 3 s en pausa (`rev5fix/rev01.txt`). Prueba en `load-gate.test.ts`.

### REV5-02 · El ritmo de la primera transición en el mapa real · P1 · M
- En el mapa del juego (7 fundadores, lugar sugerido 1), la era cambia en el año 3,8–4,0 en 2 de 5 partidas, y en 3 de 5 no cambia en 6 años, porque la población queda entre 45 y 57 de 60 (meta: 16 enanos y 2 nacidos). La decisión midió 2,6 años con el mapa chico y 10 colonos. Opciones: bajar `poblacion` a ~12 o `nacidos` a 1 en `ERAS_DEF[0].metas`, pesar menos los nacidos, o que los migrantes cuenten. Medir con `playEras` y `REAL_SITE` en el lugar sugerido de 3 mundos y con 3 semillas, y corregir el ritmo en `docs/decisiones.md`. Revisar también que ⏩ no se detenga con cartas buenas o neutras sin opciones (hoy avanza ~3 días por minuto real).
- **CA:** con `REAL_SITE` y el lugar sugerido 1 de los mundos 777, 1 y 2026, la estrategia que indaga cambia de era entre los años 2 y 3,5 en al menos 4 de 6 partidas, y la descuidada no llega en 5 años. El tiempo real a ⏩ queda anotado en la decisión.
- ◐ **Lado pantalla hecho (2026-12-18).** ⏩ ya no se detiene en cartas buenas o neutras sin opciones (sí en las que piden decisión, las malas, las amenazas y las que pausan con "pausar en todo"): `fastForwardCheck` en `worker.ts` usa `cardPauses`. En una partida nueva a ⏩ (384×832, 19 días) todas las cartas que lo detuvieron tenían opciones o eran malas. **Falta (núcleo):** el ritmo de la primera transición.
- ✅ **Núcleo hecho (2026-12-18).** Población de la Piedra Viva 10 enanos y 1 nacido; especialista = cualquier oficio que no da comida con nivel ≥ 5; la estrategia que indaga arma hogueras según las razones y elige las crisis por `optionEffects`. Mapa real (mundos 777, 1, 2026 × semillas 1, 2): Asentamiento en los años 2,18–2,42 en 6 de 6; la descuidada no llega en 5 años. Ver "Revisión fase 5, el núcleo" en `docs/decisiones.md`.

### REV5-03 · Las razones del medidor muestran lo que falta · P1 · S
- `measureMeters` (`eras/meters.ts`) descarta las partes que valen 0, y ninguna parte dice su máximo. Mostrar todas las partes con su máximo y lo que falta: "nacidos en la colonia (0 de 2) 0 / 30", "años con excedente (1 de 3) 12 / 35", "enanos (11 de 16) 34 / 50". En la pantalla, las partes incompletas van primero y en otro estilo (por ejemplo, "→ falta").
- **CA:** prueba en `eras.test.ts`: con 0 nacidos, las razones de Población incluyen "nacidos" con valor 0 y máximo 30. En Pixel 7, al tocar un medidor que no pasa el umbral, la primera línea es la parte que más puntos puede sumar.
- ◐ **Pantalla hecha (2026-12-18).** Partes incompletas primero (la que más puede sumar arriba), con "→", borde ámbar, "valor / máximo" y "falta N"; el recuadro de la fase dice qué falta por medidor ("Población falta 12 → 0 nacidos en la colonia: hasta +30"). Lee `max` de cada razón si llega; sin él, una parte en 0 cuenta como incompleta. Captura `rev5fix/pixel7-era-0-poblacion.png` (con datos de ejemplo). **Falta (núcleo):** que `measureMeters` mande las partes en 0 y su `max`.
- ✅ **Núcleo hecho (2026-12-18).** Todas las partes que se llenan van aunque valgan 0, con `max` y "(hay de meta)" en la etiqueta. Prueba en `eras.test.ts`.

### REV5-04 · El aviso de "Solo X sabe" sin falsas alarmas · P1 · S
- `warnLast` (`saber/index.ts`) avisa justo después de cada descubrimiento (el descubridor es el único portador) y da como causa "Murieron o se fueron los demás que sabían…". En 9 partidas de 6 años salió 6 a 9 veces por partida, con pausa, y nunca se perdió un saber por muerte. Avisar solo si (a) el saber **tuvo** 2 o más portadores y quedó 1, o (b) el único portador tiene 60 o más años o está herido grave, sin aprendiz o con un aprendiz por debajo del 50 %. La causa debe decir lo que pasó ("Murió Olaf, el otro que lo sabía" o "Selma tiene 61 años y nadie lo aprende todavía").
- **CA:** en 3 partidas sin pantalla de 3 años (mapa real), ninguna carta `saber:peligro:` sale en los 3 días siguientes a un descubrimiento, y ninguna dice "murieron" sin una muerte de un portador en los 30 días anteriores. Una prueba que mata al segundo portador sí produce la carta.
- ◐ **Núcleo hecho (2026-12-18).** Avisa solo si tuvo ≥ 2 portadores y quedó 1 (causa con el muerto de los últimos 30 días) o si el único es viejo sin aprendiz al 50 %. Pruebas en `saber.test.ts` (un descubrimiento nuevo no avisa; matar a los demás portadores sí, con su causa). Falta: las 3 partidas de 3 años del CA.

### REV5-05 · Lo que hace una línea sin nadie · P1 · S
- El panel dice "Sin nadie, la línea no avanza" y marca "· detenida", pero la línea avanza despacio (quien tuvo la idea, en sus ratos libres). En Pixel 7: 27 % "detenida" al día 14. Cambiar a "· despacio (~N días)" con la estimación sin asignado, y la ayuda a "Sin nadie, avanza despacio. Quien indaga la saca en ~N días y deja otros trabajos". En la lista de candidatos, "Nadie" dice "Avanza despacio".
- **CA:** en `saber-ui.test.ts`, una línea sin asignado y con avance > 0 no muestra "detenida". Con Playwright, el texto de la ayuda coincide con lo que pasa: tras 5 días sin asignado, el % subió.
- ✅ **Hecho (2026-12-18).** "· despacio" (con "~N días" si el núcleo manda `idleEtaDays`), ayuda y "Nadie" nuevos; prueba en `saber-ui.test.ts`. En la partida a ⏩ del día 19, las líneas sin nadie estaban en 43 % y 56 % · despacio.
- ✅ **Núcleo (2026-12-18):** `LineaView.idleEtaDays` y `slowBy`, con prueba de que la línea avanza a ese ritmo.

### REV5-06 · Pistas del Saber y de la era · P1 · S
- No hay pista ni entrada en la Guía para el Saber, las líneas de indagación ni el indicador de era. Agregar a `src/content/hints.ts`: (a) "Tus enanos tienen ideas. En 💭 Saber, elige quién indaga cada una: la saca antes y deja otros trabajos", con el ancla en el botón Saber y el momento "primera línea"; (b) "Lo que sabe un solo enano se pierde si muere. Pídele que lo enseñe", con el primer saber en peligro; (c) "La colonia pasa de era cuando sus cinco medidores llegan al umbral. Tócalo para ver qué falta", con el ancla en el indicador cuando llegan 3/5 (o el día 10).
- **CA:** con Playwright en 384×832, en una partida nueva a 4×, la pista (a) sale el día de la primera línea, apunta al botón Saber y no tapa la carta de llegada. Las tres aparecen en Menú → Guía.
- ✅ **Hecho (2026-12-18).** Tres pistas (tema "saber") y tres entradas fijas en la Guía. En 384×832 a ⏩, la pista (a) salió apuntando a Saber sin ninguna carta abierta (día 10: la regla de 40 s entre pistas la demoró) y la (c), al indicador el día 18 (`rev5fix/n384-pista-saber.png`). Las ideas sin nadie entraron a Pendientes el día 15.

### REV5-07 · Las crisis muestran lo que pesan · P1 · S
- Debajo de cada opción de una crisis de la era, una línea corta con su efecto sobre los medidores y los días ("🔥 −10 energía · 15 días"), sacada de `MODIFICADORES`. Si la opción dejaría un medidor bajo el umbral, se marca ("⚠ la energía quedaría en 53/60"). En el recuadro de la transición, cuando algún medidor está bajo el umbral: "⚠ Energía bajo el umbral: N días para recuperarla", con la cuenta de `flaquea`.
- **CA:** con `demoEra(1)` y una partida en transición, cada opción de las 6 crisis muestra su efecto. Al flaquear, el panel y Pendientes dicen los días que quedan. Prueba de `eras-ui.test.ts` con el texto.
- ✅ **Hecho (2026-12-18).** `crisis-notes.ts` → `UICard.optionNotes` (efecto agrupado por decisión y aviso de umbral); "Energía bajo el umbral: N días para recuperarlo" en el recuadro y en Pendientes (rango 4), con `weakDaysLeft` del núcleo si llega o la cuenta de la pantalla. `demoCrisis(0..5)`: las 6 crisis con su efecto (`rev5fix/demo.txt`, `*-crisis-1.png`, `*-era-1-flaquea.png`). Pruebas en `saber-ui.test.ts` y `pending-hints.test.ts`.
- ✅ **Núcleo (2026-12-18):** `EraView.weakDaysLeft` y `under` (prueba en `eras.test.ts`); `EventCard.optionEffects` con los efectos por opción (compatible con `crisis-notes.ts`, que sale de la misma tabla). La carta "El cambio flaquea" dice los mismos días que `weakDaysLeft`.

### REV5-08 · Ideas para todo el camino hasta la transición · P1 · M
- Con la estrategia que indaga, no quedan líneas desde el día 80–280 (año 1,3–4,7), y la transición llega en el año 3,8 o más. Opciones: frenar el ritmo de descubrimientos del Asentamiento (más `cost`, condiciones `when` más exigentes), sumar descubrimientos de la Piedra Viva y del Asentamiento que no sean clave, o abrir líneas de "perfeccionar" (un saber ya sabido sube un nivel). La meta es que siempre haya 2 o más líneas hasta que empiece la transición.
- **CA:** en 3 partidas sin pantalla del mapa real con la estrategia que indaga, hay al menos 2 líneas abiertas el 80 % de los días hasta la transición, y el medidor de conocimiento no pasa el umbral antes del año 1,5.
- ✅ **Hecho (2026-12-18).** Costos del Asentamiento al doble y chispa al 35 % (mínimo 20). Mapa real con la estrategia que indaga: ≥ 2 líneas el 98–100 % de los días hasta la transición; conocimiento sobre el umbral en el año 1,62–1,80. Sin órdenes, primer descubrimiento entre los días 30 y 45.

### REV5-09 · Las crisis cambian algo en la colonia · P2 · M
- Las opciones de las crisis solo ponen banderas que mueven los medidores y el ánimo, y los resultados prometen cosas que no pasan ("Se apagan las hogueras pequeñas"). Darles un efecto que se vea: "Todos a juntar combustible", la prioridad de recolección alta por 5 días; "Una sola hoguera", apagar las demás; "Que los jóvenes vuelvan a cazar", la caza siempre por 10 días; "Separar los dormideros", marcar una sala para excavar. O reescribir los resultados. Pasar por la auditoría.
- **CA:** para cada opción, una prueba comprueba el efecto en el mundo, o el texto del resultado ya no lo promete.
- ✅ **Hecho (2026-12-18).** Volver a cazar trae comida; las decisiones de la enseñanza cambian `teachRate` mientras dura la bandera (+50 %, +30 %, −25 %, +10 con maestro viejo); los resultados que prometían cosas que no pasan se reescribieron.

### REV5-10 · Retroceso en una sola carta · P2 · S
- Al retroceder salen 5 cartas "Se perdió: …" y "La colonia retrocede", todas con pausa y en el mismo tick, y después la carta de la caída. Juntar las pérdidas forzadas en la carta del retroceso (o del fracaso), que ya las nombra, y no mandar cartas `saber:perdido:` cuando la pérdida es parte de un retroceso o de un fracaso. Lo mismo para el fracaso (hoy son 2 cartas).
- **CA:** en la partida con hambruna (mundo 777, semilla 2), el retroceso produce una carta que pausa más la carta especial de la caída. Los saberes perdidos se listan en ella y en la crónica.
- ✅ **Núcleo hecho (2026-12-18).** Las pérdidas forzadas no sacan carta (las nombra la del retroceso o el fracaso). Prueba en `saber.test.ts`.

### REV5-11 · Una sola escala de chance en "¿Quién indaga?" · P2 · S
- Los sugeridos dicen "curiosa, Medicina 2: puede · ~6 días" y el resto, "Medicina 2 · ●○○ poca", sin días. Usar el mismo formato para todos: puntos más palabra (●●● buena, ●●○ regular, ●○○ poca) y "~N días". "Puede" y "le cuesta" no dicen nada sin la escala. (AUD5-05 ya unificó los datos en el núcleo.)
- **CA:** en 384×832, todas las filas de la lista tienen puntos, palabra y días. Prueba en `saber-ui.test.ts`.
- ✅ **Hecho (2026-12-18).** `chanceNote` pasa el veredicto a ●●● buena / ●●○ regular / ●○○ poca / ○○○ le falta oficio en todas las filas; prueba en `saber-ui.test.ts` y captura `rev5fix/n384-quien.png`.

### REV5-12 · Pérdidas forzadas con texto justo · P2 · S
- La carta dice "En el desorden de estos días y nadie más aprendió X" de saberes que sabían 14 enanos. Cambiar a "Con el cambio fallido, el clan dejó de practicar X y se olvidó" (fracaso) y "Con la caída, el clan dejó de practicar X" (retroceso). Decir cuántos lo sabían y que vuelve como línea a mitad de esfuerzo. En el fracaso, decir cuál se perderá antes de que pase: el aviso "El cambio flaquea" nombra lo que se olvidaría.
- **CA:** prueba de texto en `eras.test.ts`. Con Playwright, la carta "El cambio flaquea" nombra el saber que se perdería, y si fracasa se pierde ese mismo saber.
- ◐ **Núcleo hecho (2026-12-18).** "Con el cambio fallido / Con la caída, el clan dejó de practicar X y se olvidó: vuelve como idea, a mitad de esfuerzo." Prueba en `eras.test.ts`. Falta: que "El cambio flaquea" nombre lo que se perdería.

### REV5-13 · La carta "Una nueva era" dice qué cambia · P2 · S
- Agregar 2 o 3 líneas: "Ahora las metas son más altas (umbral 75)", "Si un medidor cae bajo 30 mucho tiempo, la colonia retrocede" y lo nuevo que trae la era (encargos, eventos). Con legado normal, no mostrar "◇ Legado" junto a "(sin legado especial)": poner "Un cambio con costos, sin heridas hondas" como texto del legado y sacar la línea del historial.
- **CA:** captura en 384×832 de la carta con legado normal y con Edad Dorada: dice qué cambia y no se contradice.
- ✅ **Hecho (2026-12-18).** Lo nuevo de la era, el umbral, el piso y el retroceso, y si es la última era jugable; el legado normal es su texto, sin "◇ Legado" ni "(sin legado especial)". Capturas `rev5fix/n384-momento-normal.png` y `n384-momento-dorada.png`.

### REV5-14 · Pendientes sin ruido de la era y del saber · P2 · S
- Al día 3, "💭 3 ideas sin nadie que las indague" queda primero en Pendientes, encima del encargo y de "marca qué excavar". La crisis de la transición queda en Pendientes durante toda la etapa (10 días), aunque ya se respondió. Opciones: las líneas sin nadie solo desde el día 10 o si llevan 5 días sin nadie, y la crisis solo mientras su carta está sin responder (después basta el indicador "→ N d").
- **CA:** en una partida nueva, Pendientes no muestra ideas sin nadie antes del día 10. Con una crisis ya respondida, Pendientes no la muestra. Prueba en `pending-hints.test.ts`.
- ✅ **Hecho (2026-12-18).** Ideas sin nadie desde el día 10; la era no repite la crisis (su carta ya está mientras no se responde). Pruebas en `pending-hints.test.ts`.

### REV5-15 · "¿Por qué?" de "La era se sostuvo" · P3 · S
- Responde "Algún medidor de la colonia lleva días bajo el piso de su era", que es la causa del problema. Cambiar a "Todos los medidores pasaron 5 días sobre el piso" y nombrar el que se recuperó.
- **CA:** prueba de texto en `eras.test.ts`.
- ✅ **Hecho (2026-12-18).** "Todos los medidores pasaron N días seguidos sobre el piso de la era." Prueba en `eras.test.ts`.

### REV5-16 · Textos repetidos y nombres que chocan · P3 · S
- "Crisis: Primera crisis: el fuego no alcanza" (Pendientes) y "Etapa 1 de 3: Primera crisis: el fuego no alcanza" (panel): quitar uno de los dos prefijos. En el menú, "⭐ Camino de la era" abre los hitos y se confunde con el panel de la era: renombrarlo a "⭐ Hitos".
- **CA:** captura del panel en transición y del menú, sin prefijos repetidos y con "Hitos".
- ✅ **Hecho (2026-12-18).** El panel y el aviso de etapa muestran solo "Primera crisis: …"; la era ya no pone "Crisis: …" en Pendientes; menú "⭐ Hitos". Capturas `rev5fix/n384-era-1-flaquea.png` y `n384-menu.png`.

- [ ] PERF-50K: con 500 N0 + 50k N1 el sistema n1-trabajo da un tick de 6,5 ms en el teléfono (bench 2026-12-18). Repartir en tajadas si la escala de 50k pasa a ser meta.

## Auditoría fase 6

Tareas de `docs/revisiones/fase-6-auditoria.md` (2026-12-18, commit `46e887f`). Las medidas y los scripts están en `/tmp/claude-0/s/548215010341/scratchpad/aud6/`. No hay P0.

### AUD6-01 · La compactación de la crónica no depende de cuándo se guardó · P1 · S
- `HechoStore.nextCheck` (`cronica/store.ts`) no se guarda. Al cargar vuelve a 0 y, si hay más de 4000 hechos menores de menos de 5 años, la partida cargada compacta en otro momento que la que no se guardó, y el bloque `cronica` diverge (`nextcheck.ts`). Guardarlo en `StoreBlob` como campo opcional (`nc`; si falta, 0), o derivar el umbral de algo que ya se guarda. Sin subir `STORE_FORMAT`.
- **CA:** prueba en `cronica.test.ts`: un registro con 1400 hechos menores por año durante 20 años, guardado y cargado en los hechos 5200, 6100 y 7300, termina con un `toBlob()` igual al de no guardar. Las pruebas de huella siguen en verde.
- ✅ **Hecho en el núcleo (2026-12-18).** `StoreBlob.nc` (opcional). Prueba en `cronica.test.ts`.

### AUD6-02 · El relato no repite los textos de las cartas · P1 · M
- En el siglo de la semilla 2026, el relato dice 25 veces "se derrumbó la sala grande; sacaron a X…", 17 veces "quiso tallar la cara de", 12 veces "se hicieron amigos cavando" y 11 veces "dejó una ofrenda". `texto.ts` usa el texto `x` de la carta tal cual. Dentro de un capítulo, la segunda vez de una plantilla va con una variante "otra vez", y de la tercera en adelante se juntan en una frase con cuenta y nombres ("La sala grande se derrumbó cuatro veces más; sacaron heridos a A, B y C"). Lo mismo con las cartas personales repetidas.
- **CA:** en `cronica.slow.test.ts` (semillas 2026 y 7), ninguna plantilla aparece más de 2 veces como frase propia en un mismo capítulo, ni más de 8 veces en todo el relato. La métrica de esqueletos quita el conector inicial ("Con el otoño, ", "Más tarde, "…) antes de comparar, y la frase más repetida queda bajo el 2 %.
- ✅ **Hecho en el núcleo (2026-12-18).** Dos frases propias por capítulo y cuatro en el libro; después se juntan (`F_REPETIDO`) y desde la vez 12, en una frase de costumbres (`F_HABITUAL`). La métrica quita el conector; tope por capítulo en la prueba lenta.

### AUD6-03 · Las plantillas repetidas bajan de importancia · P2 · S
- `subsuelo_derrumbe` (importancia 3) salió 171 veces en un siglo y `natural_temblor` (2), 151. En `Cronica.record`, para `Carta` y `Otro` con `s`: si la misma plantilla entró con la misma importancia en los últimos 5 años, restar 1 (nunca de 1). El primero de cada plantilla conserva la suya.
- **CA:** prueba: dos derrumbes en el mismo año dejan uno de importancia 3 y otro de 2. En el siglo de la semilla 2026, los hechos de importancia 3 de cartas bajan a menos de 40. "Lo que se contará" al terminar la partida no repite la misma plantilla.
- ✅ **Hecho en el núcleo (2026-12-18).** `REPEAT_YEARS`: la misma carta de importancia 3 antes de 5 años baja a 2. Prueba en `cronica.test.ts` y tope en la lenta.

### AUD6-04 · Borrar la crónica de respaldo y el mensaje `"chronicle"` · P2 · S
- Nadie manda `query "chronicle"` y `main.ts` no maneja el mensaje `"chronicle"`. `legacyCronica` nunca se usa (`registerSystems` siempre instala la crónica). Borrar: la rama `else` de la consulta en `worker.ts`, `legacyLines`, `birthEntries`, `coreCronica`, `legacyCronica`, `LegacyLine`, `kindOfLine` y `refsDeNombres` (`cronica-data.ts`), `deathEntries` (`graves.ts`), `"chronicle"` en `protocol.ts` (consulta y mensaje), `ChronicleLine` si queda sin uso, y sus pruebas (dejar las de `page`, que usan los datos de ejemplo).
- **CA:** `npm test` y `npm run build` en verde. Buscar `legacyCronica`, `LegacyLine` y `"chronicle"` en `src/client` y en `protocol.ts` no encuentra nada. El lector abre igual con una partida real y con `?demo=cronica`.
- ✅ **Hecho (2026-12-18, pantalla).** Borrados la rama `else` de `query` en `worker.ts`, `legacyLines`, `birthEntries`, `coreCronica`, `legacyCronica`, `LegacyLine`, `kindOfLine`, `refsDeNombres`, `page` y `matches` (`cronica-data.ts`), `deathEntries` (`graves.ts`), `"chronicle"` en `protocol.ts` (consulta y mensaje) y `ChronicleLine`, con sus pruebas (`heridas.test.ts` mira la lápida). El worker usa siempre `cronicaOf(sim)`. Quedan dos comentarios que los nombran en `core/cronica/api.ts` (núcleo).
- ◐ **Hecho en el núcleo (2026-12-18).** Del núcleo no queda nada que borrar sin tocar `worker.ts` a la vez: el mensaje `"chronicle"` de `protocol.ts` sale junto con la rama de `worker.ts` (pantalla).

### AUD6-06 · Una sola lista de causas de muerte · P2 · S
- `texto.ts:45` copia a mano `DEATH_CAUSES`. Usar la de `people.ts` (o `CAUSAS` de `cronica/index.ts`). La fase 6b mata por `"sed"`, que no está en la lista: hoy la crónica lo anota como "causas desconocidas". Que una causa desconocida en `kill` falle en las pruebas.
- **CA:** `texto.ts` no tiene ninguna lista de causas propia. Una prueba recorre las causas que se pasan a `kill` y comprueba que todas están en `DEATH_CAUSES`. Una muerte de sed se lee "murió de sed" en la crónica (cuando la fase 6b agregue la causa).
- ✅ **Hecho en el núcleo (2026-12-18).** `texto.ts` usa `DEATH_CAUSES`; "sed" agregada con su frase. Prueba que recorre cada `kill` del código.

### AUD6-07 · Valores fijos del generador de lenguas · P2 · S
- Un cambio en `content/idioma.ts`, en la lista de groserías de `filtro.ts` o en `gen.ts` cambia, en todas las partidas guardadas, la palabra de la colonia, las traducciones y los nombres que arma el lector, sin que ninguna prueba avise. Agregar una prueba que compare contra valores fijos: para 3 semillas, `colonia()`, `word()` de 10 significados y `name()` de cada clase con 2 semillas. El mensaje dice que, si el cambio es a propósito, hay que subir `GEN_VERSION` y conservar el generador anterior.
- **CA:** la prueba existe y falla si se agrega una sílaba a `content/idioma.ts` (comprobarlo una vez a mano). `CLAUDE.md` tiene la regla (AUD6-13).
- ✅ **Hecho en el núcleo (2026-12-18).** Prueba con valores fijos de los generadores 1 y 2 en `idioma.test.ts`.

### AUD6-08 · Mensaje justo para una partida de una versión más nueva · P2 · S
- Un bloque `idioma` de otro generador o un bloque `cronica`, `eras` o `saber` de un formato mayor hoy dicen "El archivo está dañado o incompleto". Rechazar está bien, pero con `LoadError("Esta partida se guardó con una versión más nueva del juego. Recarga la página para actualizar.")`.
- **CA:** prueba en `save.test.ts`: una partida con `idioma.v = GEN_VERSION + 1` no carga y da ese mensaje. Una partida dañada sigue diciendo "dañado".
- ✅ **Hecho en el núcleo (2026-12-18).** `NEWER_SAVE` en `save.ts`, usado por crónica, lengua, saber y eras. Prueba en `idioma.test.ts`.

### AUD6-09 · Las pruebas de rendimiento no fallan por la carga de la máquina · P2 · S
- `events/perf.test.ts` mide 38–40 µs sola y 70–120 µs con la suite en paralelo, contra un umbral de 100 µs. `people/perf.test.ts` tiene el mismo problema. Correr las `*perf*` en un grupo sin paralelismo (proyecto de vitest con `fileParallelism: false`, o `npm run test:perf`) y tomar la mediana de 3 mediciones. O bien: umbral estricto solo con `PERF=1` y holgado (0,25 ms) en `npm test`.
- **CA:** 10 corridas seguidas de `npm test` sin ningún fallo de rendimiento. Con `PERF=1` (o en su grupo), el umbral de 0,1 ms sigue valiendo.
- ✅ **Hecho en el núcleo (2026-12-18).** `testing/perf.ts` (`perfLimit`): estricto con `PERF=1`, holgado en `npm test`, en las tres pruebas de rendimiento.

### AUD6-10 · Una partida de la fase 5 entre las de prueba · P2 · S
- Agregar `src/core/testing/partidas/v5-fase5.bin.gz`: v5 con `mundo`, `saber` y `eras`, sin `cronica` ni `idioma`. Sirve `aud6/v5-fase5.bin` (semilla 21, 400 días, 24,7 KB), o se arma igual en un worktree de `9cd87ea` con `aud6/gen5.ts`.
- **CA:** prueba: carga; los espíritus y los clanes conservan sus nombres (`naming` 0); la crónica se siembra con una Fundación y algún descubrimiento; el relato tiene al menos un capítulo; misma huella al guardar y cargar, y al seguir 5 días.
- ✅ **Hecho en el núcleo (2026-12-18).** `testing/partidas/v5-fase5.bin.gz` y su prueba en `idioma.test.ts`.

### AUD6-11 · Índice por persona en la crónica · P3 · M
- `biography`, `facts({person})` y `count({person})` recorren todo el registro, y en cada hambruna hacen `split` de una cadena. Siglo: hasta 24 ms por biografía en escritorio (~100 ms en el teléfono, en el worker). Agregar un índice perezoso persona → filas, que se extiende con cada `push` y se rehace al compactar. Guardar los muertos de una hambruna sin cadena.
- **CA:** en `siglo.ts`, la peor biografía baja a menos de 5 ms y la media a menos de 1 ms. Los textos y la huella no cambian.
- ✅ **Hecho en el núcleo (2026-12-18).** `store.rowsOf(p)`: índice perezoso que se extiende con cada hecho y se rehace al compactar (incluye padres y muertos de hambruna). La prueba lenta mide la biografía.

### AUD6-12 · El sondeo del lector solo rearma si cambió algo legible · P3 · S
- El lector pregunta cada 4 s y `version()` sube con cualquier hecho (una pareja N1, una carta menor): el worker rearma capítulos y relato (11–18 ms en escritorio) y el año en curso puede reordenar sus frases mientras se lee. Llevar una versión de lo notable (importancia 2 o más, o cambio de año) para el sondeo, y borrar solo la caché del capítulo en curso.
- **CA:** con la colonia de bench a ⏩ y el lector abierto en el capítulo en curso, el worker rearma el relato a lo sumo una vez por día de juego, salvo que entre un hecho notable.
- ✅ **Pantalla hecha (2026-12-18).** `answerCronica` versiona el relato y las leyendas con `notableVersion()` del núcleo (si no está, `version()`): el sondeo de 4 s no rearma por cada hecho menor. El registro y las biografías siguen con `version()`.
- ◐ **Hecho en el núcleo (2026-12-18).** Lado del núcleo: `notableVersion()` y caché del relato por capítulo cerrado. Falta que el lector sondee con ella.

### AUD6-13 · `CLAUDE.md` con las reglas de la lengua y la crónica vieja · P2 · S
- Agregar en "Estructura": la regla de `GEN_VERSION` (y que `content/idioma.ts` y `filtro.ts` la afectan); `World.naming` y `ln` en `world/`; que `state.chronicle` es la memoria reciente del director, las heridas y la tradición (la crónica para leer es `cronica/`); y las partidas de prueba en `testing/partidas/`. Corregir también el comentario de `events/state.ts:138`.
- **CA:** cada punto aparece en `CLAUDE.md` con una línea.
- ✅ **Hecho en el núcleo (2026-12-18).** Hecho en `CLAUDE.md` y en el comentario de `events/state.ts`.

### AUD6-14 · Exportaciones sin uso de la fase 6 · P3 · S
- Borrar `T_LENGUA`, `MITO_VERDAD` y `RASGO_CORTO` (`content/cronica.ts`), `OCLUSIVAS`, `NASALES` y `LIQUIDAS` (`content/idioma.ts`), `parrafoText` (`cronica-ui.ts`), y `CRONICA_STREAM` e `IDIOMA_STREAM` (`cronica/api.ts`). Para los flujos, el comentario dice "sin azar de la partida".
- **CA:** buscar cada nombre en `src` no encuentra nada. `npm test` y `npm run build` en verde.
- ✅ **Pantalla hecha (2026-12-18).** `parrafoText` borrado de `cronica-ui.ts`.
- ◐ **Hecho en el núcleo (2026-12-18).** Quitados `T_LENGUA`, `MITO_VERDAD`, `RASGO_CORTO`, `OCLUSIVAS`, `NASALES`, `LIQUIDAS`, `CRONICA_STREAM` e `IDIOMA_STREAM`. Falta `parrafoText` (pantalla).

### AUD6-15 · Los nombres de la colonia no chocan con los de los clanes · P3 · S
- `installLengua` solo reserva `colonia()`. Con mundo, reservar también los nombres de los clanes y de sus espíritus (1 choque en 1600 nombres en 200 mundos, `colis.ts`).
- **CA:** `colis.ts` da 0 choques en 200 mundos. Las partidas guardadas no cambian sus nombres ya dados.
- ✅ **Hecho en el núcleo (2026-12-18).** `installLengua` bloquea los nombres de los clanes y de sus espíritus (`Lengua.blocked`). Prueba en `idioma.test.ts`.

### AUD6-16 · Menos pestañas en la ficha · P3 · M
- La ficha tiene 8 pestañas, y Historia, Relatos y Recuerdos cuentan su pasado en tres lugares. Poner Relatos dentro de Historia como sección plegada ("Relatos que cuenta"), o fusionar Recuerdos con Ánimo. Decidirlo con capturas de la revisión de jugabilidad.
- **CA:** en 384×832, la tira de pestañas entra sin desplazar o con 6 pestañas como máximo, y lo que mostraban las que se fusionaron sigue a un toque.
- ✅ **Hecho (2026-12-18).** Seis pestañas: Ánimo (con "Lo que recuerda" plegado), Necesidades, Historia (con "Relatos que cuenta" plegado), Familia, Habilidades y Personalidad. En 384 px, Historia (194–272 px) entra sin desplazar; Habilidades y Personalidad quedan a un desplazamiento. Decisión en `docs/decisiones.md`.

## Revisión de jugabilidad fase 6

Tareas de `docs/revisiones/fase-6-jugabilidad.md` (2026-12-18, commit `46e887f`). Los relatos de las partidas cortas y los scripts están en `/tmp/claude-0/s/548215010341/scratchpad/rev6/`. Hay 1 P0. La repetición de plantillas va en AUD6-02 y AUD6-03, y las pestañas de la ficha en AUD6-16.

### REV6-01 · El descubrimiento no nombra a dos personas · P0 · S
- La chispa (`s2`) está escrita con quien tuvo la idea, y `a` es quien terminó la línea (`saber/index.ts:1228`). Anotar a quien tuvo la chispa en `b`. En `texto.ts` (`HechoTipo.Descubrimiento`), si `b` no es `a`, usar plantillas de dos personas ("{porque} {a} siguió esa idea hasta dar con un saber nuevo: {saber}." / "La idea fue de {b}; quien la llevó al final fue {a}: {saber}."), y si es la misma, las de ahora. Lo mismo en las biografías, el registro y "Lo que se contará".
- **CA:** prueba en `cronica.test.ts`: un descubrimiento con la chispa de B y terminado por A nombra a los dos con su papel, y uno con la misma persona usa las plantillas de siempre. En 3 partidas de 3 años con `strategyInquiries` (como `scratchpad/rev6/gen/cortas.ts`), ninguna frase de descubrimiento dice que alguien "aprendió" o "dio con" un saber que tuvo otro sin nombrar a los dos.
- ✅ **Hecho en el núcleo (2026-12-18).** `saber/index.ts` anota `b` = quien tuvo la chispa; `F_DESCUBRIMIENTO_DOS` nombra a los dos con su papel. Pruebas en `cronica.test.ts` y en `cronica.slow.test.ts` (3 partidas cortas con `strategyInquiries`).

### REV6-02 · Listas sin nombres repetidos y con concordancia · P1 · S
- `texto.ts:1061`: juntar los ataques del año por persona (sin repetir) antes de armar `{lista}`. Con una sola persona, usar una plantilla en singular. `texto.ts:1045` y `1052`: con 1 nacimiento o 1 muerte, usar la frase de uno ("nació Runa Martillo"), no la de "varios". Arreglar también "Lo saben 1 en la colonia" (mitos) y "llegaron 1 del clan vecino" (resultado de carta).
- **CA:** en el relato del siglo de las semillas 2026 y 7, ninguna lista tiene dos veces el mismo nombre de pila, ninguna frase con un solo sujeto tiene el verbo en plural ("volvieron", "salieron", "lo pagaron", "nacieron", "Llegaron al mundo") y no aparece "Lo saben 1" ni "llegaron 1". Se comprueba con expresiones en `cronica.slow.test.ts`.
- ✅ **Hecho en el núcleo (2026-12-18).** Ataques con personas únicas y una frase por persona por año, `F_ATAQUES_UNO`, una sola cuna/tumba con su frase, `{llegaron}` ("Llegó uno"). Expresiones en `cronica.slow.test.ts`.

### REV6-03 · Títulos de relatos enteros · P1 · S
- `firstSentence` (`texto.ts:136`) no corta dentro de «…»: buscar el fin de frase fuera de las comillas.
- **CA:** prueba: `firstSentence("Bastián contó «¡Derrumbe!» junto al fuego. Después…")` devuelve la primera frase completa. En el relato del siglo, cada « tiene su » en la misma frase.
- ✅ **Hecho en el núcleo (2026-12-18).** `firstSentence` no corta dentro de « » (prueba en `cronica.test.ts`) y los títulos no llevan "(Nombre, año N)".

### REV6-04 · Los niños no tienen arrebatos creadores · P1 · S
- Agregar la edad adulta al filtro del arrebato (en `arrebatoPosible` o con `edad: { op: ">=", v: ADULT_AGE }` en las plantillas con `arrebato: true`). Revisar también otras plantillas de oficio (aprendiz que "discute cómo fue" un relato con 1 año).
- **CA:** prueba: en 10 semillas × 20 años, ningún hecho "quiso tallar" ni "creó …, una obra" tiene como autor a alguien en etapa de niño. En el siglo de la semilla 2026, ningún título de capítulo es la obra de alguien nacido menos de 4 años antes.
- ✅ **Hecho en el núcleo (2026-12-18).** `conditions.ts`: arrebato, oficio y relatos solo para adultos. La prueba lenta revisa que toda obra sea de un adulto.

### REV6-05 · El fin de partida y el resumen cuentan lo vivido · P1 · M
- **Fin ("Lo que se contará"):** en lugar de los 4 primeros de importancia 3, elegir 1 de la fundación, lo que terminó la partida (las últimas muertes o la hambruna en curso) y los 2 hechos más pesados del medio (era, primera muerte, obra, saber perdido), sin dos de la misma plantilla. Sacar "La colonia llegó a diez almas" cuando entraron 10 de una vez.
- **Resumen al volver:** dejar fuera los hechos de rutina ("Los heridos de la colonia volvieron a trabajar", "La colonia mira hacia abajo"), no repetir el mismo texto y preferir lo que nombra a alguien.
- **CA:** prueba con una partida descuidada que termina sin nadie: "Lo que se contará" incluye la última muerte. En las semillas 3, 8 y 21 de 3 años, el resumen no repite una línea ni muestra "volvieron a trabajar". Captura con Playwright de los dos en 384×832 con una partida real (no la demo).
- ✅ **Pantalla hecha (2026-12-18).** El fin pide `seleccion: "fin"` y el resumen `seleccion: "resumen"` (desde el último tick visto); `cronica-data.ts` pasa `seleccion` y `city` al núcleo. Una partida guardada sin nadie vivo abre en su fin, no en el resumen. Capturas con partidas reales (3 años, y una que termina por hambre): `scratchpad/fase6fix-ui/shots/*-01-resumen.png` y `*-08-fin.png` (384 y Pixel 7). "Lo que se contará" da la fundación, un descubrimiento, la primera muerte y la hambruna final.
- ◐ **Hecho en el núcleo (2026-12-18).** Lado del núcleo: `ConsultaHechos.seleccion` "fin" y "resumen" (prueba en `cronica.test.ts`). Falta la pantalla: pedirla en `main.ts`, pasarla en `cronica-data.ts` y la captura.

### REV6-06 · Sin causas falsas ni hechos dos veces · P1 · S
- Quitar "Murió el último que lo sabía…" de `F_SABER_PERDIDO` (ya existe `F_SABER_PERDIDO_TRAS` para cuando hubo una muerte).
- No contar dos veces el mismo suceso cuando el director y el módulo anotan el mismo ataque o la misma llegada en el mismo día (por ejemplo, unirlos por persona y día en `fromChronicle`, o saltear la línea del director si ya hay un `Ataque` o una `Llegada` de esa persona).
- **CA:** prueba: un saber perdido sin muerte cercana nunca dice "murió". En los relatos de las semillas 2026, 7 y 3 (descuidada), ninguna persona aparece herida por una fiera ni llegada dos veces en frases seguidas.
- ✅ **Hecho en el núcleo (2026-12-18).** Saber perdido sin "murió el último" si no hubo muerte; la carta que trae gente o hiere no se cuenta otra vez; la misma persona herida una vez por año.

### REV6-07 · Las cartas se cuentan con su elección y en pasado · P1 · M
- Cuando un hecho de carta tiene la opción elegida, la frase la dice ("La colonia decidió de quién es lo que se guarda: los huertos siguen siendo de todos"). Los resultados de las cartas que entran al relato llevan un campo `cronica` en pasado en `src/content/` ("Se oían golpes día y noche", "Esa noche hubo caras nuevas junto al fuego"), o se dejan fuera del relato si no lo tienen. Complementa AUD6-02.
- **CA:** prueba de contenido: cada opción con `resultado` que entra al relato tiene su versión en pasado. En el siglo de la semilla 2026, "decidió de quién es lo que se guarda" no aparece nunca sin lo que se decidió, y una lista de verbos en presente ("se oyen", "hay caras", "tiene aprendices", "mira hacia abajo", "le hablan", "no lo olvida") no aparece en el relato.
- ✅ **Hecho en el núcleo (2026-12-18).** `Opcion.cronica` en pasado (61 opciones) y la elección siempre va con su carta. Prueba de contenido con verbos en presente.

### REV6-08 · Espíritus con un solo género y nombres que no se confunden · P2 · S
- El nombre, el epíteto, el segundo epíteto ("la Madre de Agua") y la imagen ("se lo/la imaginan como…") concuerdan en género. Los tres espíritus de una cultura no comparten las 3 primeras letras ni difieren en una sola sílaba (Atidrú/Atiru). Sin "Nadie recuerda ya qué pasó de verdad" en los espíritus (no tienen hecho de origen): usar "Es lo que se cuenta desde antes de llegar".
- **CA:** prueba en `idioma.test.ts`: en 200 semillas, los espíritus de cada cultura concuerdan en género en todas sus frases y no comparten prefijo de 3 letras. Leyendas de un día 3 sin "Nadie recuerda".
- ✅ **Hecho en el núcleo (2026-12-18).** Espíritus del género de su epíteto (nombre, forma y mito) y sin las mismas tres letras iniciales. Prueba de 200 semillas en `idioma.test.ts`.

### REV6-09 · Nombres que no chocan y se pueden decir · P2 · S
- Sumar al filtro una lista de nombres que ya existen (marcas, cordilleras y pueblos conocidos, palabras comunes en inglés): Nike, Pamir, Omot, Mean, Crap… Bajar el peso del circunflejo en `DIACRITICO_PESO` (o dejarlo solo para otras culturas, no para la de la colonia) y limitar los grupos de 3 consonantes en nombres de obras ("Trurtinke", "Drirneke"). La glosa de la montaña dice "montaña" o algo de montaña (no "el Camino del Hierro").
- **CA:** prueba: en 200 semillas, ningún nombre de la lista aparece. El circunflejo sale en menos del 5 % de los nombres de la lengua 0. Ningún nombre de obra tiene 3 consonantes seguidas dentro de una sílaba.
- ✅ **Hecho en el núcleo (2026-12-18).** Generador 2: `NOMBRES_EXISTENTES`, `legible`, menos circunflejo, colonia con nombre de montaña. Prueba de 200 semillas.

### REV6-10 · Mitos sin mayúsculas sueltas ni metadatos · P2 · S
- Bajar a minúscula la primera letra del hecho dentro de "Cuentan los viejos que…" (salvo nombres). Los títulos de relatos que entran al texto no llevan "(Hilda, año 5)" ni "(invierno del año 94)": usar el título base, o "el relato del año 5". En una colonia de menos de 10 años, decir "Ya se cuenta que…" en lugar de "Cuentan los viejos que…". No repetir el mismo título con un año distinto en la lista de Leyendas (agrupar o numerar "otra vez").
- **CA:** prueba: ningún mito tiene una mayúscula después de "que " salvo en nombres propios, y ningún texto del relato tiene «…(… año N)». En una partida de 2 años no aparece "los viejos".
- ✅ **Hecho en el núcleo (2026-12-18).** Mitos sin metadatos en los títulos, "(otra vez)" en los repetidos, marco joven si la colonia tiene menos de 10 años, uno o varios que lo cuentan, género del espíritu.

### REV6-11 · Biografías que se leen como vida · P2 · M
- Agrupar los hechos por etapa o por año ("Su primer año en la colonia: …"), sin repetir "En el año N," en cada frase. Solo hechos que la nombran. Los resultados de cartas van unidos a su carta. "Pasó otra vez" y "No fue la única vez" van al final de la frase, una vez. Para quien vive, "Es…" en lugar de "Se lo recuerda…".
- **CA:** prueba: en 20 biografías del siglo, ninguna tiene más de 2 frases seguidas que empiecen con "En el año", todas las frases del cuerpo nombran a la persona o un pariente, y ninguna persona viva tiene "Se lo recuerda" o "Se la recuerda".
- ✅ **Hecho en el núcleo (2026-12-18).** Biografías por año ("Ese mismo año", "Al año siguiente"), solo hechos que la nombran, respuestas con su carta, presente para quien vive. Prueba en `cronica.test.ts`.

### REV6-12 · Referencias tocables de 44 px · P2 · S
- Dar a `.ref` un área de toque de al menos 44 px de alto sin mover el texto (`::after` absoluto con `inset: -8px 0`, o `padding` y `margin` negativos). En el registro, como los renglones están juntos, pasar el nombre a una sola línea "👤 Tilsa" de 44 px debajo del texto, o aumentar el interlineado.
- **CA:** en Playwright, 384×832: en el capítulo, el registro y las leyendas, el área de toque de cada `.ref` mide al menos 44 px de alto, y un toque en el centro entre dos referencias de renglones contiguos abre la correcta en 10 de 10 intentos.
- ✅ **Hecho (2026-12-18).** Sin `::after` (se pisaba con el renglón de al lado y ganaba el último en el DOM): `refNear`/`refFromTap` (`cronica-ui.ts`) dan el toque a la referencia más cercana dentro de 44 × 44 px alrededor de su texto, en el lector, la ficha y la lápida. El renglón no cambia. Playwright con una partida real (384 y Pixel 7), tocando de verdad el centro, ±21 px en alto y (si es angosta) ±21 px en ancho: relato (renglón de 30 px) 0 errores en 42 toques (9–10 cayeron más cerca de la referencia del renglón de al lado y la abrieron a ella), registro (24 px) 0 errores en 21, leyendas 0 en 6. Prueba pura en `cronica-ui.test.ts` (renglones juntos: 10 de 10 al centro de cada una).

### REV6-13 · Volver al lector después de ver una ficha · P2 · S
- Al abrir la ficha desde el lector, recordarlo (`returnToReader`, como el Saber), y al cerrar la ficha volver al lector en el mismo párrafo.
- **CA:** Playwright: en un capítulo, tocar a una persona viva abre su ficha; cerrarla vuelve al lector con el mismo párrafo visible.
- ✅ **Hecho (2026-12-18).** Tocar a alguien vivo guarda dónde se leía (`readerSpot`: pestaña, capítulo, párrafo y desplazamiento) y abre su ficha sobre el mapa; al cerrarla (aunque se haya pasado a un pariente) vuelve al lector con el mismo desplazamiento. El Saber vuelve igual. Playwright: mismo párrafo y mismo `scrollTop` (281 → 281 en 384, 244 → 244 en Pixel 7).

### REV6-14 · La Historia a mano · P3 · S
- Mientras no se resuelva AUD6-16, al abrir la ficha desde la crónica, abrir directamente la pestaña Historia y desplazar la tira hasta ella. Opcional: un botón "📖" en el HUD cuando hay un capítulo nuevo sin leer.
- **CA:** Playwright: tocar una persona viva en el relato abre su ficha en "Historia", visible sin desplazar.
- ✅ **Hecho (2026-12-18).** Desde la crónica la ficha abre en Historia (`Sheet.showTab`), visible sin desplazar (con AUD6-16). Captura `*-04-ficha-historia.png`.

### REV6-15 · Detalles de texto del relato · P3 · S
- El resumen del capítulo no repite "Desde el año N" (ya está en la línea de años). Los capítulos no comparten año (el siguiente empieza en el año que sigue). El título "Los años difíciles" solo si hubo hambre, muertes o crisis. Sin "Un día de primavera, un día…" y sin la estación dos veces ("Con el invierno, … tembló en invierno"). Coma después de "Entonces" + complemento. Números hasta diez en letras.
- **CA:** expresiones en `cronica.slow.test.ts` para cada caso, en las semillas 2026 y 7.
- ✅ **Hecho en el núcleo (2026-12-18).** Capítulos cortados al empezar el año, "Los años difíciles" solo con hambre, muertes o crisis, sin "un día… un día" ni la estación dos veces, números hasta diez en letras. Expresiones en `cronica.slow.test.ts`.

### REV6-16 · Datos de ejemplo que salen del juego · P3 · S
- Generar `cronica-fixtures.ts` desde una partida real (el relato de unas semillas fijas, guardado como JSON) en lugar de prosa escrita a mano, para que la revisión visual vea lo que verá el jugador. Renombrar "Dûm Karak" con la lengua del juego.
- **CA:** `?demo=cronica` muestra textos que coinciden con `cronicaOf(sim).relato()` de la semilla elegida. "Dûm" y "Karak" no aparecen en `src/`.
- ✅ **Hecho (2026-12-18).** `cronica-fixtures.ts` juega una partida real (semilla 42, 4 años, estrategia de las pruebas) en un worker aparte (`cronica-demo.worker.ts`, fuera del bundle principal; lista en 1,3–1,9 s en escritorio) y responde con el mismo `answerCronica`: lo que se ve es `cronicaOf(sim)` tal cual. El lector dice "Crónica de ejemplo". Sin prosa a mano ni "Dûm Karak". Las pruebas de `cronica-ui.test.ts` usan la misma partida (2 años).

### REV6-17 · "Leer la crónica" siempre en el resumen · P3 · S
- Mostrar "📖 Leer la crónica" en el resumen al volver aunque no haya hechos notables nuevos (y abrir en Relato, en el marcador).
- **CA:** Playwright: recargar una partida sin hechos nuevos muestra el enlace, y tocarlo abre el lector.
- ✅ **Hecho (2026-12-18).** "📖 Leer la crónica" va siempre en el resumen al volver (no depende de que lleguen hechos) y abre el Relato en el marcador (`openCronica({ atMark })`).

### VISTA-01 · Deuda de vista: que los 27 descubrimientos se vean · fase 6e · L
- Cimiento 19 (`docs/cimientos.md`) y sección "Descubrimientos que se ven" de `docs/diseno.md`. Hoy 21 de 27 no se ven (14 son porcentajes invisibles, 5 solo cuentan para un medidor o abren otros saberes, 2 tienen efecto sin nada visible).
- Orden: (1) campo `seVe` en cada descubrimiento con su prueba, para medir la deuda; (2) herramientas en la mano según lo que se sabe y pose de cargar; (3) brasa dormida y muescas de cuenta como primeras mecánicas; (4) escena de primera vez y "Libro de inventos" en el panel Saber.
- **CA:** una prueba de vitest cuenta los descubrimientos sin `seVe` justificado y falla si sube; la cuenta baja a 0 al cerrar la fase 6e.
- 🟡 **Avance (2026-12-18, tajada 1):** (1) hecho: `seVe` en los 27 y `src/content/seve.test.ts` con el tope `DEUDA_TOPE` (trinquete). (2) hecho: 14 manos en `src/art/dwarf.ts` (con pose de cargar), elegidas en el worker por trabajo, herramienta y saber de cada persona (`src/client/hand.ts`), dibujadas con una fila por mano usada en la hoja de cada enano. **Deuda: 21 → 17.** Falta: (3) brasa dormida y muescas, (4) escena de primera vez y Libro de inventos, y el resto de los 17 (decisión en `docs/decisiones.md`, "Fase 6e, tajada 1").
- 🟡 **Avance (2026-12-18, tajada 2):** (3) hecho: **brasa dormida** (de noche, con "Fuego lento", la hoguera duerme: gasta la mitad, sigue dando calor y alumbra 2 casillas en vez de 5, así las fieras se acercan; en su ficha "Que duerma" o "Luz toda la noche", por hoguera o para todas; en el mapa, ceniza con brasas rojas que laten y un resplandor rojo chico) y **muescas de cuenta** (con "Conteo", una tabla de muescas junto a la hoguera más vieja, una muesca por día, en grupos de cinco; el almacén dice "alcanza para N días (cuenta de la tabla de muescas)" y, sin contar, "para unos días"; con "Calendario", la primera helada en días). (4) hecho: **primera vez** (tira con "Ver", brillo dorado de un día sobre el lugar y sonido `first_use`, como mucho una por día, sin pausar salvo la opción "algo se usa por primera vez" de la pausa automática; hecho en la crónica) para brasa dormida, muescas, punta endurecida y piedra pulida, y **Libro de inventos** en el panel Saber (quién tuvo la idea, nombre en la lengua de la colonia, lo que dejó en la crónica, la primera vez que se usó y cómo se ve). Pose **acurrucada** para quien duerme en la piedra; la manta y la almohada quedan para quien duerme en su jergón o rincón (`FLAG_BED`). **Deuda: 17 → 14** (brasa dormida, muescas de cuenta y cuenta de lunas). Falta: los 14 que quedan (porcentajes invisibles y saberes de medidor), primera vez del arpón (el gancho va en `agua.ts`), la tabla en la despensa cuando la 6a la tenga y que las obras solas no la pisen.
- 🟡 **Avance (2026-12-18, tajada 3):** los **objetos del saber** junto a la hoguera más vieja (ahumadero que humea, vasijas que cubren lo crudo y se rompen, horno, estantes de la despensa, círculo de piedras), y el efecto depende de que estén (lo que se pudre, la ración del horno, el rencor del consejo); la **piedra del rito** en cada tumba con la marca del oficio; la **venda** del herido con hierba; el **cazador que trae la presa** al hombro (la carne entra al llegar); **soplar la brasa** al alba (pose arrodillada); el **arpón sin cuerda** que se pierde con un pez grande; puntas de herramienta más distintas (también en gris); **Novedades** en el panel Saber. **Deuda: 14 → 7** (decisión "Fase 6e, tajada 3"). Quedan: relato (la velada), corral, galería, narria, y surco, acequia y hongos de luz con la 6f y la 6b.

### PERF-MAPA-01 · Asignación sin picos en mapas grandes · fase 6c · M
- La asignación busca trabajo por bloques cercanos y corta la búsqueda en tajadas (pico de 16.3 ms en 192×192×24 en el teléfono).
- **CA:** bench "Mapas grandes" en 192×192×24 sin ticks >8 ms por asignación; prueba de perf con umbral en escritorio.
- ✅ **Hecho en el escritorio (2026-12-18, 6c tramo 2).** La asignación corre cada tick con la quinta parte del trabajo (3 600 nodos y 4 búsquedas por tick, los colonos de la ventana de 5 ticks repartidos), y los caminos se ponen al día más barato (bloque en copia local, union-find y grafo abstracto solo sobre los bloques con regiones). Máximo de asignación en el escritorio: 2,2 ms en 192 y 1,2 ms en 384 (antes 4,3 y 8,5). Prueba: `mapa-grande.test.ts`, "sin picos en un mapa grande". Falta confirmarlo en el teléfono. Ver decisiones, "Fase 6c, tramo 2".

### PERF-MAPA-02 · Barridos enteros en tajadas · fase 6c · M
- Agua (39 ms en 384), métricas (19 ms) y huertos recorren todo el mapa de una vez: pasarlos a tajadas por bloque o a listas de casillas sucias. Marcas (412 µs/tick de media en 384): solo bloques cambiados.
- **CA:** ningún barrido >4 ms en 384×384×56 en el bench del teléfono.

### PERF-MAPA-03 · Necesidades, social y vida sin picos · fase 6c · S
- Picos de 9–13 ms en búsquedas de lugar (comer, dormir, socializar) y en personas-vida: limitar la búsqueda a la región y bloque, y escalonar.
- **CA:** p99 <3 ms y 0 ticks >8 ms en 192 y 384.
- ✅ **Hecho en el escritorio (2026-12-18, 6c tramo 2).** La vida ya no recorre el mapa (casillas abiertas bajo tierra por páginas, al día con el registro de cambios), `familyOutlook` (lo que pesaba en encargos cada 10 ticks) sin trabajo inútil y la rejilla social se vacía solo donde se usó. Escritorio: p99 1,42 ms en 192 y 1,47 ms en 384, máximo 2,9 y 4,0 ms, 0 ticks > 8 ms. Queda `n1-trabajo` tras la helada (3,5–4 ms en 384). Falta confirmarlo en el teléfono.

### PERF-MAPA-04 · Caminos por bloque · fase 6c · L
- 381 MB de caminos en 384×384×56: regiones y datos de A* por bloque 16×16, cargados cerca de la gente. Meta: el mapa grande bajo 150 MB para teléfonos de 4 GB.
- **CA:** bench muestra caminos <100 MB en 384×384×56.

## Auditoría fase 6a

Informe: `docs/revisiones/fase-6a-auditoria.md` (2026-12-18).

### AUD6A-01 · Tramo 1 de la 6a completo o partido con su motivo · P0 · S (decisión) / L (hacerlo)
- Faltan el ajuste "¿Cuánto hacen solos?" (cimiento 13e, V6A-14), la carta del rincón de tallado con Sí / Mover / No (V6A-13) y los momentos de la primera obra sola y de la primera noche propia con tira, "Ver" y brillo (V6A-10, V6A-11). El tramo 2 no empezó. `decisiones.md` solo dice "Pendiente". O se hacen, o se registra en `decisiones.md` que la 6a cierra sin ellos, con el motivo y la fase a la que pasan, y se actualizan `diseno.md` (tabla V6A) y el cimiento 13.
- **CA:** cada fila V6A del tramo 1 tiene captura o una línea de justificación en `decisiones.md` que nombra la fase nueva. Si se hacen: Playwright en 384 muestra el ajuste en Ajustes y al pie de la primera carta, con su ícono en la barra; `obras.test.ts` prueba que con "preguntan todo" no nace ninguna obra sola; la primera obra y la primera noche pasan por `vista.usar` (una tira por día).
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-02 · Sin tirón cuando la colonia se va a dormir · P1 · M
- `irACama` pide un A* (hasta 6000 nodos) por cada enano que se duerme, y los 500 se duermen en la misma pasada: 3,2 ms en un tick en escritorio. Escalonar (como mucho N caminos al jergón por tick; los demás esperan con sueño a la pasada siguiente) o usar el camino desde el jergón, que es fijo y sirve para todo el hogar.
- **CA:** con 500 N0 + 10 000 N1 en 128×128×10, durante 20 días, ningún tick gasta más de 0,5 ms en `irACama` (escritorio, `PERF=1`), y la condición de la fase (9 de 10 en su lugar) sigue pasando.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-03 · El corro no duerme a oscuras con la brasa dormida · P1 · S
- El corro se tiende entre 2 y 5 casillas de la hoguera, pero la brasa dormida alumbra solo 2 y las fieras agresivas acechan a quien está fuera de la luz. Que el corro se tienda dentro de `EMBER_RADIUS` cuando la colonia sabe "Fuego lento", o que la hoguera con corro duerma con más luz. La tira de la primera vez debe avisar que de noche alumbra menos, y el "¿Por qué aquí?" no debe prometer luz si no la hay.
- **CA:** prueba: con "Fuego lento" y de noche, todas las casillas de jergón del corro cumplen `lit()`. La tira de `brasa_dormida` menciona a las fieras. En una partida de 2 años con fieras, los ataques de noche al corro no suben respecto de una partida sin "Fuego lento".
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-04 · La prueba de costo de obras mide el máximo, `validar` y los ganchos · P2 · S
- Hoy controla el segundo peor caso de `tajada`. En `npm test` el máximo llegó a 20 ms, y en la colonia real `validar` tuvo 6,95 ms de máximo. Correrla con `--expose-gc`, exigir el máximo y medir también `validar` e `irACama`.
- **CA:** `obras.test.ts` falla si alguna tajada, `validar` o un tick de `irACama` pasa de 2 ms con `PERF=1`. El bench del teléfono muestra los ticks de más de 8 ms con obras activas.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-05 · Volver el tope de variedad a 0,62 · P2 · S
- Hoy el Jaccard medio da 0,58. Quitar el comentario de la 6a.
- **CA:** `variedad.test.ts` con `toBeLessThan(0.62)` en verde.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-06 · Dormir en su lugar no cuesta 10 % de la comida · P2 · S
- El día 60 hay 184–192 de comida, cuando antes había 204–216 (4 semillas). Subir el tope a 180 y probar un descanso mayor en el lugar propio, o un corro más cerca del trabajo. Registrar el costo en la decisión.
- **CA:** `estaciones.test.ts` con `toBeGreaterThan(180)` en verde para las semillas 2026, 11, 7 y 42. La condición de la fase sigue pasando.

### AUD6A-07 · Sacar `scanMarks` del juego · P2 · S
- Solo lo usa `mapa-grande.test.ts` como referencia. Moverlo a `src/core/testing/`, quitar `SystemsState.marks32` (y su `skip` en `vivo.ts`) y corregir los comentarios de `map.ts:100` (dice `marcas.test.ts`) y `state.ts:264`.
- **CA:** `grep -rn "scanMarks\|marks32" src` no encuentra nada fuera de `testing/` y de las pruebas. `npm test` en verde.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-08 · Quien no llega a su jergón no duerme en el suelo sin causa · P2 · S
- Si el camino pasa de `CAMA_NODOS`, el enano duerme en el suelo cada noche con "piedra pelada", nadie le da otro lugar y nada lo dice.
- **CA:** prueba en un mapa donde el jergón queda a más de 6000 nodos del trabajo: en 5 días, el enano recibe un lugar más cerca, o Pendientes dice por qué no llega.
- ✅ **Hecho (6a-2, 2026-12-18).** Quien tiene lugar y no llega no cuenta como "sin lugar": pensamiento "No llegó a su lugar: durmió lejos" y, a las 3 noches, Pendientes lo dice con su causa (`Obras.avisos`, prueba en `obras-cuartos.test.ts`). No se le da otro lugar solo: lo decide el jugador.

### AUD6A-09 · La condición de la fase mira todas las casillas de la obra · P2 · S
- **CA:** `obras.test.ts` recorre `celdas` y `camas` de cada obra, y comprueba marca, huerto y `prohibidas`.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-10 · La decisión de la 6a con los máximos reales · P2 · S
- **CA:** "Fase 6a, segunda tajada", punto 2, cita los máximos medidos (4–20 ms en la prueba, 5–7 ms en `validar`) y enlaza AUD6A-04.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-11 · Constantes de obras en `tuning.ts` y sin exportaciones sobrantes · P3 · S
- **CA:** las constantes de ajuste de `obras.ts` están en `tuning.ts`. `NECESIDAD_DORMIR` ya no existe. Ninguna exportación nueva de la 6a ni de la 6e queda sin uso fuera de su archivo, salvo las que usan las pruebas.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-12 · `validar` sin crear objetos · P3 · S
- **CA:** `validar` no llama a `tilesOf` ni crea arreglos ni cierres. Prueba de costo: mediana ≤ 0,05 ms con 400 obras.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-13 · Podar `vetadas` en memoria · P3 · S
- **CA:** después de un año de juego con 50 Quitar, `vetadas.size` no tiene entradas vencidas. Guardar a mitad sigue igual.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-14 · Dibujo de obras sin objetos por cuadro · P3 · S
- **CA:** `render.ts` usa arreglos de guiones fijos, y el worker envía `obras` y `noObras` solo cuando cambia `version` (o el nivel).
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-15 · Pista de marcas en las páginas partidas · P3 · S
- **CA:** en 384×384×56, después de una vuelta completa sin marcas, todas las pistas valen 0.
- ✅ **Hecho (6a-2, 2026-12-18).** `marcas.ts` mira el principio ya recorrido de la página partida al pasar por su final; la prueba de `mapa-grande.test.ts` exige que todas las páginas sin marcas queden sin pista tras una vuelta.

### AUD6A-16 · La colonia no duerme toda a la vez · P3 · S
- **CA:** en la colonia de 500 N0, ningún día tiene más del 60 % durmiendo a la vez, y el día siguiente tampoco tiene menos del 10 %.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### AUD6A-17 · Topes de prueba con su motivo, no con su historia · P3 · S
- **CA:** los comentarios de `variedad.test.ts` y `estaciones.test.ts` dicen por qué existe el tope. El historial está en `decisiones.md`.
- ✅ **Resuelto en el cierre de la 6a** (`docs/decisiones.md`, "Cierre de la fase 6a…", 2026-12-18). Marcado al revisar el backlog (CIE6-16, 2026-12-19).

### ECON-01 · Revisar el equilibrio de la comida · después de la población · M
- David (2026-12-18): "Creo que la comida está un poco rota, aunque podriamos revisarlo luego". Su partida real tiene 41 460 de comida guardada para 7 enanos en el año 2 (unos 5 900 por cabeza): la comida no aprieta.
- Revisar producción contra consumo por persona y por estación, si se pudre lo guardado (lugar.ts) y con qué ritmo, el techo de la despensa, y qué presión económica queda después del primer año. Comparar con cómo lo resuelven DF y RimWorld (comida que se echa a perder, capacidad de almacenaje, bocas nuevas).
- **Se hace en la fase 6f, "Huertos vivos"** (diseño en `docs/diseno.md`, decisión del 2026-12-18): la causa es que un huerto da 8 de comida por casilla y día sin trabajo (`farms.ts`); pasa a bancales con ciclo, granjero, semilla y pestes, y este CA es la condición de la fase.
- **CA:** prueba de varias semillas con estrategia normal y descuidada: la comida guardada por cabeza se mantiene en un rango que obliga a decidir (por ejemplo, entre 10 y 60 días por cabeza al final de cada otoño), sin hambrunas en la estrategia normal.

## Revisión de jugabilidad fase 6a

Informe: `docs/revisiones/fase-6a-jugabilidad.md` (2026-12-18). Veredicto: **no apta para cerrar** hasta resolver REV6A-01 a 03.

### REV6A-01 · Ajuste "¿Cuánto hacen solos?" · P0 · M
- Cimiento 13(e) y V6A-14. Los tres niveles (Preguntan todo / Lo básico solos / Hacen mucho) en el menú y al pie de la primera carta de propuesta, con un ícono en la barra que diga el nivel. Se guarda en el bloque `obras`. Si se aplaza, se registra en `docs/decisiones.md` con el motivo y la fase nueva, y se ajustan la lista V6A y "En qué fase entra".
- **CA:** prueba: con "Preguntan todo", ninguna obra sola de dormir se crea sola (sale como carta) y reparar y enterrar siguen solos; con "Lo básico solos", todo igual que hoy. Captura en 384 px del menú y de la carta con el ajuste al pie, con objetivos de 44 px.

### REV6A-02 · Carta del rincón de tallado (Sí / Mover / No) · P0 · M
- Cimiento 13 ("lo intermedio lo proponen con una carta") y V6A-13. Carta con quién (quien más camina por piedra para tallar), qué y dónde (fantasma), por qué (una cláusula medida) y Sí / Mover / No. Como mucho una por día y una por persona por estación; si no cabe, espera en Pendientes. Tras el Sí, el rincón aparece en el mapa y quien lo pidió talla allí. O se registra el aplazamiento, como en REV6A-01.
- **CA:** prueba: la causa de la carta se vuelve a evaluar y es verdadera; tras el Sí, el tallador usa el rincón (cambia su camino). Capturas de la carta y del rincón con su tallador.

### REV6A-03 · Habitación deducida (dormitorio de familia o común) · P0 · M
- Cimiento 13(d) y tramo 1 de `diseno.md`. Hoy no hay nada en el código ni en las decisiones. Relleno acotado a 64 casillas, función según lo que hay dentro, y la tarjeta de casilla dice "Dormitorio de Durna y Ovo" o "Dormitorio común". Sin guardar: se recalcula al cargar. O se registra el aplazamiento.
- **CA:** prueba: un nicho de pareja da "dormitorio de familia" y el corro, "dormitorio común"; guardar y cargar da lo mismo. Captura de la tarjeta.

### REV6A-04 · Momento de la primera obra sola y de la primera noche propia · P1 · S
- V6A-10 y 11. Pasarlas por la cola de primeras veces de la 6e (`vistaOf(sim).usar`, o un equivalente para obras): tira con "Ver" que centra la cámara en el fantasma o en el jergón, brillo de un día y una pista (`hints.ts`) que explique "Quitar / No aquí". Respetar el tope de una por día junto con las de la 6e. La línea de "primera obra" sale en la misma tajada que crea el fantasma.
- **CA:** Playwright, partida nueva sin órdenes: el día del primer fantasma sale la tira y "Ver" lo centra; al alba de la primera noche propia, el jergón brilla. Como mucho una tira por día (prueba).

### REV6A-05 · Alcance del cierre de la 6a · P1 · S
- `diseno.md` dice que el tramo 2 "sigue en la misma fase". Decidir y registrar en `docs/decisiones.md` si la 6a se cierra con el tramo 1 (y el tramo 2 pasa a 6a-2 u otra fase) o si sigue abierta.
- **CA:** una entrada en `decisiones.md` y "En qué fase entra" actualizado. La condición de cierre que se revisa queda escrita.

### REV6A-06 · Corro solo junto al fuego; textos verdaderos · P1 · S
- `obras.ts` (`despertar`): "Durmió en el corro, entre todos" y la cuenta de noches en el corro solo si el jergón es del corro (regla Fuego, dentro de la luz de una hoguera encendida). Un jergón propio sin fuego da "Durmió en su jergón" (+2, entre el corro y el nicho) o "durmio_bien". La tarjeta no dice "sobraban del fuego" sin hoguera ("Lleva 2 tallos secos"). La causa dice "en el suelo" o "en el pasto" según la casilla, no siempre "en la piedra pelada".
- **CA:** prueba en la superficie sin hoguera: nadie recibe el pensamiento del corro y ninguna pareja pide nicho por noches "en el corro". Captura de la ficha y de la tarjeta sin fuego con textos que coinciden.

### REV6A-07 · Los fundadores no esperan una semana · P2 · S
- Hoy el primer fantasma sale el día 5 y la primera noche propia el día 7 (3 de 3 partidas). Propuesta: la expedición llega con "lo del viaje": el primer anochecer la colonia tiende el corro para los fundadores (necesidad "llegaron sin lugar", causa que se dice), o el umbral cuenta las noches de la llegada. Mantiene el cimiento 13(a), porque la necesidad es medible y se dice.
- **CA:** en 5 semillas sin órdenes, el primer fantasma aparece a más tardar al final del día 2 y la primera noche propia es a más tardar la del día 3.
- ✅ **Hecho (6a-2, 2026-12-18).** La vuelta de la llegada: fantasma a los 0,18 días y la primera noche ya en lo suyo, en 5 semillas (`obras-cuartos.test.ts`).

### REV6A-08 · Manos distinguibles en gris · P2 · S
- `src/art/dwarf.ts`: a la escala del mapa (24 px) y en gris, a mano, pico de lasca y pico pulido deben diferir por la forma (largo del mango, cabeza ancha o fina, brillo blanco), no por 1 o 2 píxeles. Lo mismo lanza, lanza de palo y arpón (gancho, cuerda).
- **CA:** fila nueva en `art.html` que compara las manos en gris a 24 px. En la revisión visual, cada par se distingue sin leer.
- ✅ **Hecho (6a-2, 2026-12-18).** Picos y lanzas con forma distinta (`src/art/dwarf.ts`) y fila de pares en gris a 24 px en `art.html` (#manos). Falta la revisión visual del cierre.

### REV6A-09 · El Libro de inventos cuenta algo de cada saber · P2 · S
- El nombre en la lengua sale de `hashString("invento:"+id)` y su traducción no tiene relación con el saber («Ojo para los hongos» = «el Primer Fuego»). Usar una gramática por dominio (fuego, hongo, piedra, caza) que tome una raíz del tema. Para los saberes de fundación, sumar una línea de origen ("Lo trajo del clan Pipunóz la abuela de…", o el mito de la tradición) en vez de la misma frase en todos.
- **CA:** en 10 semillas, la traducción de cada saber comparte una palabra del tema (lista por dominio en `src/content/`) y ninguna página de fundación repite el mismo texto. Respeta `GEN_VERSION` si toca el generador.

### REV6A-10 · Fantasma visible a 24 px y que se puede encontrar · P2 · S
- Contorno de puntos con más contraste (oscuro y claro alternados) y una leve pulsación (respetando "Reducir movimiento"). La línea de la barra "Mañana hacen…" lleva al fantasma con un toque.
- **CA:** captura en 384 px de un fantasma sobre pasto y sobre roca, reconocible en gris. Tocar la línea centra la cámara.
- ✅ **Hecho (6a-2, 2026-12-18).** Contorno oscuro bajo los puntos color hueso y latido lento (quieto con "Reducir movimiento"); la línea de las obras en la barra lleva con un toque (▸).

### REV6A-11 · Orden y tono de la tarjeta de la obra · P3 · S
- Con obra, el título es la obra ("🛏 Jergón de Bastián") y la casilla va como subtítulo. Quitar va como botón secundario y no en dorado.
- **CA:** captura de la tarjeta del fantasma y de la obra hecha con ese orden y estilo.
- ✅ **Hecho (6a-2, 2026-12-18).** Título de la obra, la casilla de subtítulo; Quitar, No aquí y Así no como botones secundarios.

### REV6A-12 · Detalles de texto de las obras · P3 · S
- `SIN_SITIO` sin "rincones" fijo: "lugares para dormir", o según lo que se buscaba. La primera obra que anuncia la barra y la que cuenta la crónica son la misma (o la crónica dice "la primera terminada").
- **CA:** prueba de textos en la superficie y bajo tierra. En una partida, el nombre de la primera obra coincide entre la barra y la crónica.
- ✅ **Hecho (6a-2, 2026-12-18).** "No hay dónde hacer jergones / rincones ni jergones" según dónde se buscó; la crónica cuenta la misma primera obra que anunció la barra.

### REV6A-13 · Escenarios de revisión de la 6a y bench · P3 · M
- `?demo=obras` con `demoObras(caso)`: bajo tierra (rincón y nichos), unión (mudanza), muerte ("Aquí dormía", jergón enrollado), todo prohibido (aviso sin sitio) y una pareja que estrena nicho (crónica). Sin guardar, como `?demo=vista`. Pedir a David `bench.html` en su teléfono con la 6a y la 6e.
- **CA:** capturas de V6A-04, 09, 12, 15 y 16 en el próximo cierre. Bench en ✅ en el teléfono de David.
- ✅ **Hecho en parte (6a-2, 2026-12-18).** `?demo=obras` con bajo, union (o nicho), muerte, prohibido, hoguera y asino (`src/client/obras-demo.ts`), y `verCasilla(x, y, z, tarjeta)` en la consola. Falta el bench en el teléfono de David.

## Cierre fase 6 · auditoría

Informe: `docs/revisiones/fase-6-auditoria.md` (2026-12-19, commit `34daf13`). Los P0 bloquean el cierre de la fase 6.

### CIE6-01 · El limo no da comida sola · P0 · S–M
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- `AguaObras.limoDay` (`agua-obras.ts:984-997`) suma 4 de comida por día por cada casilla de huerto con limo, sin trabajo y aunque el bancal esté vacío (cimiento 20). El contrato de la 6b-2 (`decisiones.md:1752`) pedía que la 6f lo quitara. Borrar `limoDay`; el limo actúa en `huertos.ts` al cosechar (+50 % en las casillas con `aguaOf(sim).limo(i)`, o la cama no se gasta esa cosecha), y la tarjeta del bancal lo dice. Quitar `FARM_PERIOD` y `FARM_YIELD` si ya no los usa nadie.
- **CA:** prueba: una crecida deja limo sobre un bancal vacío y `stock.food` no sube en 30 días. Un bancal con limo cosechado rinde más que uno igual sin limo, y su tarjeta dice por qué. El punto del contrato queda marcado como cumplido en `decisiones.md`.

### CIE6-02 · Mirar el agua no cambia la partida · P0 · S
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- `Agua.ensure()` (`agua.ts:296`) rehace el índice de cuencas cuando se lee (`farmBasin`, `info`, `levelStates`, `fuenteAgua`, todos llamados por el worker), y eso cambia `refarm`, los niveles heredados y el recuento de huertos (`farmSlice`). Rompe la regla de `settleHooks` y el cimiento 6. Agregar `sim.settleHooks.push(() => aq.ensure())` en `installAgua` y corregir `decisiones.md:1905`.
- **CA:** prueba nueva en `agua.test.ts`, como `huertos.test.ts:226`: un sistema pone y quita agua a mitad de tick; de dos partidas iguales, una se mira en cada tick (`farmBasin`, `info`, `levelStates`, `stateHash`); las huellas son iguales a los 3 000 ticks. La prueba falla sin el gancho.

### CIE6-03 · Las causas de la comida dicen lo que pasa con los huertos vivos · P0 · M
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- La carta "Huertos secos" (`lugar.ts:96-108`), la fila 🌱 del almacén del lugar (`world-ui.ts:427-429`) y los consejos de `seasons.ts:165` y `:219` dicen que un huerto seco da el 25 %, pero con la 6f un bancal seco regado a mano o con barba crece al 75 %. La causa de una muerte de hambre (`needs.ts:63-84`) cuenta casillas y no nombra manos, semilla, peste ni lo que falta (cimiento 16). Una función del núcleo, `huertosOf(sim).porQueFalta()`, que diga lo que más le faltó a la comida de los bancales, y que la usen esos cuatro textos.
- **CA:** pruebas: en un desierto con riego a mano, la carta da el porcentaje real del bancal (no 25 %). Una muerte de hambre con bancales sin sembrar por falta de semilla dice "no había semilla". Otra con peste brotada nombra la peste. Otra sin granjeros dice que faltaron manos.

### CIE6-04 · Sin núcleo en el bundle de la pantalla · P1 · S
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- `main.ts:5` importa `huertos-demo.ts`, que trae `core/sim` y `systems/huertos`: +112 KB en `main-*.js` (+30 KB en gzip). Separar la geometría de `demoHuertosAt` en un archivo sin importaciones del núcleo, o cargarla con `import()` solo con `?demo=huertos`.
- **CA:** `main-*.js` ≤ 265 KB en `npm run build`. Un chequeo (prueba o script del build) falla si `main-*.js` contiene un texto propio del núcleo.

### CIE6-05 · Un solo recuento de huertos · P1 · M
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- `farms.ts` (`countSlice`) y `huertos.ts` (`rebuild`, `waterPct`) recorren las mismas páginas con dos reglas de "seco", y los textos leen la vieja. Que `farms`, `farmsDry` y `farmsSurface` salgan de los bancales; que el gasto de agua de la cuenca (`noteFarm`) cuente los bancales sembrados; que `farms.ts` quede solo con `waterNear` (o se mude a `agua.ts`). Las partidas viejas siguen cargando el bloque `sistemas`.
- **CA:** `grep countSlice src` vacío. `farmsDry` coincide con los bancales cuya condición que falta es el agua. `guardar-seguir.test.ts` y `huertos.test.ts` en verde. La partida v5 de la fase 5 carga.

### CIE6-06 · La lente 🌱 ve la acequia y el pozo · P1 · S
- `farmWaterMask` (`worker.ts:1141`) y `farm-water.ts` miran solo el agua de las casillas; `farmBasin` sí cuenta lo que riegan la acequia y el pozo. Pasarle a la máscara lo que riegan las obras del agua.
- **CA:** prueba: una casilla lejos del agua pero junto a una acequia con agua sale "con agua" en la máscara y en la tarjeta del bancal.
- ✅ **Hecho (fd3d7c9, 2026-12-19).** `farmWaterMask` suma `markFarmSources` (pozos y acequias con agua y su radio). Prueba en `agua-obras.test.ts`: la casilla lejos del río pasa de 0 a 1 en la máscara cuando la acequia lleva agua.

### CIE6-07 · `familyOutlook` sin rehacerse cada 10 ticks · P2 · M
- Es el 81 % de `eventos-encargos` (132–140 µs por tick con 500 N0 + 10 000 N1, el sistema más caro). Rehacerlo solo si cambió algo que pesa (un `familyVersion` en `People`: nacimiento, muerte, pareja, luto, cumpleaños) o una vez por día.
- **CA:** `grande-node.ts 128`: `eventos-encargos` < 30 µs por tick. Huellas de `guardar-seguir.test.ts` iguales, o el cambio registrado en `decisiones.md` si la métrica pasa a ir un día atrasada.
- Sin hacer (2026-12-19): toca `people/` (`familyVersion`), que esta vez cae junto a lo de sociedad de otro agente; mejor después de unir.

### CIE6-08 · El bench mide los huertos vivos · P2 · S
- `grande-run.ts` no tiene bancales; con 1 200 casillas, `asignacion` pasa de 42 a 96 µs por tick. Agregarlos (como `huertos.test.ts:185`) y mostrar `huertos` y `asignacion`.
- **CA:** la tabla del bench tiene esas columnas. David corre el bench en su teléfono tras CIE6-07 y el resultado queda en `decisiones.md`.
- Sin hacer (2026-12-19): va después de CIE6-07 y necesita el teléfono de David.

### CIE6-09 · Demos fuera de los bundles del juego · P2 · S–M
- `worker.ts:39-43` importa `agua-demo`, `obras-demo` y `huertos-demo`, y atiende los mensajes `demo_*` siempre; `main.ts:2704-2763` tiene los ganchos. Pasarlos a `client/demos.ts` y `client/demos-worker.ts`, cargados con `import()` solo con `?demo=`.
- **CA:** el worker del juego no contiene los textos de las demos (búsqueda en `dist`). Sin `?demo`, un mensaje `demo_*` no cambia la partida (prueba del worker o de `protocol`).
- Sin hacer (2026-12-19): mueve mucho de `main.ts` y `worker.ts`, que hoy tocan varios agentes a la vez; mejor en una sesión sola.
- **En parte (623221b, 2026-12-19, bundle de la pantalla):** la pantalla ya carga sus demos con `import()` desde `src/client/demos.ts` (salvo `saber` y `cronica`, que se meten en el flujo de los datos y cuyos datos ya iban aparte); `revisar-bundle.mjs` falla si `main-*.js` lleva textos de las demos. Falta el lado del worker (`demos-worker.ts`).

### CIE6-10 · Cortar `main.ts`, `worker.ts`, `protocol.ts` y `render.ts` por dominio · P2 · M
- Crecieron +604, +425, +210 y +628 líneas desde el cierre de la fase 6, y fueron el punto de choque de las uniones. `client/tarjeta-data.ts` y `client/almacen-data.ts` (como `cronica-data.ts`); en `protocol.ts`, tipos por dominio en archivos aparte; en `render.ts`, el dibujo de bancales, agua y obras en archivos propios.
- **CA:** ningún archivo de `src/client` ni `protocol.ts` crece en la próxima fase más de 150 líneas. Build y pruebas en verde.
- Sin hacer (2026-12-19): por lo mismo que CIE6-09.

### CIE6-11 · Una partida de la fase 6a entre las de prueba · P2 · S
- Agregar `testing/partidas/v5-fase6a.bin.gz` (armada en `2cb0a48`, semilla 21, 300 días; hay una en la carpeta de la sesión de la auditoría, `aud6z/v5-fase6a.bin`) y su prueba. Mirar también si la semilla de una partida convertida alcanza para los bancales nuevos: en esa partida, a los 60 días solo 1 de 5 bancales estaba sembrado.
- **CA:** prueba: carga, los huertos pasan a bancales, misma huella al guardar y a los 5 días.
- ✅ **Hecho (806fe29, 2026-12-19).** `testing/partidas/v5-fase6a.bin.gz` y `partida-fase6a.test.ts`: carga, sus huertos pasan a bancales y guardar y seguir da la misma huella al cargar y a los 5 días. No se miró cuántos bancales quedan sembrados a los 60 días.

### CIE6-12 · Prueba que fija el orden de las tablas guardadas por índice · P2 · S
- `THOUGHTS`, `JOB_*`, `Hand`, `HechoTipo` y `DESCUBRIMIENTOS`: una lista fija de ids por tabla. Agregar al final pasa; insertar, quitar o mover falla, con el mensaje "el orden se guarda".
- **CA:** la prueba falla si se inserta un pensamiento en medio de `THOUGHTS`.
- ✅ **Hecho (806fe29, 2026-12-19).** `src/core/orden-guardado.test.ts`: lista fija de ids de `THOUGHTS`, `DESCUBRIMIENTOS` y `HAND_NAMES` (agregar al final pasa; insertar, quitar o mover falla con "el orden se guarda"), números de cada `JOB_*` y de `HechoTipo`.

### CIE6-13 · `CLAUDE.md` con la 6f y "menos pausas" · P2 · S
- Agregar `systems/huertos.ts` (bancales, bloque `huertos`, `settleHooks`), `autopause.ts`, el papel de `farms.ts`, `agua-ui.ts`, `pausa-ui.ts` y la lista de `?demo=`.
- **CA:** cada archivo de `src/core/systems` y de `src/client` que no es prueba aparece en "Estructura".
- ✅ **Hecho (806fe29, 2026-12-19).** "Estructura" nombra cada archivo de `src/core/systems` y de `src/client` que no es prueba, `autopause.ts` y la lista de `?demo=`.

### CIE6-14 · Borrar lo que no se usa · P3 · S
- `nivelPalabra` (`agua-obras.ts:1174`), `SIN_SITIO` (`content/obras.ts:128`) y los parámetros sin uso (`content/comercio.ts:223` y `:244`, `seasons.ts:74`). `fuenteAgua` y `aguaDisponible` (`agua.ts:645-679`): que usen `farmBasin` y que la tarjeta del bancal diga de dónde llega el agua, o borrarlos.
- **CA:** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` sin avisos nuevos. Ninguna exportación de la fase sin uso fuera de las pruebas.
- ✅ **Hecho (fd3d7c9, 806fe29, 2026-12-19).** Fuera `nivelPalabra`, `SIN_SITIO` y `aguaDisponible`; `fuenteAgua` la usa la tarjeta del bancal ("Le llega del río por la acequia."); parámetros sin uso con `_`. **Queda:** los dos de `content/comercio.ts` (lo toca el agente del comercio).

### CIE6-15 · La mano del granjero y de las obras del agua · P2 · S
- `hand.ts` no tiene mano para sembrar, cosechar, escardar, regar, rehacer la cama, la nasa, el pozo, la acequia ni tapar (cimiento 19; lo revisa `fase-6-vista.md`).
- **CA:** `hand.test.ts` cubre esos trabajos. La fila de manos de `art.html` las muestra en gris a 24 px.
- ✅ **Hecho (806fe29, 2026-12-19).** `hand.test.ts` cubre sembrar, escardar, cosechar, la cama (cargar), la nasa (cesto), pozo, acequia y tapar (barro). Regar espera el odre o la vasija de la 6g (ficha G4).

### CIE6-16 · Orden en los bits de la mano y en el backlog · P3 · S
- La mano ocupa los bits 4–7 y 12 de `A_FLAGS`, con `FLAG_BED` en medio: pasarla a 5 bits seguidos la próxima vez que cambie el protocolo. Marcar ✅ en AUD6A-01 a 05, 07 y 09 a 17 (resueltos en `decisiones.md:1551`). Una nota en `diseno.md:1982` que remita a `decisiones.md:1509` (remedios en el tramo 2).
- **CA:** `handFlags` y `handOfFlags` sin rama para el bit alto. Backlog sin tareas resueltas sin marcar.
- ◐ **En parte (2026-12-19).** Los AUD6A resueltos quedan marcados y la nota de los remedios ya estaba en `diseno.md`. **Falta:** la mano en 5 bits seguidos, la próxima vez que cambie `A_FLAGS`.

## Cierre fase 6 · vista

Informe: `docs/revisiones/fase-6-vista.md` (2026-12-19, commit `34daf13`). Cimiento 19. El P0 (VIS6-01, la 6b sin fichas) quedó cerrado en documentos: fichas en `docs/diseno.md`, "Fichas de la 6b, escritas al cierre de la fase 6".

### VIS6-01 · Fichas de la 6b · P0 · S
- La 6b (cuencas, sed, nasa, pozo, filtraciones, crecida) se programó sin fichas de la plantilla de "Descubrimientos que se ven".
- **CA:** tabla de fichas en la sección del agua de `docs/diseno.md`, con *Falta* por cosa.
- ✅ **Hecho (2026-12-19).** Escritas por el agente de vista en el cierre. Lo que piden en *Falta* está en VIS6-05, CIE6-01, CIE6-15 y la 6g (G7, G9).

### VIS6-02 · Lo que se olvida no miente: horno, círculo y estantes · P1 · S
- ✅ **Hecho (2026-12-19).** Commit 4a809ee (unido en 043fe6a).
- Con "Horno de barro", "Ronda de los mayores" o "Despensa de roca" olvidados, el objeto queda pero la tarjeta sigue diciendo que da su efecto: el horno ya no da la ración (`stoneage.ts:1360` pide el saber) y el círculo ya no parte el rencor (`people.ts:1317`). Los estantes siguen actuando sin saber y sin nada que lo muestre.
- Textos de olvido en `OBJETO` (`content/vista.ts`), como `vasijas.olvidado` y `TABLA.olvidada`: "Nadie sabe ya hornear: el horno queda frío" (y se dibuja sin brasa en la boca), "Nadie recuerda la ronda: el círculo es solo piedras". Para los estantes, decidir: o se gastan sin quien los arregle (pierden un quinto por año hasta no servir) o siguen sirviendo, y la tarjeta lo dice.
- **CA:** prueba: con cada saber quitado, `tarjetaEn` devuelve un texto distinto que no nombra el efecto; captura de `?demo=vista` con un saber olvidado.

### VIS6-03 · Sin "(fase 6f)" a la vista del jugador · P2 · S
- `seVe.vista` de `huerto` y `hongo_luz` (`content/saber.ts:132`, `:528`) termina en "(fase 6f)" y el Libro de inventos lo muestra.
- **CA:** prueba de contenido: ningún `seVe.vista` contiene "fase" ni un número de fase.
- ✅ **Hecho (806fe29, 2026-12-19).** Sin "(fase 6f)" ni "(fase 6g)" en ninguna `vista`; `seve.test.ts` falla si una vuelve a nombrar una fase.

### VIS6-04 · Contar la deuda escondida · P2 · S
- `seve.test.ts` cuenta solo los saberes sin `vista`. Sumar a `SeVe` un campo `invisible` (el efecto que todavía es un número: "+15 % al excavar") y una segunda cuenta con su tope. Hoy: galería, acequia (`huerto_riego`), piedra pulida (×1,5) y luz fría (no alumbra).
- **CA:** `DEUDA_ESCONDIDA_TOPE = 4` con el mismo trinquete; baja con la 6g (piedra pulida) y con la decisión de VIS6-07.
- ✅ **Hecho (806fe29, 2026-12-19).** `SeVe.invisible` dice lo que da un saber sin verse (galería, hongos de luz); `seve.test.ts` lo cuenta con su tope (`DEUDA_ESCONDIDA_TOPE = 2`, solo baja) y la deuda de vista bajó a 3.

### VIS6-05 · Las obras del agua muestran el olvido · P2 · M
- Sin "Cuerda trenzada", "Galería apuntalada" o "Acequia de piedra", nasa, pozo y acequia siguen iguales para siempre. La acequia se embarra en una estación sin quien la limpie (se dibuja con barro, riega la mitad, la tarjeta dice por qué); la nasa y el pozal se gastan (6g, fichas G7 y G9).
- **CA:** partida armada: olvidar la acequia y a los 30 días el canal se ve embarrado y su tarjeta dice "nadie sabe limpiarla".
- Sin hacer (2026-12-19): el barro de la acequia y el desgaste de la nasa y el pozal son de la 6g (fichas G7 y G9); va con ellas.
- ✅ **En parte (e0fda2e, 6g tramo 2, 2026-12-19):** la nasa se gasta y se remienda con cuerda (o se deshace sin quien sepa) y el pozal se gasta y se cuelga otro; las dos tarjetas dicen su tramo. Queda el barro de la acequia.

### VIS6-06 · La mano del granjero · P1 · S
- Es CIE6-15. Siluetas propuestas en la ficha G4 de la 6g (azada de lasca para sembrar y escardar, hoz de lascas con el cesto para cosechar, "cargar" para la cama, odre o vasija de agua para regar): si se hace antes de la 6g, sin tinte; la 6g les suma material y grado.
- **CA:** las de CIE6-15 y V6F-16 de `docs/diseno.md`.
- ✅ **Hecho (806fe29, 2026-12-19)** con CIE6-15: azada, hoz, cargar (cama), cesto (nasa) y barro (tapar). Regar espera el odre o la vasija de la 6g (ficha G4).

### VIS6-07 · El surco: se ve o se decide · P1 · S–M
- La 6f volvió a cablear el surco en los bancales (×1,25 por cosecha y escarda en la mitad: `huertos.ts:811`, `:879`, `:1155`) sin las hileras ni las cepas de su ficha, y no lo anotó en su "Queda". Lo mismo con `huerto_riego` de la acequia, que la 6b dejó a la 6f.
- Hacer las hileras (variante de la cama del bancal y "se escarda en hileras" en la tarjeta) o registrar en `decisiones.md` por qué el número queda y hasta cuándo. Para `huerto_riego`: o la acequia vuelve "bien" el agua de los bancales de su lado (ficha 6f) y el multiplicador se borra, o se registra.
- **CA:** captura de un bancal con surco distinto de uno sin surco, en gris; o la entrada en `decisiones.md`.
- ✅ **Decidido y hecho (806fe29, 2026-12-19).** Se queda el número y se dice: el "¿Por qué?" de cada bancal trae "🌾 …del surco" (o de la luz fría). Las hileras dibujadas quedan en el `pendiente` del surco. Decisión "Backlog de jugabilidad, vista y pruebas" en `decisiones.md`.

### VIS6-08 · La acequia en gris · P3 · S
- En gris, el canal con agua es una fila de segmentos claros sobre pasto claro. Borde oscuro de 1 px a cada lado del cauce.
- **CA:** captura en gris de `?demo=agua` con la acequia distinguible del pasto.
- ✅ **Hecho (fd3d7c9, 2026-12-19).** Contorno oscuro bajo el gris y cada tramo sale del centro de la casilla anterior (sin huecos ni dobles): se lee en gris contra la tierra.

### VIS6-09 · El nombre del saber dice lo que es · P3 · M
- El Libro de inventos nombra cada saber con `lengua.name` sin relación con el saber ("Asar en la brasa" → «la Luz del Invierno»). Campo `concepto` (propuesto en "Eras futuras") con el significado que arma el nombre.
- **CA:** la traducción de cada nombre del Libro contiene la palabra de su concepto.
- Sin hacer (2026-12-19): necesita el campo `concepto` de "Eras futuras" y tocar la lengua (`GEN_VERSION`); queda para quien haga la lengua del Libro.

### VIS6-10 · El rincón de tallado no se arma dos veces en la crónica · P3 · S
- Semilla 2026: "armó su rincón de tallado junto a la hoguera, como había pedido" en el año 1 y en el año 2. O es un hecho de una vez, o el segundo dice "volvió a armar".
- **CA:** prueba con `playEras(2026, 3)`: un solo hecho, o el segundo con otro texto.
- ✅ **Hecho (806fe29, 2026-12-19).** El rincón de tallado tiene su texto de segunda vez (`PROPUESTA_TALLADO.cronicaOtra`) y su hecho lleva `s: "obra:tallado"`; prueba en `obras.test.ts`.

### VIS6-11 · El pez más grande en la crónica · P3 · S
- El catálogo de los 27 pide el pez más grande pescado como hecho; no está.
- **CA:** prueba: una pesca con tanda mayor que todas las anteriores deja un hecho (como mucho uno por año).
- ✅ **Hecho (fd3d7c9, 2026-12-19).** Cuando la nasa o la pesca traen más que nunca (en otro año), la crónica lo anota (`agua:pez`, `PEZ_GRANDE`); `pezMax` y `pezAnio` van en el bloque del agua (opcionales: partidas viejas cargan). Prueba en `agua.test.ts`.

### VIS6-12 · Lo que dejan las rarezas · P3 · tramo 2 de la 6g
- Desenlaces que dejan una cosa (colgante de ámbar, hueso en la pared, aguja imantada) solo dejan texto. Con las piezas con nombre de la 6g, que sean piezas de verdad (en la mano, en la pared, en la crónica).
- **CA:** en la 6g tramo 2, el desenlace "colgante" crea una pieza con nombre que se ve en la ficha de su dueño.
- Sin hacer: es del tramo 2 de la 6g (piezas con nombre).

## Cierre fase 6 · jugabilidad

Informe: `docs/revisiones/fase-6-jugabilidad.md` (2026-12-19, commit `34daf13`). Sin P0 de jugabilidad. Lo que ya anotaron la auditoría (CIE6-xx) y la vista (VIS6-xx) no se repite: los multiplicadores sin vista están en VIS6-04 y VIS6-07.

### REV6C-01 · El Registro de la crónica se pone al día al abrirlo · P1 · S
- `src/main.ts`, `showReaderTab`: pide el registro solo `if (request && !reader.reg)`, y `reader.reg` se borra solo al cambiar el filtro, la persona o la semilla. En la partida de prueba, en el año 2 el Registro mostraba todavía "20 hechos" y el último era del día 8 del año 1.
- Pedir siempre con la versión (`v`) al abrir el lector o la pestaña; `answerCronica` ya responde `null` si no cambió nada. Otra opción: borrar `reader.reg` cuando la versión de la crónica difiere.
- **CA:** prueba de pantalla o de Playwright: abrir el Registro, correr 5 días con un hecho nuevo, volver a abrirlo y ver el hecho nuevo arriba, con la cuenta de hechos mayor.
- ✅ **Hecho (2026-12-19).** `pedidoRegistro` (`cronica-ui.ts`) pide siempre al abrir el lector o la pestaña, con la versión de la primera página que se ve (`reader.regV`) o sin ella si no hay nada; el worker no responde si no cambió nada. Prueba en `cronica-ui.test.ts` (sin cambios no responde; con un hecho nuevo llega arriba y la cuenta sube). Playwright 384×832: de "4 hechos" a "6 hechos" con el del día 3 arriba al volver a abrir.

### REV6C-02 · El costo del huerto sale de `FARM_COST` · P1 · S
- `FARM_COST = 2` (`src/core/sim.ts:467`), pero `index.html:80` dice "5 🪨 por casilla", `src/client/stone-ui.ts:219` "Huertos (5 por casilla)" y el tip de 🌱 "Cada casilla gasta cinco piedras".
- Armar los tres textos con `FARM_COST` (o con un texto común en el cliente que lo lea del protocolo).
- **CA:** prueba de contenido: ningún texto del cliente dice un costo de huerto distinto de `FARM_COST`; cambiar `FARM_COST` a 3 cambia los tres textos.
- ✅ **Hecho (2026-12-19).** `FARM_COST` vive en `systems/tuning.ts` (sim.ts lo reexporta) para que la pantalla lo lea sin el núcleo. El menú (`farmCostLabel`, en `#farm-cost`), el almacén (también hogueras y herramientas con `HEARTH_COST` y `TOOL_STONE`) y la pista (`piedrasEnPalabras`: "dos piedras") salen de él; el `FARM_STONE` de main.ts también. Prueba en `stone-ui.test.ts`, con `FARM_COST = 3` simulado.

### REV6C-03 · El saber dice qué le falta para verse · P1 · S
- Muescas, barro cocido, ahumadero, horno, estantes y círculo solo aparecen con una hoguera encendida (o en su lugar). En la partida sin hoguera, "Muescas de cuenta" (día 41) y "Barro cocido" (día 59) entraron al Libro sin objeto, sin momento y sin decir por qué.
- En el Libro y en el Saber, un renglón "Todavía no se ve: falta una hoguera encendida" (un campo `sirve` o `requiere` en `seVe`). El momento de primera vez sale cuando el objeto aparece, como hoy.
- **CA:** prueba de pantalla: con el saber aprendido y sin hoguera, el Libro muestra el renglón; al encender una hoguera el objeto aparece, sale el momento y el renglón se va.
- ✅ **Hecho (2026-12-19).** `Vista.faltaVerse(unlocks)` (núcleo, por las llaves conteo, conserva, vasijas, horno, almacen y consejo) da "Todavía no se ve: falta una hoguera encendida." (`FALTA_VERSE` en `content/vista.ts`) si el objeto no está y no hay hoguera encendida. Viaja como `falta` en la página del Libro y en el saber del panel (renglón ⏳ en ámbar). La foto del saber se rearma también cuando se enciende o se apaga la última hoguera. Prueba en `vista3.test.ts` (los seis, el Libro, y al encender: objetos, primeras veces y sin renglón).

### REV6C-04 · Bench en el teléfono después de la 6c · P2 · S (David)
- La última medida en el teléfono es de antes del tramo 2 de la 6c (192×192×24: 6 ticks de más de 8 ms). Con la carga de la máquina, la prueba de costo de huertos llegó a 8,36 ms contra 8 (sola pasa).
- **CA:** entrada en `decisiones.md` con `bench.html` en el teléfono de David sobre `main` (con los huertos vivos, ver CIE6-08) y ✅ o el tick que falla.
- Sigue abierto (2026-12-19): necesita a David con el teléfono.

### REV6C-05 · La tarjeta del bancal no se contradice · P2 · S
- El renglón usa el porcentaje y las causas guardadas (`b.pct`); el "¿Por qué?" calcula `factors()`/`conditions()` en el momento (`src/core/systems/huertos.ts`). En `?demo=huertos`: "Crece al 100 %: no le falta nada" con "Cuidado: mal. 13 días sin escardar", y "Nadie lo cuida: faltan manos" con "Escardado hoy".
- La peste en la tarjeta ("Mosquilla en señal: cosechar antes de 2 días") no dice su causa; solo la carta la dice (`CAUSAS_PESTE`, `whyText`).
- Un solo cálculo para el renglón y el "¿Por qué?", y la causa de la peste en la tarjeta.
- **CA:** prueba: en los 10 bancales de la demo, el factor que limita según el "¿Por qué?" es el que nombra el renglón; un bancal con peste tiene su causa en la tarjeta.
- ✅ **Hecho en parte (2026-12-19).** El renglón, los días que faltan, el icono y el "¿Por qué?" salen del mismo `conditions()` hecho al leer (no de `b.pct`, la medida del día que hizo crecer). Prueba en `huertos.test.ts` con los 10 bancales de la demo. **Falta:** la causa de la peste en la tarjeta y "Nadie lo cuida" junto a "Escardado hoy" (línea 3 con `b.carer`).
- ✅ **Lo que faltaba, hecho (806fe29, 2026-12-19).** La peste en la tarjeta dice por qué llegó (`TEXTOS.pesteCausa`, la misma causa que la carta) y "Escardado hoy" solo sale si alguien lo escardó (si no, "Todavía sin maleza"). Pruebas en `huertos.test.ts`.

### REV6C-06 · Botones del trato de 44 px · P2 · S
- Los botones de cada renglón de la carta del trato miden 152×40 px en 384 px.
- **CA:** `?demo=trato` en 384×832: ningún botón de la carta mide menos de 44 px de alto.
- ✅ **Hecho (2026-12-19).** `.tr-l` a 44 px (y 2 px entre renglones en vez de 4): en `?demo=trato` a 384×832 los renglones miden 152×44 y la carta sigue sin desplazar.

### REV6C-07 · La peste del bancal se ve en gris · P2 · S
- En gris, la mosquilla y el moho en señal casi no se distinguen de un bancal sano (`demo/huertos/384-bancales-gris.png`).
- Una forma (puntos oscuros, borde cortado) además del tinte.
- **CA:** captura en gris de `?demo=huertos` con el bancal en señal distinguible a simple vista.
- ✅ **Hecho (fd3d7c9, 2026-12-19).** Moho y mosquilla en señal llevan un borde de rayas claras (en brote, cortado): se distingue en gris en `?demo=huertos` (captura en la carpeta de la sesión).

### REV6C-08 · Menos cosas encima del mapa en 384 px · P2 · M
- Con Encargos abierto, la barra de pendientes, el registro y la tira del momento a la vez, queda libre menos de la mitad del mapa. El toast "Nueva idea" cae encima de Encargos. La piedra del trato y el campamento quedaron tapados por el texto del registro.
- Encargos se pliega solo cuando sale una tira o una carta; el registro se acorta a 2 renglones mientras hay tira; los toasts no tapan los paneles.
- **CA:** captura de 384×832 con todo eso a la vez y al menos el 60 % del mapa libre.
- ✅ **Hecho (806fe29, 2026-12-19).** Con la tira de primera vez: Encargos se pliega a su título, el registro baja a 2 renglones sobre la tira y los avisos salen abajo, sobre la barra de herramientas. Medido con Playwright en 384 × 832: mapa libre del 45 % al 57 % de la pantalla (unos 4/5 del mapa entre las barras fijas, que ocupan el 29 %).

### REV6C-09 · Textos que se contradicen o asustan · P2 · S
- Carta del asino: "Te lo piden", "Empiezan mañana" y "no los empiezan sin tu sí" en la misma carta.
- `src/client/pending.ts:155`: "Brunilda Hondo está herido grave" (sin concordancia de género).
- `src/client/lore-ui.ts`: en un clima sin invierno dice "en este lugar no hiela" y debajo "⚠ No alcanza: la comida cubrirá 2 de 15 días de invierno". Sin invierno no va el aviso.
- El tip "Elige 🪜 Escalera…" sale después de haber puesto una escalera.
- **CA:** pruebas de texto de las cuatro: la carta dice una sola cosa sobre cuándo empiezan; "herida" con una persona femenina; sin aviso de invierno donde no hiela; el tip no sale si ya hay escalera.
- ✅ **Hecho en parte (2026-12-19).** "herida grave": el worker manda `fem` en `injured` (sexo de People) y Pendientes concuerda. Sin invierno que hiele (`cold[3]` falso), ni el almacén ni la ficha ❄ junto a la comida hablan del invierno (la falta de comida la avisa Pendientes). Pruebas en `pending-hints.test.ts` y `lore-ui.test.ts`. **Falta:** la carta del asino y el tip de la escalera.
- ✅ **Lo que faltaba, hecho (806fe29, 2026-12-19).** La carta que pregunta dice "Empiezan cuando digas que sí" (`PIDEN.cuando`) y poner una escalera da por vista la pista de la escalera (`hints.done`). Pruebas en `obras.test.ts` y `pending-hints.test.ts`.

### REV6C-10 · Las demos muestran lo nuevo · P3 · S
- En `?demo=vista` y `?demo=agua` la cámara no se centra en lo que se muestra. En `?demo=rarezas`, `forzar` no dispara madera que brilla, niño de la caverna ni animal al fuego (faltan condiciones), así que no se pueden revisar.
- **CA:** cada demo abre con la cosa nueva en el centro de la pantalla de 384 px; `?demo=rarezas` saca una carta de cada rareza.
- ◐ **En parte (806fe29, 2026-12-19).** `?demo=vista` y `?demo=agua` abren con la hoguera o la obra en el centro de 384 px (captura). **Falta:** que `forzar` de `?demo=rarezas` saque madera que brilla, niño de la caverna y animal al fuego: piden condiciones del lugar (leña, caverna, fieras) que la demo tendría que armar; forzarlas sin ellas haría un "¿Por qué?" falso.

### REV6C-11 · "Lugar para" cuenta solo lugares de dormir · P3 · S
- Colonos dice "Lugar para 813 (vivos 7)": cuenta el espacio abierto natural.
- **CA:** prueba: en una partida nueva, "Lugar para" es igual a los jergones, nichos y camas más el corro, no a las casillas abiertas.
- ✅ **Hecho (806fe29, 2026-12-19).** "Lugar para dormir: N (vivos M)" con los jergones y nichos hechos (`Obras.lugaresDormir`); el corro no cuenta (no tiene sitios fijos). Prueba en `obras.test.ts` y `lore-ui.test.ts`.

## Review del diseño (2026-12-19)

Salen de `docs/revisiones/diseno-review-2026-12.md`. El código no se tocó en el review.

### DREV-01 · Prueba de las 100 semillas de los sucesos raros · P1 · M
- La huella de la 6d (un suceso por década, señal antes del daño) se midió en pocas semillas.
- **CA:** prueba lenta repartida en partes (`parte(...)`) con 100 semillas; corre en Actions; la media queda entre 0,5 y 2 sucesos por década y ninguno sin señal.
- ◐ **Prueba lista (a9aa30c, 2026-12-19); falta su corrida en Actions.** `events/rarezas/huella.slow.test.ts` y sus 10 tandas (grupo "rarezas"). Para acercarse a la meta: testigo con lazo, carácter del lugar más marcado y ritmo 150 % (decisión "Backlog de jugabilidad, vista y pruebas"). Medido aquí en 25 semillas: parecido de los sucesos raros 0,03, 1,1 por década, 14 de 25 con 3 propios; la cuenta a 100 da cerca de 51 %, en el borde. Si Actions da menos de 50, hace falta más catálogo (6d, tramo 2).
- ✅ **Hecho (2026-12-19, rama arreglo-lentas-rarezas-frio).** En Actions la primera corrida dio 16 de 100; con el segundo lote del catálogo (`src/content/rarezas2.ts`, 15 detonantes), ritmo 4, el mismo peligro cada 3 años como mucho y el lugar en cualquier nivel: 54 de 100 con 3 propios, 1,84 por década, parecido 0,026; tras la batería sobre 623a107 (49), con testigo en todos los sucesos y 13 desenlaces más según la persona: 65 de 100, 1,82 por década, parecido 0,019 (decisión "Pruebas lentas: frío de los mayores y huella de los sucesos raros").

### DREV-02 · Saber y eras con varias ciudades · P1 · M (7b)
- Reglas propuestas en `docs/diseno.md` ("Eras" y "Árbol tecnológico", párrafos "Estado y ganchos").
- **CA:** la 7b registra en `decisiones.md` si las confirma; prueba: una ciudad sin portador no puede hacer ni reparar lo que pide ese saber; la mudanza de un portador lo lleva.
- ✅ **Hecho (2026-12-19, 7b tramo 2, commit 0759b45).** Reglas confirmadas en `decisiones.md` ("Fase 7b, tramo 2", punto 7). La era suma gente, comida, nacidos y saberes clave de las dormidas (`puebloDe` en `eras/meters.ts`); instituciones y estabilidad, de la principal. Pruebas en `ciudades2.test.ts` (sin portador no hay clave; la mudanza la lleva).

### DREV-03 · Fase 6c-3: bloques que duermen · P1 · L
- Bloques de 16 × 16 × 1 que duermen, marco 384 × 384 × 64, generador por bloque, mosaicos, guardado v6 por partes.
- **CA:** la "Lista cuando" de la 6c-3 en `docs/diseno.md`; se hace antes de agrandar el mapa o de pasar de dos ciudades.
- ◐ Tajada 1 (guardado v6 por partes, solo bloques tocados, autoguardado que escribe solo lo que cambió): hecha, commit en la rama de la 6c-3 (ver decisiones, "Fase 6c-3, tajada 1"). Medido: el mapa de 192 × 192 × 24 guarda ~4 KB; el autoguardado con 500 N0 + 10 000 N1 escribe ~210 KB (sobre los 150 KB por "personas" y "vivo": guardarlos por columnas o por persona). Faltan bloques que duermen en memoria, marco y ventana, generador por bloque, mosaicos, "el fondo se abre al bajar" y "tomar tierra".

### DREV-04 · Fase 6b-3: aire, viento y lo que faltó del agua · P2 · L
- Humo y chimenea, viento en la tarjeta, cisterna, desagüe, acequias entre niveles, acequia que se embarra.
- **CA:** la "Lista cuando" de la 6b-3 en `docs/diseno.md`.
- ✅ **Hecho (1da4579, 2026-12-19).** `systems/aire.ts` (humo por cuarto, chimenea sola con su causa o pedida desde 🔨 Hogar, viento del lugar y del día) y en `agua-obras.ts` cisterna (🔨 Campo), desagüe, acequias que bajan por grieta o escalera y la acequia embarrada; Demoler quita chimenea y cisterna. Condición confirmada en `docs/diseno.md`; decisión en `docs/decisiones.md` ("Fase 6b-3"); pruebas en `aire.test.ts` (19).

### DREV-05 · `huerto_riego` se ve o sale · P2 · S (6f tramo 2)
- El saber escondido multiplica el riego sin señal en pantalla (cimiento 19).
- **CA:** el "¿Por qué?" del huerto muestra el renglón del saber, o el multiplicador se quita; registrar la decisión.
- ✅ **Hecho (806fe29, 2026-12-19).** Se queda y se ve: el bancal seco dice "Lo que saben de acequias lo sube del X al Y %"; prueba en `huertos.test.ts` (desierto).

### DREV-06 · Hechos de la crónica con tipo propio · P2 · M
- Hoy 25 usos de `HechoTipo.Otro` con prefijo `familia:clave` en `s`.
- **CA:** tipos propios para rareza, obra del agua, huerto y trato (subiendo el `FORMAT` del bloque si hace falta, con carga de lo viejo), o un filtro por prefijo documentado en `cronica/api.ts` con prueba.
- ✅ **Decidido y hecho (fd3d7c9, 2026-12-19).** En vez de tipos nuevos, la familia va al comienzo de `s` y `ConsultaHechos.prefijo` filtra (lista en `cronica/api.ts`); prueba en `cronica.test.ts`.

### DREV-07 · Sucesos raros en ciudades dormidas · P2 · M (7b)
- **CA:** una ciudad que no se mira puede tener su suceso (resumido, con su señal en "Mientras no estabas"); prueba con dos ciudades.
- ✅ **Hecho (2026-12-19, 7b tramo 2, commit 0759b45).** Fiera, derrumbe y crecida en la dormida (`rarezaDormida`): cambian el resumen, llegan como "Noticias de…" con el retraso del mensajero y al despertar dejan su hecho en la crónica de esa ciudad y en "Llegas a". Prueba en `ciudades2.test.ts`.

### DREV-08 · Volver a medir ECON-01 con bancales y comercio · P2 · S
- **Medido aquí (2026-12-19, con la despensa llena de REV7B-01/ECON-01, commit 0b7be96):** las 10 partes de `comida` de a una, 20 semillas: la banda normal queda entre 13,4 y 48,2 días (antes 13,4 a 59,6), peste en las 20 descuidadas. Falta confirmarlo en Actions con la batería.
- **CA:** la banda de comida de ECON-01 se mide de nuevo en 20 semillas con bancales y tratos; resultado anotado en `decisiones.md`.
- Sin correr aquí (2026-12-19): las partes de `comida` son lentas y la máquina está cargada; corre en Actions con la batería de la fase.

### DREV-09 · Niveles de dificultad con el director de la fase 8 · P3 · M
- La sección "Dificultad" no tenía fase; queda en la 8.
- **CA:** la fase 8 trae los niveles con sus números y una prueba que compare la dureza entre niveles.
- ✅ **Hecho (2026-12-22, rama `fase8-mundo`, commit 6b8af05).** Calmo, clásico y caótico (`src/content/dificultad.ts`) se eligen al fundar; clásico = lo de antes (mismo stateHash); "la dureza crece de calmo a caótico (DREV-09)" en `src/core/exterior/exterior.test.ts`. Decisión "Fase 8: mundo exterior, rumores, huestes y dificultad".

### REV7B-01 · Fidelidad de la ciudad dormida tras la 6g · P1 · M (7b)
- ✅ **Hecho (2026-12-19, commit 0b7be96).** Se mide contra la media de tres futuros despiertos y la persistencia (por semilla: 15 % o persistencia + 10 puntos, tope 30 %; panel de 6 semillas con media < 15 %), perfil de comida sin bajones y nacimientos que no bajan de lo que esperan las parejas. Decisión "Fidelidad de la ciudad dormida: contra varias partidas".
- Las partes lentas de la fidelidad (semillas 2026, 7, 42) fallan ya en main antes del tramo 2: gente 20 / 12,5 / 0 %, comida 20 / 23 / 16 % (umbral 15 %). Repetir el año 2 tal cual también falla por 17-24 % en 5 de 8 semillas: la colonia despierta cambia mucho de un año al siguiente desde la 6g. Detalle en `decisiones.md` ("Fase 7b, tramo 2", "Fidelidad").
- **CA:** decidir y registrar cómo se mide (contra la persistencia: lo dormido no peor que repetir el año; o la media de varias semillas) y que las partes lentas pasen.

### SOC-01 · Deuda de vista de la sociedad (tramo 1) · P1 · S (7, tramo 2)
- ✅ **Hecho (2026-12-19, fase 7 tramo 2, commit 6a9e958).** Piedra del habla junto al círculo, anillo del rito, bandera de lo disputado y muescas de la ronda en el pozo, con su tarjeta al tocarlas (`src/client/sociedad-draw.ts`, `tile()` de `sociedad/index.ts`).

### SOC-02 · Sociedad, tramo 3: leyes, clases y gobierno · P1 · L (7)
- **CA:** leyes con su porqué, clases y gobierno por era y por ciudad (con la 7b), según "Fase 7, tramos" en `docs/diseno.md`.
- ✅ **Hecho (2026-12-19, commit 2567955).** `src/core/sociedad/leyes.ts` (bloque "leyes"), textos en `src/content/leyes.ts`, causa "leyes" del apego; pruebas en `leyes.test.ts` (15) y `leyes.slow.test.ts` (desierto 1 y 4: leyes y disputa sin programar; parte desierto-1 corrida: 2 leyes, 3 disputas). Capturas en Pixel 7 y 384 px (sin botones < 44 px).
- Queda: leyes del comercio y los gremios, ~~deudas que se heredan~~ (✅ con TRATO-02), leyes propuestas a mano, cárcel y exilio; en la montaña a 25 años no nace ninguna ley (no hay pleitos ni turnos rotos).
### TRATO-01 · Fase 7c, tramo 1: objetos, gustos, tabúes, agravios y depósito mudo · P1 · L
- Las piezas de la 6g (forma, material, grado, desgaste, autor) y las vasijas entran al trato con su valor por material, calidad, desgaste y autor; cada clan vecino tiene lo que aprecia y dos tabúes por su lengua y su cultura; los agravios del trato (tabú roto, trato mudo pobre, deuda no devuelta) bajan la confianza y suben lo que piden; con los de otra lengua se trata en silencio en la piedra.
- **CA:** cada cláusula nueva es una línea del "¿Por qué este precio?" que suma lo que dice; guardar y seguir igual a no guardar; un clan con tabú rechaza lo que debe; ECON-01 no se rompe.
- ✅ **Hecho (2026-12-19, commit e66aaac).** Pruebas en `comercio.test.ts` (precio que no miente con piezas, tabúes, agravios, mudo, deuda, guardar y seguir) y en la parte lenta del comercio (4 semillas: otoño dentro de la banda 10–60). Capturas en Pixel 7 y 384 px (sin botones < 44 px).
- Queda: Insistir y los mandatos de la voz; escasez por estación; descubrimientos que trae el comercio; tinte de estilo de la pieza ajena; "Nunca" por pieza; agravio por un comerciante muerto en la colonia; ver en 20 semillas que una pieza comprada termina en una mano (DREV-08 en Actions). El tramo 2 (caravanas propias, rutas, entre ciudades) va después de la 7b tramo 2. La escasez por estación entró con TRATO-02 (precio de la estación).

### TRATO-02 · Fase 7c, tramo 2: caravanas propias, rutas, precio de la estación y deuda que se hereda · P1 · L
- "🐂 Ir a tratar" en la ficha del clan y en 🏘 Pueblo, con carta Sí/No (quién va, qué lleva, comida, días y peligro con su causa); la caravana corre el riesgo de cada celda, trata sola allá sin recargo del camino y vuelve contando; la ruta se aprende (senda, camino con nombre, peligrosa); precio de la estación; cambio entre ciudades; la deuda de un muerto se hereda; "Los que van" en el saber y Marcha larga lo pide.
- **CA:** el precio sigue sin mentir; una caravana sale, corre su riesgo y vuelve; guardar y seguir igual con una caravana en camino; ECON-01 no se rompe.
- ✅ **Hecho (2026-12-19, rama de la 7c tramo 2, commit e2d917a).** Pruebas en `caravana.test.ts` (7) y `comercio.test.ts` (la cláusula de la estación en el "¿Por qué?"). Capturas en Pixel 7 y 384 px.
- Queda: la junta, la vara partida, el comercio entre clanes (N2), la dependencia y el mandato de la caravana; la caravana que se ve andar en el mapa local (sale por el borde).

### ARR-F7 · Arreglos pequeños para cerrar la fase 7 · P1 · S (2026-12-22)
- ✅ **Hecho (4447b4b, 2026-12-22).** (1) `Leyes.clases()` leía el dueño con el índice de la pieza: ahora con su `nid`. (2) La manta de una cama quitada vuelve a la pila de telas y el telar no teje de más. (3) El comercio no aparta las pieles guardadas para los mayores (`pielPiso`). (4) Deuda de dibujo de la 6g, tramo 3 (ficha G31): nube de olor completa, pose de hilar, manta sobre la cama, azuela y tablas secándose. Queda de esa deuda: delantal, calzado y ropa de tela. Decisión "Arreglos pequeños para cerrar la fase 7".

### ROPA-G32 · La ropa del oficio: delantal, abarcas y abrigo de tela (deuda de vista de la 6g, tramo 3) · P2 · S (2026-12-22)
- ✅ **Hecho (rama `dibujo-ropa`, commit e868269).** Ficha G32: delantal de quien cuida la tina (`EstadoOficios.curte`, `FLAG_CURTE`), abarcas con el abrigo de cuero curtido ("Pies secos en sus abarcas", +1 en la helada; `FLAG_ABARCAS`), abrigo de tela con dos telas de sobra (material `tela`, `FLAG_TELA`; abriga y dura como la piel, ahorra pieles crudas) y la ficha que dice de qué es cada prenda. Pruebas en `elaboracion/ropa.test.ts`; capturas Pixel 7 y 384 px. Decisión "La ropa del oficio".
- Queda: botas o abarcas como prenda propia (forma y hueco aparte, con su reserva y su comercio) si alguna vez el barro o la nieve frenan el paso; tinte de la tela con plantas.

### HIST-01 · Fase 8a: historia previa (el pasado del mundo, lo sabido y "Lo que pasó antes") · fase 8 · L
- Simulación de 200 a 1000 años sobre el mundo, contrato `HistoriaPrevia`, crónica "lo de antes", agravio viejo, lo que cuentan las visitas, ruinas en el mapa del mundo y la página "Lo que pasó antes" (ver "Historia previa y mundo exterior (fase 8)" en `docs/diseno.md`).
- **CA:** parecido medio de 20 pasados ≤ 0,25; 1000 años en < 300 ms aquí; visitas que cuentan en los dos primeros años; guardar y seguir igual; captura Pixel 7 y 384 px.
- ✅ **Hecho (2026-12-22, rama `fase8-historia`).** Queda: medir en el teléfono (el registro anota "Historia previa: N años … en X ms" al crear la partida), el relato de los antepasados en la tradición (8d) y el ajuste de largo en la pantalla de elegir lugar (8d).

### HIST-02 · Fase 8b: ruinas y artefactos (lo de antes en el mapa local) · fase 8 · L
- Las ruinas cercanas entran en el mapa local con restos según pueblo, era y caída; estudiarlas expone lo perdido; artefactos con origen como pieza con nombre; tablilla de deuda vieja; lingote del río; reclamar la ruina propia con la expedición (ver fichas V8B-1 a V8B-8 en `docs/diseno.md`).
- **CA:** en 15 de 20 partidas de 30 años se halla algo de antes (`historia/ruinas.slow.test.ts`, en partes, corre en Actions); guardar y seguir igual; partidas viejas cargan; captura Pixel 7 y 384 px.
- ✅ **Hecho (2026-12-22, rama `fase8-ruinas`, b2dc02d).** Queda: el estudio como trabajo propio (hoy basta pasar cerca), la ruina en el motor de sucesos raros y la medida de 20 partidas en Actions.
- ✅ **Ir a mirar (2026-12-23, rama `cabos-8`, commit d52795c).** El más curioso va a la ruina sabida más cercana (V8B-9, `JOB_EXPLORAR`); la semilla 18 la halla el año 1 (antes, nada en 30 años). La semilla 2 no tiene ruinas a 5 celdas: el tope es 19 de 20.

### SITIO-01 · El sitio ideal: dónde y en qué estado ponen sus obras · P1 · M
- Pedido de David (2026-12-22): que la hoguera que ponen solos (y lo demás que colocan) cumpla las condiciones que necesita, y lo diga. Ficha 14 de "Construcción" en `docs/diseno.md`; decisión "El sitio ideal".
- **CA:** la hoguera pedida evita el humo atrapado, los bancales y hongos pegados y el dormitorio de una familia; la causa del sitio va en la carta y en la tarjeta; si junta humo se arma con su chimenea; la tina se pone lejos de las camas y, si después quedó junto a ellas, proponen moverla; guardar y seguir igual; ECON-01 igual.
- ✅ **Hecho (2026-12-22, rama `sitio-ideal`).** `systems/sitio.ts`, pruebas en `sitio.test.ts` (9, con el costo: hoguera ≈1,5 ms y búsqueda de la tina ≈1,2 ms una vez por día con 500 camas y 10 000 N1). ECON-01 semillas 1 y 2 idénticas a main.
- Queda: la despensa "fresca y seca" y el montón de leña cuando tengan un efecto de sitio; tumba apartada; mover una hoguera hecha que quedó pegada a un bancal (es del jugador: hoy solo avisa la carta de las chispas); que el plano base llene `planoHook`.
- ✅ **Cabos de la fase 8 (2026-12-23, rama `cabos-8`, commit d52795c).** Despensa seca y fresca (la mitad de conserva si no), montón de leña a cubierto (se pudre si se moja), tumbas apartadas con el difunto llevado y el pensamiento de quien duerme o come junto a ellas, la condición en cada tarjeta y la carta "La hoguera quedó en mal sitio" (Aceptar / No). Ficha 14b; pruebas en `sitio-cabos.test.ts`.
### HIST-04 · Fase 8d: figuras y legado · fase 8 · M
- Linajes en la ficha (V8D-1), lo que recuerdan los clanes (V8D-2), el relato de los antepasados en la tradición con su propio azar (V8D-3), el largo del pasado y "Antes de llegar" en la pantalla de elegir lugar (V8D-4 y V8D-5), el legado preparado sin vista (pregunta 6).
- **CA:** "9 de 10 llevan la herramienta" y ECON-01 no se mueven; guardar y seguir igual; mirar la ficha no cambia la partida; captura Pixel 7 y 384 px.
- ✅ **Hecho (2026-12-22, rama `fase8-figuras`, commit e5ba777).** Herramienta 0,920 (702/763, igual que antes); tras unir la 8c, 0,938 con y sin el relato y ECON-01 semillas 1 y 2 con los mismos otoños. Queda: el legado entre partidas espera la respuesta de David (pregunta 6); el relato de los antepasados no pesa en nada del juego (decisión "Fase 8d"): soltarlo con su propia medida si se quiere.


### VISTA3D-02 · Vista 3D, tramo 2: motor e integración en el juego · P1 · L (2026-12-23)
- ✅ **Hecho (rama `tres-motor`, 97f46fa).** Lotes de 32 × 32 en un worker de mallado, solo niveles visibles; sombras cerca; foto por bloques sin huella (`vistaLog` de `setMark`/`clearMark`/`setMat`); el 3D en `index.html` con prueba de calidad de 8 s (y a los 5 min), ajuste Menú → Sonido y avisos → Vista, motor con `import()`, toques y arrastres por la misma lógica del 2D, contrato `src/tres/modelos/api.ts`. Decisión "Vista 3D en el juego"; ficha "Vista 3D" en `docs/diseno.md`.
- Queda: los modelos de todo lo que dibuja el 2D (rama `tres-modelos`); medir en el teléfono de David (`tres.html?bench=1` y el juego en Auto: el registro dice qué eligió); ~~las pistas que dicen "dos dedos" (en el 3D un dedo mueve la vista)~~ (✅ VISTA3D-CAMARA, rama `tres-camara`); cambiar de baja a alta a mano no prende el antialias hasta recargar; ~~tramo 3 (atajos, ratón encima, paneles en columna)~~ (✅ VISTA3D-03, rama `tres-tramo3`); WebGPU.

### VISTA3D-03 · Vista 3D, tramo 3: jugar bien en PC sin romper el celular · P1 · M (2026-12-24)
- ✅ **Hecho (rama `tres-tramo3`).** Atajos (Espacio, 1–4, C, B, L/M/U/P, H/Y/O, Retroceso, Esc, ? y los de la cámara de antes; en el 2D, WASD/flechas y R/F), Esc cancela el rectángulo del ratón, línea al pasar el ratón (colono, animal, hoguera u objeto, casilla; de la foto, sin pedir nada al worker, ~0,01 ms), columna a la derecha en pantalla ancha (≥ 1200 px) con la ficha y la tarjeta sin velo, hoja ⌨ Atajos. Todo en `src/client/pc.ts` con `import()` (8,5 KB), que el celular no pide. Ficha "Vista 3D, tramo 3" de `docs/diseno.md`; decisión del mismo nombre.
- Queda: mover el resto de los paneles (Colonos, Trabajo, Saber…) a la columna si se pide; atajos para Colonos y Crónica; la línea del ratón sobre lo que se ve en niveles de abajo (hoy dice la casilla del corte).

### VISTA3D-CAMARA · La cámara la maneja el jugador (pedido de David) · P1 · M (2026-12-23)
- ✅ **Hecho (rama `tres-camara`).** Nada mueve ni gira la cámara sola (la prueba de calidad mide la vista del jugador; sin inercia; elegir un colono no la mueve; la mínima ya no es cenital; "Ver"/"ir a" solo el centro, 0,26 s). Giro, inclinación 25°–85° y distancia con ratón (derecho), teclado (Q/E, Z/X o T/G, + / −, Inicio) y dos dedos (pellizco, giro, inclinar en vertical); botones ⟲ ⌂ ⟳; ángulo recordado. Excavar arrastrando un dedo en el celular marca. Pista de bienvenida para 3D. Decisión "La cámara la maneja el jugador".
- Queda: medir la vista rasante lejana en el teléfono de David (si pesa, tope de distancia o niebla por calidad).

- Queda: los modelos de todo lo que dibuja el 2D (rama `tres-modelos`); medir en el teléfono de David (`tres.html?bench=1` y el juego en Auto: el registro dice qué eligió); las pistas que dicen "dos dedos" (en el 3D un dedo mueve la vista); cambiar de baja a alta a mano no prende el antialias hasta recargar; ~~tramo 3 (atajos, ratón encima, paneles en columna)~~ (✅ VISTA3D-03, rama `tres-tramo3`); WebGPU.

## Magia y dioses (diseño del 23 de diciembre de 2026)

Tramos de "Magia y dioses" en `docs/diseno.md`; cada uno trae sus pruebas (T1 a T9).

- **MD0 · Contrato y contenido** · S · tipos de `dioses/api.ts` y `magia/api.ts`, `ArcanoGanchos` vacíos en `events/state.ts`, textos y campos de dificultad. **CA:** `npm test` igual que antes (T2) y T7.
- ✅ **MD1 · Los que despiertan** · L · depende de MD0. **CA:** T1, T2, T6 y, en Actions, T3 y T5. (Rama `magia-md1`; ver decisiones, "Magia y dioses, tramo MD1".)
- ✅ **MD2 · Ruego, Marcas y Vigilia** · L · depende de MD0. **CA:** T1, T4 (en Actions), T6. (Rama `magia-md2`; ver decisiones, "Magia y dioses, tramo MD2". T4 queda para Actions.)
- **MD3 · Profanación, maldiciones y reliquias** · M · depende de MD0 (y MD1 para lo real). **CA:** T3.
- ✅ **MD4 · Mezcla y Callada** · M · depende de MD2 y del diseño de criaturas. (Rama `magia-md4`; ver decisiones, "Magia y dioses, tramo MD4".)
- ✅ **MD3 · Profanación, maldiciones y reliquias** · M · depende de MD0 (y MD1 para lo real). **CA:** T3. (Rama `magia-md3`; ver decisiones, "Magia y dioses, tramo MD3". T1, T3 corta, T6 y T7 en `dioses/maldiciones.test.ts`; la T3 larga de 20 semillas × 100 años sigue en Actions con la de MD1. Pendiente: peregrinación al santuario y artefactos ya consagrados (MD6), "lo escondido entre nosotros", modelos 3D de malditos y reliquias (MD5).)
- **MD4 · Mezcla y Callada** · M · depende de MD2 y del diseño de criaturas.
- ✅ **MD5 · Vista 3D y pantalla** · L · depende de MD0. **CA:** T9 con capturas en PC y Pixel 7. (Rama `magia-md5`, commit e92755f; ver decisiones, "Magia y dioses, tramo MD5". Capturas en el scratchpad, `md5/`.)
- ✅ **MD5b · Las costuras de MD3 y MD4 en 3D** · M · reliquias, malditos (velo, desvelado, seco, el Mudado como criatura en su noche), la olla que cuece y la que silba, ojos claros, quien cuece y la Callada con el muerto que no se va; `?demo=dioses` los muestra. (Rama `magia-md5b`; ver decisiones, "Magia y dioses, tramo MD5b". Capturas en el scratchpad, `md5b/`.)
- ✅ **MD6 · El mundo** · M · depende de MD0 y MD1. **CA:** T8. (Rama `magia-md6`; ver decisiones, "Magia y dioses, tramo MD6". Pendiente: "Volver a encender su altar" (necesita a MD1), la escasez por los dioses de los clanes y cablear `altaresCaidos` en la vista 3D (MD5).)

## Fase 9 · tramo 9b: la defensa y el choque en la ciudad

- ✅ **9b · Defensa y choque en la ciudad** · L · **Hecho (2026-12-23, rama `fase9-b`, commits 6466b65 y el de unión con la 9a).** Guardia con ajuste de tres niveles, defensa que se prepara sola con amenaza, postura con "lo que se espera", choque por lances, trampas recordadas, heridas, secuelas, botín y cautivos; panel 🛡 Defensa y capa 3D `Snapshot.defensa`. Pruebas 4, 5, 7, 9 y 10 del diseño en `src/core/defensa/defensa.test.ts`. La herida de muerte no mata hasta la enfermería (E3).
- **9b-2 · Pendiente:** caminar de verdad al frente (hoy se ponen en su sitio); cautivos nuestros que se llevan ellos; el humo que ahoga a los propios sin chimenea; enchufar `st.enfermeria` cuando E3 esté (la costura ya llama `desenlace` y `secuelaDe`; ✅ E3: `desenlace` decide y `deMuerte` pone al caído primero en el triage).

## Fase 9 · tramo 9f: la vista 3D y la pantalla de la guerra

- ✅ (rama `fase9-f`) **9f · El choque de un vistazo, el enviado y la prenda** · L · ficha 9f de `docs/diseno.md`. Aro dorado / rombo rojo / punta que late / caídos tendidos en 3D (`tres/modelos/guerra.ts`), el cartel del choque con ¿Por qué? y Ver (la cámara no se mueve sola), el panel ⚔ Guerra y paz, la vara del enviado (W11), la ropa de la prenda (W12), muleta, parche, mano vendada y cicatriz en `tres/modelos/secuelas.ts` (para E5), `demoGuerra("choque")`. **CA cumplido:** capturas en PC 1920 × 1080 (alta) y Pixel 7 (baja); toques de 44 px o más; +3 o 4 llamadas y unos +1 750 triángulos en un choque en baja, cero en paz.
- **9f-2 · Pendiente:** captura a 384 px del cartel con nombres largos; el enviado esperando en el mapa con su carta abierta, en el juego (la galería ya lo muestra); que E5 enchufe sus secuelas con `fuenteSecuelas`.

### ERAS-EXC · El panel dice cómo se cuentan los años con excedente · P2 · S (2026-12-23)
- ✅ **Hecho (rama `cabos-8`, commit d52795c).** Nota bajo "años con excedente": se cuentan al cerrar cada año, con 10 raciones por enano, las de hoy y los días que faltan (`NOTA_EXCEDENTE`); prueba en `eras.test.ts`.

## Enfermería y zonas (diseño del 23 de diciembre de 2026)

Tramos de "Enfermería y zonas" en `docs/diseno.md`; cada uno trae sus pruebas (1 a 10 de esa sección).

- ✅ (`4fb1f91`) **EZ0 · Contrato** · S · `enfermeria/api.ts`, `zonas/api.ts`, textos, campos opcionales de `Injury`, `ENFERMERIA_NULA`. **CA:** `npm test` igual que antes (prueba 1).
- **Z1 · Zonas (núcleo)** · M · depende de EZ0. **CA:** prueba 8.
- **Z2 · Zonas en pantalla y 3D** · M · depende de EZ0 (Z1 para lo real). **CA:** prueba 10 (tira, relleno de un toque, rectángulo con ✓ ✕).
- ✅ **E1 · La enfermería** · L · depende de EZ0. **CA:** pruebas 1, 2, 4, 5 y 9. (rama `enfermeria-e1`, commit 451b838)
- ✅ (`eef0892`, rama `zonas-z1`) **Z1 · Zonas (núcleo)** · M · depende de EZ0. **CA:** prueba 8.
- ✅ (rama `zonas-z2`) **Z2 · Zonas en pantalla y 3D** · M · depende de EZ0 (Z1 para lo real). **CA:** prueba 10 (tira, relleno de un toque, rectángulo con ✓ ✕).
- ✅ **E2 · Tratamientos y saberes** · M · depende de E1. **CA:** prueba 6. (rama `enfermeria-e2`; pruebas en `src/core/enfermeria/tratar.test.ts`. Pendiente para E5: la tablilla en la pierna, el hilo y las dos varas en la mano; para E6: Cuchillo limpio, sangría, amputar y prótesis, hoy datos en `SABER_FUTURO`)
- ✅ **E3 · La muerte habilitada** · M · depende de E1 y de la 9b. **CA:** pruebas 3 y 4. (rama `enfermeria-e3`; `enfermeria/muerte.ts`, pruebas en `enfermeria/muerte.test.ts`; clásico encendido con 24 horas de aviso por la pregunta 17)
- ✅ (rama `enfermeria-e4`) **E4 · Enfermedades y aislar** · M · depende de E1. **CA:** prueba 7. (`enfermeria/males.ts`, pruebas en `enfermeria/males.test.ts`)
- **E4-2 · Pendiente:** captura del aislado con su cortina en el juego (la demo no arma un cuarto cerrado); los males de los animales criados si el diseño los pide.
- ✅ (rama `enfermeria-e5`) **E5 · Vista 3D y pantalla de la enfermería** · L · depende de EZ0. **CA cumplido:** capturas en PC 1920 × 1080 (alta), Pixel 7 y 384 px (baja); toques de 44 px o más; +7 llamadas y +356 triángulos en baja con cuatro heridos y un curandero, cero en paz.
- **E5-2 · Pendiente:** la captura en el juego del caído al hombro (la galería y la prueba lo muestran; la demo en el navegador no siempre lo encuentra); el plazo de la herida de muerte en horas cuando llegue E3 (`plazoHoras`); la secuela que va a quedar en la ficha (`HeridoVista.secuela`) si E2 la adelanta.
- **E6 · Por era** · con la fase 10.

## Fase 9 · tramo 9e: las hijas

- ✅ **9e · Las hijas (independencia y guerra civil)** · L · **Hecho (2026-12-24, rama `fase9-e`, commit 877644e).** Declarar con su razón y quien la empuja, Ceder (díscola en deuda), Negociar (promesa con plazo), Dejar ir (clan N2 con `world.sumarClan`, lengua de la colonia, apellido del linaje mayor = parientes para la 9a), Sofocar (guerra civil por la marcha de la 9d, rencor que dura generaciones), volver por diplomacia o vasallaje. Prueba 8 del diseño en `src/core/ciudades/independencia.slow.test.ts` (6 semillas, partes) y `independencia.test.ts`.
- **9e-2 · Pendiente:** la hija díscola que ataca primero sin declarar (hoy solo en caótico y al decir "No ceder"); conquistar una ciudad ida (fase 10); el clan nuevo en el mapa del mundo con un dibujo propio de "los que fueron nuestros".
## Fase 9 · tramo 9g: sucesos raros de guerra

- ✅ **9g · Sucesos raros de guerra y la crónica de la guerra** · M · **Hecho (2026-12-24, rama `fase9-g`).** Once sucesos con causa de la 9a, 9b, 9d, C1 y MD1 (`src/content/rarezas3.ts`, `src/core/events/rarezas/guerra.ts`), con cadenas que se guardan y entran en las ganas por `GanasRarasHook`; batallas con nombre en la lengua, epítetos y el capítulo de cada guerra (familia `guerra:`). Pruebas en `guerra.test.ts` (cada "¿Por qué?" se vuelve a evaluar al salir la carta).
- **9g-2 · Pendiente:** "Los dos hermanos" y el momento "Hermano contra hermano" (esperan a 9e); "El jefe que huyó primero" (jefe de clan vivo); "La hoja que pidieron" (Hierro); "El estandarte en la ruina" (ruinas de la 8b); la huella con guerra de 100 semillas en `huella.slow.test.ts` (batería de Actions); captura de la carta en el celular cuando haya una demo de guerra con choque.

## Criaturas fantásticas · tramo C5 (24 de diciembre de 2026)

- ✅ (rama `criaturas-c5`) **C5 · Materiales, saber, oficios y sucesos raros** · M · materiales al final de `MATERIALES` con esencia, Rastreo / Trampa de foso / Cera de sello (y Campana de hueso, Trato con bestias en `SABER_FUTURO`), `criaturas/oficios.ts`, `CriaturasChoqueHook`, cinco sucesos raros con gancho. **CA:** `criaturas/oficios.test.ts`, la de `seVe` y la de los sucesos raros.
- ✅ (rama `criaturas-c5bcd`) **C5b · El precio de lo raro** · S · cláusula en `comercio/valor.ts` para la materia de criatura (la seda, la cera, el cuerno espiral). Depende de C5.
- ✅ (rama `criaturas-c5bcd`) **C5c · Piel blanca y escama en las piezas** · M · la piel blanca como abrigo de la 6g y la quitina y la escama en placa como armadura de la 9c (formas que acepten esos materiales). Depende de C5 y 9c.
- ✅ (rama `criaturas-c5bcd`) **C5d · Piezas con nombre de criatura** · S · el cuerno espiral, la crin blanca y los restos de una Grande como piezas con nombre (`conNombre`) al cazarlas (C4).
- ✅ (rama `c5-pendientes`) **C5e · Lo que faltó de C5b–d** · M · el trofeo 3D en la pared sobre la repisa (ficha V9), la raspadura del trofeo para la olla (la esencia del albadón y el sueño de las Grandes, con su precio dicho antes) y la materia de bestia en las caravanas propias con lo que cuentan al volver. Decisión "Fase 8e, tramo C5e"; pruebas en `criaturas/trofeos.test.ts`.
- **C5f · Pendiente:** los restos de una Grande como piezas útiles (hueso colosal, diente) y el trato con bestias (Hierro).

### CAVA-01 · La colonia baja y abre sus salas sola (pedido de David, 2026-12-24) · P1 · M
- David: *"siento que los aldeanos no toman la iniciativa solos de comenzar a construir en un nivel abajo cuando por ejemplo estamos arriba al iniciar partida nueva, debo construir yo escaleras para que inicien?"* → "Sí, que excaven solos".
- ✅ (rama `colonia-cava`) `systems/cava.ts`: bajada y salas del plano con fantasma, causa, Quitar / No aquí / Así no, lo del jugador primero, nunca hacia el agua; el ajuste "¿Cuánto hacen solos?" dice cuánto. Decisión "La colonia baja y abre sus salas"; ficha 16. Pruebas en `src/core/cava.test.ts`.
- ✅ **CAVA-02** Mover una sala con el dedo (rama `colonia-cava2`, commit 5ff6002): fantasma, la tira "Aquí sí / Aquí no" con lo que bloquea y ✓ Abrir aquí.
- ✅ **CAVA-03** Comedor y cementerio cavados (rama `colonia-cava2`, commit 5ff6002): decisión "Mover una sala, el comedor y el cementerio cavados", ficha 16b.
- Pendiente: **CAVA-04** mirar en Actions las lentas que suponían que la colonia no cava (mapa local, eras, ECON-01, ciudades dormidas, variedad).
  - ✅ **CAVA-04, mapa local** (rama `arreglo-fx-mapa`): la caverna sellada ya no se visita (zarpazos en ⚔️ 0 de 6,4 a 0,1), la roca somera hiela en la tierra de helada larga y la barba no aguanta lo árido; la pradera seca, la tundra y "la tarjeta dice lo que pasa" vuelven a pasar sin tocar medidas. Decisión "El lugar vuelve a apretar". Quedan eras, ECON-01, ciudades dormidas y variedad.
  - ✅ **CAVA-04, ECON-01 y 9c** (rama `arreglo-fx2-comida`): la barba vuelve a aguantar lo árido, lo que ya crece cuenta antes de sembrar y la simple no sabe que la roca hiela (que ahora hiela a la mitad), y las fieras de lo hondo salen solo de la caverna abierta; todo mapa-local (pradera seca, tundra real, los agregados de mineral y zarpazos), ECON-01 (20 semillas) y 9c semilla 2 pasan. Decisión "La barba vuelve a aguantar lo árido".

### UI-MOVIL · El celular sin botones de cámara (pedido de David) · P1 · M (2026-12-24)
- ✅ **Hecho (rama `ui-movil`, commit f83c61f).** Sin ⟲ ⟳ (torcer dos dedos, umbral de ~9°); ⌂ como brújula que sale solo fuera de la vista de siempre, y dos toques con dos dedos; ▲ ▼ compactos que además se deslizan; columna plegada en "Colonia" (Cartas y Heridos fuera, cuando los hay); Encargos plegado y oculto sin encargos; 🔊 al menú; registro en dos renglones; holgura de 8 px antes de mover la vista 3D; tira de los gestos una vez por equipo y "👆 Con los dedos" en la Guía. Pixel 7, 3D: de 22 a 13 botones y del 56 % al 76 % del mapa libre en una partida nueva (47 % → 62 % con algo pendiente). Decisión "El celular sin botones de cámara"; ficha "La pantalla del celular".
- Queda: probar en el teléfono de David si el umbral de giro (0,16 rad) y la holgura (8 px) se sienten bien con la mano; si la brújula se pierde, sumarla a la tira.

### CAOS · Un juego desquiciado (decidido por David, 2026-12-24) · P1 · L
- David: *"Sí, a las 3 y aumenta lo de los sucesos raros"* (sobre la "Propuesta: un juego desquiciado" de `docs/decisiones.md`).
- ✅ (rama `caos-a`, e7794b5) **CAOS-A · El núcleo**: cimientos 16 y 18 reescritos; clásico sin frenos de calma (tensión 70/85, media separación, dado de 0,5 a 1,5, antiespiral a la mitad, en hambruna llegan, golpes juntos en "Mala noche: …"); el tercer nivel se llama Desquiciado 🌀 (Montaña Hambrienta, sin respiros, muerte en el lance dicha antes); avisos aflojables por dificultad (escalera de las Grandes, primera visita que hiere, enviado del clan mudo, la hija que ataca primero, dioses y magia); sucesos raros ×4 y ×8 con cadenas. Decisión "El juego desquiciado: clásico sin frenos de calma y Desquiciado".
- Pendiente (otras ramas): **CAOS-B** cadenas D1, D2, D3, D5 y D8 (rama `caos-b`); **CAOS-C** la colonia que cae y queda como ruina (rama `caos-c`).
- Pendiente: medir en la revisión de jugabilidad las pausas por hora de clásico con los golpes juntos (meta ≤ 6).
- Pendiente: el jergón del que llega antes de su primera noche (como los fundadores, `Motivo.Llegada`): probado y deshecho el 24 de diciembre porque desviaba partidas cortas cuyas pruebas dependen de su camino (MD3, herramienta del oficio, determinismo de 32 × 32 que en clásico muere de hambre sin la red de setas). Ver decisiones, "El juego desquiciado", pruebas reescritas.
- Pendiente de decidir: 9c semilla 2 "guardia" queda en 8,3 días de comida en el segundo otoño (piso 10) por la media separación de los golpes de clásico (con la separación entera, 25,1). No se aflojó el piso.
- Pendiente: más desenlaces para los detonantes de persona (`lengua_de_hermanos`, `viejo_recuerda`, `mismo_sueno`): con el ritmo de clásico `lengua_de_hermanos:palabras_al_relato` sale en 6 de las 8 partidas de contraste.
- Pendiente: "El lugar cambia qué se puede hacer" (`mapa-local.slow.test.ts`) falla en mundo: desierto y montaña sobre `caos-a` (la simple no queda apretada en esas semillas) y en tundra sobre main: semillas en el borde; buscar una medida del lugar que no dependa de dos semillas.

### Fase 10, tramo 10h (sucesos raros y cadenas de las eras, 2026-12-24)

- ✅ **10h · Sucesos raros y cadenas de las eras** (rama `fase10h`): 23 sucesos de las fichas de las eras 3 a 6 y las siete cadenas con causa, solo por `oirEdades`; ritmo por dificultad en `src/content/rarezas-edades.ts`; ficha "Ficha 10h" de `docs/diseno.md`.
- **10h-2 · Pendiente:** que 10a a 10g publiquen sus hechos (hoy las pruebas publican a mano); el gancho con causa para que "lo que subió por la mina" sea una Grande de C4; que "el fuego que guardó" toque el saber dormido de 10c; la condición "día de fiesta" de la montaña que rugió (no hay fiesta en el núcleo: hoy decide la carta de "La montaña cruje"); las muestras 10 y 11 (lluvia roja, nudo de ratas) cuando tengan un hecho de era.
### F10C · La palabra que queda (fase 10, tramo 10c) · P1 · L (2026-12-24)
- ✅ (rama `fase10c`) `src/core/escrito/`: piedra con runas (objeto 65), archivo con tablillas crudas y cocidas (objeto 66), filtración con aviso que borra lo crudo, saber dormido que se recuerda al cuarto del costo con un lector de runas, la crónica "Desde aquí, lo escrito" y su voz de registro, libros que enseñan sin maestro (detrás de "libro"). Decisión "Fase 10, tramo 10c"; "Ficha de vista 10c".
- Pendiente: **F10C-01** carteles de las salas en la lengua y los modelos 3D de la piedra, el archivo y el escriba (10i).
- Pendiente: **F10C-02** el texto de "Se perdió" y la ficha del saber dicen "Dormido en su tablilla" (consulta del saber de 10a con `dormido(sim, id)`).
- Pendiente: **F10C-03** escuela de runas por carta; marcas de dueño contra los robos; crisis "Lo dicho y lo escrito"; la piedra que baja el duelo.
- Pendiente: **F10C-04** "Hoja de pulpa" y "Letras sueltas" a `DESCUBRIMIENTOS` cuando 10g abra la Pólvora (y existan `molino_agua` y `bronce`); la prensa y la tina (objetos 79 y 80).

## Las cadenas entre sistemas (apartado D de "Un juego desquiciado", 2026-12-24)

- ✅ **D1 · Fuego que se propaga** · M · Hecho (rama `caos-b`): `src/core/caos/index.ts`, ficha 19. Pendiente: que los colonos despiertos se aparten de las casillas encendidas al caminar (hoy se queman leve si pasan al lado).
- ✅ **D1b · Esquivar el fuego y salir a apagarlo** · M · Hecho (rama `caos-b2`, commit 181fdc7; Ficha 19b): los caminos rodean la llama y su anillo (`PathFinder.fuego`), al borde se espera (`pasoHook`), quien tiene su trabajo en el fuego lo deja con causa, solo se quema quien queda atrapado o apaga, y quien tiene odre, cántaro o charca va a apagar con `JOB_APAGAR` (`caos/esquivar.ts`). La demo junto a la colonia pasó de 6 o 7 heridos a 0. Pendiente: que la ficha de la persona diga a quién le apaga y con qué (hoy solo "Va a apagar el fuego"), y que un trabajo de apagar haga ir a buscar agua a la charca lejana con el cántaro vacío.
- ✅ **D2 · Crisis que hacen cosas** (rabieta que rompe, pega, pisa o abre el corral; la furia) · M · Hecho (rama `caos-b`).
- ✅ **D3 · Comida podrida que llama** · S · Hecho (rama `caos-b`).
- ✅ **D5 · Hambre que se vuelve robo** · S · Hecho (rama `caos-b`). Pendiente: que la ley nazca del robo repetido (`sociedad/leyes.ts`).
- ✅ **D8 · Criados sin corral que se multiplican** · S · Hecho (rama `caos-b`).
- **D4, D6, D7, D10** · pendientes (diseno.md, "Las cadenas entre sistemas"). D9 (la tos del humo) ya existe en `enfermeria/males.ts`.

## Fase 10, tramo 10a: el Bronce en el núcleo (2026-12-24)

- ✅ Carbonera con humo de colores, cuidado por taller, arde sin cuidar con su cadena; bosque raleado; fuego contra la roca (núcleo y orden); cuentas de cobre; carta y horno de fundir con fuelle, molde y escoria; bronce y bronce gris; herramientas de metal con desgaste y refundición; el saber lee `ensena`, `sirve`, `concepto` y `primeraVez`; quien lleva metal cuenta como lo fino (commit de la rama `fase10a`).
- Queda (10a): botón del fuego contra la roca en el menú 🔨 (la orden existe), zona "No talar", la veta gris en el generador (`Mat.CobreGris` sin poner), el estaño de la caravana y del trato (la orden `op:"estano"` existe; falta el bien en comercio), lo grave y la muerte de la colada (`coladaDano`, por la enfermería), E11 a E14 de "Elaboración" (vidriado, torno de arco, tinte, cuentas de vidrio) y hoz de bronce y granero alzado de "Huertos vivos".
- Queda (10i): modelos y dibujo de la carbonera, el horno, el fuelle, el molde y la escoria; `Snapshot.edades.carboneras`; el brillo del metal en la mano.

## Fase 10 · tramo 10d: fuerza y agua (24 de diciembre de 2026)
- ✅ **10d** (rama `fase10d`): obras de fuerza, trazos (ejes, acueducto, presa), redes con su barra y causa, crecida con ⤒ Sacar la rueda, tormenta del molino, bomba de la mina, sin movimiento perpetuo (decisión "Fase 10, tramo 10d: fuerza y agua", ficha 10d).
- Pendiente **F10D-01 · P1 · M**: el menú para poner obras de fuerza y trazar con el dedo en la pantalla (hoy solo la orden `{type:"fuerza"}` y `?demo=fuerza`), con la prueba antes de Poner (`Fuerza.probar`) en la tira; la tarjeta de la casilla con `Fuerza.tarjeta(pos)` (va con 10i, la vista).
- Pendiente **F10D-02 · P1 · M**: dibujar ruedas y aspas que giran al % de su red, ejes, acueducto con agua y presa (de `Fuerza.foto()` a `EdadesFoto`; 10i).
- Pendiente **F10D-03 · P2 · S**: la herrería (10a) y el horno alto leen el fuelle y el martillo por `ganchosEdades(sim).fuerza.redes()`; hoy el martillo dice "No hay herrería que lo use todavía".
- Pendiente **F10D-04 · P2 · S**: una prueba en una partida con río del mundo (selva) de que la colonia levanta la rueda caminando hasta la orilla (hoy las pruebas terminan los trabajos sin caminar).

### CAOS-C · Una colonia puede caer entera y quedar como ruina (pedido de David, 2026-12-24, pregunta 3 y desastre 11) · P1 · M
- ✅ (rama `caos-c`, commit dad366e) La pantalla de la caída (el último año en orden, lo que más pesó, lo que queda), "🚶 Dejar la colonia", la caída guardada por mundo y sumada a la historia 30 años después, la ruina en el mapa del mundo y en el local (ceniza si hubo fuego), la jarra entre la ceniza al estudiarla, y con varias ciudades la partida sigue. Ficha "La colonia que cae y la ruina que queda" en `docs/diseno.md`; decisión "La colonia que cae".
- Pendiente: **CAOS-C2** fantasmas de los no enterrados de una colonia caída; **CAOS-C3** llevarse a mano lo que quedó en la ruina (hoy se estudia y suelta las piezas); **CAOS-C4** un modelo 3D propio de la ruina de una colonia del jugador.
- **10b · Pendiente (2026-12-24, rama fase10b).** La herramienta de trazar caminos, rampas y vías con el dedo (la orden `{type:"carros"}` ya existe en el núcleo y el worker; hoy el trazo sale de la carta de los atascos); los modelos 3D del carro, el animal que tira a su lado, el camino hecho, los montones y el fantasma del trazo propuesto (10i, con `Snapshot.edades.vehiculos`/`caminos`); el carro de guerra en la campaña (hoy `carrosDeGuerra` solo los cuenta); el atropello y el descarrilamiento de la vagoneta (hoy solo frena y cuenta cruces); la narria como vehículo en la nieve; "quién tira" en la tarjeta del corral.
