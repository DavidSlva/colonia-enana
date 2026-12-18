# Experiencia de juego: primeros minutos, sesiones, encargos y director de eventos

Fecha: 18 de diciembre de 2026 · Responsable: dirección de experiencia de juego (equipo de diseño).

Este documento decide cómo se siente jugar Colonia Enana en el teléfono durante la Edad de Piedra Viva: qué pasa en los primeros diez minutos, cómo es una sesión corta y una larga, qué objetivos ve el jugador, cómo reparte los eventos el director y cómo se escriben las cartas. Todo lo que se decide aquí ya está en datos en `src/content/` y en tareas en `docs/experiencia/backlog.md`.

Manda sobre este documento lo que diga `docs/decisiones.md` con fecha posterior, y la respuesta de David a las preguntas abiertas de `docs/diseno.md`.

## Resumen de decisiones

1. **Sin tutorial de pantallas.** Se llega a la montaña, se ve una carta de llegada de dos líneas y se juega. Enseñan tres cosas que ya se usan para jugar: los **encargos** (qué conviene hacer), las **pistas** (una burbuja junto al botón que hace falta, solo cuando hace falta) y las **cartas** (qué pasó y por qué).
2. **Diez minutos sin poder perder por mala suerte.** Red de seguridad de 5 días de juego en la dureza recomendada: ningún evento mata, la comida no se acaba sin que el mundo ofrezca una salida, y la primera amenaza no llega antes del día 8.
3. **Sesiones que caben en un rato.** El juego siempre abre en pausa con un resumen de dónde quedó. El botón **⏩ Hasta que pase algo** avanza rápido y se detiene solo. Hay cortes naturales: encargo cumplido, fin de estación.
4. **Una sola cola de "Pendientes"** ordenada por urgencia reemplaza las alertas sueltas: lo que necesita atención está siempre en el mismo lugar, a un toque.
5. **Encargos elegidos por el estado de la colonia**, tres a la vista como máximo, sin castigo por ignorarlos y sin moneda de recompensa. **Hitos** permanentes por era, dos de ellos son la salida de la era.
6. **Director de eventos v1 desde la fase 3**, no desde la fase 8: sin él, las 40 plantillas de la fase 3 no tienen ritmo. Tres ritmos (Madre Musgo, Viejo Martillo, Hueso Loco) y cuatro durezas (Refugio, Crónica, Leyenda, Montaña Hambrienta). El director solo elige entre eventos con causa real y la muestra con "¿Por qué?".
7. **Sin patrones oscuros:** sin energía, sin temporizadores que avanzan con la app cerrada, sin recompensas diarias, sin rachas que se pierden, sin notificaciones que llamen a volver.
8. **Cartas cortas para el pulgar:** título de 32 caracteres, texto de 230 (cuatro líneas a 384 px), hasta tres opciones con el costo a la vista, y la causa en una frase.

---

## 1. Investigación

La consigna de `CLAUDE.md` es mirar cómo lo hacen Dwarf Fortress y RimWorld, y también los buenos juegos de estrategia para teléfono, y decidir cómo hacerlo mejor en el celular.

Nota sobre fuentes: desde esta sesión no se pudo abrir la wiki de RimWorld (`rimworldwiki.com` no está permitido en la red). Lo que se cita de ella sale de los extractos del buscador. Los datos sin fuente son conocimiento general del juego y se marcan como tales.

### 1.1 El narrador de RimWorld

- **Qué es.** Tynan Sylvester diseñó RimWorld como un "generador de historias" más que como un juego, y cuando ambas cosas chocaban elegía la historia ([GDC 2017, resumen en Game Developer](https://www.gamedeveloper.com/design/video-how-i-rimworld-i-found-success-through-ridiculous-contrarian-design); [GDC](https://gdconf.com/news/gdc-youll-see-rimworld-devs-succeeded-everything-wrong)). El narrador intenta seguir una curva de tensión que sube y baja, sin "rematar" a una colonia que ya está sufriendo ([Game Developer, RimWorld y Dwarf Fortress](https://www.gamedeveloper.com/design/rimworld-dwarf-fortress-and-procedurally-generated-story-telling)).
- **Tres personalidades.** Cassandra sube la amenaza de forma pareja con pausas regulares; Phoebe deja periodos largos de calma entre amenazas; Randy no tiene calendario y tira al azar. Cassandra y Phoebe comparten la misma escala de amenaza; Randy le suma un multiplicador al azar ([Crit Pick](https://critpick.me/blog/rimworld-which-storyteller/); [Steam](https://steamcommunity.com/app/294100/discussions/0/6274121610033634565/)).
- **Amenaza según la riqueza.** La riqueza de la colonia se convierte en "puntos de incursión" por una curva por tramos, y cada colono suma puntos que crecen con la riqueza (de 15 a 140 por colono entre 10 000 y 400 000 de riqueza) ([wiki de RimWorld, puntos de incursión](https://rimworldwiki.com/wiki/Raid_points)).
- **Adaptación.** Un contador que sube mientras a la colonia le va bien y baja cuando mueren o caen colonos; multiplica la amenaza. Se ajusta en el narrador personalizado ("impacto de la adaptación") ([wiki, puntos de incursión](https://rimworldwiki.com/wiki/Raid_points)).
- **Cartas con color.** Azul para lo bueno, gris neutro, amarillo malo y rojo amenaza directa ([wiki, eventos](https://rimworldwiki.com/wiki/Event)). Las opciones permiten pausar según el tipo ([Steam](https://steamcommunity.com/app/294100/discussions/0/1746720717342932432)).
- **Lo que frustra.** La crítica más repetida es que las amenazas escalan con la riqueza aunque no haya un motivo en el mundo: se siente como un castigo por progresar, y hay quien dice que el narrador "tira eventos sin conexión con otros sistemas" ([Game Developer](https://www.gamedeveloper.com/design/rimworld-dwarf-fortress-and-procedurally-generated-story-telling)). Nuestro `docs/diseno.md` ya lo rechaza: el director no inventa amenazas.

**Qué tomamos:** la curva de tensión con respiros, la riqueza y la adaptación como reguladores, los colores de carta y las personalidades del narrador. **Qué cambiamos:** la riqueza no crea enemigos; solo decide cuánto puede costar lo que el mundo ya hace posible (un derrumbe necesita una sala sin columnas; una crecida, una galería junto al agua).

### 1.2 Los primeros diez minutos en RimWorld y Dwarf Fortress

- **RimWorld abruma.** Un jugador pidió el reembolso tras 45 minutos por sentirse superado, y otros le respondieron que esa sensación no se va con el tiempo ([Steam](https://steamcommunity.com/app/294100/discussions/0/3764479392875234369)). El consejo más común es pausar a menudo, porque el reloj que corre es la mayor fuente de estrés ([Kotaku](https://kotaku.com/tips-for-getting-started-in-rimworld-1784282548)).
- **El ayudante de aprendizaje de RimWorld** muestra una lección cuando ocurre algo relacionado con un concepto que el jugador todavía no vio ([wiki, ayudante de aprendizaje](https://rimworldwiki.com/wiki/Learning_helper)). Es enseñanza en contexto, que es lo correcto, pero en PC ocupa una columna de la pantalla y en el teléfono no hay lugar para eso.
- **Dwarf Fortress** tardó 16 años en tener tutorial. El de Steam enseña controles, minería, almacenes y zonas ([PC Gamer](https://www.pcgamer.com/the-pcs-most-infamously-complex-game-gets-a-tutorial-after-16-years)) y elige por el jugador el lugar, los enanos y los suministros ([wiki de DF, inicio rápido](https://dwarffortresswiki.org/index.php/Quickstart)). Su lema es "perder es divertido": la caída es parte de la historia ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)).
- **Avisos de Dwarf Fortress.** Cada tipo de aviso puede pausar, centrar la cámara o solo aparecer en la zona de alertas, configurable en Ajustes ([wiki de DF, Announcements](https://www.dwarffortresswiki.org/index.php/Announcements.txt); [wiki de DF, Ajustes](https://dwarffortresswiki.org/Settings)).

**Qué tomamos:** empezar con todo elegido (lugar, colonos, suministros), enseñar en contexto, pausar ante lo importante. **Qué evitamos:** pantallas de reglas, paneles de lecciones permanentes y la primera hora sin saber qué hacer.

### 1.3 Estrategia y simulación en el teléfono

- **Buenas prácticas de primera sesión.** Apple recomienda enseñar el bucle principal en la primera sesión y nada más ([Apple, onboarding para juegos](https://developer.apple.com/app-store/onboarding-for-games/)). Roblox recomienda dejar lo no esencial para sesiones siguientes y cerrar la primera sesión con un momento de alegría diseñado a propósito ([Roblox, onboarding](https://create.roblox.com/docs/production/game-design/onboarding)). No encontramos cifras fiables de duración de sesión para estrategia en el teléfono; usamos las de nuestro propio diseño (5 a 15 minutos, en `docs/diseno.md`) y las ajustaremos con pruebas.
- **Ember Outpost**, el "RimWorld para el teléfono", deja acelerar el tiempo y trae una guía completa que a algunos jugadores les resultó abrumadora ([Pocket Gamer, App Army](https://www.pocketgamer.com/ember-outpost-colony-sim/app-army); [lanzamiento](https://www.pocketgamer.com/ember-outpost-colony-sim/out-now-ios-and-android/)). Lección: una guía larga no reemplaza a la enseñanza en contexto.
- **Prison Architect: Mobile** usa la campaña como tutorial: primero los controles, luego objetivos cada vez más abiertos ([148Apps](https://148apps.com/reviews/prison-architect-mobile-review); [TouchArcade](https://toucharcade.com/2017/06/20/prison-architect-review/)). Su interfaz táctil fue criticada por torpe. Lección: los objetivos guiados funcionan; los menús heredados del PC, no.
- **Frostpunk: Beyond the Ice** comprime la escala del original, pero su progresión gratuita se siente lenta a propósito ([Pocket Gamer](https://www.pocketgamer.com/frostpunk-beyond-the-ice/review)). En el Frostpunk original una sesión con sentido dura de 30 a 90 minutos ([SessionPick](https://www.sessionpick.com/game/frostpunk)), demasiado para el teléfono.
- **Townsmen** tiene misiones con objetivos concretos que gustan, pero las últimas se bloquean tras un pago de "prestigio" y hay esperas para juntar recursos ([Pocket Gamer](https://www.pocketgamer.com/townsmen/review)). Lección: los objetivos son buenos; ponerles barreras de pago o de espera los arruina.
- **The Battle of Polytopia** acota la partida: el modo Perfección dura 30 turnos con puntuación, en un mapa chico, y se critica poco por "rápido" ([Wikipedia](https://en.wikipedia.org/wiki/The_Battle_of_Polytopia); [Macworld](https://www.macworld.com/article/3186485/take-over-the-world-over-and-over-and-over-in-the-battle-of-polytopia.html)). Lección: un límite visible da forma a una sesión.
- **Kingdom Two Crowns** casi no tiene texto ni interfaz: todo es contextual y el jugador descubre las reglas ([Kotaku](https://kotaku.com/kingdom-strips-strategy-games-to-the-bone-1738153839); [Pocket Tactics](https://www.pockettactics.com/kingdom-two-crowns/micro-strategy); [Cubed3](https://www.cubed3.com/games/reviews/nintendo-switch/kingdom-two-crowns)). Lección: el estado del mundo debe verse en el mapa (un huerto seco, una pared que gotea) antes que en un panel.

### 1.4 Retención sin patrones oscuros

- Zagal y otros clasifican los patrones oscuros de los juegos en temporales (exigir tiempo, como la energía o las esperas), monetarios y de capital social. Un estudio de 1496 juegos para teléfono los encontró incluso en juegos "inocentes" ([Niknejad et al., arXiv](https://arxiv.org/abs/2412.05039)). Suben la retención de corto plazo, pero generan desconfianza ([Pocket Gamer.biz](https://www.pocketgamer.biz/feature/78594/prevent-ui-ux-dark-patterns-f2p-mobile-games/)).
- **Notificaciones.** Una PWA puede recibir notificaciones push en Android y en iPhone desde iOS 16.4 si está instalada en la pantalla de inicio ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)), pero necesita un servidor que las envíe. David decidió no tener servidor, y la simulación se detiene con la app cerrada ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_Web_Apps/Guides/Offline_and_background_operation); `docs/decisiones.md`). No hay nada que avisar mientras la app está cerrada.

**Decisión:** el juego retiene con curiosidad (¿qué hay más abajo?), con personas que importan, con historias que se quieren releer y con un objetivo siguiente siempre visible. Nunca con castigos por no volver.

### 1.5 Historias legibles: cartas y leyendas

- RimWorld cuenta con **cartas**: una por suceso, con color y con el foco puesto en quién y dónde ([wiki, eventos](https://rimworldwiki.com/wiki/Event)). Se leen al momento, pero no queda un relato: pasado un rato, la historia se olvida.
- Dwarf Fortress guarda todo en el **modo Leyendas**: figuras, linajes, guerras, objetos que recuerdan a quién mataron ([wiki de DF, modo fortaleza](https://dwarffortresswiki.org/index.php/Fortress_mode); [Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)). Es profundo, pero hay que ir a buscarlo, y sin herramientas externas cuesta leerlo.
- Los arrebatos de Dwarf Fortress ("estados extraños") son un evento de una vez en la vida que da una obra o la locura ([wiki de DF, Mood](https://dwarffortresswiki.org/Mood)), y son de lo más recordado del juego.

**Decisión:** cada evento deja tres rastros: la **carta** (ahora), una **línea de crónica** con importancia de 1 a 3 (para siempre) y la **causa** (el "¿Por qué?", idea 4 de `docs/diseno.md`). Al cerrar cada estación, el juego arma un **resumen con los tres hechos más importantes**: una versión de bolsillo del modo Leyendas que llega sola, sin ir a buscarla.

---

## 2. Los primeros diez minutos

### 2.1 Supuestos de ritmo

Con el calendario actual (`src/core/calendar.ts`), un día de juego dura 1200 ticks, que son 2 minutos reales a 1×, 1 minuto a 2× y 30 segundos a 4×. Una estación dura 30 minutos a 1×. Un colono come cada unos 2 minutos y duerme cada unos 3 minutos de juego a 1× (`src/core/systems/tuning.ts`). Diez minutos a 1× son 5 días; la mayoría de los jugadores acelerará, así que diseñamos para "los primeros 5 a 8 días".

### 2.2 Minuto a minuto (a 1×, dureza Crónica)

| Tiempo real | Día | Qué ve | Qué hace | Qué lo guía |
|---|---|---|---|---|
| 0:00 | 1 | El juego abre **en pausa** sobre la ladera, con siete colonos alrededor de unas piedras. Una **carta de llegada** de dos líneas: el lugar, la estación y "Siete del clan llegaron a la montaña". Un botón: **Empezar**. | Toca Empezar; el tiempo corre a 1×. | Carta de llegada. |
| 0:05 | 1 | Aparece la barra de **encargos** con tres: "Entrar en la montaña", "Sembrar hongos" y, cuando haya escalera, "Un hueco seco". La primera pista apunta al mapa: mover con dos dedos y pellizcar. | Mira alrededor. | `pista_bienvenida`, `pista_encargos`. |
| 0:30 | 1 | Pista junto a 🪜: "Elige 🪜 Escalera y toca el suelo…". | Marca una escalera. Un colono va y cava. | `pista_escalera`, encargo `enc_primera_escalera`. |
| 1:30 | 1 | La escalera llega al nivel −1. Encargo cumplido: un destello en la barra, "+4 Pisó la roca de su nuevo hogar" sobre los colonos y una línea en la crónica. Aparece "Un hueco seco". | Baja con ▼. Pista de niveles. Marca roca con ⛏. | `pista_niveles`, `pista_excavar`. |
| 2:00 | 2 | Primer hambre: los colonos comen de las plantas de la superficie. Pista de huerto junto a 🌱. | Planta un huerto en la superficie o abajo. | `pista_huerto`, encargo `enc_primer_huerto`. |
| 3:00 | 2 | Ya hay algo resuelto: escalera, primer hueco, huerto. Pista de velocidad. | Acelera a 2× o usa ⏩. | `pista_velocidad`. |
| 4:00 a 6:00 | 3 | **Primera carta**, siempre buena o neutra (por ejemplo, "Una figura en la piedra" o "Amistad de pico y pala"). No pausa: entra a Pendientes con una marca. | La abre, toca "¿Por qué?". | `pista_carta`, `pista_pausa`. |
| 6:00 | 3 | Primer mineral si se cava hondo; primer colono ocioso si se acabaron las marcas. | Abre 📋 Trabajo o marca más. | `pista_mineral`, `pista_prioridades`. |
| 7:00 a 10:00 | 4 y 5 | Primer evento **malo menor** posible desde el día 3 (pesadilla, palabras de más), con opciones y pausa. Al cumplir los tres primeros encargos aparecen los siguientes según el estado (despensa, piedra, más espacio). | Decide su primera carta con consecuencias. | Encargos según el estado. |
| ~16:00 | 8 | Primera **amenaza** posible (derrumbe o crecida), solo si existe la causa: una sala grande sin columnas o una galería junto al agua. Antes, una pista lo avisa ("Las salas muy grandes pueden derrumbarse"). | Responde con una carta roja que pausa. | `pista_derrumbe`, `pista_agua`. |

### 2.3 Pistas en lugar de un tutorial

- **Una a la vez**, como burbuja de una o dos líneas junto al botón al que se refiere (`ancla`). Nunca tapa una carta abierta ni la ficha.
- **Al menos 40 segundos reales entre pistas**, y cada una sale una sola vez por partida.
- **Se disparan por un momento** (primera carta, primera crisis, colono ocioso…) **o por el estado** (comida baja, sala grande, agua expuesta), con las mismas condiciones que usan los eventos.
- **Se cierran con un toque.** "Ya sé esto" silencia todo el tema (cámara, excavar, comida…). En partidas nuevas las pistas de temas silenciados no vuelven.
- **Menú → Guía** lista todas las vistas, para releerlas: el equivalente del ayudante de RimWorld, sin ocupar pantalla.
- Contenido: 30 pistas en `src/content/hints.ts`.

### 2.4 Red de seguridad

Con la dureza Crónica, durante los primeros 5 días de juego (Refugio: 15; Leyenda: 3; Montaña Hambrienta: 0):

1. **Ningún evento puede matar** ni dejar una herida que mate.
2. **La comida tiene salida.** Si la comida cae por debajo de 1 ración por colono, el evento "Setas tras la lluvia" sube su peso ×10 (no en invierno). No es una trampa del director: la superficie ya tiene plantas comestibles y el evento las hace crecer.
3. **No hay amenazas** hasta el día `primeraAmenaza` del ritmo (8 en Viejo Martillo) y nunca antes de que exista su causa.
4. **Si muere toda la colonia**, no aparece "Fin del juego", sino una pantalla de **Fin de un capítulo** con la crónica, las tres causas principales y dos botones: "Otra colonia en esta montaña" (misma semilla) y "Otra montaña". El legado entre partidas (pregunta 6 de `docs/diseno.md`) lo amplía después.

### 2.5 Por qué así

- RimWorld y Dwarf Fortress pierden jugadores en la primera hora por exceso de información y reloj corriendo (sección 1.2). En el teléfono pesa el doble.
- Los encargos iniciales salen del mismo sistema que los encargos de toda la partida (peso alto si la colonia está en el día 1), así que no hay "modo tutorial" que programar aparte ni que se rompa.
- Cumplir la regla F de `revision-jugabilidad`: "sin leer instrucciones, se entiende qué hacer en los primeros 30 segundos" y "no se puede perder la colonia en los primeros 10 minutos por algo que el jugador no podía saber".

---

## 3. Sesiones en el teléfono

### 3.1 Principios

- **Siempre se abre en pausa.** El tiempo no corre hasta que el jugador lo decide.
- **Resumen al volver** (si pasaron más de 2 minutos fuera): una carta sin opciones con la fecha, los últimos 3 hechos de la crónica, los encargos activos y lo primero de Pendientes. Botón: **Seguir**. Con esto se descarta el "avance seguro con la app cerrada" que `docs/decisiones.md` dejó pendiente: no hace falta para sesiones cortas.
- **Se puede cerrar en cualquier momento** sin perder nada (ya existe el guardado al ocultar la app).
- **Cortes naturales:** encargo cumplido, carta resuelta y fin de estación (cada 30 minutos a 1×, 7,5 a 4×), que muestra el resumen de estación y pausa.

### 3.2 Una sesión de 3 minutos

1. **0:00:** abre; ve el resumen (10 segundos). Toca Seguir.
2. **0:10:** mira Pendientes: "Comida para 2 días" y una carta ámbar sin resolver. Resuelve la carta (20 segundos).
3. **0:30:** da una o dos órdenes: marca 4 huertos y sube Agricultura a 1 en un colono.
4. **0:50:** toca **⏩ Hasta que pase algo**. Pasa un día y medio en unos 45 segundos.
5. **1:40:** se detiene por "Encargo cumplido: Un huerto por boca". Aparece el siguiente.
6. **2:00 a 3:00:** marca una escalera hacia el nivel siguiente, ⏩ otra vez, cierra la app.

Resultado: una decisión, un encargo cumplido y una historia nueva. Cumple la regla D de `revision-jugabilidad`: "en 3 minutos se logra algo con sentido".

### 3.3 Una sesión de 30 minutos

Unos 12 a 20 días de juego (más de media estación a 2×, una estación entera y algo a 4×): de 3 a 5 encargos cumplidos, una amenaza o dos eventos malos, un consejo o un arrebato, un nivel nuevo, el cambio de estación con su resumen, y tiempo para abrir fichas, reordenar prioridades y leer la crónica.

### 3.4 Velocidades y pausa automática

- **Velocidades:** pausa, 1×, 2×, 4× (las de hoy) y **⏩ Hasta que pase algo**: corre a la mayor velocidad que soporte el teléfono (4× hoy, hasta 8× si el rendimiento lo permite) y se detiene sola ante cualquier cosa de rango 1 a 6 en Pendientes, un encargo cumplido o, como máximo, tras 2 días de juego.
- **Freno automático:** a 4× o más, cuando llega una carta ámbar o roja el juego vuelve a 1× además de pausar, para que al seguir no pase todo de golpe.

| Qué pasa | Pausa | Ajustable |
|---|---|---|
| Carta roja (amenaza) | Siempre, y abre la carta | No |
| Muerte de un colono | Siempre | No |
| Carta ámbar (mala) | Sí | Sí ("pausar en malas", activo por defecto) |
| Crisis de un colono | Sí | Sí ("pausar en crisis", activo por defecto) |
| Carta con opciones de cualquier color | Sí | No: una decisión nunca se toma sola |
| Carta azul o gris sin opciones | No: entra a Pendientes | Sí ("pausar en todo") |
| Encargo cumplido | No, salvo con ⏩ | No |
| Fin de estación | Sí, con el resumen | Sí |
| La app pasa a segundo plano | Siempre, y guarda | No |

Una carta con opciones **sin responder** no bloquea el juego para siempre: si el jugador la cierra sin elegir, queda en Pendientes y, pasados 2 días de juego, se aplica la primera opción (la más prudente; regla de escritura en §6).

### 3.5 "Pendientes": la cola de atención

Un solo botón arriba (debajo del HUD) muestra lo más urgente en una línea y un número con el total. Al tocarlo se abre la lista; tocar un elemento lleva a donde se resuelve (centra la cámara, abre la carta o la ficha). Cada elemento desaparece solo cuando su causa termina. Reemplaza al `#alert` actual.

| Rango | Elemento | Acción al tocar |
|---|---|---|
| 1 | Carta roja sin resolver | Abre la carta |
| 2 | Muerte o crisis nueva | Abre la ficha |
| 3 | Comida para menos de 1 día por colono | Selecciona 🌱 Huerto y centra un lugar libre |
| 4 | Colono herido grave | Abre la ficha |
| 5 | Carta ámbar o con opciones sin resolver | Abre la carta |
| 6 | Marcas que nadie alcanza | Centra la marca y sugiere 🪜 |
| 7 | Colono sin nada que hacer por más de medio día | Abre 📋 Trabajo |
| 8 | Encargo o hito cumplido | Abre los encargos |
| 9 | Cartas azules o grises sin leer | Abre la carta |

---

## 4. Encargos, hitos y crónica

### 4.1 Encargos

- **Qué son:** ideas de la colonia, no órdenes ni misiones de una historia fija. Salen del estado: falta comida → "Llenar la despensa"; hay una sala enorme → "Sostener el techo"; hubo un derrumbe → su peso ×5.
- **Cuántos:** 3 a la vista como máximo. Se ordenan por urgencia: `necesidad` (comida, ánimo, heridos), `progreso` (refugio, piedra) y `curiosidad` (bajar, mineral, oficios). Siempre hay como mínimo uno de progreso o curiosidad, para que la colonia no viva solo apagando fuegos.
- **Cómo se eligen:** cada vez que se cumple, vence o se descarta uno, se sortea entre los `disponible` con su `peso` y `modPeso` (flujo de azar `"encargos"`, determinista). Un encargo cumplido no vuelve a ofrecerse en la misma era, salvo los de necesidad.
- **Sin castigo:** un encargo vence en silencio al pasar `plazoDias`. El jugador puede **descartar uno por día** y sale otro.
- **Recompensas con sentido:** ánimo compartido ("Pisó la roca de su nuevo hogar"), a veces algo de recurso, y siempre una línea en la crónica. **Nunca moneda ni puntos**: la recompensa debe existir dentro del mundo.
- **El consejo del fuego** (evento `social_consejo_del_rumbo`) deja elegir un rumbo (cavar hondo, despensa, cuidado) que multiplica el peso de los encargos de ese tipo durante 30 días. Así el jugador orienta los objetivos sin un menú de misiones.
- **Interfaz:** una barra plegable con tres renglones (ícono, título y una barra de progreso). Tocar uno muestra la descripción y señala la herramienta con su pista.

### 4.2 Hitos de la era

Siempre visibles en **Menú → Camino de la era**. Son permanentes y quedan en la crónica con importancia 3. En la era 1:

- El primer invierno, Diez bocas, Corazón de piedra (nivel −5), La primera obra, Un año sin hambre.
- **Salida de la era** (de `docs/diseno.md`: "excedente de comida varios años seguidos y un lugar fijo defendible"): **Años de abundancia** (3 años seguidos cerrando con 10 raciones por colono) y **Un hogar en la roca** (una estación entera con todos bajo tierra, 8 casillas por colono y un huerto por colono). "Defendible" queda para cuando haya amenazas externas (fase 4 o 9).

Contenido: 15 encargos y 7 hitos en `src/content/goals.ts`.

### 4.3 Crónica y momentos destacados

- Cada evento, encargo e hito deja una línea en pasado con importancia de 1 a 3.
- **Resumen de estación:** al cambiar de estación, una carta con los 3 hechos de mayor importancia de la estación, el número de colonos y la comida guardada. Es un punto de corte natural (§3.1).
- **Crónica completa** en Menú, filtrable por colono (base de la fase 6 y de la idea 7, "Libro de la colonia").

---

## 5. Director de eventos v1 (era 1)

### 5.1 Qué hace

Cada cuarto de día (300 ticks, 30 segundos a 1×), con el flujo de azar `"director"`:

1. **Mide** las métricas de la colonia (`Metrica` en `src/content/types.ts`): comida, población, profundidad, salas grandes, agua expuesta, ánimo, heridos, muertes recientes.
2. **Calcula la riqueza, el presupuesto y la tensión** (§5.3).
3. **Decide si toca un evento:** probabilidad = `eventosPorDia` de la fase del ciclo ÷ 4 (cuatro pasadas por día).
4. **Elige la gravedad** con los pesos de la fase, filtrados por enfriamientos, tensión y red de seguridad.
5. **Junta los candidatos** de esa gravedad: plantillas de la era cuyas `condiciones` se cumplen, cuyo `costo` cabe en el presupuesto, que no están en enfriamiento y para las que se pueden elegir todos los actores. Si no hay ninguno, baja una gravedad (amenaza → mala → neutra → buena) o no hace nada.
6. **Sortea** uno con `peso × modPeso`, elige los actores, aplica los efectos o muestra la carta, y anota el evento (con sus actores y su causa) en la crónica.

Los eventos encadenados (`encadenar`) se programan para un tick concreto y salen aunque el ciclo esté en calma, pero respetan la red de seguridad.

### 5.2 Ciclo de tensión

Cada ritmo define un ciclo de cuatro fases: **calma, subida, pico y respiro** (`src/content/director.ts`).

| Ritmo | Ciclo | Lo que se siente | Amenazas |
|---|---|---|---|
| **Madre Musgo** | 10 días: 5 calma, 2 subida, 1 pico, 2 respiro | Mucho tiempo para construir. Para quien quiere la historia más que el peligro | Mínimo 8 días entre amenazas; la primera, desde el día 12 |
| **Viejo Martillo** (por defecto) | 6 días: 2, 2, 1, 1 | Golpe y respiro, golpe y respiro | Mínimo 4 días; la primera, desde el día 8 |
| **Hueso Loco** | Sin ciclo | Cualquier cosa, cualquier día | Mínimo 2 días; la primera, desde el día 6 |

Seis días de Viejo Martillo son 12 minutos a 1× o 3 minutos a 4×: en una sesión de 10 minutos a 2× se ve un ciclo completo, con su pico y su respiro.

### 5.3 Riqueza, presupuesto, adaptación y tensión

- **Riqueza** = comida + piedra + 4 × mineral + 8 × huertos + 0,5 × casillas excavadas + 150 × obras + 40 × colonos.
- **Presupuesto de amenaza** = (10 + riqueza ÷ 25) × multiplicador de la dureza × adaptación. Un evento malo o una amenaza solo es candidato si su `costo` cabe. Al principio (unos 350 de riqueza) el presupuesto ronda 19 en Crónica: alcanza para filtraciones y heridas, no para un derrumbe (20). Con más riqueza, la colonia "habilita" amenazas mayores; aun así cada amenaza exige su causa física.
- **Adaptación** (de RimWorld, más simple): empieza en 0,8 y se mueve dentro del rango de la dureza. Sube 0,02 por día sin pérdidas; baja 0,25 por muerte, 0,08 por herida grave y 0,05 por crisis. Una colonia que sufre recibe golpes más chicos; una que prospera, más grandes.
- **Tensión** (0 a 100), medida y no inventada: 30 × fracción de colonos con hambre + 0,4 × ánimo medio negativo + 10 por herido + 20 por muerte en los últimos 5 días + lo que sumen los efectos `tension`, que se desvanece un 10 % por día.
  - Con tensión de 40 o más: no hay amenazas.
  - Con 60 o más: solo eventos buenos o neutros (respiro forzado).
  - Con ánimo medio bajo −25: no salen eventos personales ni sociales malos. Es la lección de Dwarf Fortress sobre las "espirales de rabietas" (`docs/diseno.md`): no se patea al que está en el suelo.

### 5.4 Enfriamientos

- Por plantilla: `enfriamiento` en días.
- Entre malas: `minEntreMalas` del ritmo; entre amenazas: `minEntreAmenazas`.
- Entre cartas que pausan: 0,5 días (1 minuto a 1×), salvo cadenas.
- Por familia: 1 día (no dos eventos de subsuelo seguidos).
- Por actor: 2 días (un mismo colono no protagoniza dos cartas seguidas, salvo en cadenas).

### 5.5 Durezas

| Dureza | Amenaza | Red de seguridad | ¿Un evento puede matar? | Adaptación | Pérdidas |
|---|---|---|---|---|---|
| **Refugio** | ×0,4 | 15 días | No | 0,5 a 1,0 | ×0,5 |
| **Crónica** (recomendada) | ×1,0 | 5 días | Sí | 0,6 a 1,2 | ×1,0 |
| **Leyenda** | ×1,4 | 3 días | Sí | 0,7 a 1,4 | ×1,25 |
| **Montaña Hambrienta** | ×2,0 | Ninguna | Sí | 0,8 a 1,6 | ×1,5 |

La pantalla de partida nueva muestra dos filas de tarjetas grandes (ritmo y dureza) con su lema, ya elegidas en Viejo Martillo y Crónica: se puede empezar sin leer nada.

`docs/diseno.md` menciona también la velocidad del coste de complejidad y si el saber se puede perder: esos ajustes llegan con la fase 5, como parte de la dureza.

### 5.6 Formato de las plantillas

Interfaces en `src/content/types.ts` (`EventoPlantilla`, `Condicion`, `Actor`, `Efecto`, `Opcion`). Lo esencial:

```ts
{
  id: "subsuelo_filtracion",          // estable: se guarda en partidas y crónica
  familia: "subsuelo",                 // personal | natural | subsuelo | social | arrebato
  gravedad: "mala",                    // buena | neutra | mala | amenaza → color y pausa
  eras: [1], peso: 4,
  modPeso: [{ si: [...], x: 3 }],      // multiplicadores según el estado
  condiciones: [{ m: "agua_expuesta", op: ">=", v: 1 }],   // la causa real
  actores: [{ rol: "a", filtro: { profundidad: 1 } }],      // quién protagoniza
  enfriamiento: 6, costo: 8,           // días; presupuesto de amenaza
  titulo, texto, causa,                // carta y "¿Por qué?"
  opciones: [{ texto, requiere?, efectos: [...], resultado }],  // o `efectos` sin opciones
  cronica: "El agua se filtró en las galerías del nivel {nivel}.", importancia: 1,
}
```

- **Condiciones:** métricas con `porColono`, estación, banderas (cadenas y tradiciones), "ya ocurrió / no ocurrió", encargos cumplidos y "hay un colono que…".
- **Actores:** filtros por oficio, rasgo (ids de `FACETS`), ánimo, profundidad, miedo y relación con otro actor; formas de elegir (más hábil, más triste, más viejo…).
- **Efectos:** recurso, ánimo con motivo visible, pensamiento de `people/data.ts`, experiencia, herida, relación, pausa de trabajo, crisis, cambios del mapa (derrumbe, inundación, veta, hueco, setas), llegada de colonos, banderas, cadenas, tensión, obra y encargo.
- **Reglas que valida `src/content/content.test.ts`:** ids únicos; textos dentro de los límites; variables bien formadas y con su rol declarado; rasgos, miedos y oficios que existen; cadenas, encargos y pistas que existen; malas con costo y buenas sin costo; toda plantilla no encadenada con al menos una condición (causa); como mucho 3 opciones.

Contenido: 29 plantillas en `src/content/events-era1.ts` (8 personales, 4 naturales, 8 del subsuelo, 6 sociales y 3 de arrebato creador), de las que 2 son amenazas.

---

## 6. Guía de estilo para cartas, registro y pistas

### 6.1 Tono

- **Sobrio, cercano, con humor seco.** Las cosas se cuentan como las contaría alguien del clan junto al fuego: concretas, sin solemnidad ni chistes forzados. Las muertes y las crisis se cuentan con respeto. (Pendiente de la pregunta 8 de `docs/diseno.md`; este es el valor por defecto que proponemos.)
- **Español neutro latinoamericano:** "celular", "ustedes", tuteo en las instrucciones ("Excava", "Toca"), sin voseo ni "vosotros".
- **El narrador está fuera de la colonia**, en tercera persona y en presente para la carta ("{a.nombre} despertó gritando…"), en pasado para la crónica ("{a.nombre} soñó que la roca respiraba.").
- **Nada de jerga de otros juegos:** no "estado extraño", "inspiración", "colapso mental", "incursión" ni nombres de narradores ajenos. Términos propios: arrebato creador, crisis, consejo del fuego, encargo, hito, crónica, ritmo, dureza.

### 6.2 Forma de una carta

1. **Título** (hasta 32 caracteres): una imagen o una exclamación. "Grietas en el sueño", "¡Derrumbe!".
2. **Texto** (hasta 230 caracteres, unas cuatro líneas a 384 px): un detalle sensorial, quién y qué pasa. Una o dos frases.
3. **Causa** (hasta 120): por qué pasó, en el mundo. Sin cifras internas del director.
4. **Opciones** (hasta 3, de hasta 40 caracteres): verbo en infinitivo o frase corta, con el costo visible entre paréntesis si lo hay: "Sellar con piedra (−8 piedra)". **La primera opción es la prudente**: es la que se aplica sola si el jugador nunca responde.
5. **Resultado** (hasta 120): qué cambió, en una frase. Va al registro.
6. **Crónica** (hasta 100): el hecho en pasado, para leerlo años después sin contexto.

### 6.3 Variables

- `{a.nombre}`, `{b.nombre}`, `{c.nombre}`: nombres de los actores declarados.
- `{a.oficio}`: el oficio clave del actor o su mejor oficio ("minería").
- `{a.o}`: terminación de género ("o"/"a") para adjetivos inevitables. Mejor evitarla: escribir con el nombre o con verbos ("{a.nombre} volvió con otra cara" en vez de "volvió más tranquilo").
- `{cantidad}`, `{material}`, `{nivel}`, `{estacion}`, `{colonia}`, `{dias}`, `{poblacion}`: valores del momento.
- Cualquier otra variable es un error: la prueba de contenido la rechaza.

### 6.4 Registro y pistas

- **Registro:** una línea de hasta 60 caracteres, con sujeto y verbo: "Mirna encontró mineral". Sin signos de exclamación salvo peligro.
- **Pistas:** hasta 120 caracteres, en segunda persona, con el ícono del botón que nombran ("Elige 🪜 Escalera…"). Dicen qué hacer, no cómo funciona el sistema por dentro.
- **Etiquetas de ánimo:** hasta 40 caracteres, en pasado o como estado, desde el punto de vista del colono: "Vio el cielo otra vez", "Días sin ver el sol".

### 6.5 Lista de control antes de agregar una plantilla

1. ¿Tiene una causa real en `condiciones` y la explica en `causa`?
2. ¿Cambia lo que hace algún colono (las tres pruebas de `docs/diseno.md`)?
3. ¿Se entiende sin haber leído nada más?
4. ¿Las opciones son distintas de verdad (no una buena y una tonta)?
5. ¿Funciona con cualquier nombre y cualquier género?
6. ¿Pasa `npx vitest run src/content`?

---

## 7. Qué queda para David

Se listan en `docs/experiencia/backlog.md` (sección "Decisiones de David"), cada una con el valor por defecto que usamos mientras tanto: el tono (pregunta 8), la magia (pregunta 4), cómo termina (pregunta 3), el legado (pregunta 6) y el avance con la app cerrada.
