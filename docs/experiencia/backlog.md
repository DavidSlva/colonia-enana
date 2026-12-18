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

### EXP-02 · Cartas v2: gravedad, color y "¿Por qué?" · fase 2 · M
- Extender `EventCard` (`src/core/people/api.ts`) con `gravedad: "buena" | "neutra" | "mala" | "amenaza"`, `causa?: string`, `personIds?: number[]` y `optionCosts?: string[]`.
- La carta muestra un borde y un ícono según la gravedad (no solo color: forma también, regla B de `revision-jugabilidad`) y un botón **¿Por qué?** que despliega la causa en la misma carta.
- **CA:** prueba de protocolo que serializa una carta con todos los campos. Captura a 384 px con una carta de cada gravedad legible sin desborde. "¿Por qué?" se abre en un toque.

### EXP-03 · Pausa automática por gravedad y ajustes · fase 2 · S · depende de EXP-02
- Reglas de la tabla de `jugabilidad.md` §3.4. Ajustes en el menú: "pausar en malas" (sí), "pausar en crisis" (sí), "pausar en todo" (no). Se guardan en `localStorage` (son preferencias del jugador, no de la partida).
- A 4× o más, una carta ámbar o roja también vuelve la velocidad a 1×.
- Carta con opciones sin responder: tras 2 días de juego se aplica la primera opción, y queda anotado en el registro.
- **CA:** pruebas de la simulación: una carta roja pausa siempre; una azul no pausa; una carta con opciones sin respuesta aplica la primera a los 2400 ticks. Repetir con la misma semilla y las mismas órdenes da el mismo resultado.

### EXP-04 · Cola "Pendientes" · fase 2 · M · depende de EXP-02
- El worker calcula la lista con los 9 rangos de `jugabilidad.md` §3.5 en la foto de ~2 veces por segundo (`Snapshot.pending: {rango, texto, accion}[]`). La pantalla reemplaza `#alert` por un botón con la primera línea y el total; al tocarlo abre la lista.
- **CA:** con una partida de prueba sin comida aparece "Comida para menos de 1 día" en rango 3; al tocarlo se selecciona 🌱 Huerto. Cada elemento desaparece solo al resolverse. Objetivos táctiles de al menos 44 px.

### EXP-05 · Botón ⏩ "Hasta que pase algo" · fase 2 · S · depende de EXP-04
- Nueva velocidad en el ciclo del botón de velocidad: corre a 4× (u 8× si `simMs` medio < 1 ms) y vuelve a pausa ante un elemento nuevo de rango 1 a 6 en Pendientes, una carta que pausa, un encargo cumplido o tras 2 días de juego.
- **CA:** prueba en el worker: con ⏩ activo y una carta ámbar en el tick T, la simulación queda en pausa en T. Sin novedades, se detiene a los 2400 ticks.

### EXP-06 · Pistas contextuales v1 · fase 2 · M
- Motor en el cliente que lee `PISTAS` (`src/content/hints.ts`): dispara por `momento` (eventos de la interfaz) o por `si` (métricas que manda el worker, ver EXP-08). Una a la vez, 40 s entre pistas, una vez por partida, "Ya sé esto" silencia el tema. Burbuja junto a su `ancla` (un mapa de ancla → id de elemento del DOM).
- Menú → **Guía**: lista de pistas vistas.
- Estado de pistas vistas y temas silenciados en `localStorage` (por jugador, no por partida).
- **CA:** Playwright, partida nueva: en los primeros 30 s aparece `pista_bienvenida` y, tras cerrarla y esperar, `pista_escalera` señalando el botón 🪜. Nunca hay dos burbujas a la vez. Ninguna burbuja tapa una carta abierta.

### EXP-07 · Arreglo del registro para el teléfono · fase 2 · S
- Líneas de hasta 60 caracteres con sujeto y verbo (guía de estilo §6.4). Tocar el registro abre el registro completo (últimas 100 líneas) con la fecha de cada una.
- **CA:** captura a 384 px sin texto cortado en el registro; el panel completo se abre y se cierra con un toque.

---

## Prioridad 2: fase 3, director v1, encargos y crónica

### EXP-08 · Métricas de la colonia · fase 3 · M
- Módulo `src/core/colony/metrics.ts`: calcula todas las `Metrica` de `src/content/types.ts` cada 300 ticks a partir de contadores (no recorrer el mapa entero en cada pasada). `sala_mayor` y `agua_expuesta` se actualizan al cambiar el mapa (`map.version`), reutilizando las regiones de `src/core/path`.
- Se envían a la pantalla en la foto lenta (para pistas y encargos).
- **CA:** pruebas por métrica con mapas pequeños hechos a mano. Costo medio menor a 0,1 ms por pasada en `perf.test.ts` con 500 colonos.

### EXP-09 · Evaluador de condiciones y elección de actores · fase 3 · M · depende de EXP-08
- Funciones puras: `cumple(cond: Condicion, ctx)`, `elegirActores(actores, ctx, rng)`. Sin crear objetos en bucles calientes. El rng es `sim.stream("director")`.
- **CA:** pruebas de cada tipo de `Condicion` y de cada forma de `elegir`. Misma semilla → mismos actores.

### EXP-10 · Aplicar efectos · fase 3 · M · depende de EXP-09
- Implementar los `Efecto` que no tocan el mapa: recurso, recursoAzar, animo (pensamiento dinámico con etiqueta y duración), pensamiento, experiencia, relación, pausa, crisis, bandera (con vencimiento), encadenar, tensión, encargo.
- Sustitución de variables en los textos (§6.3), con `{a.o}` resuelto si el módulo de personas guarda el género; si no, "o".
- **CA:** prueba que aplica cada efecto de las 29 plantillas sin errores. Una carta generada no contiene llaves sin resolver.

### EXP-11 · Director v1 · fase 3 · L · depende de EXP-09, EXP-10, EXP-02
- Sistema en `src/core/systems/director.ts` cada 300 ticks: ciclo del ritmo, riqueza, presupuesto, adaptación, tensión, enfriamientos y red de seguridad, exactamente como `jugabilidad.md` §5 y `src/content/director.ts`.
- Su estado (fase del ciclo, adaptación, últimos eventos por id, familia y actor, cadenas pendientes, banderas) se guarda en la partida: subir `SAVE_VERSION`.
- **CA:** (1) prueba de 200 semillas × 20 días sin órdenes en Crónica: ningún evento mata antes del día 5 y ninguna amenaza sale antes del día 8. (2) Con Viejo Martillo, entre 0,6 y 1,2 eventos por día de media. (3) Con ánimo medio bajo −25 no salen malas personales ni sociales. (4) Determinismo: misma semilla, mismos eventos, también tras guardar y cargar.

### EXP-12 · Pantalla de partida nueva: ritmo y dureza · fase 3 · S · depende de EXP-11
- Dos filas de tarjetas con nombre y lema, ya elegidas en Viejo Martillo y Crónica. Se puede empezar en un toque.
- **CA:** captura a 384 px; los dos ajustes se guardan en la partida y el director los usa.

### EXP-13 · Encargos v1 · fase 3 · M · depende de EXP-08, EXP-09, EXP-10
- Sistema que mantiene hasta 3 encargos de `METAS_ERA1` según §4.1: sorteo con `sim.stream("encargos")`, orden por urgencia, vencimiento sin castigo, descarte de uno por día (nueva orden `{type: "discard_goal"}` registrada en `commandLog`), recompensas y crónica.
- Interfaz: barra plegable con tres renglones y progreso; tocar uno muestra su descripción y dispara su `pista`.
- **CA:** partida nueva ofrece `enc_primera_escalera` y `enc_primer_huerto`. Al cumplir uno se sortea otro en menos de 1 segundo real. Un descarte reproduce lo mismo al repetir el registro de órdenes.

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

### EXP-19 · Hitos y "Camino de la era" · fase 3 · S · depende de EXP-13
- Panel en el menú con los 7 hitos de la era 1, su progreso y la explicación de la salida de la era.
- **CA:** captura a 384 px. Al cumplirse un hito queda en la crónica con importancia 3.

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
