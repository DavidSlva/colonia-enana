# Diseño general del juego de enanos: de la Edad de Piedra al futuro

Dec 18, 2026 · @David Silva

## Visión y pilares

Un simulador de colonia enana para celular que mezcla el mundo de Dwarf Fortress con la jugabilidad de RimWorld: un mundo vivo, con historia y eventos casi tan profundos y azarosos como los de Dwarf Fortress, que se juega con la claridad y el control de RimWorld desde la pantalla de un teléfono. Una sola civilización recorre el camino desde clanes de la Edad de Piedra hasta una era futurista, y cada era se gana con mucho esfuerzo. La historia no está escrita: surge de las decisiones del jugador, de la semilla del mundo y de lo que hace cada enano.

Seis pilares guían cada decisión de diseño (los cimientos de `docs/cimientos.md` los vuelven reglas que se pueden revisar):

1. **Mundo como Dwarf Fortress.** Mundo, historia previa, pueblos, criaturas y eventos generados con mucho detalle; el resto del mundo sigue viviendo mientras juegas, y casi cualquier cosa puede pasar.
2. **Jugabilidad como RimWorld.** Se ve quién es cada enano y por qué se siente como se siente, se dan prioridades y órdenes directas, y cada evento llega con la información necesaria para decidir.
3. **Historia emergente, no guion.** No hay eventos fijos como “la Revolución Industrial”. Hay condiciones (excedente de comida, carbón, ciudades densas, escritura) y, cuando se cumplen, la sociedad puede dar el salto, o no.
4. **Avanzar cuesta mucho.** Cada era exige sostener a la vez población, conocimiento, energía, materiales y estabilidad. Retroceder (colapsos, edades oscuras) es posible y forma parte de la historia.
5. **Todo se genera y todo es reproducible.** Mundo, culturas, historia previa, eventos y descubrimientos salen de una semilla. Misma semilla y mismas decisiones dan la misma historia.
6. **Hecho para el celular.** Partidas que se juegan en ratos cortos, pausa automática cuando pasa algo importante, y una interfaz que se maneja con el pulgar.

El juego toma ideas de mecánicas de otros juegos, pero sus razas, dioses, nombres, tecnologías y textos son propios.

## Mapa del documento: cimientos, secciones, fases y ganchos

Agregado en el review del 19 de diciembre de 2026 (decisión "Review del diseño con los cimientos"). Sirve para leer el documento desde el celular: dónde vive cada cimiento de `docs/cimientos.md`, en qué fase entra, qué está hecho y cómo se tocan los sistemas. El detalle sigue en cada sección. Cuando este documento y `docs/decisiones.md` no coinciden, manda la decisión más reciente.

### Cada cimiento y su sección

| # | Cimiento | Sección de este documento | Fases | Estado (19 dic 2026) |
| --- | --- | --- | --- | --- |
| 1–4 | Cómo trabajamos | "Regla de trabajo para los agentes" y las skills de `.claude/skills/` | Todas | Vigente |
| 5 | Celular primero | "Cómo se juega: RimWorld en el celular" y "Qué es viable en un celular" | Todas | Vigente; cada cierre lo mide (`revision-jugabilidad`) |
| 6 | Sin servidor, determinista | "RNG con semilla y determinismo" | 1 | Hecho; guardar a mitad = no guardar (`settleHooks`) |
| 7 | Escala por niveles de detalle | "Nivel de detalle según distancia" y "Qué es viable en un celular" | 1, 6c, 7b | 500 N0 + 10 000 N1 medido en el teléfono; 6c tramos 1 y 2 hechos; mapa por bloques (6c-3) pendiente |
| 8 | Gran escala y muchas eras | "Eras y cómo se pasa entre ellas" y "Eras futuras" | 5, 10, 11 | Se juegan la Piedra Viva y el Asentamiento |
| 9 | El lugar importa | "El lugar aprieta" | 4, 6b, 6f | Hecho (fase 4), con agua y huertos encima |
| 10 | Agua viva | "Agua, viento y energía" | 6b, 6b-3, 10, 11 | 6b-1, 6b-2 y 6b-3 hechas (humo, chimenea, viento, cisterna, desagüe, acequias entre niveles) |
| 11 | Varias ciudades y mapas grandes | "Varias ciudades y mapas grandes" | 6c, 7b | 6c-1 y 6c-2 hechos; 7b tramos 1 y 2 hechos; 6c-3 pendiente |
| 12 | Sucesos raros | "Sucesos raros y una historia que no se repite" | 6d y cada fase | 6d tramo 1 hecho (16 detonantes); prueba de las 100 semillas pendiente |
| 13 | Construcción con autonomía | "Construcción: lo hacen ellos, decides tú" | 6a, 6a-2 | 6a, 6a-2 y talleres hechos; despensa, leña, tumbas, reparar y lente pendientes |
| 14 | El saber vive en las personas | "Árbol tecnológico no lineal" | 5 | Hecho (fase 5) |
| 15 | La historia se puede leer | "La crónica" | 6 | Hecho (fase 6) |
| 16 | Causas claras y avisos antes | "Avisos, causas y pocos toques" | Todas | Vigente; "Solo lo importante pausa" |
| 17 | Poco toque | "Avisos, causas y pocos toques" y "La regla que mantiene esto jugable" | Todas | Vigente |
| 18 | No frustrar | "Dificultad y fracaso" | Todas | Vigente |
| 19 | Lo que se descubre se ve | "Descubrimientos que se ven" y las fichas de cada fase | 6e y cada fase | 6e hecha; deuda de vista 4 contados y 4 escondidos |
| 20 | Huertos vivos | "Huertos vivos" | 6f | Tramo 1 hecho; tramos 2 y 3 pendientes |
| 21 | Lo hecho a mano | "Elaboración: lo que se hace con las manos" | 6g | Tramo 1 unido a main (piezas con material, grado y desgaste); quedan sus pendientes y el tramo 2 |
| 22 | Comerciar con gente que recuerda | "Comercio: lo que se da, se cambia y se vende" | 7c | Tramos 0 y 1 hechos; el tramo 2 espera a la 7b tramo 2 |

### Cómo se tocan los sistemas

Cada gancho está descrito en las dos secciones que une. Si falta en una, es un hueco (ver `docs/revisiones/diseno-review-2026-12.md`).

| Gancho | Qué pasa de un lado al otro | Dónde está | Estado |
| --- | --- | --- | --- |
| Agua → huertos | La condición "agua" de cada bancal sale de la cuenca, la acequia o el pozo (`aguaOf(sim).fuenteAgua`; `aguaDisponible` se quitó en CIE6-14); el limo da +50 % al cosechar; cada cuenca se gasta por las casillas sembradas | "Agua" (Ganchos) y "Huertos vivos" (Ganchos) | Hecho |
| Agua → construcción | Nada se cava hacia el agua sin confirmar (13b); pozo y acequia; dormitorios lejos de las cuencas; chimenea sola por humo | "Agua" y "Construcción" (regla 2, regla 3) | Hecho (la chimenea, en la 6b-3) |
| Agua y huertos → sociedad | De quién es el pozo o la nasa, turnos de riego, ronda del agua; huerto común o parcelas (crisis de la era) | "Agua" (En qué fase entra), "Huertos vivos" (Ganchos) y "Sociedad" (Ganchos) | Fase 7 |
| Huertos ↔ comercio | La reserva mínima pide el invierno y la semilla; la semilla comprada puede traer peste; el comercio no saca la comida de la banda de ECON-01 | "Huertos vivos" (Ganchos) y "Comercio" (reglas 6 y 7) | 7c tramo 1 y 6f tramo 2 |
| Elaboración ↔ huertos y agua | Azada, hoz y cesto del granjero; vasija de semilla; odre, pozal y cántaro; la nasa que se gasta | "Elaboración" (Comida, huertos y agua) y fichas G4 a G9 | 6g tramo 1 |
| Elaboración ↔ comercio | El contrato del objeto (forma, categoría, material, calidad, autor, estilo, origen, año, marca Nunca); hoy los bienes pasan por `FuenteBienes` (`AlmacenHoy`) | "Comercio" (Lo que necesita de la elaboración) y "Elaboración" (Ganchos para el comercio) | 6g y 7c tramo 1 |
| Elaboración y comercio → crónica | Pieza con nombre, primer trato, la pieza vendida que vuelve | "Elaboración" (Crónica y Libro) y "Comercio" (Fichas) | Primer trato hecho; piezas en 6g tramo 2 |
| Construcción ↔ elaboración | Talleres deducidos con grado y puntos de lugar (`tallerDe`, `tallerDeOficio`, `talleres`); el banco lo pone la 6g (`bancoHook`) | "Construcción" (ficha 12) y "Elaboración" (regla 5) | Contrato hecho; uso en 6g |
| Varias ciudades ↔ saber ↔ eras | La mudanza lleva saber; cada ciudad sabe lo que saben sus vivos; la era es del pueblo entero | "Varias ciudades" (Ganchos), "Árbol tecnológico" y "Eras" | Confirmada e implementada (7b tramo 2, DREV-02) |
| Varias ciudades ↔ crónica y lengua | Cada hecho lleva su ciudad (`c`); la ciudad hija deriva a un dialecto | "Varias ciudades" (regla 11) y "La crónica" | Hecho (7b tramo 2: dialecto y crónica del pueblo) |
| Varias ciudades ↔ construcción y elaboración | Obras de sueño con el mismo planificador; pilas y talleres por ciudad, producción por tasa al dormir | "Construcción" (Escala) y "Elaboración" (Varias ciudades) | 7b |
| Varias ciudades ↔ comercio | Caravanas propias, cuenta entre ciudades, mercaderes con la moneda | "Varias ciudades" (reglas 6 y 7) y "Comercio" (7b) | 7c tramo 2 (caravanas propias, rutas y cambio entre ciudades hechos el 19 de diciembre de 2026; la moneda, después) |
| Sucesos raros ↔ todo | Toman lugares, personas y objetos reales de cada sistema: la despensa vieja, la crecida grande, la saltona, la hornada que cantó, la sal con arena; dejan relato, nombre del año y ganchos | "Sucesos raros" (En qué era y fase entra) y la subsección "Sucesos raros" de cada sistema | Motor hecho; catálogos por fase |
| Saber → todo | Cada saber se ve (`seVe`), abre oficio y, al olvidarse, deja las cosas sin quien las haga ni repare | "Descubrimientos que se ven" (reglas 5 a 7) | Hecho en la 6e; deuda en el backlog |
| Todos → crónica | `sim.cronica?.record({...})` con `c` si no es la ciudad principal | "La crónica" | Hecho |
| Criaturas ↔ lugar, historia y exterior | Fauna por bioma, roca, agua, salvajismo y capa; Grandes con leyenda en `HistoriaPrevia.bestias` (historia v2), ruinas con causa "bestia", rumores y hecho de fuera "bestia", riesgo del camino | "Criaturas fantásticas" (Integración) y "Historia previa y mundo exterior" | Diseño (23 dic, fase 8e) |
| Criaturas ↔ elaboración, saber y comida | Materiales de criatura (seda, cera, quitina, escamas, cuernos, restos de una Grande como pieza con nombre); saberes de rastreo y crianza; crianza y ofrendas cuestan comida (ECON-01) | "Criaturas fantásticas" (Materiales) y "Elaboración" | Diseño (23 dic, fase 8e) |
| Criaturas → guerra (9) y magia | `AmenazaHook` y `LuchadoresHook` de la 9 (la bestia que asedia como bando `bestia`, criados que pelean), `bestiasDeClan` y `renombre` y `MagiaCriaturasHook` (origen obra o sierva, don, esencia, alMorir, ofrenda) | "Criaturas fantásticas" (Ganchos) | Diseño (23 dic); los usan la 9 y "Magia y dioses" |
| Dioses y magia ↔ religión, saber, construcción, agua, huertos, criaturas, guerra | Las ofensas llegan por ganchos de cada sistema (`DiosesApi.ofender`, aviso en la tarjeta con `ofenderia`); los favores, castigos y marcas vuelven por `st.arcano` (`ArcanoGanchos`); las técnicas son saber del dominio "arcano" | "Magia y dioses" (Integración) | Diseño (23 dic 2026) |

### Números vigentes

Una sola lista para no copiarlos mal. Si cambian en el código por una decisión, se cambian aquí.

- **Reloj:** 10 ticks por segundo a 1×; 1 día = 1200 ticks (2 minutos a 1×); 15 días por estación, 4 estaciones: **un año son 60 días** (`src/core/calendar.ts`). Velocidades 1×, 2×, 4× y ⏩ (avance rápido hasta que pase algo).
- **Escala (cimiento 7):** 500 N0 + 10 000 N1, media ≤ 0,5 ms y máximo ≤ 8 ms por tick (ningún tick de más de 8 ms), 60 fps. La 6c se pone una meta más dura para el mapa grande: máximo ≤ 4 ms. El presupuesto del worker es de 4 a 6 ms por tick.
- **Mapa local:** hoy 128 × 128 × 10 en la partida real. El marco de 384 × 384 × 64 con bloques que duermen es de la 6c-3, todavía sin hacer.
- **Mundo:** 40 × 56 celdas (una celda, un día de camino), unos 10 clanes N2 que se simulan una vez por estación.
- **Guardado:** `SAVE_VERSION` 6, por partes (6c-3, tajada 1): colonos, meta, un bloque por módulo (`sim.saveHooks`) y el mapa solo en los bloques de 16 × 16 × 1 tocados, cada parte comprimida aparte con el DEFLATE propio; el teléfono escribe solo las partes que cambiaron. Lee v3, v4 y v5.
- **Saber:** 28 descubrimientos en `src/content/saber.ts` (el 28.º, "Marcha larga", de la 7b tramo 2). Deuda de vista: 4 contados (`DEUDA_TOPE`: relato, surco, corral, narria) y 4 escondidos (galería, acequia, piedra pulida, luz fría).
- **Cartas:** título 32, texto 230, causa 120 letras; objetivos de 44 px y letra de 12 px o más; momento de primera vez, uno por día como mucho.
- **Vasija:** guarda 25 raciones (`VASIJA_CAP`); la 6g la mantiene (decisión "Fase 6 cerrada (completa)").
- **La mano:** `A_GEAR`, un valor propio de 16 bits (`AGENT_STRIDE` 9), desde la 6g tramo 1; los 5 bits viejos de `A_FLAGS` quedan libres.

## Regla de trabajo para los agentes: cómo resolver dudas de diseño

Regla fijada por David el 18 de diciembre de 2026: cuando a un agente le quede una duda de diseño, no espera a una persona; investiga y decide, para que el desarrollo avance sin supervisión humana.

1. **Investigar a Dwarf Fortress.** Cómo resuelve ese mismo problema, con fuentes (wiki, artículos o charlas de sus creadores).
2. **Investigar a RimWorld.** Cómo lo resuelve, con fuentes.
3. **Proponer cómo hacerlo mejor.** Una solución que supere a ambos según los pilares de este documento.
4. **Adaptarlo al celular.** Que pase las tres pruebas: cambia lo que hace algún enano, se entiende en una carta o ficha de teléfono y genera historias.
5. **Decidir y registrar.** El agente elige, lo implementa y deja la decisión en un registro de decisiones del repositorio (fecha, duda, qué hacen los dos juegos, qué se eligió y por qué, fuentes), y si corresponde actualiza este documento.

Las preguntas abiertas del final se resuelven con esta misma regla cuando el desarrollo las necesite y David no las haya respondido; su respuesta, cuando llegue, reemplaza la decisión del agente.

**Cómo se trabaja (agregado de David, 18 de diciembre).** El uso de tokens nunca es una limitante: cada investigación y cada decisión se hacen de forma exhaustiva, sin recortar fuentes ni pruebas para ahorrar. Al mismo tiempo se cuida el tiempo: todo lo que pueda hacerse en paralelo se hace en paralelo, por ejemplo investigar Dwarf Fortress y RimWorld a la vez con agentes separados, o avanzar sistemas independientes del juego al mismo tiempo, y solo se espera cuando una tarea de verdad depende del resultado de otra.

## Cómo se juega: RimWorld en el celular

El jugador dirige una colonia continua, en tiempo real con pausa, como en RimWorld; las eras avanzan a lo largo de generaciones de esa misma colonia, que crece de cueva a ciudad.

### Control

- **Prioridades de trabajo.** Cada enano tiene una lista de oficios con prioridad de 1 a 4 o desactivados, como la pestaña de trabajo de RimWorld, donde todo lo de prioridad 1 se hace antes que lo de prioridad 2 ([wiki de RimWorld, trabajo](https://rimworldwiki.com/wiki/Work)). En el celular se edita por enano (una lista que se ordena arrastrando) o por oficio (“¿quién mina?”), en vez de la tabla grande del PC.
- **Órdenes directas.** Tocar un enano y luego un objetivo da un menú de acciones posibles (“tallar esta veta”, “rescatar”, “arrestar”).
- **Reclutar.** En combate o emergencia se recluta a uno o varios enanos y se mueven a mano; al soltarlos vuelven a su rutina.
- **Planificación.** Zonas (almacén, dormitorio, huerto), órdenes de excavación y construcción dibujadas con el dedo, horarios de trabajo, descanso y culto.
- **Límites.** Un enano en crisis, en un arrebato creador o cuyos valores chocan con la orden puede negarse. El jugador manda, pero no es dueño de sus enanos.

### Legibilidad

- **Ánimo con motivos.** El ánimo es la suma de pensamientos visibles, cada uno con su causa y su valor (+8 “comió en un salón hermoso”, −12 “vio morir a su hermano”), como en RimWorld, donde el ánimo sube o baja hacia la suma de los pensamientos ([wiki de RimWorld, ánimo](https://www.rimworldwiki.com/wiki/Mood)).
- **Crisis con umbrales.** Bajo ciertos niveles de ánimo llegan crisis menores, mayores o extremas; la personalidad de cada enano decide cuál (llorar, emborracharse, romper cosas, huir, atacar). Con ánimo alto llegan inspiraciones.
- **Profundidad escondida, no oculta.** Los 24 rasgos, los valores y los recuerdos de estilo Dwarf Fortress están en la ficha del enano; la pantalla principal solo muestra lo que cambia decisiones.
- **Cartas de evento.** Cada evento importante muestra una carta: qué pasó, quién está involucrado, por qué (su causa en el mundo) y, si hay, opciones. Solo lo urgente pausa (ver "Avisos, causas y pocos toques").

### Ritmo en el celular

- Velocidades 1×, 2× y 4×, avance rápido (⏩, hasta que pase algo) y pausa; pausa automática solo ante lo importante, con el modo "Preguntar todo" para quien quiera más.
- Sesiones de 5 a 15 minutos deben dejar algo resuelto: una cosecha, una construcción, un evento.
- Un “avance rápido de temporada” para cuando la colonia está estable, que se detiene solo ante cualquier evento importante.

### Avisos, causas y pocos toques

*Cimientos 16, 17 y 18.* Lo que ya se hizo y vale para todo sistema nuevo:

- **Toda carta dice por qué.** Gravedad con color, forma y palabra (buena, neutra, mala, amenaza) y un botón **¿Por qué?** con cláusulas que son verdad en el estado de ese momento; una prueba las vuelve a evaluar (sucesos raros, huertos, comercio, obras solas).
- **El aviso llega antes del daño.** La peste se ve en el bancal al menos un día antes, el suceso raro con daño tiene señal de 3 días o más, la crecida avisa 3 días antes con la vega marcada, la galería no se anega sin confirmar "Detrás hay agua", el invierno y la sequía se cuentan con tiempo.
- **Solo lo importante pausa** (decisión del 18 de diciembre de 2026). De fábrica pausan las amenazas, el peligro de muerte, la última comida y la era; lo demás espera en Pendientes con su opción por defecto (la prudente), vence a los 2 días y queda dicho lo que se eligió. "Preguntar todo" vuelve a parar en todo con un toque. Meta: como mucho 6 pausas por hora a 1× (medido: 1,4).
- **Pendientes** junta lo que espera una decisión; **Resumen al volver** y "Mientras no estabas" cuentan lo que pasó al abrir.
- **Lo cotidiano se resuelve solo.** Obras solas, reparto de camas, rutinas del granjero, reservas de la elaboración y la propuesta del trato los arma la colonia; el jugador decide lo que cambia el rumbo. Toda nueva mecánica que pida tocar mucho se rediseña (la elaboración, como mucho una vez por día de juego; el trato, en 3 toques).
- **El fracaso se entiende.** La muerte y la hambruna dicen su causa (`porQueFalta` de los huertos, causas de la crónica); un lugar difícil se juega respondiendo a los avisos (ver "El lugar aprieta").

## Qué lo haría mejor que Dwarf Fortress y RimWorld

Igualar a los dos en profundidad y jugabilidad es la base; para superarlos, el juego apuesta por ocho ideas que ninguno de los dos tiene como centro, todas pensadas para caber en un celular.

| # | Idea | Qué hace | Por qué supera a ambos | Costo en el celular | Fase |
| --- | --- | --- | --- | --- | --- |
| 1 | La historia entera de un pueblo | La misma colonia atraviesa siglos y nueve eras, con colapsos y renacimientos | Un fuerte de Dwarf Fortress o una colonia de RimWorld rara vez dura más de unas décadas de juego; aquí el objetivo es el largo plazo | Medio: generaciones resumidas cuando hay avance rápido | 5 en adelante |
| 2 | Linajes y dinastías | Árbol familiar con rasgos heredados, reputación de familia, rencores y deudas que pasan de padres a hijos | Las familias existen en ambos, pero aquí son el hilo de la historia entre eras | Bajo: datos ligeros por enano | 2 y 7 |
| 3 | El saber tiene dueño | Cada descubrimiento lleva el nombre de quien lo inventó, vive en maestros y libros, se pierde y se redescubre | En ambos la investigación es una barra de progreso; aquí perder a un sabio puede costar una era | Bajo | 5 |
| 4 | “¿Por qué pasó esto?” | Cada carta de evento tiene un botón que muestra la cadena de causas (la sequía bajó la cosecha, el líder subió el tributo, la facción minera se rebeló) | Dwarf Fortress tiene causas pero cuesta encontrarlas; RimWorld es claro pero sus amenazas no siempre tienen causa en el mundo | Bajo: el registro de eventos ya guarda las causas | 6 |
| 5 | Tradiciones que nacen de lo que haces | Lo que el jugador repite se vuelve costumbre: si siempre celebras la cosecha, nace una fiesta; si siempre ejecutas a los ladrones, nace una ley no escrita que las generaciones siguientes juzgan | La cultura aprende del jugador, no solo de reglas predefinidas | Bajo | 7 |
| 6 | Crónicas con punto de vista | La historia la escriben cronistas enanos con sesgos: el cronista del clero y el de los mineros cuentan distinto la misma revuelta, y los rumores de lejos pueden ser falsos | Ambos registran hechos objetivos; aquí el jugador interpreta versiones, como en la historia real | Bajo: variantes de texto con gramáticas | 6 |
| 7 | Libro de la colonia para compartir | La crónica se convierte en un libro con capítulos por era, retratos generados y momentos clave, que se comparte como imagen o texto junto con la semilla del mundo | Las historias de ambos juegos se comparten a mano; aquí el juego las arma solo | Medio | 6 y 10 |
| 8 | Volver a ver la historia | Como todo es determinista, se puede rebobinar la crónica y ver el mapa de la colonia en cualquier año pasado; otro jugador puede jugar tu mismo mundo y comparar destinos | Ninguno de los dos ofrece repetición de una partida completa | Medio: se guardan instantáneas cada cierto tiempo | 1 y 10 |

### La regla que mantiene esto jugable

Superar a ambos no significa sumar más sistemas que ellos. Cada sistema nuevo tiene que cumplir tres pruebas antes de entrar: que cambie lo que hace algún enano, que se entienda en una carta o ficha de celular, y que genere historias que el jugador quiera contar. Si no pasa las tres, se simplifica o se deja para después.

## Qué hace profundo a Dwarf Fortress

La profundidad de Dwarf Fortress no viene de tener muchas funciones sueltas, sino de que el mundo, su historia y cada habitante son datos simulados que se afectan entre sí sin guion. Tarn Adams lo describe como un “generador de historias” ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)).

| Sistema | Cómo funciona en Dwarf Fortress | Qué tomamos |
| --- | --- | --- |
| Generación del mundo | Capas de elevación, lluvia, temperatura, drenaje, vulcanismo y “salvajismo”; luego erosión, ríos, lagos, sombras de lluvia, biomas y capas geológicas ([wiki, generación de mundo](https://dwarffortresswiki.org/index.php/DF2014:World_gen)) | Mapa por capas físicas, de donde salen biomas y minerales con lógica |
| Historia previa | Tras el terreno, las civilizaciones se colocan y se simula un “juego de estrategia sin jugadores” de 5 a 1050 años; el registro de eso es la historia ([wiki](https://dwarffortresswiki.org/index.php/DF2014:World_gen)) | Simular siglos antes de la partida en vez de escribir lore |
| Mundo vivo | Mientras juegas, figuras históricas se casan, mueren y heredan; ejércitos viajan, sitios caen y se refundan, llegan rumores ([wiki, actividades del mundo](https://dwarffortresswiki.org/World%20activities)) | El resto del mundo sigue avanzando, a menor detalle |
| Personalidad | Unos 50 rasgos de 0 a 100, la mayoría neutros; rasgos opuestos entre dos enanos generan rencores ([wiki, personalidad](https://dwarffortresswiki.org/Personality)) | Rasgos numéricos ocultos, mostrados como texto |
| Necesidades y estrés | Necesidades que nacen de la personalidad; el estrés reemplazó a un puntaje de felicidad que causaba “espirales de rabietas” ([Adams](https://wileywiggins.com//documents/dorf/Adams%20-%20Characterization%20and%20Emergent%20Narrative%20in%20Dwarf%20F.pdf)) | Estrés acumulado, filtrado por la personalidad de cada uno |
| Memoria | Los eventos fuertes se vuelven recuerdos; los que persisten cambian la personalidad para siempre ([Adams](https://wileywiggins.com//documents/dorf/Adams%20-%20Characterization%20and%20Emergent%20Narrative%20in%20Dwarf%20F.pdf)) | Recuerdos que cambian a las personas: arcos de personaje |
| Control indirecto | El jugador no controla enanos; designa tareas. Adams dice que el jugador es “la voluntad oficial del fuerte” ([PC Gamer](https://www.pcgamer.com/games/strategy/the-challenges-of-developing-the-colony-sim-from-dungeon-keeper-to-dwarf-fortress-and-beyond/)) | Lo cambiamos por el control de RimWorld (prioridades, órdenes directas, reclutar), manteniendo que un enano pueda negarse |
| Perder es parte | No hay condición de victoria; todo fuerte cae tarde o temprano (“perder es divertido”) ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)) | El colapso es un capítulo, no un fin de partida |
| Leyendas | Un registro consultable de figuras, sitios, regiones y civilizaciones ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)) | Crónica del mundo que el jugador lee y comparte |

Tres lecciones de Adams importan más que cualquier sistema:

- **Todo rasgo debe tener efecto.** Las descripciones de gestos que no estaban ligadas a ninguna mecánica no generaron historias; los gustos y miedos que cambiaban lo que hacía un enano, sí ([Adams](https://wileywiggins.com//documents/dorf/Adams%20-%20Characterization%20and%20Emergent%20Narrative%20in%20Dwarf%20F.pdf)).
- **Simular individuos, no promedios.** Adams prefiere modelar elementos individuales en vez de sistemas completos ([Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)).
- **El riesgo es ahogarse en complejidad.** Tynan Sylvester (RimWorld) lo nombra como el mayor peligro del género, y Simon Roth (Maia) dice que mostrar la información fue su mayor dificultad ([PC Gamer](https://www.pcgamer.com/games/strategy/the-challenges-of-developing-the-colony-sim-from-dungeon-keeper-to-dwarf-fortress-and-beyond/)). En un celular esto pesa el doble.

## Cómo otros juegos manejan eras, tecnología y progresión difícil

Ningún juego revisado combina simulación individual al nivel de Dwarf Fortress con un recorrido de toda la historia humana; cada uno resuelve una parte, y de ahí sale nuestra mezcla.

| Juego | Mecánica | Qué tomamos | Qué evitamos |
| --- | --- | --- | --- |
| [Civilization VII](https://2k.com/games/civilization/civ-vii/archive/dev-diary/ages/) | Tres edades separadas; cada una suma progreso por turno y por hitos; al final llega una crisis por etapas; en la transición se conserva parte (líderes, maravillas, legados) y otra parte se renueva. Completar una senda da una Edad Dorada; fallar un hito da una Edad Oscura | Crisis de fin de era, legados que pasan a la siguiente, edades doradas y oscuras | Cambiar de civilización en cada era: rompe la continuidad de nuestros enanos |
| [Humankind](https://humankind.fandom.com/wiki/Era_Star) | Se avanza de era al juntar al menos 7 “estrellas” de objetivos en 7 categorías (agraria, científica, militar…) | Varios caminos válidos para pasar de era | Un umbral fijo que se puede “cumplir” sin que la sociedad cambie de verdad |
| [Stellaris](https://forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-11-research-technology.893377/) | No hay árbol fijo: se ofrecen 3 tecnologías al azar, con pesos según la cultura y el científico; hay tecnologías raras y otras que solo aparecen por situaciones especiales | Descubrimientos con azar ponderado: cada historia descubre cosas distintas | Que el azar decida solo, sin condiciones materiales |
| [Songs of Syx](https://songsofsyx.com/wiki/index.php/Knowledge) | El conocimiento lo producen ciudadanos que trabajan en laboratorios y bibliotecas; se degrada si nadie lo mantiene | Conocimiento que se pierde si no hay quien lo sostenga | — |
| [RimWorld](https://rimworldwiki.com/wiki/AI_storyteller) | Un “narrador” mide riqueza, población, muertes recientes y tiempo desde el último evento, y dosifica amenazas; la “adaptación” sube cuando te va bien y baja cuando sufres daño | Toda su jugabilidad: prioridades de trabajo, órdenes directas, ánimo con motivos visibles, y un director de eventos que regula el ritmo sin hacer trampa | Amenazas que escalan solo por tu riqueza, sin causa dentro del mundo |
| [Caves of Qud](https://pcgworkshop.com/archive/grinblat2017subverting.pdf) | Genera la vida de cinco sultanes con unos 12 eventos al azar cada uno y escribe la causa después, usando el estado del personaje; el texto sale de gramáticas de reemplazo | Mitos y crónicas con gramáticas; causas “rellenadas” con lo que ya existe | Usarlo para la historia jugable: ahí sí queremos causas reales |

También tomamos una idea fuera de los juegos. El arqueólogo Joseph Tainter sostiene que las sociedades se vuelven más complejas para resolver problemas, que cada capa de complejidad rinde menos, y que el colapso es la pérdida de complejidad cuando ya no compensa ([Wikipedia](https://en.wikipedia.org/wiki/Joseph_Tainter)). Esa es la base de nuestra progresión difícil: cada era resuelve problemas, pero cuesta más mantenerla, y si la sostienes mal, caes.

## Eras y cómo se pasa entre ellas

Propongo nueve eras, y una era no se “compra” con puntos: es la etiqueta que el juego le pone a la sociedad cuando sus condiciones materiales y sociales cambian de verdad y se sostienen en el tiempo. Los nombres son de trabajo; las primeras etapas de la humanidad se llaman Paleolítico (piedra tallada, cazadores y recolectores) y Neolítico (agricultura y aldeas).

| # | Era (nombre de trabajo) | Equivalente humano aproximado | La sociedad en esta era | Para salir de ella se necesita sostener |
| --- | --- | --- | --- | --- |
| 1 | Era de la Piedra Viva | Paleolítico | Clanes de 7 a 30 enanos en cavernas naturales; caza, recolección de hongos y líquenes, fuego, piedra tallada, tradición oral, espíritus de la roca | Excedente de comida varios años seguidos y un lugar fijo defendible |
| 2 | Era del Asentamiento | Neolítico | Huertos de hongos cultivados, animales domesticados, cerámica, primeras galerías excavadas, propiedad, ritos funerarios | Población de cientos, especialistas que no producen comida, almacenes |
| 3 | Era del Bronce y las Runas | Edad del Bronce | Fundición de cobre y estaño, escritura rúnica, ciudades-fortaleza, templos, tributos, comercio a distancia | Escritura extendida, hierro, instituciones que sobreviven a su fundador |
| 4 | Era del Hierro y los Reinos | Edad del Hierro y Antigüedad clásica | Hierro, leyes escritas, moneda, caminos de túnel, filosofía, reinos e imperios con burocracia | Red de ciudades, archivos que conservan saber, ingeniería hidráulica |
| 5 | Era de los Gremios | Edad Media | Gremios, fortificaciones, molinos, monasterios o academias, señoríos o ligas comerciales | Imprenta o equivalente, banca, una práctica de ciencia experimental |
| 6 | Era de la Pólvora y la Imprenta | Renacimiento y Edad Moderna temprana | Libros baratos, pólvora, cartografía de la superficie, exploración, estados centralizados | Combustible fósil a escala, máquinas, ciudades densas |
| 7 | Era del Vapor | Revolución Industrial | Carbón y máquinas de vapor, fábricas, migración a ciudades, ideologías de masas, contaminación | Electricidad, química, comunicación a distancia |
| 8 | Era del Rayo | Siglo XX | Electricidad, telégrafo y radio, medicina moderna, guerra total, energía de la magma o del átomo | Computación y redes, energía abundante sin colapso ecológico |
| 9 | Era de las Estrellas Profundas | Futuro | Fusión, máquinas que piensan, ingeniería de la vida, ciudades en el núcleo o en el cielo | Fin abierto (ver preguntas) |

### Cómo ocurre una transición

1. **Umbral.** Cada era define cinco medidores de la sociedad: energía por enano, población y densidad, conocimiento acumulado (descubrimientos clave), complejidad institucional y estabilidad. Cuando todos pasan el umbral, empieza una transición.
2. **Período de transición.** Dura años de juego, no un instante. El orden viejo resiste: los gremios contra las fábricas, el clero contra la imprenta, la nobleza contra los mercaderes. Llegan crisis por etapas, como en Civilization VII, pero nacidas del propio estado del mundo: hambrunas, cismas, revueltas, epidemias en ciudades densas.
3. **Desenlace.** Si los medidores se sostienen hasta el final, la era cambia. Según cómo se cruzó, la nueva era empieza con un legado: una Edad Dorada (por ejemplo, saber conservado o instituciones fuertes) o una Edad Oscura (deudas, rencores, conocimiento perdido).
4. **Retroceso.** Si los medidores caen bajo el umbral de la era actual por mucho tiempo, la sociedad pierde complejidad: se olvidan técnicas, se abandonan ciudades, las leyes dejan de cumplirse. Se puede bajar una era y volver a subir siglos después.

**Los años con excedente se cuentan al cerrar el año** (cabos de la fase 8, 2026-12-23): el director suma uno si el año cierra con 10 raciones guardadas por enano y vuelve la cuenta a 0 si cierra con menos. El panel de la era lo dice bajo esa parte de la energía, con las raciones de hoy y los días que faltan para cerrar el año (`NOTA_EXCEDENTE` de `src/content/eras.ts`, campo `nota` de la razón).

Lo que se conserva siempre entre eras son los propios enanos, sus linajes, la crónica, las ruinas y los artefactos. Lo que cambia son las herramientas, las instituciones y la escala a la que juega el jugador.

**Estado y ganchos** (cimiento 8; fase 5, cerrada). Están hechas la Piedra Viva y el Asentamiento, con los cinco medidores (energía, población, conocimiento, instituciones y estabilidad, cada punto con su causa en `src/core/eras/meters.ts`), la transición con sus crisis, el legado y el retroceso (`src/content/eras.ts`). Las eras 3 a 9 tienen sus fichas en "Eras futuras" (fases 10 y 11). **Con varias ciudades (7b), regla propuesta (la confirma o la cambia la 7b en su decisión):** la era es del pueblo, no de cada ciudad. Población, energía y conocimiento suman todas las ciudades (las dormidas, por su resumen); instituciones y estabilidad se miden en la principal y bajan con cada ciudad díscola o en ruptura. Así fundar ayuda a pasar de era, pero una hija descontenta la frena, y eso se lee en el "¿Por qué?" del medidor.

## Árbol tecnológico no lineal

El conocimiento es una red de descubrimientos que viven dentro de enanos y libros; el jugador orienta la investigación, pero lo que se descubre, cuándo y quién lo descubre depende de las condiciones del mundo y del azar.

**Estado y ganchos** (cimientos 14 y 19; fase 5, cerrada). Hecho en `src/core/saber/` con los datos en `src/content/saber.ts`: 27 descubrimientos, portadores por persona, enseñanza de maestro a aprendiz, pérdida al morir el último portador y recuerdo más barato, líneas de indagación con sus candidatos y la chispa con nombre (`why`); cada uno con su `seVe` (ver "Descubrimientos que se ven"). Lo usan los huertos (remedios, tramo 2 de la 6f), la elaboración (saber abre oficio, cimiento 21) y el comercio (la manera de cambiar avanza con el saber). **Con varias ciudades (7b), regla propuesta:** cada ciudad sabe lo que saben sus vivos. Lo que pide portador (hacer, reparar, enseñar) solo lo hace quien está en esa ciudad; lo hecho se sigue usando en todas. Un saber no se pierde para el pueblo mientras quede un portador en alguna ciudad, y una **mudanza** lo lleva (es la manera de difundirlo antes de la escritura).

### Qué necesita un descubrimiento

Cada descubrimiento es un dato (no código) con cuatro tipos de condición:

- **Saber previo.** Otros descubrimientos, a veces “cualquiera de estos” en vez de uno fijo. Al bronce se puede llegar por la fundición de cobre o por la alfarería de alta temperatura.
- **Condición material.** Tener el mineral, el combustible o el animal. Sin estaño cerca no hay bronce, salvo que se comercie.
- **Condición social.** Población, especialistas libres, alfabetización o una institución (un archivo, un gremio, una academia).
- **Chispa.** Un enano concreto tiene que tener la idea: alguien curioso, con habilidad en el oficio, trabajando en el lugar adecuado. La probabilidad sube con sus rasgos, con los recursos que el jugador le asigna y con la “exposición” (ver el metal fundido por accidente, estudiar una ruina, comerciar con un pueblo que ya lo sabe).

### Cómo elige el jugador

Como en Stellaris, el jugador no ve un árbol completo. Ve de dos a cuatro “líneas de indagación” abiertas, con pesos según la cultura, los valores del líder y los enanos sabios disponibles. Elige cuáles financiar, a quién asignar y qué riesgo tomar (experimentar con magma puede quemar el taller). Hay descubrimientos raros que solo aparecen por situaciones: una ruina, un desastre, un genio con un “ánimo extraño”.

### Dominios

Subsistencia, materiales, energía, construcción y minería, salud, transporte y comunicación, guerra, instituciones, y pensamiento (filosofía, matemática, método científico). Cada era necesita avances en varios dominios a la vez, así que una sociedad que solo invierte en guerra se estanca.

### Caminos distintos

La misma capacidad se alcanza por rutas diferentes que dejan sociedades distintas. Ejemplo de la energía industrial: carbón (contamina, crea mineros y patrones), magma y vapor geotérmico (muy enano, peligroso, concentra el poder en quien controla las chimeneas), o ruedas hidráulicas a gran escala (limpio, depende de ríos subterráneos). Cada ruta cambia la política y los conflictos de la era siguiente. Qué decide cada camino en el mapa (río, hulla o magma del lugar) está en "Agua, viento y energía".

### El saber se puede perder

Un descubrimiento tiene portadores: enanos que lo dominan, maestros que lo enseñan y libros que lo guardan. Si mueren todos los portadores o se quema el archivo, se pierde, como en Songs of Syx, donde el conocimiento decae si nadie lo mantiene ([wiki de Songs of Syx](https://songsofsyx.com/wiki/index.php/Knowledge)). También se difunde: por comercio, por migrantes, por guerra (capturar artesanos) y por espionaje.

### Coste creciente

Cada descubrimiento cuesta más que el anterior del mismo dominio y además suma una carga permanente: herramientas que reponer, maestros que formar, energía que producir. Esta carga sigue la idea de rendimientos decrecientes de Tainter y es la que hace que avanzar sea muy difícil.

### Se ve y cambia cómo se juega

Cada descubrimiento deja algo en la vista o en la interfaz, trae una mecánica (no solo un número), reemplaza lo viejo con transición y guarda su historia; la primera vez que se usa tiene un momento corto en pantalla. Las reglas, la plantilla y el catálogo de los descubrimientos actuales están en "Descubrimientos que se ven" (cimiento 19).

## Simulación de enanos individuales

Cada enano del asentamiento que juegas es una persona completa, y el juego simula con menos detalle a quienes están lejos, para que todo quepa en un celular.

| Componente | Qué guarda | Ejemplo de efecto |
| --- | --- | --- |
| Cuerpo | Edad, partes del cuerpo, heridas, cicatrices, enfermedades, fuerza, resistencia | Un herrero manco cambia de oficio; una cicatriz de una batalla aparece en su biografía |
| Personalidad | Unos 24 rasgos de 0 a 100 (menos que los 50 de Dwarf Fortress, para que se entiendan en pantalla pequeña), la mayoría en zona neutra | Un enano muy colérico tiene más rabietas; uno muy curioso tiene más “chispas” |
| Valores y creencias | Unos 10 valores (tradición, trabajo, ley, familia, saber, fe, riqueza…) y su fe | Choca con líderes o vecinos de valores opuestos; puede iniciar un culto o una herejía |
| Gustos y miedos | Materiales, comidas, animales, colores; miedos concretos | Trabaja mejor con su piedra favorita; se niega a bajar a las cavernas que teme |
| Habilidades | Oficios que suben con la práctica y bajan sin uso; maestría transmisible | Solo un maestro puede formar a otro maestro |
| Necesidades | Comer, dormir, socializar, rezar, crear, estar activo; nacen de la personalidad | Necesidad insatisfecha suma estrés |
| Estrés y emociones | Estrés acumulado, filtrado por la personalidad | Crisis: rabieta, melancolía, huida, ataque, o ánimo creativo |
| Memoria | Recuerdos cortos que se vuelven largos si se repiten o son fuertes; los largos cambian rasgos | La muerte de un hijo vuelve a un enano callado y severo para siempre |
| Relaciones | Familia, pareja, amistades, rencores, maestros y aprendices, deudas | Los rencores entre linajes pueden durar generaciones |
| Metas de vida | Una o dos metas: crear una obra maestra, gobernar, vengar, fundar un templo | Una meta cumplida da paz; una frustrada, amargura |
| Saber que porta | Descubrimientos que domina | Si muere el único fundidor, se pierde la técnica |
| Posición | Rango, propiedad, cargo, reputación | Base de las clases sociales y la política |

### Nivel de detalle según distancia

*Cimiento 7.* Los niveles vigentes son los de la decisión "Escala: muchísimos colonos" (18 de diciembre de 2026), confirmados en el teléfono de David:

| Nivel | Qué es | Frecuencia | Meta | Hoy en el código |
| --- | --- | --- | --- | --- |
| N0 detallado | Colonos de la zona activa: necesidades, caminos, trabajos, relaciones | Cada tick, caminos repartidos | 500 | `agents.ts` (`Tier`) |
| N1 resumido | Mismo mapa, fuera de la zona activa: necesidades gruesas, trabajo abstracto | Por turnos | 10 000 | La cuadrilla (`systems/n1.ts`) |
| N2 agregado | Clanes, pueblos y ciudades dormidas como cohortes | Por estación o por día | De 1000 a 5000 grupos | Clanes vecinos (`world/index.ts`); ciudades dormidas en la 7b |
| Nombrados | Líderes, héroes y personas con historia, en cualquier nivel | Por eventos | 5000 | Nombres y crónica (`names.ts`, `cronica/`) |

Lo que la lista de abajo llama "figuras históricas" y "poblaciones" son los nombrados y el N2.

1. **Detalle completo:** la ciudad que se mira, con 500 enanos en detalle (N0) más 10 000 en simulación gruesa (N1). El tope de 150 a 200 que decía la primera versión de este documento quedó superado.
2. **Figuras históricas:** líderes, héroes, sabios y enemigos de otros lugares. Tienen nombre, rasgos y biografía, pero se simulan con eventos de años, no de minutos.
3. **Poblaciones:** el resto del mundo, como números por cultura, oficio y clase. Cuando alguien de una población se vuelve importante (migra a tu colonia, lidera una revuelta), se genera como individuo con una historia coherente con su origen.

El control es el de RimWorld (prioridades, órdenes directas y reclutar), pero cada enano conserva la vida interior de Dwarf Fortress: puede negarse si su estrés o sus valores lo empujan a ello, y sus decisiones propias generan historias.

## Sociedad: religión, política, economía, guerra y ciencia

Las instituciones no se “construyen” con un botón: surgen cuando los enanos las necesitan y las sostienen, y el jugador decide cómo encauzarlas.

**Cimientos y ganchos.** Responde a los cimientos 8 (instituciones y estabilidad son medidores de la era), 12 (la familia social de los sucesos raros), 13 (el rango pesa en el reparto; lo trascendental es del jugador), 16 (cada cisma, revuelta o ley dice su causa), 17 (el jugador encauza; no administra cargo por cargo) y 22 (comercio y diplomacia). Entra en la fase 7 (tramo 1 en curso, con su propia ficha y decisión). Lo que las otras secciones ya le piden, juntado aquí para que la fase 7 lo tome:

| Viene de | Qué le pide a la sociedad |
| --- | --- |
| Agua | De quién es el pozo o la nasa; turnos de riego; la "ronda del agua" que reparte las acequias en la sequía (con la compuerta del Gremio) |
| Huertos vivos | Huerto común o parcelas (ya son opciones de una crisis del Asentamiento: `era_huerto_comun`, `era_parcelas`); el rito de los campos que puede volverse doctrina |
| Construcción | Rango y rasgos en el reparto de camas (envidia, codicia, austeridad); el líder que exige con causa; deseos que pesan en la legitimidad; el lugar de ritos y el templo como obra del jugador que piden los creyentes |
| Descubrimientos que se ven | Lo viejo que se extraña como semilla de facción; el consejo con carta; quién tiene metal o muele a mano como clase |
| Elaboración | Dueños de talleres como clase, gremios como facción, leyes de colores, los curtidores "afuera", herencia de herramientas, sello y monopolio |
| Comercio | Confianza, favores y agravios con cada clan; la voz del trato como cargo; tabúes de otras culturas |
| Varias ciudades | Las leyes y el gobierno valen para todas las ciudades; gobernador con valores; apego y peticiones; sede que se muda |
| Sucesos raros | La familia social completa: pleitos, herencias inesperadas, modas, ideas compartidas, falsos herederos; ganchos de leyes y propiedad |
| Crónica | Cada cisma, sucesión y ley queda como hecho con su causa; el cronista con sesgo (idea 6 de "Qué lo haría mejor") |

### Religión

- Cada cultura empieza con espíritus o dioses generados a partir de “esferas” (la piedra, el fuego, la muerte, la herrería, la profundidad), con mitos escritos por gramáticas.
- Desde el 23 de diciembre de 2026 (decisión de David: *"Que haya magia real"*, *"Y dioses reales"*), un espíritu sostenido por la colonia **despierta** y actúa de verdad, con una ofensa que se lee, aviso antes de cada castigo y votos; la magia es saber. Ver "Magia y dioses".
- Las doctrinas son datos: qué se permite, qué se castiga, qué se promete. Evolucionan cuando un profeta, un desastre o un descubrimiento las desafía.
- Cismas, herejías, reformas y secularización aparecen solos cuando las creencias de muchos enanos se alejan de la doctrina oficial.
- La fe afecta la ciencia: una doctrina que santifica la magma puede frenar o empujar la geotermia.

### Política

- El gobierno evoluciona: consejo de ancianos, jefatura, realeza, aristocracia, república de gremios, estado burocrático, y otras formas propias.
- Cada cargo lo ocupa un enano real, con sus valores. La sucesión puede ser hereditaria, electiva o por la fuerza, y produce disputas.
- Las facciones (linajes, gremios, clero, soldados, mineros) tienen intereses y legitimidad. Las leyes que dicta el jugador suben o bajan la legitimidad ante cada facción.
- Revueltas, golpes e independencia de colonias son posibles cuando la legitimidad cae.

### Economía

- Producción por cadenas (mineral, lingote, herramienta), trabajo de enanos concretos y excedente.
- Propiedad, herencia, desigualdad y clases salen de quién posee los talleres, las minas y la tierra.
- Del trueque a la moneda, al crédito y a la banca, según los descubrimientos institucionales.
- Comercio con otros pueblos: caravanas, rutas que se pueden cortar, precios que dependen de escasez.

### Guerra

- Las guerras tienen causas que se pueden leer: recursos, venganza por una muerte, fe, sucesión, ambición de un líder.
- Los soldados son enanos con nombre; la logística (comida, armas, distancia) pesa tanto como la fuerza.
- La tecnología militar cambia la escala: de la emboscada en túneles a los asedios, la pólvora y la guerra industrial.
- Las consecuencias quedan: viudas, rencores entre pueblos, artesanos capturados, ruinas.
- Diseño completo (ganas de guerra, enviado, defensa, choque, paz, hijas, tramos): "Fase 9: guerra y diplomacia".

### Ciencia y cultura

- La ciencia es el sistema de descubrimientos de la sección anterior, sostenido por instituciones (escuelas, archivos, academias).
- Cada cultura tiene un idioma generado (sonidos, raíces, reglas para nombres), arte, oficios preferidos y valores colectivos, que son el promedio vivo de los valores de sus enanos y por eso cambian con las generaciones.

### Fase 7, tramos: cómo entra la sociedad

Escrito el 19 de diciembre de 2026 al empezar la fase 7 (decisión "Fase 7, tramo 1: lo suyo, la Voz, la ronda del agua y los bandos" en `docs/decisiones.md`). La condición de la fase ("aparece un cisma o una disputa de sucesión sin que nadie la haya programado") se cumple por partes: el tramo 1 trae la disputa de sucesión y el pleito por una herencia; el tramo 2, el cisma. El código vive en `src/core/sociedad/` (bloque de guardado "sociedad"), se engancha a personas, obras, agua y huertos sin reescribirlos, y sus textos están en `src/content/sociedad.ts`.

- **Tramo 1 (este): lo suyo, la Voz, la ronda del agua y los bandos.** Dueños deducidos de bancales, pozos y nasas, con herencia al morir y **pleito** cuando dos tienen causa. **La Voz** (quien habla por todos), que sale del respeto, el trato y los valores del clan; su **respaldo** con causas que se leen; sucesión con **disputa** posible y el desafío cuando el respaldo cae; dos pedidos de la Voz con causa. **La ronda del agua** cuando el agua aprieta: turnos, quien los rompe deja agravio y sin ronda hay peleas en la orilla. **Bandos** que nacen de valores y agravios compartidos. Panel "Quién habla" en el menú, renglones en la ficha (Familia) y hechos en la crónica. Contrato con la 6g para los objetos con dueño.
- **Tramo 2: creencias y consejo.** Doctrinas como datos (de la tradición y los espíritus que ya existen), creyentes que se alejan de ella y el **cisma**; el lugar de ritos y el templo como deseo de los creyentes (obras, regla 8 de la construcción); la **Ronda de los mayores** de la 6e como consejo con su carta (las peleas y los pleitos van al consejo); cosas viejas que se extrañan como semilla de bando; el rango en el reparto de camas (obras); falsos herederos; el pedido de una cosa sin dueño.
- **Tramo 3: leyes y clases** (hecho; reglas y fichas S12 a S15 abajo). Leyes del jugador que suben o bajan el respaldo ante cada bando (los colores del tinte, la maquila del molino, el monopolio del gremio), quién tiene metal o muele a mano como clase, deudas que se heredan (7c), formas de gobierno por era y las de cada ciudad (7b: gobernador y leyes que valen para todas).

#### Las reglas del tramo 1

1. **Lo suyo se deduce, no se asigna.** Un **bancal** es de quien lo cuida: 10 días de cuidado lo hacen suyo ("Lo cuida desde el día 4 de verano"). Un **pozo** es de quien lo cavó hasta el agua; una **nasa**, de quien la tendió. Otro que trabaje la misma cosa 10 días gana **causa** sobre ella ("La trabaja con Bruni"). La cama y el taller ya tienen dueño en las obras (reparto del alba, `TallerInfo.dueno`): la ficha los muestra, pero no se heredan (el alba los vuelve a repartir). Lo hecho a mano con nombre (6g) entra por el contrato `ObjetosConDueno` y se hereda igual.
2. **Al morir, lo suyo se hereda, y a veces se pleitea.** Primero la pareja viva, después los hijos adultos (el mayor), después los hermanos. Hay **pleito** cuando dos tienen causa: el heredero de sangre y quien lo trabajaba, o la pareja y un hijo de otra unión. Sin herederos, la cosa queda **de todos**. El pleito es una carta que no pausa: "Para Ovo (su hijo)", "Para Durna (lo trabajaba)" o "Que decida la Voz" (la opción sola). La Voz decide por sus valores (familia o tradición: la sangre; trabajo: quien lo trabajaba; si no, a quien más aprecia) y, si falla a favor de su sangre, pierde respaldo. Quien pierde guarda un **agravio** contra quien ganó (opinión −12, ánimo −5 por 5 días). Todo queda en la crónica.
3. **La Voz sale de la gente.** Desde el día 3, quien junte más **respeto** (lo que opinan de él los demás adultos), **Trato social**, años (si el clan respeta la tradición) y **valores parecidos a los del clan**. No es un cargo que se compra ni un botón: es el que escuchan. La Voz tiene **respaldo** (0 a 100 %) con sus causas en renglones (base 50; "Lo aprecian +12", "Hay hambre −10", "Armó la ronda del agua +8", "Los del fuego viejo le dan la espalda −6", "Favoreció a los suyos en un pleito −8"…).
4. **Sucesión con disputa posible.** Muere la Voz: los dos con más peso son candidatos; si el clan respeta la tradición, el hijo mayor adulto de la Voz también ("es su sangre"). Si el segundo queda cerca del primero (85 %, o 60 % si es la sangre), hay **disputa de sucesión**: carta "¿Quién habla ahora?" con los dos y la opción sola que dicta la costumbre del clan (la sangre o el mayor si respeta la tradición; si no, el que más apoyan). Los que apoyaban al que perdió forman el bando "Los de {nombre}" y le guardan agravio al que ganó. **Desafío:** con el respaldo bajo 30 % cinco días seguidos y un rival con 80 % del peso, hay disputa por la Voz; gana quien tiene más apoyos (como mucho una por año).
5. **La Voz pide, con causa.** Como mucho un pedido por estación. **La parte de la Voz** (si es avaro, ambicioso o ansía riquezas, y la comida sobra): "Dársela" baja el respaldo una estación ("Come aparte"); "No" le pesa a él. **Que pague quien rompió la ronda** (si alguien la rompió hace poco y la Voz respeta la ley o es colérica): "Que pague" castiga al que rompió y sube el respaldo; "Dejarlo" lo baja ("La ronda se rompe sin castigo"). **El rango en el reparto** (tramo 1 solo como pensamiento): si es ambicioso o vanidoso y duerme sin lugar propio mientras otros lo tienen, "Habla por todos y duerme en el suelo".
6. **La ronda del agua.** El agua **aprieta** si alguien tiene sed o si una cuenca de la que beben está baja o seca. Dos días seguidos así, con 4 adultos o más, la colonia arma sola la **ronda**: tres turnos, uno por día. Cada día, quien no tiene turno puede romperlo (más si tiene sed, es impulsivo o desprecia las normas; menos si respeta la ley): le quita el turno a otro, que le guarda agravio. **Sin ronda** (pocos adultos o los primeros días) hay **peleas en la orilla** cada tanto. Cinco días sin apretar, la ronda se levanta. La ronda no cambia el agua (eso lo hace el agua viva): cambia quién se enoja con quién.
7. **Bandos.** Cada 5 días: tres adultos o más que comparten un valor fuerte (±20) forman un bando **si tienen algo contra la Voz** (dos o más con agravio o mala opinión de ella, o la Voz piensa al revés). Además, "Los de {nombre}" tras una disputa de sucesión. Un bando en contra le resta respaldo. Nombres propios por valor ("Los del fuego viejo", "Los de manos duras", "Los de la palabra dada"…). Nace y se disuelve en la crónica.
8. **Costo.** Un sistema por día (respeto O(personas × relaciones), lo suyo O(bancales + cosas), la ronda O(adultos)); el ánimo suma una búsqueda por persona. Sin azar salvo la ronda y las peleas (flujo "sociedad"). Estado en el bloque "sociedad" (FORMAT 1); una partida vieja sin bloque empieza sin Voz y la elige al día siguiente.

#### Fichas de vista del tramo 1 (cimiento 19)

Escritas antes del código. Límites de `LIMITES`: título 32, texto 230, opción 40, crónica 100, ánimo 40.

**S1 · La Voz y su respaldo**

| Campo | Qué es |
| --- | --- |
| Vista | Menú → **🗣 Quién habla**: arriba, la Voz con su nombre tocable y una frase ("Habla por todos desde el día 3 de primavera del año 1"), la barra del **respaldo** en % y debajo sus causas, una por renglón con su número (verde o rojo). En la ficha, pestaña Familia, renglón **"🗣 Habla por todos"** en quien es la Voz. Sin Voz: "Nadie habla por todos todavía" y por qué |
| Mecánica | Decide los pleitos que el jugador no decide, pide con causa, arma la ronda del agua; el respaldo bajo abre el desafío |
| Reemplaza / si se pierde | Nada; al morir, sucesión (S2) |
| Historia | Crónica: "{N} empezó a hablar por todos: lo escuchan por {causa}" (importancia 2) |
| Momento | La primera Voz: una línea en la barra |
| Era y fase | Piedra Viva; 7, tramo 1 |
| Costo | Un entero (la Voz), el respaldo y sus causas temporales |

**S2 · Disputa de sucesión y desafío**

| Campo | Qué es |
| --- | --- |
| Vista | Carta "¿Quién habla ahora?" con los dos candidatos y su causa ("Hilda: la respetan", "Ovo: es hijo de Doran"), sin pausa; el panel muestra "Se disputa quién habla" mientras está abierta. Después, el bando "Los de {nombre}" en el panel |
| Mecánica | Opción del jugador o la costumbre; agravios de los perdedores; bando nuevo |
| Historia | Crónica, importancia 3: "Muerto {N}, {A} y {B} se disputaron la voz; ganó {A}" |
| Era y fase | Piedra Viva; 7, tramo 1 |

**S3 · Lo suyo, la herencia y el pleito**

| Campo | Qué es |
| --- | --- |
| Vista | Ficha → Familia: **"Lo suyo"** con cada cosa y su causa ("El bancal junto al fuego: lo cuida desde el día 4"), su cama y su taller si los tiene. Panel: "Lo de cada uno" (cuántas cosas tienen dueño, cuántas son de todos). Carta **"Pleito por {cosa}"** con los dos y "Que decida la Voz" |
| Mecánica | Heredar, pleitear, agraviarse; la Voz gana o pierde respaldo por cómo falla |
| Reemplaza / si se pierde | Sin herederos, la cosa es "de todos" |
| Historia | Crónica: "{A} heredó {cosa} de {N}" (1); "{A} y {B} pleitearon por {cosa} de {N}: se le dio a {A}" (2) |
| Era y fase | Piedra Viva; 7, tramo 1 (objetos con nombre: con la 6g) |
| Costo | Unas decenas de cosas por colonia, con dos contadores de uso cada una |

**S4 · La ronda del agua**

| Campo | Qué es |
| --- | --- |
| Vista | Panel: "💧 Hay ronda del agua desde hace {d} días: turno de {nombres}" o "El agua no aprieta". Barra: "Se armó la ronda del agua" y "{n} no esperó su turno". Ánimo: "Le quitaron su turno del agua", "Se peleó por el agua con {o}" |
| Mecánica | Turnos de tres; quien rompe deja agravio; sin ronda, peleas |
| Historia | Crónica: la primera ronda (2), cada ruptura (1), "Volvió el agua: se levantó la ronda" (1) |
| Era y fase | Piedra Viva; 7, tramo 1. *Después:* la compuerta (G6) la usa sola |

**S5 · Los bandos**

| Campo | Qué es |
| --- | --- |
| Vista | Panel: cada bando con su nombre, cuántos son, sus nombres y **por qué existe** ("Respetan la tradición y la Voz no"). Ficha → Familia: "Es de Los del fuego viejo". Sus agravios: "Le guarda rencor a Ovo: perdió el pleito por el bancal" |
| Mecánica | Restan respaldo; semilla de las facciones de los tramos 2 y 3 |
| Historia | Crónica: "Nacen Los del fuego viejo: {a}, {b} y {c}" (2); "Se deshicieron Los de manos duras" (1) |
| Era y fase | Piedra Viva; 7, tramo 1 |

**Deuda de vista permitida del tramo 1:** nada en el mapa todavía (la Voz no lleva marca ni la ronda se ve en la orilla). Tramo 2: un adorno de la Voz (la piedra del habla junto al círculo de los mayores) y la fila en la orilla cuando hay ronda. **Pagada en el tramo 2** (fichas S8 y S9): la piedra del habla, el lugar del rito, la bandera de lo disputado y las muescas de la ronda junto al pozo, cada una con su tarjeta al tocarla.

#### Las reglas del tramo 2 (19 de diciembre de 2026)

Decisión "Fase 7, tramo 2: creencias, cisma, consejo, rango y lo reclamado" en `docs/decisiones.md`. Lo fantástico es solo creencia (decisión de David del 19 de diciembre; desde el 23 de diciembre hay criaturas, magia y dioses reales: revisado en "Magia y dioses", 23 de diciembre de 2026): mientras un espíritu no despierta, no hace nada y la doctrina, el cisma y el rito cambian a la gente, no al mundo, exactamente como dicen estas reglas. Cuando despierta, lo que su doctrina castiga es su ofensa, lo que promete se cumple, el lugar del rito es su altar y el cisma puede despertar a otro dios (tabla "Qué es real y qué sigue siendo creencia").

1. **La doctrina nace de la tradición oral.** Desde el día 10, con 3 creyentes o más (devoción ≥ 50 de `src/core/lore`), la colonia toma como doctrina el espíritu que más pesa entre ellos: cada creyente cuenta 10 por el espíritu que venera (el de su oficio) y cada relato que se le atribuye suma las veces que se contó. La doctrina es **datos**: lo que **manda** sale de la costumbre del mito más contado de ese espíritu ("Por eso nadie golpea una pared nueva sin pedir permiso"), y lo que **permite**, **castiga** y **promete** sale de su esfera (`DOCTRINA` en `src/content/sociedad.ts`; lo que promete se dice como creencia: "Dicen que…").
2. **Creyentes que se alejan.** Cada día, la **lejanía** de cada creyente (0 a 100, pura, no se guarda) suma causas que se leen: venera a otro espíritu (+30), es ferviente (devoción ≥ 75: +15), sus valores chocan con los de la doctrina (hasta +20), el espíritu de la doctrina "no responde" (su favor está enojado y el suyo no: +20), le exigieron volver (+10); y resta si quien habla venera a su mismo espíritu (−15) o si su credo tiene lugar del rito (−10). Con 40 o más se aleja.
3. **El cisma.** Si 3 o más que se alejan veneran al mismo espíritu y son al menos un tercio de los creyentes, durante 10 días seguidos, el más devoto (a igual devoción, el de mejor trato) se vuelve **profeta** y se apartan: nace **la palabra de {espíritu}**, un segundo credo con su doctrina del mismo modo. Carta sin pausa: "Que cada cual rece a quien quiera" o "Que vuelvan a la doctrina" (la opción sola es la de quien habla: si respeta la tradición o vive para su fe, exige). Exigir deja agravio contra la Voz y suma lejanía; dejar, no. Sus fieles son un bando ("Los de {espíritu}") que resta respaldo si la Voz no está con ellos. Si al credo le quedan menos de 2 fieles 10 días, vuelven a la doctrina. Como mucho un cisma a la vez y uno por año; el primero, no antes de un año desde que nació la doctrina.
4. **El lugar del rito y el templo: deseo, no orden.** Un credo con 3 creyentes y sin lugar 5 días lo **pide** en Pendientes (por el gancho de avisos de las obras: regla 8 de la construcción). El jugador elige dónde con un toque (tarjeta de una casilla libre: **"Aquí el rito"**) o lo deja estar; si lo deja 10 días, a sus creyentes les pesa ("Piden un lugar para el rito y nadie lo da") y la Voz pierde respaldo. Dentro de un cuarto cerrado es **el templo** (más ánimo). Sus creyentes tienen "Tiene dónde rezar" y su lejanía baja. Se quita con un toque, y eso se siente.
5. **El consejo con su carta.** Con la Ronda de los mayores sabida y su círculo en el mapa, los tres adultos mayores son **el consejo**: los pleitos llevan "Que decida el consejo" en vez de la Voz (deciden por mayoría, cada uno por sus valores) y cada pelea en la orilla trae su carta: "Que el consejo los reconcilie" (se devuelve la mitad del rencor) o "Que se arreglen solos".
6. **Lo viejo que se extraña.** Al pasar de era, los mayores y quienes respetan la tradición **extrañan** una costumbre de la era anterior ("Extraña la carne a la brasa", −2 por tres años). Tres o más que extrañan son el bando **"Los de antes"**, en contra de una Voz que no respeta la tradición.
7. **El rango en el reparto de camas.** El reparto del alba (obras) ordena a los hogares sin lugar por rango (gancho `rangoHook`): primero la Voz, luego el consejo, luego quien codicia; quien desprecia la riqueza o se conforma, al final. Ánimo, con su causa: **envidia** (vanidoso que duerme peor que alguien que no aprecia: "Duerme peor que {o}"), **codicia** (avaro o que ansía riquezas y no tiene el mejor lugar: "Quiere un lugar mejor") y **austeridad** ("Le basta un jergón").
8. **Falsos herederos.** Al heredarse algo, un adulto avaro o que ansía riquezas y no respeta la ley puede decir que el muerto se lo prometió (una vez de cada cuatro herencias con candidato, flujo "sociedad-fe"). La carta no miente: "Dice que {N} se lo prometió; nadie lo oyó". La Voz no le cree si respeta la ley o desconfía; si no, le cree si lo aprecia mucho. Si pierde, los demás lo miran peor.
9. **Lo reclamado.** Una cosa "de todos" (pozo, nasa o pieza) la puede **pedir** un adulto avaro, ambicioso o que ansía riquezas: carta "Que sea suyo" / "Que siga de todos" (como mucho una por estación; la opción sola es la de la Voz: si ansía riquezas o es ambiciosa, se la da). A quien respeta la ley no le gusta que lo de todos tenga dueño.
10. **Costo.** Todo en la pasada del día que ya existía: lejanía O(creyentes), el rango y la cama una búsqueda por adulto (la calidad del cuarto se mira una vez por cama), el resto O(cosas). Estado en el bloque "sociedad" (FORMAT 2; el 1 carga sin creencias). Azar nuevo solo en los falsos herederos (flujo propio, para no mover el del tramo 1).

#### Fichas de vista del tramo 2 (cimiento 19)

Escritas antes del código. Mismos límites que el tramo 1.

**S6 · La doctrina y los que se alejan**

| Campo | Qué es |
| --- | --- |
| Vista | Panel 🗣 → **"La fe"**: la doctrina con su espíritu, de qué relato nació, lo que manda, permite, castiga y promete; cuántos creen y cuántos se alejan, con la causa que más pesa. Ficha → Familia: "Cree en {espíritu}" o "Se aleja de la doctrina: venera a {otro}" |
| Mecánica | La lejanía con causas; el rito la baja; semilla del cisma |
| Reemplaza / si se pierde | Si no quedan creyentes, la doctrina queda en la crónica y en el panel como "Nadie la sigue" |
| Historia | Crónica: "De {relato} nació la doctrina de {espíritu}: {manda}" (2) |
| Momento | Una línea en la barra |
| Era y fase | Piedra Viva; 7, tramo 2 |
| Costo | Un objeto por credo; la lejanía no se guarda |

**S7 · El cisma**

| Campo | Qué es |
| --- | --- |
| Vista | Carta "Se apartan de la doctrina" con el profeta, el espíritu y la causa; panel: el segundo credo con su profeta y sus fieles; bando "Los de {espíritu}"; en el mapa, su lugar del rito con su color |
| Mecánica | Tolerar o exigir; agravios; bando que resta respaldo; deseo de su propio lugar |
| Historia | Crónica, importancia 3: "{P} y los suyos se apartaron de la doctrina de {A}: siguen la palabra de {B} ({causa})"; "Los de la palabra de {B} volvieron a la doctrina" (1) |
| Era y fase | Piedra Viva; 7, tramo 2 |

**S8 · El lugar del rito y el templo**

| Campo | Qué es |
| --- | --- |
| Vista | **En el mapa**: un anillo de piedras paradas con la piedra del espíritu en el medio, del color del credo (ámbar la doctrina, violeta el cisma); dentro de un cuarto cerrado, con un dintel (templo). Tarjeta: "El lugar del rito de {espíritu}: {n} creyentes rezan aquí. Manda: {manda}" con **Quitar el rito**. Pendientes: el deseo con cuántos lo piden; una casilla libre ofrece **"Aquí el rito"** mientras se pida |
| Mecánica | Deseo de los creyentes (regla 8 de la construcción); ánimo y lejanía; ignorarlo pesa |
| Historia | Crónica: "Los creyentes de {espíritu} alzaron su lugar del rito" (2) o "su templo" |
| Era y fase | Piedra Viva (anillo); templo en cuanto haya un cuarto cerrado |

**S9 · El consejo, la piedra del habla y lo disputado (deuda de vista del tramo 1)**

| Campo | Qué es |
| --- | --- |
| Vista | **En el mapa**: la **piedra del habla** (una laja alta con una franja del color del respaldo: verde, ámbar o rojo; morada mientras se disputa la voz) junto al círculo de los mayores, o junto a la hoguera si no hay círculo; tarjeta "La piedra del habla: aquí habla {Voz}. Respaldo {r} %". **Lo disputado**: una estaca con un trapo rojo sobre el bancal, el pozo o la nasa en pleito ("Se pleitea por {cosa}: {A} y {B}"). **La ronda en el pozo**: tres muescas junto a cada pozo, la de hoy encendida ("Ronda del agua: hoy es el turno de {nombres}"). Panel: "El consejo: {a}, {b} y {c}" |
| Mecánica | Pleitos y peleas al consejo con carta |
| Historia | Crónica: "El consejo de los mayores reconcilió a {a} y {b}" (1); los pleitos dicen quién decidió |
| Era y fase | Piedra Viva (piedra, estaca, muescas); consejo desde el Asentamiento |

**S10 · Lo viejo que se extraña y el rango**

| Campo | Qué es |
| --- | --- |
| Vista | Ánimo: "Extraña la carne a la brasa", "Duerme peor que {o}", "Quiere un lugar mejor", "Le basta un jergón". Panel: bando "Los de antes" con "Extrañan {costumbre}". Barra: "{n} duerme primero en el reparto: habla por todos" la primera vez |
| Mecánica | Orden del reparto del alba; bando de lo viejo |
| Historia | Crónica: "Nacen Los de antes: …" (bandos del tramo 1) |
| Era y fase | Al pasar al Asentamiento (lo viejo); rango desde la Piedra Viva |

**S11 · Falsos herederos y lo reclamado**

| Campo | Qué es |
| --- | --- |
| Vista | Carta "Pleito por {cosa}" con "{F} dice que {N} se lo prometió; nadie lo oyó"; carta "{n} pide {cosa}" con "Que sea suyo" / "Que siga de todos". Ficha: "Lo pidió el día…" en Lo suyo; ánimo "Lo llamaron mentiroso", "Le negaron {cosa}" |
| Mecánica | Pleitos con causa falsa que la carta nombra; la Voz decide por sus valores |
| Historia | Crónica: "{F} dijo que {N} le prometió {cosa}: se le dio a {G}" (2); "{n} pidió {cosa}, que era de todos: se le dio" (1) |
| Era y fase | Piedra Viva; 7, tramo 2 |

**Queda para el tramo 3** (anotado): leyes que suben o bajan el respaldo ante cada bando, clases (metal, muela, dueños de talleres), deudas que se heredan, gobierno por era y por ciudad (7b), la reforma (el credo apartado que se vuelve doctrina), la secularización y la fe que frena o empuja un saber.

#### Las reglas del tramo 3: leyes, clases y gobierno (19 de diciembre de 2026)

Decisión "Fase 7, tramo 3: leyes con su porqué, clases y gobierno por era y por ciudad" en `docs/decisiones.md`. Código en `src/core/sociedad/leyes.ts` (bloque propio "leyes", FORMAT 1), enganchado a la sociedad por `Sociedad.leyHook`; textos en `src/content/leyes.ts`.

1. **Una ley nace de un problema que se ve, nunca de un menú.** Cinco leyes, cada una con su detonante real: **la ronda** (la ronda del agua se rompió 2 veces en un mes), **las herencias** (hubo un pleito en los últimos 60 días), **los vecinos** (un clan se fue ofendido por un tabú del trato en el último año), **el rito** (hay doctrina con su lugar del rito y un cisma, o 2 o más que se alejan) y **lo fino** (2 o más de a mano envidian lo fino de otro). Como mucho una propuesta por estación; una ley rechazada o quitada no se vuelve a pedir en un año.
2. **La pide quien gobierna, con su causa, en una carta de tres toques:** las dos formas de la ley (p. ej. "Quien no espera, pierde su turno" / "Quien no espera, lo dice el corro") y **"Sin ley por ahora"**. La carta no pausa; la opción sola es la forma que más se aprueba, contando por tres a quien decide y por uno a cada adulto del corro, cada uno por sus valores (sin ley si las dos pesan en contra).
3. **Cada ley tiene un efecto que se mide** y se lee en "¿Por qué?": la ronda divide la probabilidad de romper el turno (÷3 la dura, ÷2 la blanda; "Turnos rotos antes de la ley: 4; desde que rige: 1"); la de herencias decide sin pleito entre la sangre y quien lo trabajaba ("Pleitos que la ley evitó: 2") y descarta al falso heredero; la de los vecinos sube cada estación la confianza de los clanes con tabúes sabidos (+2 o +1, hasta 80: "Confianza ganada: +6"); la del rito resta lejanía a los creyentes (−10 o −5: "Se alejaban 4; hoy, 1"); la de lo fino quita el rango y la envidia de lo fino (forma 1) o le da rango 2 a quien lo tiene (forma 2).
4. **Quién la aprueba y quién no, por sus valores.** Cada forma tiene valores que la aprueban y que la rechazan (la ronda dura: respeta la ley y el trabajo; la rechaza quien desprecia las normas o busca la paz). Cada persona: ánimo ±1 ("Le parece justa la ley de la ronda"); cada bando de un valor que la aprueba o rechaza: ±3 en el respaldo de la Voz ("Los sin cerco rechazan la ley de la ronda −3").
5. **Quién la rompe y qué pasa.** La ronda: quien no espera su turno (la dura le quita el turno: −5; la blanda lo avergüenza: −3 y −3 de opinión de cada uno). Las herencias: quien dice que el muerto le prometió algo. Los vecinos: un adulto que desprecia las normas y ansía riquezas trata a escondidas lo que ofende (una vez de cada cuatro estaciones con candidato: agravio del clan). El rito (forma 1): los del credo apartado que viven para su fe o son tercos no van. Lo fino (forma 1): un codicioso que no respeta la ley se guarda lo suyo. **Lo juzga quien gobierna** (regla 7): la Voz (ánimo −5 y agravio contra ella), el consejo (−4 y −4 de opinión hacia cada uno), la ley escrita (−3, sin rencor) o el gobernador (−5 y agravio). Hacer cumplir suma +3 al respaldo una estación. **Sin juez**, tres rupturas seguidas y la ley **se olvida** (crónica).
6. **La disputa por la ley.** Si una ley lleva una estación y la rechazan tres o más adultos (y al menos uno de cada diez), por sus valores o porque la rompieron este año y les pesó lo que vino después, piden quitarla: carta "Piden quitar {ley}" con quiénes y el valor que comparten ("desprecia las normas"), "Mantenerla" / "Quitarla"; la opción sola es la de quien juzga. Como mucho una disputa por año en todo el pueblo, y la misma ley no vuelve a discutirse en 3 años (sin esa espera, en una sonda de 25 años salían 14 disputas). Quitarla pesa a quienes la querían; mantenerla, a quienes la pedían quitar.
7. **Gobierno por era.** Piedra Viva: **la palabra de quien habla** (la Voz pide y juzga; sin escritura se recuerdan **2** leyes). Asentamiento, con el consejo de los mayores: **la Voz y el consejo** (el consejo pide y decide por mayoría; **4** leyes). Bronce y Runas en adelante: **la ley escrita** (las guarda el adulto que más respeta la ley; el castigo es el escrito; **6** leyes; la piedra de las leyes lleva runas). Si el cupo baja, se olvidan las más viejas. El gobierno cambia solo si la forma nueva se sostiene 5 días seguidos (que un consejo que se arma y se deshace no lo haga ir y venir); el cambio es un hecho de la crónica y una línea en la barra.
8. **Gobierno por ciudad (con la 7b).** En una hija despierta gobierna **el gobernador** (uno de sus nombrados, con sus valores): pide y juzga. Lo que rige en cada ciudad se anota en su entrada del pueblo (`Ciudad.leyes`, "ronda:0"). Una ley que nace o se quita en la principal llega a cada hija dormida si su gobernador la aprueba por sus valores; si no, "Tal, que gobierna X, no hará cumplir la ley de…". Una hija que despierta por primera vez toma las de la principal que su gobernador aprueba. **Apego:** cada ley que difiere entre la hija y la principal resta 2, hasta −6 ("Sus leyes no son las de la principal (2)"), una causa más de `apego.ts`.
9. **Clases por lo que cada uno tiene en la mano** (piezas de la 6g; si la pieza tiene dueño por el contrato `duenoDe`, cuenta para el dueño): **los de lo fino** (grado fino o mejor, u obsidiana o cuarcita escogidas; el metal entrará igual cuando exista), **los de herramienta** y **los de a mano**. Lo fino da **rango 1 en el reparto** del alba (como quien codicia; 2 con la ley de lo fino en su segunda forma). Los de a mano vanidosos, ambiciosos o codiciosos **envidian** lo fino (ánimo −1, "Trabaja a mano; Orla tiene lo fino") y con tres o más son el bando **"Los de manos desnudas"**, en contra de una Voz que tiene lo fino o de la ley que lo protege. Las clases no se guardan: se arman del estado (caché por tick). En la pantalla, la piedra de las leyes y su parte del panel y de la ficha van en `src/client/sociedad-leyes.ts`, cargado con `import()` (tope del bundle).
10. **Costo.** Una pasada por día O(adultos × leyes) (500 adultos y 5 leyes: 0,13 ms de mediana); el ánimo, una búsqueda por ley y persona. Azar solo en las rupturas de temporada (flujo "sociedad-ley"). Bloque "leyes" FORMAT 1; una partida vieja sin bloque empieza sin leyes.

#### Fichas de vista del tramo 3 (cimiento 19)

Escritas antes del código. Mismos límites que los tramos 1 y 2.

**S12 · La ley y su porqué**

| Campo | Qué es |
| --- | --- |
| Vista | Carta **"Una ley para la ronda"** (tres toques) con quién la pide y por qué. Panel 🗣 → **"📜 Leyes"**: cada ley con lo que dice y **"¿Por qué?"** (rige desde, la pidió {quien} porque {causa}; el efecto medido; cuántos la aprueban y la rechazan; quién la rompe y cuántas veces, con castigo). "La carta espera" mientras está abierta. Ficha → Familia: "📜 Las leyes": "Le parece justa la ley de la ronda", "Rompió la ley de la ronda el día…" |
| Mecánica | Efecto por ley (regla 3), ánimo y respaldo por valores (regla 4), rupturas con juicio (regla 5) |
| Reemplaza / si se pierde | Sin juez, se olvida; con menos cupo, se olvidan las más viejas |
| Historia | Crónica: "Nació la ley de la ronda: …" (2); "{N} rompió la ley de la ronda; lo juzgó {J}" (1); "Nadie hacía cumplir … se olvidó" (2) |
| Momento | "Desde hoy rige la ley de la ronda." en la barra |
| Era y fase | Piedra Viva; 7, tramo 3 |
| Costo | Cinco leyes como mucho por colonia, con seis contadores cada una |

**S13 · La disputa por una ley**

| Campo | Qué es |
| --- | --- |
| Vista | Carta **"Piden quitar la ley de la ronda"**: "Bruni, Ovo y Durna no aceptan la ley de la ronda: «desprecia las normas». Si no eliges, Hilda la mantiene." con Mantenerla / Quitarla |
| Mecánica | Regla 6; ánimo de unos u otros |
| Historia | "Se quitó la ley de la ronda: la pedían quitar …" (2) o "… pidieron quitar …; sigue" (1) |
| Era y fase | Piedra Viva; 7, tramo 3 |

**S14 · El gobierno por era y por ciudad, y la piedra de las leyes**

| Campo | Qué es |
| --- | --- |
| Vista | Panel 🗣 → **"🏛 {forma}"** con su texto, quién juzga ("Juzga: el consejo (Ana, Bo y Ul)") y el cupo ("1 de 2 leyes: lo que no se escribe se recuerda de a poco"); en una hija, "Difieren de las de la principal en 1". **En el mapa:** la **piedra de las leyes**, una losa ancha y baja junto a la piedra del habla con una muesca blanca por ley (con la ley escrita, renglones de runas y borde dorado); tarjeta "La piedra de las leyes: Una muesca, una ley: {lo que dice}". 🏘 Pueblo: la causa del apego "Sus leyes no son las de la principal (n)" |
| Mecánica | Quién pide, decide y juzga; el cupo; el gobernador hace cumplir lo que aprueba |
| Historia | "El gobierno cambió: de «La palabra de quien habla» a «La Voz y el consejo»" (2) |
| Era y fase | Voz: Piedra Viva; consejo: Asentamiento; escrita: Bronce y Runas; gobernador: cualquier hija (7b) |

**S15 · Las clases: quién tiene qué**

| Campo | Qué es |
| --- | --- |
| Vista | Panel 🗣 → **"⚒ Quién tiene qué"**: los de lo fino, los de herramienta y los de a mano, con sus nombres tocables, y "{n} envidian lo fino". Ficha: "⚒ Tiene lo fino: pico de cuarcita" / "Trabaja a mano: no tiene herramienta". Ánimo: "Trabaja a mano; Orla tiene lo fino", "Lo fino que tenía es de todos". Bando "Los de manos desnudas" |
| Mecánica | Rango en el reparto, envidia, bando, ley de lo fino |
| Historia | El bando nace y se deshace en la crónica (tramo 1) |
| Era y fase | Piedra Viva (piedra fina); el metal, cuando exista, entra por la misma regla |

**Queda para después:** leyes del comercio (maquila, monopolio del gremio, colores del tinte) cuando existan el molino, el gremio y el tinte, la reforma y la secularización, la independencia de una hija (fase 9), la muela como objeto (la clase de a mano ya la cuenta).

## Generación procedural: mundo, historia, culturas y eventos

Todo el contenido sale de reglas y datos, en cinco capas que se generan en orden y quedan guardadas.

1. **Mundo físico.** Capas de elevación, temperatura, lluvia, drenaje y vulcanismo; luego ríos, lagos, biomas y capas geológicas, siguiendo el orden que usa Dwarf Fortress ([wiki](https://dwarffortresswiki.org/index.php/DF2014:World_gen)). Para un juego de enanos se agregan capas subterráneas: cavernas, ríos ocultos, vetas, bolsas de gas y el mar de magma. Los minerales siguen la geología, así que dónde hay estaño o carbón tiene lógica y decide la historia.
2. **Pueblos y culturas.** Varios pueblos enanos con valores, idioma, estética, dioses y oficios distintos, y criaturas fantásticas reales ligadas a cada lugar (ver "Criaturas fantásticas"; los pueblos son solo enanos, pregunta 5). Cada cultura nace del bioma donde aparece: un clan de cavernas húmedas no piensa igual que uno de montañas volcánicas.
3. **Historia previa.** Antes de empezar, el juego simula entre 200 y 1000 años a baja resolución: pueblos que crecen, migran, guerrean, descubren y caen. El resultado son ruinas, artefactos, rencores antiguos, linajes y saber perdido que el jugador encuentra al jugar. *Estado (22 de diciembre de 2026): tramo 8a hecho (`src/core/historia/`); el plan por tramos está en "Historia previa y mundo exterior (fase 8)".*
4. **Eventos.** Cada evento es un dato con precondiciones sobre el estado del mundo, una probabilidad, consecuencias y posibles eventos siguientes (cadenas). Ejemplo: “Epidemia en la ciudad” exige densidad alta y poca higiene; si un sabio con medicina está vivo, la cadena puede terminar en un descubrimiento.
5. **Textos.** Crónicas, mitos, biografías, nombres y canciones se escriben con gramáticas de reemplazo, como en Caves of Qud ([Grinblat y Bucklew](https://pcgworkshop.com/archive/grinblat2017subverting.pdf)). En la historia previa lejana se puede rellenar la causa de un hecho con lo que ya existe; en la historia jugable las causas son siempre reales.

### El director de eventos

Un director, parecido al narrador de RimWorld ([wiki de RimWorld](https://rimworldwiki.com/wiki/AI_storyteller)), mira tensión, riqueza, muertes recientes y tiempo desde el último golpe, y elige qué eventos con precondiciones cumplidas se disparan. La diferencia con RimWorld es que el director no inventa amenazas: solo puede escoger entre lo que el mundo ya hace posible (un ejército que existe, una enfermedad que existe), así que todo tiene causa dentro del mundo.

**Estado:** el director existe desde la fase 3 (v1) y elige según la cultura del clan, su gente y la semilla desde la v2 (`src/core/events/director.ts`, datos en `src/content/director.ts`), con unas 0,7 cartas por día; conoce la era desde la fase 5. Lo que la fase 8 le suma es la historia previa y el mundo exterior (ejércitos, rumores, ruinas), no el director en sí. Los sucesos raros (6d) van aparte, con su propio presupuesto, y comparten con el director la separación entre golpes.

### La crónica

Todo hecho relevante queda en un registro consultable por persona, lugar, pueblo y año, como el modo Leyendas de Dwarf Fortress. Es lo que el jugador lee, comparte y recuerda.

**Cómo quedó** (cimiento 15; fase 6, cerrada; decisiones "Fase 6: la crónica", "Fase 6: una lengua por cultura" e "Interfaz de la fase 6"):

- **Registro de hechos** (`src/core/cronica/`): cada hecho tiene tipo, día, importancia de 1 a 3, personas, ciudad (`c`, si no es la principal) y texto. No tiene tope: los hechos menores viejos se funden en cuentas por año y los importantes nunca se borran.
- **Lectura** (`cronica-ui.ts`): **Relato** (capítulos con título, armados con gramáticas), **Registro** (lista por año, con filtros) y **Leyendas** (mitos, con "Lo que de verdad pasó" al lado). Biografías en la ficha (pestaña Historia) y en la lápida. "Mientras no estabas" y el fin de partida salen de la misma selección del núcleo.
- **Lengua propia por cultura** (`src/core/idioma/`): nombres de personas, lugares, obras, espíritus, capítulos, mitos y años con su traducción en un toque. Una ciudad hija derivará a un dialecto (7b).
- **Quién escribe:** cada sistema anota sus hechos con `sim.cronica?.record({...})`. Muchos no tienen tipo propio todavía y usan `HechoTipo.Otro` con una clave `s` de la forma `familia:clave`: `rareza:<firma>` (6d), `agua:pozo`, `agua:crecida` (6b), `huerto:cosecha`, `peste:moho` (6f), `trato:primero` (7c), `uso:<saber>` (primera vez, 6e). Esa clave es la convención vigente: las fases que pedían tipos nuevos ("Rareza", "Obra" construida, "Primer uso", "la charca se secó") la usan en su lugar. Si una pantalla necesita filtrar por familia (la página "Rarezas de esta colonia" de Leyendas), filtra por el prefijo; si el texto necesita gramáticas propias, se crea el tipo (tarea en el backlog).
- **Lo que no es la crónica:** la lista `chronicle` del director es su memoria reciente (no repetir plantillas ni actores), no el registro que se lee.

## Mundo vivo y catálogo de eventos

El corazón del juego es que el mundo no espera al jugador: fuera de la colonia hay gente, pueblos y criaturas con biografía que siguen viviendo, y lo que hacen llega a la colonia como eventos con causa.

*Cimientos 12, 16 y 22. Hoy (fase 4): clanes vecinos como cohortes N2 con relación, visitas, migrantes con origen real y noticias de otros clanes por los viajeros; el comercio con ellos es la carta de trato de la 7c. Lo demás (figuras históricas, ejércitos que viajan, rumores deformados) es de las fases 8 y 9.*

### Qué sigue pasando fuera de la colonia

Como en Dwarf Fortress, donde las figuras históricas se casan, mueren y heredan, los ejércitos viajan por el mapa y los sitios caen y se refundan mientras juegas ([wiki, actividades del mundo](https://dwarffortresswiki.org/World%20activities)):

- **Figuras históricas.** Reyes, sacerdotes, héroes, sabios y criminales de otros pueblos envejecen, ambicionan, se casan, traicionan y mueren; sus herederos heredan sus rencores.
- **Pueblos.** Crecen o pasan hambre, descubren cosas, cambian de gobierno, se dividen, se alían y se declaran la guerra entre ellos, no solo contigo.
- **Movimiento real.** Ejércitos, caravanas, refugiados y bestias viajan de verdad por el mapa; un ejército tarda en llegar y se puede interceptar o sobornar en el camino.
- **Noticias con retraso.** Lo que pasa lejos llega como rumor, por viajeros o caravanas, a veces deformado. La colonia puede actuar sobre información equivocada.
- **Memoria del mundo.** Los otros pueblos recuerdan lo que hiciste: una caravana robada hace 80 años puede ser el motivo de una guerra hoy.

### Cómo está hecho un evento

Cada evento es una plantilla de datos con: precondiciones sobre el mundo, peso de probabilidad, actores elegidos por sus rasgos (el más ambicioso, el que odia al líder), opciones para el jugador si las hay, consecuencias (recuerdos, relaciones, objetos, crónica) y eventos que puede desencadenar después. Como los actores, lugares y materiales cambian cada vez, una misma plantilla produce historias distintas.

### Familias de eventos

| Familia | Ejemplos | De dónde salen |
| --- | --- | --- |
| Personales | Romances, celos, duelos, enfermedades, vejez, herencias, una meta de vida cumplida | Rasgos, relaciones y necesidades de cada enano |
| Arrebato creador | Un enano se encierra en un taller, pide materiales concretos y crea una obra legendaria, o enloquece si no los consigue. Inspirado en los “estados extraños” de Dwarf Fortress, que ocurren una vez en la vida y dan un artefacto o la locura ([wiki](https://dwarffortresswiki.org/Mood)) | Habilidad, estrés, materiales disponibles |
| Sociales | Cismas, herejías, huelgas de gremio, crímenes y juicios, disputas de sucesión, golpes, independencia de una colonia hija | Facciones, valores, legitimidad |
| Naturales y del subsuelo | Derrumbes, inundación por un río oculto, bolsas de gas, erupción de magma, plagas en los huertos, sequía, terremotos | Geología e hidrografía del mundo generado |
| Salud | Epidemias en ciudades densas, intoxicaciones, heridas que se infectan | Densidad, higiene, saber médico |
| Criaturas | Fauna fantástica por bioma y profundidad, criaturas que se crían y Grandes con nombre, guarida y leyenda de la historia previa, con una escalera de avisos antes de todo daño: diseño en "Criaturas fantásticas" (23 de diciembre de 2026). Las maldiciones de los dioses y los muertos que vuelven, si los hay, son del diseño "Magia y dioses". Dwarf Fortress genera criaturas así a partir de la historia del mundo ([wiki, criaturas nocturnas](https://dwarffortresswiki.org/Night_creature)) | Lugar (bioma, roca, agua, salvajismo), profundidad excavada, historia previa; la magia y los dioses por sus ganchos |
| Externos | Caravanas, migrantes, refugiados de una guerra lejana, enviados, espías, ladrones de artefactos, asedios | Pueblos y figuras del mundo vivo |
| Descubrimientos | Ruinas con saber perdido, artefactos antiguos, una veta nueva, un pueblo desconocido | Historia previa y exploración |
| De era | Resistencia del orden viejo, revoluciones, colapsos, edades doradas | Los cinco medidores de la sociedad |

### Volumen de contenido

Para acercarse a la variedad de Dwarf Fortress hace falta mucho contenido, construido de a poco: unas 40 plantillas para que la Era de la Piedra Viva se sienta viva, y varios cientos al final, repartidas entre eras. Los generadores (criaturas, dioses, nombres, textos) multiplican esa variedad sin escribir cada caso a mano.

## Fase 8: mundo exterior y director

Escrita el 22 de diciembre de 2026, antes del código (cimiento 19), para el tramo "mundo exterior y director" de la fase 8 (rama `fase8-mundo`). La historia previa (pueblos, rencores antiguos, figuras, ruinas) es el otro tramo de la fase (`fase8-historia`, contrato `HistoriaPrevia` en `src/core/historia/`); esta sección se une con la suya. Decisión en `docs/decisiones.md`, "Fase 8: mundo exterior, rumores, huestes y dificultad".

*Cimientos 12, 16, 17, 18, 22 y 7. Código: `src/core/exterior/` (bloque "exterior", flujo de azar "exterior"), textos en `src/content/exterior.ts` y `src/content/dificultad.ts`, dibujo y lista en `src/client/world-ui.ts`.*

### La idea en una frase

Fuera de la colonia los clanes guerrean, enferman y pasan hambre por causas que se leen; la colonia se entera tarde, de boca de alguien, y a veces con los números agrandados; y una hueste solo marcha hacia la colonia si hay un agravio o una codicia que se lee, y siempre se sabe de ella antes de que llegue.

### Qué funciona y qué frustra en otros juegos

- **Dwarf Fortress.** Desde la versión 0.47 los ejércitos de las civilizaciones en guerra marchan de verdad por el mapa del mundo y los sitios caen mientras juegas; los visitantes y los mercaderes traen rumores que se leen en las conversaciones. Lo que frustra: el asedio llega con un aviso de una línea cuando ya está en el borde del mapa, sus causas (riqueza exportada, población, una guerra declarada lejos) casi nunca se ven, y los rumores están enterrados en pantallas que nadie abre.
- **RimWorld.** El narrador (Cassandra, Phoebe, Randy) decide cuándo golpear según la riqueza, los colonos y el tiempo desde el último golpe; la dificultad es aparte y escala la amenaza (de 10 % a 220 %) y otras cosas (ánimo, enfermedades). Lo que funciona: elegir el ritmo al crear la partida y el respiro después de un golpe. Lo que frustra: las incursiones salen de la nada (una facción con la que nunca hablaste), crecen con la riqueza aunque no tengan motivo y casi todas llegan sin aviso.
- **Lo nuestro:** el ritmo de RimWorld y el mundo de Dwarf Fortress, pero con la causa en el mundo (cimiento 22) y el aviso antes (cimiento 16). El director no fabrica la hueste: decide cuándo un motivo que ya existe puede ponerse en marcha (presupuesto y separación entre golpes).

### Las reglas

1. **Lo de fuera se simula a baja resolución.** Una vez por estación, con las cohortes N2 de los clanes (fase 4): **guerras** entre clanes (por codicia, si uno está apiñado y es belicoso, o por rencor, si hay uno anotado: de una guerra anterior o, desde la historia previa, uno antiguo), **pestes** (por hacinamiento o por contagio de un vecino) y **hambrunas** (invierno en tierra dura con mucha boca, o después de perder una guerra). Cada hecho tiene celda, día, clanes, cuántos y su causa. Bajan de verdad la población de los clanes (y un clan que baja de 8 se dispersa como antes).
2. **Los rumores llegan tarde y deformados.** La colonia no ve el mundo: oye. Cada hecho llega por quien lo trae: **los nuestros** (una caravana propia que pasó cerca: fiel), **mercaderes** o **viajeros** de un clan cercano al hecho (bastante fiel) o **de boca en boca** (pastores y cazadores: tarda dos días por celda de camino, uno si es una hueste, y es poco fiel). La fidelidad baja con la distancia. Con poca fidelidad los números se agrandan (un rumor crece) y, si es muy poca, no se sabe la causa (salvo la de una hueste, que viaja siempre con ella); nunca se inventa una causa falsa. Un rumor mejor reemplaza al anterior ("Se supo mejor: …").
3. **Una hueste solo existe con motivo.** Marcha hacia la colonia un clan con **agravio** (los agravios del comercio pesan 30 o más, o un rencor antiguo contra nuestro pueblo) o con **codicia** (belicoso, apiñado, desconfiado y la colonia rica). El director decide si puede salir ahora: no en la red de seguridad, no antes de la separación entre amenazas del ritmo y solo si el presupuesto de amenaza alcanza. Una a la vez.
4. **Siempre se sabe antes.** La hueste se junta tres días en su clan (se ve "se arman") y marcha a dos días por celda (tres en calmo); la noticia corre a un día por celda. El aviso llega al menos 3 días antes (prueba). Al estar a dos celdas, la ven desde la ladera y el mapa la muestra donde está.
5. **Qué se decide.** Al llegar el aviso: "Esperarlos" o "Salir con un regalo" (la mitad de lo que piden ahora, y vuelven). Al llegar: "Darles lo que piden" (piedra y mineral, nunca comida: ECON-01) o "No darles nada" (se llevan por la fuerza una parte de la piedra y el mineral, la confianza cae y queda nuestro agravio contra ellos). En la fase 8 nadie muere por una hueste; la sangre es de la fase 9 (guerra y diplomacia). En caótico, quien sale a cerrarles el paso puede quedar herido.
6. **El director suma lo que el mundo hace posible**, y nada más: rumores (sin carta: una línea y la marca del mapa), **refugiados** de una guerra o una hambruna real (carta: recibirlos o no; no salen en una hambruna propia ni el primer año, cuando nadie conoce la colonia), **pedidos de ayuda** de un clan amigo que pasa hambre o guerra (carta: mandar comida de lo que sobra o no) y **la hueste** (aviso y llegada). Las cartas de fuera respetan la separación entre cartas que pausan y entre malas del ritmo, como los sucesos raros; el aviso de una hueste nunca se calla, solo espera unas horas si acaba de salir otra carta.
7. **Niveles de dificultad**, elegibles al crear la partida: **Calmo** (ritmo Madre Musgo y dureza Refugio; las huestes solo por agravio, más lentas y se llevan menos; lo olvidado queda **semi-recordado**: la mitad del camino para recordarlo), **Clásico** (lo de hoy: Viejo Martillo y Crónica; no cambia el equilibrio) y **Caótico** (Hueso Loco y Leyenda: sin ciclo, golpes más seguidos; más guerras fuera, huestes por codicia, se llevan más y pueden herir; los rumores llegan más deformados). La dificultad se guarda con la partida y no se cambia a mitad (como el modo de compromiso de RimWorld, pero sin castigo: es un ajuste del mundo).

### Fichas de vista (cimiento 19)

**Ficha X1 · El rumor en el mapa del mundo.** *Qué se ve:* en la celda del hecho, una marca tenue (un círculo punteado y un signo: ⚔ guerra, ☠ peste, ∅ hambruna, ⚑ hueste), más tenue cuanto menos fiel y cuanto más viejo; desaparece a los dos años. En la lista del mapa, bajo "Se dice que…", una línea por rumor: "⚔ Se dice que los Rok pelean con los Tum, por codicia: a los Rok les falta tierra. Lo trajeron mercaderes del clan Bel hace 3 días; pasó a unos 7 días de camino." Con poca fidelidad: "unos 40 (de oídas)" y "no se sabe por qué". *Mecánica:* saber qué clan pasa hambre o guerra cambia con quién tratar y si recibir refugiados. *Historia:* el primer rumor de cada clase y todo lo que toca a la colonia queda en la crónica (`exterior:<clase>`).

**Ficha X2 · La hueste que se acerca.** *Qué se ve:* en el mapa del mundo, un estandarte rojo con su número en la última celda sabida y una línea punteada hasta la colonia; mientras es rumor, tenue; a la vista, firme y en su celda real cada día. En la lista: "⚑ Una hueste del clan Rok, unos 25, marcha hacia aquí. Por qué: no devolvimos lo que nos dieron (año 3). Llegaría en unos 6 días." *Carta del aviso* (amenaza, pausa): título "Se acerca una hueste", texto con quién, cuántos, qué piden y cuándo llegarían; "¿Por qué?": el agravio o la codicia y quién trajo la noticia. *Carta de la llegada:* "La hueste acampa a la vista", con lo que piden. *Historia:* aviso, regalo, tributo o saqueo quedan en la crónica con la causa (importancia 3 la llegada).

**Ficha X3 · Refugiados y pedidos.** *Qué se ve:* carta con el clan, cuántos y de qué huyen (la guerra con su causa, la peste, el hambre); los que se reciben llegan por la ladera con el apellido y la cultura de su clan (como los migrantes de la fase 4), y su ficha dice de qué huyeron (la crónica lo anota). El pedido de ayuda dice cuánta comida y lo que queda después.

**Ficha X4 · El selector de dificultad.** *Qué se ve:* en la pantalla de elegir lugar, sobre "Fundar aquí", tres botones de 44 px (🌿 Calmo, ⚒ Clásico, 🎲 Caótico) y debajo el lema del elegido en una línea ("Golpes espaciados; lo olvidado queda a medias."). Clásico viene marcado. En el menú de la partida (mapa del mundo, cabecera), la dificultad elegida se lee al lado de la colonia.

### Lo que cuesta

Un sistema por día: los rumores recorren los hechos vivos (pocas decenas) y la hueste avanza una celda; la estación hace unas cuentas por par de clanes cercanos (unos 10 clanes: menos de 50 pares). Sin recorridos del mapa local. Meta: menos de 0,01 ms por tick de media (prueba de costo).

### Ganchos

- **Historia previa (8a):** `RencoresHook` en `src/core/exterior/` lee los rencores antiguos entre clanes y contra nuestro pueblo cuando exista el contrato `HistoriaPrevia`; hasta entonces, solo los que deja una guerra jugada y los agravios del comercio.
- **Comercio (7c):** los agravios (`agravioPide`) son el motivo de la hueste; pagar tributo o el regalo baja su peso; la caravana propia que vuelve trae los rumores de su camino (`Caravanas.cuentanHook`).
- **Ciudades (7b):** las otras ciudades del pueblo quedan para después (la hueste va a la ciudad mirada).
- **Saber (5):** en calmo, `Saber.recuerdoPiso` deja lo olvidado semi-recordado.
- **Fase 9:** las huestes de aquí son la semilla de la guerra: el rencor que deja un saqueo queda anotado para cuando haya combate.

## Sucesos raros y una historia que no se repite

Pedido de David (18 de diciembre de 2026): que el mundo tenga muchísimos sucesos raros que **puedan** pasar, plausibles como en la vida real, con harta variedad pero **poco frecuentes**, de modo que cada partida sea distinta de la otra; un sinfín de posibilidades que no necesariamente ocurren y que, cuando ocurren, nacen de la historia, de las decisiones tomadas y de la suerte o la mala suerte. Decisión completa en `docs/decisiones.md` (2026-12-18, "Sucesos raros").

*Cimientos 12, 16, 15 y 7. Fase 6d: tramo 1 hecho (decisión "Fase 6d, tramo 1"); cada fase suma sus piezas (ver "En qué era y fase entra" y la subsección "Sucesos raros" de cada sistema).*

### La idea en una frase

Encima de las cartas de siempre, una capa de **sucesos raros compuestos**: el juego no escoge una plantilla escrita, sino que **arma** el suceso con piezas que ya existen en la partida (una causa real × un lugar × una persona × un objeto o material × un desenlace), cada causa tiene un **riesgo que crece con la exposición** (cuánto se cavó en carbón, cuántos años lleva el granero sin limpiar) y no un dado plano, un **presupuesto de rareza** impide que se amontonen, y la **memoria de lo ocurrido** hace que casi nunca se repitan. La carta dice por qué pasó, cuán raro era y si fue suerte; la crónica y la tradición oral lo guardan.

### Qué funciona y qué frustra en otros juegos

| Juego | Qué hace | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Dwarf Fortress | Sin narrador: los sucesos salen de la simulación (arrebatos de una vez en la vida que dan una obra o la locura; bestias olvidadas generadas con cuerpo, material y veneno propios; la historia del mundo en Leyendas) | Cada fortaleza es irrepetible porque las piezas se generan y se combinan; lo raro es raro de verdad | Casi todo queda escondido: el jugador no sabe por qué pasó, y Leyendas es un muro de líneas |
| RimWorld | Un narrador sortea incidentes según riqueza, población, muertes recientes y tiempo desde el último golpe. Su autor lo define como "generador de historias" y se apoya en la apofenia (el jugador pone más historia de la que hay) | El ritmo; incidentes raros de ambiente (aurora, eclipse, animal enloquecido) que dan color | Los incidentes llegan sin causa en el mundo ("cayó una nave"), se sienten arbitrarios o injustos ("un generador de desafíos, no de historias"), y con el tiempo se ven siempre los mismos |
| Crusader Kings III | Eventos con condiciones sobre rasgos, relaciones y estado; las opciones según el carácter dan estrés si se actúa contra él | El suceso le pasa a *esta* persona por cómo es | Con cientos de horas, los textos se repiten palabra por palabra |
| Stellaris | Anomalías: el hallazgo existe en un lugar, su resultado depende del científico y de una tirada; algunas abren cadenas largas | El misterio está en el mapa antes de resolverse; cadenas que vuelven años después | Las cadenas son fijas y se aprenden de memoria |
| Caves of Qud | La historia de los sultanes se genera primero como hechos y luego se le inventa la causa con gramáticas | Volumen enorme de historia sin escribir cada caso | Las causas inventadas no sirven para la historia jugable (aquí ya decidimos: en el juego las causas son siempre reales) |
| Ultima Ratio Regum | Culturas, religiones, ropa y acertijos generados por reglas con mucha coherencia interna | Lo generado se siente pensado porque cada pieza obedece reglas de su cultura | Mucho trabajo por pieza; avance lento |
| Kenshi | Sin narrador: el mundo cambia por lo que hacen las facciones y el jugador (un líder muerto cambia una ciudad) | Las consecuencias de las decisiones viejas son reales y permanentes | Pasa poco si el jugador no provoca nada |
| Darkest Dungeon | Rasgos ("manías") que se ganan por lo vivido; objetos que, usados en el lugar justo, cambian el resultado | Objeto × lugar da resultados distintos y entendibles | Muchas manías se sienten al azar |
| Wildermyth | Capas alternadas de contenido escrito y generado; los héroes cambian para siempre (cuerpos transformados) por sucesos con condiciones de rasgos y relaciones | Pocas plantillas, muchas historias por la combinación con los personajes | Los jugadores notan frases repetidas |
| Narrativa por "cualidades" y "relevancia" (Failbetter, Emily Short; Valve, Elan Ruskin) | Fragmentos ("storylets") con precondiciones sobre el estado; se elige el más específico que calce (en Left 4 Dead, la frase con más condiciones que se cumplen gana) | Escala: se agrega un fragmento sin tocar los demás; lo específico gana a lo genérico | Sin memoria, se repite; sin estructura, no hay arco |
| Gramáticas (Tracery, Kate Compton) | Símbolos que se reemplazan por reglas, con pesos y variables guardadas | Muchas frases con poco texto | Sin datos detrás, frases bonitas que no dicen nada |

**Lo que tomamos:** de DF, piezas generadas que se combinan y lo raro que es raro de verdad; de RimWorld, el ritmo y la idea de que el jugador completa la historia; de CK3 y Wildermyth, sucesos que le pasan a alguien por cómo es; de Stellaris, el hallazgo que está en el mapa antes de resolverse; de Kenshi, las consecuencias de decisiones viejas; de Darkest Dungeon, objeto × lugar; de Valve y Failbetter, la regla "gana el más específico" y el contenido que se agrega sin tocar el resto; de Tracery, las gramáticas. **Lo que evitamos:** el suceso sin causa (RimWorld), la causa escondida (DF), la frase repetida (CK3, Wildermyth) y la cadena aprendida de memoria (Stellaris).

### Las reglas

1. **Tres capas.** (a) Las **cartas de siempre** (plantillas escritas, cerca de 0,7 por día) no cambian. (b) Los **sucesos raros compuestos**, que salen en promedio **uno cada uno o dos años** de juego en la Piedra Viva (un año son 60 días: unas 40 cartas comunes por cada suceso raro). (c) Las **cadenas dormidas**: hechos y decisiones viejas que dejan un "gancho" que puede despertar años después, o nunca.
2. **Un suceso compuesto son cinco piezas.** Cada pieza es un dato pequeño, con requisitos y una frase propia:
   - **Detonante (la causa):** algo que el mundo ya tiene: una helada brusca después de lluvia, una veta de carbón abierta, un granero viejo, un temblor reciente, un lago hondo en roca volcánica, un niño curioso cerca de una caverna. Dice qué lo hace más probable (exposición) y qué señales da antes.
   - **Lugar:** una casilla, sala, cuenca, huerto, caverna u obra concreta del mapa, elegida entre las que calzan con el detonante (el gas sale de la galería cavada en carbón, no de cualquiera).
   - **Persona:** quién lo vive, lo causa, lo ve o lo resuelve, elegida por rasgos, relaciones, oficio, saber, edad, miedos, creencia y su propia historia (la que perdió un hijo en la mina, el que nunca duerme). Como en Valve: si hay un candidato que calza con más condiciones, gana.
   - **Objeto o material:** lo que hay a mano: el material de la casilla, una obra de arrebato, un lote del almacén, una herramienta, un animal de la fauna del lugar.
   - **Desenlace:** varias salidas por detonante, con sus requisitos (la de "el sabio lo explica" exige un portador de cierto saber; la de "nace un culto" exige creyentes). Cada salida tiene efectos, una línea de crónica y, a veces, una decisión del jugador.
   Con unas 10 piezas de cada tipo por familia y era, las combinaciones válidas son miles, y el estado real decide cuáles son posibles en cada partida.
3. **Riesgo por exposición, no un dado plano.** Cada detonante tiene una tasa base muy baja ("tantas veces por siglo en un lugar así") que se multiplica por su exposición, medida con contadores que ya existen o son baratos: casillas cavadas en ese material, años sin cambiar el lote del granero, personas con ese rasgo, días de helada después de lluvia, densidad de gente. Todo en enteros, con el flujo de azar propio `rarezas` (agregar este sistema no cambia las cartas que daba una semilla vieja). Así lo raro tiene causa dos veces: **no puede pasar** sin la condición, y **pasa más** donde el jugador se expuso más.
4. **Cinco grados de rareza**, con su frecuencia esperada en una colonia normal:

   | Grado | Frecuencia esperada | Ejemplo | En la crónica |
   | --- | --- | --- | --- |
   | Común | Varias por año | Las cartas de siempre | Importancia 1 |
   | Poco común | Una cada 1–2 años | Un animal herido que se refugia en la cueva | 1 o 2 |
   | Raro | Una cada 5–15 años | Un huerto que se hunde en una galería | 2 |
   | Rarísimo | 2 a 6 por siglo | Un lago que exhala gas | 3 |
   | Prodigio | 0 a 2 por siglo, cada uno una vez por mundo | Lluvia roja, auroras que hacen chispear los hilos | 3, se vuelve mito |

5. **Presupuesto de rareza.** Un cupo que se llena un punto por año (máximo 2): poco común cuesta 0,5, raro 1, rarísimo 2, prodigio 2 y, además, como mucho uno por década. Si no hay cupo, lo curioso, lo bueno y los prodigios esperan. Los **peligros físicos con exposición real** (gas, hundimiento, fuego de veta) no los frena el presupuesto, porque frenarlos sería mentir sobre la causa; pero siempre dan **señales antes** (pájaros muertos en la orilla, olor dulce en la galería, grietas en el huerto) y respetan la separación mínima entre golpes del director. Lo que sale por cadena física (el derrumbe después del temblor) no gasta cupo.
   *Vigente en el código (6d, tramo 1):* la misma proporción en puntos por día: el cupo sube 1 por día hasta 120; poco común cuesta 30, raro 60, rarísimo y prodigio 120. Además, 12 días entre dos sucesos raros, el mismo detonante no vuelve en 30 años, nadie protagoniza dos en 10 años y un prodigio por década. Con los 16 detonantes del tramo 1 sale un suceso raro por década (no uno cada uno o dos años): la frecuencia sube cuando llegue el resto del catálogo. *Tramo 2 (19-12-2026, DREV-01):* 31 detonantes; el ritmo baja a 4 % para que cada partida vea solo una parte del catálogo (con el ritmo de antes casi todo lo posible salía en 30 años, temprano y con las mismas piezas), el mismo **peligro** no vuelve en 3 años (antes, una veta de hulla daba gas cada pocas semanas) y el lugar puede caer en cualquier nivel cavado. El presupuesto no frena casi nada con este ritmo: lo que reparte los sucesos es el carácter del lugar y la exposición.
6. **Memoria de lo ocurrido y novedad.** Cada suceso tiene una **firma** (detonante × desenlace). Una firma rara no se repite en la partida; si el peligro vuelve (el gas otra vez), sale con otro desenlace y **cita al anterior** ("como en el año del aire dulce"): la repetición se vuelve historia. Dentro de un detonante se prefiere el desenlace no visto; entre detonantes, el que nunca salió en esta partida pesa el doble. Nadie protagoniza dos sucesos raros en 10 años, salvo por cadena.
7. **Cadenas dormidas (decisiones que vuelven).** Algunos hechos dejan un **gancho**: una decisión de una carta ("que se acostumbre"), una galería abandonada sin sellar, un forastero rechazado en invierno, una obra perdida, un relato advertido que se olvidó. Cada gancho guarda quién, dónde, cuándo y un peso que baja con los años; como mucho 64 vivos (los más débiles se olvidan). Un detonante puede exigir un gancho y entonces la carta lo nombra ("Hace 14 años el consejo cerró la mina vieja sin sellarla"). Casi ningún gancho despierta: son posibilidades, no promesas.
8. **Peculiaridades del lugar, generadas.** Al generar el mundo, cada región recibe de 0 a 3 rasgos raros que salen de su geología, clima y agua: un lago hondo en roca volcánica que guarda gas, una playa seca donde las piedras se mueven en invierno, una fuente de gas que arde sola, un valle con temblores de hielo, cuevas de caliza con perlas, un eco que "canta". En la pantalla de elegir lugar aparecen como **rumores** ("dicen que en ese lago no beben las aves"), no como certeza. Así cada mundo tiene sucesos propios que otro mundo no puede tener.
9. **La carta dice por qué, cuán raro y si fue suerte.** El "¿Por qué?" junta una cláusula por pieza, todas verdaderas en el estado: "Se cavaron 14 casillas en hulla y la galería no tiene chimenea; Durna trabajaba sola". Una línea de rareza da la probabilidad con palabras ("Algo así pasa una vez cada 40 años en un lugar como este"). Y un sello de **Buena suerte** o **Mala suerte** cuando la causa estaba pero la tirada decidió, para que el jugador distinga "me expuse" de "me tocó". Las cartas raras tienen marco propio y pausan solo si son malas o piden decidir.
10. **Crónica y tradición oral.** Todo suceso raro queda como hecho de importancia 2 o 3 con su firma y su marca de suerte. Los rarísimos y los prodigios nombran el año en la lengua de la colonia ("el Año del Agua Roja") y entran a la tradición como relato de tono asombro o miedo, que se deforma con las generaciones como los demás; los prodigios naturales se leen como señales de los espíritus si el clan cree (sin magia real, mientras siga abierta la pregunta 4). El resumen del año cuenta la suerte: "Año de mala estrella: dos desgracias raras".
11. **Lo que nunca pasó también se ve, sin espoilers.** En Leyendas, una página "Rarezas de esta colonia" lista las vistas; un contador da cuántas firmas distintas vio el jugador en todas sus partidas, sin decir cuáles faltan. Invita a jugar otra vez sin convertir lo raro en una lista que completar.

### Catálogo por familia (sucesos raros pero reales)

Cada fila es un detonante que existe en la vida real, con su condición en el juego. Textos y nombres son propios; la fuente real va en "Fuentes".

| Familia | Detonantes (ejemplos) | Condición en el juego |
| --- | --- | --- |
| Natural | Temblor de hielo (la tierra empapada se congela y estalla); lago que exhala gas; lluvia roja por polvo del desierto; año sin verano tras una erupción lejana; arcoíris de luna en la cascada; rayo globular | Helada brusca después de lluvia; lago hondo y roca volcánica con temblor; viento del desierto vecino; erupción en la historia del mundo; cascada con luna llena |
| Subsuelo | Gas que se enciende en la veta; aire muerto después del fuego; veta de carbón que arde por décadas; hundimiento de caliza bajo un huerto; perlas de caverna; piedra que atrae el hierro | Cavar en hulla sin tiro; galerías abandonadas; caliza + agua + galería debajo; caverna con goteo; mena de hierro en la geología (algunas piedras atraen a otras) |
| Animal | Animal herido que se refugia en la cueva; manada que migra fuera de estación; plaga de langosta en años húmedos tras sequía; nido de ratas con colas enredadas; ballena varada en la costa | Helada extrema y fauna del lugar; clima raro del año; sequía seguida de lluvias; granero grande y sucio; lugar costero |
| Salud | Grano o hongo con moho que da visiones y baile; carne mal cocida que enferma a los que comieron; bocio en valles pobres en un mineral; miedo que se contagia en un grupo; gas sin olor en la casa honda | Almacén húmedo y viejo; caza de cierta presa y fuego débil; geología del valle; grupo con estrés alto y un rumor; profundidad y roca con radón |
| Social | Dos que se convencen de la misma idea falsa; un forastero que dice ser hijo de un fundador; un pleito por una herencia que nadie esperaba; una moda que cambia los nombres de los niños | Pareja aislada, uno en crisis; ganchos de partidas, muertes y llegadas; ancianos sin hijos; una obra o relato muy querido |
| Accidental | Polvo de harina que estalla en el molino; polvorín y tormenta; caldera que revienta; un niño que se pierde en la caverna y vuelve | Molino + harina seca + llama; polvorín sin saber de pararrayos; presión sin válvula; niño curioso y caverna abierta sin vigilancia |
| Hallazgo | Hueso gigante en la roca; un insecto dentro del ámbar; ruina de un pueblo antiguo; un objeto de la historia previa; un manantial caliente | Material fósil en la geología; historia previa con un sitio cerca; profundidad y calor del lugar |
| Prodigio | Auroras que hacen chispear los hilos; lluvia de peces o ranas por un remolino; luz fría en la madera podrida; luces antes de un terremoto; piedras que caminan | Ciclo solar alto y telégrafo; tormenta y lago cercano; otoño húmedo y leña; temblor grande con peculiaridad; playa seca y helada |

### Muestras de sucesos compuestos

Cada muestra dice el **detonante** (y su exposición), el **lugar**, la **persona**, el **objeto**, el **desenlace** y lo que deja. El texto es de ejemplo; la gramática lo varía.

**Era de la Piedra Viva**

1. **"La madera que brilla"** (poco común, buena suerte). *Detonante:* otoño húmedo y leña acopiada más de 20 días. *Lugar:* el montón de leña. *Persona:* el más imaginativo que cree en los espíritus, o, si lo hay, un escéptico curioso. *Desenlace:* con el creyente nace un relato de "fuego frío" y sube la devoción; con el escéptico, una chispa para el saber de los hongos. Real: la bioluminiscencia de hongos en madera podrida.
2. **"El invierno que tronó"** (raro, sin daño). *Detonante:* helada brusca después de tres días de lluvia, galería a uno o dos niveles de la superficie. *Lugar:* esa galería. *Persona:* quien tiene miedo a los derrumbes. *Desenlace:* un estallido seco de noche, polvo y nada más; la persona entra en crisis o, si hay un relato de temblores, lo cuenta y calma a todos. Gancho: la galería queda "temida" hasta que alguien duerma en ella. Real: los temblores de hielo.
3. **"El ciervo que se quedó"** (poco común, buena suerte). *Detonante:* helada extrema y una presa herida por la caza en los últimos días. *Lugar:* la boca de la cueva. *Persona:* un niño con empatía alta. *Objeto:* el animal herido. *Desenlace:* el jugador elige comerlo (comida) o dejar que el niño lo cuide; si lo cuida y vive, chispa para la domesticación del Asentamiento y el niño queda con el epíteto en la lengua.
4. **"Lo que trajo Mirna de la caverna"** (raro). *Detonante:* niño curioso, caverna abierta, sin adultos en el nivel. *Lugar:* la caverna. *Persona:* el niño. *Objeto:* perlas de caverna si la roca es caliza; un hueso enorme si la geología tiene fósiles. *Desenlace:* tres días perdido (la colonia puede buscarlo con una orden), vuelve con el objeto y cuenta de un lago escondido: nace un relato y la caverna queda descubierta en el mapa. Si muere, se anota la causa y la madre deja un gancho de pena.
5. **"El aire dulce"** (rarísimo, peligro con aviso). *Detonante:* lago hondo en roca volcánica (peculiaridad del lugar) y un temblor en el año. *Señales:* aves muertas en la orilla, agua rojiza. *Lugar:* la vega baja junto al lago. *Persona:* quien pasaba la noche ahí; el custodio de un relato de "agua que mata", si existe. *Desenlace:* si el clan escuchó el relato o vio las señales y se movió, nadie muere y el relato sube a orgullo; si no, muertes con causa y el año queda nombrado en la lengua. Real: el lago Nyos, 1986.

**Era del Asentamiento**

6. **"Pan que hace bailar"** (raro, mala suerte). *Detonante:* el lote más viejo del almacén, guardado húmedo más de un año. *Lugar:* el almacén. *Personas:* los que comieron de ese lote. *Desenlace:* visiones y baile durante días (no trabajan); el jugador elige quemar el lote (se pierde comida) o seguir comiéndolo; el sanador con saber de hongos encuentra la causa y se vuelve regla ("no se come lo que se guarda mojado"). Real: el baile de Estrasburgo de 1518 y el cornezuelo.
7. **"El huerto que se hundió"** (raro). *Detonante:* roca caliza, acequia o lluvia fuerte y una galería cavada debajo del huerto. *Señales:* grietas y charcos que desaparecen. *Lugar:* ese huerto. *Persona:* el que lo trabajaba. *Desenlace:* el huerto cae a la galería; si se apuntaló después de las señales, solo se agrieta. Gancho: la galería de abajo queda como pozo natural. Real: las dolinas.
8. **"Las dos que oyen pasos"** (raro, social). *Detonante:* dos personas que viven apartadas, una en crisis y la otra muy empática. *Desenlace:* las dos se convencen de que alguien les roba de noche y acusan a un tercero con quien hay rencor; el jugador separa a las dos, investiga (un guardia una noche) o castiga al acusado. Gancho de rencor si se castigó a un inocente. Real: el trastorno psicótico compartido.

**Era del Bronce y las Runas**

9. **"El estaño que no llegó"** (raro, cadena de decisión). *Detonante:* el estaño viene de una sola caravana y una crecida la detiene. *Persona:* el fundidor más hábil. *Objeto:* la roca con arsénico del lugar. *Desenlace:* el fundidor prueba con esa roca: bronce más duro, pero enferma con los años si no se aprende a fundir con tiro. Gancho: la receta queda en el saber y su causa de muerte en la biografía. Real: el bronce arsenical anterior al bronce de estaño.
10. **"La lluvia roja"** (prodigio). *Detonante:* viento del sur con un desierto vecino en el mapa del mundo. *Desenlace:* según quién la lea: el sacerdote la vuelve presagio (baja la legitimidad del líder), el escriba anota la tierra roja en el agua y la explica; queda como mito con su origen real al lado. Real: la lluvia de sangre, con polvo del desierto.

**Era del Hierro y los Reinos**

11. **"El nudo de ratas"** (prodigio con aviso). *Detonante:* granero grande, años sin limpiarlo y densidad alta. *Lugar:* el granero. *Persona:* el guardián del granero. *Objeto:* un nudo de ratas con las colas enredadas. *Desenlace:* se lee como señal; el jugador puede ordenar vaciar y limpiar el granero (cuesta) o no. Si no, sube el riesgo de una epidemia que ya era real. Real: los "reyes de ratas" y la relación entre ratas, graneros y pestes.

**Era de los Gremios**

12. **"El molino que estalló sin fuego"** (raro, accidental). *Detonante:* molino de muelas, harina seca en suspensión y una lámpara. *Decisión antigua:* el gremio votó ahorrar en la ventilación (gancho). *Lugar:* el molino. *Desenlace:* explosión, heridos, molino destruido; la carta cita la votación. Abre una línea de indagación ("el polvo arde") y una ley del gremio. Real: las explosiones de polvo de harina en molinos.

**Era de la Pólvora y la Imprenta**

13. **"Rayo en el polvorín"** (rarísimo). *Detonante:* tormenta seca y un polvorín en un lugar alto, sin el saber de la vara que llama al rayo. *Decisión antigua:* quién eligió el lugar del polvorín. *Desenlace:* explosión con muertos con causa, un barrio dañado y un saber nuevo pedido por todos. Real: la explosión de Brescia de 1769.

**Era del Vapor**

14. **"La veta que no se apaga"** (rarísimo, cadena larga). *Detonante:* una mina de carbón cerrada sin sellar (gancho de décadas) y un fuego en el vertedero encima. *Desenlace:* la veta arde bajo el barrio durante décadas: humo que sale de las grietas, suelo caliente, vecinos que se van uno a uno; cada pocos años la crónica lo recuerda. Real: los incendios de vetas de carbón, como Centralia.
15. **"El canario calló"** (raro, peligro con aviso). *Detonante:* gas en la galería de hulla y lámparas de llama. *Objeto:* el pájaro de la mina, si el saber existe. *Desenlace:* si el pájaro avisó y alguien lo vio, se evacúa; si no, explosión y después aire muerto en las galerías. Real: el grisú y el aire de después de la explosión; la catástrofe de Courrières, 1906.

**Era del Rayo**

16. **"La noche de las auroras"** (prodigio, una vez por mundo). *Detonante:* ciclo solar alto (un número del mundo) y líneas de telégrafo. *Desenlace:* auroras visibles en latitudes raras, chispas en los hilos, mensajes que pasan sin baterías; un operador hábil lo usa, uno asustado lo vuelve mito. Real: el evento Carrington de 1859.

### Cómo escala el contenido sin escribir miles de plantillas

- **Piezas, no plantillas.** Se escriben piezas (detonantes, lugares, papeles de persona, objetos, desenlaces) con requisitos y etiquetas; el motor arma solo las combinaciones que calzan. Un detonante nuevo con tres desenlaces suma decenas de sucesos posibles.
- **Gramáticas para el texto.** Cada pieza trae sus frases con huecos (nombre, material, lugar, estación, relación), como Tracery y las gramáticas de la crónica; la variante se elige con `hashString`, nunca con el azar de la simulación. Los límites de texto de la carta (título 32, texto 230, causa 120) se comprueban en la prueba.
- **Pruebas automáticas de coherencia.** (1) Una prueba enumera todas las combinaciones válidas del catálogo y verifica que cada una tenga texto, causa y desenlace dentro de los límites, sin variables sueltas ni contradicciones de etiquetas (agua sin cuenca, carbón sin hulla, niño sin edad de niño). (2) Al disparar, cada cláusula del "¿Por qué?" se vuelve a evaluar contra el estado: si alguna es falsa, la prueba falla. (3) Una prueba de frecuencia corre 200 semillas por 30 años y verifica que cada grado de rareza caiga en su banda. (4) La red de seguridad de siempre: ningún suceso raro mata en los días de la red.
- **Cuánto contenido.** Para la Piedra Viva y el Asentamiento: unos 30 detonantes, 25 papeles de persona y 60 desenlaces, más de mil combinaciones posibles, de las que una partida ve unas 40 a 80 por siglo. Cada era suma de 10 a 20 detonantes propios.

### Cómo se mide que cada partida sea distinta

Una prueba (`testing/huella`) juega **100 semillas** con la estrategia de las pruebas largas (30 años; 20 semillas a 100 años en las lentas) y saca la **huella** de cada crónica: el conjunto de firmas de sus hechos de importancia 2 y 3 (sucesos raros, cartas notables, muertes con causa, hallazgos, eras). Mide:

| Medida | Meta |
| --- | --- |
| Parecido medio entre dos semillas (Jaccard ponderado de sus huellas) | ≤ 0,25 (como referencia, las cartas comunes dan 0,37 en 10 semillas de 60 días) |
| Semillas con al menos 3 sucesos raros que ninguna otra semilla tuvo | ≥ 50 % |
| Suceso raro que sale en más semillas | ≤ 15 % de las semillas |
| Sucesos raros por siglo en una colonia | 40 a 80 en total; rarísimos 2 a 6; prodigios 0 a 2 |
| Repeticiones de una firma rara en la misma partida | 0 (salvo peligros físicos, que citan al anterior) |
| Cláusulas falsas en el "¿Por qué?" | 0 |

La misma semilla con las mismas decisiones sigue dando la misma historia: la suerte es la semilla.

### Qué cuesta en el teléfono

Un sistema diario en 24 tajadas, como la vida y el saber: cada tajada mira unos pocos detonantes. La exposición sale de métricas que el director ya calcula y de contadores que suben en O(1) cuando pasa algo (casilla cavada en tal material, lote guardado). Elegir persona usa `hayActores` (corta en el primer candidato) y solo arma la lista completa cuando el suceso sale. El texto se arma solo al mostrar la carta. Estado guardado en su bloque `rarezas`: cupo, firmas vistas (enteros), hasta 64 ganchos y las peculiaridades del lugar; menos de 4 KB. Meta: menos de 5 µs por tick en promedio y ningún tick por encima de 1 ms con 500 N0 y 10 000 N1, medido en `bench.html`.

### En qué era y fase entra

- **Fase 6 (cerrada):** los sucesos raros se anotan como `HechoTipo.Otro` con `s = "rareza:<firma>"` y `n` = sello de suerte (convención vigente; ver "La crónica").
- **Fase 6d, nueva: Sucesos raros** (después de cerrar la 6; puede ir en paralelo con la 6b y la 6c, porque toca módulos distintos: eventos y crónica, no agua ni mapa). El motor (piezas, riesgo por exposición, presupuesto, firmas, ganchos, flujo `rarezas`), la carta con "¿Por qué?", rareza y sello de suerte, el hecho en la crónica y el relato en la tradición, las peculiaridades del lugar en el mundo generado y como rumor al elegir lugar, el catálogo de la Piedra Viva y el Asentamiento (unos 30 detonantes) y la prueba de la huella. **Tramo 1 hecho** (16 detonantes, 39 desenlaces, señal antes del daño; medido en 8 partidas: parecido 0,09). **Tramo 2 del catálogo hecho** (19-12-2026: 15 detonantes más, 46 desenlaces, en `src/content/rarezas2.ts`; ver la decisión "Pruebas lentas: frío de los mayores y huella de los sucesos raros"). **Pendiente:** la página "Rarezas de esta colonia", los rumores del lugar, chispas de saber desde los sucesos y las piezas de agua, huertos, comercio y elaboración. *Lista cuando:* en 100 semillas el parecido medio de las huellas es ≤ 0,25, la mitad de las semillas tiene al menos 3 sucesos raros propios, ninguna cláusula del "¿Por qué?" es falsa y el costo en el teléfono está dentro de la meta.
- **Fase 6b (agua):** suma detonantes de agua (crecida rara, charca que se seca de golpe, hundimiento por acequia). Pendiente: la 6b se cerró sin ellos; la crecida grande queda para el siguiente tramo de la 6d.
- **Fase 6f (huertos), tramo 3:** la saltona, "El año sin pájaros" y "El rastrojo que se escapó".
- **Fase 6g y 7c:** las piezas de la elaboración ("La hornada que cantó") y del comercio ("Sal con arena"), con objetos reales.
- **Fase 7b (varias ciudades):** una ciudad dormida no tiene sucesos raros por pieza; si su resumen cumple un detonante, llega como noticia con el retraso del mensajero (hecho en la 7b tramo 2: fiera, derrumbe y crecida, en `src/core/ciudades`; se cuenta en su mapa al despertar).
- **Fase 7 (sociedad):** la familia social completa (pleitos, herencias, modas, ideas compartidas, falsos herederos) y ganchos de leyes y propiedad.
- **Fase 8 (historia previa y director):** ganchos que vienen de la historia previa (ruinas, objetos, rencores) y peculiaridades del mundo que nacen de lo que pasó antes; el director y los sucesos raros comparten la separación entre golpes.
- **Fase 9 (guerra):** sucesos raros de guerra (un desertor que vuelve, un ejército que se pierde en la nieve).
- **Fases 10 y 11:** el catálogo de cada era (Bronce a Estrellas Profundas), con los ejemplos de arriba como punto de partida.

### Lo primero que se puede implementar

*Estado: el 2 está hecho (con 16 detonantes en vez de seis); el 1, la prueba de las 100 semillas, sigue pendiente.*

1. **La prueba de la huella**, antes que el motor: mide hoy cuán distintas son 100 semillas y deja la línea base.
2. **El motor mínimo** en `src/core/events/rarezas/` con datos en `src/content/rarezas.ts`: riesgo por exposición, presupuesto, firmas y el sello de suerte, con **seis sucesos** de la Piedra Viva que usan solo lo que ya existe (la madera que brilla, el invierno que tronó, el ciervo que se quedó, lo que trajo el niño de la caverna, el gas en la veta, la piedra que atrae el hierro). Cambia de verdad lo que pasa en una partida larga y no depende del agua, la sociedad ni la historia previa.

## El lugar aprieta

*Cimientos 9, 16 y 18; fase 4 (cerrada), con el agua de la 6b y los huertos de la 6f encima.* Detalle en `docs/decisiones.md`: "Fase 4: el mundo", "Fase 4: mapa local según el lugar" y "El lugar aprieta" (18 de diciembre de 2026).

**La idea:** elegir dónde fundar ya es la primera gran decisión. El mundo (40 × 56 celdas, por capas como Dwarf Fortress) decide bioma, roca, agua, frío, cavernas, fauna y vecinos; el mapa local los vuelve casillas que cuestan distinto; y tres reglas que se ven sin números hacen que un lugar difícil se juegue distinto:

1. **Agua → huertos.** Un bancal lejos del agua crece al ritmo que le permite la humedad del lugar; junto a una cuenca, una acequia o un pozo, entero. Desde la 6f esto es la condición "agua" de la ley del mínimo, con su % real en la tarjeta (`secoPct`, `lejosTexto`), y el riego a mano o la barba de roca la suben.
2. **Calor y humedad → lo crudo se pudre.** Cada día se pierde un poco de la comida cruda según el calor y la humedad; el frío conserva. Es el techo de la comida. Ahumadero, vasijas y estantes de la despensa son la respuesta (y se ven).
3. **Peligro → fieras de todo el año** hasta el cupo del lugar.

**Lo que se ve antes:** la tarjeta de elegir lugar resume seis aspectos (🍄 comida, 🪨 piedra, ⛏️ mineral, 💧 agua, ❄️ frío, ⚔️ peligro) con a lo sumo tres ventajas y tres riesgos, y propone tres lugares ("Lugar tranquilo", "Riqueza en la roca", "Desafío"). La tarjeta usa los mismos umbrales que la simulación: lo que promete, pasa.

**Ganchos:** el agua de la 6b (cuencas que se secan en el verano seco), los huertos vivos de la 6f (cultivo que mejor crece aquí, barba en lugares secos), el comercio (escasez por región, cimiento 22), las peculiaridades del lugar de los sucesos raros (rumores al elegir: pendiente) y la fundación de ciudades hijas de la 7b, que usa la misma tarjeta.

**Cómo se mide:** `mapa-local.slow.test.ts` y `lugar-aprieta.test.ts`: la estrategia simple sufre exactamente en los lugares que la tarjeta marca duros y la adaptada vive en todos.

## RNG con semilla y determinismo

La misma semilla y las mismas decisiones del jugador deben producir exactamente la misma historia, en cualquier teléfono; eso permite compartir mundos, repetir partidas y encontrar errores.

*Cimiento 6; hecho desde la fase 1. Regla que se sumó en la fase 6: lo que se rearma perezoso y tiene efectos se pone al día en `sim.settleHooks`, nunca al leerlo, para que mirar la partida no la cambie.*

- **Un generador propio, nunca el azar del navegador.** xoshiro128\*\* implementado en `src/core/rng.ts` (hecho en la fase 1), en vez de `Math.random()`, que no se puede sembrar y está prohibido en `src/core`.
- **Flujos separados.** Cada subsistema (terreno, historia previa, eventos, nacimientos, cada enano) tiene su propio flujo de azar, derivado de la semilla y de un identificador estable. Así, agregar un sistema nuevo no cambia el mundo que generaba una semilla antigua.
- **Matemática predecible.** En la simulación, preferir enteros o punto fijo y evitar funciones como seno o potencias del motor, que pueden variar entre navegadores. Factorio, que depende de una simulación idéntica en cada máquina, advierte que cualquier comportamiento impredecible que se cuele termina en partidas que divergen ([Factorio](https://factorio.com/blog/post/fff-76)).
- **Orden fijo.** Los enanos y eventos se procesan siempre en el mismo orden (por id), nunca según el orden de un objeto o de la llegada de una promesa.
- **Guardado = semilla + estado + registro de decisiones.** Con el registro se puede reproducir una partida entera, útil para depurar y para “ver la historia de nuevo”.
- **Semillas compartibles.** Un código corto que otro jugador ingresa para jugar el mismo mundo.
- **Pruebas automáticas.** Una prueba genera un mundo con una semilla fija, avanza N años y compara el resultado con uno guardado; si cambia sin querer, la prueba falla.

## Dificultad y fracaso

Llegar a la última era debe ser raro: la meta es que la mayoría de las historias se estanquen, retrocedan o caigan en algún punto, y que eso sea interesante en vez de frustrante.

*Cimientos 18, 16 y 8.*

Qué hace difícil avanzar:

- **Coste de mantener la complejidad.** Cada era suma cargas permanentes (energía, administración, maestros, materiales). Si el excedente no alcanza, la sociedad empieza a perder complejidad.
- **Condiciones simultáneas.** Pasar de era exige sostener cinco medidores a la vez durante años, no picar uno.
- **Resistencia interna.** Las facciones que pierden con el cambio se oponen, y sus crisis nacen de la propia historia.
- **Saber frágil.** Una plaga, un incendio o una guerra pueden borrar décadas de descubrimientos.
- **Un mundo que no espera.** Otros pueblos también avanzan, comercian, conquistan y caen.

Qué hace que fracasar valga la pena:

- **El colapso es un capítulo.** Una Edad Oscura sigue siendo jugable: menos población, ruinas de tu propio pasado, saber por redescubrir.
- **Legado.** Si la civilización cae del todo, la siguiente partida puede empezar en el mismo mundo, siglos después, entre las ruinas de la anterior (ver preguntas).
- **Avisos claros.** El jugador ve los medidores, las cargas y las tensiones antes de que estallen, con explicaciones en texto (“los mineros culpan al consejo por el derrumbe”).

Niveles de dificultad propuestos: velocidad del coste de complejidad, ritmo del director de eventos (calmo, clásico, caótico, inspirado en los narradores de RimWorld) y si el saber se puede perder del todo o queda “semi-recordado”. *Estado (22 de diciembre de 2026): hecho en la fase 8 ("Fase 8: mundo exterior y director", regla 7): calmo, clásico y caótico se eligen al crear la partida; calmo deja lo olvidado semi-recordado. Falta la velocidad del costo de complejidad de las eras.*

## Qué es viable en un celular

*Cimientos 5, 6, 7 y 11.* Todo lo anterior cabe en una web app para celular si se cuidan tres cosas: cuánto se simula en detalle, dónde corre la simulación y cómo se muestra la información.

| Tema | Decisión propuesta |
| --- | --- |
| Dónde corre | La simulación en un Web Worker, separada de la pantalla, para que la interfaz no se trabe |
| Escala | 500 colonos en detalle (N0) más 10 000 resumidos (N1) en la ciudad que se mira (decisión "Escala", medida en el teléfono de David); mundo de 40 × 56 celdas con unos 10 clanes N2 (fase 4; la primera versión decía 65 × 65 regiones, el tamaño "pequeño" de Dwarf Fortress); el resto, nombrados y poblaciones |
| Mapa local | Hoy 128 × 128 × 10 (tras la 6c, tramos 1 y 2, los caminos van por páginas y ya no pesan por casilla: unos 4 MB pedidos al armar). Crece con las eras hasta 384 × 384 × 64 guardado por bloques de 16 × 16 × 1 que duermen: lo que nadie tocó no ocupa memoria ni guardado, los caminos usan una ventana fija y el dibujo va por mosaicos de la pantalla. Meta: 20 MB típicos y 56 como mucho en la última era, el mismo costo por tick y 60 fps (ver "Varias ciudades y mapas grandes") |
| Varias ciudades | Se mira una ciudad a la vez, simulada entera; las demás (hasta 12) duermen como resúmenes de unos 3 KB que avanzan una vez por día y despiertan en menos de 300 ms. A diferencia de RimWorld, que simula todos sus mapas abiertos, el costo no crece con la cantidad de ciudades |
| Historia previa | Entre 200 y 1000 años, con meta de menos de un minuto de generación y una pantalla que muestre la crónica mientras se escribe |
| App cerrada | Una web app no puede simular mientras está cerrada: el navegador detiene su código en segundo plano y la sincronización periódica puede no ocurrir nunca ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_Web_Apps/Guides/Offline_and_background_operation)). Decidido ("¿Avanzar la colonia mientras la app está cerrada?", 18 de diciembre de 2026): la partida se pausa y se guarda al cerrar y **no avanza tiempo ausente**; al abrir, en pausa, el "Resumen al volver" cuenta lo último. Queda por evaluar un avance seguro y opcional (solo cosechas, sin peligros) |
| Guardado | IndexedDB, guardado automático frecuente y exportación de partida a archivo. Con mapas grandes y varias ciudades, guardado por partes: solo los bloques tocados y, en cada autoguardado, solo los que cambiaron (meta: menos de 150 KB por autoguardado) |
| Contenido | Descubrimientos, eventos, culturas, gramáticas y materiales como datos separados del motor, en módulos de TypeScript de `src/content/` (no JSON: así los revisa el compilador y `content.test.ts`), para crecer sin reescribir |
| Interfaz | Mapa por niveles de profundidad con gestos; listas y fichas de enanos; crónica tipo línea de tiempo; notificaciones que se pueden filtrar |
| Batería | Pausa automática al salir, velocidad de simulación limitada y menos detalle cuando la pantalla está en segundo plano |

La regla de diseño: cada sistema nuevo debe mostrar su estado en una pantalla de celular. Si no se puede explicar en una ficha o una notificación, se simplifica.

### Vista 3D (2026-12-23, tramo 2: motor e integración)

*Decisión "2026-12-23 · Vista 3D en el juego" en `docs/decisiones.md`. Ficha de vista (cimiento 19) del mapa en 3D; los modelos de cada cosa tienen su ficha aparte (rama `tres-modelos`).*

- **Qué se ve.** La misma colonia, en una maqueta de bloques low-poly sin texturas (color por material, sombra en las esquinas). El nivel elegido en la barra de niveles es el **corte**: lo de arriba se oculta, lo macizo cortado se ve en gris apagado y lo excavado resalta; debajo se ven los niveles que la calidad deja (todos en la alta, 2 en la baja, 1 en la mínima). Colonos, animales y hogueras se mueven entre fotos; el día y la noche cambian el cielo y el sol, y bajo tierra la maqueta se ve con luz.
- **La cámara la maneja el jugador (2026-12-23).** Nada la mueve ni la gira sola: ni la prueba de calidad, ni elegir a un colono, ni un aviso, ni el cambio de calidad; al soltar se queda donde está (sin inercia). Solo un pedido explícito ("Ver", "ir a", "Su lugar", elegir a alguien de una lista) lleva el centro allí en ¼ de segundo, sin cambiar giro, inclinación ni distancia; cambiar de nivel sube o baja el centro con el corte, con el mismo ángulo. El ángulo tiene tres partes: **giro** (vuelta entera), **inclinación** de 25° (rasante) a 85° (casi desde arriba) y **distancia** (6 a 160 casillas). Por defecto: mirando al norte como el 2D, 58° y 34 casillas. El ángulo elegido se recuerda en el teléfono o el PC (el último y el de cada partida, las 12 últimas). Límites: el centro no sale del mapa y la cámara queda siempre al menos 2,5 casillas sobre el nivel del corte (lo de arriba del corte no se dibuja), así que nunca atraviesa la roca; el corte por niveles funciona igual con cualquier ángulo.
- **Cómo se maneja en PC.** Ratón: izquierdo o rueda (botón del medio) arrastran = mover; **derecho arrastrar = girar (horizontal) e inclinar (vertical: hacia abajo, más desde arriba)**; rueda = acercar; clic en una casilla abre su tarjeta (la misma del 2D) y en un colono su ficha. Teclado: WASD o flechas mueven, Q/E giran, **Z/X o T/G inclinan** (Z y T hacia la vista desde arriba, X y G hacia rasante), **+ / − acercan y alejan, Inicio restaura la vista**, R/F o RePág/AvPág (y Mayús + rueda) suben y bajan de nivel. Con una herramienta (Excavar, Escalera, Huerto, Muro…), arrastrar con el izquierdo marca el rectángulo sobre el nivel del corte, como el dedo en el 2D; las de un toque (hoguera, chimenea, cisterna) se ponen con un clic.
- **Cómo se maneja en el celular.** Con **Elegir**, un dedo mueve; con una herramienta, un dedo marca el rectángulo (un segundo dedo lo cancela y los dos pasan a mover la vista). Dos dedos: pellizcar acerca, girarlos gira la vista, **arrastrarlos juntos hacia arriba inclina hacia rasante y hacia abajo hacia la vista desde arriba** (como los mapas del teléfono). Tocar abre la tarjeta o la ficha. Botones **⟲ ⌂ ⟳** (44 px, encima de la barra de niveles, sin taparla): girar 90° a cada lado (la vista queda recta) y restaurar la vista; en PC también están, con Q, Inicio y E en su rótulo. La barra de niveles (▲ ▼) de siempre elige el corte. Los paneles, cartas, Pendientes, tarjetas y la barra de abajo son los mismos del 2D (objetivos ≥ 44 px). La pista de bienvenida dice: "Esta es tu colonia. Arrastra para moverte y pellizca para acercar. Gira e inclina con dos dedos o el clic derecho."
- **Calidades y "si alcanza".** Al abrir la partida, 8 s de prueba midiendo los cuadros de la vista que el jugador tiene, sin mover la cámara (si la pestaña está oculta y no se dibujó, no decide y vuelve a medir a los 20 s): en PC empieza por la **3D alta** (resolución entera, antialias, sombras cerca de la vista, 8 luces), en el celular por la **3D baja** (media resolución, sin sombras, 2 luces). Si no alcanza (cuadro p95 > 33 ms, más de 150 MB de GPU o menos de 4 GB de memoria) baja a la **3D mínima** (0,4 de resolución, un nivel debajo, agua opaca, colonos sin barba ni gorro); con menos de 20 fps en la mínima, sin WebGL2 o con dos pérdidas del contexto, queda el **2D** de siempre, congelado como respaldo. A los 5 minutos se mide otra vez (solo puede bajar). Lo decidido y su causa quedan en el registro de diagnóstico (tema "vista").
- **El ajuste.** Menú → Sonido y avisos → **Vista: Auto / 3D alta / 3D baja / 2D** (debajo dice qué quedó y por qué). Se guarda en el teléfono.
- **Qué falta (tramos 2b y 3).** Los modelos de todo lo que dibuja el 2D (marcas, agua y sus obras, bancales, objetos del saber, obras solas, piezas, ropa, señales…) llegan con la rama de modelos; mientras, el 3D muestra el terreno (con las marcas como tinte), colonos, animales y hogueras. Designar con atajos, información al pasar el ratón y paneles como columna en PC son del tramo 3.

## Agua, viento y energía

Pedido de David (18 de diciembre de 2026): que el agua, la pesca, el viento y la energía sean mecánicas de verdad, con riego, pozos, molinos, norias y lo que de ahí salga. Cuando se escribió, el agua era una casilla quieta: las charcas y bolsas solo hacían rendir a un huerto a 3 casillas, no se gastaban, no se bebían y no fluían. *Estado (19 de diciembre de 2026): la 6b está hecha en dos partes (cuencas con nivel, sequía, sed ligera, pesca y arpón; filtraciones con aviso, nasa, pozo, acequia, crecida y limo). Humo y chimenea, viento del lugar, cisterna, desagüe y acequias entre niveles quedaron hechos en la 6b-3 (19 de diciembre de 2026). Cimientos 10, 9, 16 y 19.* La decisión completa, con lo que hacen otros juegos, está en `docs/decisiones.md` ("Agua, viento y energía", 2026-12-18).

### La idea en una frase

El agua no se simula casilla por casilla: se simula por **cuencas**. Una cuenca es un cuerpo de agua entero (una charca, un tramo de río, una bolsa, el acuífero de un nivel, las charcas de una caverna) con **un solo número de nivel**, que sube con la lluvia y la crecida y baja con la sequía, la evaporación, lo que se bebe y lo que se riega. Lo mismo para el aire (el humo se guarda por región de túneles, no por casilla) y para la fuerza (las ruedas y los molinos forman **redes** que se calculan solo cuando se construye algo). Es la forma de tener los dilemas de Dwarf Fortress, Timberborn y RimWorld sin pagar su simulación en un teléfono con 500 enanos en detalle y 10 000 en cuadrilla.

### Qué funciona y qué frustra en otros juegos

| Juego | Qué hace | Qué funciona | Qué frustra o no cabe en el celular |
| --- | --- | --- | --- |
| Dwarf Fortress | Agua por casilla con profundidad 0 a 7 por nivel: se camina hasta 3, desde 4 los enanos cancelan trabajos y en 7 se ahogan. La presión no es del cuerpo de agua: la ejercen solo las fuentes de río, las bombas y el agua que cae sobre agua, y empuja hasta el nivel donde se ejerce (los lagos y el mar no). El agua de río, mar y acuífero es infinita; las charcas turbias se rellenan con la lluvia; en climas ardientes el agua se evapora; la de la superficie se hiela y la de bajo tierra no; el agua estancada o con barro da mal pensamiento. Pozo sobre agua de 3/7 a cualquier profundidad: cada 10 usos saca 1/7, así que se seca si nada lo repone. Acuífero: avisa "piedra húmeda" antes de romperlo; el ligero (19 de cada 20) gotea unos 4/7 por mes a cada casilla vecina y se cruza tapando; el pesado frena la excavación. Riego: mojar la roca una vez deja barro y el huerto sirve para siempre (la tierra no lo necesita). Fuerza: rueda +100 −10 sobre agua que corre de 4/7; molino de viento 40, 20 o 0 según el viento del mapa (la latitud), solo al aire libre y no si hiela; eje −1 por casilla, engranaje −5, muela −10, bomba −10. Sed: beber cada unas 3 semanas, prefieren alcohol, los heridos reciben agua. Pesca: la sobrepesca vacía una zona hasta el cambio de estación y, con el tiempo, para siempre | El agua manda dónde se vive y cuenta historias (la fortaleza inundada es casi un rito de iniciación); el pozo que se seca y el agua de mala calidad dan decisiones chicas con peso | La presión que llega por un canal o un río, que el jugador no ve venir; el acuífero pesado que frena todo; tapar el acuífero ligero casilla por casilla es tedioso; el agua y la magma que corren están entre lo que más frena el juego; ejes y engranajes casilla por casilla son pura microgestión |
| RimWorld | Sin sed ni agua para beber. Energía por red de cables: los aparatos se enchufan a 6 casillas de un cable; si falta energía, se apagan aparatos (no van más lentos). Molino de viento proporcional al viento del clima (2300 W a viento normal, hasta 3450), con una franja libre de 7 × 18 donde cada árbol, techo o edificio le quita 20 %; rueda de agua 1100 W constante, solo en agua que corre (río o arroyo, no el mar), se para si el río se hiela y baja a 30 % si su zona se pisa con otra rueda; geotermia 3600 W constante solo sobre un géiser de vapor; baterías de 600 Wd que guardan la mitad de lo que entra y pierden 5 Wd por día. Cortocircuitos: un cable común puede fallar al azar (no más de uno cada 8 días) y los aparatos sin techo fallan con lluvia; se evitan con cables ocultos o a prueba de agua y con techo, pero cuando pasan descargan todas las baterías de la red en una explosión que crece con lo guardado. La llamarada solar apaga los aparatos de medio día. Pesca (Odyssey): todos los peces de un cuerpo de agua comparten una población que se repone 2,5 % del máximo por día; cuántos peces hay depende del tamaño del agua (con menos de 75 casillas no hay); cada pesca saca un lote de ×1 a ×6 según cuántos queden (tope a 300) | Cada fuente tiene un carácter (variable, estable pero atada al lugar, cara); el lugar decide qué energía conviene; la pesca se agota de a poco (lotes más chicos) y se repone | El cortocircuito se puede prevenir, pero castiga en proporción a lo guardado y obliga a partir la red y a esconder cables: trámite de PC; sin agua para beber, el desierto no aprieta por sed |
| Oxygen Not Included | Gases y líquidos con masa por casilla; tuberías, puentes y bombas; cables que se dañan si se sobrecargan; turbinas de vapor | El aire como recurso que se ve (capas de gases) es una idea fuerte bajo tierra | Su gracia es la ingeniería de tuberías: en una pantalla de 384 px y con el pulgar no se puede; el final de partida es lento incluso en PC |
| Timberborn | Agua en 3D que fluye; sequías que cortan los manantiales y cada vez duran más; evaporación; presas que guardan agua; ruedas que dan fuerza mientras haya corriente y baterías de gravedad | **El mejor modelo de la sequía**: el jugador ve el agua bajar y prepara presas y depósitos antes | La simulación de fluidos tiene rarezas (oleadas, agua que sube por una presa) y pide mucho cálculo |
| Songs of Syx | Riego por canales al lado de las granjas; las bombas no llevan agua, suben la "presión" de toda la red de canales hasta un alcance | Riego como **red con un número**, no como agua que corre: barato y legible | Que el canal suba la fertilidad o no cambia entre versiones y confunde |
| Factorio (solo energía) | Si falta energía, todas las máquinas de la red van más lentas en proporción; acumuladores de reserva; una barra de satisfacción | Falla gradual y visible, sin sorpresas | — |

Lo que se aprende: el agua hace historias cuando **cambia de nivel** (sequía, crecida, inundación) y cuando **manda dónde se vive**; frustra cuando se pierde una partida por algo que no se vio venir (Dwarf Fortress avisa "piedra húmeda" antes del acuífero, pero no avisa del río o de la presión que entra por un canal) y cuando hay que dibujar tuberías. La energía hace historias cuando **el lugar decide la fuente** y cuando faltar duele de a poco; frustra el fallo al azar sin causa.

### Las reglas

1. **Cuencas con nivel.** El mapa local guarda a qué cuenca pertenece cada casilla de agua (se recalcula solo alrededor de una casilla que cambia). Cada cuenca tiene nivel 0 a 100 %, capacidad, de dónde le llega agua (lluvia del lugar por estación, río que entra, acuífero que rezuma) y cuántos peces tiene. Una vez por día: entra la lluvia o el caudal, sale la evaporación (más con calor y en verano seco), sale lo que se bebió y lo que se regó. Se dibuja en tres estados que se ven sin números: **llena, baja y seca** (la orilla se vuelve barro, luego tierra). Una charca de la superficie del desierto se seca en el verano seco y se rellena con la lluvia; el río y el acuífero son fuentes que no se agotan con el uso (como el agua de fuente de Dwarf Fortress): el río baja de caudal en la sequía pero no se seca, y el acuífero nunca baja. En las estaciones heladas el agua de la superficie se hiela (no se bebe ni se pesca ahí, como en DF y como la rueda de RimWorld que se para con el río helado); la de bajo tierra no. La regla de "agua a 3 casillas" de los huertos sigue igual, pero ahora cuenta solo el agua que no está seca: la sequía que ya avisa el clima se ve en el mapa.
2. **Beber (sed ligera).** No hay una barra más que vigilar: un enano bebe solo al pasar cerca de agua o de un pozo, y la sed solo aparece si en su camino no hay agua alcanzable en un día de marcha. Entonces la sed hace lo que hace el hambre: pensamiento malo, viaje a beber, y si no hay, muerte con causa. Los heridos sanan mejor junto al agua (como en DF, donde solo beben agua). En la selva o el bosque no cambia nada; en el desierto y en una galería honda lejos de la charca, decide dónde se duerme y dónde se pone la hoguera. Los N1 de una cuadrilla beben de la cuenca más cercana a su zona, sin caminar.
3. **Pozo.** Se toca una casilla del suelo y, si hay agua (cuenca o acuífero) bajo ella en los niveles de abajo, la carta dice "Aquí hay agua a 2 niveles: pozo de 2 días de trabajo". El pozo es un punto de beber y una fuente de agua para un huerto pegado, sin camino hasta la charca. Vacía su cuenca como cualquiera (en DF, cada 10 usos sacan 1/7 de la casilla de abajo): dos pozos sobre la misma bolsa la secan el doble de rápido; sobre el acuífero o el río no se seca nunca.
4. **Acequia trazada.** Con el saber "Acequia de piedra" (ya existe en el Asentamiento) el jugador **arrastra el dedo** desde una cuenca: cada casilla trazada se vuelve canal, parte de esa cuenca, y lleva el "agua cerca" a los huertos de su lado. Regla sin presión: el agua solo va por el mismo nivel o hacia abajo (un salto de un nivel). Cada huerto regado gasta un poco de la cuenca por día, así que regar mucho de una charca chica la seca en verano: la decisión es **cuánto regar de cada cuenca**. Hoy la acequia es un multiplicador abstracto; pasa a ser lo que el jugador dibuja. Nota: en Dwarf Fortress regar es mojar la roca una sola vez para dejar barro; aquí el riego gasta agua todos los días a propósito, para que la sequía pese sobre los huertos regados.
5. **Pesca.** Tocar la orilla de una cuenca con peces y elegir "Pescar aquí" marca un puesto (como una zona de RimWorld, pero de una casilla). Cada cuenca tiene su cuenta de peces, con un **máximo según su tamaño**: una charca chica no tiene peces (en RimWorld, menos de 75 casillas de agua no tienen; en nuestro mapa de 128 × 128 el umbral será menor y se ajusta al implementar), el río y las charcas grandes de las cavernas tienen más. Se repone el 2,5 % del máximo por día (como RimWorld; menos si la cuenca está baja, nada si está seca o helada). **Lo que trae cada viaje depende de cuántos peces quedan** (RimWorld: de ×1 a ×6): con la cuenca llena el viaje rinde, con pocos peces rinde poco, así que la sobrepesca se nota antes de vaciarla. Se lee con palabras: "muchos peces", "pocos", "casi ninguno". Pescar cuenta como recolección (oficio y gusto propios después), da comida que **se pudre rápido** (más que los hongos), así que se ahúma o se seca con el saber de "Humo que guarda". Las cavernas tienen peces ciegos todo el año; el río, en todas las estaciones salvo la helada. El jugador decide **cuánto sacar**: un tope por puesto ("dejar la mitad") como el de RimWorld. Una cuenca vaciada del todo tarda en volver, pero vuelve (en DF a veces queda vacía para siempre: aquí no, para que no castigue sin aviso).
6. **Crecida y vega.** El río del mapa local tiene una vega (casillas bajas a sus lados, marcadas al generar el mapa). En la estación de lluvias, con aviso de unos días ("El río viene crecido: las casillas de la vega se cubrirán en 3 días"), la vega se cubre y luego se retira dejando **limo**: un huerto de la vega rinde de más el año siguiente, pero lo que quede allí se moja o se pierde. Riesgo y premio que el jugador elige al plantar.
7. **Filtraciones con aviso, no inundaciones sorpresa.** Picar una casilla pegada a una cuenca más alta o al acuífero ya no inunda en silencio: la orden de excavar muestra una gota de aviso y la tarjeta dice "Detrás hay agua: si se pica, la galería se anega" y pide confirmar. Si se pica igual (o lo hace un derrumbe o una crecida), el agua llena la región de túneles de abajo hacia arriba, **unas casillas por hora**, hasta que la cuenca baja a su nivel o la galería se llena: los enanos huyen con el sistema de huida, sale una carta con "¿Por qué?" y la salida (cerrar con muro, cavar un desagüe a una caverna de abajo, esperar a que baje). Nada de presión por casilla: el volumen es el de la cuenca y se reparte en la región. El **acuífero** es distinto, como el ligero de DF: no se vacía nunca, pero gotea despacio (unas casillas por día, no por hora) en la galería abierta a su lado y por debajo; se tapa con un muro o se le cava un desagüe, y la tarjeta lo dice. Dwarf Fortress ya avisa "piedra húmeda" antes de romper un acuífero; aquí el mismo aviso vale para toda agua.
8. **Humo y tiro.** Cada región de túneles cerrada lleva una cuenta de humo: las hogueras, el ahumadero y después los hornos y la fundición suman; las aberturas a la superficie (escaleras al nivel 0 y **chimeneas**) restan, más con viento. Con humo alto: pensamiento malo ("respira humo"), tos, y en las eras de la fundición, desmayos. La respuesta es dibujar una chimenea: una columna de casillas excavadas hasta la superficie. Es una regla que se ve (el humo se dibuja como velo gris en la región) y que hace que bajo tierra la planta de la colonia importe.
9. **Viento.** Cada lugar tiene un nivel de viento 0 a 3, como el agua (`windLevel`, de la altura, el bioma y la costa), que la tarjeta de elegir lugar muestra con su ícono. El viento del día varía con la estación (un número del flujo de azar del clima). Sirve para el tiro de las chimeneas desde el principio y para los molinos de viento después.
10. **Fuerza: redes, no ejes.** Desde la Era del Hierro aparece la fuerza mecánica. Una fuente (noria de tiro, rueda hidráulica, molino de viento) mueve las máquinas que están **en su mismo taller** o unidas con una línea de ejes dibujada de una vez con el dedo (sin engranajes ni casillas que cuidar). Una red suma lo que dan sus fuentes y lo que piden sus máquinas una vez por hora; si falta, **todas van más lentas en proporción** (como Factorio), con una sola barra: "Fuerza 70/100: la rueda va floja, el río está bajo". La rueda depende del nivel de su cuenca (la sequía la frena), el molino de viento del viento del día, la noria de un animal del corral. Dos ruedas en el mismo tramo de río se quitan agua (como las zonas que se pisan en RimWorld): la tarjeta lo dice antes de construir. El molino de viento solo va al aire libre y no gira helado (DF). Nunca se rompe nada al azar: si algo falla, tiene causa (crecida que se lleva la rueda, tormenta que rompe el aspa) y llega con aviso.
11. **Electricidad (Era del Rayo).** La misma red, con otra fuente (dinamo en la rueda, en la presa, en el vapor) y con **barrios** en vez de cables: se conecta un sector entero al tocarlo. Acumuladores que guardan lo que sobra (en RimWorld guardan la mitad y pierden un poco por día; aquí, una pérdida simple y visible). Los cortes tienen causa (sobrecarga visible antes, tormenta, sabotaje de una facción) y empiezan por lo que el jugador marcó como menos importante. En RimWorld el cortocircuito se previene con cables ocultos y techos, pero castiga en proporción a lo guardado; aquí la prevención es una decisión (proteger la red de una tormenta), no esconder cables.
12. **La energía de la era.** El medidor de energía, que hoy suma comida guardada, hogueras y combustible, suma desde el Hierro la fuerza por enano y desde el Vapor la potencia de la red. Los tres caminos de la energía industrial dependen del lugar: **ruedas** donde hay río (limpio, se cae con la sequía, crea a los dueños del agua), **carbón** donde hay hulla (humo, mineros, enfermedades de pulmón), **magma** donde las cavernas llegan al calor (vapor sin combustible, peligroso, concentra el poder en quien guarda las chimeneas). Ninguno es mejor; cada uno trae sus crisis de transición.

### Con el dedo

- **Lente de agua:** al elegir 🌱, 💧 o ⛏ la vista aclara las cuencas con su estado (llena, baja, seca) y los peces; es la franja de agua de huertos que ya existe, generalizada.
- **Trazar:** acequia, chimenea y línea de ejes se dibujan arrastrando, como las órdenes de excavar. Un trazo imposible (agua hacia arriba) se pinta en rojo y la barra dice por qué.
- **Tocar una cuenca:** una tarjeta con tres líneas: "Charca · baja (40 %) · se seca en ~12 días si no llueve", "Beben 9, riega 3 huertos", "Pocos peces". Un botón: "Pescar aquí" o "Pozo".
- **Avisos que pausan:** solo tres, una vez cada uno por cuenca: "La charca se está secando", "El río viene crecido", "Detrás hay agua".

### Qué cuesta simularlo

| Parte | Cálculo | Cuándo |
| --- | --- | --- |
| Cuencas (nivel, peces) | O(cuencas), decenas a pocos cientos | Una vez por día |
| A qué cuenca pertenece cada casilla | Un arreglo de 2 bytes por casilla (128 × 128 × 10 = 320 KB); relleno local | Solo cuando cambia una casilla de agua (`map.version`) |
| Sed y beber | Se pregunta a la conectividad por regiones que ya existe (`reachable` en O(1)) | Con las necesidades, sin trabajo nuevo |
| Filtración | Llenado de una región, unas casillas por hora | Solo mientras dura |
| Humo | Un número por región de túneles | Una vez por hora |
| Redes de fuerza y eléctricas | Componentes conexas al construir; suma por red | Al construir; balance una vez por hora |

Todo en enteros, con su flujo de azar propio (`agua`, `viento`), y cada módulo con su bloque de guardado. La meta: menos de 0,5 ms por día de media en el teléfono de David con 500 N0 y 10 000 N1.

### Por era

| Era | Agua | Pesca | Aire y viento | Fuerza y energía | Qué descubrimientos la abren | Fuente de la idea |
| --- | --- | --- | --- | --- | --- | --- |
| 1 · Piedra Viva | Cuencas que suben y bajan; beber; crecida de la vega; filtraciones con aviso | A mano en charcas y río; peces ciegos en cavernas | Humo de hogueras por región; chimenea excavada; viento del lugar | Fuego (ya existe) | "Rastro y lanza" basta para pescar a mano; nuevo **"Arpón de hueso"** (raro de perder, sube lo pescado) | Timberborn (nivel y sequía), DF (beber, inundación), RimWorld (peces por cuerpo de agua) |
| 2 · Asentamiento | **Pozo**; **acequia trazada** (hoy multiplicador); vasijas para llevar agua al hondo; **cisterna** que guarda la lluvia (ya hay cisternas en aldeas del Neolítico del Levante) | **Nasa** (trampa que pesca sola); pescado ahumado | Ahumadero que suma humo | **Muela de mano**: moler hongo seco en harina que no se pudre | "Acequia de piedra" (existe); nuevos **"Pozo de piedra"** (Galería apuntalada), **"Nasa trenzada"** (Cuerda trenzada), **"Muela de mano"** (Piedra pulida), **"Cisterna"** (Barro cocido) | Songs of Syx (canal junto al huerto), DF (pozo sobre agua), RimWorld (zona de pesca), historia (muela, cisterna neolítica; las trampas de peces son incluso más viejas que la agricultura: en Budj Bim hay de hace 6600 años o más, así que la nasa podría adelantarse) |
| 3 · Bronce y Runas | **Cigoñal** (pértiga con contrapeso que sube agua de un pozo o río a la acequia: hace que la acequia suba un nivel a mano) | Estanques de cría | Fuelles a mano en la fundición | Fuerza todavía a brazo | **"Cigoñal"** (Pozo de piedra) | Historia (el cigoñal aparece en Mesopotamia hacia 2200 a. C.) |
| 4 · Hierro y Reinos | **Noria de tiro** (rueda de cangilones movida por un animal: sube agua un nivel sin trabajo de enanos); **rueda hidráulica** y noria de corriente; **tornillo de agua**; **acueducto** (canal entre niveles); **presa** que guarda agua para la sequía; desagües | Pesquerías con derechos | Chimeneas de tiro grandes | **Fuerza mecánica**: redes, molino de agua, la energía de la era suma fuerza | **"Noria de tiro"** (Corral + Cigoñal), **"Rueda del agua"** (Noria de tiro + herramienta de hierro), **"Tornillo de agua"**, **"Acueducto"**, **"Presa de piedra"**; "ingeniería hidráulica" ya es condición de salida de esta era | RimWorld (rueda estable atada al río), Timberborn (presa y rueda), DF (rueda en corriente); historia (la sāqiya de tiro y la rueda hidráulica son del siglo III a. C.; el tornillo, de 250–220 a. C.; el molino de agua con engranajes lo describe Vitruvio en el siglo I a. C.) |
| 5 · Gremios | **Compuertas** que se abren con un toque; bombas de rueda | Flotas de río (comercio) | **Molino de viento** según el viento del lugar; fuelles movidos por rueda para la forja | Molinos como bien de gremio (quién es dueño) | **"Molino de aspas"**, **"Fuelle de rueda"**, **"Compuerta"** | RimWorld (viento variable y obstruido), DF (viento por latitud); historia (molino de eje vertical en Persia en el siglo IX, de aspas en Europa en el XII) |
| 6 · Pólvora e Imprenta | **Desagüe de minas**: bombas que permiten cavar el acuífero | — | Ventilación de minas hondas | Fuerza para bombas | **"Bomba de émbolo"** | Historia (bombas de mina), DF (acuífero que frena) |
| 7 · Vapor | Calderas que gastan agua; agua sucia río abajo; la primera máquina de vapor sirve para **sacar agua de las minas** | Peces que mueren por el agua sucia | **Humo industrial**: chimeneas altas obligatorias | **Tres caminos**: carbón, vapor de magma (solo sobre una fumarola del mapa, como la geotermia de RimWorld sobre un géiser), ruedas a gran escala | **"Caldera"**, **"Vapor de la roca"** (magma), **"Gran rueda"** | ONI (turbina de vapor), RimWorld (geotermia atada al lugar), Factorio (vapor), este documento ("Caminos distintos"); historia (la máquina de Newcomen, 1712, bombeaba agua de minas) |
| 8 · Rayo | Represas con dinamo | — | Ventilación eléctrica | **Electricidad por barrios**, acumuladores, cortes con causa | **"Dinamo"**, **"Acumulador"**, **"Hilo de cobre"** | RimWorld (red, baterías; sin cortocircuitos al azar), Factorio (falta proporcional); historia (primera central hidroeléctrica en Cragside, 1878) |
| 9 · Estrellas Profundas | Agua cerrada y reciclada en ciudades del núcleo | Cultivo de peces en tanques | Aire fabricado | Calor del núcleo, fusión | Por diseñar en la fase 11 | ONI (aire y agua como recursos cerrados) |

### En qué fase entra

- **Fase 6 (cerrada):** los hechos del agua van como `HechoTipo.Otro` con `s = "agua:…"` (convención vigente; ver "La crónica").
- **Fase 6b, nueva: Agua viva** (después de cerrar la 6, antes de la 7). Cuencas con nivel y sequía, beber y sed ligera, pozo, acequia trazada, pesca con arpón y nasa (peces según el tamaño de la cuenca), aguas que se hielan en invierno, cisterna si alcanza, crecida de la vega, filtraciones con aviso, humo y chimeneas, viento del lugar en la tarjeta. **Hecha en dos partes** (decisiones "Agua viva (fase 6b, primera parte)" y "Fase 6b, segunda parte"), sin humo, chimenea, viento ni cisterna. Es la Piedra Viva y el Asentamiento: los dos que ya se juegan. *Lista cuando:* en el desierto una charca se seca en el verano, la colonia lo ve venir (aviso y tarjeta) y responde (pozo, acequia o mudar huertos), y en ningún lugar una galería se anega sin aviso previo; costo medido en el teléfono dentro de la meta.
- **Fase 6b-3, nueva (review del 19 de diciembre de 2026): aire, viento y lo que faltó.** Humo por región y chimenea (sola o pedida, regla 8), viento del lugar en la tarjeta de elegir lugar (regla 9), cisterna, desagüe de una galería anegada, acequias entre niveles y la acequia que se embarra si se olvida el saber. Después de la 6g tramo 1 (el horno y la fosa de cocción suman humo) y antes de la fase 10 (fuelles y molinos piden viento); puede ir en paralelo con la 7. *Lista cuando:* una galería cerrada con hoguera junta humo, la tarjeta y un pensamiento lo dicen y la colonia cava una chimenea con su causa; la tarjeta de elegir lugar muestra el viento con el mismo número que usa la simulación; ninguna galería anegada queda sin salida (desagüe o tapar); y el costo cumple la meta en el teléfono.
- **Fase 7 (sociedad):** el agua da conflictos: de quién es el pozo o la nasa, turnos de riego, una "ronda del agua" como institución que reparte las acequias en sequía.
- **Fase 10 (eras 3 a 6):** cigoñal, noria de tiro, tornillo de agua, rueda hidráulica, acueducto, presa, compuertas, molino de viento, muelas y fuelles movidos, bombas de mina; la fuerza entra al medidor de energía.
- **Fase 11 (eras 7 a 9):** vapor por carbón o magma, humo industrial, agua sucia, electricidad por barrios, acumuladores.

### Lo primero que se puede implementar

*Hecho (6b, primera parte: `systems/agua.ts`).* Las **cuencas con nivel y la sequía que las baja**, en `src/core/systems/` como un sistema diario nuevo, con la tarjeta de la cuenca y la franja de agua de huertos que ya existen leyendo "seca o no". No toca caminos ni trabajos, cambia de verdad el desierto y el verano seco, y es la base de todo lo demás (pozo, acequia, pesca y ruedas leen el nivel de una cuenca). La pesca va justo después: es una cuenta por cuenca y un puesto de una casilla.

### Ganchos con otros sistemas

- **Huertos vivos (6f).** El agua es una de las cinco condiciones del bancal: `aguaOf(sim).fuenteAgua(i)` dice de dónde le llega (cuenca, acequia o pozo) y `aguaDisponible(i)` cuánta; el limo (`limo(i)`) rinde la mitad más al cosechar. La pasada del día gasta cada cuenca según las casillas sembradas que le pasa huertos (`Agua.farmTiles`). "Seco" es una sola idea: el bancal cuya condición que falta es el agua.
- **Construcción (6a).** Nada se cava hacia el agua sin la carta "Detrás hay agua" (cimiento 13b); dormitorios y despensa lejos de las cuencas; pozo y acequia como obras; la chimenea sola por humo cuando llegue la 6b-3.
- **Elaboración (6g).** Odre, pozal y cántaro llevan el agua; la nasa y el pozal se gastan y se reparan (fichas G7 a G9); desde el Hierro, caños de barro.
- **Sociedad (7).** De quién es el pozo o la nasa, turnos de riego, la ronda del agua.
- **Varias ciudades (7b).** Una ciudad dormida guarda el nivel de sus cuencas en su resumen y la sequía la aprieta por tasa.
- **Sucesos raros (6d).** Crecida grande, charca que se seca de golpe, huerto que se hunde por la acequia (este último ya está en el catálogo del tramo 1).
- **Crónica.** Primera filtración, primera acequia, pozo, crecida (`agua:*`); la muerte por sed es "violenta".
- **Saber.** "Galería apuntalada" pide el pozo, "Cuerda trenzada" la nasa, "Acequia de piedra" la acequia; si se olvidan, las obras quedan (falta que se note: VIS6-05).

### Fichas de la 6b, escritas al cierre de la fase 6

Las escribió el agente de vista y profundidad el 19 de diciembre de 2026, **después del código** (`systems/agua.ts`, `systems/agua-obras.ts`): la 6b se programó sin ficha previa y el cierre lo marcó como P0 (`docs/revisiones/fase-6-vista.md`). Dicen lo que **hay** (comprobado en `?demo=agua` y en partidas reales) y, en *Falta*, lo que el cimiento 19 todavía pide. Formato: la plantilla de "Descubrimientos que se ven".

| Cosa | Vista | Mecánica | Reemplazo y pérdida | Historia | Momento | Falta |
| --- | --- | --- | --- | --- | --- | --- |
| **Cuenca con nivel** (6b-1) | Charca llena, baja o seca; la orilla se vuelve barro; tarjeta de la cuenca en tres líneas | La sequía baja el agua por estación; beber y regar la gastan | Nada que olvidar (no es un saber) | "La charca de X se secó" en la crónica | La carta de la charca que se seca (amenaza, con aviso) | — |
| **Sed ligera y "Abrir camino al agua"** (6b-1) | Pendientes y la carta de la sed con su botón | Se bebe al pasar; la sed solo aparece lejos del agua; un toque marca el camino | — | La muerte por sed es "violenta" en la crónica, con frases propias | La carta de la sed (pausa en "Solo lo importante") | Lo que se lleva para beber lejos (odre, 6g) |
| **Pesca a mano y con arpón** (6b-1) | Arpón de hueso con púa en la mano (con cuerda, el rollo); a mano sin él | Peces por cuenca con máximo y reposición; sin cuerda, un pez grande se lleva el arpón (aviso) | Si se olvida el arpón, se pesca a mano | El pez más grande todavía no queda en la crónica | "{n} pescó por primera vez con un arpón de hueso" | Pose de lanzar en la orilla; el pez más grande como hecho |
| **Nasa** (6b-2, pide "Cuerda trenzada") | Trampa de mimbre en una casilla de agua, con peces dentro cuando tiene (hasta 3) | Pesca sola un pez por día mientras la cuenca tenga peces de sobra; alguien va a vaciarla con 2 o con hambre | Si se olvida el trenzado, las nasas quedan y siguen pescando, pero no se tienden nuevas (la tarjeta lo dice al intentar) | "{n} trenzó la primera nasa…" (crónica) | "{n} tiende la primera nasa: pesca sola" | Desgaste y rotura con resto (6g); la mano y la pose de quien la vacía (CIE6-15) |
| **Pozo** (6b-2, pide "Galería apuntalada") | Brocal de piedra que baja nivel por nivel; la tarjeta dice a cuántos niveles está el agua | Se bebe de él y riega los huertos pegados como si la cuenca estuviera ahí; vacía su cuenca como cualquiera | Si se olvida, el pozo queda y sirve; nadie cava otro (la tarjeta lo dice) | "{n} apuntaló el primer pozo…" | "{n} saca el primer balde del pozo" | El balde que nombra el texto no se dibuja: es el **pozal de cuero** de la 6g (ficha G7); nombre en la lengua del primer pozo |
| **Acequia trazada** (6b-2) | Canal de piedra que se cava casilla por casilla y se llena hasta la primera que falta; vacía si la cuenca se seca | Riega a 3 casillas de su cauce y se bebe de ella; el jugador decide cuánto riega de cada cuenca | Si se olvida, queda y sigue corriendo: **nada lo muestra** | "Corrió el agua por la primera acequia…" | "El agua corre por la acequia de {n}" | Que se embarre sin quien la limpie; el nombre en la lengua del primer canal (catálogo de los 27) |
| **"Detrás hay agua" y tapar la grieta** (6b-2) | Gota en las casillas marcadas con agua detrás; el agua entra por la grieta unas casillas por hora | Nada se anega sin confirmar; "🧱 Tapar la grieta" pone trabajos de construcción en el borde | — | La primera filtración queda en la crónica | La carta "Detrás hay agua" (amenaza; por defecto, "No picar ahí") | Desagüe de una galería anegada (bomba o zanja) |
| **Crecida y limo** (6b-2) | La vega marcada en el mapa 3 días antes; el agua la cubre 4 días; la carta dice cuántas casillas y huertos | Riesgo y premio de plantar en la vega; quien esté sale | — | La crecida queda en la crónica | La carta "El río viene crecido" (amenaza) | El limo no se ve en la casilla ni en la tarjeta del bancal (CIE6-01 lo pasa a la cosecha) |

### Fichas de la 6b-3: aire, viento y lo que faltó del agua (19 de diciembre de 2026, antes del código)

Escritas antes del código (cimiento 19), con la misma plantilla. El humo y la chimenea viven en `systems/aire.ts` (bloque "aire"); la cisterna, el desagüe, la acequia entre niveles y la acequia embarrada, en `systems/agua-obras.ts`. Números en `docs/decisiones.md` ("Fase 6b-3").

| Cosa | Vista | Mecánica | Reemplazo y pérdida | Historia | Momento |
| --- | --- | --- | --- | --- | --- |
| **Humo de un cuarto** | Velo gris sobre las casillas del cuarto cerrado, en tres grosores (ligero, humo, cargado) que se leen a 384 px; la tarjeta del suelo dice "Humo: cargado (70) · sale por 1 chimenea · viento flojo" | Hogueras, fosa de cocción, horno y ahumadero bajo tierra suman humo por hora al cuarto cerrado donde están (relleno acotado de su nivel); las salidas (escaleras al nivel de arriba, chimeneas) lo sacan, más con viento. Una galería grande y abierta no junta humo. Con humo, pensamiento "Respira humo"; cargado, "Tose por el humo" (más fuerte); la calidad del cuarto resta 1 o 2 | — | La primera vez que un cuarto se llena de humo queda en la crónica | La tarjeta del cuarto y el pensamiento en la ficha de quien duerme ahí |
| **Chimenea** (sin saber: Piedra Viva) | Boca redonda de piedra en el techo de la casilla, con un hilo de humo que sube cuando tira; arriba, en la superficie, la salida echa una pluma que el viento tuerce. Fantasma mientras se cava | Un tiro angosto (no se camina) cavado nivel por nivel hasta la superficie; no pasa por agua. Saca humo por hora, más con viento. La pone el jugador (🔨 Hogar → Chimenea) o la colonia sola cuando un cuarto pasa dos días con humo (dice por qué; "Preguntan" la pide con carta). Se quita con 🗑 Demoler (y la colonia no la repite en ese cuarto) | Sin saber que perder: queda | "{n} abrió la primera chimenea: el humo salió al cielo" | El primer hilo de humo que sale arriba |
| **Viento del lugar** | Ícono 🌬 en la tarjeta de elegir lugar con su nivel en palabras (calma, brisa, ventoso, vendaval); el viento de hoy en la tarjeta de la chimenea; las plumas de humo de la superficie se inclinan hacia donde sopla | Nivel 0..3 del lugar (altura y bioma, `windLevel`), y el viento de cada día lo mueve uno arriba o abajo (más en otoño e invierno); el tiro de las chimeneas y escaleras se multiplica con él | — | — | — |
| **Cisterna** (pide "Barro cocido") | Pozo cuadrado de barro cocido en la superficie, con el agua que se ve subir y bajar (vacía, media, llena); la tarjeta dice "Cisterna: 60 % · junta la lluvia · beben 8" | Junta la lluvia de su estación (nada en el verano seco, la mitad si hiela); es un punto de beber que se vacía con el uso; no riega. Es la respuesta del desierto y de la colonia lejos del agua | Si se olvida el barro, la cisterna queda y sirve; no se hacen nuevas | "{n} terminó la primera cisterna" | La primera lluvia que la llena |
| **Desagüe** | Un sumidero (hoyo oscuro con rejilla de piedra) en el borde del agua anegada; el agua se retira de a poco | Botón "🕳 Cavar un desagüe" en la tarjeta del agua de una filtración (tapada o no): un trabajo de minería, y el agua se va unas casillas por hora hasta dejar el suelo seco. Ninguna galería anegada queda sin salida | — | "Abrieron un desagüe y la galería del nivel −N volvió a secarse" | — |
| **Acequia que baja** | El canal llega a una escalera o a su último tramo y sigue en el nivel de abajo, con una caída de agua dibujada en la primera casilla | Una acequia puede empezar justo debajo del final de otra (por una grieta cavada en el suelo) o junto a una escalera que baja desde otra acequia: el agua solo baja, nunca sube | — | — | — |
| **Acequia embarrada** | Las casillas embarradas se ven pardas y opacas; la tarjeta dice "Embarrada: nadie sabe limpiarla (falta «Acequia de piedra»)" | Sin nadie que sepa "Acequia de piedra", cada acequia pierde un tramo (desde el final) cada 20 días; cuando alguien vuelve a saberla, la colonia cava de nuevo los tramos | Lo que pasa cuando se olvida el saber | — | — |

**Condición de la 6b-3 (confirmada):** una galería cerrada con hoguera junta humo, la tarjeta y un pensamiento lo dicen y la colonia cava una chimenea con su causa; la tarjeta de elegir lugar muestra el viento con el mismo número que usa la simulación; ninguna galería anegada queda sin salida (desagüe o tapar); la cisterna junta lluvia y se vacía bebiendo; una acequia baja de nivel; guardar y seguir es igual a no guardar; y el costo cumple la meta con 500 N0 + 10 000 N1.

## Varias ciudades y mapas grandes

Pedido de David (18 de diciembre de 2026): que el pueblo pueda tener **varias ciudades en el mismo mundo**, que compartan y muevan recursos y personas, comercien entre ellas y respondan a una ciudad principal, con los problemas que eso trae (una ciudad que quiere irse), y que el **mapa local sea más ancho y más hondo** que los 128 × 128 × 10 de hoy, para que una colonia con miles de habitantes tenga dónde construir, excavar y sacar recursos, sin perder la escala ya medida en su teléfono (500 N0 + 10 000 N1: media 0,30 ms por tick, máximo 2,8 ms; dibujo a 60 fps). La decisión completa está en `docs/decisiones.md` ("Varias ciudades y mapas grandes", 2026-12-18). Responde la pregunta abierta 2.

*Cimientos 11, 7, 15 y 17. Estado (19 de diciembre de 2026): la 6c hizo los tramos 1 y 2 (caminos por páginas, barridos por bloque y sin picos en mapas grandes); el mapa por bloques que duermen y lo que sigue pasan a la 6c-3; la 7b hizo los tramos 1 y 2.*

### La idea en dos frases

**Se mira una ciudad a la vez; las demás duermen.** La ciudad que el jugador mira se simula entera (N0 y N1, como hoy); las otras pasan a ser **ciudades dormidas**: un resumen como los clanes N2 de la fase 4 (cohortes, oficios, existencias, apego), que avanza una vez por día con tasas aprendidas de su propio mapa y despierta de forma determinista y barata cuando el jugador va a mirarla. **El mapa se guarda por bloques de 16 × 16 × 1 casillas** (el tamaño de los bloques de Dwarf Fortress y de nuestra conectividad), y un bloque que nadie tocó no ocupa memoria ni guardado: se rehace de la semilla. Así el mapa puede crecer a lo ancho y a lo hondo con las eras sin que crezcan el costo por tick ni el del dibujo.

### Qué funciona y qué frustra en otros juegos

| Juego | Qué hace | Qué funciona | Qué frustra o no cabe en el celular |
| --- | --- | --- | --- |
| Dwarf Fortress | Una fortaleza a la vez. El lugar de llegada es por defecto de 4 × 4 cuadros de 48 × 48 casillas (192 × 192) y puede ser de hasta 16 × 16; el wiki dice que achicarlo a 2 × 2 (25 % del área) tiene "un impacto enorme" en la velocidad. Unos 50 niveles de tierra; la primera caverna empieza a unos 10 u 11 niveles bajo la superficie, hay 3 capas de cavernas y bajo la última, el mar de magma. Se puede **retirar** una fortaleza (sigue viva como sitio del mundo, resumida) y **volver** a ella después; o abandonarla y **reclamar** sus ruinas. La fortaleza puede ascender (barón, conde, duque) y volverse la capital, adonde llega el monarca | Las otras fortalezas siguen en el mundo como sitios abstractos y cambian mientras no se miran; la profundidad es aventura (cada caverna es peor que la anterior) | Las cavernas y el área grande son lo que más frena el juego (el camino busca por toda la capa); no se manejan dos fortalezas a la vez ni se mueve nada entre ellas |
| RimWorld | Hasta 5 colonias a la vez (opción del juego); todos los mapas abiertos se simulan enteros, y los jugadores reportan que cada colonia más cuesta velocidad. Mapa por defecto de 250 × 250; los más grandes pesan y el juego lo advierte. Caravanas por el mapa del mundo: la velocidad baja con la carga (de 200 % vacía a 50 % llena), un camino divide por dos la dificultad del terreno, el planificador dice los días de viaje; formar una caravana grande puede tardar 8 horas o más. Los asentamientos de otras facciones no son mapas hasta que se visitan: se generan al llegar | El viaje tiene tiempo, comida y riesgo legibles (días, carga); el mundo no se simula donde no se mira | Cada colonia es otra base entera que defender y microgestionar; formar caravanas es trámite; varias colonias frenan el juego |
| Songs of Syx | Una ciudad grande en detalle y el resto del mundo en **regiones** que se toman, se cobran en impuestos y comercian por depósitos, sin simular su gente | Escala enorme gracias a que lo lejano es abstracto y se maneja con pocos números | Las regiones son planillas: no tienen personas ni historias propias |
| Anno 1800 | Islas especializadas y varias "sesiones" (el Viejo y el Nuevo Mundo) que se simulan en paralelo; rutas de barcos y rutas "de flete" baratas entre islas propias | Especializar cada lugar ("esta isla da café") y unirlos con rutas | Los jugadores terminan con 20 a 30 rutas que hay que vigilar y ajustar: microgestión pura |
| Frostpunk 2 | Colonias y avanzadas en la tierra helada, unidas por sendas; los recursos van y vienen con la ciudad; las leyes se votan en un solo Consejo, en la ciudad central, y valen para todas; si cae la ciudad principal, se pierde | Una sola sede política y colonias con función; las facciones se radicalizan si no se las escucha | Las colonias no tienen vida política propia: no hay una colonia que quiera irse |
| Crusader Kings III / Victoria 3 | Vasallos y súbditos con **opinión** o **deseo de libertad**, un medidor con tramos; facciones de independencia que solo se arman si sienten que no pertenecen; el súbdito pide cosas y, si se le concede, el deseo baja mucho; si no, exige la independencia y hay guerra | Un número legible con causas y tramos, peticiones antes de la ruptura | Hay que vigilar decenas de vasallos; los propios jugadores dicen que el deseo de libertad es "pegajoso" y difícil de bajar |
| Against the Storm | Asentamientos que se fundan, se juegan y se dejan; todos alimentan a una ciudad capital que da las mejoras; una tormenta periódica borra el mapa del mundo | La capital como centro que recibe de los asentamientos y da a cambio | Los asentamientos son desechables: no hay continuidad, lo contrario de nuestro pilar 1 |
| Oxygen Not Included (Spaced Out) | Varios asteroides en el mismo juego | Cada asteroide tiene su carácter y obliga a mover cosas | Jugadores reportan que simular varios asteroides cuesta velocidad y que el juego castiga repartir la colonia |
| Timberborn | Mapas de hasta 256 × 256 | — | Jugadores reportan que pasados los 128 × 128 cuesta jugar a velocidad alta, por los distritos repartidos |
| Minecraft (técnica) | Separa la **distancia de dibujo** de la **distancia de simulación**: lo lejano se ve pero no se simula, y simular es mucho más caro que dibujar | Lo que no se mira no paga | — |

Lo que se aprende: **el costo crece con el área y con lo que se simula en detalle, no con lo que existe**. DF y RimWorld frenan porque simulan todo el mapa o todos los mapas abiertos; Songs of Syx y Minecraft escalan porque lo lejano es abstracto. Y en lo político: las ciudades cuentan historias cuando tienen **voluntad propia** (CK3, Victoria 3), pero la microgestión de rutas y vasallos (Anno, CK3) es lo que más cansa, y en un teléfono no cabe.

### Varias ciudades: las reglas

1. **Cuántas.** Una por era al principio y más con el tiempo: 1 en la Piedra Viva, hasta 2 en el Asentamiento, 4 en el Bronce, 6 en el Hierro, 8 en los Gremios, 10 en la Pólvora y 12 desde el Vapor. El tope no es de memoria (una ciudad dormida pesa unos 3 KB) sino de pantalla: la lista del pueblo cabe en un teléfono y cada ciudad tiene que poder contarse.
2. **Fundar: la expedición.** Desde la ciudad principal se toca una celda del mapa del mundo (las mismas tres sugerencias y la misma tarjeta de "elegir lugar" de la fase 4) y se arma una expedición: al menos 7 adultos (como el clan del comienzo), lo que llevan (cada adulto carga un poco; un animal de carga, mucho más) y quién la guía. Se pide que la principal tenga al menos 40 adultos y comida de sobra, y en el Asentamiento el saber "Marcha larga" (nuevo, de la línea de la exploración). La expedición viaja de verdad por el mundo: **1 celda ≈ 1 día de marcha** (la escala de la fase 4), más en montaña, con nieve o cruzando un río, y la mitad por un camino o túnel. Puede pasar hambre, perder gente o volver. Al llegar, nace la ciudad hija con su mapa local nuevo (el generador de siempre con el lugar de esa celda) y una línea en la crónica: "Doce de los nuestros fundaron Hondaroca".
3. **La ciudad mirada y las dormidas.** El jugador mira una ciudad a la vez (al principio, la principal) y la maneja como hoy. Las demás duermen. **Ir a mirar** otra es una orden del jugador (queda en el registro de órdenes, así que la partida sigue siendo reproducible): la mirada se duerme y la otra despierta, con una pantalla corta ("Llegas a Hondaroca…") y el juego en pausa. Una ciudad que se durmió no despierta antes de un día (histéresis, como el paso de N1 a N0).
4. **Cómo vive una ciudad dormida.** Guarda: cohortes por edad (como los clanes), cuántos hay en cada oficio (campo, cantera y mina, taller, guardia, saber), existencias (comida, piedra, mineral, metal, bienes), capacidad (camas, huertos, talleres), **tasas aprendidas** (lo que rindió de verdad cada oficio en sus últimos 30 días despierta, por estación), el gobernador y unos pocos nombrados con ficha, la cultura (los 10 valores) y el apego. Una vez por día: produce con sus tasas y la estación, come, nacen y mueren por cohorte, envía y recibe, y puede tener hechos del mundo (fieras o un clan belicoso de la zona, una hambruna, una crecida), sacados del mismo director pero con plantillas de "ciudad lejana". Su azar sale de un flujo propio (`ciudad:<id>`).
5. **Despertar determinista y barato.** El mapa de la ciudad dormida es el que tenía al dormirse (sus bloques tocados, guardados aparte). Lo que avanzó dormida se aplica al despertar: las **obras de sueño** (si dormida "excavó 300 casillas y puso 3 huertos", un constructor con reglas fijas y su semilla las pone junto a lo que ya había, repartido en los primeros ticks) y la gente (quiénes murieron se elige por edad con su flujo; los nacidos se crean desde la estadística de la cohorte, como al subir de N1 a N0). Meta: despertar en menos de 300 ms en el teléfono. **Prueba de fidelidad:** una ciudad que pasa un año dormida y una que pasa el mismo año despierta, con la misma semilla, deben terminar a menos de 15 % en población y comida. Como jugarla no da un solo resultado, "despierta" es la media de tres futuros desde la misma partida (el azar corrido unos pasos); gente y comida media quedan a menos de 15 % **en la media del panel** y, en cada semilla, a menos de 15 % o no peor que la persistencia (repetir el año, quedarse con la gente de hoy) más 10 puntos, nunca a más de 30 % (decisión "Fidelidad de la ciudad dormida: contra varias partidas", REV7B-01). Mirar cambia el detalle, no las reglas.
6. **Mover cosas y personas.** Tres órdenes, nada más:
   - **Envío fijo:** "cada estación, 20 🍄 de Hondaroca a la principal". Tope de 3 por ciudad, para no caer en las 20 o 30 rutas de Anno.
   - **Envío de una vez**, de bienes o de gente (una **mudanza**: personas con nombre, que llevan sus fichas, parientes y saber; así el saber se difunde y nacen lazos entre ciudades).
   - **Socorro:** mandar guardias o comida a una ciudad en peligro; llega cuando llega.
   Todo viaja como **caravana**: un objeto del mundo con carga, gente y días restantes, con el riesgo de las celdas que cruza (fieras, clanes belicosos, frío). Llega con retraso real y en la ciudad mirada se ve entrar por el borde y caminar al almacén (como las caravanas de DF a su depósito). Formarla no es trámite: se arma sola con la orden.
7. **Comercio interno.** Cada ciudad tiene precios según su escasez (lo que ya pide "Economía"). Antes de la moneda, lo que se mueve es por orden de la principal (envíos y tributo). Con la moneda (Hierro), aparecen **mercaderes por su cuenta**: si la diferencia de precio entre dos ciudades paga el viaje, mueven bienes solos, y el jugador solo ve el flujo ("Los mercaderes llevan hierro de Hondaroca a la principal"). La ciudad que vende caro se enriquece; la que siempre da por orden, se resiente.
8. **La ciudad principal manda con cuatro perillas por ciudad** (órdenes de alto nivel, no microgestión): **encargo** (granero, cantera, mina, frontera o libre: decide cómo se reparten los oficios dormida y las prioridades por defecto despierta), **tributo** (nada, poco, mucho: parte del excedente que se envía a la principal), **gobernador** (un enano con nombre; sus valores y rasgos pesan en lo que hace y en el apego) y sus envíos. Las leyes y el gobierno del pueblo (fase 7) se dictan en la principal y valen para todas, como el Consejo de Frostpunk 2. Quien quiere más detalle, va a mirar.
9. **Apego: el medidor de cada ciudad.** De 0 a 100, con sus causas a la vista y el botón "¿Por qué?". Baja con la **distancia** en días a la principal, el **tributo**, la **cultura** que se aleja (la distancia entre sus 10 valores y los de la principal), la **lengua** que deriva, un gobernador ambicioso o de valores opuestos al líder, el hambre y los ataques sin ayuda. Sube con lo que recibe, los socorros, los **parientes** en la principal (cada mudanza ata familias), las fiestas y ritos compartidos y la legitimidad del gobierno central. La escritura (Bronce) y luego el correo y el telégrafo achican el peso de la distancia.
10. **Cuatro tramos, como el deseo de libertad de Victoria 3, pero que se lee en una carta:** **fiel** (60 o más); **tibia** (30 a 59): **pide** algo concreto ("menos tributo", "un templo propio", "que nos manden herreros"), y si se le concede el apego sube mucho; **díscola** (10 a 29): retiene envíos y deja de pagar; **ruptura** (bajo 10 durante una estación, con un gobernador o una facción que la empuje): **declara su independencia**. Ante la ruptura hay cuatro salidas: ceder (vuelve a díscola con una deuda), negociar con promesas (como en Frostpunk 2: si no se cumplen, peor), **dejarla ir** (se vuelve un clan vecino N2 con la lengua emparentada y la relación que tenía) o **sofocarla** (guerra civil, fase 9). Nada de esto es un evento fijo: sale de números que el jugador vio moverse.
11. **La lengua y la cultura derivan.** Una ciudad hija nace hablando la lengua del pueblo (la 0 de la fase 6) y, con la distancia y los años sin mudanzas que la refresquen, se vuelve un **dialecto** (una lengua hija de la misma familia, con el generador de la fase 6). Cuando la distancia de lengua pasa un umbral, la ciudad **se nombra a sí misma** en su dialecto y la crónica lo anota ("En Hondaroca ya se dicen Hondrakai"). El dialecto propio baja el apego, pero no obliga a nada: una ciudad puede hablar distinto y seguir fiel.
12. **Y después.** Una ciudad independiente puede **volver**: por diplomacia (relación alta, un enemigo común, un matrimonio entre linajes de gobierno) o por conquista. Si la principal cae o se despuebla y una hija la supera, **la sede se muda** (con su crisis de legitimidad). Fundar, separarse, volver y mudar la sede son capítulos de la crónica, con hechos por ciudad.
13. **Variedad.** Ninguna partida tiene la misma historia: el lugar de cada ciudad (lejos o cerca, rica o pobre, con vecinos belicosos), su gobernador, su deriva de cultura y de lengua y lo que el jugador le pide deciden cuál se queda, cuál pide y cuál se va. La regla de las tres pruebas se cumple: cambia lo que hace la gente (oficios, envíos, mudanzas), se lee en una carta (el apego con sus causas) y da historias (fundaciones, rupturas, reencuentros).

### Con el dedo

- **Botón 🏘 Pueblo:** la lista de ciudades, una tarjeta por fila: nombre, gente, el apego con una cara (contenta, seria, enojada) y lo que manda o recibe. Tocar una tarjeta abre sus cuatro perillas y **"Ir a mirar"**.
- **Mapa del mundo:** las ciudades propias, las rutas de los envíos y las caravanas en camino, con sus días.
- **Cartas que pausan:** "Hondaroca pide…", "Una caravana no llegó", "Hondaroca declara su independencia", "Llegó la expedición". Las noticias de una ciudad dormida llegan con el retraso del mensajero (la mitad de los días de viaje), como pide "Noticias con retraso".

### Mapas grandes: bloques que duermen

Hoy cada casilla cuesta unos **60 bytes** en el worker (mapa, materiales y marcas 3; índice de cuencas 2; caminos unos 48, en ocho arreglos del tamaño del mapa; trabajo por casilla 4; métricas 4): unos 10 MB para 128 × 128 × 10. Con ese diseño, 256 × 256 × 24 pediría unos 94 MB y 384 × 384 × 56 más de 400 MB, y el dibujo de hoy guarda el nivel entero en una imagen de 12 px por casilla (1536 × 1536 hoy; a 384 casillas serían 4608 × 4608 px, unos 85 MB, más de lo que un teléfono deja tener en una imagen). Por eso agrandar el mapa pide cambiar cómo se guarda, no solo el número.

*Estado tras la 6c, tramos 1 y 2 (decisiones del 18 de diciembre de 2026):* los ocho arreglos de caminos ya van por páginas que solo existen donde hay algo caminable (en 384 × 384 × 56 casi virgen, de 381 MB a unos 5), las marcas, las métricas, los huertos y las cuencas se barren por bloque o por lo que cambió, y los picos de asignación, necesidades y vida bajaron a 0 ticks de más de 8 ms en el escritorio. Sigue plano el mapa en sí (3 B por casilla), el trabajo por casilla y el índice de cuencas: unos 75 MB en 384. Lo que queda de las reglas 1, 2 y 5 a 8 es la 6c-3.

1. **Marco fijo y ventana abierta.** El mapa tiene desde el principio un marco virtual de 384 × 384 casillas y hasta 64 niveles, pero solo está **abierta** la parte que permite la era; lo demás es borde que no se pisa. La colonia empieza en el centro. Abrir más no mueve ningún índice (ninguna casilla cambia de número), así que no hay que rehacer caminos, trabajos ni guardados. Una partida vieja de 128 × 128 × 10 se embebe en el centro del marco al cargarla.
2. **Bloques de 16 × 16 × 1.** Cada bloque está en uno de tres estados: **virgen** (nadie lo tocó: cero bytes por casilla, su contenido sale del generador con la semilla), **tocado** (tipo, material y marcas, unos 3 bytes por casilla, más 2 si tiene agua) o **despierto** (está en la zona donde se vive: suma regiones de caminos compactas, de 1 byte por casilla). Un encabezado de 16 bytes por bloque dice su estado. El generador del mapa local pasa a ser **por bloque**: cada casilla se calcula de (semilla, lugar, x, y, z) y de unas pocas listas del lugar (cauce del río, forma de las cavernas), a unos 250 µs por bloque en el teléfono, y nunca más de 2 bloques nuevos por tick.
3. **Caminos con ventana.** Los ocho arreglos de búsqueda del tamaño del mapa se cambian por una **ventana de búsqueda** fija de 1024 bloques (262 144 casillas, unos 7 MB): el camino largo va primero por el grafo de regiones (que ya existe) y el detalle solo dentro del pasillo de bloques que cruza. Las cavernas que la colonia no abrió no entran en la conectividad: despiertan (por tajadas) cuando se rompe su techo. DF frena justamente porque sus caminos buscan por cavernas enteras que nadie usa.
4. **Ningún sistema recorre casillas.** Los barridos diarios de hoy sobre el mapa entero (huertos, métricas, índice de cuencas) pasan a recorrer **resúmenes por bloque** (cuántos huertos, cuánta agua, cuántas marcas) y solo los bloques tocados, en tajadas por día, como el saber.
5. **Dibujo por mosaicos.** La imagen del nivel se parte en mosaicos de 32 × 32 casillas (384 × 384 px, unos 576 KB) con un caché de los 24 más usados (unos 14 MB, menos que la imagen entera de un mapa de 384); un cuadro redibuja a lo sumo 2 mosaicos cambiados. El worker manda solo la **ventana visible** más un margen (a lo sumo 128 × 192 casillas, unos 100 KB por foto, parecido a los 64 KB de hoy). La vista lejana sigue usando la imagen de 1 px por casilla (384 × 384 = 590 KB por nivel). Así **el costo de dibujar depende de la pantalla, no del mapa**: los 60 fps con 10 000 puntos no cambian.
6. **Guardado por partes (v6).** Se guardan solo los bloques tocados, comprimidos con el DEFLATE propio (hoy ya se guarda solo lo que difiere del generador). Cada ciudad tiene sus bloques en su propia parte, y el autoguardado escribe solo los bloques que cambiaron desde el anterior y los resúmenes: meta de menos de 150 KB por autoguardado aunque el archivo entero crezca.
7. **Crecer a lo ancho: "tomar tierra".** Al cambiar de era sube el tope; dentro del tope, el jugador toca un borde y ordena "Tomar tierra": se abre una franja de 64 casillas de ancho (un trabajo de días: desbrozar, marcar, poner un hito). La tierra nueva trae lo que dice el lugar: más bosque, la otra orilla del río, la ladera con hulla.
8. **Crecer a lo hondo: "el fondo se abre al bajar".** Cuando una escalera llega al último nivel abierto y la era lo permite, se abren 8 niveles más (vírgenes, sin costo hasta que se cavan). Las capas, con nombres propios: **roca alta** (0 a 3), **caverna alta** (4 a 8, la de hoy), **roca media** con vetas más ricas, **caverna media** (14 a 18) y **caverna honda** (24 a 30), cada una más peligrosa que la anterior (como en DF), **roca honda** con las menas raras, y el **Mar de Brasa** (44 a 52 según el lugar): roca fundida que es fuente de calor para el vapor de magma de la Era del Vapor ("Agua, viento y energía") y el peligro final. Bajo el Mar de Brasa, piedra fundida que no se cava. Cuántas cavernas y a qué hondura salen de la celda del mundo (hoy, 0 a 3 estratos).

### Tamaño por era y lo que cuesta

Casillas abiertas = ancho × alto × niveles abiertos; casi todas quedan vírgenes. La memoria del mapa se estima con 30 % de bloques tocados (típico de una colonia grande) y con 100 % (el caso imposible de cavarlo todo). Hoy: 128 × 128 × 10, unos 10 MB.

| Era | Ancho abierto | Niveles | Casillas abiertas | Memoria del mapa (típica / peor) | Guardado de la ciudad (estimado) | Ciudades |
| --- | --- | --- | --- | --- | --- | --- |
| 1 · Piedra Viva | 128 × 128 | 16 (hasta la caverna alta y algo de roca media) | 262 000 | 8 MB / 9 MB (menos que hoy: la ventana de caminos fija pesa más que el mapa) | 30–80 KB | 1 |
| 2 · Asentamiento | 192 × 192 | 24 (caverna media) | 885 000 | 9 MB / 12 MB | 100–250 KB | 2 |
| 3 · Bronce y Runas | 256 × 256 | 32 (caverna honda) | 2,1 millones | 11 MB / 18 MB | 0,25–0,6 MB | 4 |
| 4 · Hierro y Reinos | 256 × 256 | 40 | 2,6 millones | 12 MB / 21 MB | 0,3–0,8 MB | 6 |
| 5 · Gremios | 320 × 320 | 48 | 4,9 millones | 15 MB / 33 MB | 0,6–1,4 MB | 8 |
| 6 · Pólvora e Imprenta | 384 × 384 | 56 (Mar de Brasa) | 8,3 millones | 20 MB / 50 MB | 1–2,4 MB | 10 |
| 7 a 9 | 384 × 384 | 64 | 9,4 millones | 22 MB / 56 MB | 1,1–2,8 MB | 12 |

Cuentas: encabezados de bloque, 16 B × 36 864 bloques del marco = 0,6 MB; cada bloque tocado y despierto, unos 1,3 KB; ventana de caminos, 7 MB fija. Ejemplo de la Pólvora: 24 × 24 × 56 = 32 256 bloques, 30 % tocados = 9 677 × 1,3 KB = 12,6 MB, más 7,6 MB fijos = 20 MB. Incluso el peor caso (50 a 56 MB) es menos que lo que pediría hoy un mapa de 256 × 256 × 24 (unos 94 MB). Las ciudades dormidas no tienen mapa en memoria (unos 3 KB cada una; su mapa está en el guardado). El guardado de los bloques es una estimación (100 a 250 bytes por bloque tocado comprimido) que hay que medir en la fase 6c.

**Costo por tick y de dibujo.** La meta es la misma de hoy en el mapa más grande: con 500 N0 + 10 000 N1, **media ≤ 0,5 ms y máximo ≤ 4 ms** por tick (el presupuesto es 6 ms; hoy, 0,30 y 2,8; el cimiento 7 pone el tope duro en 8 ms, y estos 4 ms son la meta propia de la 6c para dejar margen), y 60 fps. Se cumple porque lo que crece con el mapa sale de los bucles: los N1 no dependen del área; los caminos tienen su ventana y su tope de expansión (ya existe: "búsquedas con costo acotado"); la conectividad se rehace por bloque, solo en los despiertos; los barridos van por resúmenes y tajadas; generar bloques nuevos, a lo sumo 2 por tick (unos 0,5 ms); despertar una caverna, por tajadas. Las ciudades dormidas cuestan unas pocas decenas de operaciones por día cada una (12 ciudades, menos de 0,05 ms al día) y las caravanas, una cuenta por hora. Lo que sí sube es el **largo de los caminos** (un mapa de 384 tiene viajes de 400 casillas): por eso los N0 prefieren trabajos de su **barrio** (un grupo de bloques de 64 × 64) y el almacén más cercano, como hoy prefieren lo alcanzable. Cada fase que toque esto se cierra midiendo con `bench.html` en el teléfono de David, con un mapa de la era más grande de esa fase.

### Por era y fase

| Era | Varias ciudades | Mapa | Qué la abre | Fase |
| --- | --- | --- | --- | --- |
| 1 · Piedra Viva | Una sola; la crónica ya anota en qué ciudad pasa cada hecho | 128 × 128 × 16, bloques que duermen, el fondo se abre al bajar | — | 6c (motor del mapa) |
| 2 · Asentamiento | Hasta 2: **expedición**, aldea hija, ciudad dormida y despertar, envíos (fijo, de una vez, mudanza), caravanas por el mundo, apego con distancia, parientes y lo que recibe | 192 × 192 × 24, "tomar tierra" | Nuevo **"Marcha larga"** (exploración) | 6c (mapa) y 7b (ciudades) |
| 3 · Bronce y Runas | Hasta 4: **tributo**, **gobernador**, **encargo**; cartas rúnicas que achican la distancia; la ciudad tibia pide | 256 × 256 × 32, caverna honda | "Escritura rúnica", tributos (ya en la era) | 7b y 10 |
| 4 · Hierro y Reinos | Hasta 6: **caminos de túnel** (mitad de días), **moneda** y mercaderes por su cuenta, dialectos que se nombran, **independencia** y **guerra civil**, volver a unirse | 256 × 256 × 40 | "Caminos de túnel" y moneda (ya en la era) | 9 (independencia y guerra civil) y 10 |
| 5 · Gremios | Hasta 8: **ciudades libres** (una liga de gremios: más autonomía sin irse, como la facción de libertad de CK3) | 320 × 320 × 48 | Gremios, señoríos o ligas (ya en la era) | 10 |
| 6 · Pólvora e Imprenta | Hasta 10: estado centralizado (el tributo cuesta menos apego), correo y cartografía (noticias más rápidas) | 384 × 384 × 56, Mar de Brasa | Imprenta y estado centralizado (ya en la era) | 10 |
| 7 a 9 | Hasta 12; túneles de vapor (un cuarto de los días), telégrafo (la distancia ya no pesa en las noticias, pero la cultura sigue derivando); las ciudades pasan a ser las unidades del juego | 384 × 384 × 64 | Vapor, telégrafo | 11 |

### En qué fase entra

- **Fase 6 (cerrada):** cada hecho de la crónica puede llevar la ciudad donde pasó (`c`; hoy casi siempre la 0).
- **Fase 6c, nueva: mapa hondo y ancho (motor).** Después de la 6b y antes de la 7. Bloques de 16 × 16 × 1 que duermen, marco fijo de 384 × 384 × 64 con ventana abierta, generador por bloque, ventana de caminos, barridos por resumen, dibujo por mosaicos y ventana visible, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra", con los tamaños de la Piedra Viva y el Asentamiento. *Lista cuando:* una partida de 192 × 192 × 24 con 500 N0 + 10 000 N1 cumple media ≤ 0,5 ms y máximo ≤ 4 ms en el teléfono de David, dibuja a 60 fps, y guardar a mitad y seguir sigue siendo igual a no guardar. **Estado:** hechos los tramos 1 (caminos por páginas, barridos por bloque) y 2 (sin picos); falta medirlo en el teléfono (REV6C-04). Lo demás (bloques que duermen, marco y ventana, generador por bloque, mosaicos, guardado v6, "el fondo se abre al bajar", "tomar tierra") es la **6c-3**, con esta misma condición.
- **Fase 7 (sociedad):** las caravanas de comercio con clanes vecinos usan el mismo objeto caravana; las leyes y el gobierno valen para todas las ciudades.
- **Fase 7b, nueva: varias ciudades.** Expedición, aldea hija, ciudad dormida con tasas aprendidas, despertar con obras de sueño, envíos y mudanzas, caravanas con riesgo, apego con sus tramos y peticiones, gobernador, encargo y tributo, la lengua que deriva. *Lista cuando:* la prueba de fidelidad pasa (un año dormida contra la media de tres futuros despiertos: gente y comida media a menos de 15 % en la media de un panel de 6 semillas y, en cada una, a menos de 15 % o no peor que la persistencia más 10 puntos, nunca a más de 30 %; regla 5), despertar cuesta menos de 300 ms en el teléfono, y en una partida larga una ciudad hija pide algo sin que nadie lo haya programado como evento fijo. **Estado:** tramos 1 y 2 hechos (19 de diciembre de 2026). La hija pide sola (`peticion.slow.test.ts`) y despertar cuesta menos de 300 ms; la fidelidad vuelve a pasar con la medida nueva y el perfil de comida sin bajones (REV7B-01, decisión "Fidelidad de la ciudad dormida: contra varias partidas": con la despensa llena de ECON-01, panel: comida 3,9 % y gente 5,5 %).
- **Fase 8 (historia previa):** ciudades viejas del propio pueblo, en ruinas o vivas, que se pueden reclamar.
- **Fase 9 (guerra):** independencia, guerra civil, sofocar o dejar ir, volver a unirse, conquistar.
- **Fase 10 (eras 3 a 6):** topes de ciudades y de mapa por era, moneda y mercaderes, ciudades libres, caverna honda y Mar de Brasa.
- **Fase 11 (eras 7 a 9):** túneles de vapor, telégrafo y la ciudad como unidad del juego.

### Ganchos con otros sistemas

- **Saber (cimiento 14).** Regla confirmada por la 7b tramo 2 (DREV-02): cada ciudad sabe lo que saben sus vivos; hacer, reparar y enseñar piden un portador en esa ciudad; lo hecho se usa en todas; un saber no se pierde para el pueblo mientras quede un portador en alguna; la mudanza lo lleva.
- **Eras (cimiento 8).** Regla confirmada por la 7b tramo 2 (DREV-02): la era es del pueblo (la de la principal; la hija sube a ella al despertar). Población, energía y conocimiento suman todas las ciudades (las dormidas por su resumen); instituciones y estabilidad se miden en la principal y bajan con cada ciudad díscola.
- **Crónica y lengua (cimiento 15).** Cada hecho lleva su ciudad (`c`); los capítulos de fundar, separarse, volver y mudar la sede; la ciudad hija deriva a un dialecto con el generador de la fase 6.
- **Construcción (cimiento 13).** Las obras de sueño son el planificador de la 6a con su semilla; la autonomía de cada ciudad sigue al gobernador.
- **Huertos y agua.** La ciudad dormida rinde por cultivo y condiciones esperadas, sin pestes por bancal (ver "Huertos vivos", Qué cuesta), y sus cuencas bajan por tasa.
- **Elaboración y comercio.** Pilas, reservas y talleres por ciudad; especialidades por lugar; envíos por cargas; la cuenta entre ciudades y las caravanas del comercio (7c tramo 2).
- **Sucesos raros.** La ciudad mirada los tiene como siempre; la dormida, solo como noticia con retraso si su resumen cumple un detonante (7b tramo 2, DREV-07: fiera por el peligro de su celda, derrumbe por lo que cava, crecida en primavera si tiene agua; el hecho se cuenta en su mapa al despertar).
- **Mapas grandes.** La 7b tramo 1 puede guardar el mapa de cada ciudad entero, comprimido como hoy (unos 1 MB por ciudad de 128 × 128 × 10); los bloques que duermen y el guardado por partes de la 6c-3 hacen falta antes de que el mapa crezca a 192 × 192 × 24 o haya más de dos ciudades.

### Lo primero que se puede implementar

*Hecho: el bench de mapas grandes está en `bench.html` y se midió en el teléfono (decisiones "Bench de mapas grandes"); la ciudad dormida es de la 7b.*

Una **prueba de rendimiento antes que el juego**: sumar a `bench.html` un mapa de 192 × 192 × 24 y uno de 384 × 384 × 56 casi vírgenes, medir en el teléfono de David la memoria y el costo por tick con el diseño de hoy y con un `GameMap` por bloques. No cambia nada de lo que se juega, no choca con la fase 6 y dice con números si la ventana de caminos y los bloques bastan. En paralelo, sin tocar el mapa, se puede escribir la **ciudad dormida** en el núcleo (resumen, paso diario con tasas aprendidas y despertar) y su prueba de fidelidad, durmiendo y despertando la colonia de siempre: es la pieza de la que dependen todas las ciudades.

### Fase 7b: tramos y fichas de vista

**Tramo 1 (hecho el 19 de diciembre de 2026, `src/core/ciudades/`).** Expedición y aldea hija (hasta 2 en el Asentamiento), ciudad dormida con tasas aprendidas de su propia historia, despertar con obras de sueño, cambiar de ciudad desde 🏘 Pueblo, prueba de fidelidad, despertar barato y guardar y seguir con dos ciudades. *Listo cuando:* un año dormida y uno despierta quedan a menos de 15 % en población y comida media (semillas 1, 2026, 7 y 42); despertar cuesta menos de 300 ms (`perfLimit`) en 128 × 128 × 10; guardar y seguir da el mismo `stateHash` que no guardar con dos ciudades, e ir y volver es determinista.

- **Cómo vive una ciudad dormida.** La ciudad mirada es la `Sim` despierta. Las otras se guardan como su archivo de guardado dentro del bloque "ciudades" más un **resumen**: gente, comida, piedra y unas **tasas** aprendidas de los últimos 60 días despierta (comida por cabeza en cada estación, nacimientos y muertes por cabeza y día, casillas cavadas, bancales, saberes). El resumen avanza una vez por día: la comida se acerca un cuarto por día a lo que esa ciudad tenía por cabeza en esa estación (mitad la estación, mitad la media del año), con tope en lo más que llegó a guardar; con menos de una ración cuenta días de hambre (una muerte cada 5) y no nace nadie. Una aldea recién fundada no tiene historia: toma de la madre los nacimientos y las muertes y una comida plana por cabeza (`prestar`).
- **Despertar.** Solo al alba (el reloj de la otra salta días enteros). Se carga su archivo, se le pone al día el reloj y el pueblo, y se aplican las **obras de sueño**: reservas del resumen, muertes (los más viejos; después, las de hambre), nacimientos (madre al azar de la propia ciudad), casillas cavadas junto a lo abierto y cerca de la gente (nunca junto al agua) y bancales junto a los que hay si se sabe sembrar.
- **Expedición.** Pide era ≥ Asentamiento, lugar en el tope, salir de la ciudad principal, al menos 40 adultos (quedan siempre más de los que se van) y comida para llevar 10 por cabeza dejando 5 por cabeza aquí. Van hasta 7 adultos de menos de 55 años: parejas juntas con sus hijos niños, solteros, y si nadie sabe sembrar se cambia uno por quien sepa. Lugares: hasta 3 en el mundo a 2 a 8 días de marcha, por puntaje de `siteAt`. Cada ciudad tiene su propia crónica: los hechos de la hija llevan `c` = su id.

**Tramo 2 (hecho el 19 de diciembre de 2026, decisión "Fase 7b, tramo 2").** Caravanas con riesgo por celda (`caravanas.ts`: cada día de marcha, el peligro de la celda donde va, con su causa: clan belicoso, fieras, frío, sed o río) que pierden carga o gente, también la expedición; envíos de una vez y fijos (3 por ciudad, cada estación, sin tocar 8 🍄 por cabeza) y mudanzas (una pareja con sus hijos, con ficha, saber e id global); apego (`apego.ts`) con sus causas, que se mueve de a 1 o 2 por día hacia su meta, cuatro tramos y peticiones que salen de la causa que más pesa (menos tributo, comida, algo a cambio, familias, otro gobernador, una fiesta), con el retraso del mensajero y la carta Conceder / No; la díscola retiene envíos y tributo, la ruptura avisa (irse es de la fase 9); gobernador (entre sus nombrados), encargo (cambia lo que hace dormida: `ENCARGO_PCT`) y tributo (10 % o 25 % del excedente por estación); la lengua deriva con la distancia y se refresca con mudanzas, y pasado el umbral la hija se nombra en su dialecto (una lengua hermana de la del pueblo: `DIALECTO_BASE` en `idioma/lengua.ts`); saber nuevo mientras duerme (hasta 2 por despertar, entre lo que se podía indagar); sucesos raros de la dormida (fiera, derrumbe, crecida: DREV-07) con noticia y hecho al despertar; crónica del pueblo con ids de persona globales (`gid`, `alias`); mundo y lengua que viajan con la ciudad despierta; expediciones desde cualquier ciudad, con "Marcha larga" en el Asentamiento; la era del pueblo (DREV-02: `puebloDe` en `eras/meters.ts`). *Queda:* el estilo que deriva (6g), prioridades por defecto del encargo despierta, que la caravana se vea entrar por el borde y caminar al almacén, rutas en el mapa del mundo (7c tramo 2), mercaderes por su cuenta (Hierro), independencia (fase 9), y ~~volver la fidelidad a menos de 15 %~~ (hecho con REV7B-01: se mide contra varias partidas y la persistencia).

- **V6 · Apego de una ciudad hija.** Qué se ve: en su fila del 🏘 Pueblo, una cara y el número con su tramo ("😊 61 fiel", "😐 48 tibia", "😠 22 díscola", "💢 6 habla de irse"). Al tocar la fila se abre "¿Por qué 61?" con cada causa y su valor ("−18 paga mucho tributo", "+6 tres familias tienen parientes en la principal"). Cada cambio de tramo es un hecho del pueblo; pasar a díscola o volver a fiel llega como carta con el mensajero.
- **V7 · Perillas.** En la fila abierta: Encargo (Libre, Granero, Cantera, Mina, Frontera), Tributo (Nada, Poco, Mucho) en botones de 44 px con el elegido en ámbar, y "Gobernador: X" con "Que gobierne Y". Lo que cambia se dice en una línea del registro y, el gobernador, en la crónica.
- **V8 · Envíos y caravanas.** En la fila abierta de otra ciudad: "Mandar 20 🍄", "Mandar 10 🪨", "20 🍄 cada estación", "Mudar una familia" (o su causa) y "Que mande 20 🍄 cada estación"; los envíos fijos de cada ciudad con ✕. Abajo, "🐂 En camino" con cada caravana ("El tributo de Tolonus a Arboleda (40 🍄): llega en 3 días"). Al llegar con gente o con percances, carta con lo que pasó ("Una fiera se llevó 25 🍄"); los envíos de rutina son una línea.
- **V9 · La hija pide.** Carta "Tolonus pide menos tributo" con su texto, Conceder / No y "¿Por qué?" ("Apego 48 (tibia: bajo 60). Le pesa: paga mucho tributo."). Llega con el retraso del mensajero; la fila de la ciudad dice "📜 Pide …" mientras tanto. Sin respuesta se elige No.
- **V10 · El pueblo.** "📖 Historia del pueblo" con lo último de todas las ciudades ("Año 2, verano · En Tolonus ya se dicen Tolankai."); el dialecto también en la fila ("(se dicen Tolankai)"). Las noticias de una dormida ("Noticias de Tolonus: una fiera…") llegan como carta con retraso, y al despertar la carta "Llegas a" dice "llegaron 2 de otra ciudad", "dio con …" y "pasó algo que contar (está en la crónica)".

**Fichas de vista (cimiento 19).**

- **V1 · Carta de la expedición.** Qué se ve: carta "¿Una aldea en {lugar}?" con quiénes van (nombres, "y N más", niños), días de marcha, 🍄 y 🪨 que llevan y cuántos quedan; Sí, que vayan / No; "¿Por qué?" dice adultos, comida y la regla de quién va. Si no se puede, el Pueblo dice la causa (la primera que falla) en una frase, en lugar de los botones. Después: aviso "N enanos parten…" y hecho de crónica.
- **V2 · Botón y panel 🏘 Pueblo.** Botón en la barra lateral solo cuando el pueblo puede crecer (era ≥ Asentamiento o más de una ciudad). Con dos ciudades o más, la etiqueta es el nombre de la ciudad mirada (8 letras) y la insignia el número de ciudades. El panel lista cada ciudad en una fila de 44 px o más: 👁 la mirada ("Aquí estás"), 💤 las dormidas (nombre, glosa, 👥, 🍄, "Duerme hace N días") con "Ir a mirar", y la expedición en camino ("llegan en N días"). Abajo, "Fundar una aldea (k de tope)" con hasta 3 botones "Fundar en {lugar}" o la causa.
- **V3 · Ciudad dormida.** Su fila del panel: los números salen del resumen y cambian cada día (la comida sube y baja con la estación de esa ciudad).
- **V4 · Despertar.** Carta "Llegas a {nombre}": "En N días sin mirarla cavaron…, pusieron…, nacieron…, murieron…" y "¿Por qué?" que dice de dónde sale. Hecho de crónica "Mientras nadie miraba, en {nombre}…". En el mapa: las casillas cavadas y los bancales nuevos, la gente nueva.
- **V5 · La aldea nueva.** Carta "Nace {nombre}" («glosa» en la lengua del pueblo) en la ciudad madre, con "¿Por qué?" de la marcha. Al ir a mirarla: los fundadores al pie de su lugar, con su despensa, sus nombres y sus saberes.

## Construcción: lo hacen ellos, decides tú

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Me gusta la idea de que las cosas básicas se puedan construir automáticamente, que ellos mismos vayan decidiendo dónde colocarlas, que de repente de manera inteligente definan habitaciones y cosas así, y que ellos se vayan acomodando automáticamente ahí dentro de la ciudad, y que decisiones que ya sean más trascendentales sean mías. Que por ejemplo, lo que tú mencionaste, si es que ellos quieren hacer cosas, que lo sugieran."* Y después: *"me interesaría que eso quedara en una fase temprana para poder empezar a ver cómo es"*. Decisión completa en `docs/decisiones.md` ("Construcción: lo hacen ellos, decides tú", 2026-12-18).

*Cimientos 13, 16, 17, 19 y 7. Estado (19 de diciembre de 2026): hechas la 6a (tramo 1), la 6a-2 y la primera parte del tramo 2 (talleres deducidos y calidad de los cuartos); faltan despensa y comedor cavados solos, montón de leña, tumbas apartadas, paso ancho, reparar y la lente de todos los cuartos.*

### La idea en una frase

Las obras se reparten en **tres manos**: lo **básico** que responde a una necesidad que se puede medir (dónde dormir, dónde guardar, el humo, lo roto, los muertos) lo hacen **solos**, eligiendo el sitio con reglas de vecindad que el jugador puede leer; lo **intermedio** lo **proponen** con una carta que dice quién lo quiere, dónde y por qué ("Bruni quiere un rincón de tallado junto a la hoguera: hoy camina 40 casillas por piedra"), y el jugador lo acepta, lo mueve o lo rechaza; lo **trascendental** (un barrio, un templo, una muralla, un molino caro, sellar una mina) lo **decide el jugador**, aunque los enanos puedan pedirlo. Un ajuste de tres niveles dice cuánto hacen solos. Todo lo que hicieron solos se ve, se explica y se deshace con un toque.

### Qué hay hoy en el código

*Esto era antes de la 6a.* Lo que hay ahora: `systems/obras.ts` (jergones, rincones y nichos que la colonia pone sola con fantasma, causa y Quitar, Mover, No aquí y Así no; el reparto del alba; la vuelta del día en 24 tajadas; el cuarto deducido de cada cama y su calidad en cuatro tramos; talleres deducidos con su grado; deseos y la hoguera pedida), con sus textos en `src/content/obras.ts` y el panel "Autonomía" con "¿Cuánto hacen solos?" y "¿Cuándo paran el juego?". Lo que sigue es cómo estaba antes, para entender de dónde se partió: no había muebles ni habitaciones. El "lugar" era un cupo abstracto: 10 más uno por cada 8 casillas excavadas bajo tierra (`housingFor` en `people/life.ts`), que solo frena los nacimientos. Todos duermen donde caen y reciben "Durmió sobre la piedra pelada" (−4); "Durmió en una buena cama" (+3), "Una sala digna de los ancestros" (+5) y "Le pesa vivir entre escombros" (−4) ya existen en `people/data.ts` marcados como pendientes ("camas", "salas y belleza"). La hoguera (`Tile.Hearth`) la pone el jugador; tallar herramientas junto a ella (`stoneage.ts`) y juntar tallos para el fuego ya son automáticos cuando falta. Los entierros son automáticos y se cavan donde cayó el muerto (`burial.ts`). Las marcas del jugador (`Mark`: excavar, escalera) y los huertos son órdenes. La comida está en un almacén global (`sim.stock`) que se pudre según el lugar (`lugar.ts`), y la "Despensa de roca" (`almacen`) ya baja lo que se pudre. Es decir: **el primer automatismo ya existe** (tallar y juntar combustible cuando falta), y esta sección lo vuelve una regla general.

### Qué funciona y qué frustra en otros juegos

| Juego | Qué hace | Qué funciona | Qué frustra o no cabe en el celular |
| --- | --- | --- | --- |
| Dwarf Fortress | El jugador fabrica y coloca cada mueble y marca zonas (dormitorio, comedor, tumba, oficina, salón). Los enanos **reclaman solos** un dormitorio sin dueño al dormir en él; las parejas comparten cuarto y cama; los bebés duermen con la madre; el **dormitorio común** da un mal pensamiento ("sin un cuarto propio"). Cada zona tiene un **valor** con rangos (de cuarto pobre, 0, a cuarto real, 10 000). Los **nobles exigen** cuartos, comedor, oficina y tumba de cierto rango y se enojan si alguien de menos rango tiene uno mejor. Los creyentes de un mismo dios o un gremio **piden** un templo o una casa de gremio (valor 2000): aceptar da un buen pensamiento, rechazar uno malo. El modo "varios" define un cuarto por mueble, desde el mueble hasta las paredes, si hay puerta | El dueño del cuarto, la familia que lo comparte, el rango que se ve; la **petición** como voz de los enanos | Todo es a mano: fabricar, colocar, marcar y asignar cada cama. Las exigencias de los nobles son trámite sin historia. El valor de un cuarto es un número escondido |
| RimWorld | Un **cuarto** es todo espacio cerrado por paredes y puertas; su **función** sale de los muebles que tiene (camas: dormitorio; mesa: comedor; mesas de trabajo: taller). Un dormitorio vale si sus camas son de una pareja (y los niños con sus padres); si no, es barraca (−5 frente al mismo cuarto propio). La **impresión** del cuarto mezcla riqueza, belleza, espacio y limpieza, con el valor **más bajo** pesando la mitad, y da pensamientos por tramos. Rasgos: el codicioso quiere un cuarto bueno, el envidioso sufre si otro tiene uno mejor, el asceta prefiere uno pobre. Los altares de una creencia exigen un cuarto con impresión 60, piso, sin camas ni talleres. Dormir en el suelo: −4 | La función del cuarto se **deduce** de lo que hay dentro, sin marcar nada; los tramos se leen; rasgos que reaccionan al cuarto | Los tramos son tan finos que "una sola mancha en el piso" cambia el ánimo (lo dice su wiki). Todo se construye a mano; los colonos no deciden nada; el diseño de la base cuesta controlarlo sin mods (wiki). Ante quejas de que los colonos construyen mal, la postura reportada del autor es no meter una IA de obra compleja por su costo y que el jugador construya mejor |
| Going Medieval | Cuatro paredes, puerta y techo hacen un cuarto "libre"; los muebles lo vuelven dormitorio, gran salón o santuario; dormitorio compartido +4 y propio +8 (foros de 2021); el gran salón pide 50 casillas, mesa y seis asientos | El paso de "cuarto libre" a "dormitorio" por lo que se pone es claro | Como RimWorld: todo a mano, requisitos de tamaño que se aprenden de memoria |
| Songs of Syx | Se marcan zonas de vivienda; la gente vive cerca de su trabajo; una pantalla reparte las casas por especie y clase | Escala: la gente se acomoda sola en lo que el jugador marcó | Los jugadores piden desde 2022 que casa y trabajo se elijan juntos solos; repartir a mano cansa |
| Banished / Farthest Frontier | El jugador ordena cada casa y taller; las familias se mudan solas a las casas libres | Mudarse solos a lo que existe | Banished fue criticado por la falta de respuesta a lo que hace el jugador: no se entiende por qué la gente hace lo que hace |
| Manor Lords | El jugador dibuja la **parcela** y el juego arma las casas dentro según su forma; el jugador elige el anexo del patio | El jugador marca el **dónde** grande y el juego resuelve el detalle | El anexo sigue siendo una decisión a mano por parcela |
| Cities: Skylines / SimCity | **Zonificación**: el jugador marca zonas (vivienda, comercio, industria) junto a las calles y los edificios **crecen solos** según la demanda; la cuadrícula se adapta a la calle | El mejor ejemplo de "tú marcas, ellos llenan": poca mano y una ciudad que se siente viva | En SimCity se criticó la "caja negra" (Paul Starr): no se ve por qué la ciudad decide lo que decide |
| Townscaper | El jugador pone un bloque y el juego decide la forma (escaleras, arcos, techos) con un algoritmo que encaja piezas, del tipo "colapso de función de onda" | Un toque basta y el resultado se ve pensado | Es un juguete: no hay necesidades ni consecuencias |
| The Sims | Una casa de muñecas: el jugador construye y amuebla, los personajes viven dentro y sus necesidades dicen qué falta | Las necesidades visibles dicen qué construir | Construir es casi todo el juego y es a mano |

**Algoritmos de crecimiento y de planos:** los pueblos generados que mejor se ven **crecen** en vez de dibujarse de una vez: Emilien y otros (2012) siembran edificios sobre **mapas de interés** (cerca del agua, en buena pendiente, junto a lo que ya existe) y abren los caminos a medida que crece; en la competencia de asentamientos de Minecraft (GDMC) hay entradas en que agentes construyen el pueblo y su historia a la vez. La **sintaxis espacial** (Hillier) mide qué tan "integrado" o "hondo" está un espacio en la red: lo integrado se usa en común, lo hondo es privado. Para planos de casas, Merrell, Schkufza y Koltun (2010) entrenan una red bayesiana con 120 programas y optimizan el plano al azar: bueno, pero caro para un teléfono y sin causa que se pueda decir en una carta. El colapso de función de onda (síntesis de modelos) encaja piezas por reglas de borde; sirve para el aspecto (cómo se ve un muro), no para decidir dónde se duerme.

**Lo que se aprende:** en DF y RimWorld el jugador hace **todo** y los enanos solo reclaman lo hecho; en Cities: Skylines y Manor Lords el jugador marca **lo grande** y el juego llena **lo chico**, que es lo que pide David. Frustra la caja negra (SimCity, Banished: no se sabe por qué), los tramos finos que castigan por una mancha (RimWorld), las exigencias que son trámite (nobles de DF) y asignar camas a mano (DF, Songs of Syx). Funciona la **petición** de DF (los enanos tienen voz y aceptar o negar pesa), la función del cuarto **deducida** de lo que tiene (RimWorld), crecer sobre mapas de interés y no planos optimizados (Emilien), y lo común al centro y lo íntimo al fondo (sintaxis espacial).

### Las reglas

1. **Tres manos, cada obra en una.** Cada tipo de obra es un dato (`src/content/obras.ts`) con su mano por defecto, su necesidad, su costo, su saber y sus reglas de sitio.

   | Mano | Qué es | Ejemplos en la Piedra Viva y el Asentamiento | Qué hace el jugador |
   | --- | --- | --- | --- |
   | **Solos** | Lo básico: responde a una necesidad medible, es barato y se deshace sin pérdida | Jergón y rincón para dormir, dormitorio de familia, despensa, montón de leña, reparar lo roto, tumba apartada, ensanchar un paso que se tranca, chimenea (desde la fase 6b) | Lo ve venir (un fantasma un día antes) y puede mover, quitar o prohibir |
   | **Carta** | Lo intermedio: cambia cómo funciona la colonia, cuesta más o tiene un riesgo | Segunda hoguera, rincón de tallado propio, cocina con horno, corral, alfarería junto al barro, comedor grande, pozo, ahumadero | Acepta, mueve el fantasma con el dedo o rechaza |
   | **Tuya** | Lo trascendental: cambia el rumbo, la forma de la ciudad o la fe | Un barrio nuevo, el lugar de los ritos o un templo, una muralla, una galería mayor hacia lo hondo, sellar una mina, un molino o una rueda, mover la hoguera central, derribar algo con dueño | Lo ordena; los enanos pueden **pedirlo** en Pendientes, nunca hacerlo |

2. **Una necesidad medible, con umbral y causa.** Nada se construye solo "porque sí". Cada obra de la mano "solos" mira una cuenta que ya existe o es barata, y se dispara cuando pasa un umbral **durante un tiempo** (para que un mal día no llene la colonia de obras):

   | Obra | Necesidad (cuenta) | Se dispara cuando | Causa que se muestra |
   | --- | --- | --- | --- |
   | Jergón / rincón | Personas sin lugar para dormir | Alguien durmió en el suelo 2 noches de las últimas 3 | "Tres durmieron en la piedra pelada" |
   | Dormitorio de familia | Parejas o familias sin cuarto propio | Una pareja duerme en el lugar común 5 noches | "Durna y Ovo duermen entre todos desde que se juntaron" |
   | Despensa | Comida que se pudre y lo lejos que se guarda | Lo podrido de la estación pasa del 10 % o la comida queda a más de 30 casillas de la hoguera | "Se pudrieron 14 de comida esta estación" |
   | Montón de leña | Combustible tirado y días que queda | El combustible baja de los días de reserva y no hay montón a 12 casillas de la hoguera | "La hoguera se apagó dos veces" |
   | Reparar | Algo dañado por un derrumbe, fuego o fiera | En cuanto pasa | "El fuego quemó el jergón de Bruni" |
   | Tumba apartada | Muertos enterrados junto a la comida o los dormitorios | Al enterrar (en vez de cavar donde cayó) | "No se entierra donde se come" |
   | Paso ancho | Esperas en un paso de una casilla | Más de N esperas por día en la misma casilla | "Se chocan en el paso de la despensa" |
   | Chimenea (6b) | Humo de la región | El humo pasa el umbral 2 días | "Toda la galería respira humo" |

   Las obras de **carta** también nacen de una cuenta (caminatas largas a buscar material, cocina que no da abasto, frío de noche), pero lo que sale es la carta, no la obra.

3. **Dónde: un mapa de interés por obra, no un plano optimizado.** Como en los pueblos que crecen de Emilien, cada tipo de obra puntúa casillas candidatas con unas pocas reglas de vecindad, todas en enteros y todas decibles en una frase. Los pesos son datos:
   - **Cerca de su uso:** la cama cerca del calor de la hoguera; la despensa cerca de la hoguera y de los huertos; el rincón de tallado junto a la hoguera y la piedra; la cocina junto al comedor; el montón de leña junto a la hoguera pero no pegado (las chispas ya queman lo que está pegado a ella).
   - **Lo común al centro, lo íntimo al fondo, los muertos aparte** (sintaxis espacial): la hoguera y el comedor van donde la "hondura" en la red de pasos es baja (cerca de todo); los dormitorios, a 1 o 2 pasos de esa red, en ramas sin paso; las tumbas, en la rama más honda o en otro nivel, lejos de comida, agua y camas.
   - **Luz y calor:** dentro del radio de una hoguera encendida para dormir en la Piedra Viva (las fieras no entran en la luz; en los niveles fríos se pasa frío sin fuego, como ya hace `stoneage.ts`).
   - **Humo, ruido y peligro:** nada de dormir donde se junta humo (6b), junto a un taller ruidoso o una cantera activa, en la boca de la cueva ni donde rondan fieras.
   - **Agua:** dormitorios y despensa a más de 2 casillas de una cuenca (humedad y filtraciones) y nunca donde la tarjeta diría "Detrás hay agua"; el pozo, al revés.
   - **No romper nada:** nunca sobre una marca, un huerto, una zona o un trazo del jugador; nunca en una casilla cuyo cierre corte un camino (se comprueba con las regiones de caminos que ya existen) ni que deje un paso de menos de una casilla; nunca en lo que el jugador prohibió; nunca cavando hacia un acuífero o una cuenca (avisos de la fase 6b).
   - **Bajo tierra, cavar es construir.** Un dormitorio es un **nicho** que se cava desde una galería (2 × 2 para una pareja, 2 × 3 con hijos, 1 × 2 el rincón de uno) con una abertura; la despensa, una sala de 3 × 3 en roca seca. Cavarlo suma al cupo de lugar de siempre y deja piedra para tallar.
   - **Moldes chicos, no un plano entero.** Cada obra tiene 1 a 3 moldes (formas pequeñas de casillas) que se prueban en las candidatas; no hay búsqueda global. El aspecto (cómo se ven el muro, el borde, la cortina) se elige con piezas que encajan por reglas de borde, como en Townscaper, sin tocar la simulación.

4. **Las habitaciones se definen solas.** Una habitación es una región de suelo cerrada por roca o muro con pocas aberturas (como el cuarto de RimWorld), hallada con un relleno acotado a 64 casillas desde lo que tiene dentro. Su **función sale de lo que contiene**, sin marcar nada: con camas de una familia, dormitorio de esa familia; con camas de varios, dormitorio común; con mesa junto al fuego, comedor; con puesto de oficio, taller de ese oficio; con comida, despensa; con tumbas, cripta. Si la mezcla es rara (camas en el taller), la función es "revuelta" y se dice en la tarjeta. El jugador nunca dibuja una habitación para que funcione; puede **nombrarla** si quiere.

5. **Se acomodan solos.** Una vez por día se reparten los lugares para dormir, con reglas fijas y en orden de id:
   - las **parejas** juntas y los **niños con su madre** (o su padre), como en DF y RimWorld;
   - los **ancianos** y los **heridos** más cerca del fuego;
   - los **solteros** en el dormitorio común hasta que haya nicho propio (dormir en común da un pensamiento menor que el cuarto propio, nunca un castigo fuerte);
   - **nadie se muda sin motivo**: un lugar asignado se conserva mientras la familia no cambie (unión, nacimiento, muerte, crecer), para que la ficha no salte de un día a otro;
   - desde la fase 7, el **rango** y los rasgos (codicia, envidia, austeridad) pesan, como en RimWorld; un líder que duerme peor que otro tiene algo que decir.
   Cada persona tiene en la ficha "su lugar" ("Duerme en el nicho del fondo, con Ovo y sus dos hijos") y los oficios eligen el puesto más cercano a su material.

6. **Calidad en cuatro tramos anchos, sin manchas.** Cada habitación tiene un tramo: **pelado, sencillo, cuidado, digno**. Sale de pocas cosas que cambian despacio: espacio por persona, paredes alisadas (oficio nuevo, automático en ratos libres desde la Piedra pulida), objetos y obras de arrebato dentro, luz y humo. Sin limpieza que oscile ni tramos finos (lo que frustra en RimWorld): un tramo baja o sube solo si el valor se aleja del borde un margen (histéresis). Alimenta los pensamientos que ya esperan en `people/data.ts`: "Durmió en una buena cama", "Una sala digna de los ancestros", "Le pesa vivir entre escombros".

7. **Proponen con carta: quién, qué, dónde y por qué.** La carta de propuesta es corta y siempre tiene las cuatro cosas:
   - **Quién:** la persona que más calza (oficio, gusto, valor, la que más camina por el material), elegida como el actor de los sucesos raros: gana quien cumple más condiciones.
   - **Qué y dónde:** el fantasma de la obra en el mapa, con su costo y días de trabajo.
   - **Por qué:** una o dos cláusulas verdaderas ("Bruni camina 40 casillas por piedra para cada herramienta"; "De noche hace frío en el nivel 2 y la hoguera queda lejos").
   - **Tres botones:** **Sí**, **Mover** (el fantasma se arrastra con el dedo; verde donde se puede, rojo con la razón donde no) y **No**. Al rechazar se puede marcar "no pedir esto en un año".
   Ritmo: como mucho **una carta de propuesta por día** y una por persona por estación; las que no caben esperan en Pendientes y caducan si la necesidad se pasa. No pausan salvo que el jugador lo pida en el ajuste de avisos. Aceptar da un buen pensamiento al que pidió; rechazar, uno chico solo si el pedido tocaba un valor suyo (como las peticiones de DF), y deja un **gancho** que los sucesos raros pueden usar ("Hace 9 años el consejo le negó el taller").

8. **Lo trascendental es tuyo, pero ellos pueden pedirlo.** Las obras de la mano "tuya" nunca las empiezan solos. Cuando muchos lo desean (creyentes que quieren un lugar de ritos, una familia grande que pide un barrio, mineros que piden apuntalar), aparece un **deseo** en Pendientes con cuántos lo piden y por qué, como las peticiones de templo de DF pero sin carta que pause. El jugador lo ordena dibujando dónde, o lo deja estar; un deseo ignorado mucho tiempo pesa en el ánimo de quienes lo piden (fase 7: también en la legitimidad).

9. **Se ve y se deshace.** Todo lo que hacen solos:
   - aparece como **fantasma** un día antes de empezar, con una línea en la barra ("Van a cavar un nicho para Durna y Ovo");
   - tiene en su tarjeta **por qué está ahí** (las dos reglas de sitio que más pesaron: "Cerca del calor · fuera del paso");
   - se puede **Quitar** (se deshace y devuelve lo gastado si era obra sola), **Mover** (el mismo gesto de la carta), **No aquí** (pinta una zona prohibida para obras solas, con el mismo gesto de las marcas) o **Así no** (prohíbe ese tipo de obra sola y lo pasa a carta);
   - nunca pisa lo que el jugador marcó; si el jugador marca encima de algo hecho solos, lo desarman y lo rehacen en otro lado.

10. **Un ajuste, tres niveles.** En el menú y en la primera carta de propuesta:
    - **Preguntan todo:** solos solo reparan y entierran; lo demás de la mano "solos" sale como carta.
    - **Lo básico solos** (por defecto): como esta sección.
    - **Hacen mucho:** lo intermedio también lo hacen solos si nadie lo rechazó en el último año y cuesta poco; queda carta solo para lo caro o lo arriesgado.
    Lo trascendental es siempre del jugador. Cada tipo de obra se puede pasar de mano con "Así no" o desde su tarjeta, sin pantalla de configuración.

11. **Crónica: quién levantó qué.** Cada obra guarda quién la hizo, quién la pidió, quién la aceptó y el día. Las obras grandes (comedor, cripta, primer horno) y las que nacen de una carta quedan como hecho en la crónica ("Bruni cavó el primer taller de la colonia"); las de mucho uso o con historia se nombran en la lengua de la colonia (la Sala del Fuego Viejo) y entran en biografías ("Dormía en el nicho que cavó su padre"). Los cuartos de los muertos quedan vacíos un tiempo ("Aquí dormía Bruni") antes de repartirse.

12. **Sucesos raros.** Las habitaciones son **lugares** para las piezas de los sucesos raros (el dormitorio de alguien, la despensa vieja, la cripta) y su exposición se cuenta barata (años de la despensa sin vaciar, cuarto pegado a la hulla). Una obra rechazada o una zona prohibida pueden dejar ganchos. Lo que construyeron solos nunca causa un daño sin aviso: si el sitio era malo, la tarjeta lo decía.

### Con el dedo

- **Ver:** los fantasmas de lo que van a hacer con un borde punteado; un ícono chico en la barra con cuántas obras solas hay en marcha. La **lente de cuartos** (junto a las lentes de agua) tiñe cada habitación por función y tramo; tocar una dice "Dormitorio de Durna y Ovo · sencillo · cavado por Ovo el año 3".
- **Decidir:** la carta de propuesta con Sí / Mover / No; los deseos en Pendientes.
- **Corregir:** en la tarjeta de cualquier obra sola, Quitar / Mover / No aquí / Así no; "No aquí" se pinta arrastrando, como excavar.
- **Ajuste:** los tres niveles, en el menú.
- Objetivos de 44 px y textos dentro de los límites de carta (título 32, texto 230, causa 120).

### Escala: muchos habitantes, varias ciudades y mapas grandes

- **Planificador por barrios, no por casillas.** El mapa se divide en barrios (los bloques de 16 × 16 de la conectividad, agrupados en barrios de 64 × 64 en los mapas grandes de la fase 6c). Cada barrio lleva un resumen barato: cuántos duermen, lugares libres, hogueras, humo, agua, talleres, esperas. El planificador corre **una vez por día, en tajadas** (como el saber), y además cuando cambia algo que lo toca (una muerte, una unión, un derrumbe, una marca nueva del jugador). Mira solo los barrios con una necesidad encima del umbral y prueba como mucho **K = 32 candidatas** por obra, sacadas de las casillas de borde de galería de ese barrio; cada candidata se puntúa con las reglas del punto 3 leyendo los resúmenes, sin caminos.
- **Topes:** como mucho 2 obras solas nuevas por día por barrio y 6 en total en la Piedra Viva (más con la población), para que la colonia no se llene de obras ni se vacíe de trabajo.
- **N1:** la cuadrilla N1 toma obras solas como frentes (son trabajos del tablero), y duerme en dormitorios comunes contados como cupo, sin asignación por persona. Al subir a N0, un enano recibe su lugar en el reparto del día.
- **Ciudades dormidas:** las **obras de sueño** de la fase 7b son este mismo planificador con su semilla: dormida, una ciudad "construyó 3 nichos y una despensa" y al despertar se ponen con las mismas reglas de sitio. Cada ciudad tiene su nivel de autonomía, que puede fijar su **gobernador** (uno ambicioso hace más solo); las peticiones de una ciudad tibia ("un templo propio") son deseos de este mismo sistema, y concederlos sube el apego.
- **Costo en el teléfono:** relleno de habitación acotado a 64 casillas y solo en los bloques que cambian (`map.version`); reparto de camas O(personas) una vez por día; planificador ≤ 0,2 ms por tajada y ≤ 2 ms por día con 500 N0 + 10 000 N1, medido en `bench.html`. Guardado en el bloque `obras`: lista de obras (casilla, tipo, dueño, autor, día, tramo: unos 12 bytes cada una; 2000 obras = 24 KB), propuestas pendientes, zonas prohibidas (un bit por casilla solo en los bloques que tienen alguna) y el nivel de autonomía. Las habitaciones no se guardan: se recalculan al cargar (guardar a mitad y seguir sigue igual a no guardar). Sin azar en el sitio (empates por índice); el momento de las cartas usa `hashString`, y si hiciera falta azar, su flujo propio `obras`.

### Por era

| Era | Solos | Carta | Tuya | Qué saber lo abre |
| --- | --- | --- | --- | --- |
| 1 · Piedra Viva | Jergón y rincón para dormir junto al fuego; nicho de familia; montón de leña; despensa en un nicho seco; tumbas apartadas; reparar | Segunda hoguera (frío o lejos); rincón de tallado propio; puesto de pesca (6b) | Excavaciones grandes, galerías hacia lo hondo, la hoguera central | "Fuego guardado" (hogueras), "Lasca y filo" (rincón de tallado), "Galería apuntalada" (nichos más grandes y más rápidos) |
| 2 · Asentamiento | Dormitorios por familia con cortina; despensa de roca; comedor junto a la cocina; ahumadero ya aceptado que se repite; chimenea (6b) | Cocina con horno; corral; alfarería junto al barro; pozo y acequia corta (6b); cripta | Lugar de los ritos; barrio nuevo; la primera aldea hija (7b) | "Despensa de roca" (despensa sola), "Barro cocido" (vasijas en la despensa), "Horno de barro" (cocina), "Corral de hozadores", "Cuerda trenzada" (cortinas: puerta del nicho), "Rito de la última piedra" (cripta y lugar de ritos), "Piedra pulida" (alisar paredes: calidad) |
| 3 · Bronce y Runas | Casas de familia en un barrio que el jugador marcó; talleres junto a su mena | Fundición (humo: carta siempre); escuela de runas | Templos, murallas, ciudades-fortaleza, archivos | Fundición, escritura rúnica |
| 4 a 6 | Lo que el jugador zonificó crece solo, como en Cities: Skylines: el jugador marca un barrio "de vivienda", "de talleres" o "de almacenes" y lo llenan | Lo que pide un gremio (casa de gremio, molino de gremio) | Acueductos, presas, molinos, palacios, la imprenta | Gremios, caminos de túnel, moneda |
| 7 a 9 | Barrios enteros, servicios por barrio; el jugador decide planes de ciudad | Fábricas que piden los patrones | La red de ciudades, la energía (ver "Agua, viento y energía") | Vapor, electricidad |

### En qué fase entra

David pidió verlo pronto. Por eso entró **apenas se cerró la fase 6**, con un primer tramo chico. *Estado: tramo 1 y 6a-2 hechos; tramo 2 en parte (ver la lista de fases).*

- **Fase 6 (cerrada):** las obras se anotan como `HechoTipo.Otro` (convención vigente; el tipo `Obra` de la crónica es el del arrebato creador, no el de las obras construidas).
- **Fase 6a, nueva: Se acomodan solos** (la próxima después de cerrar la 6; puede ir en paralelo con la 6b: toca `jobs.ts` y la tarjeta de casilla, que la 6b también toca, así que se coordinan en el tablero de trabajos y en `place-ui.ts`).
  - **Tramo 1 (pocos días, lo primero que se ve):** el bloque `obras` y su contenido; **jergones y nichos para dormir** cavados solos con su fantasma, su "por qué" y Quitar / No aquí; **habitación deducida** (dormitorio de familia o común); **reparto diario de camas** (parejas, niños con su madre, ancianos al fuego); "Durmió en una buena cama" deja de estar pendiente y "Durmió sobre la piedra pelada" sale solo si de verdad falta lugar; "su lugar" en la ficha; el ajuste de tres niveles; y **una** carta de propuesta (el rincón de tallado junto a la hoguera) para probar Sí / Mover / No. *Listo cuando:* en una partida de 30 días sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo; ninguna obra sola pisa una marca, un huerto ni una zona prohibida, ni corta un camino; y el costo cumple la meta.
  - **Tramo 2:** despensa, montón de leña, tumbas apartadas, paso ancho y reparar; comedor y talleres deducidos; las cartas de la tabla de la Piedra Viva y el Asentamiento; deseos en Pendientes; calidad en cuatro tramos con "sala digna" y "entre escombros"; lente de cuartos; hechos de obra en la crónica y nombres en la lengua. *Lista cuando:* en 10 semillas de 2 años sin órdenes de obra la colonia tiene despensa, dormitorios por familia y tumbas apartadas; ninguna causa de una tarjeta o carta de obra es falsa (se vuelve a evaluar en la prueba); y en una partida del Asentamiento el jugador recibe entre 2 y 6 propuestas por estación.
- **Fase 6b (agua):** pozo y acequia corta, dormitorios lejos de cuencas (hecho); la chimenea sola por humo pasa a la 6b-3.
- **Fase 6c (mapa):** barrios de 64 × 64 y resúmenes por bloque para el planificador.
- **Fase 6d (sucesos raros):** las habitaciones como lugares de las piezas; ganchos de propuestas rechazadas.
- **Fase 7 (sociedad):** rango y rasgos en el reparto (envidia, codicia, austeridad), el líder y sus exigencias con causa, deseos que pesan en la legitimidad, lugar de ritos y templo como obra tuya pedida por los creyentes.
- **Fase 7b (varias ciudades):** obras de sueño con este planificador, autonomía por ciudad según el gobernador, peticiones de la ciudad tibia.
- **Fase 10 (eras 3 a 6):** casas en barrios marcados, zonificación que crece sola, obras de gremio.
- **Fase 11 (eras 7 a 9):** barrios y servicios como unidad.

### Lo primero que se puede implementar

*Hecho en la 6a.* **Jergones y nichos que cavan solos.** Un sistema diario en `src/core/systems/obras.ts` con su contenido en `src/content/obras.ts`: cuenta quién durmió en el suelo, elige con las reglas de sitio un nicho junto a la galería más cercana al calor de una hoguera (sin pisar marcas ni huertos, sin cortar caminos), crea el trabajo de cavar y poner el jergón (oficio construcción, como el entierro), y reparte los lugares una vez por día. Usa solo lo que ya existe (hogueras, regiones de caminos, tablero de trabajos, pensamientos pendientes), se ve en el juego en la primera noche de una partida nueva y es la base de todo lo demás: despensa, talleres, cartas y obras de sueño usan el mismo planificador.

### Fichas de la fase 6a: lo que se ve, lo que cambia y lo que se cuenta

Escritas el 18 de diciembre de 2026 por el agente de vista y profundidad (cimiento 19), mientras se programa el tramo 1. Cada ficha sigue la plantilla de "Descubrimientos que se ven" y suma el **encargo de dibujos**. "Tramo 1" quiere decir que se revisa al cerrar la 6a con capturas (paso 2b de `cierre-de-fase`); "después" es deuda de vista permitida, que queda en la lista del final. Los textos son propuestas para `src/content/obras.ts`, `src/content/cronica.ts` y `src/content/hints.ts`; respetan los límites de `LIMITES` (título 32, texto 230, causa 120, crónica 100, ánimo 40). Decisión en `docs/decisiones.md` ("Fase 6a, vista y profundidad", 2026-12-18).

#### Dormir, repartir camas y obras solas con veto: qué funciona y qué frustra

| Fuente | Qué pasa | Qué tomamos | Qué evitamos |
| --- | --- | --- | --- |
| Dwarf Fortress (wiki: *Sleep*, *Bedroom*, *Dormitory*, *Bedroom design*) | Cada enano duerme según su propio reloj, sin noche. Cansado, termina lo que hace y busca cama; si no hay, se tira al suelo donde está. A veces prefiere una cama libre más cercana que su cuarto. El ruido le quita o le corta el sueño. Los cazadores duermen en cualquier parte y se amargan. El dormitorio común da menos alegría que el cuarto propio, pero es mejor que el suelo, y la wiki aconseja tenerlo para los recién llegados. Un enano reclama solo el cuarto sin dueño donde duerme; la pareja comparte cama y el bebé duerme con la madre. Asignar un cuarto nuevo no quita el viejo: hay que buscarlo y desasignarlo a mano. La wiki de diseño de dormitorios muestra trucos para inflar el valor (cuartos de 1 × 1, cuartos superpuestos) y dice que hoy el cuarto propio sirve "sobre todo para rolear". Como a todos les da sueño a la vez, se atascan en el pasillo: la wiki aconseja repartir dormitorios y comedores | El dormitorio común como primer paso; la familia que comparte; el ruido como regla de sitio; repartir para no atascar | La cama "más cercana" que desordena quién duerme dónde; desasignar a mano; un valor que se gana con trucos de planta |
| RimWorld (wiki: *Bed*, *Rest*, *Room*, *Home area*) | Dormir en el suelo da −4 un día. Con el descanso en cero, el colono cae dormido en el suelo donde esté. Un cuarto es dormitorio solo si sus camas son de una pareja y los niños tienen asignado a un padre; con una cama de más sin dueño, deja de serlo. Codicioso, envidioso y asceta reaccionan al cuarto. La **zona hogar** crece sola al construir, se apaga con un interruptor, y dentro de ella se repara y se apaga el fuego sin órdenes | Un automatismo con **un solo interruptor** a la vista; la función deducida; el −4 de la piedra (ya lo tenemos) | Reglas invisibles que rompen un cuarto (la cama de más); asignar cada cama a mano |
| La historia real (Wikipedia) | Los lechos de pasto más viejos están en Border Cave (unos 200 000 años). En Sibudu, hace 77 000 años, los lechos eran de juncia con hojas aromáticas de laurel del Cabo encima, cuyas sustancias matan insectos y larvas: **la cama nace contra los bichos**. En Skara Brae (Orcadas, 3180–2500 a. C.) cada casa tiene el hogar al centro y una cama de piedra a cada lado; la grande, a la derecha de la puerta. La cama cerrada bretona daba intimidad y calor en casas de una sola pieza, con patas contra la humedad; en las de dos pisos, los jóvenes dormían arriba. Antes de la industria se dormía en dos tramos (Ekirch: "primer sueño" y "segundo sueño"), con una hora despierto a medianoche para rezar, pensar o visitar. Dormir con los hijos varía por cultura más que por riqueza (estudio de 19 países) | El **corro del fuego** (camas alrededor del hogar), la cama contra los bichos como mito y gancho, el rincón cerrado como intimidad, la vela de medianoche | Nada: son hechos, no contenido de un juego |

**Lo que frustra, en cinco cosas, y cómo lo evitamos:** (1) "¿por qué duerme ahí?": su lugar está en la ficha con la causa; (2) el trámite de asignar y desasignar: el reparto del alba lo hace solo y nadie se muda sin motivo; (3) reglas escondidas que rompen un cuarto: la tarjeta dice la función y, si es "revuelta", por qué; (4) el valor que se gana con trucos: en el tramo 1 no hay valor, y en el tramo 2 los tramos son anchos y no premian apilar; (5) la obra que aparece sin aviso: fantasma un día antes, "¿Por qué?" y Quitar.

#### Ficha 1 · El jergón (la cama)

| Campo | Qué es |
| --- | --- |
| Vista | Un **jergón** de tallos en el suelo: óvalo bajo, color paja, objeto de casilla. Quien duerme en él se ve **acostado, con manta y almohada** (la pose de dormir de hoy). Quien duerme en la piedra se ve **acurrucado**, de lado, sin almohada y tapado con su túnica (pose nueva). De noche, una captura dice cuántos tienen lugar sin leer nada |
| Mecánica | Dormir en jergón da "Durmió en una buena cama" (+3, deja de estar pendiente); en la piedra, "Durmió sobre la piedra pelada" (−4), solo si de verdad no había lugar. El jergón se hace con los **tallos y raíces que ya se juntan para el fuego** (2 de combustible por jergón): si el combustible está bajo su reserva, **el fuego va primero** y la causa lo dice ("Sin tallos de sobra: el fuego va primero"). Nunca pegado a la hoguera (las chispas ya queman lo que está al lado) ni en un paso |
| Reemplaza / si se pierde | Reemplaza dormir donde se cae; la pose acurrucada sigue para quien no tiene lugar (recién llegados, la primera noche). No depende de un saber, así que no se olvida: la cama es más vieja que cualquier saber de la colonia (Border Cave, Sibudu). *Después:* el jergón se aplasta en una estación y se rehace solo (obra "reparar"); uno quemado deja "El fuego quemó el jergón de Bruni" |
| Historia | Mito para la tradición (propio): *"La primera cama fue una hierba amarga que los bichos no querían; quien durmió en ella soñó con la roca."* *Después:* con "Hierba de la herida", jergones con hierba olorosa que espantan los bichos (y el gancho de una plaga de bichos en los jergones viejos para los sucesos raros) |
| Momento | El de la primera noche en lugar propio (ficha 2) |
| Era y fase | Piedra Viva; 6a, tramo 1 |
| Costo | Un objeto de casilla (unos 8 bytes); la pose acurrucada es una variante más en la caché de la hoja de cada enano (`dwarfSheet`) |

#### Ficha 2 · El rincón para dormir y el corro del fuego

| Campo | Qué es |
| --- | --- |
| Vista | Dos formas, de la más simple a la más íntima. **El corro del fuego:** jergones comunes en anillo alrededor de la hoguera, a 2 o 3 casillas (dentro de la luz, nunca pegados), como las camas a cada lado del hogar de Skara Brae: es el dormitorio común. **El rincón:** un hueco de 1 × 2 cavado desde una galería, con su jergón dentro y una abertura; el de una pareja, **nicho** de 2 × 2; con hijos, 2 × 3 (el jergón chico pegado al de la madre). La tarjeta de casilla dice "Rincón de Bruni · lo cavó Ovo el año 1 · Cerca del calor · fuera del paso" |
| Mecánica | Rincones y nichos quedan **fuera del paso** (en ramas sin tránsito) y **lejos del ruido** (cantera o excavación activa), como el ruido que corta el sueño en Dwarf Fortress; cavarlos suma al cupo de lugar y deja piedra. Las parejas pasan del corro a un nicho propio (5 noches entre todos lo disparan). **"Aquí dormía":** cuando alguien muere, su jergón se **enrolla** y el rincón queda vacío 10 días antes de repartirse; la tarjeta lo dice |
| Reemplaza / si se pierde | El corro queda siempre para solteros y recién llegados (como aconseja la wiki de Dwarf Fortress); el rincón no reemplaza al corro, lo vacía de a poco. Un rincón abandonado sigue siendo hueco: lo cavado no se tapa |
| Historia | En la biografía: "Dormía en el rincón que cavó {b}" o "en el nicho que cavó su padre". *Después:* el primer rincón de la colonia recibe nombre en la lengua; con "Cuerda trenzada", la cortina en la abertura (la intimidad de la cama cerrada) |
| Momento | **Primera noche en lugar propio:** al alba siguiente, tira "Bruni durmió en su propio rincón, el primero de la colonia." + **Ver** + brillo de un día sobre el jergón. Deja hecho en la crónica |
| Era y fase | Piedra Viva; 6a, tramo 1 (nichos más grandes con "Galería apuntalada") |
| Costo | La habitación no se guarda: se deduce con el relleno de 64 casillas; el reparto es O(personas) al día |

#### Ficha 3 · El reparto del alba (cama asignada a diario)

| Campo | Qué es |
| --- | --- |
| Vista | No se anima nada: lo que se ve es **dónde amanece cada uno**. En la ficha, una línea **"Su lugar"** que se toca y lleva la cámara al jergón: "Duerme en su rincón, junto al fuego", "Duerme en el corro del fuego", "Duerme en el nicho de Durna, con Ovo y sus dos hijos", "Duerme con su madre", "No tiene lugar: duerme en la piedra". Si alguien se muda, una línea en la barra **con el motivo** ("Ovo y Durna pasan al nicho nuevo: ya son pareja"); si no cambia nada, silencio |
| Mecánica | Una vez al alba, con reglas fijas y en orden de id: parejas juntas, niños con su madre (o su padre), ancianos y heridos más cerca del fuego, solteros al corro hasta tener rincón, nadie se muda sin motivo (unión, nacimiento, muerte, crecer). *Después (tramo 2 o 6e):* **la vela**: quien duerme más cerca del fuego despierta a medianoche a echarle tallos (el "primer sueño" y el "segundo sueño" de antes de la industria); se ve un enano sentado junto a la hoguera de noche, y por eso los ancianos, que duermen menos, quieren ese lugar |
| Reemplaza / si se pierde | Reemplaza asignar camas a mano (Dwarf Fortress, Songs of Syx). No se olvida |
| Historia | Solo los cambios con historia van a la crónica, nunca el reparto de cada día: la pareja que estrena nicho, el hijo que deja el rincón de la madre al crecer |
| Momento | No tiene uno propio: lo pone el primer rincón (ficha 2) |
| Era y fase | Piedra Viva; 6a, tramo 1. Rango y rasgos desde la fase 7 |
| Costo | O(personas) una vez al día; un entero por persona (su lugar) en el bloque `obras` |

#### Ficha 4 · El fantasma de obra (y Quitar, No aquí)

| Campo | Qué es |
| --- | --- |
| Vista | **Contorno de puntos** (no rayas) color hueso que sigue la forma exacta de la obra, con la obra dentro al 40 % y el ícono 9 × 9 de "obra sola" en una esquina. Se distingue de las tres cosas punteadas que ya hay: la selección al arrastrar (rectángulo de rayas con relleno y medida), el borde de luz de la hoguera (círculo naranja) y el peligro bajo una fiera (elipse roja). Sobre roca, el contorno va sobre la roca con una sombra del hueco. Aparece **al atardecer del día antes**, con una línea en la barra ("Mañana cavan un rincón para Bruni") y un contador con el ícono en la barra (obras solas en marcha). **"No aquí"** se ve como un rayado cruzado ocre, tenue siempre y fuerte al elegir la herramienta, con el ícono ⊘ en las casillas del borde: así el jugador recuerda por qué ahí no hacen nada |
| Mecánica | Tocar el fantasma abre su tarjeta: el estado ("mañana", "cavando", "falta el jergón"), **¿Por qué?** (la necesidad: "Bruni durmió en la piedra 2 de las últimas 3 noches") y **¿Por qué aquí?** (las dos reglas que más pesaron: "Cerca del calor · fuera del paso"). Botones de 44 px: **Quitar** y **No aquí** (Mover y Así no, después). *Quitar un fantasma:* no se cava, esas casillas no se vuelven a proponer en un año, y la barra dice "Buscarán otro sitio mañana" (la necesidad sigue: es verdad). *Quitar una obra hecha:* se levanta el jergón (los tallos vuelven) y la tarjeta avisa "Lo cavado no se tapa: el hueco queda libre". *No aquí:* se pinta arrastrando, como excavar; la tarjeta de casilla dice "Aquí no hacen obras solas · lo marcaste el año 2" con el botón **Permitir**. **Si no queda dónde** (todo prohibido, en el paso o junto al agua), sale un pendiente con la causa, nunca un silencio: "No hay dónde hacer rincones: lo cercano está prohibido o es paso" (cimiento 16) |
| Reemplaza / si se pierde | Nada viejo: es la cara de toda obra sola de aquí en adelante (despensa, leña, tumbas y obras de sueño usan el mismo fantasma) |
| Historia | Quitar y No aquí no van a la crónica (son órdenes del jugador, no hechos de la colonia). La crónica guarda quién cavó cada obra |
| Momento | **Primera obra sola:** al aparecer el primer fantasma, tira "La colonia decidió sola su primera obra: un rincón para Bruni." + **Ver**, y la pista nueva de la tabla de textos. Al terminar la obra, hecho en la crónica |
| Era y fase | Todas; 6a, tramo 1 |
| Costo | El fantasma se dibuja por cuadro solo en pantalla (6 por día como mucho, por el tope de obras); "No aquí" es un bit por casilla en los bloques que tienen alguna |

#### Ficha 5 · Las sugerencias de los enanos (carta de propuesta; después, deseos)

| Campo | Qué es |
| --- | --- |
| Vista | La **carta** con el fantasma de la obra en el mapa detrás (la cámara lo encuadra sin moverse a la fuerza: botón Ver). La primera es el **rincón de tallado**: una piedra plana de yunque con lascas claras alrededor y un percutor, junto a la hoguera pero no pegado. Una vez aceptado, quien lo pidió **talla allí** (se lo ve en su rincón, no en el borde del fuego) |
| Mecánica | Quién: quien más camina por piedra para tallar (gana quien cumple más condiciones). Botones **Sí / Mover / No**; al decir No, la casilla "No pedir esto en un año". Ritmo: una carta de propuesta por día como mucho y una por persona por estación. Aceptar: "Le dieron el rincón que pidió" (+, quien pidió). Rechazar: "Le negaron el rincón que pidió" (−, chico, solo si tocaba un valor suyo) y queda un **gancho** para los sucesos raros. La **primera** carta de propuesta lleva al pie el ajuste "¿Cuánto hacen solos?" |
| Reemplaza / si se pierde | Reemplaza tallar en el borde de la hoguera (sigue para quien no tiene rincón). Si se pierde "Lasca y filo", el rincón queda con sus lascas y nadie talla en él |
| Historia | Aceptado: hecho en la crónica con quién lo pidió. Rechazado: sin hecho, pero el gancho dura ("Hace 9 años le negaron el rincón") |
| Momento | Ninguno extra: la carta ya es el momento |
| Era y fase | Piedra Viva; 6a, tramo 1 (una carta). Los **deseos** en Pendientes y las demás cartas, tramo 2 |
| Costo | Una propuesta pendiente en el bloque `obras`; la carta se arma al mostrarse |

#### Ficha 6 · El ajuste "¿Cuánto hacen solos?"

En el menú y al pie de la primera carta de propuesta. Tres niveles con una línea cada uno: **Preguntan todo** ("Solo reparan y entierran; lo demás te lo piden"), **Lo básico solos** ("Se hacen sus camas y lo de cada día", por defecto) y **Hacen mucho** ("También lo que nadie rechazó en un año"). Se ve qué nivel hay por el ícono de "obra sola" de la barra (vacío, medio, lleno). Es el "un solo interruptor" de la zona hogar de RimWorld, pero con tres posiciones y dicho en palabras.

#### Textos propuestos

| Dónde | Texto |
| --- | --- |
| Barra (fantasma) | "Mañana cavan un rincón para {a}" · "Mañana tienden un jergón junto al fuego" · "Cavando el nicho de {a} y {b}" · "Buscarán otro sitio mañana" |
| Barra (reparto) | "{a} y {b} pasan al nicho nuevo: ya son pareja" · "{a} pasa al corro: ya no es un niño" · "{a} duerme junto al fuego mientras sana" |
| ¿Por qué? (causa, ≤ 120) | "{a} durmió en la piedra 2 de las últimas 3 noches." · "Anoche 3 durmieron en la piedra y no queda lugar libre." · "{a} y {b} duermen entre todos desde que se juntaron." · "Con {a}, la familia de {b} ya no cabe en su nicho." · "Sin tallos de sobra: el fuego va primero." |
| ¿Por qué aquí? (etiquetas) | "Cerca del calor" · "Dentro de la luz" · "Fuera del paso" · "Lejos de la cantera" · "Roca seca" · "Junto a su familia" · "Cerca de la piedra" |
| Tarjeta | "Rincón de {a} · lo cavó {b} el año {n}" · "Aquí dormía {a}. Queda vacío unos días más." · "Lo cavado no se tapa: el hueco queda libre." · "Aquí no hacen obras solas · lo marcaste el año {n}" |
| Pendiente | "No hay dónde hacer rincones: lo cercano está prohibido o es paso." |
| Ficha, "Su lugar" | "Duerme en su rincón, junto al fuego" · "Duerme en el corro del fuego" · "Duerme en el nicho de {b}, con {c} y sus dos hijos" · "Duerme con su madre" · "No tiene lugar: duerme en la piedra" |
| Ánimo (≤ 40) | Ya existen "Durmió en una buena cama" (+3) y "Durmió sobre la piedra pelada" (−4). Nuevos: "Durmió en el corro, entre todos" (+1) · "Le dieron el rincón que pidió" (+4, un día y medio) · "Le negaron el rincón que pidió" (−2) |
| Carta de propuesta | Título (31): "Bruni pide un rincón de tallado". Texto: "Bruni quiere tallar en un rincón suyo junto a la hoguera, con las lascas a mano. Lo cava en 2 días y no cuesta comida." Causa: "Bruni camina 40 casillas por piedra para cada herramienta." Botones: Sí · Mover · No. Pie: "¿Cuánto hacen solos? Lo básico solos ▸" |
| Momento: primera obra sola | "La colonia decidió sola su primera obra: un rincón para {a}." + Ver |
| Momento: primera noche propia | "{a} durmió en su propio rincón, el primero de la colonia." + Ver |
| Pistas | `pista_fantasma` (momento: primer fantasma): "Lo punteado lo harán tus enanos mañana. Tócalo para ver por qué; si no te gusta, Quitar." · `pista_no_aqui` (momento: primer Quitar): "¿No quieres obras solas en un lugar? Con ⊘ No aquí lo pintas, como al excavar." |
| Crónica: primera obra sola (≤ 100) | "Sin que nadie lo mandara, {a} cavó el primer rincón para dormir." · "Nadie dio la orden: {a} vio a {b} dormir en la piedra y le cavó un rincón." · "La colonia empezó a hacerse sus lugares: el primero lo cavó {a}." |
| Crónica: primer lugar propio | "{a} durmió por primera vez en un rincón suyo, el primero de la colonia." · "Esa noche {a} no durmió en la piedra: tenía rincón propio, el primero de todos." · "{a} estrenó el primer rincón de la colonia." |
| Crónica: familia | "{a} y {b} estrenaron un nicho para los dos." · "{a} y {b} ya no duermen entre todos: tienen su nicho." · "{a} dejó el rincón de su madre y durmió por primera vez en el corro." |
| Crónica: sugerencia aceptada | "{a} armó su rincón de tallado junto a la hoguera, como había pedido." · "A {a} le dieron el rincón de tallado que pedía." |
| Biografía | "Dormía en el rincón que cavó {b}." · "Dormía en el nicho que cavó su padre." · "Pidió un rincón para tallar y se lo dieron." · "Pidió un rincón para tallar y se lo negaron." |
| Tradición (mito) | "La primera cama fue una hierba amarga que los bichos no querían; quien durmió en ella soñó con la roca." |

Las frases de "primera vez" se usan una sola vez por partida (como los hitos). Ninguna dice algo que la simulación no hizo: si el rincón lo cavó otro que el que lo usa, va la forma con {b}.

#### Encargo de dibujos

Todo en `src/art/`, de 12 × 12 como el resto, visible en `art.html` y con su prueba en gris y con daltonismo (`docs/experiencia/visual.md`).

| Sprite | Familia | Silueta y color, en palabras | Variantes | Tramo |
| --- | --- | --- | --- | --- |
| Jergón | Objeto de casilla | Óvalo bajo y ancho en los 7 px de abajo, color paja con trazos más claros (los tallos) y borde oscuro; horizontal, para no confundirse con el huerto (hileras) ni con la hoguera (vertical). En gris se separa del suelo por el borde | Fresco; aplastado (más plano y pardo, después) | 1 |
| Jergón de pareja | Objeto de casilla | Dos medias piezas que se unen (izquierda y derecha) en un solo jergón ancho | — | 1 |
| Jergón chico | Objeto de casilla | Medio jergón pegado al de la madre | — | 1 |
| Jergón enrollado | Objeto de casilla | Cilindro atado con una cuerda, en una esquina: "aquí dormía" | — | 1 |
| Enano acurrucado en la piedra | Lo que llevan (pose) | De lado, rodillas al pecho, sin almohada ni manta, la túnica tapando; un tono más oscuro que la pose en jergón. Debe distinguirse a simple vista de **dormir en jergón** (manta y almohada) y de **muerto** (brazos abiertos, gris) | — | 1 |
| Fantasma | Regla de dibujo | Puntos color hueso de 1 px de arte cada 2, por el borde del molde; la obra dentro al 40 %; sobre roca, la sombra del hueco | — | 1 |
| Ícono "obra sola" | Ícono 9 × 9 | Un jergón chico visto de lado con una chispa encima; vacío, medio o lleno según el ajuste | 3 | 1 |
| Ícono "No aquí" | Ícono 9 × 9 | Círculo tachado | — | 1 |
| Rayado "No aquí" | Marca de casilla | Rayas cruzadas finas en ocre apagado, al 35 %; más fuertes con la herramienta elegida | 2 intensidades | 1 |
| Rincón de tallado | Objeto de casilla | Piedra plana de yunque con 3 o 4 lascas claras alrededor y un percutor redondo | 2 | 1 |
| Ícono "rincón de tallado" | Ícono 9 × 9 | Lasca y percutor | — | 1 |
| Sonidos (`src/audio/`) | — | Crujido suave de tallos al tender un jergón; para la primera noche propia, un soplo bajo, sin fanfarria | — | 1 |
| Enano en vela | Pose | Sentado de espaldas junto a la hoguera, de noche | — | Después |
| Cortina | Objeto de casilla | Tela colgada en la abertura del nicho | — | Después |

#### Lo que todavía no se ve de la 6a (lista para el cierre)

Al escribir estas fichas no había código de la 6a en el repositorio. *Estado al cierre de la fase 6 (19 de diciembre de 2026): todas las filas del tramo 1 están hechas; quedan en deuda la 18, el nombre en la lengua de la 20 y la 21.* Al cerrar, el agente de vista marca cada fila con una captura (de noche en el día 1 y en el día 10 de una partida sin órdenes, y con el fantasma a la vista). Una fila de tramo 1 sin hacer y sin justificación en `docs/decisiones.md` es P0 (cimiento 19).

| Id | Qué tiene que verse | Tramo | Cómo se comprueba | Estado |
| --- | --- | --- | --- | --- |
| V6A-01 | Jergones en el mapa, bajo los que duermen | 1 | Captura de noche, día 10 | Hecho (cierre de la fase 6, `fase-6-vista.md`) |
| V6A-02 | Pose acurrucada en la piedra distinta de la pose en jergón | 1 | Capturas de noche, día 1 y día 10, lado a lado | Hecho (6e, tajada 2; `fase-6-vista.md`) |
| V6A-03 | Corro del fuego: jergones comunes en la luz, ninguno pegado a la hoguera | 1 | Captura junto a la hoguera | Hecho (`fase-6-vista.md`) |
| V6A-04 | Rincón y nicho cavados con su jergón; la tarjeta de casilla dice de quién, quién lo cavó y por qué ahí | 1 | Captura de la tarjeta | Hecho (6a-2: `?demo=obras` caso "bajo"; la tarjeta se titula con la obra y dice su cuarto) |
| V6A-05 | "Su lugar" en la ficha, que lleva la cámara al jergón | 1 | Captura de la ficha | Hecho en el código (`people-ui.ts`); sin captura en el cierre |
| V6A-06 | Fantasma de puntos un día antes, con línea en la barra y contador | 1 | Captura al atardecer | Hecho (`fase-6-vista.md`) |
| V6A-07 | Tarjeta del fantasma con ¿Por qué? y ¿Por qué aquí? verdaderos, y Quitar y No aquí de 44 px | 1 | Captura en 384 px; la prueba vuelve a evaluar la causa | Hecho (`fase-6-vista.md`) |
| V6A-08 | "No aquí" visible (rayado) y "Permitir" en la tarjeta de casilla | 1 | Captura | Hecho (caso "prohibido" de `?demo=obras`) |
| V6A-09 | Aviso cuando no hay dónde construir, con causa | 1 | Partida armada con todo prohibido | Hecho (6a-2: caso "prohibido"; a los dos días lo reemplaza el deseo de una sala nueva) |
| V6A-10 | Momento de la primera obra sola (tira, Ver, pista) | 1 | Captura del día del primer fantasma | Hecho (cierre 6a: momento de la 6e, pista `pista_obras`) |
| V6A-11 | Momento de la primera noche propia, con brillo de un día | 1 | Captura del alba siguiente | Hecho (cierre 6a) |
| V6A-12 | Hechos en la crónica: primera obra sola, primer lugar propio, pareja que estrena nicho | 1 | Lector de la crónica tras 30 días | Hecho, con `HechoTipo.Otro` (`fase-6-vista.md`) |
| V6A-13 | Carta del rincón de tallado con su fantasma y Sí / Mover / No; tras el Sí, el rincón en el mapa y quien lo pidió tallando allí | 1 | Capturas de la carta y del rincón | Hecho (6a-2: ahora talla allí solo quien lo pidió; los demás, en el borde del fuego) |
| V6A-14 | Ajuste de tres niveles en el menú y al pie de la primera carta, y el ícono de la barra que lo muestra | 1 | Captura | Hecho (cierre 6a) |
| V6A-15 | La mudanza con motivo, en la barra | 1 | Partida con una unión | Hecho (6a-2: caso "union") |
| V6A-16 | "Aquí dormía": jergón enrollado y rincón vacío unos días | 1 | Partida con una muerte | Hecho (6a-2: caso "muerte"; en un nicho compartido se enrolla solo su jergón) |
| V6A-17 | Pensamiento "Durmió en el corro, entre todos" en el panel de ánimo | 1 | Captura del ánimo | Hecho (pensamiento propio del corro, `fase-6-vista.md`) |
| V6A-18 | Jergón aplastado que se rehace; jergón quemado | Después | — | Deuda |
| V6A-19 | Lente de cuartos; función "revuelta" con su motivo | Después (tramo 2) | — | La función revuelta está (6a-2, ficha 7) y se lee en la tarjeta. Tramo 2 (2026-12-19): el cuarto de la tarjeta abierta se tiñe del color de su tramo de calidad, y la tarjeta dice el tramo con su porqué; la lente de todos los cuartos a la vez sigue en deuda |
| V6A-20 | Nombre en la lengua del primer rincón; Mover y Así no; deseos en Pendientes | Después (tramo 2) | — | Mover, Así no y deseos: hecho (6a-2, fichas 8 y 9). El nombre en la lengua sigue en deuda |
| V6A-21 | La vela de medianoche; hierba olorosa contra bichos; cortina; mito de la primera cama en la tradición | Después (tramo 2 o 6e) | — | Deuda |

### Fichas de la fase 6a-2: cuartos, Mover, Así no y deseos

Lo nuevo de la 6a-2 (decisión "Fase 6a-2", 2026-12-18). Mismo formato corto que las fichas de la 6a.

#### Ficha 7 · El cuarto deducido (cimiento 13d)

| Campo | Qué es |
| --- | --- |
| Vista | En la tarjeta de una cama hecha, y del suelo de un cuarto: 🚪 **"Dormitorio de Durna y Ovo"**, "Dormitorio común", "Dormitorio común, junto al fuego", "El corro del fuego", "Taller de tallado de Bruni" o "Cuarto revuelto", con **¿Por qué?** (lo que lo hace ese cuarto) y **Al dormir** (el pensamiento que da). Sin dibujo nuevo: el cuarto es lo que ya se ve |
| Mecánica | Se deduce del espacio, no se marca. Bajo tierra, un relleno desde la cama por el suelo caminable que no cruza las **bocas** (un paso de una casilla o una escalera): si cierra en ≤ 64 casillas con ≤ 4 bocas es un cuarto. Con las camas de un solo hogar, dormitorio de ese hogar ("Durmió en una buena cama", +3); de varios hogares o con una hoguera adentro, común ("Durmió en el dormitorio común", +1); con el rincón de tallado y camas, revuelto (+1); sin camas y con el rincón, taller. En la superficie no hay techo: al raso, o el corro si está en la luz de la hoguera |
| Reemplaza | El efecto de dormir lo daba el tipo de obra (nicho = buena cama); ahora lo da el cuarto donde está la cama |
| Historia | Nada nuevo: el cuarto no es un hecho. Los hechos siguen siendo las obras |
| Costo | No se guarda: es una función del mapa y de las obras. Caché por cama que se invalida con el registro de casillas (`tileLog`); 0,003 ms por cama con caché |

#### Ficha 8 · Mover y Así no, para lo que hacen solos

| Campo | Qué es |
| --- | --- |
| Vista | En la tarjeta de un jergón (hecho o no) y de un rincón o nicho sin empezar: **↔ Mover**, que pide el próximo toque en el mapa (la barra dice qué tocar y, si no sirve, por qué). Abajo, **Así no** ("Que no hagan jergones solos: te los pedirán"); pasado a pedido, **Que lo hagan solos**. La lista de lo pasado a pedido está en el ajuste "¿Cuánto hacen solos?" |
| Mecánica | Mover vale como sí y deja "Donde lo pusiste tú" como su por qué. Un jergón va a suelo libre alcanzable; un hueco, a roca junto a una galería, con la misma forma que buscó la colonia. Así no es por tipo de obra (jergones; rincones y nichos): lo que esté sin empezar espera tu sí; lo empezado sigue. Quitar y No aquí siguen, ahora como botones secundarios (REV6A-11) |
| Historia | Ninguna |
| Costo | Los tipos pasados a pedido en el bloque `obras` |

#### Ficha 9 · Los deseos: la sala nueva y la hoguera

| Campo | Qué es |
| --- | --- |
| Vista | **Sala nueva:** en Pendientes, "Ruda y 3 más piden que caves una sala nueva: ya no cabe nadie más cerca del fuego. Lo decides tú: marca dónde excavar…". **Hoguera:** una carta "Mirta pide fuego en su nivel" con Sí / Mover / No; el fantasma es un anillo de piedras con la llama apenas dibujada |
| Mecánica | Lo trascendental lo decide el jugador (cimiento 13). La sala la piden quienes quedaron sin sitio dos días seguidos; si en cinco días nadie cava, les pesa ("Pidió una sala y nadie la cavó", −2); se cumple sola cuando vuelve a haber sitio. La hoguera la pide el mayor de quienes duermen en un nivel sin hoguera encendida (3 adultos o más, 3 días seguidos); Sí la arma si hay piedra ("Le dieron lo que pidió", +3); No: no la piden en un año. Como mucho una carta de propuesta por día; el rincón de tallado va primero |
| Historia | La hoguera pedida y armada es un hecho en la crónica, con quién la pidió |
| Costo | Unos números en el bloque `obras`; una cuenta por nivel una vez al día |

#### Ficha 10 · "Aquí dormía" en un lugar compartido, y el rincón de tallado de quien lo pidió

| Campo | Qué es |
| --- | --- |
| Vista | En un nicho de pareja o de familia, al morir uno se enrolla **solo su jergón** (el otro sigue durmiendo al lado); la tarjeta dice "Aquí dormía Olaf. Su jergón sigue enrollado unos días." El rincón de tallado: allí talla solo quien lo pidió |
| Mecánica | Cada cama recuerda quién durmió en ella la última vez; al morir, esa cama queda enrollada diez días y nadie la toma. El trabajo de tallar en el rincón es del dueño: si lo suelta, se borra, así nadie más lo toma |
| Historia | En la biografía: "Olaf dormía en el nicho que cavó Ivar." |
| Costo | Dos listas cortas por obra en el bloque |

#### Ficha 11 · La llegada y quien no llega

| Campo | Qué es |
| --- | --- |
| Vista | El primer día, la barra: "Hoy tienden jergones para los que llegaron: lo punteado es su lugar". En Pendientes, si alguien con lugar duerme lejos tres noches: "Bruni no llega a su jergón: trabaja tan lejos que duerme donde lo agarra el sueño" |
| Mecánica | REV6A-07: la vuelta del día corre entera en la mañana del primer día (una sola vez, con la colonia chica), con la necesidad "llegaron sin lugar"; el fantasma dura un cuarto de día y duermen en lo suyo la primera noche. AUD6A-08: quien no llega a su cama no cuenta como "sin lugar" ("No llegó a su lugar: durmió lejos", −2) |
| Historia | "Nadie dio la orden: el primer día, Ivar tendió un jergón para los que llegaban." |
| Costo | Un contador por colono en el bloque |

#### Ficha 12 · Talleres deducidos y calidad de los cuartos (tramo 2, primera parte)

| Campo | Qué es |
| --- | --- |
| Vista | La tarjeta de un cuarto dice su **tramo** con color (pelado, sencillo, cuidado, digno), "¿Por qué sencillo?" con lo que sumó y restó, lo que falta para subir y lo que da al despertar; mientras está abierta, el suelo del cuarto se tiñe de ese color. La tarjeta del rincón de tallado y la de la hoguera dicen el **grado del taller** ("Tallan en el borde del fuego", "Fogón", "Cocina", "Cocina completa"), el lugar para la calidad (−2 a +2) y "Le falta: …" |
| Mecánica | El cuarto sin camas también tiene función: con el rincón, taller; con la hoguera, cocina; con estantes o vasijas, despensa. Calidad por espacio por cabeza, paredes (tierra, agua), luz (fuego o luz fría) y cosas adentro (y tumbas). Digno: "Una sala digna de los ancestros" (+5) al despertar; pelado: "Le pesa vivir entre escombros" (−4). El grado del taller son los puntos de lugar de la regla 5 de "Elaboración", que la 6g suma a la calidad de lo que se hace |
| Reemplaza | Nada: los dos pensamientos de "salas y belleza" dejan de estar pendientes |
| Historia | Ninguna nueva: el cuarto y el taller no son hechos; lo son las obras |
| Costo | No se guarda. 0,02 ms por cuarto de 63 casillas con la geometría en caché; se calcula al despertar y al mirar |

#### Ficha 13 · El menú 🔨 Construir: Demoler, Pulir y Muro (2026-12-19)

Decisión en `docs/decisiones.md` ("Menú de construcción: Demoler, Pulir y Muro", 2026-12-19). Código: `src/core/systems/construir.ts`, textos en `src/content/construir.ts`, marcas en `src/client/construir-draw.ts`.

| Campo | Qué es |
| --- | --- |
| Vista | La barra queda en **cuatro botones**: Elegir, Excavar, 🔨 Construir y Cancelar. Construir abre un menú de 340 px con tres pestañas de 44 px (⛏ Roca: Escalera, Muro y Pulir; 🌱 Campo: Huerto y Acequia; 🔥 Hogar: Hoguera) y **🗑 Demoler** fijo abajo, en rojo. Cada renglón dice su costo y, si no se puede, por qué ("hace falta saber Piedra pulida", "sin piedra"). El Muro lleva una ficha con el **material** elegido y cuántas piedras hay de él (por defecto, el más abundante). En el mapa: Demoler es una **X roja** con borde; Pulir, destellos; Muro, ladrillos fantasma; la pared o el suelo pulido tiene un brillo fino. La tarjeta de casilla dice "Muro de granito", "Pared pulida" o la orden pendiente con "✖ Cancelar la orden" |
| Mecánica | **Demoler** desarma lo hecho o puesto (huerto, hoguera, escalera, acequia, obras solas, muros) y devuelve **la mitad de la piedra, redondeada hacia arriba**; lo que no lleva piedra (vasijas, repisas, tiestos) **se muda** a otro lugar junto al fuego. Un muro hecho se demuele como roca: la orden es la de cavar y devuelve lo mismo. La roca viva no se demuele ("se abre con ⛏ Excavar"). La única escalera entre dos niveles no se quita. Lo que duele pide una confirmación liviana (cama con dueño, huerto sembrado, la única hoguera, acequia entera). **Pulir** (saber Piedra pulida, era 2) alisa paredes y suelo: con la mitad de las paredes o del suelo pulidos, el cuarto suma un punto de calidad por cada uno. **Muro** levanta roca en una casilla abierta con 2 piedras del material elegido. Lo hace quien sepa de construcción (Pulir: artesanía) |
| Reemplaza | El "🗑 Quitar hoguera" de la tarjeta (ahora es Demoler); la Escalera deja la barra y entra al menú |
| Historia | Un renglón en el registro ("desarmó el huerto", "levantó un muro", "pulió la pared"); no son hechos de la crónica |
| Costo | Bloque `construir` chico (reserva por material, muros, pulidas, órdenes); sistema diario y la reserva se cuadra en un `settleHook`. Nada del tamaño del mapa |
| Pendiente (tramo 2) | ~~**Suelo** (enlosar con material), grabar, que la cuadrilla N1 haga estas órdenes, y que Quitar de la acequia y de las obras pase por un colono~~ Hecho: ver Ficha 13b |

#### Ficha 13b · Suelo, Grabar y un solo camino para quitar (menú 🔨, tramo 2, 2026-12-19)

Decisión en `docs/decisiones.md` ("Menú de construcción, tramo 2"). Mismo código que la Ficha 13.

| Campo | Qué es |
| --- | --- |
| Vista | En ⛏ Roca, una fila nueva **▦ Suelo** ("1 🪨 de granito por casilla · suelo de piedra") bajo el Muro, que comparte con él la ficha del **material**. Pulir dice "luego se graba". La tarjeta de una pared o un suelo pulidos ofrece **🖋 Grabar**; grabada, dice "🖋 Grabado por Hilda el año 3: «El invierno de las brasas», un relato de la tradición". La de una losa: "▦ Suelo de losas de granito". En el mapa: marca de Suelo, cuadrícula punteada sobre arena; de Grabar, un cincel con chispa de oro; la losa hecha, el tono de su material con juntas corridas; el grabado, una espiral tallada con borde de luz. La tarjeta de la obra sola cambia "Quitar" por **🗑 Demoler**, y la del agua ya no tiene "Quitar la acequia" (queda el 🗑 Demoler de la casilla) |
| Mecánica | **Suelo**: 1 piedra del material por casilla, sin saber, construcción. Suelo de piedra: se puede pulir; con la mitad del suelo enlosado o pulido, +1 a la calidad. Demoler la losa devuelve su piedra con su material. **Grabar**: solo sobre lo pulido, artesanía; quien graba elige el tema de los relatos que sabe o de lo notable de la crónica; +1 por grabado (hasta 2), con el tema en "¿Por qué?". **La cuadrilla N1** hace las cinco órdenes. La **hoguera demolida** devuelve lo que le quedaba de fuego en tallos. Quitar una obra o una acequia es siempre Demoler: un colono la desarma (lo fantasma se va al instante) |
| Reemplaza | "Quitar" de la obra sola y "Quitar la acequia" (ahora Demoler); la orden `quitar_acequia` del núcleo |
| Historia | El grabado guarda autor, año y tema: la tradición y la crónica quedan en la piedra de los cuartos; el registro dice "Hilda grabó en la pared: «…»". No es un hecho nuevo de la crónica (ya lo es lo que cuenta) |
| Costo | Dos mapas chicos en el bloque `construir` (losas, grabados); el tema se elige al terminar (tres relatos y tres hechos); la calidad mira los vecinos del cuarto una vez más, solo al despertar y al mirar |
| No entra | Puertas y puentes: sin mecánica que los pida todavía (cuartos sin puertas, sin temperatura por cuarto ni asaltos; el agua por cuencas). Puerta con la chimenea o los asaltos; puente con las rutas y el peaje (era 4) |

#### Ficha 15 · El plano de la colonia (2026-12-22, antes del código)

Pedido de David (22 de diciembre de 2026): *"que tengan una estructura fluida en el diseño de la base, que no sea en cualquier parte, deberíamos tener un diseño base autogenerado según los espacios que los aldeanos puedan seguir en base a las condiciones que tienen actualmente"*. Decisión en `docs/decisiones.md` ("El plano de la colonia", 2026-12-22). Código: `src/core/systems/plano.ts`, textos en `src/content/plano.ts`, dibujo en `src/client/plano-draw.ts` (cargado con `import()`). La otra mitad del pedido, que cada obra elija su sitio por condiciones (`evaluarSitio`), es la rama `sitio-ideal`; esta ficha es el **dónde grande** y aquella el **dónde chico**.

**Qué ya había (auditoría).** El planificador de `obras.ts` busca sitio casilla por casilla alrededor de **un ancla** (la hoguera encendida más cerca de la colonia), a 10 casillas como mucho, con seis reglas (calor, abrigo, paso, agua, bajo tierra, lo que puso el jugador): sirve para el jergón y el nicho, pero cada obra mira solo su vecindad y el resultado es un anillo alrededor del fuego que crece "donde cabe". No hay zonas: el cuarto se **deduce** después (ficha 7) y el taller también (ficha 12); los objetos del saber (`vista.ts`: estantes, vasijas, horno, repisa) se ponen a 2–6 casillas de la hoguera más vieja, contra la roca. La despensa cavada, el montón de leña, las tumbas apartadas y el paso ancho siguen pendientes (cimiento 13, tramo 2). La "lente de cuartos" de la regla "Con el dedo" pinta un cuarto de a uno. Faltaba lo que pide David: **un esquema de toda la colonia** que diga dónde va cada cosa antes de que exista y que todos sigan.

| Campo | Qué es |
| --- | --- |
| Vista | En el menú 🔨, una fila fija **🗺 Plano** (encima de Demoler) que prende y apaga la **capa del plano**. Prendida, el nivel visible se tiñe por **parcelas de 5 × 5** en color tenue (alfa 0,16, borde fino del mismo color), con el nombre de la zona en letra de 12 px en la primera parcela de cada grupo: **Núcleo** (ámbar: hoguera y comedor), **Dormitorios** (azul), **Despensa y leña** (ocre), **Talleres** (gris piedra), **Huertos** (verde), **Agua** (celeste), **Tumbas** (violeta apagado). Los **pasillos** son dos ejes punteados que salen del núcleo en cruz. **Lo próximo** (la parcela de reserva donde crecerá lo que más falta) va con borde punteado y "+" en vez de color lleno: es el fantasma del plano. Apagada, no se ve nada (no estorba). Tocar una parcela con la capa prendida abre su tarjeta: "🗺 Zona de dormitorios" + **¿Por qué aquí?** (dos causas: "En la luz de la hoguera · lejos del agua"), y los botones **⊘ Aquí no** (o **Permitir** si ya se vetó) y **↺ Rehacer el plano** (con confirmación). Con la capa apagada la tarjeta de la casilla no cambia |
| Mecánica | **Cómo se genera:** una vez por día (a la hora fija del sistema `plano`) y tras cada orden del plano. Origen: el **núcleo** (la casilla de la primera hoguera encendida que vio el plano; sin hoguera, el campamento). La rejilla son parcelas de 5 × 5 centradas en el núcleo, a ±R parcelas (R = 6 más 1 por cada 40 enanos, tope 12), en el nivel del núcleo y los dos vecinos. Cada parcela lleva un resumen barato en enteros: suelo, roca, mena, agua a 2 casillas, huertos, escaleras, hogueras, camas hechas, marcas del jugador, luz de una hoguera, humo (`aireOf().humoEn`), distancia al núcleo en parcelas y si toca lo ya cavado. **Qué hace falta** sale de la población N0 y la era: dormitorios ⌈N/5⌉, despensa 1 (+1 por cada 30), talleres 1 + N/12 (+1 desde el Asentamiento), agua 1 si hay agua cerca, huertos los que ya hay más uno, tumbas 1 (desde 3 enanos o el primer muerto) y una reserva de crecimiento. **Dónde:** cada tipo puntúa las parcelas con reglas de la ficha 3 de Construcción hechas por parcela (lo común al centro, lo íntimo a uno o dos pasos, los muertos aparte): dormitorios a 1–2 del núcleo, en la luz, secos, sin humo y lejos de los talleres (lo ya hecho suma: donde hay camas, ahí son los dormitorios); despensa pegada al núcleo, seca, fresca bajo tierra y sin fuego adentro; talleres a 1–3, con espacio y piedra, lejos de las camas; agua donde hay agua; huertos donde ya hay huertos o donde el agua llega; tumbas lo más lejos, en otro nivel si se puede, nunca pegadas a camas, comida o agua. Todo se elige en orden fijo (núcleo, agua, huertos, despensa, dormitorios, talleres, tumbas, reserva), empates por índice, sin azar, sin caminos: una parcela nueva debe tocar una ya puesta o lo ya cavado, así la base crece pegada y **fluida**. **Nunca** sobre agua, sobre lo que el jugador vetó, ni sobre una parcela con marcas del jugador encima. **Cómo lo siguen:** el planificador de obras pregunta `st.planoHook(tipo, i)` (el contrato con `sitio.ts`): +40 en la zona de su tipo, +20 en la reserva si es para dormir, −30 en una zona de otro tipo que choca (dormir en la despensa, la tumba en los dormitorios), −40 sobre un eje de pasillo (para que el paso quede libre), 0 sin plano. La causa que se lee es "Según el plano: zona de dormitorios". Lo siguen hoy el jergón y el nicho, el rincón de tallado, la hoguera pedida y los objetos de la despensa y la cocina de `vista.ts`; la despensa cavada, la leña y las tumbas apartadas lo usarán al entrar. **Cómo cambia:** el plano **crece, no se rehace**: lo puesto se queda mientras siga valiendo (nadie se muda sin motivo); si sube la población o se cava un nivel nuevo, se agregan parcelas; si el agua llega a una zona seca, esa zona se quita y se pone en otra parcela, con una línea en la barra ("El agua llegó a la despensa del plano: la pasan al norte"). Al crecer, la reserva pasa a ser zona y se elige otra. **Lo trascendental pide carta:** mudar el núcleo (cuando su hoguera ya no está y hay otra encendida: "¿El centro del plano pasa al fuego nuevo?" Sí / No) y rehacerlo entero (solo si el jugador lo pide). Sin hoguera al principio, el primer fuego se vuelve núcleo sin carta |
| Reemplaza | Nada se quita: las reglas de sitio de cada obra siguen (el plano es un puntaje más). La lente de cuartos de a uno sigue para el tramo de calidad |
| Historia | La primera vez que el plano crece a otro nivel queda un renglón en el registro ("El plano baja al nivel −2: allí irán los dormitorios nuevos"). El núcleo mudado con carta es un hecho de la crónica ("El centro de la colonia pasó al fuego del nivel −2") |
| Costo | Bloque `plano` (JSON, FORMAT 1): núcleo, lista de zonas (parcela, nivel, tipo, causas, día), vetos y la carta pendiente; unos 10 bytes por zona. La pasada lee 25 casillas por parcela más un borde de 2 para el agua, una vez por día: ≤ 2 ms con R = 12 (medido en `plano.test.ts`); el gancho es una búsqueda en un mapa (O(1)). Nada del tamaño del mapa: con mapas grandes por bloques (6c), la ventana es la de la colonia. Las ciudades dormidas no tienen plano hasta que despiertan (lo rehace la primera vuelta del día). Guardar y seguir es igual a no guardar: el plano solo cambia en su sistema y en las órdenes |
| No entra | Que el plano cave solo (excavar salas grandes es del jugador, cimiento 13: el plano muestra dónde y el jugador marca). Zonas dibujadas a mano y mover una zona arrastrándola (hoy: Aquí no la manda a otra parcela). Los barrios marcados de las eras 3 a 6 ("Por era") serán este mismo plano con zonas que el jugador pinta |
#### Ficha 14 · El sitio ideal: dónde y en qué estado (2026-12-22)

Pedido de David (22 de diciembre de 2026): *"que al colocar una hoguera por su cuenta, sea bajo las condiciones ideales que necesita. Ese tipo de cosas también deberían ser automáticas"*. Decisión en `docs/decisiones.md` ("El sitio ideal", 2026-12-22). La otra mitad del pedido (el plano base de la colonia) entra por el gancho `planoHook`. Código: `src/core/systems/sitio.ts`, textos en `src/content/sitio.ts`.

**Auditoría (qué mira hoy cada obra que la colonia pone sola y qué le falta).** Solo cuenta lo que tiene un efecto de verdad en la simulación: una causa que no cambia nada sería mentira (cimiento 16).

| Obra (quién la pone) | Ya mira | Le falta (con efecto real) | Queda fuera (sin efecto hoy) |
| --- | --- | --- | --- |
| Hoguera pedida (`obras.ts`, carta) | Suelo libre, fuera del paso, no pegada al agua; la casilla del anillo más cercano al centro de las camas con más roca alrededor | **Humo**: el cuarto bajo tierra que no saca su humo hace toser y baja la calidad (`aire.ts`); **chispas**: pegada a un bancal u hongos los quema (`stoneage.ts`); **dormitorio ajeno**: una hoguera dentro del nicho de una familia lo vuelve común (ficha 7); cercanía real a las camas de quienes la piden | — |
| Jergón, rincón y nicho (`obras.ts`) | Cerca del calor, abrigo, lejos del agua y de la escalera, bajo tierra, fuera del paso | **Humo**: no tender camas en un cuarto que ya junta humo (se respira al dormir) | — |
| Tina de curtir (`elaboracion/oficios.ts`) | Entre 6 y 10 casillas de la hoguera más vieja | **Las camas de verdad**: quien duerme a 4 casillas o menos "huele fuerte" (−2); hoy la regla es la distancia a la hoguera, no a las camas. **Después**: un nicho nuevo junto a la tina | El agua para remojar (no tiene efecto) |
| Chimenea (`aire.ts`) | La abre la colonia tras 2 días de humo | Abrirla **con** la hoguera nueva, no después de que tosan | — |
| Estantes, vasijas, ahumadero, horno, círculo, telar (`vista.ts`) | Distancia a la hoguera más vieja y contra la roca | — | "Fresca y seca, lejos del calor": lo que se pudre es de todo el almacén (`lugar.ts`), no depende del sitio. Entra con la despensa cavada (tramo 2) |
| Montón de leña, tumba apartada, pozo, bancal | — | — | No los pone la colonia: el combustible es un almacén sin lugar, el entierro es donde cayó, pozo y bancales los marca el jugador. Cuando la colonia los ponga, usan este evaluador |

**Qué hacen los otros.** RimWorld: ninguna obra se coloca sola; las condiciones son del cuarto (la fogata calienta solo un cuarto cerrado y se apaga más con lluvia si no tiene techo; la cocina sucia sube la intoxicación; el refrigerador es un cuarto cerrado con un enfriador; la impresión mezcla belleza, riqueza, espacio y limpieza). Dwarf Fortress: tampoco coloca nada; el miasma de lo que se pudre se junta en lo cerrado y da malos pensamientos, y la calidad del cuarto es un número escondido. **Lo que tomamos:** condiciones del cuarto con efecto que se siente (humo, olor, calor). **Lo que hacemos mejor para el celular:** la colonia elige sola con esas condiciones, lo dice en una frase y hace lo mínimo para cumplirlas; el jugador no tiene que saber las reglas para que salga bien.

| Campo | Qué es |
| --- | --- |
| Vista | La carta "Mirta pide fuego en su nivel" suma a su **¿Por qué?** el sitio: "Aquí: el humo sale por la escalera · las camas quedan a 3 pasos". Si hace falta una salida: "Aquí: abrirán una salida de humo en el techo". Si no hay buen sitio: "No hay buen sitio: el humo se quedaría; cava una salida". La tarjeta del fantasma dice lo mismo en **¿Por qué aquí?**. La carta "La tina quedó junto a las camas" con **Mover** / **Dejarla** y el fantasma del sitio nuevo en "Ver dónde" |
| Mecánica | **Un evaluador por tipo de obra** (`evaluarSitio(sim, tipo, i)`): condiciones con peso entero, puntaje determinista, empates por índice y la causa de las que más pesaron. Las condiciones que bloquean (suelo, marca del jugador, paso, agua al lado) no puntúan: dicen por qué no. **Hoguera:** al aire libre o en una galería grande el humo se va; en un cuarto, se suma el humo de lo que ya arde ahí más el de la hoguera y se resta lo que sale (escaleras, chimeneas, roca) con el viento en calma: si sobra, el humo se quedaría. Pegada a un bancal u hongos, nunca (las chispas). Dentro del dormitorio de una familia, castigo (dejaría de ser suyo). Cerca del centro de las camas de quienes la piden, mejor. **Lo mínimo para el estado ideal:** si el mejor sitio junta humo y se puede abrir una chimenea ahí (sin agua arriba, roca que se cava, ver `aire.ts`), la hoguera se arma con su chimenea, en la misma obra; nunca se cava hacia el agua ni se cambia un paso (la chimenea no se camina). **Camas:** un cuarto que ya junta humo resta. **Tina:** cada cama a 4 casillas o menos resta mucho. **Después:** una vez por día se mira la tina; si quedó junto a camas y hay un sitio sin ninguna, carta Mover / Dejarla (Dejarla: no se vuelve a pedir en un año) |
| Plano | El gancho `st.planoHook?.(tipo, i)` suma o resta puntos y su causa dice "Según el plano de la colonia" (o la que dé `st.planoCausaHook`). Sin plano, nada cambia |
| Reemplaza | El anillo de la hoguera pedida (primera casilla válida más cerca) por un mapa de interés de 13 × 13 con el evaluador; el "6 a 10 de la hoguera" de la tina por "lejos de las camas" de verdad; la chimenea que se abría dos días después de toser, cuando la hoguera nueva la necesita |
| Historia | Ninguna nueva: el sitio es parte de la obra. La carta de la tina dice quién duerme cerca |
| Costo | Puro y sin estado: la hoguera se evalúa como mucho una vez por día (169 casillas, el cuarto en caché de `aire.ts`); las camas suman una lectura de humo por candidata (cero si no hay humo en el mapa); la tina, una vez por día (≤ 441 casillas). Bloque `sitio-ideal` chico (la carta de la tina y su veto) |
| No entra | ~~Mover una hoguera hecha; la despensa "fresca y seca" y el montón de leña, hasta que tengan un efecto de sitio~~ Entraron el 23 de diciembre de 2026: ver "Ficha 14b" |

#### Ficha 14b · Lo que faltó del sitio ideal (2026-12-23, cabos de la fase 8)

Pedido de David (23 de diciembre de 2026): *"Avancemos con más desarrollo tmbn"*. Decisión "Cabos de la fase 8" de `docs/decisiones.md`. Código en `src/core/systems/sitio.ts` (y `vista.ts`, `burial.ts`); textos en `SITIO2` y `HOGUERA_MOVER` de `src/content/sitio.ts`. Cada condición tiene un efecto (cimiento 16) y se lee en la tarjeta del objeto ("Sitio: seca · fresca y cerca de la cocina…" o "Le falta: …").

| Obra | Condición (lo bueno no puntúa; lo malo resta) | Efecto de verdad | Vista |
| --- | --- | --- | --- |
| Despensa (estantes, a 3–6 de la hoguera más vieja) | Seca (sin agua a 2) y fresca (sin hoguera a 2), cerca de la cocina | Húmeda o pegada al fuego: los estantes conservan la mitad (10 % en vez de 20 %) | La tarjeta de los estantes dice lo que cumple o lo que le falta |
| Montón de leña (nuevo, objeto 19, a 2–3 de la hoguera, contra la roca) | Seco (sin agua a 2) y a cubierto (bajo tierra, contra la roca, o donde llueve poco) | Mojado: se pudre 1 de combustible cada 10 días, con su línea en la barra | Troncos en capas, más cuanto más combustible guardado (3D: `objetos` tipo 19) |
| Tumbas (nuevo: montículo sin rito, objeto 20; con rito, la piedra de siempre) | Lejos de las camas y del fuego (4 casillas), sin agua a 2; mejor junto a las otras | Quien duerme o come a 4 casillas lo siente (−1, "Duerme o come junto a las tumbas"); el agua que sube se lleva la tumba | Quien entierra **lleva al difunto** (el cuerpo va con él; "Llevando al difunto a las tumbas") a un sitio apartado a 12 casillas o menos que se alcanza; si ahí ya está apartado, lo entierra ahí. Montículo de tierra con piedritas (3D: `objetos` tipo 20) |
| Hoguera hecha | Humo encerrado sin chimenea posible, o agua al lado, 2 días seguidos | El humo hace toser y baja la calidad (aire.ts); el agua la apaga si sube | Carta "La hoguera quedó en mal sitio" (Aceptar / No; No calla un año) con "Ver dónde": aceptar lleva piedras y fuego al mejor sitio sin nada malo del mismo nivel (con chimenea si hace falta), en un instante, sin costo |

Costo: la despensa y la leña se evalúan al ponerlas y una vez por día (≤ 25 casillas); la tumba, una vez por entierro (≤ 625 casillas y un camino A*); las tumbas cercanas, 12 veces por día solo si hay tumbas (81 lecturas por colono que come; las camas, una vez por día); la hoguera, una vez por día. Guardado: el bloque `sitio-ideal` pasa a FORMAT 2 (carga el 1) con la carta de la hoguera, los días en mal sitio y los difuntos que llevan; `vista` gana los objetos 19 y 20 (`OBJ_ULTIMO`).

## Descubrimientos que se ven

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Me interesa también que dentro del juego, por ejemplo, cosas que se vayan mejorando, obviamente quizá no vamos a poder abarcar todo, pero que siempre hayan agentes de diseño, que si por ejemplo se descubre algo nuevo, en la UI se pueda ver algo de eso. Por ejemplo, que se descubre que se puede mover cosas con... Se descubre la rueda, por ejemplo. Que eso implique que de repente no se vayan carruajes, donde se vayan moviendo cosas. Y eso introduce mecánicas nuevas [...] que cada punto tenga una historia súper, súper profunda. Y que además, en la medida de lo posible, que siempre ojalá se vaya colocando cosas nuevas en la UI, en la vista, sobre lo nuevo que se está haciendo. Por ejemplo, si es que se elimina la hoguera y se empiezan a hacer cocinas a leña [...]"*. Decisión completa en `docs/decisiones.md` ("Descubrimientos que se ven", 2026-12-18) y cimiento 19.

### La idea en una frase

**Lo que se sabe se ve, cambia lo que hacen y tiene quién y por qué.** Cada descubrimiento (y cada mejora, obra o máquina nueva) deja algo en la vista o en la interfaz (un objeto, una obra, una herramienta en la mano, una manera distinta de moverse o un dato que la pantalla antes no sabía), trae una **mecánica** (una decisión, una conducta, un riesgo o un uso nuevo; nunca solo un número), **reemplaza** algo viejo de forma visible y con transición, guarda su **historia** (quién tuvo la idea, cómo la nombró la colonia, qué cuenta la crónica, qué mito queda) y tiene un **momento** en pantalla la primera vez, corto y sin abrumar. Así, una captura de la colonia dice qué sabe, como en Age of Empires se sabe la edad de un rival con solo ver sus edificios, pero aquí lo dice lo que de verdad se descubrió, no una etiqueta de era.

### Qué hay hoy

*Estado tras la 6e (cerrada con la fase 6): cada descubrimiento tiene su `seVe` y una prueba (`seve.test.ts`) mide la deuda; hay capa de objetos de casilla (tabla de muescas, ahumadero, vasijas, horno, estantes, círculo de los mayores, piedra del rito), 17 manos según el trabajo y el saber, pose de cargar, brasa dormida, momento de primera vez (uno por día), Novedades y el Libro de inventos. La deuda bajó de 21 a 4 contados (relato, surco, corral, narria) más 4 escondidos (galería, acequia, piedra pulida, luz fría; ver `docs/revisiones/fase-6-vista.md`). Cimientos 19, 14 y 15. Lo que sigue es cómo estaba antes de la 6e.*

Los 27 descubrimientos de `src/content/saber.ts` (26 de la fase 5 más el "Arpón de hueso" de la 6b) tienen chispa con nombre (`why`) y su hecho en la crónica (`HechoTipo.Descubrimiento`, con quién terminó la línea y quién tuvo la idea). Pero en el mapa casi nada cambia: de los 7 de la Piedra Viva, 4 habilitan algo que se ve (la hoguera, el huerto, la caza y el tallado junto al fuego) y 2 no hacen nada en el juego ("Ojo para los hongos" y "Palabra de los mayores" son solo de datos); de los 20 del Asentamiento, **14 son multiplicadores invisibles** (+25 % al huerto, −40 % de lo que se pudre, +15 % al excavar…), 3 solo suman al medidor de instituciones ("Muescas de cuenta", "Cuenta de las lunas") o abren otros saberes ("Cuerda trenzada"), y 2 tienen un efecto real pero sin nada que se vea ("Rito de la última piedra" hace que la muerte de alguien lejano ya no apene a todo el clan; con "Ronda de los mayores" una discusión deja la mitad de rencor). El arte (`src/art/`) tiene 11 tipos de casilla, 6 poses de enano (quieto, caminar, picar, comer, dormir, muerto), 16 íconos de 9 × 9 y criaturas; no hay capa de objetos sobre la casilla, ni pose de cargar, ni herramientas distintas en la mano.

### Qué funciona y qué frustra en otros juegos

| Juego | Cómo se ve el progreso | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Civilization (V a VII) | Los edificios y las ciudades cambian de arquitectura al avanzar; en VII cada edad trae otra estética | Mirar la ciudad dice la época | Muchas tecnologías son bonos de un porcentaje que no se ven en el mapa; el aspecto lo da la era, no lo que se sabe |
| Anno 1800 | Las casas suben de nivel de población (granjeros, obreros, artesanos…) al cumplir necesidades y cambian de aspecto; calles de tierra y de adoquín | Cada casa muestra si su gente prospera; la mejora se ve donde ocurre | Cadenas de suministro que hay que vigilar casa por casa |
| The Settlers (II) | Un cargador por tramo entre banderas: cada mercancía se ve viajar de mano en mano; en los tramos cargados se suman animales de carga | La logística entera es visible: un atasco se ve | Cuando el atasco es grande cuesta leer dónde nace |
| Banished | Sin árbol tecnológico; casas de madera y de piedra (más abrigadas); la gente carga lo que lleva | El material de la casa se ve y cambia algo (el frío) | Criticado por no explicar por qué la gente hace lo que hace |
| Manor Lords | Parcelas que suben de nivel y cambian de aspecto; animales de tiro que arrastran troncos y piedra a la obra; mantenimiento de edificios | El tiro se ve y limita la obra; la casa mejora a la vista | Los niveles se aprenden como requisitos |
| Songs of Syx | El conocimiento lo producen y mantienen personas (bibliotecas) y decae; las tecnologías son en su mayoría porcentajes | Saber con mantenimiento | Lo que se compra con el saber casi no se ve |
| Against the Storm | Se eligen planos de 2 o 3 ofrecidos; la hoguera central se mejora; los bonos de temporada son modificadores | Elegir entre pocas opciones hace distinta cada partida (como nuestras líneas) | Muchos bonos son invisibles: se leen en una lista, no en el pueblo |
| Frostpunk | El generador central se ve crecer, sobrecargarse y puede reventar; autómatas que caminan; tiendas que se vuelven barracas y casas; un taller investiga | El centro de la ciudad cuenta el progreso; la mejora trae riesgo visible | — |
| Age of Empires II y IV | Al subir de edad cambia el aspecto de los edificios; pero la "carretilla" y el "carro de mano" son +velocidad y +carga de los aldeanos, que siguen cargando a mano | La edad se lee de un vistazo | Es justo lo que David no quiere: descubrir la rueda y que nadie empuje nada |
| Factorio | Todo lo investigado es una máquina que se coloca: cintas con objetos que se ven moverse, trenes, vehículos | El progreso es la fábrica misma; un cuello de botella se ve | El detalle de cintas no cabe en 384 px ni con el pulgar |
| RimWorld | La investigación abre cosas que se construyen: la estufa a leña reemplaza a la fogata (cocina el doble de rápido, gasta leña solo al cocinar) y la eléctrica a la de leña | El descubrimiento se vuelve un mueble con reglas propias; lo viejo se reemplaza a mano | "Un colono parado frente a una mesa"; muchos proyectos son solo números |
| Dwarf Fortress | No hay árbol: dominar se ve en la calidad de lo hecho; la carretilla hace que el peso no frene a quien acarrea (lleva una quinta parte de un carro de mina); los carros de mina van por vías, se descarrilan, chocan y atropellan | Herramientas de transporte con consecuencias y accidentes que hacen historias | Rutas, paradas y condiciones configuradas en menús: trámite de PC |

**Lo que tomamos:** de Frostpunk y RimWorld, que el descubrimiento sea una **cosa en el mapa con reglas y riesgo**; de The Settlers y Factorio, que **la carga se vea moverse**; de Anno y Manor Lords, que **la mejora se vea donde ocurre** (la casa, la parcela); de Dwarf Fortress, carros y carretillas con **accidentes con causa**; de Civilization y Age of Empires, que **una captura diga la época**. **Lo que evitamos:** el bono invisible (Age of Empires, Songs of Syx, Against the Storm), las rutas configuradas en menús (Dwarf Fortress), la logística de cintas que no cabe en un teléfono (Factorio) y el aspecto atado a una etiqueta de era en vez de a lo que se sabe (Civilization).

**La historia real da la profundidad.** Las técnicas no llegaron solas ni sirvieron en cualquier lugar, y eso es mecánica: la rueda nació de los rodillos y de la narria, y el torno de alfarero (Ucrania, mediados del V milenio a. C.) es anterior a los carros (rodadas, maquetas y el dibujo de la vasija de Bronocice, entre 3631 y 3380 a. C.; la rueda con eje más vieja, de los pantanos de Liubliana, 3340–3030 a. C.); en Mesoamérica hubo ruedas en juguetes pero nunca carros, porque no había animales de tiro. La rastra de dos palos (el *travois*) tirada por perros llevaba 20 a 30 kg. La carretilla aparece en China en el siglo II a. C. y sirve donde el carro no cabe. En las minas alemanas del siglo XVI los carros sobre tablones se llamaban *Hunde*, "perros", por el ruido que hacían (Agricola, 1556). La alfarería es anterior a la agricultura (Dolní Věstonice, unos 28 000 a. C.), primero cocida en hoguera o en fosa, y el horno más viejo conocido es de hacia 6000 a. C. (Yarim Tepe). La escritura cuneiforme viene de fichas de barro para contar mercancías desde unos 8000 a. C. Las varas de muescas se usaron desde el Paleolítico (el hueso de Lebombo, de hace unos 44 000 años) y su quema en 1834 incendió el Parlamento de Londres. El molino de agua lo describe Vitruvio hacia el 40 a. C. y el de Barbegal (siglo II) fue la mayor concentración de fuerza mecánica de la Antigüedad. El hierro de horno bajo sale como una "esponja" de hierro y escoria que hay que martillar. El arpón dentado más viejo tiene unos 90 000 años (Katanda). Fuentes al final.

### Las reglas

1. **Cinco cosas por descubrimiento, como datos.** Cada `DescubrimientoDef` suma un campo `seVe` (propuesta; lo agrega la fase que lo implemente) con: **vista** (qué sprite, obra, pose u objeto aparece, o qué dato de la interfaz cambia), **mecánica** (qué decisión, conducta o riesgo nuevo trae), **reemplaza** (qué deja de usarse y qué queda si se olvida), **historia** (chispas extra, nombre en la lengua, mito posible) y **momento** (qué se muestra la primera vez). Una prueba de contenido exige que los 27 lo tengan y que cada sprite u obra nombrada exista. El texto dice solo lo que pasa de verdad (como `LOSS_TEXT` y AUD5-06).
2. **Ningún descubrimiento es solo un número.** Un multiplicador se permite como **consecuencia** de algo que se ve: la vasija baja lo que se pudre porque la comida está en vasijas que se ven en la despensa y que se rompen; el surco sube la cosecha porque el huerto se ve en hileras y guarda una cepa con nombre. Si una mejora no se puede mostrar, se rediseña o no entra (como la regla de las tres pruebas).
3. **Tres maneras de verse, de la más barata a la más cara.** (a) **Lo que llevan:** herramienta en la mano, pose nueva (cargar, arrastrar, soplar la brasa, moler), una venda en el herido: se compone en la hoja de cada enano y no cuesta por cuadro. (b) **Lo que cambia un lugar que ya existe:** la hoguera duerme con brasa roja, el huerto pasa a hileras, la galería se apuntala, la pared se alisa, la despensa se llena de vasijas. (c) **Una cosa nueva en el mapa:** horno, ahumadero, corral, narria, carro, piedra de rito, tabla de muescas. Y siempre una marca en la interfaz: la ficha ("sabe hacer vasijas"), la tarjeta de casilla ("horno de barro, hecho por Hilda el año 6") y el **Libro de inventos**.
4. **El saber también revela.** Algunos descubrimientos no ponen un objeto: hacen que la pantalla sepa más, porque la colonia sabe más. Con "Rastro y lanza" se ven las huellas de las presas en la superficie; con "Ojo para los hongos", qué hongos silvestres son venenosos; con "Muescas de cuenta", el almacén pasa de palabras ("para unos días", "para una luna") a números exactos y "alcanza para 23 días"; con "Cuenta de las lunas", la fecha de la primera helada. Los avisos de peligro salen siempre (cimiento 16): lo que el saber mejora es la precisión, nunca el aviso.
5. **Lo nuevo reemplaza con transición, y lo viejo queda.** Nada desaparece de golpe. El horno no borra la hoguera: la cocina se muda al horno y la hoguera queda para la luz, el calor y la velada. Lo viejo se reemplaza al romperse o con una **carta de propuesta** de la construcción con autonomía ("Hilda quiere un horno junto al comedor: la hoguera no da abasto"). A veces lo viejo sigue siendo mejor en su lugar: la narria gana al carro en la nieve, el barro y la pendiente (por eso los trineos duraron siglos), y la carretilla gana en la galería estrecha. Los apegados a la tradición pueden extrañar lo viejo ("La carne a la brasa sabía mejor", pensamiento chico) y desde la fase 7 eso es semilla de facción.
6. **Si se pierde el saber, las cosas quedan.** Lo que se olvida es **hacerlas y repararlas**: los carros siguen andando hasta que se rompe una rueda y nadie sabe rehacerla; el horno se cuartea; los postes de la galería se pudren y nadie los cambia (aviso: "postes podridos en la galería norte"). Lo roto queda en el mapa como resto (un carro cojo junto al camino, un horno frío) y es **exposición**: estudiarlo adelanta la línea de recuerdo (que ya cuesta la mitad). Las ruinas enseñan, como en la historia real.
7. **La historia de cada uno.** Ya existen la chispa con nombre y el hecho en la crónica. Se suma: (a) el **primer objeto** hecho con un saber clave tiene nombre propio en la lengua de la colonia ("el Primer Horno", traducido) y puede volverse reliquia; (b) quien lo inventó gana un **epíteto** en la lengua ("Hilda la del Barro") y entra en su biografía; (c) la **tradición oral** puede deformar el origen en mito ("el horno es la hoguera que se durmió bajo la tierra"; "la rueda la trajo el río"), con el origen real al lado en Leyendas; (d) el saber deja **ganchos** para los sucesos raros (el polvo del molino, el carro sin freno en la cuesta, el pan guardado húmedo); (e) cuando la condición no está, el saber **no sirve todavía** y eso también se cuenta: una rueda sin animal de tiro ni caminos es un **juguete** de los niños (como en Mesoamérica) hasta que haya corral o camino.
8. **El momento: la primera vez, corta y sin abrumar.** Cuando se termina una línea ya sale una carta. Se suma la **escena de primera vez**, que llega cuando el saber se **usa** por primera vez (el primer horno encendido, el primer carro que sale), no cuando se descubre: una tira de una línea abajo ("Hilda enciende el primer horno de la colonia"), un botón **Ver** que lleva la cámara sin moverla a la fuerza, un brillo suave de un día sobre la cosa y un sonido propio (el chirrido de la rueda, el golpe de la muela). Pausa solo si el jugador lo eligió en los avisos. Como mucho **una escena por día**; las demás esperan en el panel Saber como "Novedades". Lo que es solo una mejora de algo que ya se ve no tiene escena: basta con que se vea.
9. **El Libro de inventos.** Una pestaña del panel Saber: una página por descubrimiento con su ícono o sprite, quién tuvo la idea y quién la terminó, el año, el primer objeto con su nombre, cuántos portadores quedan, el mito si lo hay y qué reemplazó. Lo olvidado aparece en gris con "Se olvidó en el año 41: murió Erza, la última que sabía". Es la cara visible de "El saber tiene dueño".
10. **La colonia cambia de aspecto por lo que sabe, no por la era.** La paleta y los detalles se van sumando: en la Piedra Viva, roca cruda, pieles y la luz de las hogueras; con el Asentamiento, vasijas, cortinas en los nichos, huertos en hileras, paredes alisadas, el humo del horno y del ahumadero; con el Bronce, resplandor de fundición, rodadas de carro y piedras con runas; con el Hierro, ruedas de agua girando y caminos de túnel; y así. Una colonia del Asentamiento que perdió el barro cocido **se ve** distinta de una que lo guarda.
11. **Tres pruebas y costo.** Cada ficha pasa las tres pruebas de siempre (cambia lo que hace algún enano, se entiende en una carta o ficha, genera historias) y declara su costo en el teléfono.

### La plantilla

| Campo | Pregunta | Ejemplo (Horno de barro) |
| --- | --- | --- |
| Vista | ¿Qué aparece en el mapa o la interfaz? ¿Qué familia de sprites? | Cúpula de barro con boca y humo recto (objeto de casilla, 2 cuadros de fuego); pose de meter y sacar la tanda; panes en la despensa |
| Mecánica | ¿Qué decisión, conducta o riesgo nuevo trae? | La cocina se separa de la hoguera; el horno gasta leña solo al cocinar; hay que calentarlo antes de cada tanda; el pan dura días y viaja; un cocinero torpe quema la tanda; nace el oficio de hornero |
| Reemplaza | ¿Qué deja de usarse y qué queda si se olvida? | "Asar en la brasa" sigue para el que no llega al horno; si se olvida el horno, queda frío y se cuartea, y se vuelve a asar |
| Historia | ¿Quién, cómo se nombra, qué mito, qué gancho? | Chispa de `why`; "el Primer Horno" con nombre; mito del fuego dormido bajo la tierra; gancho del pan guardado húmedo ("Pan que hace bailar") |
| Momento | ¿Qué se ve la primera vez? | "Hilda enciende el primer horno de la colonia" + Ver + brillo de un día + olor a pan (partícula) |
| Era y fase | ¿Cuándo entra? | Asentamiento; fase 6e (con la carta del horno de la 6a) |
| Costo | ¿Qué cuesta en el teléfono? | Un objeto de casilla; un estado por horno (calor, tanda); sin caminos nuevos |

### Catálogo de los 27 descubrimientos actuales

"Hoy" dice qué hace el código: **habilita** (sin portador no se puede), **mejora visible**, **multiplicador invisible**, **solo datos** o **efecto sin vista**. Las columnas siguen la plantilla; la historia ya tiene su chispa en `why` y su hecho en la crónica, así que aquí va lo que se suma.

**Era de la Piedra Viva** (la expedición ya los sabe al llegar: su momento llega al perderlos, al recordarlos o la primera vez que un niño los aprende)

| Descubrimiento | Hoy | Se ve | Mecánica nueva | Reemplaza / si se pierde | Historia y momento |
| --- | --- | --- | --- | --- | --- |
| Fuego guardado | Habilita hogueras (se ve: llama y luz) | El **guardián del fuego**: lleva brasa en un cuerno o vasija al encender otra hoguera (pose y brillo en la mano) | Encender una hoguera nueva pide traer brasa de una encendida o hacer fuego a mano (lento, puede fallar con humedad) | Si se pierde, las encendidas siguen; la **última llama** se vuelve un aviso que se ve (la hoguera con borde de alerta) | La primera hoguera de la colonia tiene nombre; el mito del rayo (`why`) |
| Ojo para los hongos | **Solo datos** | Los recolectores llevan **cesto**; en la lente 🌱 los hongos silvestres venenosos se ven con una marca propia | Hongos comestibles y venenosos: sin portador, recolectar puede intoxicar (detonante de sucesos raros de salud) | Si se pierde, los niños ya no aprenden a distinguir: sube la intoxicación y se dice por qué | "La abuela que separaba los hongos": relato de la tradición |
| Lasca y filo | Habilita tallar junto a la hoguera | **Rincón de tallado** con lascas en el suelo; la **herramienta en la mano** de cada oficio | Herramientas con desgaste visible en la ficha; sin herramienta se trabaja a mano (pose distinta, más lento) | Si se pierde, las herramientas se gastan y no se reponen: la pose "a mano" se ve venir | Carta de propuesta del rincón de tallado (6a) |
| Rastro y lanza | Habilita la caza | **Lanza** en la mano; el cazador vuelve **cargando** la presa; pieles secándose | **El saber revela:** con portador, las huellas de las presas se ven en la superficie y el jugador elige qué cazar | Si se pierde, nadie sale a cazar y las huellas dejan de verse | El primer gran animal cazado queda en la crónica |
| Hongo en la piedra | Habilita huertos (se ven) | El huerto muestra su estado: brote, maduro, cosechado; un **semillero** de esporas | Las esporas se guardan: sin portador no se siembra (ya), y el semillero se puede perder en un derrumbe | Los huertos que hay siguen dando | — |
| Asar en la brasa | Habilita cocinar | **Espetón** sobre la hoguera con comida; humo con olor (partícula) | Comida cruda o cocida: lo crudo da pensamiento malo y, con carne, riesgo de enfermar | Lo reemplaza el horno para las tandas; sigue para el que no llega | Los viejos lo extrañan cuando llega el horno |
| Palabra de los mayores | **Solo datos** | **Velada**: de noche se juntan en corro junto a la hoguera y un mayor cuenta (pose sentada, globo con el símbolo del relato) | La velada es donde se transmite la tradición oral (que ya existe): sin velada, los relatos se deforman más rápido; cuenta como compañía | Si se pierde, no hay veladas y los relatos se olvidan antes | El relato que se cuenta se ve en el registro con quién lo contó |

**Era del Asentamiento** (se descubren jugando: aquí la escena de primera vez pesa)

| Descubrimiento | Hoy | Se ve | Mecánica nueva | Reemplaza / si se pierde | Historia y momento |
| --- | --- | --- | --- | --- | --- |
| Surco de esporas | **Multiplicador invisible** (+25 % huerto) | Huertos **en hileras** (variante de casilla); un semillero con la cepa | **Cepas con nombre:** se guardan las esporas del mejor hongo y cada huerto lleva una cepa que mejora con los años; si todos siembran la misma, una plaga las toca a todas (suceso raro con exposición) | Los huertos viejos siguen sin hileras; si se olvida, la cepa se pierde (el nombre queda en la crónica) | "La cepa de Orla" en la lengua |
| Acequia de piedra | **Multiplicador invisible** (huertos secos rinden más) | El **canal** trazado con el dedo, con agua (fase 6b) | Decidir cuánto regar de cada cuenca (ya decidido en "Agua, viento y energía") | Si se olvida, las acequias quedan pero se tapan sin quien las limpie | El primer canal tiene nombre |
| Humo que guarda | **Multiplicador invisible** (−25 % podrido) | **Ahumadero:** rejilla con tiras colgando y humo bajo y denso, de otro color que el de la hoguera | Ahumar es un trabajo con leña y días; lo ahumado no se pudre y es **comida de viaje** (expediciones de la 7b); suma humo a la región (6b) | Si se olvida, el ahumadero queda y la carne sale cruda o quemada | Gancho: el ahumadero que prende fuego |
| Corral de hozadores | **Multiplicador invisible** (+50 % carne mansa) | **Corral** con valla, hozadores con crías, un niño que los cuida | Animales con nombre que comen, crían y se escapan si la valla se rompe; el primer **animal de tiro** (para la narria y, después, el carro) | Si se olvida, los animales quedan y se asilvestran de a poco | "El ciervo que se quedó" (sucesos raros) puede abrirlo |
| Barro cocido | **Multiplicador invisible** (−40 % podrido) | **Vasijas** apiladas en la despensa; la **fosa de cocción** humeante; el alfarero con barro en las manos; vasijas en la cabeza para llevar agua (6b) | Las vasijas son objetos contables que se rompen (derrumbe, temblor, un niño) y se reponen; en vasija la comida no la tocan las alimañas; agua llevable a lo hondo | Si se olvida, las vasijas quedan hasta romperse | La **decoración** de la cerámica sale de la cultura (semilla): los tiestos en una ruina dicen quién vivió ahí |
| Piedra pulida | **Multiplicador invisible** (herramientas ×1,5) | Herramientas que brillan; **paredes alisadas** (calidad de los cuartos, 6a) | Alisar paredes es un oficio de ratos libres que sube el tramo del cuarto; las herramientas duran más (barra en la ficha) | Si se olvida, las paredes quedan lisas y nadie alisa nuevas | La primera sala alisada se nombra |
| Cuerda trenzada | **Solo abre otros saberes** | **Cortinas** en los nichos, cuerdas en las escaleras, cestos y redes | La cortina hace el nicho privado (dormitorio de familia, 6a); la escalera con cuerda baja más rápido y con menos caídas; lazos para caza menor | Si se olvida, las cuerdas se gastan y no se reponen | — |
| Brasa dormida | **Multiplicador invisible** (+1/3 por carga) | De noche la hoguera **duerme**: resplandor rojo bajo la ceniza, sin llama; a la mañana alguien la **sopla** (pose) | **Decisión: luz o leña.** La hoguera dormida gasta menos pero alumbra menos: las fieras que atacan en lo oscuro se acercan. Por hoguera o para todas, desde su tarjeta | Si se olvida, las hogueras se apagan de noche o gastan entera | "La noche que nadie sopló la brasa" (gancho) |
| Horno de barro | **Multiplicador invisible** (+1 ración por tanda) | El **horno** (ver la plantilla): cúpula, humo recto, panes | La cocina se separa de la hoguera; tandas, precalentar, pan que viaja, tanda quemada, oficio de hornero; entra como **carta de propuesta** | La hoguera queda para luz y calor; si se olvida, el horno se cuartea | "El Primer Horno"; el mito del fuego dormido bajo la tierra |
| Galería apuntalada | **Multiplicador invisible** (+15 % excavar) | **Postes y vigas** en las galerías anchas; cortes que siguen la veta | Galerías de 3 de ancho sin derrumbe; las **grietas** (señal antes del derrumbe) se ven y se apuntalan; los postes se pudren con humedad y hay que cambiarlos | Si se olvida, los postes quedan y se pudren: aviso "postes podridos" | Gancho: "El huerto que se hundió" (sucesos raros) |
| Despensa de roca | **Multiplicador invisible** (−20 % podrido) | Sala con estantes y vasijas: la comida **está en un lugar** (la despensa sola de la 6a) | La comida se puede inundar, robar o comer por alimañas; la distancia al comedor importa | Si se olvida, la despensa sigue; nadie arma una nueva | "Lo olvidado en la cueva honda seguía bueno" (`why`) |
| Hierba de la herida | **Multiplicador invisible** (−10 complicaciones, −5 fiebre) | Manojos de musgo secándose; el **curandero** arrodillado junto al herido; **vendas** en el sprite del herido | **Rincón del curandero:** los heridos van allí; el musgo se junta en lugares húmedos (el lugar importa); juntar heridos también junta contagios | Si se olvida, el musgo seco queda y nadie sabe cuál sirve | El curandero gana epíteto |
| Narria de arrastre | **Multiplicador invisible** (+10 % construir) | La **narria** (dos palos y una red) arrastrada por un enano o un hozador, con piedras encima; **sendas** que se marcan en el suelo por donde pasa | **El primer vehículo:** lleva 4 cargas contra 1 a mano, es lenta, **no sube escaleras** (pide rampas: la planta de la colonia importa) y deja sendas que, con el uso, se vuelven camino más rápido para todos | Si se olvida, las narrias se rompen y nadie las rehace | Abre la línea de la rueda (ver abajo) |
| Punta endurecida | **Multiplicador invisible** (+10 al acierto) | Puntas **ennegrecidas** en las lanzas; el cazador endureciendo junto al fuego | Las lanzas se rompen y se pierden en la caza; las endurecidas duran y permiten **cazar fieras** grandes (no solo acertar más) | Si se olvida, vuelven las puntas blandas | El primer cazador de una fiera gana epíteto |
| Muescas de cuenta | **Solo medidor** | La **tabla de muescas** junto a la despensa, que se llena de marcas con los días; el contador marcando | **El saber revela:** el almacén pasa de palabras a números exactos y a "alcanza para N días" (regla 4) | Si se olvida, vuelven las palabras; la tabla puede **quemarse** (como las varas de 1834) | La tabla más vieja es reliquia |
| Rito de la última piedra | **Efecto sin vista** (la muerte de alguien lejano ya no apena a todo el clan) | **Piedras talladas** sobre las tumbas; **cortejo** en fila hasta la tumba; la cripta (6a) | El funeral junta a la colonia un rato y baja el duelo; los aniversarios se visitan | Si se olvida, los muertos quedan "sin rito" (relato de miedo si el clan cree) | Cada piedra de tumba lleva el nombre en la lengua |
| Ronda de los mayores | **Efecto sin vista** (una discusión deja la mitad de rencor) | **Círculo de piedras** junto a la hoguera; los mayores se juntan al anochecer | Las peleas van al consejo: una carta donde el consejo propone y el jugador confirma o no (fase 7) | Si se olvida, las peleas se arreglan solas o no se arreglan | Las decisiones del consejo quedan en la crónica |
| Cuenta de las lunas | **Solo medidor** | **Marcas de lunas** en una pared donde entra la luz; alguien que mira el cielo | **El saber revela:** la interfaz da la fecha de la primera helada ("en unos 12 días") y el aviso de invierno llega antes y más preciso; nace la fiesta de estación | Si se olvida, el aviso sigue pero más tarde y vago | La primera fiesta de estación |
| Hongo de la luz fría | **Multiplicador invisible** (raro, +25 % huerto) | Huertos que **brillan azul** | **Luz sin fuego ni humo:** un huerto de luz fría alumbra un radio chico, así que las galerías hondas pueden tener luz donde el humo ahogaría | Si se olvida, el hongo sigue brillando pero no se siembra | Mito: "el que bajó a lo más hondo y volvió con luz en la mano" |
| Arpón de hueso | Mejora la pesca (+1 ración) | **Arpón** en la mano; el pescador con pose de lanzar en la orilla | Peces grandes de las cuencas hondas; el arpón se pierde con un pez grande, salvo que lleve cuerda (Cuerda trenzada) | Si se olvida, se pesca con la lanza lisa | El pez más grande pescado queda en la crónica |

**Resumen de la deuda:** de los 27, **14 son multiplicadores invisibles**, 5 son solo datos o medidor y 2 tienen efecto sin vista: 21 de 27 no se ven hoy. Ninguno trae todavía un objeto propio en el mapa.

### Ejemplos de eras posteriores

**La rueda y el carro** (Era del Bronce y las Runas; fase 10). La ficha más honda, porque David la pidió de ejemplo.
- *Cómo llega:* dos rutas, como en la historia. Por el **arrastre** (Narria de arrastre + Corral con animal de tiro: "{n} vio rodar un tronco bajo la narria") o por el **barro** (un saber nuevo, "Torno de alfarero", desde Barro cocido: "{n} puso el torno de costado y lo empujó"). Pide madera dura o, muy enano, discos de piedra (más pesados y que no se rajan).
- *Qué se ve:* carros de dos ruedas macizas tirados por un hozador con el carretero al lado; el **chirrido** (los mineros alemanes llamaban "perros" a sus carros por el ruido); **rodadas** que quedan marcadas en las casillas para siempre (la historia del camino se lee en el suelo); el taller del carretero con ruedas apoyadas; después la **carretilla** de una rueda (Hierro) en las galerías estrechas.
- *Mecánicas:* (1) **capacidad**: a mano 1 carga, narria 4, carro 8; (2) **suelo**: el carro no sube escaleras ni pasa por roca rota: pide **rampas** y **caminos allanados**, que se trazan con el dedo como la acequia; allanar cuesta trabajo y da paso rápido a todos; las galerías de 2 de ancho dejan cruzarse, las de 1 obligan a esperar; (3) **sin rutas en menús**: los carros se asignan solos a los traslados grandes (cantera a obra, huertos a despensa) cuando la distancia y la carga lo justifican; el jugador ve las rutas como rodadas y puede marcar "camino de carros"; (4) **tiro**: el carro necesita un animal del corral (o dos enanos empujando); el animal come, se cansa y se asusta ante una fiera; (5) **desgaste**: las ruedas se gastan con la distancia, más fuera del camino allanado; una rueda rota deja el carro parado como obstáculo hasta que el carretero lo arregla; (6) **accidentes con causa y aviso**: el carro en cuesta sin cuña se escapa; en un paso estrecho con niños jugando hay atropellos (la tarjeta avisa "paso estrecho con mucho tráfico de carros"); el animal asustado vuelca la carga; (7) **oficio** de carretero; (8) **economía**: canteras y bosques lejanos se vuelven útiles (el radio de trabajo se duplica) y las caravanas de la 7b llevan más, pero solo por camino.
- *Reemplaza:* la narria queda para la nieve, el barro y la cuesta (en la helada, la narria gana); el acarreo a mano, para lo chico.
- *Si se pierde:* los carros siguen hasta que se rompe una rueda; después quedan **cojos junto al camino**, los niños juegan en ellos, y estudiar uno adelanta el recuerdo.
- *Si falta la condición:* sin animal de tiro ni caminos, la rueda es un **juguete** (los niños empujan carritos de barro); la colonia la sabe y no le sirve, y la carta lo dice.
- *Historia:* la rueda tiene nombre en la lengua; el primer carro, también ("el Carro de Orla"); la crónica: "El año en que la piedra empezó a rodar"; los que arrastraban narrias pierden su oficio (semilla de facción en la 7); un mito posible: "la rueda la trajo el río".
- *Momento:* la primera vez que un carro sale cargado: tira "Orla saca el primer carro de la colonia", Ver, chirrido, la primera rodada queda en el suelo.

**Molinos** (Asentamiento a Gremios; fases 6b y 10). *Muela de mano* (Asentamiento, ya en 6b): una persona de rodillas moliendo (pose y golpe rítmico), harina en vasijas que no se pudre; es trabajo pesado que alguien tiene que hacer cada día. *Molino de agua* (Hierro): la **rueda que gira** en el río (animada, más lenta con la sequía), el molinero, el molino como lugar donde se junta gente y como **bien con dueño** (fase 7); el polvo de harina que estalla (suceso raro con gancho). *Molino de aspas* (Gremios): aspas que giran según el viento del día y se paran heladas. Reemplazan a la muela, que queda en las casas pobres: **se ve quién muele a mano**.

**Escritura** (Muescas de cuenta → runas, Bronce; fase 10). Se ven **piedras rúnicas** (dueños, tumbas, caminos), **tablillas** en estantes de un archivo, el escriba, y los **nombres de las salas escritos sobre la puerta** en el alfabeto de la lengua generada. Mecánica: el saber puede tener un **portador que no muere** (la tablilla), pero se moja, se quema o se roba; cartas entre ciudades que bajan el peso de la distancia en el apego (7b); leyes escritas (7). **La interfaz cambia de voz:** antes de la escritura la historia se lee como **relatos** que se deforman (tradición oral); después, como **registro con fechas**; la crónica nota el corte ("Desde aquí, lo escrito").

**Metal** (Bronce y Hierro; fase 10). Se ve el **horno de fundición** con fuelle (pose de soplar), el resplandor naranja, la **escoria** amontonada, y las herramientas teñidas por su metal (cobre, bronce, hierro: el tinte de material que ya existe en `src/art/materials.ts`). Mecánica: carbón de leña (talar raleando el bosque), la mena del lugar, el estaño que llega por comercio ("El estaño que no llegó"), humo y desmayos (6b), la esponja de hierro y escoria que hay que martillar, herreros con calidad. Reemplaza a la piedra pulida, que queda para los pobres: **se ve quién tiene metal** (clase social, fase 7).

**Imprenta** (Pólvora e Imprenta; fase 10). Se ve la **prensa** (animada), hojas pegadas en las paredes, libros en las casas. Mecánica: los libros **enseñan sin maestro** (más lento), la pérdida del saber casi desaparece salvo por fuego o censura; los rumores que llegaban deformados pasan a **hojas impresas** con el sesgo del impresor (crónicas con punto de vista). La carta de noticias toma el aspecto de una hoja impresa.

**Vapor** (Era del Vapor; fase 11). Se ve la **máquina de bombeo** junto al pozo de la mina (un balancín que sube y baja), humo negro, vagonetas sobre vías tiradas por cable. Mecánica: sacar agua del acuífero para minar hondo (como la máquina de Newcomen), carbón, **presión con aviso** y la válvula como saber (la caldera sin válvula revienta con causa). Reemplaza a la noria de tiro y a los animales de mina; si se olvida, las máquinas quedan oxidándose como monumentos, y los viejos las llaman "la bestia que respira".

Las fichas completas de estas eras, con sus descubrimientos como datos, crisis de transición, sucesos raros y quién decide qué, están en "Eras futuras: fichas listas para programar".

### El arte: familias de sprites nuevas

Todo sigue la guía de `docs/experiencia/visual.md` (pixel art de 12 × 12 generado por código, silueta propia por cosa, el color solo refuerza). Hacen falta seis familias:

| Familia | Qué es | Ejemplos | Cómo se hace y cuánto cuesta |
| --- | --- | --- | --- |
| **Lo que llevan** | Capas de 12 × 12 sobre la hoja del enano: herramienta en la mano por oficio y una pose nueva **cargar** (con bulto) y **arrastrar** | Lanza, punta ennegrecida, arpón, cesto, vasija en la cabeza, brasa en el cuerno, venda, haz de leña | Se componen al armar la hoja del enano (`dwarfSheet`, ya en caché por enano): la herramienta entra en la clave de la caché (8 variantes como mucho). Cero costo por cuadro |
| **Objetos de casilla** | Una capa nueva sobre la casilla (hoy no hay muebles): 1 a 4 variantes, con autoconexión donde hace falta (valla, canal) | Jergón, vasijas, rejilla de ahumar, horno, corral, postes, piedra de rito, tabla de muescas, círculo del consejo, semillero, nasa | Atlas propio de unos 60 sprites × 4 variantes (unos 140 KB) armado al empezar; se hornean en los mosaicos del nivel (fase 6c), así que solo cuestan al cambiar |
| **Vehículos y tiro** | Cosas que se mueven con un enano o un animal | Narria, carro con rueda en 2 cuadros, carretilla, vagoneta, animal de tiro con arnés | Se dibujan como los enanos (por cuadro, solo en pantalla); tope de vehículos por colonia |
| **Fuegos, humos y luces** | Partículas y resplandores por tipo de fuego | Hoguera (chispas), brasa dormida (rojo sin llama), horno (humo recto desde la boca), ahumadero (humo bajo y denso), fundición (resplandor naranja), hongo de luz fría (azul) | Reusa la luz prerrenderizada de la hoguera (`render.ts`) con otro color y radio; partículas de `src/feel/fx.ts` con tope por pantalla |
| **Huella en el terreno** | Variantes de casilla que cuentan lo que pasó | Huerto en hileras, senda pisada, camino allanado, rodadas, pared alisada, grieta, poste podrido | Variantes del atlas de casillas que ya existe; una marca por casilla en los bloques tocados |
| **Íconos de saber** | Un ícono de 9 × 9 por descubrimiento para el Libro de inventos, la tira de "nuevo" y la ficha | Rueda, vasija, horno, muesca, luna… | 27 íconos hoy (unos 9 KB); cada era suma los suyos |

Cada ficha de descubrimiento dice qué sprites de qué familia pide; el agente de arte los escribe en `src/art/` y los muestra en `art.html` con su prueba de forma (que se distingan en gris y con daltonismo, como el resto).

### Con el dedo

- **Ver:** la tira de primera vez abajo, con **Ver**; el brillo de un día sobre la cosa nueva; un punto de "nuevo" en el botón del panel Saber mientras haya Novedades sin mirar.
- **Saber más:** tocar la cosa (el horno, el carro) abre su tarjeta: qué es, quién la hizo, con qué saber y "Ver en el Libro de inventos".
- **Decidir:** lo nuevo que pide decisión llega por los canales de siempre: carta de propuesta (el horno, el ahumadero), un ajuste en la tarjeta (brasa dormida sí o no), un trazo con el dedo (camino allanado, acequia).
- Objetivos de 44 px; textos dentro de los límites de carta.

### Qué cuesta en el teléfono

- **Simulación:** los objetos de casilla son una lista dispersa por bloque (unos 8 bytes cada uno: casilla, tipo, estado, desgaste, autor); 2000 objetos = 16 KB en el guardado, en su bloque. Los vehículos van en arreglos planos (unos 20 bytes cada uno) y **no buscan camino propio**: siguen al enano que los lleva, así que no suman búsquedas; tope de un vehículo cada 8 enanos y 64 en total por ciudad. Las sendas y rodadas se cuentan solo con el paso de vehículos (no de cada enano), en los bloques despiertos, y se revisan una vez por día por tajadas. El "saber que revela" es una consulta a `unlocked` al armar la vista: nada por tick. Meta: menos de 0,05 ms por tick de media extra con 500 N0 + 10 000 N1, medido en `bench.html`.
- **Dibujo:** los objetos quietos se hornean en los mosaicos (solo cuestan al cambiar); lo animado (fuegos, ruedas, vehículos) se dibuja por cuadro solo en pantalla, con un tope de 32 cosas animadas visibles: menos de 0,3 ms por cuadro, sin bajar de 60 fps.
- **Memoria:** atlas de objetos (~140 KB), capas de herramientas en las hojas de enano ya cacheadas (~3,5 KB por enano visible), íconos (~9 KB).
- **Textos:** las escenas, el Libro y los nombres se arman al mostrarse, con caché por `version` como la crónica.

### En qué era y fase entra

- **Desde ahora: el proceso.** Un **agente de vista y profundidad** acompaña cada fase de código (ver "Cómo se trabaja" en `docs/decisiones.md`, 2026-12-18): escribe la ficha de cada cosa nueva antes del código, pide los sprites y revisa al cierre. La revisión de jugabilidad suma el criterio H y el cierre de fase su paso.
- **Fase 6 (cerrada):** la primera vez se anota como `HechoTipo.Otro` con `s = "uso:<saber>"` (convención vigente; ver "La crónica").
- **Fase 6a (se acomodan solos):** el horno, el ahumadero, el corral y el rincón de tallado entran como cartas de propuesta con su ficha; jergón, despensa con vasijas, cortinas y paredes alisadas, con su sprite.
- **Fase 6b (agua):** acequia, pozo, nasa, arpón y muela con su vista y su momento; el humo distinto por fuego.
- **Fase 6e, nueva: Lo que se sabe se ve** (después de cerrar la 6; puede ir en paralelo con la 6a a la 6d, coordinando con ellas los objetos que comparten). Paga la deuda de los 27: campo `seVe` y su prueba, capa de objetos de casilla, herramientas en la mano y pose de cargar, escena de primera vez, Libro de inventos, el saber que revela (huellas, hongos venenosos, números del almacén, fecha de la helada), brasa dormida, narria con sendas, postes y grietas, vasijas que se rompen, velada y cortejo. *Lista cuando:* ninguno de los 27 descubrimientos es solo un número (la prueba de `seVe` pasa y cada uno tiene algo en el mapa o en la interfaz que se ve en una captura), la escena de primera vez sale como mucho una vez por día, y el costo cumple la meta en el teléfono de David. **Estado:** cerrada con la fase 6 sin cumplir del todo la primera parte: la deuda bajó de 21 a 4 contados (tope `DEUDA_TOPE` = 4 en `seve.test.ts`) más 4 escondidos; cada uno tiene su `pendiente` y su tarea (VIS6-04, VIS6-07). La deuda se paga en las fases que tocan cada cosa (decisión del review del 19 de diciembre de 2026: surco y corral con la 6f tramo 2, por las hileras, las cepas y el estiércol de las camas; relato con la fase 7, la velada como costumbre; narria con la fase 10, con la rueda; piedra pulida con la 6g tramo 1 (ficha G12); galería con la 6g tramo 1 (postes que se ven y se pudren si se olvida); el multiplicador de la acequia sobre los bancales secos (`huerto_riego`) y la luz fría con la 6f tramo 2, que decide si se quedan como algo que se ve o se quitan).
- **Fase 7 (sociedad):** lo viejo que se extraña como semilla de facción; el consejo con carta; quién tiene metal o muele a mano como clase.
- **Fase 10 (eras 3 a 6):** rueda, carro, carretilla y caminos allanados; molinos; escritura y archivo; metal; imprenta. Cada era trae su lista de fichas antes del código.
- **Fase 11 (eras 7 a 9):** vapor, vías y vagonetas, electricidad por barrios con su vista.

### Lo primero que se puede implementar

*Estado: los cuatro están hechos (6e, tajadas 1 a 3).*

1. **El campo `seVe` y su prueba de contenido** (solo datos): vuelve medible la deuda (hoy 21 de 27 no se ven) y obliga a cada descubrimiento nuevo a traer su ficha.
2. **Lo que llevan en la mano:** herramienta por oficio según el saber (lanza, punta ennegrecida, arpón, cesto, vasija) y la pose de cargar, solo en `src/art/` y el dibujante. No toca la simulación y cambia la vista desde el primer minuto.
3. **Dos descubrimientos que pasan de número a mecánica:** **Brasa dormida** (la hoguera duerme de noche: luz o leña) y **Muescas de cuenta** (el almacén pasa de palabras a números). Tocan `stoneage.ts` y la pantalla del almacén, nada más.
4. **La escena de primera vez y el Libro de inventos** en el panel Saber, leyendo los hechos de la crónica que ya existen.

## Eras futuras: fichas listas para programar

Encargo del coordinador (18 de diciembre de 2026): diseñar, antes del código de las fases 10 y 11, las eras que siguen al Asentamiento con sus descubrimientos como datos y la ficha del cimiento 19 para cada uno: la Era del Bronce con la rueda y el transporte, los molinos de agua y de viento (sobre "Agua, viento y energía"), el metal (minería, fundición, herrería y aleaciones) y, más breve, la escritura, la imprenta y el vapor. Decisión completa en `docs/decisiones.md` ("Eras futuras", 2026-12-18). Esta sección amplía "Ejemplos de eras posteriores" de "Descubrimientos que se ven" sin cambiar lo que allí se decidió: la rueda y el carro, los molinos, la escritura, el metal, la imprenta y el vapor siguen siendo como dicen esos ejemplos, y aquí se vuelven datos, crisis y sucesos.

*Cimientos 8, 19, 13, 14, 10 y 11. Fases 10 y 11; nada programado todavía, salvo los datos de entrada al Bronce en `src/content/eras.ts`. Cada era trae además lo que le piden "Agua" (fuerza y energía), "Varias ciudades" (topes por era), "Huertos vivos", "Comercio" y "Elaboración" en sus tablas "Por era".*

### La idea en una frase

Cada era futura es **un cambio en cómo se mueve, se calienta y se recuerda la colonia**, y cada uno se ve: en el Bronce la carga empieza a **rodar**, el fuego aprende a **fundir** y la palabra queda **tallada**; en el Hierro el **río trabaja** (rueda, molino, martillo) y el metal se vuelve de todos; en los Gremios **el viento muele**, el horno crece hasta comerse el bosque y los carros corren por **vías**; con la imprenta **el saber deja de necesitar maestro**; con el vapor **el fuego saca el agua** de la mina. Ningún paso es un porcentaje: cada uno pone algo en el mapa, cambia quién hace qué y deja una historia con nombre.

### Qué funciona y qué frustra en otros juegos

| Juego | Cómo lo hace (leído en sus wikis) | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Dwarf Fortress: metal | El fundidor convierte mena en barras con combustible; el combustible es carbón de leña (horno de leña, un tronco da una barra) o coque de hulla, y el juego los llama igual ("fuel", "coal", "refined coal"); el bronce es cobre + estaño (o casiterita + mena de cobre); el acero pide hierro, arrabio, fundente (caliza, dolomía, mármol…) y combustible en dos pasos; las menas de hierro y los fundentes salen casi solo en capas sedimentarias, así que sin ellas el acero depende del comercio o de fundir lo que traen los invasores; la forja de magma no gasta combustible | El lugar decide qué metal se puede hacer; la cadena tiene pasos que se ven (mena, barra, objeto); fundir lo ajeno es una salida | Tres nombres para lo mismo (combustible, carbón, carbón refinado) confunden; descubrir tarde que el lugar no sirve para el acero; las órdenes de trabajo en menús |
| Dwarf Fortress: transporte | La carretilla lleva una pieza pesada sin que el peso frene a quien la empuja, sube escaleras, pero solo se usa para piezas de 75 Γ o más y solo hacia el montón que la tiene asignada; el carro de mina lleva cinco veces más, pero pide vía, paradas y rutas con condiciones, y atropella a quien se cruza | El transporte se ve y tiene accidentes con causa | Reglas escondidas (por qué esta carretilla no se usa); rutas y condiciones en menús: "una fase de planificación compleja" según su propia wiki |
| Dwarf Fortress: molinos | Rueda de agua de 3 casillas sobre agua que "corre" con 4/7 de hondo; molino de viento de 40, 20 o 0 de fuerza según la latitud, solo al aire libre y no sobre hielo; la muela pide 10 de fuerza; la muela de mano la mueve el enano; si se corta la fuerza, el trabajo de la muela se pierde y hay que volver a pedirlo; existe una "máquina de movimiento perpetuo" con una bomba que alimenta su propia rueda | Cada fuente depende del lugar; la muela de mano sigue sirviendo | "Corre" no es intuitivo; un mapa sin viento no tiene molinos nunca y nadie lo dice antes; perder el trabajo al cortarse la fuerza; el truco del movimiento perpetuo |
| Dwarf Fortress: escritura | Bibliotecas con eruditos que meditan y discuten temas; un contador invisible cada medio año da puntos; la investigación tarda décadas y su propia wiki dice que hoy tiene poco efecto en el juego; los libros se copian, se roban y es difícil saber cuáles se tienen | El saber vive en personas y en libros que se pueden robar | Décadas para algo que casi no cambia nada; todo es invisible |
| RimWorld | Investigación en una mesa, un proyecto a la vez, por puntos; una tribu paga 1,5 veces lo medieval y 2 veces lo industrial; herrería a leña o eléctrica (lo mismo, con otro combustible); los componentes son el cuello de botella de todo lo eléctrico y los aparatos se descomponen y piden un componente para volver a andar; molino de viento proporcional al viento con una franja libre de 7 × 18 (cada obstáculo quita 20 %); rueda de agua de 1100 W constante que se para si el río se hiela; los libros (novelas, manuales, planos) se leen por gusto y algunos suman investigación | La tecnología es un mueble que se construye; el lugar decide la energía; el costo extra de la tribu dice que saltar etapas cuesta | "Un colono parado frente a una mesa"; la mayoría de los proyectos son números; las descomposiciones al azar; la investigación no la tiene nadie (no se pierde si muere el investigador) |
| Civilization VII, Humankind | Edades con crisis y legados; la ciudad cambia de aspecto por edad | La transición como etapa con crisis (ya la usamos desde la fase 5) | El aspecto lo da la etiqueta de la edad, no lo que se sabe |
| Manor Lords, The Settlers | Animales de tiro que arrastran la obra; cada mercancía se ve viajar | El tiro limita y se ve | Atascos que cuesta leer en grande |

**Lo que tomamos:** de Dwarf Fortress, que el lugar mande (sin estaño, sin hierro sedimentario o sin viento, cambia el camino), los pasos visibles de la cadena del metal, la carretilla que sube por donde el carro no y los accidentes con causa; de RimWorld, que cada saber sea un mueble con reglas, que el lugar elija la energía y que saltar etapas cueste; de las dos, la muela de mano que sigue sirviendo. **Lo que evitamos:** los nombres que se pisan (aquí "carbón" es la hulla de la roca y "leña dormida" el de la carbonera, y la tarjeta lo dice), descubrir tarde que el lugar no sirve (la tarjeta de elegir lugar ya muestra menas y viento: aquí además dice qué eras aprieta), las reglas escondidas de uso (cada carro, carretilla y muela dice por qué se usa o no), las rutas en menús (se traza con el dedo), perder trabajo al cortarse la fuerza (la red va más lenta, no se corta), el movimiento perpetuo (la rueda pide cuenca con corriente, no agua que ella misma sube), la investigación invisible que tarda décadas y la descomposición al azar.

**La historia real da la profundidad** (Wikipedia, leída con curl; fuentes al final). El torno de alfarero (4500–3300 a. C.) es anterior a las primeras ruedas macizas de disco con agujero para el eje; la rueda más vieja con eje, de los pantanos de Liubliana, es de hacia 3130 a. C.; la de rayos aparece con la cultura Sintashta hacia 2000 a. C. y trae el carro de guerra; un carro de dos ruedas pide cerca de un 40 % menos de tiro que uno de cuatro con el mismo peso. En la ciénaga de Somerset se tendió en 3807 a. C. un camino de tablones (el Sweet Track) para cruzar el barro. El cobre de Timna se mina desde el V milenio a. C. y la arena se vuelve verde y azul cerca de las minas; la mina de Great Orme dio cobre para unas 2000 toneladas de bronce. El primer bronce fue de **cobre con arsénico** (meseta iraní, V milenio a. C.): la mena ya lo trae, el metal sale más duro y se funde mejor, y quien lo funde respira humo venenoso. El bronce de estaño ató a pueblos lejanos: el barco de Uluburun (siglo XIV a. C.) llevaba unas 20 toneladas, sobre todo lingotes de cobre y de estaño "con orejas". Hacia 1200 a. C. el **colapso de la Edad del Bronce** derrumbó palacios y rutas (sequías, terremotos, invasiones, rutas cortadas) y después el hierro, que no necesita estaño, se extendió. Para picar roca dura se usó **fuego contra la roca** desde la Edad del Cobre: calentar la pared y enfriarla para que se raje. El **carbón de leña** se hace en una pila tapada con tierra que el carbonero cuida días o semanas: por el **color del humo** sabe cómo va (blanco y denso, todavía verde; azulado y casi transparente, listo); fue una de las grandes causas de la tala de Europa central, y la respuesta fue el **monte de rebrote**, que se corta por turnos. El **horno bajo** de hierro no funde el metal: da una "esponja" de hierro y escoria que hay que martillar; el aire entra por toberas con fuelles; en el Levante hubo fuelles de olla con un cuero atado. El **martinete** movido por agua aparece en China hacia el siglo I. La rueda de agua y los engranajes son griegos (Filón de Bizancio, siglo III a. C.); en **Barbegal** (Arlés, siglos II y III) 16 ruedas en dos filas molían unas 4,5 toneladas de harina al día, pan para unas 10 000 personas. El primer **molino de viento** (Persia, siglos VII a IX) tenía aspas horizontales y se hizo para **subir agua** antes que para moler; el de poste europeo (siglo XII) se volcaba con viento fuerte hasta que se enterró su pie en un montículo. Una **nube de harina** voló el molino Washburn A de Minneapolis en 1878 (18 muertos). En la mina de **Falun** la montaña rugió todo el verano de 1687 y se hundió la noche de San Juan, cuando nadie trabajaba; en 1719 se encontró allí el cuerpo intacto de un minero muerto 42 años antes, conservado por el agua de vitriolo, y lo reconoció su antigua novia. Los mineros alemanes de 1556 llamaban "perros" a sus carros sobre tablones por el ruido. La **escritura** cuneiforme nace de fichas de barro para contar ganado y mercancías (desde el IX milenio a. C.; tablillas en Uruk a fines del IV); las tablillas sin cocer se mojaban y se reciclaban, y muchas llegaron a nosotros porque **un incendio las coció**. "Runa" viene de una palabra germánica que quiere decir "secreto, misterio". Bi Sheng, un artesano sin estudios, hizo tipos móviles de barro cocido hacia 1040; Gutenberg (hacia 1440) juntó la prensa de tornillo del vino y el aceite, los tipos sueltos de una aleación de plomo, estaño y antimonio, el códice y el papel. La primera máquina de vapor útil (Newcomen, 1712) servía para **sacar agua de las minas**; la "amiga del minero" de Savery (1698) prometió más de lo que dio; las calderas reventaban por válvula trabada, poca agua, óxido o un fogonero mal enseñado.

### Reglas comunes de las eras futuras

1. **Datos, no código.** Cada descubrimiento es una `DescubrimientoDef` (`src/content/saber.ts`) con los campos de siempre (`requires`, `when`, `skill`, `minLevel`, `cost`, `unlocks`, `why`, `key`, `rare`) y su `seVe`. Se agregan **al final** de la lista (los ids se guardan en partidas) y `ERAS` (`src/core/saber/api.ts`) crece al final: `"hierro_reinos"`, `"gremios"`, `"polvora_imprenta"`, `"vapor"`. Las condiciones de `when` usan la gramática del motor de eventos; las métricas que hoy no existen van marcadas con † y las agrega la fase que implementa el descubrimiento.
2. **Campos nuevos propuestos** (los agrega la fase 10, todos opcionales):
   - `ensena`: cómo pasa de una persona a otra. **"comun"** (lo aprende todo el clan, como hoy); **"oficio"** (de maestro a aprendiz, que es la enseñanza de hoy); **"taller"** (se aprende **ayudando**: quien trabaja tres veces junto a un portador en su obra lo aprende, sin asignar maestro: así se aprende a cuidar la carbonera o a fundir); **"secreto"** (desde los Gremios: solo enseña a quien es del gremio, salvo que el jugador lo abra en la carta del gremio).
   - `escrito`: si se puede guardar en una **tablilla** (desde las runas) o un **libro** (desde la imprenta). Un saber escrito cuyo último portador muere no queda "olvidado" sino **dormido** mientras exista su tablilla: cualquiera que sepa leer runas lo recupera a un cuarto del costo (hoy recordar cuesta la mitad). La tablilla se moja, se quema o se roba, y eso se ve.
   - `sirve`: la condición para que el saber **sirva** (no para saberlo). Si falta, el saber está y la tarjeta dice "no sirve todavía" con la causa (la rueda sin animal de tiro, el bronce sin estaño, el molino de aspas sin viento en el lugar). Es la regla 7e de "Descubrimientos que se ven" vuelta dato.
   - `concepto`: la idea con la que la lengua de la colonia lo nombra (un compuesto, como ya arma `idioma/`): "tronco que camina" para la rueda, "leña dormida" para el carbón, "cobre casado" para el bronce. De ahí sale el nombre propio del saber y del primer objeto, con su traducción.
   - `primeraVez`: el texto de la tira del momento (con `{n}` = quien la usa), como mucho 60 caracteres.
3. **Chispa con quién.** El `skill` y el `minLevel` dicen qué oficio tiene la idea; además cada ficha dice qué **rasgo** la hace más probable (curioso, terco, imaginativo, paciente) y qué **exposición** la adelanta (ver algo, trabajar en un lugar, comerciar con quien ya lo sabe, estudiar una ruina o un objeto roto). La exposición es un contador barato que la línea de indagación ya puede leer (`candidates`).
4. **Lo básico lo hacen solos; lo trascendental lo decides tú; los enanos sugieren con cartas** (cimiento 13). Cada era trae su tabla de quién decide qué. Las cartas de sugerencia siguen la forma de la 6a: dicen quién lo pide, por qué (una necesidad medida) y dónde, con Aceptar, Mover o Rechazar. Lo que cambia por era es la **escala**: en el Bronce todavía se decide por obra; desde el Hierro se decide por **trazo y zona** (camino, vía, bosque de tala, barrio de talleres) y la colonia llena lo trazado.
5. **El momento** sale la primera vez que el saber se **usa**, como mucho uno por día (regla 8 de "Descubrimientos que se ven"); lo demás espera en Novedades. Lo que solo mejora algo que ya se ve no tiene momento.
6. **Lo que reemplaza queda.** La narria sigue en la nieve, la muela de mano en las casas pobres, la piedra pulida en las herramientas de quien no tiene metal, la tablilla en el archivo cuando llega el libro. Cada ficha dice qué queda y quién lo extraña.
7. **Costo por era**, con la escala de siempre (500 N0 + 10 000 N1): lo nuevo de cada era suma **menos de 0,02 ms por tick de media** y **menos de 0,1 ms por cuadro**, medido en `bench.html` con un mapa de esa era. Las cuadrillas N1 no empujan carros ni cuidan carboneras: su rendimiento usa lo que **existe y se ve** en su barrio (cuántos carros, si hay molino, si hay herrero), como un multiplicador que es consecuencia de algo visible (regla 2 de "Descubrimientos que se ven").

### Era 3 · Bronce y Runas: la carga rueda, el fuego funde, la palabra queda

**Qué la abre.** Salir del Asentamiento pide sostener los cinco medidores sobre 75 (ya en `src/content/eras.ts`). Propuesta para la fase 10: el conocimiento del Asentamiento pasa a pesar las claves como en la Piedra Viva, **una parte de la era que viene**: `claves: { piedra_viva: 20, asentamiento: 50, bronce_runas: 30 }`, y las claves del Bronce que cuentan son **Piedra que sangra**, **Tronco que camina**, **Muesca que habla** y **Leña dormida** (con 30 % de peso y umbral 75 hacen falta al menos dos de las cuatro). El medidor de energía cuenta la leña dormida como combustible doble (calienta más). `salida: true` en el Asentamiento cuando entre la fase 10.

**Descubrimientos como datos**

| # | id | Nombre | Dominio | Requiere | Condición (`when`) | Quién (oficio, nivel, rasgo; exposición) | Costo | Claves (`unlocks`) | Se enseña | Clave de era |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | `torno` | Disco que gira (torno de alfarero) | materiales | `barro` | `vasijas>=20` † | artesanía 4, paciente; hacer vasijas | 24 | `torno` | oficio | no |
| B2 | `rueda` | Tronco que camina (rueda y eje) | transporte | `narria` o `torno` | — (`sirve`: animal de tiro y suelo allanado o duro) | construcción 4 o artesanía 4, curioso; ver rodar un tronco bajo la narria, el torno | 30 | `carro` | oficio (carretero) | sí |
| B3 | `allanar` | Piso de carro (camino allanado y rampa) | construcción | `rueda` | `carros>=1` † | construcción 5, terco; carros atascados | 26 | `camino_carro`, `rampa_carro`, `tablones` | taller | no |
| B4 | `carbon_lena` | Leña dormida (carbonera) | energía | `brasa_dormida`, `galeria` | `combustible>=20` | cocina 4 o construcción 4, paciente; hogueras dormidas con brasa al alba | 28 | `carbonera` | taller | sí |
| B5 | `fuego_roca` | Fuego contra la roca | construcción | `fuego`, `galeria` | `profundidad_max>=6` | minería 5, terco; picar granito o diorita | 24 | `fuego_roca` | taller | no |
| B6 | `cobre_frio` | Cobre a golpes (cobre martillado en frío) | materiales | `piedra_pulida` | `mena_cobre_vista>=1` † | artesanía 3, curioso; picar una casilla de cobre | 20 | `cobre_frio` | oficio | no |
| B7 | `fuelle` | Odre que sopla (fuelle de piel) | energía | `corral`, `horno` | — | cocina 5 o artesanía 5; avivar el horno | 22 | `fuelle` | taller | no |
| B8 | `fundicion` | Piedra que sangra (fundir cobre) | materiales | `cobre_frio`, `fuelle`, `carbon_lena` | `mena_cobre_vista>=3` † | artesanía 6, curioso; una mena verde que cayó al horno | 36 | `fundicion`, `cobre` | taller | sí |
| B9 | `cobre_ajo` | Cobre que huele a ajo (bronce de arsénico) | materiales | `fundicion` | `veta_gris>=1` † | artesanía 6, imprudente; fundir la veta gris | 28 | `bronce_gris` | oficio | no (raro) |
| B10 | `bronce` | Cobre casado (bronce de estaño) | materiales | `fundicion` | (`sirve`: estaño del mapa o de una caravana) | artesanía 8, paciente; ver estaño en un lingote de caravana o en la roca | 40 | `bronce`, `colada` | oficio | no |
| B11 | `runas` | Muesca que habla (runas) | instituciones | `muescas` | `poblacion>=50` | social 6 o artesanía 6, imaginativo; tallar marcas de dueño en vasijas | 34 | `runas`, `piedra_runica` | oficio (escuela de runas, carta) | sí |
| B12 | `tablillas` | Barro que recuerda (tablillas y archivo) | instituciones | `runas`, `barro` | `especialistas>=10` † | social 6, ordenado; contar el almacén | 30 | `archivo`, `escrito` | oficio | no |
| B13 | `cigonal` | Cigoñal | energía | `pozo` (6b) | `huertos>=6` | agricultura 5; regar a mano desde el pozo | 22 | `cigonal` | taller | no |
| B14 | `rayos` | Rueda de rayos | transporte | `rueda`, `bronce` | `carros>=4` † | construcción 7, curioso; rueda maciza rajada | 36 | `carro_ligero` | oficio (carretero) | no |

Se pierden todos igual (regla 6 de "Descubrimientos que se ven"): muere el último portador y lo hecho queda; lo que se olvida es hacer y reparar. Lo propio de cada uno va en su ficha.

**Fichas**

**B1 · Disco que gira** (`torno`)
- *Vista:* el **torno** junto al rincón del barro (objeto de casilla, disco que gira en 2 cuadros) y la alfarera sentada con las manos en el barro (pose de tornear); las vasijas de la despensa pasan a verse **iguales en fila**, con la decoración de la cultura.
- *Mecánica:* las vasijas salen el doble de rápido y parejas; nace el oficio de alfarero, que deja de recolectar; vasijas de sobra se vuelven **bien de caravana** (7b). Abre la ruta del barro hacia la rueda.
- *Reemplaza:* la vasija a mano queda para lo ritual (urnas, ofrendas: se ven distintas). Si se olvida, el torno queda quieto con barro seco encima.
- *Historia:* crónica "El año en que el barro empezó a girar"; mito "el torno es una rueda que no quiso irse"; concepto "disco que gira"; gancho: el niño que pone el torno de costado (chispa de la rueda).
- *Momento:* "{n} hace girar el primer torno" + Ver + golpeteo rítmico.
- *Dibujos:* torno (objeto, 2 cuadros); pose de tornear; vasija torneada (variante de la vasija de la despensa).
- *Costo:* un objeto de casilla quieto; la vasija torneada es la misma cuenta de vasijas con otro sprite.

**B2 · Tronco que camina** (`rueda`). La ficha completa está en "Ejemplos de eras posteriores" (capacidad 1, 4 y 8; suelo; sin rutas en menús; tiro; desgaste; accidentes con aviso; carretero; economía). Se suma:
- *Datos:* dos rutas como en la historia (narria o torno); `sirve` pide un animal de tiro adulto del corral (o dos enanos que empujan, a media carga) y suelo allanado o roca lisa. Sin eso es **juguete**: los niños empujan carritos de barro y la carta dice "Saben hacer ruedas, pero no hay animal que tire ni camino donde rueden".
- *Decisión nueva:* **quién tira**. El jugador elige en la tarjeta del corral cuántos animales se usan para tirar (cansan y comen más, dan menos crías) y cuántos para carne: la primera pregunta de logística de la partida, con un toque.
- *Concepto:* "tronco que camina". *Mito:* "la rueda la trajo el río" (ya escrito).
- *Costo:* vehículos con el tope de "Descubrimientos que se ven" (uno cada 8 enanos, 64 por ciudad), sin camino propio: siguen al carretero.

**B3 · Piso de carro** (`allanar`)
- *Vista:* el **camino allanado** (variante de casilla, piedra apisonada con bordes) y las **rampas de carro** (rampa ancha con rodadas) donde hoy hay escaleras; en el barro, **tablones** tendidos (otra variante); las **rodadas** se marcan con el uso.
- *Mecánica:* se traza con el dedo como la acequia; allanar cuesta trabajo por casilla y deja paso rápido a todos (no solo a los carros); un carro fuera del camino va a la mitad y gasta la rueda el doble. Las galerías de 2 de ancho dejan cruzarse; en las de 1, el carro espera y la tarjeta lo dice. **Los enanos sugieren**: cuando un tramo junta muchos atascos, sale la carta "Los carros se traban en la cuesta del pozo: ¿allanar 12 casillas?" con el trazo en fantasma.
- *Reemplaza:* la senda pisada de la narria (6e) sigue donde no hay camino. Si se olvida, el camino queda pero se rompe con los años (baches que nadie tapa).
- *Historia:* el primer camino tiene nombre ("el Camino de Orla", en la lengua); los tablones en el barro guardan su año ("la madera se cortó el año 9"), como el camino de la ciénaga de Somerset; gancho del carro sin cuña en la rampa.
- *Momento:* "El primer carro rueda por el Camino de Orla" (al terminar el primer tramo con un carro encima).
- *Dibujos:* camino allanado (autoconexión de 16), rampa de carro, tablones en el barro, bache; marca de "trazo imposible" en rojo (ya existe para la acequia).
- *Costo:* variantes del atlas de casillas horneadas en los mosaicos; la cuenta de atascos es un contador por bloque que sube al esperar un carro (O(1)) y se mira una vez por día.

**B4 · Leña dormida** (`carbon_lena`)
- *Vista:* la **carbonera**: un montículo de tierra con humo saliendo por agujeros, en la superficie o en una caverna con tiro; el **carbonero** con la pala que abre y tapa agujeros (pose); el humo cambia de color: **blanco y espeso** (todavía verde), **gris**, **azulado y casi transparente** (listo); al abrirla, montones de **leña dormida** negros. En el bosque se ven los **tocones** de lo talado.
- *Mecánica:* convierte leña en un combustible que calienta el doble (el único que sirve para fundir); una tanda tarda unos días y **hay que cuidarla**: si nadie la atiende (el carbonero se fue a comer, una tormenta) puede **arder entera** (se pierde la tanda, humo negro y un aviso) o **hundirse**. La tala para carbón **ralea el bosque** del mapa: la decisión es **qué bosque se tala** (zona "no tocar" con el dedo). El jugador lee el humo sin abrir nada: lo que el carbonero sabe, la pantalla lo muestra.
- *Reemplaza:* la leña sigue para hogueras y horno. Si se olvida, las carboneras quedan como manchas negras en el suelo y la fundición se apaga.
- *Historia:* el carbonero vive aparte (es un oficio solitario: los rasgos de soledad lo buscan); crónica "El bosque de {lugar} se volvió humo"; mito "la leña se duerme bajo la tierra y despierta más caliente"; gancho del bosque raleado (crisis de transición).
- *Momento:* "{n} abre la primera carbonera: la leña salió negra y liviana".
- *Dibujos:* carbonera en 3 estados de humo (objeto 2 × 2 con partículas de 3 colores), tocón (huella en el terreno), montón de leña dormida, pose de palear.
- *Costo:* una carbonera es un objeto con un temporizador y un estado (cuidada o no) revisado una vez por hora; tope de 8 por ciudad. Los tocones son una variante de casilla.

**B5 · Fuego contra la roca** (`fuego_roca`)
- *Vista:* una **hoguera pegada a la pared** de la galería, la roca enrojecida y luego **rajada** (variante de casilla), vapor al echar agua.
- *Mecánica:* en roca muy dura (granito, diorita, cuarcita) picar con fuego es más rápido que a pico, pero **llena de humo la región** (6b): sin chimenea hay tos y, más hondo, desmayos. La decisión es **por galería**: fuego (rápido, ahumado, gasta leña) o pico (lento, limpio). Con el bronce, el pico gana en roca media; el fuego queda para la más dura.
- *Reemplaza:* nada; convive con el pico hasta la pólvora. Si se olvida, la roca dura vuelve a ser lenta.
- *Historia:* crónica "Se abrió la galería del granito con fuego"; gancho: el aire muerto después del fuego en una galería cerrada (suceso de la Piedra Viva que se vuelve más probable).
- *Momento:* "{n} echa agua a la roca caliente y la piedra se raja".
- *Dibujos:* fuego de pared (reusa la hoguera con otro encuadre), roca rajada, vapor (partícula).
- *Costo:* una orden de excavar con otra duración y una suma de humo por región; nada nuevo por tick.

**B6 · Cobre a golpes** (`cobre_frio`)
- *Vista:* **cuentas y punzones de cobre** en la mano y al cuello (lo que llevan: cuentas rojizas), la mena verde con **tierra verde** alrededor de la boca de la galería (como la arena verde de Timna).
- *Mecánica:* el cobre de la veta se martilla en frío: punzones, anzuelos y adornos, no herramientas de trabajo (es blando). Los adornos son lo primero que **marca quién tiene** (semilla de clase de la fase 7) y dan buen ánimo a quien los lleva. La mena verde se vuelve visible en la lente de minería: el saber revela.
- *Reemplaza:* las cuentas de hueso, que quedan para los niños.
- *Historia:* el primer adorno de cobre tiene nombre y dueño; mito "el cobre es la sangre seca de la montaña"; gancho: un adorno perdido que aparece en una tumba.
- *Momento:* "{n} lleva al cuello la primera cuenta de cobre".
- *Dibujos:* cuentas al cuello (capa de 12 × 12 en la hoja del enano), punzón de cobre (mano), tierra verde (huella).
- *Costo:* una capa en la hoja cacheada del enano; ningún costo por cuadro.

**B7 · Odre que sopla** (`fuelle`)
- *Vista:* un **fuelle de cuero sobre una olla** junto al horno, y alguien que lo pisa o lo aprieta con ritmo (pose de soplar); el fuego del horno pasa de naranja a **amarillo blanco** mientras sopla.
- *Mecánica:* el fuelle es **trabajo**: el horno de fundir pide un soplador mientras funde (dos personas por tanda). Así fundir compite con otros trabajos y el oficio se ve. Más tarde la rueda del agua lo mueve sola (G2) y el soplador queda libre.
- *Reemplaza:* soplar con la boca o con un tubo (los niños lo siguen haciendo en la hoguera).
- *Historia:* sale de la piel del corral: si se olvida el corral, se acaban los cueros nuevos; mito del viento encerrado en un odre.
- *Momento:* sin momento propio (es mejora del horno); su primera vez va dentro del momento de B8.
- *Dibujos:* fuelle de olla (objeto 1 × 1, 2 cuadros), pose de pisar el fuelle.
- *Costo:* un objeto de casilla y un trabajo más en el tablero.

**B8 · Piedra que sangra** (`fundicion`)
- *Vista:* el **horno de fundir** (más alto que el de pan, con tobera y fuelle), el **resplandor naranja** en la galería, la **colada** que corre roja al molde, la **escoria** amontonada afuera (huella que queda para siempre), y las herramientas que se tiñen de **cobre** (tinte de `src/art/materials.ts`).
- *Mecánica:* mena de cobre + leña dormida + soplador = lingotes; los lingotes son el primer **bien que vale lejos** (caravanas). Las herramientas de cobre duran más que las de piedra pulida y se **refunden** cuando se gastan (nada se tira). La fundición **siempre entra con carta** (humo: la colonia propone dónde, lejos de los dormitorios y con tiro). Riesgos con causa: humo (6b), **quemaduras** de colada, el horno que se raja si se enfría de golpe.
- *Reemplaza:* la piedra pulida queda para quien no tiene metal: **se ve quién lleva cobre** (fase 7). Si se olvida, el horno queda frío y las herramientas de cobre se gastan sin reponerse (la barra de desgaste lo avisa).
- *Historia:* "el Primer Lingote" con nombre; quien la logró gana epíteto ("Hilda la de la Piedra que Sangra"); crónica "La montaña sangró cobre"; mito "el cobre estaba dormido en la piedra verde y el fuego lo despertó"; gancho: la escoria como señal en una ruina (los montones de escoria dicen que ahí se fundió).
- *Momento:* "{n} ve correr el primer cobre de la colonia" + Ver + siseo + resplandor de un día.
- *Dibujos:* horno de fundir (objeto 2 × 2, 3 cuadros de fuego), colada (partícula), montón de escoria (huella, 3 variantes), lingote en la despensa, tinte de cobre en todas las manos de herramienta.
- *Costo:* un estado por horno (calor, tanda, soplador), revisado por tanda, no por tick; la luz reusa la de la hoguera con otro color; tope de 32 animados visibles.

**B9 · Cobre que huele a ajo** (`cobre_ajo`, raro)
- *Vista:* algunas vetas de cobre se ven **grises** en la lente de minería (marca por veta sacada de la semilla, sin material nuevo); al fundirlas, el humo sale **blanco** y la tarjeta dice "huele a ajo".
- *Mecánica:* da un metal más duro que el cobre sin estaño (una salida para el lugar sin estaño), pero quien funde sin chimenea acumula **daño lento** (temblor de manos, piel manchada) que la ficha muestra y que acorta su vida. La decisión: fundir la veta gris con buen tiro, fundirla igual o dejarla. Abre el suceso "El estaño que no llegó" (ya escrito).
- *Reemplaza:* nada; se deja de usar cuando llega el estaño o el hierro.
- *Historia:* la causa de muerte entra en la biografía ("murió del humo blanco"); mito del herrero cojo que la tradición cuenta de un fundidor real; gancho por persona.
- *Momento:* sin escena alegre: la primera tanda sale con una línea de advertencia "Humo blanco en la fundición: huele a ajo".
- *Dibujos:* veta gris (variante de la mena), humo blanco (partícula), manos con temblor (pose sutil en el sprite).
- *Costo:* un bit por veta y un contador por persona (exposición), revisado una vez por día.

**B10 · Cobre casado** (`bronce`)
- *Vista:* herramientas y objetos con **tinte de bronce** (dorado oscuro); **moldes** de piedra en el taller; la **colada en molde** (objeto que pasa de rojo a dorado en 2 días); lingotes de estaño llegando con la caravana (si viene de afuera).
- *Mecánica:* el bronce pide **estaño**: del mapa (pocas vetas) o de una **caravana** (7b). Eso crea la primera **dependencia de afuera**: la ruta del estaño se ve en el mapa del mundo, puede cortarse (crecida, guerra, colapso) y el jugador decide cuánto guardar. Con molde, el mismo objeto sale igual muchas veces (herramientas en serie); el pico de bronce cava más rápido (se ve en la mano). Lo que se gasta se refunde.
- *Reemplaza:* el cobre queda para adornos y ollas; la piedra pulida, para los pobres. Si se olvida, quedan herramientas de bronce que nadie sabe rehacer: la barra de desgaste baja en toda la colonia a la vez.
- *Historia:* concepto "cobre casado" (la boda de dos metales: rito posible en la fase 7); crónica "Llegó el estaño y el cobre se casó"; gancho de la ruta del estaño ("El estaño que no llegó", "El año sin estaño").
- *Momento:* "{n} rompe el molde: sale la primera hacha de bronce".
- *Dibujos:* tinte de bronce, molde (objeto 1 × 1 con 2 estados), lingote de estaño (con "orejas", forma propia), mula o hozador de caravana con carga.
- *Costo:* el estaño es un recurso más del almacén; la ruta es una caravana de la 7b (una cuenta por hora).

**B11 · Muesca que habla** (`runas`)
- *Vista:* **piedras rúnicas** (dueños, tumbas, caminos), los **nombres de las salas sobre la puerta** en el alfabeto de la lengua generada (la lengua ya existe en `idioma/`), el escriba con el punzón; la **crónica cambia de voz**: antes, relatos que se deforman; después, registro con fechas ("Desde aquí, lo escrito", ya decidido).
- *Mecánica:* (1) **Escuela de runas** por carta: un maestro enseña a varios a la vez, pero esos no producen mientras aprenden (decisión de cuántos); (2) la **piedra rúnica** de un muerto lo hace recordado (el duelo baja y su nombre no se deforma en la tradición); (3) las **marcas de dueño** en vasijas y lingotes bajan los robos (fase 7); (4) los saberes con `escrito` pueden guardarse en tablilla (B12).
- *Reemplaza:* las muescas siguen para contar rápido; la tradición oral sigue, pero lo escrito la corrige (y los mayores pueden ofenderse: crisis "Lo dicho y lo escrito").
- *Historia:* el alfabeto lo inventa una persona y lleva su nombre en la crónica; concepto "muesca que habla"; la palabra para "runa" sale del concepto de **secreto**, como en las lenguas germánicas; mito "las runas las tallaron los espíritus de la roca y una niña las copió".
- *Momento:* "{n} talla la primera piedra con runas: dice {nombre}".
- *Dibujos:* piedra rúnica (objeto, 3 variantes), cartel de sala (capa sobre la puerta, texto generado en píxeles de 3 × 5), punzón (mano), pose de tallar sentado.
- *Costo:* las piedras son objetos quietos; el texto de los carteles se arma una vez por sala y se hornea en el mosaico.

**B12 · Barro que recuerda** (`tablillas`)
- *Vista:* el **archivo**: estantes con tablillas de barro, un escriba que cuenta; las tablillas **crudas** (pardas) y **cocidas** (rojizas) se distinguen.
- *Mecánica:* el **saber dormido**: un saber `escrito` cuya última persona muere queda en su tablilla y se recupera a un cuarto del costo por quien lea runas. Las tablillas crudas **se mojan** (una filtración del 6b las borra: aviso antes) y se reciclan; cocerlas cuesta leña y las hace durar. Un **incendio** en el archivo destruye lo cocido a medias… y cuece lo crudo (suceso raro "El fuego que guardó"). El archivo cuenta para el medidor de instituciones. Desde aquí el almacén guarda **cuentas escritas**: la ficha de la despensa muestra lo que entró y salió por estación.
- *Reemplaza:* la memoria de los mayores, que sigue en la tradición. Si se olvida leer las runas, el archivo queda como **ruina que enseña**: estudiarlo recupera las runas.
- *Historia:* el archivo tiene nombre; cada tablilla nombra a quien la escribió; crónica "Se escribió el saber de {x} antes de que muriera {y}".
- *Momento:* "{n} guarda la primera tablilla en el archivo".
- *Dibujos:* estante de tablillas (objeto, 4 grados de lleno), tablilla cruda y cocida (íconos), escriba con punzón (reusa B11).
- *Costo:* una cuenta de tablillas por saber y archivo (bytes) y un bit "dormido" por descubrimiento en el bloque del saber.

**B13 · Cigoñal** (`cigonal`). Ficha de agua en "Agua, viento y energía" (por era). Se suma: *Vista:* la pértiga con contrapeso de piedra que sube y baja junto al pozo (2 cuadros) y el regador que la tira. *Mecánica:* sube agua **un nivel** a la acequia con una persona (sin animal): huertos en terraza sobre el río. *Momento:* "{n} sube el primer balde con el cigoñal". *Costo:* un objeto animado solo en pantalla.

**B14 · Rueda de rayos** (`rayos`)
- *Vista:* el **carro ligero** de dos ruedas con rayos (otro sprite que el macizo), más rápido y con menos tiro; la rueda maciza rajada junto al taller del carretero (exposición).
- *Mecánica:* el carro ligero va más rápido y pide un solo animal, pero **lleva menos** (6 cargas) y se rompe en el camino malo: la decisión es **qué carro para qué tramo** (macizo para la cantera, ligero para la caravana). Abre el carro de guerra en la fase 9.
- *Reemplaza:* el carro macizo, que queda para la carga pesada.
- *Historia:* crónica "El carro que corría como el viento"; gancho: carreras de carros en las fiestas (fase 7).
- *Momento:* "{n} saca el primer carro de rayos".
- *Dibujos:* carro ligero (vehículo, 2 cuadros de rueda), rueda rajada (objeto).
- *Costo:* otro tipo de vehículo dentro del mismo tope.

**Crisis de la transición** (del Asentamiento al Bronce; formato de `EVENTOS_ERAS`, `soloEncadenado`, una por etapa como hoy)

| id | Etapa | Título | Nace de (estado real) | Opciones → bandera (efecto en medidores) |
| --- | --- | --- | --- | --- |
| `era3_bosque` | 1 | El bosque que se come el horno | Tocones / árboles del mapa > 40 %, carboneras activas | **Talar por turnos** → `era_turnos` (energía −6, estabilidad +6); **Talar donde haya** → `era_tala_libre` (energía +10, estabilidad −8, y el bosque se acaba); **Buscar hulla** → `era_hulla` (conocimiento +6, energía −4; adelanta "Hulla cocida" siglos antes como línea rara) |
| `era3_estano` | 1 | El estaño que viene de lejos | Bronce sabido sin estaño en el mapa; una sola caravana trae estaño | **Guardar estaño** → `era_reserva` (energía −4, estabilidad +6); **Fundir la veta gris** → `era_gris` (energía +6, población −4 por el humo blanco); **Mandar una expedición** → `era_expedicion` (7b, instituciones +8, población −4) |
| `era3_carreteros` | 2 | Los que arrastraban | Carros ≥ 3 y portadores de la narria sin oficio nuevo | **Que aprendan a llevar carros** → `era_carreteros` (instituciones +8, energía −4); **Que sigan con la narria en la nieve** → `era_narria` (estabilidad +6, instituciones −4); **Nada** → `era_sin_oficio` (estabilidad −10) |
| `era3_humo` | 2 | Humo sobre los dormideros | Humo de la región de los dormitorios alto por la fundición | **Mudar la fundición** → `era_mudanza` (energía −8 unos días, población +6); **Cavar chimenea** → `era_chimenea` (instituciones +4); **Aguantar** → `era_humo` (población −8, estabilidad −6) |
| `era3_escrito` | 3 | Lo dicho y lo escrito | Runas sabidas y un relato de la tradición que contradice una tablilla | **Que mande lo escrito** → `era_escrito` (instituciones +10, estabilidad −8); **Que mande la palabra de los mayores** → `era_palabra` (estabilidad +8, conocimiento −6); **Escribir los relatos** → `era_relatos` (conocimiento +6, instituciones +4, cuesta escribas) |
| `era3_metal` | 3 | El metal tiene dueño | Herramientas de metal < enanos que trabajan | **Metal para el oficio** → `era_metal_oficio` (energía +6, estabilidad −4); **Metal para quien lo hizo** → `era_metal_dueno` (instituciones +8, estabilidad −10: semilla de clase); **Metal del clan, se presta** → `era_metal_comun` (estabilidad +6, instituciones −4) |

**Sucesos raros propios** (piezas para la 6d; las muestras 9 "El estaño que no llegó" y 10 "La lluvia roja" ya están escritas)

| Suceso (título propio) | Grado | Detonante y exposición | Señales antes | Desenlaces | De la vida real |
| --- | --- | --- | --- | --- | --- |
| La carbonera que se abrió | Poco común | Carbonera sin cuidar más de medio día; viento fuerte | Humo que pasa de blanco a negro; la tarjeta "nadie la cuida" | Arde la tanda; si hay bosque seco pegado, prende el borde del bosque; el carbonero, si vuelve a tiempo, la tapa y gana epíteto | Las pilas de carbón que se abren y arden |
| El carro que bajó solo | Raro | Rampa de carro con pendiente y carro cargado sin cuña; niños en el camino | "Rampa sin cuña" en la tarjeta del camino | El carro se va cuesta abajo: se rompe, hiere a alguien o se para contra el muro; nace la regla de la cuña (o una ley en la 7) | Atropellos de carros en minas y cuestas |
| La colada que saltó | Raro | Molde húmedo (cerca de agua o recién lavado) y colada | "Molde mojado" en el taller | El metal salpica: quemaduras al fundidor; si se aprende, "molde seco" pasa a ser parte del oficio | Las explosiones de vapor de agua en moldes |
| El fuego que guardó | Rarísimo | Incendio cerca del archivo con tablillas crudas | Humo en la sala del archivo | Se pierde lo cocido roto, pero lo crudo queda **cocido**: el saber dormido vuelve más fuerte; la crónica lo cuenta como la desgracia que salvó la memoria | Las tablillas de Mesopotamia cocidas por incendios |
| El lingote del río | Raro, hallazgo | Río con crecida y un clan del mundo que comerció metal (historia previa, fase 8) | — | Un lingote de forma extraña aparece en la vega: chispa del bronce (exposición) y un relato de "los que venían por el agua" | El cargamento de lingotes de Uluburun |
| El agua verde | Raro, salud | Galería de cobre sobre una cuenca que se bebe (6b) | El agua del pozo se ve verdosa | Dolor de vientre en quienes beben; el sanador encuentra la causa; decidir cerrar el pozo o desviar la mina | Las aguas ácidas de las minas de cobre (como el río Tinto) |

**Quién decide qué en el Bronce**

| Solos | Carta (los enanos sugieren) | Tuya |
| --- | --- | --- |
| Reponer la carbonera cuando baja la leña dormida (solo en bosque permitido); reparar carros y ruedas; poner cuñas; cocer tablillas; refundir herramientas gastadas; llevar carros entre cantera, huertos y despensa | La fundición (siempre, por el humo); un tramo de camino allanado donde se traban los carros; la escuela de runas; la piedra rúnica de un muerto querido; una carbonera nueva en un bosque; el archivo | Qué bosque se tala y cuál no; comprar o guardar estaño; abrir la galería de la veta gris; a quién va el metal (crisis); cuántos animales tiran; el lugar del templo y la muralla |

### Era 4 · Hierro y Reinos: el río trabaja y el metal se vuelve de todos

**Qué la abre.** Salir del Bronce pide sostener los medidores sobre 80 (ya en `eras.ts`). Propuesta: `claves: { asentamiento: 20, bronce_runas: 50, hierro_reinos: 30 }`, con las claves del Hierro **Esponja de hierro**, **Golpe que limpia**, **Rueda del agua** y **Rueda sola**. Desde esta era el medidor de energía suma la **fuerza por enano** (redes de "Agua, viento y energía", regla 12). El salto tiene una puerta histórica: si la ruta del estaño se corta (crisis `era4_sin_estano`), el hierro deja de ser opción y pasa a ser **salida**.

**Descubrimientos como datos**

| # | id | Nombre | Dominio | Requiere | Condición | Quién; exposición | Costo | Claves | Se enseña | Clave de era |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | `hierro` | Esponja de hierro (horno bajo) | materiales | `fundicion` | `mena_hierro_vista>=1` † | artesanía 8, terco; fundir cobre con piedra roja mezclada | 44 | `horno_bajo`, `esponja` | taller | sí |
| H2 | `forja` | Golpe que limpia (herrería) | materiales | `hierro` | — | artesanía 8, fuerte; martillar una esponja | 40 | `herreria`, `reparar_metal` | oficio | sí |
| H3 | `temple` | Agua que endurece (acero de forja) | materiales | `forja` | `herreros>=2` † | artesanía 12, curioso; una hoja que cayó al balde | 52 | `filo_duro` | secreto (desde los Gremios) | no |
| H4 | `carretilla` | Rueda sola (carretilla) | transporte | `rueda`, `forja` | `galerias_estrechas>=10` † | construcción 6; un carro atascado en una galería de 1 | 34 | `carretilla` | oficio | sí |
| H5 | `noria_tiro` | Noria de tiro | energía | `corral`, `cigonal` | `animales_tiro>=2` † | agricultura 6 | 38 | `noria_tiro`, `fuerza` | taller | no |
| H6 | `rueda_agua` | Rueda del agua | energía | `noria_tiro`, `forja` | `rio_en_mapa>=1` † | construcción 8, imaginativo; ver la noria y el río | 48 | `rueda_agua`, `fuerza` | oficio | sí |
| H7 | `molino_agua` | Muela del río (molino de agua) | subsistencia | `rueda_agua`, `muela` (6b) | — | construcción 8 o agricultura 8 | 42 | `molino` | oficio (molinero) | no |
| H8 | `martinete` | Martillo del río (martinete) | materiales | `rueda_agua`, `forja` | `herreros>=2` † | artesanía 10 | 46 | `martinete` | taller | no |

Las fichas de **Tornillo de agua**, **Acueducto** y **Presa de piedra** quedan en "Agua, viento y energía" (por era) y las escribe el agente de vista de la fase 10 con la misma plantilla.

**Fichas**

**H1 · Esponja de hierro** (`hierro`)
- *Vista:* el **horno bajo**: una chimenea corta de barro con toberas; al terminar la tanda **se rompe la boca** y sale una masa negra y roja que humea (la esponja); al lado, **escoria negra** distinta de la del cobre. La mena de hierro (rojiza) es común: la lente de minería se llena de vetas.
- *Mecánica:* el hierro **no necesita estaño** y su mena abunda, así que el metal deja de ser escaso; pero la esponja **no sirve sin martillar** (H2): la cadena tiene un paso más que se ve. El horno bajo se rehace en parte en cada tanda (barro y trabajo).
- *Reemplaza:* el bronce queda para lo que se cuela (campanas, adornos, ollas finas); el estaño deja de mandar. Si se olvida, los hornos bajos quedan como chimeneas rotas.
- *Historia:* concepto "esponja de hierro"; crónica "La piedra roja dio un hierro feo que nadie quería" (y después, todos); mito "el hierro cayó del cielo" (si hubo un meteorito en la historia del mundo, es verdad); gancho: la mena que atrae el hierro (suceso de la Piedra Viva).
- *Momento:* "{n} rompe el horno: sale la primera esponja de hierro".
- *Dibujos:* horno bajo (objeto 1 × 2 con 3 estados: ardiendo, roto, frío), esponja (objeto chico), escoria negra, vetas rojas en la lente.
- *Costo:* como la fundición: un estado por horno por tanda.

**H2 · Golpe que limpia** (`forja`)
- *Vista:* la **herrería**: yunque, fragua con fuelle, el herrero con martillo y tenazas (pose de martillar con **chispas**), el balde de agua; las herramientas pasan a **gris hierro**; el sonido del martillo se oye desde lejos (sonido por distancia).
- *Mecánica:* el herrero convierte la esponja en hierro y luego en herramientas con **calidad** (la del oficio); **repara** herramientas de metal sin refundir; el ruido de la herrería molesta a los que duermen cerca (la ubicación importa, como el humo). Herramientas de hierro para todos: **el metal deja de marcar clase** y pasa a marcarla su calidad.
- *Reemplaza:* el bronce en las herramientas de trabajo; el fundidor del Bronce se vuelve herrero o queda para el bronce colado (tensión de oficio).
- *Historia:* el primer pico de hierro tiene nombre; los herreros ganan epítetos por sus obras; mito del herrero que forjó en la oscuridad; gancho: la herramienta maestra que pasa de padre a hija.
- *Momento:* "{n} templa en el balde el primer pico de hierro".
- *Dibujos:* yunque y fragua (objeto 2 × 1), martillo y tenazas (manos), chispas (partícula), tinte de hierro.
- *Costo:* un taller con estado por trabajo; las chispas tienen el tope de partículas.

**H3 · Agua que endurece** (`temple`)
- *Vista:* hojas y picos con **filo brillante** (borde claro de 1 píxel sobre el tinte de hierro); el herrero que hunde el metal rojo en el balde (vapor).
- *Mecánica:* el acero de forja (hierro que pasó mucho tiempo en la leña dormida y luego al agua) da picos y filos que duran mucho más; es **lento y caro** y lo sabe poca gente: es el primer saber que un gremio querrá guardar en **secreto**. En la fase 9, las armas de filo duro.
- *Reemplaza:* el hierro dulce queda para lo común.
- *Historia:* las hojas de filo duro tienen nombre y genealogía (quién las hizo, quién las heredó); mito del agua de una fuente que "da el temple"; gancho: el secreto que muere con el último que lo sabía.
- *Momento:* "{n} prueba la hoja templada contra la roca: no se mella".
- *Dibujos:* borde de filo (variante de las manos de hierro), vapor de temple.
- *Costo:* nada nuevo: otro trabajo del taller.

**H4 · Rueda sola** (`carretilla`)
- *Vista:* la **carretilla** de una rueda empujada por un enano en las **galerías estrechas** y por las rampas (vehículo, 2 cuadros); el que la empuja no se encorva como el que carga.
- *Mecánica:* lleva **2 cargas** y el peso no frena a quien la empuja (como en Dwarf Fortress) y pasa por **galerías de 1** y **rampas**, no por escaleras. Sin reglas escondidas: se usa **siempre** que la carga sea pesada (piedra, mena, lingotes) y haya carretilla libre a menos de una distancia, y la tarjeta de la carretilla lo dice ("Se usa para piedra y mena"). Los carros siguen en los caminos anchos: **cada vehículo gana en su lugar**.
- *Reemplaza:* cargar a mano lo pesado. Si se olvida, las carretillas siguen hasta romperse.
- *Historia:* concepto "rueda sola"; crónica "Desde el año {x} la piedra salió de la mina rodando"; gancho: carreras de carretillas.
- *Momento:* "{n} saca la primera carretilla de piedra de la mina".
- *Dibujos:* carretilla (vehículo, vacía y cargada), pose de empujar.
- *Costo:* vehículos dentro del tope; sin camino propio.

**H5 · Noria de tiro** (`noria_tiro`)
- *Vista:* el **animal que da vueltas** atado a una pértiga, la rueda de cangilones que sube agua (animada en pantalla), el agua cayendo a la acequia.
- *Mecánica:* la **primera fuerza** que no es de un enano: sube agua un nivel sin trabajo y abre la **red de fuerza** (regla 10 de "Agua, viento y energía"); puede mover también una muela. El animal come, se cansa y hay que cambiarlo: la decisión de cuántos animales tiran vuelve a importar.
- *Reemplaza:* el cigoñal, que queda en los huertos chicos.
- *Historia:* el animal de la noria tiene nombre y la crónica lo cuenta si muere viejo; mito de la bestia que nunca deja de caminar.
- *Momento:* "El primer agua sube sin manos: {animal} hace girar la noria".
- *Dibujos:* noria de tiro (objeto 3 × 3, 4 cuadros), animal con arnés en círculo.
- *Costo:* una red de fuerza (componentes conexas al construir, balance una vez por hora).

**H6 · Rueda del agua** (`rueda_agua`)
- *Vista:* la **rueda que gira** en el río, más lenta con la cuenca baja y **quieta** si se seca o se hiela; la **línea de ejes** trazada con el dedo hasta el taller; la barra de fuerza "Fuerza 70/100: la rueda va floja, el río está bajo".
- *Mecánica:* (regla 10 de "Agua, viento y energía") fuerza constante mientras haya corriente; **sin movimiento perpetuo**: solo cuenta agua que corre en una cuenca con caudal (río o acequia que baja de una cuenca más alta), nunca agua que la propia red sube. Dos ruedas en el mismo tramo se quitan agua y la tarjeta lo dice antes de construir. La crecida puede **llevársela** (aviso de crecida de la 6b: "sacar la rueda" es una orden de un toque).
- *Reemplaza:* la noria de tiro, que queda donde no hay río.
- *Historia:* la primera rueda tiene nombre; nace la pregunta **de quién es el agua** (crisis `era4_agua`); mito del río que trabaja para quien lo honra.
- *Momento:* "La rueda del río gira por primera vez" + chapoteo + Ver.
- *Dibujos:* rueda (objeto 1 × 3, 4 cuadros, velocidad según fuerza), línea de ejes (autoconexión), barra de fuerza (interfaz).
- *Costo:* animación solo en pantalla, a 4 velocidades; la red ya está costeada.

**H7 · Muela del río** (`molino_agua`)
- *Vista:* el **molino** junto a la rueda: la muela grande que gira, sacos de **harina**, el molinero **blanco de polvo**; gente que viene con sus sacos (el molino es un **lugar** donde se junta gente).
- *Mecánica:* muele por diez sin brazos; la harina dura y viaja (como el pan del horno). Si falta fuerza, la muela **va más lenta**, nunca pierde lo que molía (a diferencia de Dwarf Fortress). El molino tiene **dueño** (fase 7): quien lo controla cobra una parte (la **maquila**, que se ve como sacos que se quedan); la muela de mano queda en las casas. Riesgo con causa: el **polvo de harina** (suceso raro).
- *Reemplaza:* la muela de mano (6b), que queda para quien no quiere pagar la maquila: **se ve quién muele a mano**. Si se olvida, el molino queda y nadie sabe picar la muela cuando se gasta (aviso "muela lisa").
- *Historia:* concepto "muela del río"; el molinero es personaje de cuentos (pícaro o justo, según su rasgo real); mito del enano que molió la sal del mar; gancho: la muela de mano escondida.
- *Momento:* "{n} muele el primer saco en el molino del río".
- *Dibujos:* molino (objeto 2 × 2 unido a la rueda), sacos de harina, molinero blanco (variante de color del sprite), pose de cargar saco.
- *Costo:* una máquina en la red; la maquila es una cuenta por día.

**H8 · Martillo del río** (`martinete`)
- *Vista:* un **martillo enorme** que sube y cae movido por la rueda, golpe que se oye en todo el nivel; la esponja que pasa de bola a barra.
- *Mecánica:* martilla la esponja sin brazos (la herrería rinde el triple con el mismo herrero) y hace **ruido**: nadie duerme bien a pocas casillas. Decisión: dónde ponerlo (lejos de casas, cerca del río).
- *Reemplaza:* el golpe a mano para lo grueso; el herrero queda para lo fino.
- *Historia:* crónica "El río empezó a golpear"; mito del gigante que trabaja bajo el agua.
- *Momento:* "El martillo del río da su primer golpe".
- *Dibujos:* martinete (objeto 1 × 3, 2 cuadros), onda de golpe (partícula de polvo).
- *Costo:* una máquina en la red; el ruido es un radio que suma a un pensamiento malo, calculado al construir.

**Crisis de la transición** (del Bronce al Hierro)

| id | Etapa | Título | Nace de | Opciones → bandera (efecto) |
| --- | --- | --- | --- | --- |
| `era4_sin_estano` | 1 | El año sin estaño | Caravanas de estaño cortadas en el mundo (clanes N2 en guerra, sequía, colapso de una ruta) y bronce en uso | **Racionar el bronce** → `era_bronce_racion` (estabilidad +4, energía −8); **Probar con la piedra roja** → `era_hierro_ya` (conocimiento +10, estabilidad −6); **Ir a buscarlo** → `era_ruta` (instituciones +6, población −6) |
| `era4_agua` | 2 | De quién es el río | Dos ruedas o rueda y huertos que toman de la misma cuenca | **Turnos de agua** → `era_turnos_agua` (instituciones +10, energía −4); **El río es de quien lo usó primero** → `era_primero` (energía +6, estabilidad −8); **El consejo decide cada sequía** → `era_ronda` (estabilidad +6, instituciones +4, es la ronda del agua de la fase 7) |
| `era4_maquila` | 2 | La muela de casa | Molino con dueño y muelas de mano en uso | **Prohibir las muelas de casa** → `era_muela_prohibida` (energía +8, estabilidad −12; se pueden romper muelas a escondidas); **Dejar las dos** → `era_dos_muelas` (estabilidad +6, energía −4); **Molino del clan sin maquila** → `era_molino_comun` (estabilidad +8, instituciones −6) |
| `era4_seco` | 1 | La rueda quieta | Cuenca de la rueda baja más de 20 días seguidos (sequía del 6b) | **Volver a la noria y al brazo** → `era_noria` (energía −6, estabilidad +4); **Represar** → `era_presa` (instituciones +6, energía −4 unos días; abre la presa); **Esperar la lluvia** → `era_espera` (energía −10) |
| `era4_armas` | 3 | Hierro para cualquiera | Herramientas de hierro ≥ enanos y tensión alta | **Solo los guardias llevan hoja** → `era_ley_armas` (instituciones +8, estabilidad −4); **Cada casa su hoja** → `era_armados` (estabilidad −10, población +4 en defensa); **Las hojas se guardan en el arsenal** → `era_arsenal` (instituciones +4, estabilidad +4) |
| `era4_ley` | 3 | La ley grabada | Runas extendidas y una pelea que el consejo resolvió dos veces distinto | **Grabar la ley en piedra** → `era_ley_piedra` (instituciones +12, estabilidad −4); **Que siga la ronda de los mayores** → `era_mayores` (estabilidad +6, instituciones −6); **Escribirla en tablillas, que cambien** → `era_ley_tablilla` (instituciones +6, conocimiento +4) |

**Sucesos raros propios** (la muestra 11 "El nudo de ratas" ya está escrita)

| Suceso | Grado | Detonante y exposición | Señales | Desenlaces | Real |
| --- | --- | --- | --- | --- | --- |
| La rueda que se llevó el río | Raro | Crecida de la vega con la rueda puesta | Aviso de crecida de 3 días (6b) | Si se sacó la rueda, nada; si no, la rueda baja flotando y aparece rota río abajo (o en otro clan, que la devuelve o no: gancho diplomático) | Las crecidas que se llevan molinos |
| La esponja que cantó | Poco común, curioso | Horno bajo con mena de un lugar con peculiaridad (piedra imán) | — | El hierro de esa veta atrae agujas: chispa de la brújula para eras más altas; un relato | La magnetita |
| El polvo blanco | Raro, accidental | Molino de agua con harina seca y una lámpara (la muestra 12 lo pone en los Gremios; aquí puede pasar desde el primer molino, con menos daño) | Polvo en el aire de la tarjeta del molino | Llamarada que quema al molinero; la colonia aprende a barrer (regla del molino) | El molino Washburn A, 1878 |
| La herradura del forastero | Raro, social | Herrero hábil y un visitante de un clan que no sabe forjar | — | El forastero pide aprender; si se le enseña, el saber pasa a su clan (difusión) y se gana un aliado; si no, quizás vuelve a robarlo | La difusión del hierro por artesanos |
| El martillo que no paraba | Raro | Martinete sin freno y crecida (más caudal) | El golpe se oye más rápido | El martillo va tan rápido que se raja el yunque o hiere al herrero; nace "el freno del martinete" | Martinetes desbocados en las crecidas |

**Quién decide qué en el Hierro**

| Solos | Carta | Tuya |
| --- | --- | --- |
| Usar carretillas en lo pesado; reparar herramientas de metal; llevar al molino; cambiar el animal cansado de la noria; sacar la rueda con aviso de crecida si el ajuste está en "lo hacen todo" | La rueda en un tramo del río (dice cuánto agua le quita a la otra); el molino junto a la rueda; el martinete (por el ruido); la herrería; un turno de agua cuando dos se pelean | Trazar la línea de ejes; quién es dueño del molino y del agua; la ley de armas; el barrio de talleres (zona); la presa y el acueducto |

### Era 5 · Gremios: el viento muele, el horno crece, los carros corren por vías

**Qué la abre.** Salir del Hierro: `claves: { bronce_runas: 20, hierro_reinos: 50, gremios: 30 }`, con las claves de los Gremios **Brazos del aire**, **Horno que no duerme**, **Monte que rebrota** y **Perros de tablón**. Se suma una condición de instituciones: al menos un **gremio** formado (fase 7) o un archivo con 20 tablillas.

**Descubrimientos como datos**

| # | id | Nombre | Dominio | Requiere | Condición | Quién; exposición | Costo | Claves | Se enseña | Clave de era |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | `molino_aspas` | Brazos del aire (molino de aspas) | energía | `molino_agua` o `cigonal` | (`sirve`: viento del lugar ≥ 1 y casilla al aire libre) | construcción 10, imaginativo; ver una tela que el viento hincha | 60 | `molino_viento`, `fuerza` | oficio (molinero) | sí |
| G2 | `fuelle_rueda` | Fuelle de rueda | energía | `rueda_agua`, `fuelle` | — | artesanía 10 | 52 | `fuelle_movido` | taller | no |
| G3 | `horno_alto` | Horno que no duerme (horno alto, hierro colado) | materiales | `fuelle_rueda`, `hierro` | `herreros>=4` † | artesanía 12, terco; un horno bajo que se calentó de más y chorreó | 70 | `horno_alto`, `hierro_colado` | secreto | sí |
| G4 | `monte_rebrote` | Monte que rebrota | subsistencia | `carbon_lena` | `tala_raleada>=1` † (el bosque del mapa bajó) | agricultura 8, paciente; ver rebrotar un tocón | 48 | `tala_turnos` | común | sí |
| G5 | `vias` | Perros de tablón (vías de mina) | transporte | `carretilla`, `galeria` | `mina_honda>=1` † | minería 10, construcción 8; carretillas que se cruzan en la galería | 58 | `via`, `vagoneta` | taller | sí |
| G6 | `compuerta` | Compuerta | energía | `rueda_agua` | `acequias>=10` † | construcción 8 | 44 | `compuerta` | taller | no |

**Fichas**

**G1 · Brazos del aire** (`molino_aspas`)
- *Vista:* el **molino de aspas** en la superficie (objeto 2 × 2 con aspas de 4 cuadros que giran **según el viento del día**), puesto sobre un **montículo** de tierra (como los primeros molinos de poste que se volcaban); quieto en la helada y con las velas recogidas en la tormenta. La tarjeta del lugar ya muestra el viento 0 a 3 (6b).
- *Mecánica:* fuerza variable (la del viento del día) en lugares sin río, o para sumar a la rueda; como el primer molino de la historia, **sube agua** antes que moler (puede mover el tornillo o la noria de la acequia). **Sin franja libre que vigilar casilla por casilla** (lo que frustra en RimWorld): la tarjeta, al ponerlo, dice "Aquí rinde poco: lo tapa la ladera" con una sola palabra (bueno, regular, malo). En tormenta, si nadie recoge las velas, **se rompe un aspa** (aviso: "Viene tormenta: recoger las velas del molino", orden de un toque o sola en el nivel alto del ajuste).
- *Reemplaza:* en lugares sin río, la muela de mano y la noria de tiro. Si se olvida, el molino queda girando hasta que se rompe un aspa y nadie la cambia.
- *Historia:* concepto "brazos del aire"; mito "el molino le roba el viento al cielo"; los molineros son dueños (fase 7, crisis); gancho: el molino que corre sin freno en la tormenta y se prende por el roce (suceso raro).
- *Momento:* "Las aspas de {nombre} giran por primera vez" + crujido.
- *Dibujos:* molino de aspas (objeto 2 × 2, aspas en 4 cuadros y 3 velocidades, velas recogidas, aspa rota), montículo (huella).
- *Costo:* la velocidad sale del viento del día (ya calculado en la 6b): ningún cálculo nuevo por tick; animación solo en pantalla.

**G2 · Fuelle de rueda** (`fuelle_rueda`)
- *Vista:* el fuelle grande del taller que **sube y baja solo** movido por el eje de la rueda; el soplador de la fundición desaparece (se ve que ya no hace falta).
- *Mecánica:* el horno ya no pide soplador y alcanza más calor: abre el horno alto. Quien soplaba queda libre (otra vez, un oficio que se pierde).
- *Reemplaza:* el odre que sopla (B7), que queda en los talleres sin río.
- *Momento:* sin momento propio (mejora): se nota en el taller vacío del soplador.
- *Dibujos:* fuelle grande (objeto 1 × 2, 2 cuadros).
- *Costo:* una máquina en la red.

**G3 · Horno que no duerme** (`horno_alto`)
- *Vista:* una **torre de piedra** con resplandor arriba que **no se apaga nunca** (día y noche), carros de leña dormida y mena que suben por la rampa, el **hierro colado** que corre en canales en el suelo; nube de humo constante.
- *Mecánica:* produce mucho hierro de una vez, **pero no se puede parar**: apagarlo lo arruina (decisión trascendental, del jugador). Se come el bosque (leña dormida por carros enteros): o hay monte de rebrote o hay hulla. El **hierro colado** es barato y **quebradizo** (ollas, rejas, cañones; no picos); para picos hay que refinarlo en la herrería. El secreto del horno es del gremio (`ensena: secreto`).
- *Reemplaza:* el horno bajo, que queda en las aldeas. Si se olvida, la torre queda como ruina y su escoria es un cerro.
- *Historia:* el horno tiene nombre y se cuenta en años ("el horno de Orla ardió 31 años"); mito "la torre tiene hambre"; ganchos: el día que se apagó, el bosque que se acabó.
- *Momento:* "Se enciende el horno que no duerme: no se apagará en años".
- *Dibujos:* torre de horno (objeto 2 × 3, 3 cuadros de resplandor), canal de colada (huella animada solo cuando cuela), nube (partícula).
- *Costo:* un estado por horno (combustible, días encendido); el consumo es una cuenta por hora.

**G4 · Monte que rebrota** (`monte_rebrote`)
- *Vista:* el bosque cortado **por parcelas** en distintas edades (tocón, rebrote, monte joven, monte listo: 4 variantes de casilla); el carbonero que corta solo la parcela lista.
- *Mecánica:* la respuesta al bosque que se acaba: el jugador traza un **monte de turnos** y la colonia lo corta en orden, una parcela por año; da menos leña por año que talar todo, pero **para siempre**. Es una decisión de largo plazo que se ve crecer.
- *Reemplaza:* la tala libre.
- *Historia:* crónica "Se cortó el monte de {lugar} por octava vez"; mito del bosque que perdona; gancho: un año de fuego en el monte.
- *Momento:* "{n} corta la primera parcela del monte de turnos".
- *Dibujos:* 4 variantes del árbol (huella en el terreno), borde de parcela (marca de zona).
- *Costo:* una edad por parcela, revisada una vez por estación.

**G5 · Perros de tablón** (`vias`)
- *Vista:* **vías de tablones** en las galerías de la mina (autoconexión), **vagonetas** que van y vienen con un ruido de ladridos (el sonido propio), el montón de mena en la boca.
- *Mecánica:* la vía se **traza con el dedo** de la frente de la mina a la boca (como la acequia y el camino); la colonia pone vagonetas y las lleva **sola** entre los dos extremos, sin paradas, condiciones ni rutas en menús (lo que frustra en Dwarf Fortress). Una vagoneta lleva 10 cargas. Quien cruza la vía mientras pasa una vagoneta puede ser **atropellado**: la tarjeta avisa "cruce con mucho paso" y el jugador puede marcar un paso seguro (la vía se cierra un momento).
- *Reemplaza:* la carretilla en la mina larga; la carretilla sigue en lo corto y lo estrecho.
- *Historia:* concepto "perros de tablón" (el ruido); crónica "La mina empezó a ladrar"; gancho del atropello.
- *Momento:* "La primera vagoneta sale de la mina ladrando".
- *Dibujos:* vía (autoconexión de 16, recta y curva, con rampa), vagoneta (vehículo, vacía y cargada), cruce marcado.
- *Costo:* las vagonetas siguen la vía (sin buscar camino), dentro del tope de vehículos; la vía es una variante de casilla.

**G6 · Compuerta** (`compuerta`). Ficha de agua en "Agua, viento y energía". Se suma: *Vista:* la tabla que sube y baja en la acequia. *Mecánica:* abrir o cerrar con un toque decide qué huertos riegan en la sequía (la ronda del agua de la fase 7 la usa sola). *Momento:* "{n} abre la primera compuerta". *Costo:* un bit por compuerta que cambia una cuenca.

**Crisis de la transición** (del Hierro a los Gremios)

| id | Etapa | Título | Nace de | Opciones → bandera (efecto) |
| --- | --- | --- | --- | --- |
| `era5_monte` | 1 | No queda monte | Bosque del mapa < 20 % y horno alto o carboneras | **Monte de turnos** → `era_monte` (energía −8, estabilidad +6); **Ir por hulla** → `era_hulla2` (energía +10, población −4 por el humo); **Comprar leña dormida** → `era_compra_carbon` (instituciones +4, energía +4, depende de caravanas) |
| `era5_secreto` | 2 | El gremio cierra el taller | Un gremio que guarda un saber `secreto` y pocos portadores | **Abrir el secreto** → `era_abierto` (conocimiento +10, instituciones −8); **Respetar el gremio** → `era_gremio` (instituciones +10, conocimiento −6, riesgo de perder el saber); **Aprendices por ley** → `era_aprendices_ley` (conocimiento +6, estabilidad −4) |
| `era5_viento` | 2 | El viento tiene dueño | Molino de aspas con dueño y vecinos con muela | (como `era4_maquila`, con el viento; las banderas cambian de nombre) |
| `era5_mina` | 1 | La mina que bebe | Mina honda que llega al acuífero (6b) | **Noria y tornillo en la mina** → `era_desague` (energía −6, instituciones +4); **Parar a esa hondura** → `era_mina_quieta` (energía −4, estabilidad +4); **Seguir picando con agua** → `era_mina_agua` (población −6) |
| `era5_ruido` | 3 | Los que no duermen | Martinetes, vías y molinos cerca de los barrios | **Barrio de talleres aparte** → `era_barrios` (instituciones +8, energía −4); **Horas de silencio** → `era_silencio` (estabilidad +6, energía −6); **Aguantar** → `era_ruido` (estabilidad −8) |
| `era5_viejos` | 3 | Los del bronce | Fundidores de bronce sin trabajo | **Que hagan campanas** → `era_campanas` (estabilidad +6); **Que aprendan hierro** → `era_reciclaje` (instituciones +6, estabilidad −4); **Nada** → `era_rencor_oficio` (estabilidad −8) |

**Sucesos raros propios** (la muestra 12 "El molino que estalló sin fuego" ya está escrita)

| Suceso | Grado | Detonante y exposición | Señales | Desenlaces | Real |
| --- | --- | --- | --- | --- | --- |
| El molino que corrió solo | Raro | Tormenta y molino de aspas con las velas puestas | Aviso de tormenta | El freno roza y se prende el molino; se quema o se salva con baldes; nace la regla de recoger las velas | Los incendios de molinos por el roce del freno |
| La montaña que rugió | Rarísimo | Mina con muchas galerías sin apuntalar y un día de fiesta (los mineros no están) | La mina **ruge** días antes (sonido y tarjeta "La montaña cruje") | La mina se hunde con la mina vacía: nadie muere si la fiesta se respetó; si el jugador mandó a picar en la fiesta, la carta lo cita | El hundimiento de Falun, 1687 |
| El minero del agua verde | Rarísimo, hallazgo | Mina vieja con agua de cobre y un desaparecido en la crónica (gancho de décadas) | — | Aparece el cuerpo intacto de alguien perdido hace decenios; si vive quien lo amó, lo reconoce: cierre de su biografía y un relato | El minero de Falun hallado en 1719 |
| La campana rajada | Raro | Bronce colado en frío y una helada | — | La campana del templo se raja; presagio o arreglo según quién la lea | Las campanas rajadas por fundición |

**Quién decide qué en los Gremios**

| Solos | Carta | Tuya |
| --- | --- | --- |
| Llevar vagonetas por la vía trazada; cortar la parcela lista del monte; recoger velas con aviso (si el ajuste lo deja); poner pasos seguros en vías muy cruzadas | El gremio pide su casa, su molino o su secreto; un tramo de vía nuevo; una parcela de monte nueva | Encender el horno que no duerme (y apagarlo); el monte de turnos; el barrio de talleres; abrir o guardar un secreto; hasta dónde se pica la mina |

### Era 6 · Pólvora e Imprenta: el saber deja de necesitar maestro (breve)

**Qué la abre.** Salir de los Gremios: claves de la era 6 **Hoja de pulpa**, **Letras sueltas** y **Bomba de émbolo**, más una institución de ciencia (academia, fase 7). La pólvora y la cartografía quedan para la fase 9 (guerra) y la 7b (mundo); aquí solo lo que toca el saber y el agua.

| # | id | Nombre | Requiere | Quién | Costo | Se ve | Mecánica | Reemplaza; si se pierde | Historia y momento | Dibujos; costo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | `papel` | Hoja de pulpa | `tablillas`, `molino_agua` | artesanía 12 | 70 | Tinas de pulpa y hojas secándose colgadas junto al molino | El papel pesa poco y guarda mucho: un libro es un portador liviano que se puede llevar a otra ciudad (7b) | La tablilla queda en el archivo viejo; el papel se moja y arde más fácil que la tablilla cocida | "{n} saca la primera hoja de la tina"; mito de la hoja que nació del agua | Tina y cuerda con hojas (objetos); quietos, horneados |
| P2 | `prensa` | Letras sueltas (tipos móviles y prensa de tornillo) | `papel`, `bronce` o `horno_alto` (aleación de tipos) | artesanía 14 o social 12, imaginativo; ver la prensa del aceite | 90 | La **prensa** (animada) con el impresor, **hojas pegadas en las paredes**, libros en las casas; la carta de noticias pasa a verse como una hoja impresa | Los libros **enseñan sin maestro** (`ensena` × 0,5 del ritmo con maestro) y el saber casi no se pierde, salvo por fuego o censura; los rumores pasan a **hojas** con el sesgo de quien imprime (crónica con punto de vista, ya decidido); los copistas pierden su oficio | La tablilla y el escriba; si se olvida, los libros quedan y nadie hace nuevos | "Sale la primera hoja impresa: dice {título}"; el primer impresor puede ser alguien sin estudios (Bi Sheng); gancho: **la errata** (suceso) | Prensa (objeto 2 × 2, 2 cuadros), hoja en la pared (huella), libro en estante; los libros son una cuenta por casa y por saber |
| P3 | `bomba_embolo` | Bomba de émbolo | `rueda_agua`, `horno_alto` | minería 12 | 80 | Bombas con varillas largas que suben y bajan por el pozo de la mina | Deja **cavar el acuífero** (regla 7 de "Agua, viento y energía"): el agua sale mientras haya fuerza; si la red flojea, la mina se anega **de a poco y con aviso** | Tornillo y noria en la mina | "La bomba saca el agua de la galería honda" | Varillas (objeto animado en el pozo); una máquina en la red |

**Crisis de la transición** (de los Gremios a la Pólvora): `era6_hojas` "Las hojas que corren" (un rumor impreso contra el líder: censurar, responder con otra hoja o dejar correr), `era6_copistas` "Los copistas sin pan" (los escribas sin oficio), `era6_libro` "El libro prohibido" (un libro con una idea peligrosa: quemarlo, guardarlo bajo llave o dejarlo leer). Mismas tres etapas y formato de banderas.

**Suceso raro propio:** **"La errata"** (raro, social). *Detonante:* prensa con un impresor apurado (muchos encargos) y un texto de ley o de rito. *Desenlace:* una palabra que falta cambia el sentido (el permiso donde iba la prohibición); unos la siguen al pie de la letra, el impresor paga una multa o se vuelve leyenda; la hoja con la errata se vuelve reliquia buscada. Real: la "Biblia malvada" de 1631, a la que le faltó un "no" en el mandamiento del adulterio.

### Era 7 · Vapor: el fuego saca el agua (breve)

**Qué la abre.** Salir de la Pólvora: claves de la era 7 **Bomba de fuego**, **Hulla cocida** y **Válvula que avisa**; la energía suma la potencia de la red. Los tres caminos de la energía (carbón, vapor de la roca, gran rueda) están en "Agua, viento y energía".

| # | id | Nombre | Requiere | Costo | Se ve | Mecánica | Reemplaza; si se pierde | Historia y momento | Dibujos; costo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V1 | `bomba_fuego` | Bomba de fuego | `bomba_embolo`, `horno_alto` | 110 | La **máquina de bombeo** junto al pozo de la mina: un **balancín** enorme que sube y baja, humo negro, la caldera | Saca agua del acuífero sin río ni viento, con combustible: la mina honda se vuelve posible en cualquier lugar; gasta mucho combustible | La noria y la bomba de rueda en la mina; si se olvida, la máquina queda oxidándose como monumento y los viejos la llaman "la bestia que respira" (ya escrito) | Concepto "bestia que respira"; "La bestia respira por primera vez"; la primera, como la de Savery, puede fallar y quedar como juguete caro | Balancín (objeto 2 × 3, 4 cuadros), humo negro; una máquina en la red |
| V2 | `valvula` | Válvula que avisa | `bomba_fuego` | 90 | Un silbido y un **chorro blanco** en la caldera cuando la presión sube | **Presión con aviso**: sin válvula, la caldera que se pasa revienta con causa (la muestra de la caldera ya está en sucesos raros); con válvula, silba antes y el fogonero baja el fuego. Las causas de reventón son las reales: válvula trabada, poca agua, óxido, fogonero sin enseñar | — | "Por primera vez la caldera silba en vez de reventar" | Chorro de vapor (partícula); un número por caldera |
| V3 | `coque` | Hulla cocida | `carbon_lena`, hulla en el mapa | 80 | Hornos de coque en fila, humo amarillo | La hulla se vuelve combustible de fundir: el bosque deja de ser el límite, pero sube el humo y las enfermedades de pulmón (6b) | La leña dormida queda para la herrería fina | "El fuego de piedra funde el primer hierro" | Horno de coque (objeto); una cuenta por hora |
| V4 | `vagoneta_cable` | Vagonetas de cable | `vias`, `bomba_fuego` | 100 | Vagonetas subidas por un cable desde el fondo de la mina | La vía sube rampas largas sin animales | Los animales de mina | "La mina sube sola" | Cable y torno (objetos); vagonetas dentro del tope |

**Crisis de la transición** (de la Pólvora al Vapor): `era7_bestia` "La bestia y los mineros" (la máquina deja sin trabajo a los que sacaban agua), `era7_humo` "El cielo negro" (humo industrial sobre los barrios), `era7_ciudad` "Los que se van a la ciudad" (las aldeas se vacían). **Sucesos raros:** las muestras 14 "La veta que no se apaga" y 15 "El canario calló" ya están escritas; se suma **"La bestia sola"** (raro): una máquina vieja sin válvula que alguien vuelve a encender sin saber, con la carta que cita cuándo se olvidó la válvula.

### Encargo de dibujos de las eras 3 a 7

Todo en `src/art/`, con la guía de `docs/experiencia/visual.md` (12 × 12, silueta propia, el color solo refuerza; prueba en gris y con daltonismo en `art.html`).

| Familia | Era 3 (Bronce) | Era 4 (Hierro) | Era 5 (Gremios) | Eras 6 y 7 |
| --- | --- | --- | --- | --- |
| Lo que llevan | Cuentas de cobre al cuello; punzón; tintes de cobre y bronce para todas las manos; punzón de runas; pose de tornear, de soplar, de palear | Martillo y tenazas; tinte de hierro; borde de filo; pose de martillar y de empujar carretilla; molinero blanco | — | Impresor con tinta en las manos; fogonero con pala |
| Objetos de casilla | Torno; carbonera (3 humos); fuelle de olla; horno de fundir; molde; piedra rúnica (3); cartel de sala; estante de tablillas (4 grados); cigoñal; rueda rajada | Horno bajo (3 estados); esponja; yunque y fragua; noria de tiro; rueda del agua (4 cuadros, 4 velocidades); molino; martinete; línea de ejes | Molino de aspas (aspas en 4 cuadros, velas, aspa rota); fuelle grande; torre de horno; compuerta | Tina y hojas; prensa; bombas de varilla; balancín; caldera; horno de coque; torno de cable |
| Vehículos y tiro | Carro macizo (ya pedido); carro ligero de rayos; animal con arnés | Carretilla vacía y cargada | Vagoneta vacía y cargada | Vagoneta de cable |
| Fuegos y humos | Humo de carbonera blanco, gris, azulado y negro; resplandor de colada; humo blanco de ajo; vapor de roca | Chispas de forja; vapor de temple | Resplandor de torre que no se apaga; nube constante | Humo negro; humo amarillo de coque; chorro de válvula |
| Huella en el terreno | Camino allanado (16); rampa de carro; tablones; bache; rodadas; tocones; escoria; tierra verde; roca rajada; veta gris | Escoria negra; vetas rojas en la lente | Monte en 4 edades; montículo; canal de colada; vía (16) | Hoja pegada en la pared |
| Íconos de saber (9 × 9) | 14 | 8 | 6 | 7 |

Sonidos propios (sintetizados en `src/audio/`): golpeteo del torno, chirrido del carro (ya pedido), siseo de la colada, martillo de forja (por distancia), chapoteo de la rueda, golpe del martinete, crujido de las aspas, ladrido de la vagoneta, golpe de la prensa, respiración del balancín, silbido de la válvula.

### Qué cuesta en el teléfono

Meta de cada era: **menos de 0,02 ms por tick de media** extra y **menos de 0,1 ms por cuadro** con 500 N0 + 10 000 N1, medido en `bench.html` con el mapa de la era (256 × 256 × 32 en el Bronce, 320 × 320 × 48 en los Gremios).

| Parte | Cálculo | Cuándo | Memoria y guardado |
| --- | --- | --- | --- |
| Talleres con tanda (horno de fundir, horno bajo, herrería, prensa) | Un estado por taller (calor, tanda, quién) | Al empezar y terminar cada tanda | 8 bytes por taller |
| Carboneras y horno alto | Temporizador y "cuidada o no" | Una vez por hora | 8 bytes cada uno; tope de 8 carboneras por ciudad |
| Vehículos (carros, carretillas, vagonetas) | Siguen a su enano o a su vía, sin búsqueda propia | Con el movimiento que ya existe | 20 bytes cada uno; tope 1 cada 8 enanos y 64 por ciudad |
| Caminos, vías, tocones, monte | Variantes de casilla horneadas en los mosaicos | Al cambiar; el monte, una vez por estación | 1 byte por casilla tocada, en sus bloques |
| Atascos y exposición (para las cartas de sugerencia y la chispa) | Contadores que suben en O(1) | Se miran una vez por día por tajadas | Unos cientos de bytes |
| Redes de fuerza | Componentes conexas al construir, balance por hora (ya costeado en "Agua, viento y energía") | Al construir y una vez por hora | Por red |
| Saber escrito | Un bit "dormido" y una cuenta de tablillas o libros por descubrimiento | Al morir el último portador | Unos bytes por descubrimiento |
| N1 | La cuadrilla lee cuántos carros, molinos y herreros hay en su barrio y ajusta su tasa | Una vez por día | Nada nuevo |
| Dibujo | Lo quieto horneado; lo animado (ruedas, aspas, colada, balancín) solo en pantalla, dentro del tope de 32 animados | Por cuadro | Atlas de objetos de las eras 3 a 7: unos 90 sprites × 4 variantes, ~200 KB, que se arman al entrar en la era |

### Lo primero que se puede implementar

Cuando se abra la fase 10, en este orden (cada paso cambia algo que se ve y no espera al siguiente):

1. **Leña dormida y la carbonera** (B4): un objeto con humo de colores y una decisión de bosque. Solo pide la capa de objetos de la 6e y la cuenta de combustible que ya existe.
2. **Tronco que camina y Piso de carro** (B2, B3): la ficha más pedida por David; usa los vehículos y las sendas de la 6e.
3. **Piedra que sangra** con el **Odre que sopla** (B7, B8): la cadena del metal que se ve (mena, carbonera, horno, lingote, herramienta teñida), con su carta de la fundición.
4. **Muesca que habla y Barro que recuerda** (B11, B12): el saber dormido en tablillas, la crónica que cambia de voz y los carteles de las salas en la lengua.
5. Las crisis del Asentamiento al Bronce y los seis sucesos raros del Bronce (con el motor de la 6d).

## Huertos vivos: lo que se siembra vive, enferma y se cuida

Pedido de David (18 de diciembre de 2026), en sus palabras: *"El tema de las granjas tiene que tener su propia mecánica, el cuidado por parte d ellos granjeros en sus propios ciclos de vida, condiciones ideales de crecimiento, pestes, investigación asociada para las pestes bajo la misma premisa que tenemos, etc"*. Decisión completa en `docs/decisiones.md` ("Huertos vivos", 2026-12-18) y cimiento 20. Va junto con la revisión de la comida (ECON-01 del backlog).

*Cimientos 20, 16, 14, 19, 9 y 10. Estado (19 de diciembre de 2026): tramo 1 hecho (decisión "Fase 6f, tramo 1"); tramos 2 y 3 pendientes.*

### La idea en una frase

**La comida sale del trabajo de alguien, de un lugar que sirve o no sirve, y de un cultivo que vive, se cansa y enferma.** Cada **bancal** (un grupo de casillas de huerto juntas) tiene un cultivo con su ciclo de vida, unas condiciones que se leen en una línea ("crece al 50 %: le falta agua"), un **granjero** que lo cuida solo con sus rutinas y su mano, una tierra o una cama de hongos que se gasta, una semilla que hay que guardar, y pestes con **señal visible antes del daño y causa que se lee**. Los remedios se descubren **viviendo la peste**, con quién tuvo la idea y qué se ve cuando se usa (cimientos 14 y 19). Lo cotidiano lo hacen ellos; el jugador decide qué se siembra y dónde, cuándo descansa la tierra, si se quema lo enfermo y si se come la semilla.

### Qué hay hoy en el código

*Esto era antes de la 6f.* Ahora: `systems/huertos.ts` con bancales de hasta 16 casillas, cinco etapas, ley del mínimo con su línea en la tarjeta, cama que se gasta, granjero con rutinas y mano (×1 a ×1,75), riego a mano con agua de verdad, semilla y semillero, moho y mosquilla con señal, la carta de comer la semilla y la causa de lo que falta (`porQueFalta`). Una casilla cuesta 2 de piedra (`FARM_COST`, en `systems/tuning.ts`) y alimenta a un tercio de enano; ECON-01 quedó en la banda (10 a 60 días por cabeza al final de cada otoño en 20 semillas). Lo que sigue es cómo estaba antes:

- `src/core/systems/farms.ts`: un huerto es una casilla `Tile.Farm` que el jugador pone por 5 de piedra (`sim.buildFarm`). Cada 150 ticks da `FARM_YIELD` = 1 de comida, o sea **8 de comida por casilla y por día, sin que nadie trabaje**. Cada enano come 1 por día: **una casilla alimenta a 8 enanos**. No hay siembra, ni cosecha, ni etapas, ni semilla, ni granjero.
- Lo que sí hay: los huertos de la superficie descansan según el clima del lugar (`Climate.farmSurfaceEvery`: la helada, el verano seco); un huerto sin agua a 3 casillas en su nivel es "seco" y rinde según la humedad del lugar (`dryFarmPct`: entero, la mitad o la cuarta parte), con el aviso "Huertos secos" de `lugar.ts`; desde la 6b el agua seca no cuenta y cada huerto regado gasta de su cuenca; el saber "Acequia de piedra" recupera la mitad de lo que pierde el seco y "Surco de esporas" u "Hongo de la luz fría" suman un cuarto (multiplicadores invisibles); la comida cruda guardada se pudre (`lugar.ts`); el fuego del monte quema huertos (`stoneage.ts`) y los huertos dan tallos para la leña (`JOB_FUEL`). La franja de agua de los huertos (`src/client/farm-water.ts`) pinta dónde rinde entero.
- La habilidad `agricultura` existe (`people/api.ts`), los niños trabajan solo en ella (`CHILD_WORK_AGE`) y es la meta "tierra" de algunos enanos, pero **no cambia lo que rinde un huerto**.
- El resultado es ECON-01: la partida real de David tiene **41 460 de comida para 7 enanos en el año 2** (unos 5 900 por cabeza). La comida no aprieta porque no cuesta trabajo, no se gasta en semilla y no se pierde por nada que dependa de cómo se cuida.

### Qué funciona y qué frustra en otros juegos

| Juego | Cómo cultiva | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Dwarf Fortress | Parcela sobre tierra o roca embarrada; cultivos de superficie (según bioma y estación) y subterráneos (seis "enanos", 25 a 42 días); una semilla por casilla; la cosecha da de 0 a 6 por casilla según la habilidad del que **sembró** y de 0 a 4 más con potasa (ceniza → potasa en la ashería); comer, moler o destilar devuelve semillas, cocinar no | El oficio pesa de verdad (un buen granjero rinde varias veces más); la semilla se recupera o se pierde según lo que se hace con la cosecha; los subterráneos dan identidad enana; los granjeros expertos "saben" que un cultivo no llegará a madurar antes del cambio de estación y no lo siembran (lo muestran en rojo) | **La comida sobra:** una parcela de 3 × 3 bien llevada alimenta a 95 enanos, así que en pocos años la granja deja de importar (es nuestro ECON-01). Elegir el cultivo de cada parcela **por estación** a mano; los topes de semillas y los barriles que las bloquean (varios errores conocidos); "¿por qué mis granjeros no siembran?" (labor de prioridad baja); una parcela subterránea que vio el sol una vez queda de superficie **para siempre**, sin aviso. No hay enfermedades de cultivos: solo alimañas que comen semillas y comida guardada |
| RimWorld | Zona de cultivo sin costo; crece según **fertilidad** del suelo, **temperatura** (normal entre 6 y 42 °C, nada bajo 0) y **luz** (51 % o más; los hongos solo a oscuras); descansan de noche; la habilidad Plantas da velocidad, rinde y el mínimo para sembrar ciertas plantas, y con poca habilidad la cosecha a veces se pierde entera; la **plaga** (blight) infecta los cultivos de ciclo corto de una especie y salta a 4 casillas | Cada condición es un multiplicador que se ve en la ficha de la planta ("temperatura no ideal: ×45 %"); el arroz es rápido y pierde poco en cada desastre pero da mucho trabajo, el maíz lo contrario: **elegir cultivo es elegir riesgo y trabajo**; separar campos 4 casillas frena la plaga | La plaga **cae al azar**, sin causa que el jugador pudiera haber evitado salvo separar campos; hasta la versión 1.4 había que marcar cada planta enferma (después llegó "cortar toda la plaga"); las zonas **no piden cuidado** (ni regar, ni abonar, ni desmalezar): sembrar y cosechar es todo; una helada mata un campo sembrado tarde |
| Stardew Valley (de memoria; su wiki no se pudo abrir) | Cultivos por estación; los cuervos comen plantas si no hay espantapájaros en el radio | El espantapájaros es un objeto que se ve y que resuelve una plaga concreta | Al cambiar la estación lo sembrado se muere entero |
| Farthest Frontier (de memoria; su guía no se pudo abrir) | Fertilidad por campo, malezas, plagas por cultivo, rotación de tres años planificada por campo, barbecho y trébol | La rotación y el barbecho son la respuesta histórica real y se sienten bien | Planificar la rotación de cada campo con años de anticipación es trámite de PC |
| Oxygen Not Included (de memoria) | Cada planta tiene un rango de temperatura, presión y riego; si falta algo, se marchita y dice por qué | Una planta que **dice qué le falta** | Muchas condiciones a la vez, difícil de leer en pantalla chica |

**Lo que tomamos:** de Dwarf Fortress, los **cultivos bajo tierra** como identidad, que **la mano del que siembra** cambie la cosecha, la ceniza como abono, la semilla que vuelve o no según lo que se hace, y que el granjero experto **no siembre lo que no va a madurar**; de RimWorld, las **condiciones que se leen** en la ficha, el cultivo como **elección de riesgo y trabajo**, y la peste que **salta** entre campos vecinos; de Stardew, el **espantajo** como cosa que se ve; de Farthest Frontier, la **rotación y el barbecho**; de Oxygen Not Included, la planta que dice qué le falta. **Lo que evitamos:** la comida que sobra porque una casilla alimenta a muchos (DF y nosotros hoy); elegir cultivo por estación y por parcela a mano (DF); la peste sin causa (RimWorld); la zona sin cuidado (RimWorld); reglas invisibles que estropean para siempre (la parcela que vio el sol en DF); planificar rotaciones de años en menús (Farthest Frontier); cinco multiplicadores a la vez (RimWorld, ONI): aquí **manda el que falta**.

**La historia real da la profundidad** (Wikipedia, leída con curl; fuentes al final). En el Cercano Oriente se alternaban legumbres y cereales hacia el 6000 a. C.; China usaba dos y tres hojas desde los Zhou del Este; Europa pasó de dos hojas (la mitad en barbecho) a **tres hojas** entre los siglos IX y XI (cereal de otoño, cereal o legumbre de primavera y barbecho), y las legumbres de la segunda hoja devolvían nitrógeno a la tierra y proteína a la gente. El **barbecho** deja que la tierra guarde materia y humedad y corta el ciclo de las pestes al quitarles el huésped. La **ley del mínimo** (Sprengel, 1840; Liebig) dice que una planta crece según el recurso **más escaso**, no según el total: echar más de lo que sobra no sirve. La **ceniza** de leña abona (potasio) y endulza la tierra ácida. El cultivo de hongos **en cuevas** nació en Francia, por la humedad y la temperatura parejas de todo el año; sus enemigos son las moscas cuyas larvas viven en la cama, los ácaros y el **moho verde** que entra con la cama mal hecha y la poca limpieza (Pensilvania perdió cosechas enteras por eso a mediados de los noventa). La **roya** del trigo, polvo rojo que se vuelve negro en el tallo, ya preocupaba en tiempos de Aristóteles; los romanos celebraban la **Robigalia** cada 25 de abril para que no tocara el grano; los campesinos europeos notaron que aparecía junto al **agracejo**, y Ruan prohibió plantarlo cerca del trigo en **1660**, la primera ley de su tipo (De Bary probó el ciclo de dos huéspedes recién en el siglo XIX). El **cornezuelo** del centeno, granos negros en la espiga que aparecen en años fríos y húmedos, causó el "fuego de San Antonio": una tablilla asiria del 600 a. C. habla de "una pústula nociva en la espiga"; los antonianos curaban **dejando de dar pan de centeno**; en 1722 el ejército de Pedro el Grande tuvo que retirarse por eso. La **gran hambruna irlandesa** (1845–1849) mostró el riesgo de sembrar **una sola variedad** en todas partes: el tizón encontró la misma papa en cada campo. Las **variedades locales** (landraces) se adaptan a su lugar con los años y guardan la diversidad. La **langosta** es un saltamontes solitario que se vuelve enjambre cuando a una sequía le sigue un crecimiento rápido de la hierba. El **espantapájaros** pierde fuerza a medida que los pájaros se acostumbran. La campaña de las **cuatro plagas** (China, 1958) mató gorriones y las langostas y los insectos que ellos comían ayudaron a la gran hambruna: quitar un enemigo de la cosecha puede soltar otro. Los **graneros** más viejos son del 9500 a. C. y muchos se alzan sobre postes contra los roedores. Las **tres hermanas** (maíz, frijol y calabaza en un mismo montículo) se ayudan entre sí.

### Las reglas

1. **El bancal es la unidad, no la planta.** Las casillas de huerto juntas en un mismo nivel forman un **bancal** (como la parcela de DF o la zona de RimWorld), de hasta 16 casillas (si se dibuja más, se parte en dos). Todo el estado vive en el bancal: cultivo, etapa, días, tierra o cama, maleza, semilla de qué cepa, riesgos de cada peste y quién lo cuida. Se dibuja por casillas (cuántas están sembradas, brotadas, maduras o cosechadas), pero se calcula por bancal. Una colonia de 500 enanos tiene del orden de 100 a 300 bancales; una ciudad dormida, una cuenta por cultivo.

2. **Cultivos propios con ciclo de vida.** Cada cultivo pasa por **siembra → brote → crece → maduro → cosecha → rastrojo o cama gastada**, y deja **semilla** (esporas, grano, trozo de raíz). Si un maduro no se cosecha en 3 días, **se pasa** (se marchita: rinde la mitad, luego nada). En la Piedra Viva solo hay hongos; los cultivos de la superficie llegan con el saber "Semilla de la ladera" (Asentamiento), como la agricultura real llegó después de siglos de recolectar.

   | Cultivo (id) | Dónde | Ciclo (días) | Rinde por casilla | Guarda | Pide | Lo que le gusta | Peligros |
   | --- | --- | --- | --- | --- | --- | --- | --- |
   | Bollo de cueva (`bollo`) | Bajo tierra, sobre cama | 8 | 3 | Se pudre rápido | Cama y agua a 3 casillas | Humedad pareja, oscuridad | Moho, mosquilla |
   | Barba de roca (`barba`) | Bajo tierra, sobre cama | 14 | 5 | **Se seca y aguanta** (se pudre a la cuarta parte) | Cama; aguanta lo seco (nunca menos del 75 %) | Galerías secas y frescas | Moho |
   | Oreja de charca (`oreja`) | Bajo tierra, a 1 casilla de agua o de acequia | 6 | 4 | Se pudre muy rápido | Agua al lado (si la cuenca baja, se seca) | Orillas de charca y río | Mosquilla, se ahoga en la crecida |
   | Luz fría (`luz`, ya existe como saber) | Bajo tierra, nivel 4 o más hondo | 10 | 3 | Normal | Cama, profundidad | Lo hondo | Moho; **atrae a la mosquilla** (ver plagas) |
   | Grano pardo (`grano`) | Superficie, tierra o limo | 20 | 6, de los que **1 vuelve a semilla** | **Muy bien** (seco) | Luz, estación sin helada, tierra con fuerza | Primavera y verano templados | Roya, uña negra, picoteo, saltona |
   | Raíz dulce (`raiz`) | Superficie | 18 | 5, de los que 1 vuelve a semilla | Bien | Aguanta frío ligero y tierra pobre (mínimo 75 % por tierra) | Otoño, tierra cansada | Raíz negra en años húmedos |
   | Vaina trepadora (`vaina`) | Superficie | 15 | 3 | Muy bien (seca) | Luz | Cualquier tierra | Picoteo; **devuelve fuerza a la tierra** |

   Los números son el punto de partida para ECON-01 (ver regla 11) y se ajustan con la prueba de semillas. **Elegir cultivo es elegir riesgo y trabajo** (como el arroz y el maíz de RimWorld): el bollo es rápido, pierde poco en cada desgracia y da mucho trabajo; la barba es lenta, da más por siembra y guarda para el invierno; el grano es la gran cosecha, la más expuesta.

3. **Condiciones: manda la que falta.** Cada bancal tiene cinco condiciones y cada una está **bien, justa o mal** (100, 75, 50 o 0 %): **agua** (la regla de hoy: agua no seca a 3 casillas o acequia; si no, lo que diga la humedad del lugar, `dryFarmPct`; la barba nunca baja del 75 %), **luz** (los hongos bajo tierra 100; un hongo en la superficie 50, "le sobra sol", así los huertos de superficie de hoy siguen sirviendo a la mitad; los de superficie bajo tierra 0), **frío y calor** (la superficie según `Climate.cold` y `drought` de la estación; bajo la roca siempre 100), **tierra o cama** (regla 5) y **cuidado** (regla 6). El bancal crece al **porcentaje de la peor** (ley del mínimo), y la tarjeta dice **solo esa**: "Crece al 50 %: le falta agua". Así hay una sola causa que leer y una sola cosa que arreglar; arreglar otra no cambia nada, como en el campo real.

4. **La helada y la estación se ven venir.** Lo de superficie no se siembra si no va a madurar antes de la helada; quien lo sabe es el granjero de agricultura 4 o más, o la colonia con "Cuenta de las lunas" (que da la fecha de la helada). Si siembra uno que no sabe, la tarjeta del bancal lo avisa ("Sembraron tarde: la helada llega antes que la cosecha"), con el botón "Cosechar verde" (la mitad ahora) o "Dejar". Lo que hiela sin madurar se pierde **con aviso de al menos 2 días** (cimiento 16). Nada se estropea para siempre sin decirlo: un bancal de hongos que queda al sol (por un derrumbe o una excavación) dice "Aquí ya entra el sol: los hongos crecerán a la mitad" y se puede mudar con un toque.

5. **La tierra se cansa y la cama se gasta.**
   - **Superficie: fuerza de la tierra**, 0 a 100 por bancal, que empieza según el lugar (vega con limo 90, pradera 70, ladera 50, desierto 30). Cada cosecha de grano le quita 20, la de raíz 15; la vaina le **devuelve** 15; una estación en **descanso** (barbecho) devuelve 30; la ceniza 15 (con saber); quemar el rastrojo 10 (con saber); el limo de una crecida de la vega (6b) 40; el estiércol del corral 20. Con 60 o más la tierra está **bien**; de 30 a 59, **justa** (75 %); bajo 30, **cansada** (50 %): se ve pálida y agrietada. Sin el saber "Tierra que descansa" la fuerza se lee en palabras ("buena", "cansada"); con él, con su número y el plan de la rotación.
   - **Bajo tierra: la cama.** Los hongos crecen sobre una **cama** de materia (hojarasca, rastrojo de la superficie, estiércol del corral y **lo podrido de la despensa**: lo que hoy se pierde en `lugar.ts` pasa a servir). Una cama nueva da **4 cosechas**; después está **gastada** (75 %) y sube el moho. Rehacer la cama es una rutina del granjero que gasta una carga de materia: **la superficie y el subsuelo se necesitan** (el rastrojo del grano hace las camas del bollo), como las cuevas de hongos reales se alimentaban del estiércol de los caballos.

6. **El granjero: oficio, mano y rutinas solas.** Cuidar un bancal es trabajo de verdad, con trabajos del tablero de siempre: **sembrar** y **cosechar** (por casilla), **escardar** (quitar la maleza: una visita por bancal cada 3 días), **regar a mano** (solo si no hay agua cerca ni acequia y el lugar es seco: llevar agua en vasija desde la cuenca, 6b), **rehacer la cama**, y con saber **esparcir ceniza**, **quemar el rastrojo**, **vestir el espantajo**, **arrancar el espino** y **sahumar**. Nadie los ordena: los hacen los que tienen activado "Cultivar", en este orden (cosechar lo maduro, atajar la peste en señal, sembrar, escardar, el resto). Un bancal sin escardar en 6 días tiene **maleza** (75 %), en 12 días **mucha maleza** (50 %), y se ve. Un granjero cuida bien unas **12 a 16 casillas**; si hay más huertos que manos, la tarjeta del almacén lo dice ("Hay 40 casillas de huerto y 2 granjeros: quedan 10 sin cuidar"). **La habilidad cambia tres cosas:** (a) **cuánto rinde** lo que siembra (como en DF, cuenta quien sembró): agricultura 0–2 ×1, 3–5 ×1,25, 6–8 ×1,5, 9 o más ×1,75; (b) **el ojo**: ve la peste en señal antes (regla 8); (c) **sabe qué no sembrar** (regla 4). Los niños (`CHILD_WORK_AGE`) escardan y **espantan pájaros** (regla 9) y así aprenden el oficio.

7. **La semilla se guarda, y comerla es una decisión.** Cada cultivo tiene su **semillero** en la despensa (un cesto o una vasija que se ve, con la marca del cultivo). Al cosechar, la colonia aparta sola la semilla para volver a sembrar todos los bancales de ese cultivo una vez y media; el resto es comida. El almacén lo muestra aparte: "Comida 340 · semilla 60". Con hambre y sin comida, **comer la semilla** no lo decide nadie solo: sale una carta (trascendental, cimiento 13) "Se acabó la comida. Quedan 60 de semilla de grano: alcanza para 4 días; la próxima siembra será de la mitad". La semilla se pierde también en un derrumbe sobre la despensa, con ratas (regla 9) o si se pudre la cama; **nunca hay callejón sin salida** (cimiento 18): los hongos silvestres de la recolección dan esporas de bollo de a poco, el grano silvestre de la ladera da semilla en los biomas que lo tienen, y las caravanas y los clanes vecinos venden.

8. **Pestes: causa que se lee, señal antes del daño.** Cada bancal lleva un **riesgo** por peste (0 a 100) que sube y baja una vez por día con causas que ya existen en el estado (monocultivo, humedad, estación, cama gastada, maleza, comida podrida cerca, un vecino enfermo, la misma cepa en todas partes) y baja con los remedios. Cuando el riesgo pasa su umbral, la peste puede empezar (flujo de azar `huertos`), pero **siempre empieza en señal**: un estado que **se ve en el bancal** y no hace daño todavía, de **al menos 1 día** (2 a 5 con un granjero de buen ojo: agricultura 3–5, 2 días; 6–8, 3 días; 9 o más, 4; +1 con el "Ruego del brote"). En señal, el remedio sirve entero. Si nadie la ataja, pasa a **brote**: daña el bancal y puede saltar a los vecinos. Los avisos de peligro salen siempre (cimiento 16): el ojo y el saber dan **anticipación y precisión**, nunca el aviso mismo. Las pestes de todos los días (moho, mosquilla, maleza, picoteo) son mecánica corriente, fuera del presupuesto de rareza; las grandes (roya, uña negra, raíz negra) son **poco comunes** y la saltona es **rara** (6d: presupuesto de rareza, riesgo por exposición, memoria).

9. **Las pestes de la Piedra Viva y del Asentamiento.**

   | Peste (id) | Dónde | Sube por (causa que se lee) | Señal (lo que se ve) | Daño si brota | Salta | Sin saber | Con saber |
   | --- | --- | --- | --- | --- | --- | --- | --- |
   | **Moho verde** (`moho`) | Camas de hongos | Cama gastada; humedad sin aire (galería cerrada con agua al lado); manos que vienen de un bancal con moho | Manchas blancas que se vuelven verdes sobre la cama | El bancal deja de dar; la cama hay que tirarla | A los bancales de cama a 2 casillas y por el granjero que los cuida a los dos | Tirar la cama y rehacerla (se pierde la cosecha) | **Ceniza en la tierra**: la cama con ceniza casi no enmohece |
   | **Mosquilla** (`mosquilla`) | Hongos | Calor (hoguera a 3 casillas), comida **pudriéndose** en la despensa cercana, oreja de charca | Nubecita de puntos sobre el bancal (2 cuadros) | La mitad de la cosecha | Al bancal de hongos más cercano | Cosechar antes (verde, la mitad) | **Sahumerio**; la **luz fría** cercana las atrae y las aparta del resto (trampa de luz) |
   | **Picoteo** (`picoteo`) | Superficie, al sembrar y al madurar | Bancal grande y abierto; árboles o agua cerca; ningún espantajo ni niño | Pájaros posados en el bancal | Se comen la semilla recién echada o un cuarto de lo maduro | No | Niños que espantan (los que trabajan en el campo lo hacen solos) | **Espantajo** |
   | **Roya** (`roya`) | Grano | Grano **dos veces seguidas** en el mismo bancal; verano húmedo; **espino rojo** a 6 casillas | Pintas color óxido en las hojas; luego polvo rojo | Un tercio a la mitad del grano; tallos caídos | A todo bancal de grano a 4 casillas | Cosechar antes; quemar el bancal | **Tierra que descansa** (rotar corta su ciclo); **El espino de la roya**; **Rastrojo quemado** |
   | **Uña negra** (`una_negra`) | Grano | Primavera fría y húmeda; grano tras grano | Granos negros en las espigas (sin el saber, solo los ve un granjero de agricultura 6 o más) | El grano **envenena**: quien lo come tiene "fuego en las manos" (ardor, visiones; grave en viejos y niños) | No salta: se queda en el grano guardado | "No comer el grano del campo bajo" (carta: se tira esa cosecha) | **Agua que separa** |
   | **Raíz negra** (`raiz_negra`) | Raíz | Año húmedo; raíz sobre raíz; **la misma cepa en todos los bancales** | Hojas caídas y oscuras | Las raíces se pudren en la tierra | A **todos** los bancales con la misma cepa, a cualquier distancia, si esa cepa es más de la mitad | Cosechar antes | Rotar; **cepas distintas** (Surco de esporas) |
   | **Saltona** (`saltona`, rara, 6d) | Toda la superficie | Año de **sequía seguido de lluvias** (6b: cuencas que se rellenan rápido) | Aviso de días: "Hacia el este el cielo se oscurece; los vecinos dicen que vienen saltonas" | Come lo verde de la superficie en 2 días | Por el mapa | Cosechar verde; refugiar lo guardado | **Zanja y fuego**; las aves del corral las comen |
   | **Maleza** (no es peste) | Todo bancal | Días sin escardar | Yerbas claras entre las hileras | Crece al 75 % y luego al 50 % | No | Escardar (rutina) | Hileras del Surco de esporas: se escarda en la mitad de tiempo |
   | **Ratas** (6d, "El nudo de ratas") | Semillero y despensa | Mucho guardado, años sin limpiar, sin vasijas | Rastros y bolitas junto a los cestos | Se comen semilla y comida | A otra despensa | Limpiar la despensa | Vasijas de **Barro cocido**; después, granero alzado (Bronce) |

   **Quitar un enemigo suelta otro** (como los gorriones de 1958): si la colonia caza o espanta tantos pájaros que la cuenta de aves del lugar baja mucho, sube el riesgo de la saltona y de los gusanos del grano. Es un gancho de los sucesos raros ("El año sin pájaros", raro), con su "¿Por qué?".

10. **Lo que decide el jugador (lo trascendental) y lo que hacen solos.** El ajuste "¿Cuánto hacen solos?" de la 6a vale también aquí.

    | Lo hacen solos siempre | Lo proponen con carta | Lo decide el jugador |
    | --- | --- | --- |
    | Sembrar, escardar, cosechar, guardar semilla, rehacer la cama, regar a mano; con saber: ceniza, rastrojo (solo con viento 0–1 y sin obras a 2 casillas), espantajo, espino, sahumerio, rotar | Abrir un bancal nuevo cuando la comida proyectada del invierno no alcanza ("Orla quiere abrir un bancal de barba junto a la charca: al invierno le faltan unos 120 de comida"); quemar el rastrojo con viento; cambiar de cultivo un bancal que crece al 50 % por la misma causa hace una estación | Qué cultivo va en cada bancal (por defecto la colonia elige "lo que mejor crece aquí", y con un toque se fija); descansar un bancal; **quemar un bancal enfermo**; **comer la semilla**; cosechar verde ante la helada o la saltona; abrir huertos en la vega (limo contra crecida, 6b); dejar un espino por sus bayas |

    No se elige cultivo por estación (DF): el bancal sigue con su cultivo hasta que el jugador lo cambie o, con "Tierra que descansa", hasta que la rotación lo cambie sola. No hay calendario de siembra que llenar.

11. **La comida obliga a decidir (ECON-01).** Hoy una casilla da 8 de comida por día sin trabajo. Con esta mecánica, un bollo de cueva da 3 por casilla cada 8 días (0,375 por día; 0,47 con un granjero de nivel 3) menos lo que se pierde por peste, maleza y la semilla, así que **cada boca pide unas 3 casillas** y **cada granjero alimenta a 4 o 5 personas** contándose. La comida pasa a ser una **cuenta de manos y lugar**: cuántos granjeros se apartan de la mina, qué cultivo para el invierno (la barba y el grano guardan, el bollo y la oreja no), cuánta semilla, cuánta tierra descansa. La **meta de ECON-01** (comida por cabeza al final del otoño entre 10 y 60 días, sin hambrunas con la estrategia normal) se vuelve la condición de la fase. El techo de lo guardado lo siguen poniendo lo que se pudre (`lugar.ts`) y la despensa; ahora además lo podrido **vuelve a la cama**. **La despensa llena** (2026-12-19, decisión "La despensa llena: no se siembra más"): con 30 días de comida por cabeza o más, un bancal cosechado no se vuelve a sembrar hasta que baje. *Ficha de vista:* el bancal queda vacío (la casilla de siempre, sin brotes) y su tarjeta lo dice en la tercera línea, "Espera: la despensa pasa de 30 días por cabeza" (cabe en 52 letras; captura en 384 px y Pixel 7 con `?demo=huertos`, bancal 9).

12. **Bajo la misma premisa del saber.** Los remedios de las pestes son descubrimientos como los demás (`src/content/saber.ts`): tienen portadores, se enseñan, se pierden si muere el último, avanzan sin órdenes por las líneas de indagación y asignar acelera (cimiento 14). Su condición (`when`) pide haber **vivido la peste** (una métrica de exposición: "moho visto", "roya vista") y su chispa cuenta quién notó qué, como el campesino que vio la roya junto al agracejo. Cada uno trae su ficha de cinco campos (cimiento 19): qué se ve, qué mecánica trae, qué reemplaza y qué queda si se olvida, su historia y su momento de primera vez.

### Con el dedo

- **Dibujar huerto:** igual que hoy (arrastrar sobre suelo libre); las casillas juntas forman bancales solas, y el fantasma muestra dónde se parte uno de más de 16. Al soltar, una línea: "Bancal de 9 · bollo de cueva · crecerá al 100 %" o "…al 50 %: le falta agua".
- **Lente 🌱** (la de hoy, generalizada): cada bancal pintado verde (75 % o más), ámbar (40–74 %) o rojo (menos de 40 %) con el **ícono de lo que falta** (gota, sol, copo, tierra cansada, cama gastada, maleza, bicho). Con "El espino de la roya", los espinos rojos cercanos al grano se marcan.
- **Tocar un bancal:** tarjeta de tres líneas y tres botones como mucho:
  - "Bollo de cueva · crece (día 5 de 8) · al 70 %: maleza"
  - "Lo cuida Orla (agricultura 4) · cama: 2 cosechas más · cepa de Orla"
  - "Moho: en señal, manchas en la cama. Si no se rehace, en 2 días no dará nada."
  - Botones: **Cultivo ▾**, **Descansar**, **Quemar** (este solo si está enfermo o recién cosechado). "¿Por qué?" abre la cadena de causas del riesgo.
- **Almacén:** "Comida 340 (para 18 días) · semilla: grano 60, bollo 20". Con "Muescas de cuenta", números exactos; sin ellas, palabras.
- **Avisos que pausan** (si el jugador lo eligió): solo tres: peste en señal (una vez por peste y grupo de bancales), helada que llega antes de la cosecha, y la carta de comer la semilla.

### Descubrimientos como datos

Se agregan **al final** de `src/content/saber.ts` (los ids se guardan en partidas). Las métricas que no existen hoy van con † y las agrega esta fase. Todos se enseñan como **oficio** (de granjero a aprendiz) salvo los marcados, y se pierden con la regla 6 de "Descubrimientos que se ven": lo hecho queda, se olvida hacerlo y repararlo.

| # | id | Nombre | Dominio | Era | Requiere | Condición (`when`) | Quién (oficio, nivel, rasgo; exposición) | Costo | Claves (`unlocks`) | Se enseña |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| H1 | `semilla_ladera` | Semilla de la ladera | subsistencia | asentamiento | `recoleccion`, `huerto` | `grano_silvestre_visto>=1` † | agricultura 2, curioso; recolectar grano silvestre en la ladera | 18 | `cultivo_superficie` | oficio; **clave de era** |
| H2 | `ceniza_tierra` | Ceniza en la tierra | subsistencia | asentamiento (se puede descubrir en la Piedra Viva) | `fuego`, `huerto` | `moho_visto>=1` † o `tierra_cansada>=1` † | agricultura 2 o cocina 2, ordenado; limpiar la hoguera junto al huerto | 10 | `ceniza` | común |
| H3 | `descanso` | Tierra que descansa | subsistencia | asentamiento | `semilla_ladera` | `tierra_cansada>=2` † | agricultura 4, paciente; ver rendir más un bancal abandonado una estación | 20 | `rotacion` | oficio; **clave de era** |
| H4 | `rastrojo` | Rastrojo quemado | subsistencia | asentamiento | `fuego`, `semilla_ladera` | `plaga_superficie_vista>=1` † | agricultura 3, imprudente; un fuego del monte que pasó por un campo enfermo | 12 | `quemar_rastrojo` | oficio |
| H5 | `espantajo` | Espantajo | subsistencia | asentamiento | `trenzado` | `picoteo_visto>=2` † | agricultura 2 o artesanía 2, imaginativo; los niños que espantan pájaros | 10 | `espantajo` | común |
| H6 | `espino_roya` | El espino de la roya | subsistencia | asentamiento | `semilla_ladera` | `roya_vista>=2` † | agricultura 5, curioso; ver la roya empezar junto a un espino | 18 | `arrancar_espino` | oficio |
| H7 | `agua_separa` | Agua que separa | medicina | asentamiento | `barro`, `semilla_ladera` | `una_negra_vista>=1` † o `fuego_manos>=1` † | medicina 3 o cocina 3, ordenado; lavar grano en una vasija y ver flotar los negros | 16 | `cribar_grano` | oficio |
| H8 | `sahumerio` | Sahumerio | subsistencia | asentamiento | `ahumado` | `mosquilla_vista>=2` † | agricultura 3 o cocina 3; el ahumadero junto al bancal que se salvó | 12 | `sahumar` | oficio |
| H9 | `ruego_brote` | Ruego del brote | instituciones | asentamiento | `relato` | `plagas_vistas>=3` † | social 3, piadoso o tradicionalista; un año de peste | 10 | `ruego_brote` | común |
| H10 | `zanja_fuego` | Zanja y fuego | subsistencia | asentamiento (raro) | `fuego`, `galeria` | `saltona_vista>=1` † | construcción 3, terco; haber visto pasar la saltona | 16 | `zanja_saltona` | taller |

Y cambian estos existentes (su `seVe` se completa en esta fase): **Hongo en la piedra** (`huerto`: ciclo, cama, semillero), **Surco de esporas** (`surco`: hileras, cepas), **Hongo de la luz fría** (`hongo_luz`: cultivo propio que alumbra y atrae la mosquilla), **Acequia de piedra** (`acequia`: riego trazado de la 6b, que vuelve "bien" el agua de los bancales de su lado), **Corral de hozadores** (`corral`: estiércol para camas y tierra; las aves comen saltonas), **Barro cocido** (`barro`: semilleros en vasija que las ratas no tocan), **Cuenta de las lunas** (`cuenta_lunas`: nadie siembra lo que la helada alcanzará).

### Fichas

**H1 · Semilla de la ladera** (`semilla_ladera`)
- *Vista:* los primeros **campos de superficie** en hileras de espigas, matas de raíz y vainas en varas (cultivos `grano`, `raiz`, `vaina` con sus cuatro etapas); el granjero **siega** con una hoz de lascas en un palo (pose y mano nuevas); manojos de grano secándose junto a la despensa.
- *Mecánica:* abre la superficie a cultivos propios con estaciones, helada, tierra con fuerza y semilla que es parte de la cosecha (1 de cada 6 granos vuelve al semillero). Aparece la primera **elección de invierno**: grano que guarda contra bollo que no.
- *Reemplaza:* el hongo al sol (que crece a la mitad) sigue donde el jugador lo deje; la recolección del grano silvestre sigue en la ladera. Si se olvida, los campos quedan y se vuelven pradera en dos estaciones; la semilla guardada se come.
- *Historia:* chispa "{n} vio brotar el grano que se le cayó del cesto junto a la cueva"; el **primer campo** tiene nombre en la lengua ("el Campo de Orla"); mito: "el grano es un hongo que quiso ver el sol"; gancho: el año que la helada se llevó el primer campo.
- *Momento:* "{n} siega el primer campo de la colonia" + Ver + brillo dorado de un día + sonido de siega.
- *Dibujos:* tres cultivos × cuatro etapas; casilla de tierra arada; hoz de lascas; pose de segar; manojo secándose.
- *Costo:* los bancales de superficie son los mismos bancales; ningún sistema nuevo.

**H2 · Ceniza en la tierra** (`ceniza_tierra`)
- *Vista:* junto a cada hoguera, un **montón de ceniza** que crece con la leña quemada (objeto de casilla, tres tamaños); el granjero la lleva en cesto y la **esparce** (pose, polvo gris); el bancal con ceniza se ve espolvoreado de gris por unos días.
- *Mecánica:* la ceniza pasa a ser un recurso que se cuenta (la que deja la leña). Esparcida en tierra le da +15 de fuerza; en una cama de hongos baja mucho el riesgo de moho. La colonia la reparte sola a los bancales con más riesgo o menos fuerza. En la Era 3 la ceniza también sirve para el vidriado y la lejía: **decisión de a dónde va**.
- *Reemplaza:* la ceniza que hoy no existe (se tira). Si se olvida, los montones quedan junto a las hogueras y nadie los lleva al campo.
- *Historia:* chispa "{n} tiró la ceniza del fogón sobre la cama enferma y a la semana estaba limpia"; nombre en la lengua ("polvo que cura la tierra"); gancho: la ceniza que alguien esparció aún caliente y quemó la cama.
- *Momento:* "{n} esparce la primera ceniza en el huerto" + Ver.
- *Dibujos:* montón de ceniza (3 tamaños); pose de esparcir; velo gris sobre el bancal.
- *Costo:* un contador por hoguera; un trabajo más del tablero.

**H3 · Tierra que descansa** (`descanso`)
- *Vista:* el **bancal en descanso** se cubre de yerba baja y flores (variante de casilla); la tarjeta muestra una **tira de rotación** de tres íconos (lo de antes, lo de ahora, lo que sigue); con el saber, la fuerza de la tierra se ve en la lente como una barra corta en el borde del bancal.
- *Mecánica:* **el saber revela** la fuerza de la tierra con su número (sin él, palabras). La colonia **rota sola** cada bancal de superficie por familia (grano → vaina → raíz → descanso), salvo que el jugador fije el cultivo con un toque. La roya y la raíz negra pierden su causa "lo mismo dos veces". El jugador ya podía dejar descansar a mano; lo nuevo es que lo hacen solos y lo explican.
- *Reemplaza:* el monocultivo de los primeros años. Si se olvida, los bancales siguen con lo último que tenían y la tierra se cansa: la tarjeta lo dice ("Nadie recuerda por qué se dejaba descansar el campo").
- *Historia:* chispa "{n} notó que el campo que dejaron por el invierno dio más que los otros"; mito: "la tierra también duerme"; nace la **fiesta del campo dormido** al principio del descanso (pensamiento chico bueno); gancho para la sociedad (7): disputas por qué bancal descansa.
- *Momento:* "El Campo de Orla descansa por primera vez" + Ver + yerba que brota en un día.
- *Dibujos:* casilla en descanso (yerba y flores); tira de rotación (íconos 9 × 9 de los cultivos y de descanso); barra de fuerza.
- *Costo:* una regla más en la pasada diaria del bancal.

**H4 · Rastrojo quemado** (`rastrojo`)
- *Vista:* después de la cosecha, el bancal **arde bajo** con humo claro un día y queda **negro**, luego gris; el granjero con una tea en la mano.
- *Mecánica:* quemar el rastrojo de un bancal de superficie borra el riesgo que la peste deja de una cosecha a otra (roya, uña negra, picoteo de las semillas caídas) y da +10 de fuerza, a cambio de perder el rastrojo que haría camas de hongos (**decisión**: cama abajo o tierra limpia arriba). Riesgo con aviso: con viento 2 o más (6b) o en verano seco el fuego puede pasar a los vecinos (el fuego del monte de `stoneage.ts`); por eso la colonia solo quema sola con viento 0–1 y sin obras a 2 casillas, y si no, lo **propone con carta**.
- *Reemplaza:* dejar el rastrojo en pie. Si se olvida, el rastrojo se pudre en el campo y la peste vuelve más seguido.
- *Historia:* chispa "{n} vio que donde pasó el fuego del monte el grano salió sano"; gancho de suceso raro: "El rastrojo que se escapó" (el viento cambió, con su "¿Por qué?").
- *Momento:* "{n} quema el primer rastrojo" + Ver + crepitar.
- *Dibujos:* casilla quemada negra y gris; humo bajo claro (de la familia de humos); tea en la mano.
- *Costo:* reusa el fuego y el humo de hoy; un estado más en el bancal.

**H5 · Espantajo** (`espantajo`)
- *Vista:* un **espantajo** con ropa vieja en el campo (objeto de casilla; trapos con los colores de la cultura); a veces con el gorro de alguien que murió, y la tarjeta lo dice ("lleva el gorro de Erza"); los pájaros se ven alejarse.
- *Mecánica:* protege del picoteo en un radio de 4 casillas, pero **los pájaros se acostumbran**: pierde un cuarto de fuerza por estación si nadie lo mueve y lo viste de nuevo, que es una rutina del granjero al cambiar la estación. Libera a los niños que antes espantaban a mano (vuelven a escardar y a jugar).
- *Reemplaza:* los niños que espantan con los brazos en alto (siguen donde no hay espantajo). Si se olvida, los espantajos quedan, se deshacen con los años y ya nadie los arma.
- *Historia:* chispa "{n} colgó su capa rota en un palo para descansar los brazos y los pájaros no volvieron"; mito de la tradición: "los espantajos caminan las noches de helada"; nombre propio para el primero.
- *Momento:* "{n} planta el primer espantajo" + Ver + aleteo que se aleja.
- *Dibujos:* espantajo (3 variantes de trapos por cultura, 2 cuadros con viento); pose de niño espantando; pájaros posados y en vuelo (2 cuadros).
- *Costo:* un objeto de casilla quieto; el radio se mira solo en la pasada diaria del bancal.

**H6 · El espino de la roya** (`espino_roya`)
- *Vista:* **el saber revela**: los **espinos rojos** (un arbusto silvestre de bayas de la superficie) cercanos al grano se marcan en la lente 🌱; los granjeros los **arrancan** (pose de tirar) y quedan hoyos que se cierran.
- *Mecánica:* arrancar los espinos a 6 casillas del grano quita una causa de la roya. Pero el espino da bayas a la recolección: el jugador puede marcar uno "Dejar" (decisión entre bayas y grano). Con el saber, la tarjeta del bancal dice "Espino a 4 casillas: sube la roya".
- *Reemplaza:* nada; los espinos lejos del grano siguen. Si se olvida, los espinos vuelven a crecer junto a los campos y nadie sabe por qué vuelve la roya.
- *Historia:* chispa "{n} notó que la roya empezaba siempre del lado del espino"; nombre en la lengua ("espino que oxida el grano"); como la ley de Ruan de 1660, puede volverse **costumbre** (fase 7: "no se planta espino junto al campo").
- *Momento:* "{n} arranca el primer espino de la roya" + Ver.
- *Dibujos:* espino rojo (planta silvestre de superficie, con y sin bayas); marca roja de la lente; pose de arrancar.
- *Costo:* los espinos son casillas de planta silvestre como los hongos de hoy; la distancia al grano se mira una vez por día por bancal de grano.

**H7 · Agua que separa** (`agua_separa`)
- *Vista:* **el saber revela** los granos negros (la uña negra) en las espigas y en el grano guardado; el cocinero o el granjero **lava el grano** en una vasija grande y saca lo que flota (pose, vasija con agua); el grano limpio va a otro cesto.
- *Mecánica:* el grano con uña negra se limpia antes de guardarse (cuesta tiempo y pierde una décima parte); sin limpiar, quien lo come puede tener **fuego en las manos** (herida leve de ardor y visiones, grave en viejos y niños, con su carta y su "¿Por qué?"). Antes del saber, la única defensa es la carta "No comer el grano del campo bajo" (se tira la cosecha), como los antonianos que curaban quitando el pan.
- *Reemplaza:* tirar la cosecha entera. Si se olvida, el grano negro vuelve a no verse.
- *Historia:* chispa "{n} lavó el grano para la sopa y vio flotar los granos negros"; el **fuego en las manos** es un gancho de los sucesos raros (6d: visiones colectivas, "la aldea que bailó"); la tradición puede culpar a un espíritu del grano.
- *Momento:* "{n} lava el primer grano y separa lo negro" + Ver.
- *Dibujos:* espiga con granos negros; vasija de lavar; pose de lavar; ícono de fuego en las manos en la ficha.
- *Costo:* un estado por lote de grano guardado (un número en el bancal al cosechar).

**H8 · Sahumerio** (`sahumerio`)
- *Vista:* una vasija humeante junto al bancal de hongos, humo **verde gris** bajo (de la familia de humos, distinto del de la hoguera y del ahumadero), el granjero que la mueve.
- *Mecánica:* un día de sahumerio limpia la mosquilla del bancal y de sus vecinos a 2 casillas. **Suma humo a la región** (6b, humo y tiro): en una galería cerrada, sahumar molesta a los que duermen cerca. La colonia sahúma sola solo si la región tiene tiro; si no, lo propone con carta ("Sahumar el bancal hondo llenará de humo los dormitorios: ¿abrir una chimenea antes?").
- *Reemplaza:* cosechar verde para salvar la mitad. Si se olvida, quedan las vasijas tiznadas.
- *Historia:* chispa "{n} notó que el bancal junto al ahumadero nunca tenía mosquilla"; mito del humo que espanta a los espíritus chicos.
- *Momento:* "{n} sahúma el primer bancal" + Ver.
- *Dibujos:* vasija humeante (2 cuadros); humo verde gris; pose de sahumar.
- *Costo:* un aporte más a la cuenta de humo por región, que ya existe por hora.

**H9 · Ruego del brote** (`ruego_brote`)
- *Vista:* al empezar la primavera, la colonia **recorre los campos** en fila con un mayor adelante (escena corta del corro, como la velada); ramas atadas en los bordes de los bancales.
- *Mecánica:* es una **institución** (suma al medidor) y un rito con efecto real y honesto: caminar todos los campos es una **revisión**: durante esa estación las pestes en señal se ven **un día antes** (+1 al ojo de la regla 8). Da un pensamiento bueno a los que van. El texto nunca dice que el rito "protege": dice que "mirando todos juntos, vieron antes".
- *Reemplaza:* nada. Si se olvida, deja de hacerse; los mayores lo extrañan (pensamiento chico).
- *Historia:* chispa "{n} juntó a todos a mirar los campos después del año de la roya"; nombre en la lengua; mito de la tradición sobre el espíritu del óxido; en la fase 7 puede volverse doctrina.
- *Momento:* "Primer Ruego del brote: la colonia recorre los campos" + Ver.
- *Dibujos:* ramas atadas en el borde del bancal; reusa la escena del corro.
- *Costo:* un evento por año; un número más en la regla del ojo.

**H10 · Zanja y fuego** (`zanja_fuego`)
- *Vista:* cuando llega el aviso de la saltona, el jugador **traza zanjas** con el dedo (como la acequia) delante de los campos; las zanjas se cavan y se llenan de ramas que arden cuando llega el enjambre; humo y saltonas que caen.
- *Mecánica:* la saltona (rara) llega con aviso de días; una zanja encendida frente a un bancal le quita la mitad del daño; las aves del corral se comen las saltonas que pasan. Decidir entre **cavar** (manos que dejan otra cosa en esos días) y **cosechar verde** (la mitad segura).
- *Reemplaza:* solo cosechar verde. Si se olvida, las zanjas viejas quedan como hondonadas en el campo.
- *Historia:* chispa "{n} vio que las saltonas no cruzaban el arroyo"; la saltona es un suceso compuesto de la 6d (sequía, luego lluvia; campos grandes; la persona que dio el aviso) y queda en la crónica con su nombre del año ("el año de las saltonas").
- *Momento:* "{n} enciende la primera zanja" + Ver.
- *Dibujos:* zanja (variante de casilla, con y sin fuego); enjambre (3 cuadros, cruza la pantalla); saltona caída.
- *Costo:* el enjambre es un efecto de pantalla, no criaturas; el daño se calcula por bancal.

**Cambios en fichas que ya existen**

| Descubrimiento | Se ve | Mecánica nueva | Reemplaza / si se pierde | Historia y momento |
| --- | --- | --- | --- | --- |
| Hongo en la piedra (`huerto`) | Los bancales con sus cuatro etapas; la **cama** oscura fresca o gris gastada; el **semillero** de esporas en la despensa | Ciclo de vida, cama de 4 cosechas, semilla guardada, maleza y granjero con oficio | Si se pierde, los bancales siguen dando hasta gastar su cama y nadie la rehace ni siembra; la semilla se come | El primer bancal tiene nombre (ya en la ficha de la 6e) |
| Surco de esporas (`surco`) | Bancales **en hileras**; el semillero con el **nombre de la cepa** | **Cepas con nombre** por cultivo, que se adaptan al lugar: cada cosecha en el mismo lugar suma "aguante" (la condición que más falta allí baja de "mal" a "justa" después de 10 cosechas, como las variedades locales). Hasta **dos cepas** por cultivo: la tarjeta avisa si una es más de la mitad ("Todos los bancales de raíz son de la cepa de Orla"); escardar en hileras toma la mitad | Si se olvida, las cepas siguen pero ya nadie elige la mejor espora: el aguante deja de subir | "La cepa de Orla"; momento: "{n} guarda la primera cepa con nombre" |
| Hongo de la luz fría (`hongo_luz`) | Bancales que **brillan azul** y alumbran a 2 casillas | Cultivo propio (`luz`); su brillo **atrae a la mosquilla**: un bancal de luz entre bancales de bollo se lleva la peste (trampa de luz real) | Si se olvida, sigue brillando pero no se siembra | Ya escrito |
| Acequia de piedra (`acequia`) | El canal trazado (6b) | Los bancales a su lado tienen el agua "bien"; la oreja de charca puede ir junto a la acequia | Ya escrito en 6b | Ya escrito |
| Corral de hozadores (`corral`) | Montón de **estiércol** junto al corral; aves que picotean en el campo después de la cosecha | Estiércol: +20 de fuerza o una cama nueva; las aves comen saltonas y gusanos (y algo de semilla: no se sueltan al sembrar) | Si se olvida, el estiércol se amontona y apesta (pensamiento) | Gancho: los hozadores que se metieron al campo |
| Barro cocido (`barro`) | **Vasijas** de semilla en la despensa, con la marca del cultivo | La semilla en vasija no la tocan las ratas | Ya escrito | Ya escrito |
| Cuenta de las lunas (`cuenta_lunas`) | La fecha de la helada en el almacén (ya) y en la tarjeta del bancal | Nadie siembra lo que la helada alcanzará | Si se olvida, solo los granjeros de nivel 4 o más lo saben | Ya escrito |

### Ganchos con otros sistemas

- **Agua (6b).** La condición "agua" sale de `aguaOf(sim).fuenteAgua` y `aguaDisponible`; el riego a mano pide agua viva a 24 casillas o menos en el nivel; el limo da +50 % al cosechar; cada cuenca se gasta por lo sembrado.
- **El lugar (fase 4).** Clima, humedad y heladas del lugar entran en las condiciones; el cultivo que mejor crece aquí (barba donde falta el agua).
- **Saber (fase 5).** Los remedios se descubren viviendo la peste (H1 a H10, tramo 2); sin portador, el remedio se olvida pero el bancal queda.
- **Construcción (6a).** La carta de abrir un bancal (V6F-15, pendiente) es una carta de propuesta; la despensa y sus estantes guardan el semillero; hogueras y despensas cercanas cambian los riesgos.
- **Elaboración (6g).** Azada, hoz y cesto del granjero entran en la condición "cuidado"; la vasija de semilla baja el riesgo del semillero; el espantajo pide cuerda y tela vieja.
- **Comercio (7c).** La reserva mínima de comida es lo que pide el invierno más la semilla; la semilla comprada puede traer peste ("Semilla con huésped", cuarentena desde el Hierro); vender comida no puede sacar a la colonia de la banda de ECON-01 (condición de la 7c).
- **Sociedad (7).** Huerto común o parcelas (crisis del Asentamiento ya escrita); turnos de riego; el rito de los campos que puede volverse doctrina.
- **Varias ciudades (7b).** La ciudad dormida rinde por cultivo y condiciones esperadas menos la pérdida esperada por peste; la semilla viaja en los envíos.
- **Sucesos raros (6d).** La saltona, "El año sin pájaros" y "El rastrojo que se escapó" (tramo 3); "El huerto que se hundió" ya está en el catálogo del tramo 1.
- **Crónica.** Primer bancal, primera cosecha, primera semilla, peste vista a tiempo, comer la semilla (`huerto:*`, `peste:*`).

### Por era

| Era | Cultivo y cuidado | Pestes nuevas | Remedios que se descubren | Lo que se ve |
| --- | --- | --- | --- | --- |
| 1 · Piedra Viva | Bollo de cueva sobre cama; hongos silvestres; un granjero por cada 4 o 5 bocas | Moho, mosquilla, maleza | Ceniza en la tierra (puede llegar aquí); tirar la cama a mano | Bancales con etapas, cama, semillero de cesto |
| 2 · Asentamiento | Superficie (grano, raíz, vaina), rotación, camas de rastrojo y estiércol, cepas | Roya, uña negra, raíz negra, picoteo, ratas, saltona (rara) | H1 a H10 | Campos en hileras, espantajos, montones de ceniza, zanjas, vasijas de semilla, el Ruego |
| 3 · Bronce y Runas | **Hoz de bronce** (cosecha en la mitad de tiempo); **granero alzado** sobre postes (ratas casi nunca); el cigoñal sube agua a los campos (B13); tablillas de cuenta del grano (B12) | Gusano del grano guardado | Granero alzado; "Cosecha contada" (con tablillas, el saber de qué cepa rinde dónde queda escrito y no muere con el granjero) | Granero sobre postes, hoces que brillan |
| 4 · Hierro y Reinos | **Arado** con animal de tiro (un granjero lleva el doble de casillas de superficie); molino de grano (rueda hidráulica) | Pestes que viajan con las caravanas (semilla comprada enferma) | Cuarentena de semilla nueva (un bancal de prueba) | Surcos de arado, campo de prueba cercado |
| 5 · Gremios | **Montón que calienta** (compost): lo podrido, el estiércol y el rastrojo hacen tierra nueva en una estación; gremio de hortelanos con **cepas secretas** | Moho de la despensa grande | El compost; injertos | Montones humeantes de compost, marcas del gremio en los semilleros |
| 6 · Pólvora e Imprenta | **Almanaque** impreso: el ojo del granjero llega a todos (el saber deja de necesitar maestro) | — | — | El almanaque colgado en la despensa |
| 7 · Vapor | **Bancal caliente**: hongos y raíz en galerías calentadas por tubos | — | — | Tubos bajo los bancales hondos |
| 8 · Rayo | **Lámparas de cultivo**: grano bajo tierra | Pestes de invernadero (moho por aire quieto) | Ventilación con la red | Galerías de grano bajo luz blanca |
| 9 · Estrellas Profundas | Tanques de cultivo cerrados | Por diseñar en la fase 11 | — | — |

### Encargo de dibujos

Generados en `src/art/` como el resto (paleta de la colonia, 16 × 16 por casilla, íconos de 9 × 9).

| Familia | Qué | Cantidad |
| --- | --- | --- |
| Huella en el terreno (casillas) | Cama fresca (oscura, húmeda), cama gastada (gris), tierra buena (parda), tierra cansada (pálida, grietas), tierra arada en hileras, en descanso (yerba y flores), con ceniza (velo gris), quemada (negra, luego gris), zanja (sin y con fuego) | 10 variantes |
| Etapas de cultivo (sobre la casilla) | 7 cultivos × 4 etapas (sembrado: puntos; brote; crece; maduro) + "pasado" como tinte marrón común. Cada cultivo con silueta propia: bollo (cúpulas gordas), barba (hilos colgantes grises), oreja (láminas translúcidas), luz (cúpulas azules con brillo), grano (espigas), raíz (matas bajas), vaina (varas con zarcillos) | 28 + 1 |
| Pestes (capa sobre el bancal) | Moho (manchas blancas → verdes), mosquilla (nube de puntos, 2 cuadros), roya (pintas óxido → polvo rojo), uña negra (granos negros en espiga), raíz negra (hojas caídas oscuras), maleza (yerbas claras), pájaros (posados y en vuelo, 2 cuadros), saltona (enjambre, 3 cuadros, efecto de pantalla), rastros de rata | 9 |
| Objetos de casilla | Espantajo (3 juegos de trapos por cultura, 2 cuadros con viento), montón de ceniza (3 tamaños), semillero (cesto y vasija con marca por cultivo), vasija humeante del sahumerio (2 cuadros), estiércol, espino rojo silvestre (con y sin bayas), ramas del Ruego | 12 |
| Poses y manos | Sembrar (inclinado, lanza la semilla), escardar (agachado), segar (con hoz de lascas; después de bronce), esparcir ceniza, cargar cama (reusa cargar), lavar grano, sahumar, arrancar, niño espantando (brazos arriba), tea | 10 poses, 3 manos |
| Íconos 9 × 9 | Gota, sol, copo, tierra cansada, cama gastada, maleza, bicho, pájaro, semilla, y uno por cultivo (7) y por peste (7) | 23 |

### Qué cuesta en el teléfono

| Parte | Cálculo | Cuándo |
| --- | --- | --- |
| Bancales (estado) | Columnas en arreglos tipados por ciudad, unos 40 bytes por bancal (cultivo, etapa, días, fuerza o cama, maleza, 6 riesgos, peste y su etapa, cepa, cuidador, sembradas, maduras). 300 bancales ≈ 12 KB | Guardado en su bloque (`huertos`), formato propio |
| Armar bancales | Relleno local de las casillas de huerto juntas, solo alrededor de la casilla que cambió (`map.farmSeq`, que ya existe) | Al poner o quitar un huerto |
| Pasada del día | O(bancales): crecer con el mínimo de 5 condiciones, riesgos, señal, salto a vecinos (lista de vecinos guardada al armar) | Una vez por día, en 24 tajadas como el saber y las obras |
| Condiciones | Agua: la de hoy (`farmBasin`, por casilla de muestra del bancal); clima: un número por estación; espinos, hogueras y despensas cercanas: una búsqueda en el cuadrado del bancal al armarlo y al cambiar el mapa | Al armar y una vez por día |
| Trabajos | Los del tablero de siempre (sembrar, cosechar por casilla; escardar, cama, ceniza por bancal) | Como cualquier trabajo |
| N1 y ciudades dormidas | Sin trabajos ni pestes por bancal: rendimiento esperado por cultivo (mismas condiciones) menos la pérdida esperada por peste según los riesgos medios | Una vez por día por cuadrilla; al despertar |
| Dibujo | Las etapas y la tierra se hornean en los mosaicos (6c); un bancal cambia de dibujo unas 6 veces por ciclo. Pestes animadas (mosquilla, pájaros, saltona) solo en bancales visibles, como mucho 16 a la vez | Al cambiar la etapa; por cuadro solo lo animado visible |

Todo en enteros, con su flujo de azar propio (`huertos`). Meta con la escala (500 N0 + 10 000 N1, hasta 1000 bancales): **menos de 0,02 ms por tick de media** y menos de 0,1 ms por cuadro, medido en `bench.html`. Hoy el recuento de huertos ya va por páginas (0,03 a 0,07 ms las 15 tajadas en los mapas grandes); el recuento por casillas se reemplaza por los bancales y desaparece.

### En qué fase entra

**Fase 6f, nueva: Huertos vivos (con la revisión de la comida, ECON-01).** *Estado: tramo 1 hecho y cerrado con la fase 6; sus restos (V6F-15, 16, 17, 20 y 21) pasan al tramo 2.* Después de la primera parte de la 6b (necesita cuencas, riego y beber) y antes de la 7; puede ir en paralelo con la 6a, la 6c y la 6e (coordinando la capa de objetos y las poses con la 6e, y las cartas de propuesta con la 6a).

- **Tramo 1 (lo que más cambia la partida):** el bloque `huertos` con los bancales; el ciclo de vida de bollo, barba, oreja y luz; las cinco condiciones con la ley del mínimo y su línea en la tarjeta; la cama que se gasta; el granjero con sus rutinas y su mano; la semilla guardada y la carta de comerla; maleza, moho y mosquilla con su señal; la lente 🌱 con lo que falta; y el **ajuste de la comida** con la prueba de semillas de ECON-01.
- **Tramo 2:** la superficie (H1, grano, raíz, vaina, fuerza de la tierra, helada), roya, uña negra, raíz negra, picoteo y ratas; los descubrimientos H2 a H9 con su `seVe`; las cepas; N1 y ciudades dormidas.
- **Tramo 3 (con el motor de la 6d):** la saltona y "El año sin pájaros" como sucesos compuestos, "El rastrojo que se escapó", el fuego en las manos y H10.

*Lista cuando:* (1) con 20 semillas y la estrategia normal, la comida por cabeza al final de cada otoño queda **entre 10 y 60 días** y no hay hambrunas (la condición de ECON-01); (2) con la estrategia descuidada (sin rotar, sin escardar, un solo cultivo), en al menos la mitad de las semillas hay una peste en 5 años, **siempre** con su señal en el bancal al menos 1 día antes del daño y un "¿Por qué?" que no miente, y la colonia que responde a los avisos no se muere; (3) un granjero de nivel 3 alimenta a entre 4 y 5 personas; (4) los diez descubrimientos nuevos y los siete cambiados pasan la prueba de `seVe` y se ven en una captura; (5) el costo cumple la meta en el teléfono.

### Lo primero que se puede implementar

*Estado: 1, 2 y 3 hechos en el tramo 1. Del 4, el moho con señal y rehacer la cama están hechos; "Ceniza en la tierra" pasó al tramo 2 con los demás remedios (decisión "Huertos vivos", punto 11; CIE6-16).*

1. **El bancal y su ciclo para el bollo de cueva**, con la cama y el granjero que siembra y cosecha, reemplazando la comida que hoy sale sola de `farms.ts`. Con eso solo ya se arregla la mayor parte de ECON-01 y el huerto se ve vivir.
2. **La tarjeta del bancal con la condición que falta** y la lente 🌱 con su ícono: hace legible lo que hoy es `dryFarmPct` escondido.
3. **La semilla guardada** con su línea en el almacén y la carta de comerla.
4. **Moho con señal**, rehacer la cama a mano y la ficha de **Ceniza en la tierra**: la primera peste y su primer remedio descubierto, de punta a punta.

### Fichas finas del tramo 1: lo que se ve, se lee y se cuenta

Escritas el 18 de diciembre de 2026 por el agente de vista y profundidad de la 6f (cimiento 19), mientras se programa el tramo 1 (bancales, hongos con ciclo y cama, ley del mínimo, granjero que cuida solo, semillero, moho y mosquilla con señal previa, ajuste de la comida). Completan las reglas de arriba sin cambiarlas: dicen **qué se ve en cada etapa a 384 px**, **qué dice cada texto** y **qué queda contado**. Los textos son propuestas para `src/content/huertos.ts` (nuevo), `src/content/vista.ts` (`PRIMERA_VEZ` y momentos), `src/content/cronica.ts` y `src/content/hints.ts`. Límites: los de `LIMITES` (título 32, texto 230, causa 120, opción 40, resultado 120, crónica 100, pista 120), la tira de primera vez 60, y **cada línea de la tarjeta del bancal 52 letras como mucho** (lo que cabe en una línea de una tarjeta de 384 px con letra de 12 px). `{n}` es el nombre de pila, `{N}` el completo (la crónica lo vuelve tocable), `{b}` el nombre del bancal, `{c}` el cultivo, `{d}` días. Decisión en `docs/decisiones.md` ("Fase 6f, vista y profundidad del tramo 1", 2026-12-18).

**Lo que se investigó para estas fichas** (curl a Wikipedia, la wiki de Dwarf Fortress y la de RimWorld; propio todo lo que sigue): en el cultivo real de hongos la primera señal de que la cama "prendió" son los **alfileres** (*pins*), cabecitas que asoman de golpe sobre la cama; antes, el micelio no se distingue. El **moho verde** (*Trichoderma*) compite con el hongo por la cama: los hongos salen **deformes, descoloridos y con manchas**, y rinden menos; entra con la cama mal hecha. La **mosquilla de los hongos** (esciáridos y fóridos) busca lo **tibio y húmedo**: la hembra pone en la cama, las larvas cavan los tallos y los hongos se vuelven **pardos y correosos**; los adultos se ven como moscas chicas oscuras sobre la cama. RimWorld marca cada planta enferma con una **burbuja amarilla** encima, que se lee de lejos (lo tomamos: un ícono por bancal), pero su "tiempo de crecimiento" confunde porque no cuenta el descanso ni las condiciones (lo evitamos: la tarjeta dice los días que faltan **al ritmo de hoy**). En Dwarf Fortress el aviso amarillo "falta barro" sale en casillas donde no importa y se aprende a ignorarlo (lo evitamos: ninguna línea de la tarjeta avisa algo que no cambia la cosecha).

#### 1. Cómo se lee un bancal a 384 px

- **Una casilla mide 16 px** en el acercamiento normal: entran unas 24 de ancho. Cada etapa se distingue por **altura y silueta**, no solo por color (cimiento 5; que lo lea también quien no distingue rojo y verde): sembrado, a ras (0 a 2 px); alfileres, 4 px; crece, 8 px; maduro, 12 a 14 px, la casilla llena y con un borde claro arriba. Lo pasado se **dobla**: la misma silueta caída hacia un lado y teñida de pardo.
- **La cama se ve entre los hongos** siempre (al menos un cuarto de la casilla queda a la vista), porque es donde aparecen el moho y la maleza. Cama fresca y cama gastada se separan por luz (la gastada, un cuarto más clara y gris) y por textura (la fresca con grumos, la gastada lisa y agrietada).
- **Un ícono por bancal, nunca por casilla.** Sobre la casilla del centro del bancal, un ícono de 9 × 9 en un círculo oscuro de 11 px: el de la **peste** si hay una (late despacio en señal, quieto si ya hizo daño), si no el de **lo que falta** cuando crece a menos del 75 %, si no nada. Fuera de la lente solo sale el de la peste; con la lente 🌱, los dos y el color del bancal. Alejado a la mitad, el bancal se ve como una mancha de su color con su ícono, sin etapas.
- **La peste en señal tiene que verse sin el ícono**: manchas blancas sobre la cama (moho) o puntos oscuros que se mueven (mosquilla) son cosas que ningún bancal sano tiene. Prueba: en una captura a 384 px sin lente, dos personas que no conocen el juego señalan el bancal enfermo.

#### 2. Etapas de cada cultivo del tramo 1

En la interfaz la segunda etapa de los hongos se llama **"alfileres"** (y "asoma" para los de superficie en el tramo 2), para que la palabra **"brote"** quede solo para la peste que ya hace daño.

| Cultivo | Sembrado | Alfileres | Crece | Maduro | Pasado (3 días sin cosechar) |
| --- | --- | --- | --- | --- | --- |
| Bollo de cueva | Cama oscura con 3 o 4 puntos crema | Cabecitas crema de 2 px, juntas en grupos | Cúpulas pardas claras de 5 px, 3 por casilla | Cúpulas gordas de 7 px, pardo cálido con borde claro, que se tocan | Cúpulas pardas oscuras, caídas, una abierta |
| Barba de roca | Hebras grises cortas sobre la cama | Pelusa gris clara | Hilos de 6 px que cuelgan de una mata | Mata espesa de hilos gris plata hasta el borde de abajo | Hilos secos y pajizos, enredados |
| Oreja de charca | Puntos traslúcidos junto al borde del agua | Laminitas de 3 px | Láminas en abanico, verdosas, semitransparentes | Abanico ancho con brillo húmedo (1 píxel claro que se mueve con la luz del agua) | Láminas arrugadas y opacas |
| Luz fría | Puntos azul oscuro | Cabecitas azules que brillan apenas | Cúpulas azules de 5 px con halo de 1 casilla | Cúpulas azul pálido con halo de 2 casillas (el brillo ya existe) | Halo apagado, cúpulas grises |
| Todos, cosechado | Cama con hoyitos donde estaban los hongos; si quedan cosechas de cama, oscura; si no, gris | — | — | — | — |

#### 3. Cama, maleza y semillero

| Qué | Cómo se ve | Cuándo cambia |
| --- | --- | --- |
| Cama fresca | Parda muy oscura, con grumos y alguna hoja; húmeda (1 brillo) | Al rehacerla; dura 4 cosechas |
| Cama gastada | Gris parda, lisa, con 2 grietas finas | Después de la cuarta cosecha |
| Sin cama | La piedra embarrada del huerto de hoy, sin grumos | Cama tirada por el moho o nunca hecha |
| Cama tirada | Un montoncito verde gris junto al bancal (objeto de casilla) por 2 días; después se lo llevan a la fosa de basura o desaparece | Al tirar una cama enmohecida |
| Maleza (6 días sin escardar) | 2 matitas verde claro de 4 px por cada 8 casillas, entre los hongos | Se quita al escardar |
| Mucha maleza (12 días) | Matitas en la mitad de las casillas, más altas que los hongos que crecen | Se quita al escardar (toma el doble) |
| Semillero | Un **cesto** en la despensa con la **marca del cultivo** (cúpula crema, hilos grises, abanico verde, cúpula azul) y tres llenados: vacío, la mitad, lleno ("lleno" = lo que pide resembrar todo una vez y media) | Al guardar semilla y al sembrar |

#### 4. Las pestes del tramo 1, etapa por etapa

| Peste | Riesgo alto (sin peste todavía) | Señal (al menos 1 día, sin daño) | Brote (daño) | Después |
| --- | --- | --- | --- | --- |
| **Moho** | Nada en el bancal: solo el "¿Por qué?" y la lente lo dicen ("Riesgo de moho: alto") | **Día 1:** 2 o 3 manchas blancas de 2 × 2 px sobre la cama, entre los hongos. **Día 2 en adelante** (si el ojo la vio antes): las manchas crecen a 3 × 3 y se juntan; el borde de una se pone verdoso. Ícono de moho que late | La cama se pone **verde** en manchas grandes; los hongos que crecían salen **deformes y pálidos** (silueta torcida, un tono más claro) y la etapa se congela: no da | El granjero tira la cama (montoncito verde gris) y queda "sin cama" hasta rehacerla |
| **Mosquilla** | Nada en el bancal | **Nubecita** de 3 a 5 puntos oscuros de 1 px sobre el bancal, que se mueven en 2 cuadros. De noche también se ve (los puntos son más oscuros que la galería sin luz porque llevan un píxel claro de ala) | Nube espesa de 8 a 10 puntos; los hongos maduros se vuelven **pardos y correosos** (tinte pardo como el de "pasado", pero de pie) | Al cosechar o sahumar se dispersa en 1 día |
| **Maleza** (no es peste) | — | — | — | Ver la tabla de arriba |

Con la luz fría cerca, la nube de la mosquilla **se corre hacia el halo azul** (los puntos se dibujan desplazados hacia el bancal de luz): la trampa de luz se ve antes de leerla.

#### 5. La tarjeta del bancal

Tres líneas y tres botones como mucho (regla de "Con el dedo"). La segunda línea es la que importa: va **sola, en el color de la lente** (verde, ámbar o rojo) y con el ícono de lo que falta delante.

- **Línea 1, qué es y cuándo:** "Bollo de cueva · crece · madura en ~3 días". Los días se cuentan **al ritmo de hoy** (si crece al 50 %, el doble): nunca se promete un día que no llegará. Etapas: "recién sembrado", "alfileres", "crece · madura en ~{d} días", "maduro: a cosechar", "se pasa: cosechar ya", "cosechado: falta sembrar", "sin sembrar: no hay semilla de {c}", "vacío" (descansa).
- **Línea 2, lo que falta (la ley del mínimo):**

  | Condición | Justa (75 %) | Mal (50 %) | Nada (0 %) |
  | --- | --- | --- | --- |
  | Agua | "Crece al 75 %: le falta un poco de agua" | "Crece al 50 %: le falta agua" | "No crece: no le llega agua" |
  | Luz | — | "Crece al 50 %: le sobra sol" | — |
  | Frío y calor (hongo en la superficie) | "Crece al 75 %: le hace frío" o "…le hace calor" | "Crece al 50 %: se hiela de noche" | "No crece: está helado" |
  | Cama | "Crece al 75 %: la cama está gastada" | — | "No crece: no tiene cama" |
  | Cuidado | "Crece al 75 %: tiene maleza" | "Crece al 50 %: la maleza lo tapa" | — |
  | Todo bien | "Crece al 100 %: no le falta nada" | | |

  Si **dos** condiciones empatan en la peor, se nombran las dos ("Crece al 75 %: cama gastada y maleza"), la que antes se arregla primero (cuidado, cama, agua, luz, frío). Nunca tres: el "¿Por qué?" tiene el resto. La oreja de charca dice su caso: "No crece: la charca bajó y quedó lejos".
- **Línea 3, quién y con qué:** "Lo cuida Orla (agricultura 4) · cama: 2 cosechas más". Sin cuidador: "Nadie lo cuida: faltan manos en el campo". Sin semilla: "Sin semilla de {c}: {n} junta esporas silvestres" (solo si de verdad alguien recolecta; si no, "Sin semilla de {c}: sale con la recolección"). Con un nombre largo, "agricultura" se acorta a "agri.".
- **Con peste, la línea 3 pasa a ser la de la peste** (el cuidador queda en el "¿Por qué?"):
  - Moho en señal: "Moho en señal: rehacer la cama antes de {d} días" (lo que se ve, las manchas blancas, ya está en el mapa; lo que pasa si no, "no dará nada", en el "¿Por qué?").
  - Mosquilla en señal: "Mosquilla en señal: cosechar antes de {d} días" ("¿Por qué?": "si no, perderá la mitad").
  - Atajada (un día): "Orla rehízo la cama a tiempo: no hubo moho" o "Orla cosechó antes: la mosquilla no comió".
  - Brote: "Moho: el bancal no da. Hay que tirar la cama" / "Mosquilla: se come la mitad de esta cosecha".
- **Botones del tramo 1:** **Cultivo ▾**, **Dejar vacío** (el descanso del tramo 1: sin siembra hasta que se vuelva a tocar) y **¿Por qué?**. No hay botón de "atajar": lo hacen solos y primero (regla 6); si nadie puede, el aviso lo dice.
- **Cultivo ▾** muestra cada cultivo con **cuánto crecería aquí**, en una línea: "Bollo de cueva · 100 % · 8 días · no guarda", "Barba de roca · 75 % (cama) · 14 días · guarda", "Oreja de charca · no crece: sin agua al lado". El que eligió la colonia lleva "(lo eligieron ellos)"; tocar otro lo **fija** y la línea dice "(lo fijaste tú)".

#### 6. "¿Por qué?"

Una lista corta, de arriba abajo, con un ícono por renglón y **la que manda resaltada**. Sin "Muescas de cuenta", en palabras; con ellas, con números.

- **Por qué crece así:** "Crece al 50 % porque lo peor que tiene es el agua." Renglones: "💧 Agua: mal. La charca más cerca está a 6 casillas; aquí la tierra da la mitad." · "☀ Luz: bien (bajo la roca)." · "❄ Frío y calor: bien (bajo la roca no cambia)." · "🟫 Cama: justa. Ya dio 4 cosechas." · "🌿 Cuidado: bien. Orla escardó ayer." Al pie, siempre: **"Arreglar otra cosa no lo hace crecer: manda la que falta."** Y lo que se puede hacer, solo con cosas que existen hoy: "Para el agua: mover el bancal junto a la charca o sembrar barba, que aguanta lo seco."
- **Por qué este riesgo de peste:** "Riesgo de moho: alto." Sube por (de mayor a menor): "la cama está gastada", "galería cerrada con agua al lado", "Ovo vino de un bancal con moho". Baja por: "nada todavía" o "la cama es nueva". Con números (Muescas): "alto (70)" y "+30", "+20", "+15". Mosquilla: "una hoguera a 2 casillas da calor", "hay comida pudriéndose en la despensa de al lado", "oreja de charca en el bancal".
- **Por qué se vio a tiempo:** "Orla lo vio hoy. Con agricultura 4 se ve 2 días antes del daño." Con agricultura 0–2: "Se ve 1 día antes; un granjero con más oficio lo vería antes." Así el ojo del granjero se entiende sin una tabla.
- **Por qué saltó:** "El moho pasó desde {b}: Ovo cuida los dos bancales" o "…está a 2 casillas". Nunca "mala suerte" sola: si el azar decidió entre dos bancales con el mismo riesgo, lo dice ("Los dos tenían el mismo riesgo; empezó en este").
- **Por qué se pasó:** "Maduró hace 3 días y nadie lo cosechó: Orla y Bruni estaban cavando." (las tareas reales de quienes tienen "Cultivar").

#### 7. Avisos de peste y de campo

Salen siempre en la barra (cimiento 16); pausan solo si el jugador lo eligió, y solo los tres de la regla. Uno por peste y grupo de bancales.

| Cuándo | Título (≤ 32) | Texto | Causa (≤ 120) |
| --- | --- | --- | --- |
| Moho en señal | "Moho en {b}" | "{n} vio manchas blancas en la cama. Si no se rehace, en {d} días el bancal no dará. {n} va a rehacerla." (si nadie está libre: "Nadie con «Cultivar» está libre: ¿sacar a alguien de la mina?") | "Cama gastada y galería cerrada con agua al lado" (las dos causas que más subieron) |
| Mosquilla en señal | "Mosquilla en {b}" | "Una nubecita de mosquitas sobre los hongos. Si no se cosecha antes, se perderá la mitad en {d} días. {n} va a cosechar antes." | "La hoguera de al lado da calor y hay comida pudriéndose cerca" |
| Brote (sin pausa) | "El moho ganó en {b}" | "La cama se puso verde y el bancal no da. Hay que tirarla y hacer otra: {n} ya va." | La misma causa más "nadie llegó a tiempo: {quién hacía qué}" |
| Salto (sin pausa) | "El moho pasó a {b}" | "Desde {b2}, por las manos de {n}, que cuida los dos." | — |
| Manos (Pendientes, sin pausa) | — | "Hay 40 casillas de huerto y 2 granjeros: quedan 10 sin cuidar" | — |
| Cama gastada (Pendientes) | — | "3 bancales con la cama gastada: sube el moho" | — |
| Comida que viene (Pendientes) | — | "Al invierno le faltan unos 120 de comida" (con Muescas) o "La comida no alcanza para el invierno" (sin ellas) | — |

#### 8. Las cartas

**Comer la semilla** (trascendental: nunca la decide nadie solo).
- Título: "¿Comer la semilla?"
- Texto: "Se acabó la comida. Quedan 60 de semilla de bollo: alcanza para 4 días. La próxima siembra será de la mitad." Sin Muescas: "Quedan unos cestos de semilla de bollo: alcanzan para unos días. La próxima siembra será más chica."
- Causa: "La despensa está vacía y 7 tienen hambre."
- Opciones (≤ 40): **"Comer la semilla"** · **"Comer solo la mitad"** · **"Guardarla"**.
- Resultados: "Comen la semilla. Esta estación se siembra la mitad de los bancales de bollo." · "Comen la mitad: alcanza para 2 días y se siembran tres de cada cuatro bancales." · "La semilla queda. El hambre sigue: {n} y {n2} salen a recolectar."
- Si hay semilla de varios cultivos, la carta propone primero **la que menos se va a echar de menos** (la del cultivo con menos bancales) y lo dice: "La de oreja: es la que menos se siembra".

**Abrir un bancal** (lo proponen con carta, regla 10).
- Título: "Un bancal nuevo"
- Texto: "{n} quiere abrir un bancal de barba junto a la charca: al invierno le faltan unos 120 de comida. La barba se seca y aguanta." Con "👁 Ver dónde" y el fantasma del bancal.
- Causa: "La despensa y los bancales dan para 40 de los 60 días de invierno."
- Opciones: **"Sí, ábrelo"** · **"En otro lado"** · **"No"**. Resultados: "{n} lo abre y lo siembra cuando haya semilla." · "Toca dónde: la barra dice si sirve." · "No lo vuelven a pedir en una estación; el invierno sigue corto."

**Cambiar el cultivo** (lo proponen con carta, regla 10; el bancal lleva una estación al 50 % por la misma causa).
- Título: "¿Otro cultivo en {b}?"
- Texto: "{b} crece a la mitad desde hace una estación: le falta agua. {n} propone sembrar barba, que aguanta lo seco y crecería al 75 %."
- Opciones: **"Sembrar barba"** · **"Seguir con bollo"**. Resultado de seguir: "Sigue el bollo. No lo vuelven a proponer hasta que cambie algo."

#### 9. Crónica, tradición y mito

Hechos de la crónica (≤ 100, se anotan con `sim.cronica?.record`; los marcados ★ son importantes y nunca se funden):

- ★ "{N} sembró el primer bancal de la colonia, que llamaron {nombre en la lengua}."
- ★ "{N} cosechó el primer bollo de {b}: comida salida de unas manos, no de la piedra."
- ★ "{N} guardó la primera semilla en un cesto. Esa noche nadie la tocó."
- ★ "{N} vio el moho antes que nadie y rehízo la cama: {b} se salvó."
- "El moho se llevó la cama de {b}; {N} la tiró y empezó otra."
- "La mosquilla se comió la mitad del bollo de {b}."
- "Nadie cosechó a tiempo en {b}: se pasó la mitad."
- ★ "El año {a} se comió la semilla del bollo. La siembra siguiente fue de la mitad."
- ★ "Con hambre, la colonia no tocó la semilla, y salió a buscar comida a la roca."
- "{N} llegó a agricultura 6: lo que siembra da la mitad más."
- "{N}, de {edad} años, escardó su primer bancal."

Para la tradición oral (relatos propios que se deforman al contarse; el primero es el hecho, los otros dos, cómo puede quedar):

- "Orla rehízo la cama y el moho no volvió." → "Orla le habló a la cama y el moho se fue." → "En la cama de Orla el moho no entra."
- "El año del hambre se comieron la semilla." → "El año que se comieron el año siguiente."

Mitos y dichos (la gramática de mitos de `cronica.ts` los puede tomar como semilla):

- "La roca da hongos a quien le devuelve lo podrido." (la cama hecha de lo que se pudre)
- "El moho blanco es la escarcha que dejan los que piden su parte; el verde, que ya la tomaron."
- "Las mosquitas son chispas del fogón que se olvidaron de apagarse." (la causa real: el calor de la hoguera cercana)
- "Quien come la semilla se come el año que viene."
- "La luz fría llama a los bichos para que dejen en paz a los demás hongos." (la trampa de luz, contada)

#### 10. Momentos de primera vez

Pasan por la cola de `vista.ts` (como mucho **uno por día**, sin pausa salvo que el jugador la pida). Si coinciden el mismo día, el orden es: peste vista a tiempo, primera cosecha, primera semilla guardada; lo demás espera al día siguiente.

| Momento | Tira (≤ 60) | Crónica | Brillo y sonido | Pista que abre (≤ 120) |
| --- | --- | --- | --- | --- |
| Primer bancal sembrado | "{n} siembra el primer bancal de la colonia" | El ★ del primer bancal | Brillo verde suave sobre el bancal un día; susurro de esporas | `pista_bancal`: "Cada bancal crece según lo que más le falta. Tócalo: la segunda línea dice qué es." |
| Primera cosecha | "{n} cosecha el primer bollo de la colonia" | El ★ de la primera cosecha | Brillo cálido de un día; chasquido de tallo | — |
| Primera semilla guardada | "{n} guarda la primera semilla en el cesto" | El ★ de la primera semilla | Brillo sobre el cesto del semillero; roce de cesto | `pista_semilla`: "Parte de cada cosecha va al semillero. Comerla lo decides tú: la colonia nunca lo hace sola." |
| Primera peste vista a tiempo | "{n} ve el moho a tiempo y rehace la cama" (o "…ve la mosquilla a tiempo y cosecha antes") | El ★ de la peste vista | Brillo sobre el bancal; zumbido corto que se apaga (mosquilla) o soplo (moho), nunca alarma | `pista_peste`: "Toda peste se ve antes del daño: manchas o nubecitas sobre el bancal. Tócalo y mira «¿Por qué?»." |

La **primera peste que gana** (si llega antes de la vista a tiempo) no tiene momento festivo: sale su aviso con causa y la `pista_peste`, para que la siguiente se vea a tiempo.

#### 11. Encargo de dibujos del tramo 1, por prioridad

Generados en `src/art/` (paleta de la colonia, 16 × 16 por casilla, íconos de 9 × 9), vistos en `art.html`. **P1:** sin esto no se cierra el tramo 1. **P2:** se cierra con su deuda registrada. **P3:** tramo 2 o después.

| Prioridad | Qué | Cantidad | Nota |
| --- | --- | --- | --- |
| P1 | Bollo de cueva: sembrado, alfileres, crece, maduro, pasado | 5 | Es el cultivo del arranque: lo primero que se dibuja |
| P1 | Cama fresca, cama gastada, sin cama (piedra embarrada) | 3 | Diferencia de luz de un cuarto entre fresca y gastada |
| P1 | Moho en señal (manchas blancas, 2 tamaños) y brote (cama verde, hongos deformes y pálidos) | 3 | Capa sobre el bancal |
| P1 | Mosquilla en señal (3–5 puntos, 2 cuadros) y brote (8–10 puntos, 2 cuadros) | 4 | Solo en bancales visibles, 16 a la vez como mucho |
| P1 | Maleza y mucha maleza | 2 | Matitas verde claro |
| P1 | Íconos 9 × 9: gota, sol, copo, cama gastada, maleza, moho, mosquilla, semilla | 8 | Círculo oscuro de 11 px detrás |
| P1 | Semillero: cesto con 3 llenados y la marca del bollo | 3 + 1 | Objeto de casilla en la despensa |
| P1 | Poses: sembrar (inclinado, la mano abre sobre la cama), escardar (agachado), cosechar (en cuclillas, cesto al lado) | 3 | Cargar la cama reusa "cargar" |
| P2 | Barba, oreja y luz fría: sus 5 etapas cada una | 15 | La luz fría reusa el halo de hoy |
| P2 | Marcas del semillero de barba, oreja y luz | 3 | |
| P2 | Cama tirada (montoncito verde gris); tinte pardo y correoso de la mosquilla | 2 | |
| P2 | Íconos de los 4 cultivos (para Cultivo ▾ y el almacén) | 4 | |
| P2 | Niño escardando (la pose de escardar a escala de niño) | 1 | |
| P2 | Sonidos: susurro de esporas, chasquido de tallo, roce de cesto, zumbido corto | 4 | `src/audio/` |
| P3 | La nube de mosquilla que se corre hacia la luz fría | 1 | Desplazar los puntos, sin cuadros nuevos |
| P3 | Hoyitos de lo cosechado; brillo húmedo de la oreja | 2 | |

#### 12. Lo que todavía no se ve de la 6f (lista para el cierre)

Al escribir estas fichas no había código de la 6f en el repositorio. *Estado al cierre de la fase 6 (`fase-6-vista.md` y decisión "Fase 6f, tramo 1"): hechas V6F-01 a V6F-14, 18 y 19 (la mosquilla en señal se lee poco sobre la cama oscura); quedan V6F-15 (carta de abrir un bancal), V6F-16 (poses del granjero, ❌ en el cierre: CIE6-15), V6F-17 ("Quedan N casillas sin cuidar"; hoy lo dice el almacén), V6F-20 (pistas) y V6F-21 (etapas propias de barba, oreja y luz), que pasan al tramo 2.* Al cerrar, el agente de vista marca cada fila con una captura a 384 px (Pixel 7) de una partida sin órdenes salvo los huertos, en el día 1, el 10 y el 30, y con una partida armada para cada peste. Una fila de tramo 1 sin hacer y sin justificación en `docs/decisiones.md` es P0 (cimiento 19).

| Id | Qué tiene que verse | Tramo | Cómo se comprueba | Estado |
| --- | --- | --- | --- | --- |
| V6F-01 | Las cinco etapas del bollo distintas por altura y silueta, sin lente | 1 | Capturas de los días 1, 3, 6, 8 y 11 de un bancal; también en escala de grises | Pendiente |
| V6F-02 | Cama fresca, gastada y sin cama distinguibles | 1 | Captura de tres bancales lado a lado | Pendiente |
| V6F-03 | Maleza a los 6 días y mucha maleza a los 12 sin escardar | 1 | Partida con "Cultivar" apagado | Pendiente |
| V6F-04 | Moho en señal visible sin lente al menos 1 día antes del daño, con su ícono que late | 1 | Partida armada con cama gastada y agua al lado; captura del día de la señal | Pendiente |
| V6F-05 | Mosquilla en señal (nubecita animada) al menos 1 día antes del daño, también de noche | 1 | Partida armada con hoguera a 2 casillas; capturas de día y de noche | Pendiente |
| V6F-06 | Brote de moho (cama verde, hongos deformes) y cama tirada | 1 | Misma partida sin granjeros | Pendiente |
| V6F-07 | Tarjeta del bancal: tres líneas de 52 letras o menos, la segunda en color con su ícono, botones de 44 px | 1 | Captura en 384 px; la prueba de contenido mide las líneas | Pendiente |
| V6F-08 | "Crece al N %: le falta…" nombra la condición que de verdad manda | 1 | Prueba: para cada bancal, la condición nombrada es la del mínimo | Pendiente |
| V6F-09 | Días que faltan contados al ritmo de hoy | 1 | Prueba: la cosecha llega el día dicho ±1 si nada cambia | Pendiente |
| V6F-10 | Cultivo ▾ con cuánto crecería cada cultivo aquí, y "lo fijaste tú" | 1 | Captura | Pendiente |
| V6F-11 | "¿Por qué?" del crecimiento, del riesgo, del ojo y del salto, sin causas falsas | 1 | Capturas; la prueba vuelve a evaluar cada causa | Pendiente |
| V6F-12 | Lente 🌱: color por bancal e ícono de lo que falta o de la peste | 1 | Captura con la lente | Pendiente |
| V6F-13 | Semillero en la despensa con su marca y su llenado; "Comida 340 · semilla: bollo 20" en el almacén | 1 | Captura de la despensa y del almacén, con y sin Muescas | Pendiente |
| V6F-14 | Carta de comer la semilla con sus tres opciones y su resultado verdadero | 1 | Partida armada sin comida | Pendiente |
| V6F-15 | Carta de abrir un bancal con fantasma y "Ver dónde" | 1 | Partida con invierno corto de comida | Pendiente |
| V6F-16 | Granjeros con poses de sembrar, escardar y cosechar; niño escardando | 1 (niño: P2) | Captura de un bancal en trabajo | Pendiente |
| V6F-17 | "Quedan N casillas sin cuidar" en Pendientes cuando faltan manos | 1 | Partida con 40 casillas y 2 granjeros | Pendiente |
| V6F-18 | Momentos de primer bancal, primera cosecha, primera semilla y primera peste vista a tiempo, nunca dos el mismo día | 1 | Partida nueva hasta el día 30; prueba de la cola | Pendiente |
| V6F-19 | Hechos ★ en la crónica (primer bancal, cosecha, semilla, peste vista, comer la semilla) | 1 | Lector de la crónica tras 30 días y tras la carta | Pendiente |
| V6F-20 | Pistas `pista_bancal`, `pista_semilla` y `pista_peste` | 1 | Capturas | Pendiente |
| V6F-21 | Barba, oreja y luz fría con sus etapas propias; la nube que se corre hacia la luz | 1 (P2 de dibujo) | Captura de un bancal de cada uno | Pendiente |
| V6F-22 | Mitos y dichos de los huertos en la tradición | Después | — | Deuda |
| V6F-23 | Superficie: grano, raíz y vaina; tierra con fuerza; helada; picoteo, roya, uña negra, raíz negra, ratas; espantajo, ceniza, rastrojo, espino | 2 | — | Deuda |
| V6F-24 | Saltona, "El año sin pájaros", "El rastrojo que se escapó", fuego en las manos, zanjas | 3 | — | Deuda |

## Comercio: lo que se da, se cambia y se vende

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Necesito que desarrollamos todo un sistema de elaboración de distintos tipos, aparte de herramientas de diferentes tipos y calidades según lo que arme, suerte y nivel de habilidad, necesitamos que si se aprende sobre barro, que eso desbloquee que alguien arme los recipientes por ejemplo y cosas asi. Esto es re complejo. Necesitamos investigarlo, y que se puedan vender cosas asi también. Será largo y quiero ser super ambicioso"*. Esta sección es **la parte del comercio y la venta**; la elaboración (objetos, materiales, calidades, talleres) la diseña otro agente en paralelo y aquí solo se dice **qué necesita de ella** el comercio. Decisión completa en `docs/decisiones.md` ("Comercio", 2026-12-18) y cimiento 22.

*Cimientos 22, 21, 20, 16 y 17. Estado (19 de diciembre de 2026): tramos 0 y 1 hechos (decisiones "Fase 7c, tramo 0" y "Fase 7c, tramo 1"); del tramo 2 están hechos las caravanas propias ("Los que van"), las rutas que se aprenden en el mapa del mundo, lo que vuelven contando, el precio de la estación, el cambio con las ciudades del pueblo y la deuda que se hereda (fichas 28 a 32; decisión "Fase 7c, tramo 2"). Quedan la junta, la vara partida, el comercio entre clanes (N2) y la dependencia.*

### La idea en una frase

**Comerciar es tratar con gente que recuerda, no abrir una tienda.** Cada intercambio es entre la colonia (por boca de una persona con nombre, **la voz del trato**) y alguien que también tiene nombre (un clan vecino, una ciudad propia, un mercader), que guarda **confianza, una cuenta de favores y agravios**, y por eso el comercio mueve la diplomacia y la guerra. Lo que se da **viaja de verdad** (caravanas que se ven llegar, rutas que se marcan en el mapa del mundo) y **conserva de dónde viene y quién lo hizo**: el cuchillo de obsidiana en la mano de un minero dice que lo trajo la caravana del año 12. El valor sale de **lo que la cosa es** (material, calidad, trabajo, autor) y de **quién la mira** (el gusto de su cultura, lo que falta en su tierra, la distancia), y todo precio se explica en una línea. **No hay regateo de toques**: la colonia arma una propuesta legible y el jugador acepta, pide otra o dice no. Y la manera de cambiar **avanza con lo que se sabe**: del regalo y el depósito mudo de la Piedra Viva a la vara partida y la junta del Asentamiento, el metal al peso del Bronce, la moneda del Hierro y la letra de cambio de los Gremios.

### Qué hay hoy en el código

*Desde la 7c tramo 0:* `src/core/comercio/` (bloque `comercio`) reemplaza la oferta fija por la **carta de trato** (Damos / Recibimos, barra, Aceptar / Otra propuesta / No por ahora; 2 toques), con "¿Por qué este precio?" por cláusulas (`valor.ts`: escasez, distancia, gusto, hartazgo), la voz del trato, la reserva mínima que calcula la colonia, lo que queda "para tratar", la lista Nunca por categoría, la cuenta de favores, el hartazgo (−15 % por lote, piso 25 %) y la piedra del trato con los forasteros que acampan. Los bienes pasan por `FuenteBienes` (hoy `AlmacenHoy`, siete categorías) para que la 6g ponga objetos sin cambiar la carta.

*Desde la 7c tramo 1:* las herramientas de la repisa y las vasijas de la 6g entran al trato **como piezas** (`FuenteBienes.piezas`, una línea por pieza; vasijas como octava categoría), con el precio por partes (`valor.ts`: trabajo de la forma, material, grado, desgaste, renombre del autor por sus hechos en la crónica, estilo nuestro para otra lengua o para la tradición alta, lo que el clan aprecia), cada parte una línea del "¿Por qué este precio?". Lo que traen de afuera entra como pieza ajena con su origen en la tarjeta de la pieza. Cada clan guarda en el bloque dos cosas que aprecia y de 0 a 2 tabúes (de sus valores y una suerte fija de su familia de lengua); un tabú sabido nunca entra en una propuesta y uno desconocido se rompe una vez (se van ofendidos). Agravios (hasta 4 por clan, con causa, año y peso que baja un cuarto por año) que suben lo que piden y, si pesan 45, cierran el trato; el depósito mudo con los clanes de otra lengua; el pedido de lo que se debe. Lo que sigue es lo que había antes del tramo 0, leído sin tocar (`src/core/world/index.ts`, `gen.ts`, `src/content/mundo.ts`):

- El mundo es de 40 × 56 celdas con unos **10 clanes** (`clanCount` = celdas / 220, entre 4 y 40) como **cohortes N2** (niños, adultos, ancianos), con valores de cultura, espíritu, lengua, belicosidad y capacidad. Se simulan una vez por estación.
- Cada clan tiene una **relación** de −100 a 100 que vuelve despacio a una base (cultura parecida y cercanía acercan; belicoso, −30) y un contador `trades`.
- **Visitas:** una por estación con 65 % de probabilidad (nunca en invierno ni en la primera estación), de un clan a 12 celdas o menos y con relación ≥ −30. El 65 % de las visitas son **comerciantes**: acampan 3 a 5 días y traen **una oferta fija** entre tres recursos (`food`, `stone`, `ore`), armada según lo que le falta a la colonia, en una carta de dos botones ("Que descansen y sigan" / "Cambiar X por Y"). Aceptar sube la relación 6; rechazar, 1. Los viajeros piden comida a cambio de noticias de otro clan.
- **No hay** objetos con valor, precios, calidad, gusto por cultura, escasez por región, caravanas que se vean, caravanas propias, deuda, agravios, rutas ni lugar del trato en el mapa. El almacén (`Stock`) son tres números.
- Ya están **pedidos en otras secciones**: el objeto caravana y el comercio interno por precios de escasez (7b), la moneda y los mercaderes por su cuenta (Hierro, fase 10), la ruta del estaño y sus crisis (`era3_estano`, `era4_sin_estano`, "El estaño que no llegó"), las vasijas y los lingotes como **bien de caravana** (fichas del Bronce), la semilla que se compra y la peste que viaja con ella (Huertos vivos), "Comprar leña dormida" (`era5_monte`).

### Qué funciona y qué frustra en otros juegos

Dwarf Fortress y RimWorld leídos en sus wikis (dwarffortresswiki.org y rimworldwiki.com, con curl). De los demás, Wikipedia solo trae la descripción general; sus wikis de jugadores (fandom, paradoxwikis) **no abren desde aquí** (el proxy los rechaza), así que lo de Patrician, Mount & Blade, Kenshi, Banished y Victoria 3 es la mecánica conocida y general, sin cifras.

| Juego | Qué hace | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Dwarf Fortress | Cada civilización amiga manda **una caravana por año**, en su estación; llega por el borde, camina al **depósito de comercio** y se queda 25 a 33 días. Hay que **acarrear a mano** lo que se vende al depósito y que vaya el **corredor** (un noble con la habilidad de **tasador**; sin él, los valores salen "inexactos"). El valor de un objeto es **base de su forma × material × calidad** (de ×1 a ×12 para "magistral", ×120 para un **artefacto**) **+ decoraciones**. El mercader tiene un **humor** de 0 a 100 que empieza en 50; cada contraoferta lo baja (10 × los regateos fallidos); la ganancia de este año decide **cuánto traen el próximo**. Un **enlace** de la capital pide qué se quiere y qué se ofrece (acuerdos de importación). Los elfos se ofenden si se les ofrece madera o productos animales y se van; repetido, **guerra**. Una caravana **"nunca vista otra vez"**, con muertos, con **bienes incautados**, **ofendida** o con **pérdida** enoja a su civilización y puede traer **asedio**. Lo hecho en casa se puede **regalar**; lo ajeno, no. Hay **prohibiciones de exportar** dictadas por nobles. Si la fortaleza parece corta de comida, ropa o leña, la caravana **trae más** sola | La caravana es una **visita física** que se ve y se puede perder; el valor tiene **partes que se entienden** (forma, material, calidad); la cultura del comprador **pesa de verdad** (el tabú élfico); la caravana **recuerda** lo que pasó (los cinco problemas) y eso lleva a la guerra; el tasador hace que **saber valorar sea una habilidad**; el acuerdo de lo que se pide | **Acarrear** al depósito y armar el trato **objeto por objeto** en un menú largo; el **regateo** como explotación (negocios chicos para subir el humor y después el grande); el valor **opaco** sin tasador; el comercio **rompe la economía** (tallar jarras de piedra compra la caravana entera); el tabú élfico se aprende **ofendiendo**; la riqueza llama asedios sin que se lea por qué |
| RimWorld | Comerciantes de paso, bases de facciones, naves en órbita. Se **compra al 140 %** y se **vende al 60 %** del valor de mercado, corregido por la **mejora de precio** que da la habilidad **Social** del que negocia. La **plata** es la moneda y cada comerciante tiene **plata limitada** (lo que pase de eso es regalo). Multiplicadores al vender: armas ×0,2, muebles ×0,7, esculturas ×1,1 (el juego empuja a **vender arte**). Las facciones tienen **buena voluntad** de −100 a 100 que vuelve a su rango natural (0,4 por día); los **regalos** suben 1 punto cada 40 a 160 de plata (cuanto más alta, más caro); **aliado** desde +75; pedir una caravana por radio cuesta 15 de buena voluntad. Las **caravanas propias** van por el mapa del mundo con días y comida a la vista; su velocidad baja con la carga | El precio depende de **quién negocia** (una persona, no un menú); los días, la comida y el riesgo del viaje se leen; la buena voluntad con regalos es simple; vender arte da una razón al taller | **Formar una caravana** es trámite (elegir cada cosa; puede tardar 8 horas de juego o más); la ventana de comercio es una **planilla** de cientos de filas; la plata vuelve todo un número; el **arte en serie** rompe la economía; la riqueza sube el tamaño de los asaltos sin que se vea la causa |
| Patrician (II y III) | Ciudades de la Hansa con producción propia; el **precio baja a medida que se vende** en una misma ciudad (curva de oferta) y sube donde falta; rutas automáticas de barcos; oficinas comerciales | La **curva**: vender mucho de lo mismo en un lugar paga cada vez menos, y eso obliga a buscar otro mercado | Planilla pura; las rutas automáticas hay que vigilarlas una por una |
| Anno (1404, 1800) | Las **necesidades** de la gente obligan a comerciar lo que la tierra no da (en 1404, especias y cuarzo solo del Oriente); rutas automáticas entre islas | El comercio nace de una **falta real** del lugar | Ya anotado en "Varias ciudades": 20 a 30 rutas que vigilar |
| Mount & Blade | Cada pueblo tiene precios según lo que produce; los señores mandan **caravanas** que se pueden asaltar, y asaltarlas cambia las relaciones y puede iniciar guerras; la habilidad de comercio mejora el precio | La caravana ajena **en el mapa** es un objetivo y una causa de guerra | Comprar barato y vender caro de pueblo en pueblo se vuelve rutina de menús |
| Kenshi | Los precios cambian por ciudad y facción; robar y vender lo robado; reputación con cada facción | Las facciones recuerdan | Se gana más saqueando que comerciando |
| Banished | Un **puesto de comercio** junto al agua; los mercaderes llegan en bote y traen lo que el pueblo no puede tener (semillas, ganado); se paga con bienes por su valor | La **semilla y el animal que vienen de afuera** son lo más valioso del trato | Cuando hay excedente, el puesto vuelve trivial la economía; los mercaderes llegan al azar |
| Victoria 3 | Mercados por bien con precio de oferta y demanda; rutas comerciales entre mercados | La economía **reacciona** (Eurogamer la elogió por eso) | Opaca y pesada: los jugadores leen gráficos para entender un precio |

**Lo que tomamos:** de Dwarf Fortress, la caravana física que llega y se puede perder, el valor por partes, la cultura que pesa, la memoria de la caravana y el tasador; de RimWorld, que el precio dependa de **quién negocia**, la buena voluntad con regalos y el viaje con días y comida; de Patrician, la **curva** (vender lo mismo cansa); de Anno y Banished, que lo valioso sea **lo que el lugar no da**; de Mount & Blade, la caravana como **causa de guerra**. **Lo que evitamos:** acarrear a mano, el menú objeto por objeto, el regateo por toques, el valor escondido, la riqueza que llama asaltos sin causa visible, el arte en serie que compra todo, la planilla de rutas y el tabú que solo se aprende ofendiendo.

**La historia real da la profundidad**, y casi todo es mecánica:

- **El trueque no fue el comienzo.** Ningún estudio etnográfico encontró una sociedad que viviera del trueque sin otra medida; entre conocidos se vivía de **regalos y deudas vagas** ("te debo una"), y el trueque exacto se hacía **con extraños** (Graeber, *Debt*; Humphrey). Las deudas son anteriores a la moneda acuñada (unos 600 a. C.), y los reyes de Sumer **perdonaban las deudas** cuando ahogaban a la gente. *En el juego:* con un clan de confianza se lleva una **cuenta de favores** borrosa que se perdona; con un extraño, el trato es exacto.
- **El regalo obliga.** En el *kula* de las islas Massim los collares rojos giran en un sentido y los brazaletes blancos en el otro, entre socios de toda la vida, y tenerlos un tiempo da prestigio (Malinowski; Mauss, *Ensayo sobre el don*). En el *potlatch* de la costa noroeste un jefe desafiaba a otro a dar o destruir más; si no devolvía de más, perdía la cara (Canadá lo prohibió de 1885 a 1951). *En el juego:* el regalo crea deuda y prestigio; un regalo demasiado grande es un desafío.
- **El trato mudo.** Pueblos sin lengua común dejaban sus bienes en un lugar, avisaban con tambor o fuego, se alejaban, y el otro dejaba lo suyo al lado; si convenía, se llevaban lo ajeno (oro por sal en África occidental). *En el juego:* el **depósito mudo** con un clan cuya lengua no se habla.
- **Rutas larguísimas antes de la rueda.** La obsidiana de Anatolia llegó al Néguev (Gilat) y la de Lípari a Sicilia y al Po, y cada volcán deja una huella química que dice de dónde vino cada lasca. El ámbar del Báltico ("el oro del norte") llegó a Micenas y al pectoral de Tutankamón. Las sendas de la sal unían a los que la tenían con los que no.
- **El estaño hizo el Bronce y la dependencia.** Europa tiene muy pocas fuentes de estaño. El barco de Uluburun (siglo XIV a. C.) llevaba 354 lingotes de cobre (unas 10 toneladas) y una tonelada de estaño: lo justo para 11 toneladas de bronce de 9 a 1; parte de ese estaño venía de Asia central.
- **El barrio de los forasteros.** En Kanesh (Kültepe, Anatolia) los mercaderes de Asiria vivieron siglos en un barrio propio, el *kārum*, sin pagar tributo mientras los bienes quedaran adentro; cambiaban **estaño y telas** por plata, y dejaron más de 22 000 tablillas de cartas y cuentas.
- **El metal al peso antes que la moneda.** El siclo fue primero un **peso** (unos 9,6 gramos); se pagaba con **plata cortada** (trozos de joyas y lingotes que se pesaban y se marcaban). Las conchas de cauri sirvieron de moneda porque eran durables y casi imposibles de falsificar. Cuando circula moneda buena y mala con el mismo valor, la buena se guarda y la mala corre (ley de Gresham).
- **La vara partida.** Una vara de avellano con muescas se partía a lo largo y cada parte guardaba su mitad: las muescas tenían que calzar. Inglaterra llevó así las cuentas del Tesoro hasta 1826, y quemar las varas viejas en 1834 incendió el Parlamento.
- **Ferias, letras y gremios.** Las seis ferias de Champaña (siglos XII y XIII) giraban por el año en cruces de caminos, con una **ley de mercaderes** propia y pagos a crédito. La Hansa tuvo **casas propias** en tierra ajena (Londres, Brujas, Bergen, Nóvgorod). Las letras de cambio y de crédito hacían viajar la promesa en vez de la plata.
- **Peajes con trampa.** Dinamarca cobró el paso del Sund desde 1429; en 1567 lo cambió por un 1 a 2 % del valor **declarado** de la carga, y para que nadie declarara de menos se reservó **el derecho de comprar la carga a ese valor**. El derecho de **escala** obligaba a descargar y ofrecer la mercancía unos tres días en ciertos puertos. Los caravasares se levantaban **a un día de camino** uno de otro (30 a 40 km).

### Las reglas

1. **El trato es entre gente.** Toda transacción tiene dos partes con nombre: la colonia, por boca de **la voz del trato** (quien tenga más **Trato social** entre los que el jugador no excluyó; en la Piedra Viva, el mayor del consejo si nadie sabe tratar), y la otra parte (un clan, una caravana, una ciudad propia, un mercader). La voz del trato decide cuán buena es la propuesta, cuánto ve de lo que vale cada cosa y si nota un tabú o una trampa. **Su habilidad hace el regateo; el jugador no regatea.** Cada trato le enseña Trato social, como en DF.

2. **Por clan, tres números a la vista (y ninguno más):**
   - **Confianza** (−100 a 100, la `relation` de hoy). Vuelve despacio a su base, como ahora. Sube con tratos cumplidos, regalos, ayuda en una hambruna, parientes y mudanzas; baja con agravios.
   - **Cuenta de favores** (lo dado menos lo recibido, en la medida de valor de la regla 4). **Con confianza alta la cuenta es borrosa y se perdona**: se muestra en palabras ("nos deben un favor grande") y se acerca a cero un poco cada estación ("entre amigos no se lleva la cuenta"). **Con confianza baja es exacta y no se perdona.** Con "Muescas de cuenta" o la vara partida, la colonia ve el número. Si el clan nos debe, ayuda cuando se le pide (comida en la hambruna, gente, un aviso de peligro); si le debemos más de lo que su confianza tolera durante una estación, **pide** (una carta: "Los Peñahonda recuerdan el grano del invierno del año 8 y piden 20 de vuelta"). Negarse da un agravio.
   - **Agravios** (hasta 4 vivos por clan, cada uno con causa, año y peso que baja con los años): un comerciante que murió en nuestra ladera, grano con uña negra que les vendimos, un tabú roto, una vara que no pagamos, ayuda negada en su hambruna, armas vendidas a su enemigo, una caravana suya asaltada o un peaje que les cobramos de más. Se leen en la ficha del clan con su frase. **La guerra de la fase 9 necesita agravios**, no solo confianza baja: un clan va a la guerra por algo que se puede leer.

3. **Lo que se da y se cambia, por categorías.** El comercio no recorre objetos uno por uno: trabaja con **categorías comerciales** (unas 16: comida guardable, comida fresca, sal, piedra de filo, piedra de obra, mena, metal, leña y carbón, pieles y cuero, cuerda y tejido, vasijas, herramientas, armas, adornos y obras, semilla, animales) y con el **resumen del almacén** que da la elaboración (cuántos, valor sumado, mejor calidad, por categoría). Solo al armar una propuesta toma objetos concretos (como mucho 8 por lado). La gente **no se vende ni se compra**: las mudanzas, los migrantes y los casamientos entre clanes son tratos de confianza, nunca mercancía.

4. **El valor: lo que la cosa es por quien la mira.** En enteros, con una medida sin nombre hasta que haya balanza o moneda:
   - **Lo que es** (lo da la elaboración): **trabajo** que lleva (las horas de oficio: un hacha pulida vale más que una lasca), por **material** (obsidiana, sílex y cobre valen más que la piedra de la ladera; lo raro del mundo, más), por **calidad** (con los tramos que defina la elaboración, de menor a mayor: tosco ×0,6, común ×1, bueno ×1,5, fino ×2,5, de maestro ×4; si son otros, se ordenan igual). Una **obra con nombre** o con autor de epíteto suma **renombre** (×2 a ×8 según la fama del autor en la crónica). Nada llega al ×120 del artefacto de DF: una reliquia no tiene precio porque **no se vende** (regla 8).
   - **Quién la mira** (lo pone el comercio): el **gusto de su cultura** (de 50 a 200 %: un clan que admira la artesanía paga más la calidad; uno de tradición alta paga más lo de su propio estilo y menos lo nuevo; uno de fe alta, lo ritual; uno que ama lo que crece desdeña lo que mata; y cada estilo ajeno vale más lejos de donde nació), la **escasez de su tierra** (de 50 a 300 %: lo que su bioma y su geología no dan), la **distancia** (lo que viene de lejos carga el viaje) y el **hartazgo** (regla 5).
   - **El precio se explica en una línea por parte**, con palabras antes de las muescas y números después: "Vasija de barro, buena, de Hilda: 6 · Los Peñahonda admiran la buena hechura (+30 %) · En su tierra no hay arcilla (×1,5) · Ya les vendimos tres esta estación (−30 %) = 10". Esto es **"¿Por qué este precio?"**, y cada cláusula se vuelve a evaluar en las pruebas contra el estado (nunca miente, como los sucesos raros).

5. **El comercio nunca rompe la economía.** Cinco frenos, todos visibles:
   - **Hartazgo (la curva de Patrician):** cada lote de una categoría vendido a un clan en una estación baja su precio un 15 % para ese clan (con un piso del 25 %); se recupera un lote cada 10 días. Tallar cien jarras no compra el mundo: compra jarras baratas en Peñahonda y obliga a buscar otro comprador.
   - **Bolsa del clan:** cada clan paga con **lo que su gente produce** (sus cohortes N2 y su región) y lo que trae una caravana cabe en sus **cargas** (persona 1, hozador 4, narria 4, carro 8, como en la ficha de la rueda). Un clan de 40 en la tundra no tiene sal para dar ni grano de sobra en invierno.
   - **El viaje cuesta:** días y comida para los que van y riesgo por celda (7b).
   - **La comida no vuelve a salir gratis (ECON-01):** los clanes tienen comida según su estación y su gente, y en sus años malos **vienen a comprar** comida (oportunidad y decisión moral). La prueba de la fase mide que el comercio no saque a la comida de la banda de 10 a 60 días por cabeza al final del otoño.
   - **Codicia con causa:** un clan belicoso no se entera de "la riqueza de la colonia" (el número escondido de RimWorld), sino de **lo que vio**: lo que le vendimos, lo que mostramos en la junta, lo que contaron sus viajeros. La carta lo dice: "Los Durnak vieron nuestros lingotes en la junta y afilan hachas" (aviso antes, cimiento 16).

6. **Oferta y demanda por región, en pocos números.** Cada clan (y cada ciudad propia, 7b) tiene por categoría un **tiene** y un **le falta** (0 a 3), que salen de su bioma, su geología, su población y la estación, y se actualizan una vez por estación con su simulación N2. Los clanes también **comercian entre ellos** (flujos N2: la sal de la costa sube por el río aunque la colonia no esté), y eso mueve sus escaseces y deja rutas tenues en el mapa del mundo. La pantalla lo dice en una frase: "En Peñahonda falta sal: la pagan el triple".

7. **Gusto y tabúes que se aprenden sin castigo injusto.** Cada clan tiene **un estilo** (el de su cultura, que la elaboración pone en los objetos), **dos cosas que aprecia** y de **0 a 2 tabúes** generados de su espíritu y sus valores ("el hueso es de los muertos", "lo que sale del fuego hondo no se toca", "la semilla no se vende"). Un tabú **conocido** nunca entra en una propuesta. Uno **desconocido** puede romperse **una vez**: la carta lo explica ("Los Ulvar se fueron ofendidos: para ellos el hueso es de los muertos"), queda un agravio leve y desde ahí se sabe. Se pueden conocer antes por los viajeros (noticias), por un migrante de ese clan o por una voz del trato hábil (Trato social 5 o más: "Orla cree que a los Ulvar no les gusta el hueso").

8. **Lo que hace la colonia sola y lo que decide el jugador.** Con el ajuste "¿Cuánto hacen solos?" de la 6a.

   | Lo hacen solos siempre | Lo proponen con carta | Lo decide el jugador |
   | --- | --- | --- |
   | Calcular la **reserva mínima** por categoría (comida: lo que pide el invierno según Huertos vivos más la semilla; herramientas: una por trabajador más una de repuesto; materiales: lo que piden las obras en curso) y **apartar** lo que sobra como **"para tratar"**; llevar al puesto lo apartado cuando llega una caravana (sin acarreo ordenado); el **regalo de bienvenida** chico, según la costumbre; devolver lo que se debe cuando sobra; los tratos de rutina dentro del **mandato** si el ajuste es "mucho" | Un trato grande o que baja una reserva ("Orla propone dar 40 de grano a los Peñahonda por sal para el invierno: la reserva baja a 32 días"); pagar una deuda que duele; abrir una ruta nueva; un regalo grande para arreglar un agravio | **Qué nunca se da** (la lista **Nunca**: ya vienen las reliquias, las obras con nombre, **la última semilla de cada cepa**, lo que heredó alguien de un muerto y las herramientas del último portador de un saber; el jugador suma o quita); **con quién no se trata** (cerrar el trato con un clan); mandar **caravanas propias** y su mandato; aceptar o dar crédito; peajes; **la guerra y la paz** |

   El **mandato** de una voz del trato tiene tres tonos: **lo justo** (parejo), **hacer amigos** (da un poco más: sube la confianza y la cuenta a favor) y **sacar ventaja** (pide más: a veces gana, a veces deja un agravio leve si el otro lo nota). Sale en la ficha de la voz y en la carta.

9. **Se ve (cimiento 19).** El lugar del trato existe en el mapa local y cambia con las eras (la piedra del trato, el puesto, el patio de los forasteros, el mercado); los forasteros llegan por el borde con sus animales y sus fardos, **acampan** (tiendas con el color de su cultura) y **tienden sus mantas** con lo que traen (sprites de las categorías); los cargadores de la colonia llevan lo apartado. Después, **lo ajeno se queda en las manos**: cada objeto comprado guarda su **origen** (clan o ciudad, año, autor si se sabe, estilo), se dibuja con el estilo de su cultura y la ficha lo dice ("cuchillo de obsidiana, hecho en Peñahonda por Ulda; lo trajo la caravana del año 12"). En el mapa del mundo, las **rutas** se dibujan con su uso (senda, camino, calzada) y las caravanas se ven andar con sus días.

10. **Tiene historia (cimientos 15 y 19).** El primer trato con cada clan, el primer regalo grande, la primera ruta, la primera moneda, una caravana perdida, un agravio que llevó a la guerra y **el viaje de un objeto** (vendido, revendido, vuelto a ver) quedan en la crónica. Con muchos tratos, **palabras de la lengua del clan entran en la nuestra** (préstamos: el módulo `idioma` ya tiene familias emparentadas), y la crónica lo anota ("Desde los años de la sal decimos *saukra* por 'trato hecho', como los Peñahonda").

### Del regalo a la letra: cómo se cambia en cada era

| Era | Cómo se cambia | Dónde | Qué ve la pantalla | Qué lo abre |
| --- | --- | --- | --- | --- |
| 1 · Piedra Viva | **Regalo** y **cuenta de favores** con los conocidos; **depósito mudo** con los que no hablan nuestra lengua; trueque exacto con extraños | **La piedra del trato** en la ladera | Palabras: "parejo", "nos deben un favor" | "Mano abierta" (lo sabe la expedición) |
| 2 · Asentamiento | **Vara partida** (crédito con muescas); **la junta** de clanes una vez al año; **caravanas propias** ("Los que van"); la primera ruta en el mapa | **El puesto** (toldo y mantas) | Muescas: números exactos de la cuenta | "Vara partida", "La junta", "Los que van" |
| 3 · Bronce y Runas | **Metal al peso** con balanza; la **ruta del estaño**; **el patio de los forasteros** (un barrio para mercaderes de afuera); deudas en tablillas; tributo (7b) | **El patio** con corral y depósito | Pesos de cobre: "vale 3 pesos" | "Piedra que pesa", "El patio de los forasteros", "Deuda en barro" |
| 4 · Hierro y Reinos | **Moneda** con la marca de la colonia; **mercaderes por su cuenta** (7b); **peaje** con lo declarado; moneda liviana | **El mercado** con puestos; el puesto de peaje en un puente o un túnel | La moneda con su nombre en nuestra lengua | "Disco con marca", "Lo que se declara" |
| 5 · Gremios | **Gremio mercante** (facción); **letra de cambio** (viaja la promesa, no el metal); **casa de tratos** en tierra ajena; la **gran feria** que gira entre las ciudades propias | La casa del gremio; la feria | Cuentas por ciudad y por casa | "Los del camino largo", "Palabra que paga", "Casa de tratos" |
| 6 · Pólvora e Imprenta (breve) | Precios impresos que corren más rápido que los mercaderes; compañías | La imprenta y la hoja en la pared | Precios de otras ciudades con su fecha | "Hoja de precios" |
| 7 · Vapor y después (breve) | El tren y el telégrafo acortan rutas y noticias; los precios se igualan entre ciudades unidas | La estación | Precios del día | Fase 11 |

Lo viejo no desaparece: el regalo sigue entre amigos cuando hay moneda; la vara partida sigue en las aldeas que no la tienen; el depósito mudo vuelve con cada clan nuevo cuya lengua no se habla.

### Caravanas que llegan

- **Cuándo y quién:** como hoy (una visita por estación posible, nunca en invierno), pero la probabilidad sube con la **confianza**, la **cuenta a favor** del clan (quiere cobrar) y lo que el clan **necesita** (en sus años malos vienen a comprar comida), y baja con agravios, guerra cerca y rutas cortadas. Desde la vara partida, un clan con trato puede **prometer volver** ("volveremos en otoño con sal") y la promesa se ve en Pendientes.
- **Cómo llegan:** se ven entrar por el borde del mapa local con sus cargas (personas con fardos en la Piedra Viva; hozadores y narrias en el Asentamiento; carros desde el Bronce), caminan al lugar del trato y acampan 3 a 6 días. Son **forasteros**, no colonos: agentes livianos sin necesidades ni trabajo, que solo caminan, se paran junto a su manta y se van (como mucho 6 a la vez).
- **La carta de trato** sale cuando la voz del trato llega al puesto (ver "Con el dedo"). Si el jugador no la abre, la voz hace el trato de rutina según el mandato y el ajuste de autonomía, o no hace nada; nunca baja una reserva sin carta.
- **Lo que traen además:** noticias (con retraso y a veces deformadas), un pedido ("buscamos vasijas grandes"), a veces una persona que quiere quedarse, a veces una peste (Huertos vivos, Salud) o un tabú que no conocíamos.
- **Si algo sale mal**, la caravana lo cuenta en su clan, como en DF: **no volvió** (muertos, asalto), **sufrió** (un herido), **la robamos**, **la ofendimos** (tabú), **perdió** (se fue con menos de lo que trajo). Cada caso es un agravio con su peso.

### Caravanas propias

- **"Los que van"** (Asentamiento): el jugador toca un clan en el mapa del mundo y **"Ir a tratar"**. La colonia propone la carga (lo apartado que más vale **allá**, según lo que se sabe de su gusto y su escasez), la gente (la voz del trato, cargadores y, si hay peligro, guardias) y el mandato. Un toque para salir. Es el **mismo objeto caravana de la 7b**: días por celda, comida, riesgo de las celdas que cruza.
- **Allá** tratan solos con el mandato y vuelven con lo que consiguieron, noticias, a veces una pareja o un aprendiz, y **exposición** para el saber (ver un lingote de estaño adelanta "Cobre casado", como ya dice la ficha del Bronce). La carta de vuelta cuenta el trato y su "¿Por qué?".
- **Mientras viajan**, en la ciudad se nota su ausencia (sus camas vacías, su oficio sin hacer) y en el mapa del mundo se ven andar.
- Propuesta para la 7b: **"Marcha larga" pide "Los que van"**, porque en la historia primero se va a tratar y después a fundar (Kanesh fue un barrio de mercaderes antes que cualquier colonia).

### Relaciones: cómo el comercio cambia la diplomacia y la guerra

- **Dependencia:** si un clan recibe de la colonia más de la mitad de algo que le falta (la sal, las vasijas, el cobre), **cuida la ruta** (avisa de peligros, no se alía con nuestros enemigos) y le cuesta ir a la guerra. Si la colonia depende de un clan (el estaño), ese clan puede **cerrar el paso** como presión ("Los Ulvar no traerán estaño hasta que nos devuelvan la vara"): un embargo que se lee y que tiene salida.
- **La guerra con causa (fase 9):** las ganas de guerra de un clan hacia la colonia salen de sus **agravios**, su **codicia** (lo que vio), su belicosidad y su **dependencia** (que resta). Ninguna guerra llega sin que se haya visto subir: la ficha del clan muestra la cara (contenta, seria, enojada) y la carta "Los Durnak se arman" dice las tres causas más grandes.
- **El comercio en la guerra:** asaltar una caravana ajena (decisión del jugador, con su agravio grave), cortar una ruta, cobrar un peaje de guerra, vender armas a un bando (agravio para el otro), y la **paz que se compra**: un regalo grande o el perdón de una deuda pueden cerrar una guerra (fase 9).
- **Alianzas de trato:** dos clanes que comercian mucho con la colonia y entre sí forman un **círculo** (como el kula): regalos que giran, ayuda mutua, una junta compartida. Un clan del círculo atacado pide ayuda.

### Comercio entre las ciudades propias (7b)

- Antes de la moneda, lo que se mueve es por orden (envíos y tributo de la 7b). El comercio suma la **cuenta entre ciudades**: cuánto dio y cuánto recibió cada ciudad, en la misma medida de valor. Una ciudad que da mucho más de lo que recibe pierde apego **con la causa a la vista** ("Hondaroca dio 300 y recibió 40 en dos años").
- Las ciudades se **especializan solas** por lo que su lugar da (la ciudad de la sal, la del cobre), y la carta "Hondaroca pide" puede pedir **un trato** ("que nos compren la sal a precio justo").
- Con la moneda, los **mercaderes por su cuenta** de la 7b usan estos mismos precios de escasez. Con la letra de cambio (Gremios), el valor viaja sin caravana y baja el riesgo; con la gran feria, las ciudades propias se turnan para recibir a los clanes del mundo.

### Rutas que se ven en el mapa del mundo

- Una **ruta** nace con el primer trato que viaja entre dos lugares: un camino de celdas calculado una vez (A* sobre las 40 × 56 celdas, por el terreno de siempre), con un contador de **uso**, un **riesgo** (fieras, clanes belicosos, frío, crecidas) y un **estado** (abierta, peligrosa, cortada con su causa).
- Se dibuja según el uso: **senda** (punteada), **camino** (línea), y desde el Bronce y el Hierro, **camino de carro** y **calzada** si se construyen (la mitad de días, como ya dice la 7b). Las rutas de los clanes entre sí se ven tenues.
- Una ruta **cortada** se ve con su causa (una gota en la crecida, una hacha si hay guerra, un copo en la nevada) y la carta dice qué se deja de recibir.
- **Lugares de paso** (desde el Bronce): una **posada de camino** a un día de marcha de otra baja el riesgo y la comida del viaje, como los caravasares.

### Sucesos raros del comercio (6d)

Piezas para el motor de la 6d (detonante con exposición × lugar × persona × objeto × desenlace), con su grado de rareza:

| Suceso | Grado | Detonante (exposición) | Desenlace y lo que deja | Real |
| --- | --- | --- | --- | --- |
| **El que no hablaba** | Poco común | Primer contacto con un clan de otra familia de lengua | Depósito mudo: bienes dejados en la piedra del trato; el jugador deja algo o no; nace el trato o una desconfianza | El trato mudo del oro y la sal |
| **La vasija que volvió** | Raro | Un objeto con autor vendido hace más de 10 años, y tratos con un clan lejano | Vuelve en otra caravana, gastado; la crónica cuenta su viaje; comprarlo de vuelta lo vuelve reliquia | La procedencia de la obsidiana |
| **Sal con arena** | Raro | Trato con un clan de confianza baja y voz del trato de poca habilidad | La carga venía adulterada; una voz hábil lo ve antes; si no, agravio nuestro hacia ellos | Fraudes de peso y medida |
| **La caravana que trajo la tos** | Raro | Muchas visitas y gente apiñada en el puesto | Enfermedad con causa; desde ahí, la colonia puede pedir que acampen lejos | Las pestes que viajan con el comercio |
| **Semilla con huésped** | Poco común | Semilla comprada sin cuarentena (Huertos vivos, Hierro) | La peste aparece en el bancal nuevo con su señal; queda el saber de la cuarentena | Plagas de semilla importada |
| **El mercader que se quedó** | Poco común | Un forastero acampado varias veces, una persona soltera y sociable | Se casa y se queda: trae su lengua, su estilo y su saber | Los mercaderes asirios que se casaban en Kanesh |
| **Feria bajo la nieve** | Raro | Junta tardía y helada temprana | Los forasteros invernan en la colonia: comen de nuestro granero; si se les cuida, deuda de hospitalidad enorme | — |
| **La vara quemada** | Rarísimo | Varas o tablillas de deuda guardadas junto a un fuego | Se pierde la cuenta: cada clan dice cuánto se le debía; hay que creerles o pelear | El incendio del Parlamento, 1834 |
| **Un regalo demasiado grande** | Raro | Clan de prestigio y orgullo alto con mucha cuenta a favor | Nos regala de más: hay que devolver más o perder la cara (confianza y prestigio) | El potlatch |
| **El peaje mentiroso** | Poco común (Hierro) | Peaje propio y mercaderes de confianza baja | Declaran de menos; el jugador puede comprar la carga a lo declarado | El Sund, 1567 |
| **Moneda liviana** | Raro (Hierro) | Moneda propia con poca ley o una ciudad que acuña aparte | La moneda buena se esconde; los precios suben; hay que reacuñar o castigar | Gresham |
| **El año de la sal cara** | Raro (Gremios) | Una ruta de la sal cortada y un acaparador en el gremio | Precios que se disparan, ley contra el acaparamiento o motín | Acaparamientos medievales |
| **La mula que sabía el camino** | Poco común | Caravana propia perdida en la niebla o la nieve | Solo vuelve el animal de carga, con parte de la carga; un relato | — |
| **Ámbar con un bicho adentro** | Raro, hallazgo | Ámbar en el mundo o en la geología, y tratos con quien lo tiene | Un objeto famoso que todos quieren; quien lo tenga gana prestigio; puede viajar de mano en mano | El ámbar báltico |

### Con el dedo

- **La carta de trato** (cabe en 384 px, sin desplazar):
  - Arriba: el clan con su cara (contenta, seria, enojada) y la **voz del trato** con su retrato y su mandato ("Orla trata: lo justo").
  - Dos columnas de hasta 4 líneas: **Damos** y **Recibimos**, cada línea con ícono, nombre, marca de calidad y cuánto ("2 vasijas buenas", "1 lingote de estaño").
  - Una **barra de balance** con tres marcas: "a su favor", "parejo", "a nuestro favor", y una línea de lo que cambia ("La confianza sube un poco · nos quedan 32 días de comida").
  - Tres botones de 44 px: **Aceptar**, **Otra propuesta** (rota entre 3 armadas de antemano: "más comida", "más herramientas", "hacer amigos") y **No por ahora**. Un cuarto, **Insistir**, una vez por visita: la voz prueba sacar algo más; la carta dice el riesgo en palabras ("Orla cree que puede sacar algo; los Peñahonda están serios").
  - Tocar una línea abre **"¿Por qué este precio?"** con sus cláusulas (regla 4). Mantener apretada una línea la **saca** y la propuesta se rearma sola; nunca hay deslizadores de cantidad.
- **El almacén** suma una columna: "Comida 340 · semilla 60 · **para tratar 80**". Tocar "para tratar" muestra las reservas mínimas y la lista **Nunca** (con un candado en cada cosa).
- **La ficha de un clan** (desde el mapa del mundo o la carta): confianza con su cara, la cuenta de favores (palabras o número según el saber), los agravios con su frase, lo que aprecian, sus tabúes conocidos, lo que les falta y la ruta. Botones: **Ir a tratar**, **Regalar**, **Cerrar el trato** (embargo).
- **El mapa del mundo** muestra las rutas por uso, las caravanas con sus días y las cortadas con su causa.
- **La ficha de un objeto** dice su origen y su viaje ("Hecho en Peñahonda por Ulda, año 9 · vino con la caravana del año 12").
- **Avisos que pausan** (si el jugador lo eligió): solo tres: llega una caravana con algo que falta, un clan pide lo que se le debe, y "se arman" (ganas de guerra en su tramo alto).

### Lo que el comercio necesita de la elaboración

El contrato, para que la otra sección lo tome o lo cambie de nombre:

1. **Por objeto o lote:** forma (tipo), **categoría comercial** (la lista de la regla 3), **material**, **calidad** (tramo ordenado), **autor** (`PersonId` o −1) y si tiene **nombre propio** u obra de arrebato, **estilo** (id de cultura: 0 la colonia, `clan.id + 1` los clanes, como la lengua), **origen** (dónde se hizo: ciudad propia o clan) y **año**, **trabajo** (horas de oficio que lleva, para el valor base), **cargas** (cuánto pesa para una caravana) y **estado** (desgaste).
2. **Un resumen por categoría en el almacén** (cuántos, valor sumado, mejor calidad), que se actualiza al crear, gastar o mover un objeto, para no recorrer objetos.
3. **Lo ajeno sirve de insumo:** un lingote de estaño, una piel, una cuerda o un cuchillo comprados entran a los talleres como los propios, y **ver un estilo ajeno** puede ser exposición para que un artesano lo aprenda (chispa: "Ulda copió la boca ancha de las vasijas de los Peñahonda").
4. **Las marcas "Nunca"** (reliquia, obra con nombre, heredado, última semilla) viven en el objeto, para que ningún sistema lo dé por error.

### Descubrimientos como datos

Se agregan **al final** de `src/content/saber.ts`. Las métricas con † no existen y las agrega la fase que los implemente. Todos en el dominio **instituciones** salvo "Los que van" (transporte).

| # | id | Nombre | Era | Requiere | Condición (`when`) | Quién (oficio, nivel, rasgo; exposición) | Costo | Claves (`unlocks`) | Se enseña |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | `mano_abierta` | Mano abierta | piedra_viva | `relato` | — (lo sabe la expedición; una partida vieja lo recibe sabido) | — | — | `regalo`, `piedra_trato` | común |
| C2 | `vara_partida` | Vara partida | asentamiento | `muescas` | `tratos>=3` † | trato social 3, ordenado; una cuenta de favores que no cierra | 16 | `vara`, `credito` | oficio |
| C3 | `junta` | La junta de los clanes | asentamiento | `mano_abierta`, `consejo` | `clanes_con_trato>=2` † | trato social 4, sociable; dos caravanas de clanes distintos el mismo año | 22 | `junta` | común |
| C4 | `los_que_van` | Los que van | asentamiento | `narria`, `corral` | `tratos>=5` † | trato social 3 o un viajero curioso; oír de un clan lejano que tiene lo que falta | 20 | `caravana_propia` | oficio |
| C5 | `balanza` | Piedra que pesa | bronce_runas | `muescas`, `cobre_frio` | `lingotes>=10` † | trato social 5 o artesanía 5, ordenado; dos lingotes que parecían iguales y no lo eran | 26 | `balanza`, `metal_peso` | oficio |
| C6 | `patio_forasteros` | El patio de los forasteros | bronce_runas | `junta`, `runas` | `visitas_año>=4` † | trato social 6; forasteros que acampan cada estación | 30 | `patio` | común |
| C7 | `deuda_barro` | Deuda en barro | bronce_runas | `vara_partida`, `tablillas` | — | trato social 5, ordenado; una vara perdida | 20 | `tablilla_deuda` | oficio |
| C8 | `moneda` | Disco con marca | hierro_reinos | `balanza`, `runas`, `fundicion` | `tratos_metal>=20` † | trato social 7 o artesanía 7, ordenado; cortar plata para pagar | 40 | `moneda`, `ceca` | taller; **clave de era** |
| C9 | `peaje` | Lo que se declara | hierro_reinos | `moneda` | `ruta_propia_con_paso>=1` † (puente o túnel) | trato social 6, respeta la ley | 24 | `peaje` | común |
| C10 | `gremio_mercante` | Los del camino largo | gremios | `moneda`, `los_que_van` | `mercaderes>=6` † | trato social 8, ambicioso | 40 | `gremio_mercante` | oficio |
| C11 | `letra` | Palabra que paga | gremios | `moneda`, `deuda_barro` | `ciudades>=3` | trato social 8, ordenado; una caravana con plata asaltada | 36 | `letra` | oficio |
| C12 | `casa_tratos` | Casa de tratos | gremios | `gremio_mercante` | `confianza_max>=60` † | trato social 7; un mercader que inverna en tierra ajena | 34 | `casa_tratos` | oficio |
| C13 | `hoja_precios` | Hoja de precios | polvora_imprenta | `imprenta` | — | trato social 6 o el impresor | 24 | `precios_impresos` | libro |

### Fichas

Cada ficha sigue la plantilla de "Descubrimientos que se ven" (vista, mecánica, reemplaza, historia, momento, era y fase, costo). Son **25**: 5 de la Piedra Viva, 7 del Asentamiento, 5 del Bronce, 4 del Hierro y 4 de los Gremios; la Imprenta y el Vapor quedan breves en la tabla de eras.

**Era de la Piedra Viva**

**Ficha 1 · La piedra del trato** (`mano_abierta`).
- *Vista:* una piedra plana en la ladera, a la vista de la boca, con una marca tallada; cuando hay visita, mantas con bienes a su lado y las tiendas de los forasteros.
- *Mecánica:* es el lugar del trato; la pone la colonia sola la primera vez que llega una visita (obra básica de la 6a, con fantasma y No aquí); los forasteros acampan ahí y no entran; mover la piedra mueve el campamento.
- *Reemplaza:* el campamento invisible de hoy. Queda aunque llegue el puesto: ahí se hace el depósito mudo.
- *Historia:* se nombra en la lengua ("la Piedra de las Manos"); los relatos cuentan los tratos viejos hechos ahí.
- *Momento:* "Los Peñahonda tienden sus mantas junto a la piedra" + Ver.
- *Era y fase:* Piedra Viva; fase 7c, tramo 0. *Costo:* un objeto de casilla.

**Ficha 2 · El regalo y la cuenta de favores** (`mano_abierta`).
- *Vista:* la voz del trato entrega el regalo con una pose propia (manos abiertas); el objeto pasa a las manos del forastero; en la ficha del clan, la cuenta en palabras.
- *Mecánica:* regalo de bienvenida solo (chico, según la costumbre); regalos grandes por carta o por el jugador; la cuenta borrosa entre amigos y exacta con extraños (regla 2); pedir lo que se debe; negar es un agravio.
- *Reemplaza:* el +6 / +1 de relación de hoy por un trato que se recuerda.
- *Historia:* cada regalo grande queda en la crónica con quién lo dio; un regalo de un clan puede volverse reliquia.
- *Momento:* el primer regalo grande que vuelve con creces.
- *Era y fase:* Piedra Viva; 7c, tramo 0. *Costo:* tres números por clan.

**Ficha 3 · El depósito mudo**.
- *Vista:* bienes dejados sobre la piedra del trato sin nadie al lado; humo de una fogata lejos (la señal); al día siguiente, otros bienes al lado.
- *Mecánica:* con un clan de otra familia de lengua y sin nadie que la hable, el trato es en dos tiempos: ellos dejan, la colonia deja lo que cree justo (la propuesta de siempre, sin "Otra propuesta"), ellos aceptan llevándose o se van ofendidos. Un migrante o un casamiento que traiga su lengua lo vuelve trato normal.
- *Reemplaza:* nada: es la forma de empezar con un extraño, en cualquier era.
- *Historia:* gancho de sucesos raros ("El que no hablaba"); el primer trato con palabras se anota.
- *Momento:* "Alguien dejó pieles junto a la piedra y se fue".
- *Era y fase:* Piedra Viva; 7c, tramo 1 (hecho). *Costo:* un estado por clan.
- *Cómo quedó (tramo 1):* mudo si el clan es de otra familia de lengua, nadie en la colonia lleva su apellido (un migrante suyo habla su lengua) y van menos de dos tratos en silencio. No se ve a nadie en su campamento: solo el humo de su fogata y su manta junto a la piedra; la carta dice "Alguien dejó … junto a la piedra" con "Dejar lo nuestro" / "No dejar nada" y una sola propuesta: la colonia no sabe lo que piden y deja lo parejo y un poco más (110 %, la línea de la barra lo dice). Si de verdad piden más (desconfían, les debemos, agravios), no se llevan nada y queda el agravio leve "les dejamos poco en la piedra". Tras dos tratos en silencio, la voz "ya entiende algo de su lengua".

**Ficha 4 · La carta de trato y "¿Por qué este precio?"**.
- *Vista:* la carta de "Con el dedo"; las cantidades en palabras hasta tener muescas.
- *Mecánica:* una propuesta armada por la voz del trato, tres alternativas, insistir una vez; cada precio con sus cláusulas verdaderas.
- *Reemplaza:* la carta de dos botones de `VISITA_COMERCIO`.
- *Historia:* el trato hecho queda en la crónica con la voz que lo hizo.
- *Momento:* la primera carta muestra una vez, con una línea, cómo leer la barra.
- *Era y fase:* todas; 7c, tramo 0. *Costo:* armar la propuesta, menos de 2 ms en el worker, una vez por visita.

**Ficha 5 · Lo apartado y lo que nunca se da**.
- *Vista:* en la despensa, un rincón con lo apartado para tratar (fardos atados); el candado en la lista Nunca; en el almacén, la columna "para tratar".
- *Mecánica:* reservas mínimas solas; la lista Nunca la decide el jugador; vender por encima de la reserva pide carta.
- *Reemplaza:* el "se paga con lo que haya" de hoy.
- *Historia:* si alguien vende algo de la lista Nunca a la fuerza (un ladrón, una deuda en guerra), es un hecho grave.
- *Momento:* ninguno: basta con que se vea.
- *Era y fase:* todas; 7c, tramo 0. *Costo:* un número por categoría.

**Era del Asentamiento**

**Ficha 6 · La vara partida** (`vara_partida`).
- *Vista:* varas con muescas colgadas junto a la puerta del consejo, una por clan; la otra mitad se va con la caravana; en la ficha del clan, la cuenta pasa de palabras a número.
- *Mecánica:* **crédito**: se puede recibir hoy y pagar la próxima estación (o dar a crédito); la vara dice cuánto; el clan vuelve a cobrar. Una vara se puede **perder** (fuego, derrumbe, robo): sin ella, la cuenta vuelve a ser palabra y cada parte recuerda a su favor.
- *Reemplaza:* la cuenta de memoria. Si se olvida el saber, las varas quedan y nadie sabe leerlas.
- *Historia:* gancho de "La vara quemada"; la crónica anota la primera deuda cobrada.
- *Momento:* "Orla parte la primera vara con los Peñahonda".
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* un número por clan.

**Ficha 7 · La junta de los clanes** (`junta`).
- *Vista:* una vez al año, en una celda del mapa del mundo entre la colonia y los clanes con trato (o en la ladera si la colonia es la anfitriona), varias tiendas de colores, fuegos y mantas; en el mapa del mundo, un ícono de reunión.
- *Mecánica:* una feria: varios clanes a la vez, tratos con cada uno en una sola carta por clan, casamientos y migrantes, noticias de todos; ser **anfitrión** cuesta comida y da prestigio; lo que se muestra en la junta lo ven todos (codicia, regla 5).
- *Reemplaza:* la visita de a uno, que sigue.
- *Historia:* cada junta tiene número y lugar; las grandes se recuerdan ("la Junta del Año Seco").
- *Momento:* la primera junta propia.
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* un hecho por año.

**Ficha 8 · Los que van** (`los_que_van`).
- *Vista:* la caravana propia sale por el borde con fardos, hozadores y la narria; en el mapa del mundo se la ve andar; las camas vacías en casa.
- *Mecánica:* ver "Caravanas propias".
- *Reemplaza:* esperar a que vengan.
- *Historia:* la primera caravana tiene nombre; quien la guió gana epíteto ("Orla la que fue a la costa").
- *Momento:* "Sale la primera caravana de la colonia".
- *Era y fase:* Asentamiento; 7c, tramo 2, con el objeto caravana de la 7b. *Costo:* una caravana más en el mundo (una cuenta por hora).

**Ficha 9 · La ruta**.
- *Vista:* la línea en el mapa del mundo que se engrosa con el uso; posadas desde el Bronce.
- *Mecánica:* días, riesgo y estado; cortes con causa; los clanes cuidan la ruta de la que dependen.
- *Reemplaza:* la distancia como número de la carta de hoy ("vive a N días").
- *Historia:* la ruta se nombra por lo que lleva ("el Camino de la Sal").
- *Momento:* cuando una senda pasa a camino.
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* hasta 64 rutas de 80 celdas.

**Ficha 10 · La voz del trato**.
- *Vista:* en la ficha de la persona, "Voz del trato de la colonia" y su mandato; en el puesto, su pose de mostrar.
- *Mecánica:* habilidad que cambia la propuesta (±15 %), el ojo (tabúes, fraude, valor exacto) y el riesgo de insistir; sube con cada trato; el jugador puede excluir a alguien.
- *Reemplaza:* el trato sin nadie de hoy.
- *Historia:* biografía con sus tratos más grandes; una voz que muere deja a la colonia sin su red (la confianza personal con un clan baja un poco).
- *Momento:* la primera vez que la voz ve un tabú antes de romperlo.
- *Era y fase:* todas; 7c, tramo 0. *Costo:* nada nuevo: usa Trato social.

**Ficha 11 · Confianza, cuenta y agravios en la ficha del clan**.
- *Vista:* la ficha del clan con su cara y sus tres números, los agravios con su frase y su año.
- *Mecánica:* regla 2 y "Relaciones".
- *Reemplaza:* la etiqueta de relación de hoy (`relacionLabel`).
- *Historia:* cada agravio y su perdón quedan en la crónica.
- *Momento:* ninguno.
- *Era y fase:* Asentamiento; 7c, tramo 1 (hecho: aprecian, tabúes sabidos, agravios con su año y "otra lengua" en la ficha del clan del mapa del mundo). *Costo:* menos de 100 bytes por clan.

**Ficha 12 · El objeto ajeno en la mano**.
- *Vista:* lo comprado se dibuja con el estilo y la paleta del clan de origen (el tinte de material que ya existe, más un tinte de estilo); en la mano de quien lo usa (`hand.ts`); la ficha dice de dónde viene.
- *Mecánica:* lo ajeno se usa como lo propio, se gasta y no se sabe reparar si su saber no está (cimiento 19: las cosas quedan, se pierde saber repararlas); un estilo ajeno es exposición para copiarlo.
- *Reemplaza:* el recurso sin cara.
- *Historia:* el viaje del objeto (vendido, revendido, vuelto).
- *Momento:* la primera vez que alguien usa algo de afuera: "Brann corta con un cuchillo de los Peñahonda".
- *Era y fase:* Asentamiento; 7c, tramo 1, con la elaboración (hecho el origen: la tarjeta de la pieza dice "Hecha en la tierra de los X; la trajeron a la piedra el año N", y la primera vez que alguien usa algo de afuera queda en la crónica; el tinte de estilo queda para la vista). *Costo:* 4 bytes por objeto (origen y año) y un tinte.

**Ficha 26 · Lo que un clan aprecia y sus tabúes** (tramo 1).
- *Vista:* en la ficha del clan, "Aprecian: la obsidiana, que corta como ninguna y la piedra pulida" (desde el primer trato) y "Tabúes: 🚫 el hueso es de los muertos" (solo los sabidos); en la carta, una línea en ámbar cuando la voz o un migrante nota un tabú ("Orla cree que a los Ulvar no les gusta: para ellos el hueso es de los muertos"); en "¿Por qué este precio?", "Los Ulvar aprecian la piedra pulida (+30 %)".
- *Mecánica:* dos cosas que aprecian (+30 %) y de 0 a 2 tabúes, de sus valores (fe y tradición dan tabúes; artesanía, riqueza y familia, gustos) y de una suerte fija (la de los tabúes es la de su familia de lengua: los de una misma lengua suelen compartirlos). Un tabú sabido nunca entra en una propuesta; uno desconocido se rompe una vez al aceptar: nada se mueve, se van, carta "Los Ulvar se fueron ofendidos" con la causa, agravio y desde ahí se sabe. Se sabe antes por una voz de Trato social 5 o más, o por alguien que vino de ese clan.
- *Reemplaza:* el gusto solo por valores del tramo 0, que sigue.
- *Historia:* el tabú roto y el agravio quedan en la crónica.
- *Momento:* el primer tabú notado antes de romperlo (la línea de la carta).
- *Era y fase:* todas; 7c, tramo 1. *Costo:* 4 bytes por clan y un bit por tabú sabido.

**Ficha 27 · El precio de una pieza** (tramo 1).
- *Vista:* en la carta, la línea dice la pieza con su marca de calidad y su autor ("pico de obsidiana fino ••, de Hilda"); "¿Por qué este precio?" la desarma: "Pico de obsidiana: 9 (lleva el trabajo de tallar) · Obsidiana: la piedra que mejor corta (×2) · Fino •• (×2,5) · Usado: ya se usó (−20 %) · La hizo Hilda, de quien la crónica cuenta 3 hechos (+15 %) · Los Ulvar hablan otra lengua: nuestro estilo es raro para ellos (+20 %) · …".
- *Mecánica:* se dan solo las piezas de la repisa de cada forma que pasan su reserva (nunca una obra ni una por romperse) y las vasijas sobre lo que pide la despensa; la voz arma la propuesta con ellas como con los lotes. Lo que traen son piezas ajenas de su tierra (cuarcita de la montaña, obsidiana del desierto) y de su mano (buenas si admiran la artesanía), de la forma que más le falta a la colonia.
- *Reemplaza:* la "herramienta de piedra" sin cara del tramo 0 (que sigue sin la elaboración).
- *Historia:* la pieza vendida sale de la colonia; lo comprado guarda su origen.
- *Momento:* ninguno: basta con que se lea.
- *Era y fase:* todas; 7c, tramo 1. *Costo:* armar la propuesta mira las piezas de la repisa (unas decenas), una vez por visita.

**Fichas del tramo 2 (caravanas propias, rutas y precios de la estación)**, escritas antes del código (cimiento 19; decisión "Fase 7c, tramo 2" en `docs/decisiones.md`).

**Ficha 28 · Los que van: la caravana propia** (`los_que_van`, clave `caravana_propia`).
- *Vista:* en la ficha de un clan del mapa del mundo, el botón **🐂 Ir a tratar** (gris con su causa si no se puede: "Falta saber: Los que van", "Ya hay una caravana en camino", "Los Peñahonda no quieren tratar: …"); en 🏘 Pueblo, el mismo botón para una ciudad hija. Al tocarlo llega una **carta Sí/No** ("Los que van: a los Peñahonda") con quién va (la voz del trato y sus cargadores, por nombre), qué lleva, la comida del camino y los días de ida y vuelta; la causa dice lo que pagan bien allá y el peligro del camino en palabras ("el camino es peligroso: un clan belicoso"). En el mapa del mundo, la caravana es un punto con fardos que anda por su ruta y su línea dice "vuelven en 3 días". En casa, sus camas quedan vacías.
- *Mecánica:* van de 2 a 4 adultos N0 (nunca la Voz de la sociedad, quien tiene cosas a su nombre, una embarazada, alguien en crisis ni el único que sabe algo: la carta no los ofrece). Lleva lo apartado que más vale **allá** (`damosPara`, sin lo que su tierra ya da ni lo de la lista Nunca ni un tabú sabido), hasta dos cargas por persona; la comida del camino (una ración por persona y día: lo que habrían comido en casa). Allá tratan solos con lo que pide el clan (`pideDe`: confianza, cuenta, voz, agravios) y **sin el recargo del camino**: lo cargamos nosotros. Lo que no alcanzan a traer queda a favor en la cuenta. Un tabú que no sabíamos se rompe allá: devuelven lo ofendido y queda el agravio. Con una ciudad hija, cambian comida por piedra a precio justo de la estación y la cuenta entre ciudades lo anota (apego).
- *Reemplaza:* esperar a que vengan. La visita sigue.
- *Historia:* la primera caravana se anota con quién la guió ("Orla guió la primera caravana de la colonia, a los Peñahonda"); cada vuelta deja su hecho con lo que trajeron y lo que pasó.
- *Momento:* "Sale la primera caravana de la colonia".
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* una caravana a la vez, una cuenta por día.

**Ficha 29 · La ruta que se aprende**.
- *Vista:* en el mapa del mundo, la línea de la ruta entre la ciudad y su destino: **senda** punteada mientras se usó poco, **camino** de línea llena desde el tercer viaje, más gruesa con el uso; en rojo un tiempo si allí murió alguien ("peligrosa"). Su nombre sale de lo que más trae ("el Camino del cuero").
- *Mecánica:* el riesgo de cada día de marcha es el de la celda que cruza (`riesgoCelda` de la 7b: clan belicoso, fieras, frío, sed, río) **dividido por lo que se conoce la ruta**: ×100 / (100 + 25 × viajes), hasta un tercio. Un percance mata a uno (una vez de cada tres) o se lleva un cuarto de la carga; la muerte se sabe cuando vuelven.
- *Reemplaza:* "vive a N días" de la ficha del clan.
- *Historia:* cuando una senda pasa a camino, la crónica la nombra.
- *Momento:* "La senda a los Peñahonda ya es un camino".
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* una ruta por destino, sus celdas se calculan al dibujar.

**Ficha 30 · Lo que vuelven contando**.
- *Vista:* la carta de vuelta ("Volvió la caravana de los Peñahonda") con lo que trajeron, lo que se dio, lo que pasó en el camino y **lo que contaron**: lo que falta en su tierra, lo que aprecian, un tabú que notó la voz, quién vive más allá y si se arma.
- *Mecánica:* lo contado es verdad del estado (la escasez de su bioma, sus gustos, el clan más cercano a ellos y si es belicoso) y se vuelve saber: lo que aprecian y sus tabúes notados quedan en la ficha del clan.
- *Reemplaza:* las noticias de los viajeros, que siguen.
- *Historia:* cada vuelta es un hecho con quién la guió; **"La mula que sabía el camino"** (suceso raro): si mueren todos en una ruta ya andada y la colonia tiene corral, el animal vuelve solo con la mitad de la carga.
- *Momento:* la primera vuelta.
- *Era y fase:* Asentamiento; 7c, tramo 2. *Costo:* nada nuevo.

**Ficha 31 · El precio de la estación**.
- *Vista:* en "¿Por qué este precio?", una línea más para la comida, la leña y el cuero: "Es invierno: no crece nada (×1,5)", "Es otoño: la cosecha llena los graneros (×0,75)".
- *Mecánica:* la comida vale ×1,25 en primavera (lo guardado se acaba), ×0,75 en otoño y ×1,5 en invierno; la leña ×0,75 en verano y ×1,5 en invierno; el cuero ×0,75 en verano y ×1,25 en invierno. Vale para lo que damos, lo que recibimos y el trato entre ciudades; las piezas no cambian.
- *Reemplaza:* el precio igual todo el año.
- *Historia:* —. *Momento:* ninguno: basta con que se lea.
- *Era y fase:* todas; 7c, tramo 2. *Costo:* una cláusula.

**Ficha 32 · La deuda que se hereda**.
- *Vista:* en la ficha del clan, la cuenta dice de quién es la palabra: "les debemos un favor (−40) · la palabra es de Brenna, heredada de Orla"; la carta "Los Peñahonda piden lo suyo" la nombra.
- *Mecánica:* cuando la colonia debe a un clan, la palabra es de la voz del trato de entonces. Si muere: un clan amigo (confianza 50 o más) perdona la mitad; si no, la hereda su hija o hijo mayor (o su pareja); con la ley "a quien lo trabaja" (sociedad tramo 3), la nueva voz del trato. Quien la hereda la carga en el ánimo hasta que la cuenta vuelve a cero; sin herederos, la deuda es de todos.
- *Reemplaza:* la cuenta sin dueño.
- *Historia:* "Brenna heredó la deuda de su madre Orla con los Peñahonda" y el perdón de un clan amigo quedan en la crónica.
- *Momento:* ninguno.
- *Era y fase:* Asentamiento; 7c, tramo 2, con la sociedad. *Costo:* un número por clan.

**Era del Bronce y las Runas**

**Ficha 13 · Piedra que pesa** (`balanza`).
- *Vista:* una balanza de brazos con pesas de piedra en el puesto; trozos de cobre cortado; la pose de pesar.
- *Mecánica:* el valor pasa a **pesos de cobre**: un número que todos entienden; los tratos con metal son exactos aun con extraños; la voz de poco ojo ya no se equivoca con el metal.
- *Reemplaza:* las palabras de la cuenta; el regalo sigue entre amigos.
- *Historia:* las pesas tienen marcas de la colonia; un juego de pesas falsas es un suceso.
- *Momento:* "Orla pesa el primer cobre del trato".
- *Era y fase:* Bronce; fase 10. *Costo:* un objeto de casilla.

**Ficha 14 · La ruta del estaño**.
- *Vista:* la ruta en el mapa del mundo con un ícono de lingote; los lingotes con orejas en el almacén.
- *Mecánica:* la primera **dependencia de afuera** (ya en la ficha del bronce): se puede guardar estaño, buscar otra fuente, mandar a los que van o probar la veta gris; el clan del estaño gana poder sobre la colonia.
- *Reemplaza:* —.
- *Historia:* `era3_estano`, `era4_sin_estano` y "El estaño que no llegó" ya la cuentan.
- *Momento:* el primer lingote de estaño.
- *Era y fase:* Bronce; 10. *Costo:* una ruta.

**Ficha 15 · El patio de los forasteros** (`patio_forasteros`).
- *Vista:* un patio cerrado junto a la entrada, con corral, depósito y cuartos; forasteros que viven ahí semanas; telas y objetos de su estilo.
- *Mecánica:* los mercaderes de un clan pueden **quedarse** (un barrio ajeno en la ciudad): más tratos, noticias y casamientos; ellos tienen sus reglas (no pagan tributo dentro del patio) y sus intereses (piden cosas, a veces espían para su clan); cerrarlo es un agravio grande.
- *Reemplaza:* la visita corta.
- *Historia:* el patio se nombra en la lengua de ellos; los niños de los dos lados aprenden las dos lenguas.
- *Momento:* la primera familia forastera que se instala.
- *Era y fase:* Bronce; 10. *Costo:* hasta 12 forasteros livianos.

**Ficha 16 · Deuda en barro** (`deuda_barro`).
- *Vista:* tablillas en el archivo con la cuenta de cada clan.
- *Mecánica:* las deudas escritas no se pierden con una vara; pueden **heredarse** (la deuda de un muerto pasa a su casa, fase 7) y **cederse** (cobrar a un tercero lo que nos deben).
- *Reemplaza:* la vara partida, que queda en las aldeas.
- *Historia:* las tablillas se mojan y se queman; una deuda vieja puede aparecer en una ruina (fase 8).
- *Momento:* ninguno.
- *Era y fase:* Bronce; 10. *Costo:* nada nuevo.

**Ficha 17 · El tributo que se ve**.
- *Vista:* la caravana del tributo (7b) llega con carga y sin trato.
- *Mecánica:* el tributo de las ciudades propias y, desde la fase 9, el que se impone o se paga a un clan; pesa en la cuenta y en el apego.
- *Reemplaza:* —.
- *Historia:* el año del primer tributo.
- *Momento:* la primera caravana del tributo.
- *Era y fase:* Bronce; 7b y 9. *Costo:* nada nuevo.

**Era del Hierro y los Reinos**

**Ficha 18 · Disco con marca** (`moneda`).
- *Vista:* monedas con el signo de la colonia en su alfabeto (ícono propio por partida); la ceca con su yunque; en la carta, el valor en monedas con su nombre en nuestra lengua.
- *Mecánica:* la moneda sirve para tratar con cualquiera que la acepte (los clanes que confían en nosotros o que comercian mucho); los **mercaderes por su cuenta** de la 7b; salarios y precios en el mercado propio (fase 10); la **ley** de la moneda (cuánto metal lleva) es una decisión: menos metal, más monedas y riesgo de "Moneda liviana".
- *Reemplaza:* el metal al peso, que sigue con los extraños.
- *Historia:* la primera moneda tiene nombre; una moneda vieja de la colonia aparece en una ruina siglos después.
- *Momento:* "Se acuña la primera moneda de la colonia".
- *Era y fase:* Hierro; 10. *Costo:* un número más en el almacén.

**Ficha 19 · Lo que se declara** (`peaje`).
- *Vista:* un puesto de peaje en un puente, un vado o un túnel; la barra que se levanta; el cobrador.
- *Mecánica:* los mercaderes que cruzan **declaran** el valor de lo que llevan y pagan una parte; la colonia puede **comprar al valor declarado** (así nadie miente mucho); cobrar de más deja agravios; un peaje en una ruta ajena puede ser causa de guerra.
- *Reemplaza:* —.
- *Historia:* "El peaje mentiroso"; la crónica anota el peaje más rico del año.
- *Momento:* la primera carga comprada a lo declarado.
- *Era y fase:* Hierro; 10. *Costo:* un objeto de casilla y un estado por ruta.

**Ficha 20 · El mercado**.
- *Vista:* puestos en una plaza de la ciudad; gente que compra y vende entre sí.
- *Mecánica:* desde la moneda, los enanos tienen lo suyo (fase 7, propiedad) y compran adornos y comida mejor según su riqueza; los precios del mercado propio salen de la escasez de la ciudad (7b); se ve quién puede comprar qué.
- *Reemplaza:* el reparto del almacén común, que sigue para lo básico.
- *Historia:* los días de mercado; el mercader más rico.
- *Momento:* el primer día de mercado.
- *Era y fase:* Hierro; 10. *Costo:* resúmenes por persona en N0; N1 por tasa.

**Ficha 21 · Moneda liviana**.
- *Vista:* monedas recortadas en el ícono; la carta de Gresham.
- *Mecánica:* riesgo de la ley de la moneda y de las ciudades que acuñan aparte; precios que suben; reacuñar cuesta.
- *Reemplaza:* —.
- *Historia:* suceso raro con su "¿Por qué?".
- *Momento:* ninguno.
- *Era y fase:* Hierro; 10 (motor de la 6d). *Costo:* nada nuevo.

**Era de los Gremios**

**Ficha 22 · Los del camino largo** (`gremio_mercante`).
- *Vista:* la casa del gremio con su insignia; los mercaderes con su ropa.
- *Mecánica:* el gremio es una **facción** (fase 7) con intereses: pide rutas seguras, peajes bajos y leyes a su favor; se ocupa solo de los tratos de rutina; si se lo ignora, se queja o se va a otra ciudad.
- *Reemplaza:* la voz del trato única: hay varias voces.
- *Historia:* sus jefes con biografía; sus disputas con el gremio de artesanos.
- *Momento:* la primera reunión del gremio.
- *Era y fase:* Gremios; 10. *Costo:* una facción más.

**Ficha 23 · Palabra que paga** (`letra`).
- *Vista:* un papel sellado en la ficha de la caravana en lugar de los cofres.
- *Mecánica:* el valor viaja como promesa: se paga en otra ciudad propia o en una casa de tratos; un asalto ya no se lleva la plata; si quien firmó no paga, agravio y crisis de confianza.
- *Reemplaza:* llevar metal en la caravana.
- *Historia:* la primera letra no pagada.
- *Momento:* ninguno.
- *Era y fase:* Gremios; 10. *Costo:* nada nuevo.

**Ficha 24 · Casa de tratos** (`casa_tratos`).
- *Vista:* en el mapa del mundo, un ícono en la tierra de un clan; en la ciudad de ellos (si se va a mirar con una caravana), la casa.
- *Mecánica:* gente nuestra vive allá: noticias rápidas, tratos todo el año, precios mejores, pero quedan expuestos si hay guerra (rehenes, fase 9).
- *Reemplaza:* —.
- *Historia:* los que viven allá derivan de lengua y cultura, como las ciudades hijas.
- *Momento:* la primera casa abierta.
- *Era y fase:* Gremios; 10. *Costo:* unos pocos nombrados en una ciudad ajena (N2).

**Ficha 25 · La gran feria**.
- *Vista:* la junta crecida: semanas de tiendas en una ciudad propia, con todos los clanes del círculo.
- *Mecánica:* las ciudades propias se turnan; la que recibe gana apego y riqueza, y gasta comida; la ley del mercader (reglas del gremio) resuelve pleitos.
- *Reemplaza:* la junta, que sigue en las aldeas.
- *Historia:* cada feria con nombre; capítulos de la crónica.
- *Momento:* la primera feria grande.
- *Era y fase:* Gremios; 10. *Costo:* un hecho por año.

### Encargo de dibujos

- **Objetos de casilla:** piedra del trato (con marca), manta con bienes (4 variantes de categoría), tienda de forasteros (base con tinte de cultura), puesto (toldo), patio con corral, balanza con pesas, ceca con yunque, puesto de peaje con barra (2 estados), puesto de mercado, casa del gremio con insignia.
- **Criaturas y poses:** forastero (ropa con tinte de su cultura; poses de ofrecer y de mostrar), la voz del trato (manos abiertas, pesar), cargador con fardo, hozador con alforjas, narria cargada (ya pedida para el carro: reusar).
- **Íconos de 9 × 9:** las 16 categorías comerciales; vara partida; lingote de estaño con orejas; trozo de cobre cortado; moneda (dibujada con una runa generada de la lengua); letra sellada; candado (Nunca); tres caras de clan (contenta, seria, enojada); agravio (una grieta).
- **Mapa del mundo:** ruta en tres grosores (senda, camino, calzada), ruta cortada con su causa (gota, hacha, copo), caravana en marcha (propia y ajena), ícono de junta y de casa de tratos, posada de camino.
- **Tintes de estilo:** una paleta corta por familia de lengua para que lo ajeno se distinga en la mano (coordinar con la elaboración).

### Qué cuesta en el teléfono

- **Por clan:** confianza (2 B), cuenta (4 B), 4 agravios (8 B cada uno), hartazgo y escasez por 16 categorías (32 B), tabúes y gustos (4 B): menos de 100 bytes. Con 10 a 40 clanes, menos de 4 KB.
- **Rutas:** hasta 64, de hasta 80 celdas: unos 10 KB; se calculan una vez y al cambiar una celda (crecida, camino nuevo).
- **Caravanas en el mundo:** como mucho 8 a la vez (visitas, propias, de ciudades), una cuenta por hora de juego, como la 7b.
- **Forasteros en el mapa local:** como mucho 6 (12 con el patio), sin necesidades ni trabajos, solo caminar y quedarse: menos de 0,005 ms por tick.
- **Precios:** se calculan **solo al armar una propuesta** (una vez por visita o por caravana propia) sobre el resumen por categoría, nunca por tick: menos de 2 ms en el worker. La pasada de los clanes (escasez, hartazgo, flujos entre clanes) va en la de la estación que ya existe: 40 clanes × 16 categorías.
- **Objetos:** el comercio no recorre objetos; el origen y el año van en el registro de cada objeto de la elaboración (4 bytes).
- **Escala:** los 10 000 N1 no comercian (el comercio es de la colonia); las ciudades dormidas tratan con sus vecinos por tasas; los clanes son N2. **Meta:** menos de 0,01 ms por tick de media con 500 N0 + 10 000 N1, bloque de guardado `comercio` de menos de 8 KB, medido en `bench.html`.

### En qué fase entra

Propuesta: una fase **7c. Tratos (comercio)**, en tramos que siguen a lo que cada uno necesita.

- **Tramo 0 (hecho el 18 de diciembre de 2026; quedaron para el tramo 1 Insistir, mandatos con tono, agravios, tabúes, depósito mudo y los descubrimientos del comercio):** reemplaza la carta de dos botones de `world/index.ts` por la **carta de trato** sobre lo que hoy existe (comida por cultivo cuando llegue la 6f, piedra, mena), con **"¿Por qué este precio?"**, la **voz del trato**, la **reserva mínima** y "para tratar", la **cuenta de favores**, el **hartazgo** y la **piedra del trato** con los forasteros que se ven acampar. Puede ir en paralelo con la 6a a la 6f: toca el mundo y el contenido, no el mapa ni los huertos. *Listo cuando:* un trato completo se hace en 3 toques o menos; ninguna cláusula de "¿Por qué?" es falsa (prueba que las vuelve a evaluar); en 20 semillas × 30 años con la estrategia normal el comercio no saca la comida por cabeza de 10 a 60 días al final del otoño (ECON-01); vender el mismo lote cinco veces a un clan en una estación paga la mitad o menos que la primera; y el costo cumple la meta.
- **Tramo 1, con el primer tramo de la elaboración (objetos con valor), hecho el 19 de diciembre de 2026** (decisión "Fase 7c, tramo 1"; quedan para después Insistir, los mandatos con tono, la escasez por región que cambia con la estación, los descubrimientos del comercio, el tinte de estilo de lo ajeno y la ficha "Mano abierta"): valor por partes, gusto por cultura, escasez por región, tabúes que se aprenden, agravios, lista Nunca, depósito mudo, el objeto ajeno en la mano y su origen, hechos de la crónica. *Listo cuando:* en una partida de 30 años al menos un objeto comprado se ve en una mano con su origen en la ficha; ningún tabú conocido entra en una propuesta; y la lista Nunca no se rompe en 100 semillas.
- **Tramo 2, después de la 7b tramo 2 (caravanas y ciudades; necesita su objeto caravana y la cuenta entre ciudades):** caravanas propias ("Los que van"), rutas en el mapa del mundo, la junta, la vara partida, la cuenta entre ciudades, el comercio entre clanes (N2) y la dependencia. **Hecho (19 de diciembre de 2026):** caravanas propias, rutas, lo que cuentan, precio de la estación, cambio entre ciudades y deuda heredada; **queda:** la junta, la vara partida, el comercio entre clanes y la dependencia. *Listo cuando:* una ruta se corta por una causa del mundo y la carta lo dice; un clan que depende de la colonia la avisa de un peligro sin que nadie lo programe; y el costo sigue en la meta.
- **Fase 9 (guerra):** ganas de guerra por agravios, codicia y dependencia; asaltos, embargos, peaje de guerra, la paz comprada. *Listo cuando:* en 20 partidas de 100 años, al menos una guerra nace de un agravio de comercio que la crónica cuenta.
- **Fase 10 (eras 3 a 6):** balanza, estaño, patio de los forasteros, deuda en barro, moneda, peaje, mercado, gremio mercante, letra, casa de tratos, gran feria, hoja de precios.
- **Fase 6d (sucesos raros):** las piezas de comercio de la tabla entran con el catálogo de cada era.

### Lo primero que se puede implementar

*Estado: los tres están hechos (tramo 0).*

1. **La carta de trato con "¿Por qué este precio?"** sobre los recursos de hoy, con la voz del trato y la reserva mínima: cambia la única interacción de comercio que existe y la vuelve legible.
2. **La cuenta de favores** junto a la confianza de hoy, y el pedido de lo que se debe: el primer trato que se recuerda.
3. **La piedra del trato** y los forasteros que acampan a la vista: el primer paso del cimiento 19 para el comercio, sin esperar objetos.

## Elaboración: lo que se hace con las manos

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Necesito que desarrollamos todo un sistema de elaboración de distintos tipos, aparte de herramientas de diferentes tipos y calidades según lo que arme, suerte y nivel de habilidad, necesitamos que si se aprende sobre barro, que eso desbloquee que alguien arme los recipientes por ejemplo y cosas asi. Esto es re complejo. Necesitamos investigarlo, y que se puedan vender cosas asi también. Será largo y quiero ser super ambicioso"*. Decisión completa en `docs/decisiones.md` ("Elaboración", 2026-12-18) y cimiento 21. **El comercio y la venta los diseñó otro agente a la vez** ("Comercio: lo que se da, se cambia y se vende", cimiento 22): esta sección cumple su contrato ("Lo que el comercio necesita de la elaboración") en "Ganchos para el comercio" y no decide precios ni rutas. Los factores de valor por grado son los que el comercio propuso.

*Cimientos 21, 14, 19, 13 y 17. Estado (19 de diciembre de 2026): tramo 1 de la 6g unido a main (piezas en `src/core/elaboracion/`, "Cuántas guardar", la mano en `A_GEAR`; decisión "Fase 6g, tramo 1"); tramo 2 (decisión "Fase 6g, tramo 2", fichas G14 a G21): odre, pozal, nasa que se gasta, cuerda, resina, abrigo, banco, costumbre, piezas con nombre y encargo hechos; tramo 3 (decisiones "Fase 6g, tramo 3" y "Fase 6g, tramo 3: oficios, Hecho a mano y estilo", fichas G22 a G30): mano encendida y obra, la obra del arrebato como pieza, pérdida en la crónica, línea del Libro de inventos, odre al cinto y pozal dibujados, aprendiz formal (E10), niños que juegan a hacer, pieza de prueba y maestro (E17), curtido, huso, telar y carpintería (E5 a E8) con muebles y mantas que suben la calidad del cuarto, la pestaña Hecho a mano, la tarjeta del taller, la carta de piedra buena y el estilo de la cultura en los sprites. Quedan (deuda de vista): la nube de olor fuera de la tina, delantal y calzado, la pose de hilar, la manta dibujada sobre la cama, la ropa de tela, la azuela y el montón de tablas. Fichas G1 a G13 de abajo y tres decisiones del cierre de la fase 6 (la mano en `A_GEAR`, la vasija de 25 raciones, "Ojo en el hueso" al tramo 2).*

### La idea en una frase

**Cada cosa hecha tiene de qué, quién, cómo y por qué salió así.** Un objeto es una **forma** (vasija, hacha, abrigo, banco) hecha de un **material** que cambia lo que sirve, por unas **manos** que lo firman, con una **herramienta** y en un **lugar** que lo ayudan o lo estorban; su **calidad** sale de esas causas, con una suerte chica y acotada, y la tarjeta dice las dos que más pesaron y la que faltó. **Saber abre oficio**: aprender el barro hace que alguien se siente a hacer vasijas, y cada descubrimiento suma formas y quién puede hacerlas. **La colonia hace sola lo de todos los días** para llenar **reservas que se ven** en estantes; **el jugador decide lo trascendental** (el material raro, la pieza de prueba, la obra, qué se vende y qué se hereda); **los artesanos piden con cartas**. Lo común se cuenta en **pilas**; solo lo que tiene historia (de maestro, obra, la primera de su forma, la heredada) es una **pieza con nombre** en la lengua de la colonia y queda en la crónica.

### Qué hay hoy en el código

- `src/core/systems/stoneage.ts`: junto a una hoguera se tallan herramientas de piedra (`JOB_CARVE`, 2 de piedra o 1 de piedra y 1 de hueso) hasta tener una por cada `TOOLS_PER` enanos. Son **un número** (`tools`) más el desgaste de la que lleva cada colono (`toolDur`, un `Uint16Array` por colono). Quien excava o caza toma una: trabaja `TOOL_SPEED_PCT` % más rápido y acierta más; se gasta trabajando y al romperse sale "A {n} se le rompió la herramienta de piedra". Con "Piedra pulida" duran ×1,5. **No hay material, ni calidad, ni autor, ni forma**: todas son la misma herramienta.
- `src/client/hand.ts` y `src/art/dwarf.ts`: la mano sale del trabajo, de si tiene herramienta y de lo que sabe la persona (`Hand`, 5 bits desde la tajada 3 de la 6e: 17 manos hoy): pico de lasca o pulido, lanza de palo, de lasca o endurecida, arpón con o sin cuerda, espetón, martillo de tallar, cesto, haz, palo de cavar, a mano, cargar, cargar la presa y soplar. Es la base de "lo que se ve" en la mano.
- No hay almacén de objetos: la colonia tiene `Stock` (piedra, mineral, comida, en `sim.ts`) y el almacén de la Edad de Piedra (cuero, hueso, combustible, herramientas, raciones cocinadas). Ningún cesto, ropa o mueble existe como cosa. Desde la 6e las **vasijas** sí se ven en la despensa (objeto de casilla, hasta 12, 25 raciones cada una, se rompen), pero aparecen solas: nadie las hace.
- Desde la 6a tramo 2 hay **talleres deducidos** (el rincón de tallado y la hoguera, con su grado y lo que les falta: `tallerDe`, `tallerDeOficio`, `talleres` en `obras.ts`), que es lo que la regla 5 usa como "lugar"; el banco lo pone la 6g (`bancoHook`).
- Arrebato creador (`src/content/events-era1.ts`, `events/effects.ts`): un artista de artesanía 4+ con imaginación alta pide 4 de mineral; si se le da, sale **una obra con nombre en la lengua** (`st.artifacts`: persona, día, nombre), y si no, la pierde. Una obra por vida, dos perdidas como mucho. Es el único objeto con autor y nombre.
- `src/core/materials.ts`: 40 materiales por casilla (piedras, menas, tierras, plantas, comida) con dureza **de excavar**. No dicen nada de qué tal sirven para hacer cosas (la obsidiana corta, el granito pesa, la arcilla roja se moldea).
- Habilidades: ocho oficios de 0 a 20 (`people/api.ts`; `artesania` reúne todo lo que se hace con las manos), con títulos en 5, 10, 15 y 20. El saber (`src/content/saber.ts`) tiene "Barro cocido" como **multiplicador invisible** (−40 % podrido) sin una sola vasija en el mapa, y "Cuerda trenzada" que solo abre otros saberes.

### Qué funciona y qué frustra en otros juegos

| Juego | Cómo lo hace (leído en sus wikis, salvo donde se dice) | Qué funciona | Qué frustra |
| --- | --- | --- | --- |
| Dwarf Fortress: calidad | Seis grados marcados en el nombre: sin marca, `-bien hecho-` (×1,1 de valor), `+fino+` (×1,2), `*superior*` (×1,33), `≡excepcional≡` (×1,5) y `☼magistral☼` (×2); el artefacto vale ×20. La calidad sale de la habilidad y los atributos de quien lo hace, de sus gustos por la cosa o el material, y la bajan los estados malos (hambre, sed, tristeza); un magistral tiene como mucho 1 en 3 de salir aunque el enano sea legendario. Cambia el filo de las armas (50 a 100 %), el acierto y la velocidad de minar del pico | La calidad se lee en el nombre; el filo y el pico mejoran de verdad; el arte del retrato muestra la ropa más adornada cuanto mejor es | Los símbolos (`≡`, `☼`, `«»`, `x`, `()`) son un idioma aparte que hay que aprender; las causas no se dicen |
| Dwarf Fortress: valor y adorno | Valor = base de la forma × material × calidad + el valor de cada adorno. Los adornos (hueso, concha, gemas engastadas, tachas de metal, vidriado, tinte) tienen **su propia calidad**: un objeto tosco con adornos magistrales vale mucho. El vidriado de ceniza (+50) o de estaño (+100) vuelve **impermeable** la jarra de barro | Material, mano y adorno suman y se ven separados; el vidriado tiene un uso, no solo valor | No se puede elegir **qué** se adorna: el artesano toma lo más cercano (la wiki recomienda encerrar al enano con lo que se quiere adornar); el tipo de vidriado tampoco se elige |
| Dwarf Fortress: obra y pérdida | Cada magistral es un hecho en Leyendas y su autor se vuelve personaje histórico; perder, fundir o que roben un magistral entristece a su autor, menos cuantos más haya hecho; los arrebatos de una vez en la vida dan artefactos con nombre | Lo hecho tiene autor y memoria; la pérdida duele en proporción | Las Leyendas se leen fuera del juego, en listas |
| Dwarf Fortress: desgaste y órdenes | La ropa se gasta en tres pasos (`x`, `X`, `XX`) y desaparece. Las **órdenes de trabajo** tienen frecuencia, condiciones de objeto (cantidad, tipo, material, adjetivos) y dependencias entre órdenes | El desgaste se ve en el nombre; las órdenes con condición permiten automatizar | El menú de órdenes es un lenguaje de programación: "si hay menos de 10 barras de acero, hacer 2…". Cada objeto es una entidad: miles de vasos, piedras y prendas viejas hunden los cuadros por segundo en fortalezas grandes (de memoria) |
| RimWorld: calidad | Siete grados (horrible, pobre, normal, buena, excelente, obra maestra, legendaria). Valor de mercado ×0,5, 0,75, 1, 1,25, 1,5, 2,5 y 5; deterioro ×2 a ×0,1; protección de la ropa ×0,6 a ×1,8. Se tira **una curva por habilidad**: con nivel 6 la media es "normal"; con nivel 20, 9,5 % de obra maestra y nunca legendaria. La legendaria solo sale con la **inspiración creativa** (sube dos grados la próxima pieza, dura 8 días, pide 3 en el oficio) o con un especialista de producción | La tabla de efectos por grado es clara y la inspiración es una alegría | Un maestro saca "normal" 1 de cada 40 veces sin saber por qué: azar sin causa. La riqueza del asentamiento agranda los asaltos (de memoria), así que fabricar bien castiga |
| RimWorld: recetas y materiales | **Órdenes** (*bills*) por mesa: "hacer X veces", "hasta tener X", "para siempre", con radio de ingredientes, rango de habilidad y filtros; la pieza a medio hacer tiene autor y solo él la termina. Los **materiales** (*stuff*) por categoría (cuero, tela, madera, metal, piedra) cambian lo que da la cosa (la piedra arde menos, la cama de piedra es menos cómoda) | "Hasta tener X" es la mejor idea de la automatización; el material elegido cambia algo de verdad | Listas largas de órdenes en cada mesa, filtros dentro de filtros; "un colono parado frente a una mesa"; la ropa que se deteriora al aire y llena el depósito de harapos |
| RimWorld: arte | Cada escultura trae un relato armado con un hecho pasado de la colonia y frases sueltas | La obra **cuenta la historia de su gente** | El relato no tiene consecuencia |
| Vintage Story (Wikipedia) | Recrea técnicas reales: cocer en **horno de fosa**, juntar cobre nativo, forjar en el yunque; los moldes y la cerámica se hacen **colocando barro vóxel por vóxel** en el suelo | Enseña el oficio con las manos: se entiende por qué el horno de fosa rompe piezas | Hacer cada pieza a mano no cabe en una colonia de cientos ni en un pulgar |
| Kenshi, Stonehearth, Going Medieval, Banished, Anno 1800 (de memoria: sus wikis no abren desde la red de la sesión) | Kenshi: el grado de un arma lo da el plano investigado y el banco, y la habilidad el tiempo. Stonehearth: oficios con niveles que abren recetas, órdenes "mantener N". Going Medieval: calidad por habilidad y órdenes "hasta N". Banished: herramientas de hierro que se gastan y sin herramienta se trabaja más lento. Anno: cadenas de producción sin calidad, que se leen de un vistazo | Banished: la falta de herramientas se nota y se entiende; Stonehearth: el oficio sube y abre cosas; Anno: la cadena se lee | Kenshi: la calidad la da un papel, no la mano; Stonehearth y Going Medieval: listas de recetas en la mesa; Anno: sin manos ni historia |

**Lo que tomamos:** de Dwarf Fortress, que **la calidad se lea en la cosa**, que valor = forma × material × calidad + adorno, que el vidriado **sirva** (impermeable) y que lo magistral tenga **autor y memoria** y su pérdida duela; de RimWorld, la tabla de efectos por grado, "**hasta tener X**" como única forma de pedir, el material que cambia lo que da la cosa, la inspiración que sube grados y **el arte que cuenta la historia de la colonia**; de Banished, que la falta de herramientas **se vea y se entienda**; de Stonehearth, que el oficio crezca y abra formas; de Vintage Story, que los pasos sean los reales (fosa, horno, molde). **Lo que evitamos:** el azar sin causa (aquí la suerte mueve como mucho un grado y se dice), los símbolos que hay que aprender (aquí puntos y una palabra), los menús de órdenes con condiciones y las listas de recetas por mesa (aquí reservas con tres niveles y un encargo de tres toques), no poder elegir qué se adorna (aquí el encargo dice qué y para quién), los inventarios de miles de entidades (aquí pilas contadas), y que fabricar bien castigue en silencio (si la riqueza llama a alguien, se avisa con su causa).

**La historia real da la profundidad** (Wikipedia, leída con curl; fuentes al final). Los **cestos** más viejos (Faiyum, de 10 000 a 12 000 años) son anteriores a las vasijas en esos lugares, porque el barro pesa y se rompe para quien camina: primero el cesto, después la vasija. La cerámica es anterior a la agricultura (figuras de Dolní Věstonice, unos 28 000 a. C.; vasijas en Jiangxi hacia el 18 000 a. C. y en el Japón Jōmon); la **cocción en fosa** no pasa de unos 1100 °C y da loza porosa; la **loza dura** de horno, a 1100–1200 °C, ya no deja pasar el agua, y el **vidriado de ceniza** de leña (China, Corea, Japón) funde la superficie porque la ceniza baja el punto de fusión. El **torno lento** se usaba hacia 3500 a. C. en el Cercano Oriente por pocos alfareros; el **rápido**, con volante de piedra pateado, llegó a mediados o fines del III milenio. Los **husos con tortera** más viejos tienen 12 000 años (Nahal Ein Gev II) y el **telar de pesas** es neolítico (cultura Starčevo). El **curtido** antiguo ablandaba la piel en orina o la dejaba pudrir meses, la "rendía" con estiércol, y era un oficio tan hediondo que las curtidurías se mandaban a las afueras, con los pobres. El **enmangue** atado con fibras se afloja con el uso y la humedad; con resina o cola es firme y absorbe el golpe. Plinio atribuye el **tonel** de duelas y aros a los galos de los Alpes; los vikingos de Jórvík torneaban madera con **torno de pértiga**. El **vidrio soplado** nace a mediados del siglo I a. C., y los vidrieros de Murano, en Venecia, hicieron famoso su cristal soplado en molde. La **terra sigillata** romana se llama así por el **sello del alfarero** en el fondo de la vasija; las **marcas de cantero** se registraban (Escocia, 1598); la **marca de ley** en la plata (desde el siglo IV; estatuto de los orfebres de París, 1260) es la protección del comprador más vieja de Europa. La **obra maestra** era al principio la pieza que un aprendiz u oficial presentaba para entrar como maestro al gremio, que **se la quedaba**; el aprendiz trabajaba de 2 a 7 años o más por comida, techo y enseñanza; el **oficial** (*journeyman*, de *journée*, "jornada") cobraba por día y a veces andaba tres años de taller en taller; los gremios tenían monopolio local y había gremios con maestras mujeres (en Ruán, en 7 de 112 desde el siglo XIII). El **kintsugi** japonés arregla la loza rota con laca y oro y trata la rotura **como parte de la historia del objeto**. Las **leyes suntuarias** decían quién podía llevar qué color o metal (el borde púrpura en Grecia y Roma).

### Las reglas

1. **El objeto es forma × material × manos.** Una **forma** es un dato (como un descubrimiento): su familia, qué materiales acepta (por clase), cuánto trabajo pide, qué herramienta y qué lugar la ayudan, qué oficio la hace, qué saber la abre y qué hace la cosa (el **uso**: cava, guarda, abriga, adorna, corta, rueda). No hay recetas sueltas: cada forma es una línea de datos en `src/content/formas.ts` (propuesta) y el motor la lee.
2. **Siete familias.** **Herramientas** (lo que se lleva en la mano para trabajar), **recipientes** (lo que guarda y lleva: cesto, odre, vasija, tinaja, tonel, botella), **ropa** (abrigo, calzado, delantal, tela), **muebles** (banco, mesa, arcón, cama, estante: lo que hace un cuarto), **armas y armaduras**, **adornos** (cuentas, collares, tallas, broches) y **máquinas y piezas** (rueda, eje, fuelle, muela, torno, telar: lo que se pone en el mapa como obra). Los **intermedios** (cuerda, cuero, hilo, tela en pieza, tabla, lingote, vidrio en bruto) tienen material pero **no calidad**: se cuentan y se gastan, como en Dwarf Fortress las barras y los bloques.
3. **Materiales con propiedades que importan.** Cada material de objeto tiene seis números chicos (0 a 3) que la forma lee, y una frase: **filo** (corta y cava), **tenacidad** (no se raja con el golpe), **peso** (cansa al llevar, frena la narria), **cierre** (guarda líquido o no), **fuego** (aguanta el calor del horno o de la fragua) y **lujo** (lo que se admira y se paga). Ejemplos: la **obsidiana** tiene filo 3 y tenacidad 0 (corta mejor que nada y se quiebra); el **pedernal**, filo 2 y tenacidad 1; el **hueso**, filo 1, tenacidad 2, liviano; el **granito** sirve para muela y banco (peso 3), no para filo; la **arcilla roja** cocida en fosa tiene cierre 1 (rezuma) y vidriada 3; el **cuero crudo** se pudre con humedad y el **curtido** no; el **cobre** es blando (filo 1) y se repara refundiendo; el **bronce** tiene filo 2 y tenacidad 2; el **hierro** de forja, filo 2 y tenacidad 3; el **acero** templado, filo 3 y tenacidad 3; el **ámbar**, la **plata** y el **mármol veteado**, lujo 3. Los materiales de objeto se mapean a los `Mat` del mapa cuando vienen de él (la arcilla roja, la obsidiana, el ámbar que se pica), así que **el lugar decide qué oficios florecen** (cimiento 9): sin arcilla en el mapa, la colonia es de cestos, odres y madera hasta que llegue barro por caravana o se encuentre una veta; con obsidiana, sus lascas son las mejores de la región.
4. **Seis grados de calidad, con una palabra y puntos.** **Tosco**, **común**, **bueno**, **fino**, **de maestro** y **obra** (única, con nombre). En la interfaz: tosco lleva una raya quebrada, común nada, bueno un punto, fino dos, de maestro tres, y la obra un rombo con su nombre; en el sprite, fino tiene un píxel de brillo, de maestro un borde claro y la obra un resplandor suave. Ningún símbolo que haya que aprender aparte: la palabra está siempre en la tarjeta.

   | Grado | Valor (gancho del comercio) | Dura | Lo que hace su uso | Quién lo admira |
   | --- | --- | --- | --- | --- |
   | Tosco | ×0,6 | ×0,6 | −10 % | Nadie; "Usa una herramienta tosca" (pensamiento chico malo en quien la lleva si es del oficio) |
   | Común | ×1 | ×1 | — | — |
   | Bueno | ×1,5 | ×1,3 | +5 % | — |
   | Fino | ×2,5 | ×1,6 | +10 % | Quien la lleva, si la usa en su oficio ("Trabaja con un hacha fina", chico bueno) |
   | De maestro | ×4 | ×2 | +20 % | Quien la lleva y quien la ve en un cuarto (sube el tramo del cuarto, 6a) |
   | Obra | No se vende (lista "Nunca" del comercio); renombre | ×3 | +30 % | Toda la colonia (ya hoy: "Vio la obra de {n}") |

   "Lo que hace su uso" es la consecuencia de algo que se ve (regla 2 de "Descubrimientos que se ven"): cava más rápido el pico fino, guarda más tiempo la vasija buena, abriga más el abrigo de maestro, rinde más la muela de maestro.
5. **La calidad tiene causa, y la suerte es chica.** Al terminar una pieza se suman **puntos de mano**: el **nivel** del oficio (0 a 20); la **herramienta** con que se hace (sin ella −4, tosca −2, común 0, buena +1, fina +2, de maestro o mejor +3: **un buen martillo hace buenas piezas**, como la cadena de Dwarf Fortress); el **lugar** (al aire o donde se pueda −2, rincón de su oficio 0, taller con lo suyo +1, taller con banco, luz y el material a mano +2); el **material** (malo para la forma −3, como barro con piedras o madera verde; común 0; escogido +2); el **ánimo** (de −3 en crisis o agotado a +2 contento); la **costumbre** (piezas de esa familia hechas en la vida: +1 desde 20, +2 desde 60, +3 desde 150); el **gusto** (le gusta la forma o el material: +1, como en Dwarf Fortress); y la **suerte**: dos tiradas de 0 a 2 menos 2, o sea de −2 a +2, y ±2 sale 1 de cada 9 veces. Grado: hasta 2, tosco; de 3 a 8, común; de 9 a 13, bueno; de 14 a 18, fino; desde 19, de maestro, **si el nivel es al menos 12** (si no, queda en fino y la tarjeta dice "le falta oficio para más"). La **obra** no sale de esta cuenta: sale del arrebato creador (ya existe) o de la mano encendida sobre una pieza de maestro (regla 6). Así, un nivel 5 en un rincón hace común casi siempre; un nivel 12 con herramienta buena y taller hace fino la mitad de las veces; un maestro de 20 con herramienta fina, taller completo y material escogido hace de maestro casi siempre. **La calidad alta se busca y se consigue**, no se ruega al dado, y cuesta: la pieza que apunta a maestro tarda la mitad más (el encargo "lo mejor que se pueda").
   - **Por qué salió así:** la tarjeta de cada pieza dice en una línea **las dos causas que más sumaron y la que más restó**: "Fino: las manos de Hilda (nivel 13) y su torno bueno. Le restó: barro con piedras." Si la suerte movió el grado, lo dice: "Salió buena de casualidad" o "Se le rajó un poco al secar: quedó común". Así cada grado se puede mejorar sabiendo qué tocar (la condición que falta, como en "Huertos vivos").
6. **Mano encendida y arrebato.** Quien lleva **tres días con ánimo alto** y trabaja en su oficio puede tener la **mano encendida** (como la inspiración de RimWorld, pero con causa dicha y sin azar de golpe: la probabilidad por día sube con el ánimo y con la costumbre): una chispa en la mano y un pensamiento ("Tiene la mano encendida"); sus próximas **tres piezas** suman +3, y una pieza que llegue a "de maestro" con la mano encendida se vuelve **obra** con nombre. El **arrebato creador** sigue como está (pide materiales concretos, una obra por vida o la locura), y ahora pide **el material de su oficio** que la colonia tenga (barro bueno, bronce, ámbar) en vez de mineral genérico, y la obra es **una forma de su familia** (la alfarera hace una vasija; el carpintero, un arcón), con su material y su uso.
7. **Desgaste que se ve y se repara.** Lo que se usa se gasta (herramientas al trabajar, ropa al llevarla, muebles muy despacio, recipientes casi nada salvo **romperse**: temblor, derrumbe, un niño, el horno). El desgaste tiene **cuatro tramos** que se ven en la ficha y en la mano: **nuevo, usado, gastado** (aviso amarillo en la ficha) y **por romperse** (aviso, cimiento 16, y la colonia pone sola el trabajo de reparar o reponer). **Reparar** es un trabajo de su oficio en su taller: devuelve la mayor parte del desgaste por un cuarto del material, y **cada arreglo baja el máximo un poco** y se ve (una vuelta de cuerda en el mango, una grapa en la vasija). Lo que se rompe deja **resto**: el metal es chatarra que se **refunde**; la vasija rota es **tiesto** que, molido, se vuelve **chamota** y mejora el barro nuevo (material escogido); la madera es leña; el cuero, remiendos. Las piezas con nombre se reparan primero y su rotura es un hecho. Si se pierde el saber, las cosas quedan y **se gastan sin que nadie sepa repararlas** (regla 6 de "Descubrimientos que se ven"): la barra de desgaste baja en toda la colonia y la tarjeta lo dice.
8. **La pieza con nombre.** Lo común es una pila sin historia. Se vuelve **pieza con nombre** (individual, con su ficha) lo que es **de maestro u obra**, la **primera de su forma** en la colonia (regla 7a de "Descubrimientos que se ven": "el Primer Horno", "la Primera Vasija"), la **pieza de prueba** de un maestro, lo **heredado** dos veces, y lo que fue **protagonista de un suceso** (el hacha que mató al oso, la vasija que guardó la semilla del año del hambre). Tiene: nombre en la lengua (la gramática "obra" que ya existe) con su traducción, **marca del autor**, año, lugar (taller y ciudad), material, estilo, **dueños** (los cuatro últimos) y sus **hechos** en la crónica (hecha, heredada, rota, reparada, perdida, robada, vendida, recuperada). Las **tallas y adornos con nombre representan un hecho real** de la crónica (como el arte de RimWorld, pero con consecuencia): "Una talla de hueso: Orla y el oso pardo del año 19". Perder una pieza con nombre entristece a su autor y a su dueño, menos si el autor hizo muchas (como en Dwarf Fortress); la herencia la pasa a un hijo o a un aprendiz y se ve en su mano.
9. **La firma y el estilo.** Desde "La marca del que hace" (E9), cada artesano de nivel 5 o más tiene una **marca** propia (un glifo de 5 × 5 generado de su nombre en la lengua, como las marcas de cantero) que va en el fondo de cada pieza buena o mejor; los aprendices firman con la **marca del taller**. Cada cultura (cada lengua de `idioma/`) tiene un **estilo** generado de su semilla: un motivo (espiral, zigzag, puntos, ondas, rombos o cuerda), un color preferido y una forma de asa o de pie. El estilo va en cada pila y cada pieza (qué cultura, con el mismo id que la lengua y el comercio), se ve en el sprite de las vasijas, la ropa y los adornos, **deriva** con la lengua en las ciudades hijas (7b) y queda en las ruinas: los **tiestos** de una ruina dicen quién vivió ahí y son exposición para recordar sus saberes.
10. **Saber abre oficio.** Un descubrimiento abre **formas** (sus claves de `unlocks`) y dice **quién puede hacerlas**: el portador del saber con el oficio y el nivel de la forma. Así, al aprenderse el barro, la persona que lo sabe y tiene artesanía 2 empieza a hacer vasijas sola cuando la despensa las pide (el momento de la primera vez sale con la primera vasija cocida); los que no lo saben no pueden aunque tengan oficio. Sin portador no se hacen formas nuevas, pero se usan las que hay (regla 6 de "Descubrimientos que se ven"). La tabla "Qué abre cada saber" lo dice para todos.
11. **La costumbre hace al oficio.** Las ocho habilidades no cambian (`artesania` sigue siendo una): lo que distingue a la alfarera del cestero es su **costumbre**, un contador de piezas hechas por familia y por persona (un byte por familia), que suma puntos de mano (regla 5), elige quién hace qué (la colonia da el barro a quien más costumbre tiene) y le da **título** en la ficha ("alfarera" desde 60 vasijas, "maestra alfarera" con la pieza de prueba). Es barato (7 bytes por persona) y da especialistas sin multiplicar habilidades.
12. **Se aprende en el taller.** (a) **Practicando**, como hoy. (b) **Junto a alguien mejor**: quien trabaja en el mismo taller que alguien de 5 o más niveles por encima gana experiencia ×1,5 y el de arriba trabaja un poco más lento (enseña); se ve: el aprendiz mira con la pose de ayudar. (c) El modo **"taller"** de enseñar un saber (ya propuesto en "Eras futuras"): quien trabaja tres jornadas junto a un portador lo aprende. (d) Con "Manos junto a manos" (E10), el **aprendiz** formal: una carta o la colonia sola asignan un joven a un maestro (asignar acelera: cimiento 14); hace las piezas toscas y comunes de la reserva con la marca del taller, y los **niños** de los artesanos juegan a hacer (vasijitas de barro, cestitos) y empiezan con +2 de costumbre. (e) Con "Pieza de prueba" (E17), la **pieza de maestría**: quien llega a nivel 12 y 60 de costumbre pide hacer su pieza; el jugador decide si le da el material bueno; si sale fina o mejor, gana el título de **maestro** (enseña su oficio a dos aprendices a la vez, sube su lugar en la sociedad de la fase 7) y la pieza **queda en el taller** con su nombre, como en los gremios; si no, lo vuelve a intentar al año. (f) Desde los Gremios, **secretos** (el modo "secreto" ya propuesto): el gremio solo enseña a los suyos.
13. **Lo de todos los días lo hacen solos: reservas que se ven.** Cada familia tiene una **reserva**: cuánto hace falta, calculado de lo que la colonia necesita y medible (una herramienta por trabajador de cada oficio más una de repuesto cada cinco; vasijas por la comida y la semilla guardadas más una de cada diez por roturas; un cesto por recolector y granjero; un abrigo por persona donde hace frío; las camas, mesas y bancos que piden los cuartos de la 6a). La reserva **se ve**: el **estante del taller** se llena de sprites en cinco niveles y la tarjeta dice "Vasijas: 14 de 20 (la despensa pide 20 para la cosecha)". Los artesanos llenan la reserva solos, con el material común que haya, por orden de lo que más falta, en ratos de su oficio. El jugador ajusta cada reserva con **un toque y tres niveles**: **poco** (lo justo menos un margen: más manos para otra cosa), **lo justo**, **de sobra** (la mitad más: lo que sobra es **bien de caravana** para el comercio). Nada más que eso para lo cotidiano.
14. **Lo raro no se gasta solo.** La colonia nunca usa sola un material marcado como **raro** (plata, ámbar, cuarzo, mármol veteado, vidrio, y el bronce o el hierro mientras sean escasos: el lugar decide) ni deshace una pieza con nombre. Eso pide **encargo** o **carta**.
15. **Lo trascendental lo decides tú; los artesanos piden.** Decide el jugador: usar material raro, la pieza de prueba, armar a todos (fase 9), fundir o vender una pieza con nombre, dar a quién la herencia sin heredero, el material del arrebato. **Encargo** (tres toques, regla de "Con el dedo"): qué forma, de qué material y para quién; como mucho **tres encargos abiertos** por ciudad (no hay lista de órdenes). Los artesanos **sugieren con cartas** (cimiento 13, forma de la 6a: quién, por qué con una necesidad medida, dónde; Aceptar, Mover o Rechazar): "Hilda pide vidriar la despensa (el aceite se filtra: 3 vasijas perdidas esta luna)", "Bruni pide un banco de trabajo (sus piezas salen comunes por trabajar en el suelo)", "La curtiduría huele hasta el comedor: ¿llevarla afuera?", "Erza quiere usar el ámbar para el collar de su boda".
16. **Lo nuevo se ve (cimiento 19).** Cada forma nueva tiene su sprite (en la mano, en el cuerpo, en el estante o en el mapa) con **tinte de su material** (el de `src/art/materials.ts`, que hoy tiñe las casillas por `Mat`, ampliado a los materiales de objeto: hueso, cuero, cobre, bronce, hierro, vidrio) y **brillo de su calidad**; cada taller nuevo es un objeto de casilla con su pose de trabajo; la primera pieza de cada forma nueva tiene su momento corto ("{n} saca del fuego la primera vasija de la colonia"), como mucho uno por día. **Una captura dice qué sabe hacer la colonia y qué tan bien**: picos de bronce con brillo, abrigos teñidos, estantes llenos de vasijas vidriadas con el motivo de la cultura.
17. **Escala: pilas, no millones de cosas.** Ver "Qué cuesta en el teléfono". Lo común son **pilas contadas**; lo que alguien lleva es un hueco por persona; solo lo que tiene historia es individual.

### Con el dedo

- **Ver lo que hay:** la pestaña **Hecho a mano** del almacén: siete filas (una por familia) con su ícono, cuántas hay, una barra chica de calidades (cinco tramos de color con sus puntos) y la reserva ("14 de 20") con su ajuste de tres niveles en un chip. Tocar una fila abre sus formas con su cuenta (diez filas como mucho) y, arriba, las **piezas con nombre** de esa familia. Nada de recetas: las formas se ven como lo que hay, no como lo que se puede pedir.
- **La tarjeta del taller** (tocar el taller en el mapa): tres líneas: qué hace ahora y quién (ícono de la forma y su cara), la reserva que alimenta (barra) y **lo que le falta para hacer mejor** ("Le falta: banco de trabajo", "Le falta: barro escogido", "Le falta: luz"), como la condición que falta del huerto. Y un botón: **Encargar**.
- **Encargar en tres toques:** (1) una grilla de **ocho íconos como mucho**: las formas que ese taller sabe hacer ahora, ordenadas por lo que más falta; (2) el material, solo si hay más de uno, en **cuatro chips** con el común ya marcado (los raros con un candado abierto); (3) **para quién** (nadie, o una cara) y **cómo**: "rápido" o "lo mejor que se pueda". Desde la ficha de una persona, "Encargarle" hace lo mismo con esa mano. El encargo sale en Pendientes con quién lo hace y cuándo termina.
- **La pieza:** tocarla (en la mano de alguien, en el estante, en un cuarto) abre su tarjeta: forma, material, grado con su porqué, desgaste, autor con su marca, año, dueños y hechos; si tiene nombre, el nombre en la lengua con su traducción y "Ver en la crónica".
- **La ficha de la persona:** "Lleva: hacha de bronce, fina, de Orla, año 12 (gastada)"; su **costumbre** como títulos ("alfarera", "cestero") y su marca.
- **La lente de oficios** (como la lente de cuartos): colorea los talleres por lo que les falta (verde completo, ocre le falta algo, gris sin artesano).
- Objetivos de 44 px; textos de carta dentro de sus límites (título 31, texto 120).

### Qué abre cada saber

Las formas nuevas van como claves de `unlocks` (texto propio). "Quién" es el oficio y el nivel mínimo de la forma; el portador del saber hace falta siempre.

| Saber (id) | Era | Formas y lugares que abre | Quién | Lo que cambia |
| --- | --- | --- | --- | --- |
| Lasca y filo (`piedra_tallada`, existe) | Piedra Viva | Lasca de cortar, raspador, pico de lasca, punta; rincón de tallado (6a) | artesanía 0 | Las herramientas de hoy pasan a tener material (pedernal, obsidiana, piedra común, hueso), calidad y autor |
| Rastro y lanza (`caza`, existe) | Piedra Viva | Lanza de palo, lanza de lasca | artesanía 0 o combate 2 | Las lanzas son herramientas con desgaste que se pierden en la caza |
| Ojo para los hongos (`recoleccion`, existe) | Piedra Viva | Cesto de mano (trenzado simple) | artesanía 0 | El recolector con cesto junta el doble que a mano |
| Ojo en el hueso (`aguja_hueso`, E1) | Piedra Viva | Aguja, punzón; **ropa de piel cosida** | artesanía 1 | La ropa existe: abriga del frío del lugar |
| Piel que no se pudre (`piel_raspada`, E2) | Piedra Viva | Cuero crudo (intermedio), odre, bolsa | artesanía 1 | El cuero que hoy es un número se vuelve material |
| Barro cocido (`barro`, existe) | Asentamiento | Vasija a mano, cuenco, urna, **fosa de cocción** | artesanía 2 | El −40 % de lo podrido pasa a ser consecuencia de vasijas que se ven y se rompen |
| Piedra pulida (`piedra_pulida`, existe) | Asentamiento | Hacha y azuela pulidas, muela de mano, banco de piedra | artesanía 4 | Las herramientas pulidas son otro material (más duras), no un ×1,5 |
| Cuerda trenzada (`trenzado`, existe) | Asentamiento | Cuerda (intermedio), red, lazo, cortina | artesanía 1 | La cuerda se gasta y se repone; ata los mangos |
| Mango con resina (`mango_resina`, E3) | Asentamiento | Mango firme en toda herramienta | artesanía 2 | Las herramientas no se sueltan con la humedad |
| Mimbre que guarda (`cesteria`, E4) | Asentamiento | Cesto de cosecha, canasto de despensa, nasa (6b), escudo de mimbre | artesanía 1 | Primer recipiente liviano; la cosecha va más rápido |
| Corteza que cura (`curtido`, E5) | Asentamiento | Cuero curtido, calzado, delantal, **curtiduría** | artesanía 3 | Cuero que no se pudre; el oficio hediondo pide lugar |
| Piedra que gira (`huso`, E6) | Asentamiento | Hilo (intermedio), tortera | artesanía 2 | Abre el tejido |
| Hilos colgados (`telar`, E7) | Asentamiento | Tela, ropa de tela, manta; **telar de pesas** (máquina) | artesanía 4 | Ropa liviana para lo caliente; mantas para las camas |
| Madera que encaja (`carpinteria`, E8) | Asentamiento | Mesa, banco, arcón, cama de madera, estante, **banco de trabajo** | construcción 4 | Los cuartos de la 6a tienen muebles; los talleres, banco |
| La marca del que hace (`marca_autor`, E9) | Asentamiento | Marca del autor y del taller | artesanía 5 | Las piezas se firman; el origen viaja con ellas |
| Manos junto a manos (`taller_aprendiz`, E10) | Asentamiento | Aprendiz formal; niños que juegan a hacer | social 3 o artesanía 8 | Enseñar en el taller se vuelve decisión |
| Disco que gira (`torno`, B1, existe en propuesta) | Bronce | Vasija torneada, tinaja, cántaro | artesanía 4 | Vasijas parejas y el doble de rápido; nace la alfarera |
| Horno de barro (`horno`, existe) | Asentamiento | Cocer en horno en vez de fosa | artesanía 3 | Menos piezas rotas al cocer; más cierre |
| Cobre a golpes, Piedra que sangra, Cobre casado (`cobre_frio`, `fundicion`, `bronce`) | Bronce | Adornos de cobre; herramientas, armas y piezas de cobre y de bronce; molde | artesanía 3 a 8 | Las herramientas de metal se refunden al gastarse |
| Barro que no bebe (`vidriado`, E11) | Bronce | Vasija y cántaro vidriados | artesanía 6 | Guarda líquidos: aceite, salmuera, conservas |
| Arco que gira (`torno_arco`, E12) | Bronce | Cuenco y plato de madera torneados, ejes y husos parejos, patas de mueble | construcción 6 | Madera pareja; piezas de máquina mejores |
| Raíz que tiñe (`tinte`, E13) | Bronce | Tinte (intermedio): ropa y tela de color | artesanía 5 | El color dice de quién y de dónde |
| Arena que llora (`cuentas_vidrio`, E14) | Bronce | Cuentas de vidrio, vidrio en bruto | artesanía 7 | Primer lujo hecho de arena: bien de caravana |
| Esponja de hierro, Golpe que limpia, Agua que endurece (`hierro`, `forja`, `temple`) | Hierro | Herramientas, armas y armaduras de hierro y de acero; **tenazas**, clavos, aros | artesanía 8 a 12 | El herrero repara sin refundir |
| Duelas y aros (`tonel`, E15) | Hierro | Tonel, cubo, tina | construcción 8 | Conservas y agua a granel, carga de carro |
| Aliento que da forma (`soplado`, E16) | Hierro | Botella, vaso, vidrio de lámpara | artesanía 10 | Vidrio que guarda y alumbra |
| Pieza de prueba (`pieza_prueba`, E17) | Hierro | Título de maestro por la pieza | — | Los maestros se forman y se nombran |
| Sello de ley (`sello_gremio`, E18) | Gremios | Sello del gremio en lo que sale | social 10 | Lo sellado vale más afuera; se puede falsificar |
| Barro que suena (`gres`, E19) | Gremios | Loza dura sin vidriar, vajilla fina | artesanía 12 | Recipientes que no se rompen al primer golpe |
| Costura que brilla (`remiendo_oro`, E20) | Gremios | Remiendo lucido de una pieza rota | artesanía 12 | Lo roto y arreglado vale más que nuevo |
| Cien iguales (`calibre`, E21) | Pólvora | Piezas en serie con calibre y plantilla | artesanía 14 | Calidad pareja y piezas que se cambian entre sí |
| Taller de ejes (`taller_ejes`, E22) | Vapor | Taller movido por la fuerza | artesanía 14 o construcción 14 | Mucho y parejo; la mano de maestro se vuelve lujo |

### Comida, huertos y agua

- **Recipientes y comida.** La comida guardada **está en algo**: en cesto (grano seco, se moja), en vasija tapada (las alimañas no llegan, se pudre menos: el −40 % de hoy pasa a ser de las vasijas que se ven), en vasija vidriada (líquidos: aceite, salmuera, encurtidos), en tinaja (fermentar bebida, regla de la fase de la comida) y en tonel (conservas a granel y carga de carro). Cada vasija guarda 25 raciones (`VASIJA_CAP`; decidido al cerrar la fase 6 para no mover ECON-01, en vez de las "unas 10" de la primera versión): la despensa pide vasijas por lo que guarda, y la reserva lo dice. Una vasija rota pierde su contenido en parte (el temblor deja un charco de grano). **Conservas** nuevas (salazón en tinaja, encurtido en vidriado) **piden su recipiente** y sal (de la roca o de caravana †): son comida de viaje para las expediciones de la 7b y para el invierno.
- **Huertos (cimiento 20).** El granjero lleva **azada** y **hoz** (de lasca, de piedra pulida, de bronce, de hierro): la calidad y el desgaste de su herramienta entran en la condición **cuidado** del bancal (con herramienta tosca o rota el cuidado baja a "justo" y la tarjeta lo dice); el **cesto de cosecha** acelera la siega; la **semilla en vasija sellada** no se enmohece ni la comen las alimañas (riesgo menor en el semillero); el espantajo pide cuerda y tela vieja (lo raído sirve).
- **Agua (6b).** El **cántaro** lleva agua a lo hondo (vasija en la cabeza, ya en la ficha de Barro cocido), el **odre** la lleva de viaje, el **cubo con cuerda** saca agua del pozo más rápido, y desde el Hierro los **caños de barro cocido** llevan agua por las galerías. La rueda, la muela, el fuelle y los engranajes de madera de los molinos son **máquinas y piezas** con calidad y desgaste: una rueda de agua de maestro se rompe menos en la crecida.
- **Frío y calor (`clima.ts`).** La ropa abriga según su forma, su material y su calidad: en la tundra, sin abrigos de piel, el frío pesa (con aviso antes del invierno: "Faltan 6 abrigos para el invierno"); la ropa raída da pensamiento malo y abriga menos.

### Ganchos para el comercio

Cumple punto por punto el contrato de "Lo que el comercio necesita de la elaboración" (sección "Comercio"), que decide precios, gustos, rutas y monedas:
1. **Por pila o pieza:** forma; **categoría comercial** (cada forma dice la suya entre las 16 del comercio: herramientas → herramientas; recipientes → vasijas (y los toneles, cestos y odres también); ropa y cuero → pieles y cuero o cuerda y tejido; armas y armaduras → armas; adornos y piezas con nombre → adornos y obras; los intermedios → metal, cuerda y tejido, pieles y cuero o piedra de filo); **material**; **calidad** (los seis grados, ordenados; sus factores de valor son los del comercio: tosco ×0,6, común ×1, bueno ×1,5, fino ×2,5, de maestro ×4, y la obra no se vende); **autor** (`PersonId` o −1 para lo de la pila) y si es **pieza con nombre** u obra; **estilo** (id de cultura igual que la lengua: 0 la colonia, `clan.id + 1` cada clan); **origen** (ciudad propia o clan) y **año**; **trabajo** (las horas de oficio de su forma, un dato de `formas.ts`, más la mitad si se hizo "lo mejor que se pueda"); **cargas** (el peso de su material por la forma); y **estado** (el tramo de desgaste).
2. **Resumen por categoría en el almacén** (cuántos, valor sumado sin el gusto del comprador, mejor calidad), que se suma y se resta al crear, gastar, romper o mover una pila, sin recorrer objetos.
3. **Lo ajeno sirve de insumo:** un lingote, una piel o una cuerda comprados entran a la pila de su clase con su estilo y se gastan como los propios; una herramienta ajena se usa hasta que se gasta, y si la colonia no sabe hacerla **nadie sabe repararla** (regla 6 de "Descubrimientos que se ven"): estudiarla es exposición para el saber. **Ver un estilo ajeno** suma a la costumbre del artesano que lo mira y puede cambiar el motivo de su próxima pieza ("copió la boca ancha de las vasijas de los Peñahonda").
4. **Las marcas "Nunca"** (reliquia, obra, pieza heredada, la vasija de la última semilla) son un bit de la pieza con nombre, que ningún sistema salta.
5. **Lo que sobra:** la reserva "de sobra" (regla 13) aparta su excedente como **bien de caravana** sobre la reserva justa: es lo que la colonia ofrece sola.
6. **La fama:** cuántas piezas con nombre de un autor andan fuera de la colonia y cuántas tiene en la crónica; el comercio la usa para el renombre.
7. **La pieza vendida sigue en la crónica**: puede volver siglos después en una caravana o en una ruina ("el arcón de Orla, que se vendió el año 30, vuelve en la carreta de un clan del río").
8. **Sello de ley** (E18): lo sellado se cree sin mirar; lo falsificado es un suceso.

### Sucesos raros (6d)

Los arma el motor de la 6d (causa × lugar × persona × objeto × desenlace) con objetos reales de la elaboración. Ejemplos:
- **"La hornada que cantó"**: barro con aire mal amasado (material común, alfarera apurada) + horno lleno → las piezas revientan con un estampido; el que estaba cerca se quema. Aviso antes si la alfarera es de costumbre baja: "La tanda va muy llena".
- **"El hacha que volvió del río"**: una pieza con nombre perdida en una crecida aparece años después en la nasa de un pescador; el nieto de la dueña la reconoce por la marca.
- **"El aprendiz que firmó con la marca del maestro"**: pieza fina con la marca ajena; el maestro elige perdonar, echar o adoptar.
- **"La curtiduría y la boda"**: el hedor sube al comedor el día de una fiesta (ubicación y viento de la 6b).
- **"La vasija del año del hambre"**: una vasija sellada olvidada en la despensa honda guarda semilla buena después de una peste: se vuelve pieza con nombre y objeto de rito.
- **"El sello falso"** (Gremios): lo sellado de otra ciudad resulta falso; la crónica recuerda al falsificador.
- **"El vidriado que enferma"** (Gremios, con el vidriado de plomo †): quien come de cierta vajilla enferma de a poco; la causa la descubre un curandero (saber nuevo de la fase de medicina).
- **"La talla que contó lo que no se decía"**: un adorno con nombre representa un hecho que alguien quería olvidar (una muerte en una pelea): rencor o perdón.

### Varias ciudades (7b)

Cada ciudad tiene **sus pilas, sus reservas y sus talleres**. El lugar hace especialidades sin que nadie las programe: la ciudad con arcilla será de alfareras; la de la mena, de herreros; la del bosque, de carpinteros. Los **envíos** mueven pilas (una carga = hasta N piezas de una pila). Las ciudades dormidas **producen por tasa**: talleres × manos × reserva, con la calidad como **reparto esperado** por grado (acumuladores enteros por grado, sin tiradas por pieza), y despiertan con sus estantes llenos a ese nivel. El **estilo deriva** con la lengua de cada ciudad hija, así que en cien años las vasijas de la hija ya se ven distintas de las de la madre. Las piezas con nombre viajan con su dueño.

### Por era

| Era | Familias y formas nuevas | Materiales | Talleres y lugares | Lo que se ve |
| --- | --- | --- | --- | --- |
| 1 · Piedra Viva | Lascas, raspador, pico, lanza, aguja; ropa de piel cosida; cesto de mano; odre; cuentas de hueso | Pedernal, obsidiana, piedra común, hueso, asta, madera, piel, cuero crudo | Rincón de tallado junto al fuego (6a); al aire | Herramientas con tinte de piedra y de hueso; abrigos de piel; collares de hueso |
| 2 · Asentamiento | Vasijas, cuencos, urnas; cestos y canastos; cuerda, red, cortina; cuero curtido, calzado; hilo, tela, manta; muebles de madera; banco de trabajo; firma; aprendiz | Arcilla cocida en fosa y en horno, chamota, mimbre, cuero curtido, fibra, lana (corral), madera dura y blanda | Alfar con fosa, rincón de cestería, curtiduría (afuera), rincón de costura, carpintería | Estantes de vasijas con el motivo de la cultura; cuartos con muebles; delantales de cuero; marcas en el fondo de las piezas |
| 3 · Bronce y Runas | Vasija torneada y vidriada; adornos y herramientas de cobre y bronce; molde; madera torneada; tinte; cuentas de vidrio | Cobre, bronce (de arsénico y de estaño), vidrio, tinte | Alfar con torno y horno, fundición, carpintería con torno de arco, taller de tinte | Resplandor de colada, brillo de bronce en las manos, ropa de color |
| 4 · Hierro y Reinos | Herramientas y armas de hierro y acero; tenazas, clavos, aros; tonel; vidrio soplado; pieza de prueba | Hierro, acero, vidrio soplado | Herrería, tonelería, taller de vidrio | Gris de hierro en las manos; toneles en la despensa y en los carros; botellas; la pieza de prueba en el taller |
| 5 · Gremios | Sello de ley; gres; remiendo lucido; secretos | Gres, plata trabajada | Barrio de talleres del gremio (trazado por zona, regla 4 de "Eras futuras") | Sellos en lo que sale; vajilla de gres; piezas remendadas con brillo |
| 6 · Pólvora e Imprenta | Piezas en serie con calibre | — | Taller con plantillas | Filas de piezas iguales en el estante |
| 7 · Vapor | Taller movido | Hierro colado | Taller de ejes con correas | Correas y ejes que giran; el maestro con su mesa aparte |

**La calidad no tiene techo de era**: un maestro de la Piedra Viva hace una lasca de maestro. Lo que cambia con la era es el **material** (qué tan bien sirve) y la **forma** (qué hace). Lo viejo queda: la lasca de obsidiana sigue siendo la mejor cuchilla de cirugía para quien la sabe tallar.

### Descubrimientos como datos

Se agregan **al final** de `src/content/saber.ts` (los ids se guardan en partidas). Las métricas que no existen hoy van con † y las agrega la fase que implementa el descubrimiento. Los de la Piedra Viva los trae la expedición (su momento llega al perderlos, al recordarlos o la primera vez que un niño los aprende). Se pierden con la regla 6 de "Descubrimientos que se ven": lo hecho queda, se olvida hacerlo y repararlo.

| # | id | Nombre | Dominio | Era | Requiere | Condición (`when`) | Quién (oficio, nivel, rasgo; exposición) | Costo | Claves (`unlocks`) | Se enseña |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E1 | `aguja_hueso` | Ojo en el hueso (aguja de hueso) | materiales | piedra_viva | `caza` | — | artesanía 1 | 6 | `ropa_cosida`, `aguja` | común |
| E2 | `piel_raspada` | Piel que no se pudre (raspar y ahumar pieles) | materiales | piedra_viva | `caza`, `fuego` | — | artesanía 1 | 6 | `cuero_crudo`, `odre` | común |
| E3 | `mango_resina` | Mango con resina | materiales | asentamiento | `piedra_tallada`, `fuego` | `mangos_sueltos>=5` † | artesanía 2, paciente; una herramienta que se soltó del mango con la humedad | 10 | `mango_firme` | oficio |
| E4 | `cesteria` | Mimbre que guarda (cestería) | materiales | asentamiento | `trenzado` | `recolectores>=3` † | artesanía 1 o agricultura 2, paciente; volver de recolectar con las manos llenas | 10 | `cestos` | común |
| E5 | `curtido` | Corteza que cura (curtido) | materiales | asentamiento | `piel_raspada`, `barro` | `cuero_podrido>=3` † | artesanía 3, terco; una piel olvidada en un charco con corteza | 18 | `cuero`, `curtiduria` | taller |
| E6 | `huso` | Piedra que gira (huso y tortera) | materiales | asentamiento | `trenzado` | (`sirve`: fibra o lana) | artesanía 2; trenzar mucho | 12 | `hilo` | oficio |
| E7 | `telar` | Hilos colgados (telar de pesas) | materiales | asentamiento | `huso` | `hilo>=20` † | artesanía 4, ordenado; colgar el hilo con piedras para que no se enrede | 20 | `tela`, `telar` | oficio |
| E8 | `carpinteria` | Madera que encaja (azuela y ensamble) | construcción | asentamiento | `piedra_pulida`, `mango_resina` | `arboles_talados>=10` † | construcción 4, curioso; un tronco partido que calzó en otro | 20 | `muebles_madera`, `banco_trabajo` | oficio |
| E9 | `marca_autor` | La marca del que hace | instituciones | asentamiento | `muescas` | `piezas_buenas>=10` † | artesanía 5; dos piezas iguales que se confundieron | 12 | `firma` | común |
| E10 | `taller_aprendiz` | Manos junto a manos (aprendices) | instituciones | asentamiento | `relato`, `marca_autor` | `especialistas>=4` † | artesanía 8 o social 3, paciente; un niño que no se iba del taller | 18 | `aprendiz` | común |
| E11 | `vidriado` | Barro que no bebe (vidriado de ceniza) | materiales | bronce_runas | `horno`, `ceniza_tierra` | `vasijas_rezumaron>=3` † | artesanía 6, curioso; ceniza que cayó sobre una vasija en el horno y la dejó brillante | 26 | `vidriado` | oficio |
| E12 | `torno_arco` | Arco que gira (torno de arco) | materiales | bronce_runas | `carpinteria`, `torno` | — | construcción 6, imaginativo; ver girar el torno del alfarero | 22 | `madera_torneada` | taller |
| E13 | `tinte` | Raíz que tiñe (tinte y mordiente) | materiales | bronce_runas | `telar`, `ceniza_tierra` | — | artesanía 5, imaginativo; la ropa manchada de quien junta bayas | 20 | `tinte` | oficio |
| E14 | `cuentas_vidrio` | Arena que llora (cuentas de vidrio) | materiales | bronce_runas | `fundicion` | (`sirve`: arena del mapa o de caravana) | artesanía 7, curioso; arena vuelta vidrio en el piso del horno de fundir | 30 | `vidrio`, `cuentas` | oficio |
| E15 | `tonel` | Duelas y aros (tonelería) | materiales | hierro_reinos | `carpinteria`, `forja` | — | construcción 8, ordenado; un cesto de tablas atado con un aro | 34 | `tonel` | oficio |
| E16 | `soplado` | Aliento que da forma (vidrio soplado) | materiales | hierro_reinos | `cuentas_vidrio`, `fuelle` | — | artesanía 10, imaginativo; soplar una gota de vidrio en el tubo del fuelle | 44 | `vidrio_soplado` | oficio (secreto desde los Gremios) |
| E17 | `pieza_prueba` | Pieza de prueba (examen del maestro) | instituciones | hierro_reinos | `taller_aprendiz`, `runas` | `maestros>=3` † | social 8 o artesanía 12; dos maestros que discuten quién sabe más | 30 | `maestria` | común |
| E18 | `sello_gremio` | Sello de ley | instituciones | gremios | `pieza_prueba`, `tablillas` | `piezas_vendidas>=50` † | social 10, ordenado; una caravana que devolvió piezas malas | 40 | `sello` | común |
| E19 | `gres` | Barro que suena (loza dura) | materiales | gremios | `vidriado`, `fuelle_rueda` | — | artesanía 12, paciente; una vasija que se olvidó en el horno más caliente | 50 | `gres` | secreto |
| E20 | `remiendo_oro` | Costura que brilla (remiendo lucido) | materiales | gremios | `pieza_prueba`, `bronce` | `pieza_nombre_rota>=1` † | artesanía 12, imaginativo; llorar una pieza rota | 30 | `remiendo_lucido` | oficio |
| E21 | `calibre` | Cien iguales (calibre y plantilla) | materiales | polvora_imprenta | `prensa`, `forja` | — | artesanía 14, ordenado; la prensa que imprime cien hojas iguales | 70 | `serie` | taller |
| E22 | `taller_ejes` | Taller de ejes (máquinas de taller) | energía | vapor | `bomba_fuego`, `calibre` | — | artesanía 14 o construcción 14 | 100 | `taller_movido` | taller |

Y cambian estos existentes (su `seVe` se completa en la fase que los toque): **Lasca y filo** (herramientas con material, calidad, autor y desgaste), **Ojo para los hongos** (cesto de mano), **Barro cocido** (vasijas y fosa de cocción como cosas: el −40 % pasa a ser consecuencia), **Piedra pulida** (material pulido en vez de ×1,5; banco de piedra; muela), **Cuerda trenzada** (cuerda como intermedio que se gasta), **Horno de barro** (también cuece vasijas), **Disco que gira** (B1: vasija torneada con estilo), **Cobre a golpes**, **Piedra que sangra**, **Cobre casado**, **Golpe que limpia** y **Agua que endurece** (las formas de metal con calidad y reparación). El arrebato creador pide el material de su oficio (regla 6).

### Fichas de sistema

**S1 · Calidad con causa**
- *Vista:* la palabra del grado y sus puntos en toda tarjeta; brillo en el sprite desde fino; la línea del porqué ("Fino: las manos de Hilda y su torno bueno. Le restó: barro con piedras").
- *Mecánica:* puntos de mano (regla 5); buscar calidad es arreglar lo que falta (banco, luz, herramienta, material), no esperar al dado.
- *Reemplaza:* la herramienta única de hoy.
- *Historia:* la primera pieza de maestro de la colonia es pieza con nombre; su autor gana epíteto en la lengua.
- *Momento:* "{n} hace la primera pieza de maestro de la colonia" + Ver + brillo de un día.
- *Dibujos:* cinco marcas de grado 9 × 9 (raya quebrada, uno, dos y tres puntos, rombo); píxel de brillo y borde claro para el sprite.
- *Costo:* una suma al terminar la pieza; nada por tick.

**S2 · Reserva que se ve**
- *Vista:* el **estante** de cada taller con cinco niveles de llenado; en la despensa, las vasijas en fila.
- *Mecánica:* reservas por familia calculadas de la necesidad (regla 13), ajuste de tres niveles, "de sobra" para caravana.
- *Reemplaza:* el "tallar hasta tener una por cada `TOOLS_PER`" de hoy, que pasa a ser la reserva de herramientas.
- *Historia:* "El año en que no faltó un cesto" no se escribe: lo que queda en la crónica es la **falta** ("El invierno sin abrigos").
- *Momento:* sin momento (es lo de todos los días).
- *Dibujos:* estante en 5 niveles × 7 familias (sprites chicos de lo que hay encima).
- *Costo:* la reserva se recalcula una vez por día en la pasada en tajadas; el estante se re-hornea al cambiar de nivel.

**S3 · Desgaste y remiendo**
- *Vista:* barra de cuatro tramos en la ficha y la tarjeta; la herramienta gastada se ve mellada en la mano; la remendada lleva su vuelta de cuerda o su grapa; los restos (tiestos, chatarra) en su montón.
- *Mecánica:* regla 7: reparar por un cuarto del material, máximo que baja, restos que vuelven (chamota, chatarra).
- *Reemplaza:* el "se le rompió la herramienta de piedra" sin aviso: ahora el aviso llega en "por romperse".
- *Historia:* la pieza con nombre reparada muchas veces se vuelve más querida ("el hacha de los siete mangos").
- *Momento:* sin momento propio.
- *Dibujos:* tres variantes de mellado por familia de herramienta; vuelta de cuerda; grapa; montón de tiestos; montón de chatarra.
- *Costo:* el desgaste ya se descuenta al trabajar (`toolDur`); un trabajo de reparar en el tablero.

**S4 · Pieza con nombre y firma**
- *Vista:* el nombre en la lengua en la tarjeta, la marca del autor (glifo 5 × 5) en el fondo de la pieza; en el mapa, la pieza con nombre en un cuarto tiene un brillo leve al tocarlo.
- *Mecánica:* regla 8 y 9: dueños, herencia, pérdida que duele, tallas que representan un hecho de la crónica.
- *Reemplaza:* la lista `st.artifacts` del arrebato, que pasa a ser el registro de piezas (las viejas se migran como obras).
- *Historia:* cada hecho de la pieza es un hecho de la crónica (`HechoTipo.Pieza` †, con la pieza en el campo de objeto); las biografías dicen "Hizo 3 piezas de maestro".
- *Momento:* la primera de cada forma nueva y la primera de maestro.
- *Dibujos:* generador de marcas (glifos 5 × 5 con reglas de la lengua); marco de "pieza con nombre" en la tarjeta.
- *Costo:* ver "Qué cuesta en el teléfono".

**S5 · Encargo**
- *Vista:* el encargo en Pendientes con la cara de quien lo hace y su avance; la pieza en el banco a medio hacer (sprite del taller con la forma encima).
- *Mecánica:* tres toques; como mucho tres abiertos; el único camino para material raro y "lo mejor que se pueda".
- *Reemplaza:* no hay órdenes ni recetas.
- *Historia:* lo encargado para alguien es un regalo: pensamiento bueno en quien lo recibe ("Le hicieron un abrigo fino").
- *Momento:* sin momento propio.
- *Dibujos:* ninguno nuevo salvo la pieza a medio hacer (la forma al 50 % sobre el banco).
- *Costo:* tres entradas por ciudad.

**S6 · Mano encendida**
- *Vista:* chispa dorada en la mano mientras dura; pensamiento en la ficha.
- *Mecánica:* regla 6: +3 en tres piezas; la pieza de maestro con mano encendida se vuelve obra.
- *Reemplaza:* complementa el arrebato (que sigue igual, con el material de su oficio).
- *Historia:* las obras salidas de la mano encendida tienen su relato en la crónica ("Hilda pasó tres días cantando en el alfar").
- *Momento:* "{n} tiene la mano encendida" (tira, sin pausa).
- *Dibujos:* chispa en la mano (2 cuadros).
- *Costo:* una tirada por persona por día en la pasada del ánimo.

### Fichas de los descubrimientos

**E1 · Ojo en el hueso** (`aguja_hueso`)
- *Vista:* la **aguja** en la mano y la pose de **coser** sentado; los enanos pasan a llevar **abrigo de piel** cosido (capa sobre la hoja del enano, tinte de la piel) en lugares fríos.
- *Mecánica:* la ropa existe: abriga según su forma, material y calidad; la reserva de abrigos se calcula por el frío del lugar; ropa raída abriga menos y da pensamiento malo.
- *Reemplaza:* el "nadie lleva nada" de hoy. Si se olvida, los abrigos se gastan y nadie los repone: el aviso del invierno lo dice.
- *Historia:* chispa "{n} pasó un tendón por el ojo de un hueso de pez"; nombre en la lengua; el primer abrigo cosido tiene nombre.
- *Momento:* "{n} cose el primer abrigo de la colonia" (la primera vez que un niño lo aprende, en las partidas que lo traen de fábrica).
- *Dibujos:* aguja (mano), pose de coser, abrigo de piel (capa, 3 tintes), abrigo raído.
- *Costo:* un hueco de ropa por persona N0 (ver costo); el frío ya lo calcula `clima.ts`.

**E2 · Piel que no se pudre** (`piel_raspada`)
- *Vista:* **bastidores** con pieles estiradas junto a la hoguera (objeto de casilla) y la pose de **raspar**; el **odre** colgado del cinto de quien sale lejos.
- *Mecánica:* el cuero que hoy es un número pasa a ser **cuero crudo** (intermedio) que se pudre con humedad si no se curte; el odre lleva agua de viaje (6b) y es el primer recipiente.
- *Reemplaza:* `hide` del almacén de la Edad de Piedra pasa a ser la pila de cuero crudo.
- *Historia:* "{n} ahumó una piel para que no oliera y no se pudrió".
- *Momento:* con el primer odre que sale lleno ("{n} sale con agua en un odre").
- *Dibujos:* bastidor con piel (objeto, 2 variantes), pose de raspar, odre (mano y cinto).
- *Costo:* nada nuevo: se reemplaza un contador por una pila.

**E3 · Mango con resina** (`mango_resina`)
- *Vista:* las herramientas pasan a tener **mango oscuro** con un nudo de resina; un **pote de resina** humeando junto al rincón de tallado.
- *Mecánica:* sin resina, en lugares húmedos las herramientas se **sueltan del mango** (un desgaste extra con aviso: "En la galería húmeda los mangos se aflojan"); con resina no.
- *Reemplaza:* el mango atado solo con tendón, que queda para lo seco. Si se olvida, vuelve a aflojarse.
- *Historia:* chispa del enunciado; gancho: la herramienta que se soltó del mango en plena caza.
- *Momento:* sin momento (mejora de algo que ya se ve).
- *Dibujos:* variante de mango en las manos (1 píxel oscuro), pote de resina (objeto).
- *Costo:* un factor en el desgaste según la humedad de la casilla (ya existe en el agua de la 6b).

**E4 · Mimbre que guarda** (`cesteria`)
- *Vista:* el **rincón de cestería** con varas en remojo; **canastos** en la despensa; el recolector y el granjero con **cesto grande** a la espalda; la **nasa** en la orilla (6b).
- *Mecánica:* el cesto de cosecha y de recolección dobla lo que se lleva por viaje; el canasto guarda lo seco (grano, hongos secos) pero se moja; primer recipiente liviano, antes que la vasija, como en la historia.
- *Reemplaza:* el cesto de mano de "Ojo para los hongos" queda para los niños. Si se olvida, los cestos se deshacen y se vuelve a cargar a mano.
- *Historia:* chispa del enunciado; mito "el primer cesto lo tejió una araña para una niña"; gancho: el cesto que se mojó con la semilla.
- *Momento:* "{n} vuelve del campo con el primer canasto lleno".
- *Dibujos:* rincón con varas en remojo (objeto), canasto (3 tamaños), cesto a la espalda (capa), pose de tejer mimbre.
- *Costo:* una forma más; el viaje con más carga baja la cantidad de viajes (ahorra).

**E5 · Corteza que cura** (`curtido`)
- *Vista:* la **curtiduría**: tinas de barro con agua oscura y pieles colgando, **lejos** de las casas, con una nube verde pálida de olor que se ve sobre ella; el **delantal de cuero** del herrero y del alfarero; **calzado**.
- *Mecánica:* el cuero crudo se vuelve **cuero curtido** en tandas de días (trabajo de taller); el cuero curtido no se pudre; calzado y delantal protegen (menos heridas en la fragua y el alfar, menos frío en los pies). **El olor**: la curtiduría da pensamiento malo a quien vive o come cerca, así que la colonia la propone **afuera** (carta) y el jugador elige dónde, como el humo (6b).
- *Reemplaza:* el cuero crudo para lo que se moja. Si se olvida, las tinas quedan secas y el cuero se vuelve a pudrir.
- *Historia:* chispa del enunciado; los curtidores son los primeros que viven "afuera" (semilla de clase en la fase 7); gancho "La curtiduría y la boda".
- *Momento:* "{n} saca el primer cuero curtido de la tina".
- *Dibujos:* curtiduría (objeto 2 × 1, tinas y pieles), nube de olor (partícula verde pálido), delantal (capa), calzado (2 píxeles).
- *Costo:* un taller; el olor es un radio fijo que se mira al poner y al dormir (sin cálculo por tick).

**E6 · Piedra que gira** (`huso`)
- *Vista:* el **huso** girando en la mano de quien camina o descansa (pose de hilar en ratos libres, animada en 2 cuadros); ovillos en el estante.
- *Mecánica:* el hilo (intermedio) se hace **en ratos libres**, caminando o en la velada, de la fibra que se junta o de la **lana** del corral (los hozadores dan pelo duro; animales nuevos en las eras siguientes); si no hay fibra, `sirve` dice por qué no sirve todavía.
- *Reemplaza:* la cuerda trenzada para lo fino.
- *Historia:* chispa "{n} hizo girar una piedra agujereada colgada de una hebra"; mito "el huso es la rueda más vieja".
- *Momento:* "{n} hila el primer ovillo".
- *Dibujos:* huso (mano, 2 cuadros), ovillo (estante).
- *Costo:* un trabajo de ratos libres, sin camino propio.

**E7 · Hilos colgados** (`telar`)
- *Vista:* el **telar de pesas** apoyado en la pared (objeto 1 × 2 con piedras colgando abajo), la tejedora de pie; **mantas** en las camas; ropa de tela, más liviana, donde hace calor.
- *Mecánica:* tela (intermedio) para ropa, mantas (la cama abriga más y sube el tramo del cuarto de la 6a), cortinas mejores, velas y bolsas. Las pesas de telar quedan en las ruinas (exposición).
- *Reemplaza:* la ropa de piel en lo caliente; la piel sigue en el frío. Si se olvida, el telar queda con su tela a medio hacer.
- *Historia:* chispa del enunciado; la primera manta con el motivo de la cultura tiene nombre.
- *Momento:* "{n} corta la primera tela del telar".
- *Dibujos:* telar de pesas (objeto, 2 cuadros), pose de tejer de pie, manta (variante de cama), ropa de tela (capa, 6 colores con el tinte).
- *Costo:* una máquina quieta.

**E8 · Madera que encaja** (`carpinteria`)
- *Vista:* el **banco de carpintero** con virutas en el suelo y la **azuela** en la mano; los cuartos se llenan de **mesas, bancos, arcones, camas y estantes** de madera con el tinte de su madera.
- *Mecánica:* los muebles hacen los cuartos (la función se deduce de lo que tienen, cimiento 13d) y su calidad sube el tramo; el **banco de trabajo** en un taller da +2 de lugar (regla 5) y es la carta más común de los artesanos; la madera verde es material malo (−3) y hay que dejarla secar (un montón de tablas que se ve).
- *Reemplaza:* los bancos de piedra para lo que se mueve. Si se olvida, los muebles quedan y nadie los arregla.
- *Historia:* chispa del enunciado; la primera mesa del comedor tiene nombre y es donde se firman las cosas importantes (fase 7).
- *Momento:* "{n} termina la primera mesa de la colonia".
- *Dibujos:* banco de carpintero (objeto), virutas, azuela (mano), mesa, banco, arcón, cama, estante (4 maderas × 2 calidades a la vista), montón de tablas secándose.
- *Costo:* los muebles son objetos de casilla de la 6e.

**E9 · La marca del que hace** (`marca_autor`)
- *Vista:* la **marca** de cada artesano (glifo 5 × 5) en el fondo de sus piezas y en su ficha; en la tarjeta de la pieza, la marca grande con el nombre.
- *Mecánica:* regla 9; el origen y la firma viajan con la pieza (comercio); las piezas firmadas de un mismo autor se juntan en su biografía.
- *Reemplaza:* las piezas sin dueño. Si se olvida, las piezas nuevas salen sin marca y las viejas la conservan.
- *Historia:* chispa del enunciado; la marca la elige el artesano con su gusto (sale de su nombre); las runas (B11) nacen de estas marcas.
- *Momento:* "{n} graba su marca en una pieza".
- *Dibujos:* generador de glifos 5 × 5 (reglas por cultura: trazos rectos o curvos según la lengua).
- *Costo:* 2 bytes por persona (la semilla de su glifo).

**E10 · Manos junto a manos** (`taller_aprendiz`)
- *Vista:* el **aprendiz** junto al maestro con la pose de mirar y alcanzar; los **niños** jugando a hacer vasijitas y cestitos en el suelo del taller.
- *Mecánica:* regla 12d: aprendiz formal con experiencia ×1,5, piezas de la reserva con la marca del taller; la colonia propone aprendices sola (carta) cuando un oficio tiene un solo portador ("Si muere Hilda, nadie sabe vidriar: ¿le damos un aprendiz?"), que es la defensa contra perder el saber (cimiento 14).
- *Reemplaza:* el aprender solo mirando. Si se olvida, los talleres siguen pero nadie toma aprendices.
- *Historia:* chispa del enunciado; los lazos maestro y aprendiz son relaciones (como amistad) que la crónica cuenta en las biografías.
- *Momento:* "{n} toma a {m} de aprendiz".
- *Dibujos:* pose de mirar y alcanzar; vasijita y cestito de juguete.
- *Costo:* un campo "maestro" por persona N0 (4 bytes).

**E11 · Barro que no bebe** (`vidriado`)
- *Vista:* las vasijas **brillan** (sprite con reflejo) con el color de la ceniza de cada leña; **cántaros vidriados** en la despensa con aceite y salmuera; la alfarera esparciendo ceniza.
- *Mecánica:* vidriar es una segunda cocción con **ceniza** (la de las hogueras: compite con la del huerto, la decisión que anuncia la ficha de "Ceniza en la tierra"); el cierre del barro sube a 3: abre **conservas líquidas** y guardar agua sin que se pierda. Con plomo (Gremios †) brilla más y enferma: suceso raro.
- *Reemplaza:* la vasija sin vidriar para lo seco. Si se olvida, las vidriadas quedan; las nuevas rezuman.
- *Historia:* chispa del enunciado; concepto "barro que no bebe"; mito "la ceniza es el fuego que se quedó a vivir en la vasija".
- *Momento:* "{n} saca del horno la primera vasija vidriada" + brillo.
- *Dibujos:* vasija y cántaro vidriados (3 colores de ceniza), pose de esparcir ceniza (ya en H2).
- *Costo:* una forma y una cocción más.

**E12 · Arco que gira** (`torno_arco`)
- *Vista:* el **torno de arco** del carpintero (objeto con la cuerda que va y viene, 2 cuadros); cuencos y platos de madera en la mesa; patas torneadas en los muebles.
- *Mecánica:* piezas de madera parejas: las ruedas, ejes, husos y patas de mueble salen con +2 de lugar; la vajilla de madera no se rompe al caer (contra la de barro).
- *Reemplaza:* tallar la madera a mano para lo redondo.
- *Historia:* chispa del enunciado; gancho: la cuerda del arco que se corta y salta.
- *Momento:* "{n} tornea el primer cuenco de madera".
- *Dibujos:* torno de arco (objeto, 2 cuadros), cuenco y plato de madera, pata torneada (variante de mueble).
- *Costo:* un objeto de casilla animado solo en pantalla.

**E13 · Raíz que tiñe** (`tinte`)
- *Vista:* **tinas de color** y madejas colgadas a secar; la ropa de la colonia toma **colores** (el preferido de la cultura primero).
- *Mecánica:* el tinte es un **adorno** con su calidad (como en Dwarf Fortress): sube el valor y el ánimo de quien lo lleva si le gusta el color. El color **marca** a quién pertenece cada uno (familia, oficio, rango): en la fase 7, las **leyes de colores** ("solo el consejo lleva el rojo") son una decisión con facciones.
- *Reemplaza:* la ropa de color natural, que queda para el trabajo. Si se olvida, la ropa se destiñe con los años.
- *Historia:* chispa del enunciado; el primer color propio tiene nombre en la lengua y se vuelve el color de la colonia en las banderas de la fase 9.
- *Momento:* "{n} cuelga la primera madeja teñida".
- *Dibujos:* tina de tinte (3 colores), madejas colgadas, paleta de 6 colores de ropa.
- *Costo:* un byte de color en las pilas de ropa (entra en el estilo).

**E14 · Arena que llora** (`cuentas_vidrio`)
- *Vista:* **cuentas de vidrio** de colores en los collares; un crisol pequeño junto a la fundición.
- *Mecánica:* el vidrio en bruto sale de arena y ceniza en el horno de fundir; las cuentas son el primer **lujo hecho de lo que no vale** (arena): el mejor bien de caravana de una colonia sin plata; pide arena (`sirve`).
- *Reemplaza:* las cuentas de hueso para quien puede.
- *Historia:* chispa del enunciado; mito "el vidrio son lágrimas de la arena que el fuego hizo llorar".
- *Momento:* "{n} saca una gota de vidrio del crisol".
- *Dibujos:* cuentas (adorno, 4 colores), crisol (objeto).
- *Costo:* una forma.

**E15 · Duelas y aros** (`tonel`)
- *Vista:* **toneles** en la despensa y sobre los carros; el tonelero con el aro y el martillo; cubos de madera en el pozo.
- *Mecánica:* el tonel guarda líquidos y conservas a granel (20 raciones), **rueda** (se carga en el carro sin romperse, a diferencia de la tinaja) y es la carga natural de las caravanas; el **cubo** saca agua del pozo más rápido.
- *Reemplaza:* la tinaja de barro para viajar; queda para lo que no se mueve.
- *Historia:* chispa del enunciado; gancho: el tonel que rodó por la rampa.
- *Momento:* "{n} cierra el primer tonel".
- *Dibujos:* tonel (objeto y carga de carro), cubo, aro (mano), pose de calzar aros.
- *Costo:* una forma; la carga del carro es un tipo más de carga.

**E16 · Aliento que da forma** (`soplado`)
- *Vista:* el **horno del vidriero** con la boca roja y el soplador con la caña (pose de soplar, la gota que se infla); **botellas** y **vasos** en las mesas; más tarde, lámparas con vidrio (luz más limpia).
- *Mecánica:* botellas (guardan y se ve lo que hay adentro: la despensa sabe más, como el saber que revela), vasos (lujo de mesa), vidrio de lámpara (luz sin humo en lo hondo, de la mano de la energía); el vidriero es un oficio caro y caliente (heridas de quemadura si es torpe).
- *Reemplaza:* las cuentas como único vidrio.
- *Historia:* chispa del enunciado; los vidrieros guardan el oficio (secreto desde los Gremios); la primera botella clara tiene nombre.
- *Momento:* "{n} sopla la primera botella".
- *Dibujos:* horno de vidrio (objeto, 2 cuadros), caña de soplar (mano), pose de soplar, botella, vaso, lámpara.
- *Costo:* un taller.

**E17 · Pieza de prueba** (`pieza_prueba`)
- *Vista:* la **pieza de prueba** en un nicho del taller con su nombre; el maestro nuevo con un distintivo en la ficha (su marca con borde).
- *Mecánica:* regla 12e: carta "{n} quiere hacer su pieza de prueba" (dar el material bueno o esperar); con título, enseña a dos aprendices y gana lugar en la sociedad; la pieza queda del taller (no se vende sin carta).
- *Reemplaza:* el maestro de hecho por el maestro **nombrado**. Si se olvida, ya no se nombran maestros nuevos.
- *Historia:* chispa del enunciado; la pieza fallida también queda en la crónica; los títulos entran en las biografías.
- *Momento:* "{n} presenta su pieza de prueba" + el veredicto.
- *Dibujos:* nicho con pieza (objeto), borde de maestro en la marca.
- *Costo:* una carta por persona cuando cumple; nada por tick.

**E18 · Sello de ley** (`sello_gremio`)
- *Vista:* un **sello** junto a la marca en lo que sale de los talleres del gremio; el **barrio de talleres** con su enseña.
- *Mecánica:* lo sellado se paga mejor afuera (gancho del comercio) y solo sale si es bueno o mejor (lo que no llega se vende sin sello o se rehace); el gremio pide **monopolio** del oficio en la ciudad (carta de la fase 7: dar o no) y guarda secretos.
- *Reemplaza:* la confianza en la marca de cada uno.
- *Historia:* chispa del enunciado; gancho "El sello falso".
- *Momento:* "El gremio de {oficio} sella su primera tanda".
- *Dibujos:* sello (9 × 9), enseña del gremio (objeto).
- *Costo:* un bit por pila.

**E19 · Barro que suena** (`gres`)
- *Vista:* vajilla gris y dura que **suena** al tocarla (sonido propio); el horno del alfarero más alto, con su fuelle de rueda.
- *Mecánica:* loza que no rezuma sin vidriar y **casi no se rompe** (menos roturas en temblores); pide más calor (fuelle de rueda) y más leña.
- *Reemplaza:* la vasija vidriada para lo de todos los días.
- *Historia:* chispa del enunciado; el primer juego de vajilla de gres es regalo de bodas del líder.
- *Momento:* "{n} hace sonar la primera vasija de gres".
- *Dibujos:* vasija y vajilla de gres, horno alto de alfarero (variante).
- *Costo:* una forma.

**E20 · Costura que brilla** (`remiendo_oro`)
- *Vista:* las piezas rotas y arregladas llevan **costuras brillantes** de bronce o de plata.
- *Mecánica:* una pieza con nombre rota puede **remendarse a la vista**: vuelve con su historia y **vale más** que antes (×1,25); el dueño y el autor no sienten la pérdida.
- *Reemplaza:* tirar lo roto. Si se olvida, lo roto vuelve a ser tiesto.
- *Historia:* chispa del enunciado; idea propia de que la rotura es parte de la historia de la cosa, como en la historia real.
- *Momento:* "{n} remienda {pieza} con bronce".
- *Dibujos:* costura brillante (variante de cada recipiente y adorno).
- *Costo:* un trabajo.

**E21 · Cien iguales** (`calibre`)
- *Vista:* el **calibre** y las plantillas colgadas en el taller; filas de piezas **iguales** en el estante.
- *Mecánica:* las piezas comunes salen más rápido y **parejas** (la suerte deja de mover el grado: siempre común o buena); las piezas de máquina se **cambian entre sí** (una rueda rota se cambia por otra del estante, sin hacerla a medida). El maestro sigue haciendo lo fino aparte.
- *Reemplaza:* la pieza a medida para lo de todos los días.
- *Historia:* chispa del enunciado; los artesanos viejos desconfían (pensamiento "Lo hecho con calibre no tiene alma").
- *Momento:* "{n} hace la primera tanda de cien iguales".
- *Dibujos:* calibre (mano), plantillas (objeto), estante en fila.
- *Costo:* menos tiradas que antes.

**E22 · Taller de ejes** (`taller_ejes`)
- *Vista:* **correas y ejes** que giran sobre los talleres, movidos por la máquina; humo; el maestro con su mesa aparte.
- *Mecánica:* un taller movido hace tres veces más piezas comunes con la mitad de manos; los oficios de mano pierden trabajo (crisis de era, como en "Eras futuras": la bestia y los mineros); lo hecho a mano de maestro se vuelve **lujo** con más valor afuera.
- *Reemplaza:* el taller de mano para lo común.
- *Historia:* chispa del enunciado; mito "el taller tiene un corazón de fuego".
- *Momento:* "Las correas del taller de {lugar} giran por primera vez".
- *Dibujos:* ejes y correas (objeto animado), máquina de taller.
- *Costo:* una máquina en la red de fuerza.

### Encargo de dibujos

Todo sigue `docs/experiencia/visual.md` (12 × 12, silueta propia, el color solo refuerza) y las familias de "El arte: familias de sprites nuevas".

| Familia | Qué | Cuántos |
| --- | --- | --- |
| Lo que llevan (mano) | Aguja, raspador, azuela, hacha, hoz, azada, sierra, martillo de herrero, tenazas, caña de soplar, huso, calibre, aro | 13 formas × tinte de material (8) × brillo (3), compuestas en la hoja |
| Lo que llevan (cuerpo) | Abrigo de piel, ropa de tela (6 colores), delantal de cuero, calzado, ropa raída, collar (hueso, cobre, vidrio, ámbar), cesto a la espalda, odre | ~14 capas |
| Poses | Coser, raspar, tejer mimbre, hilar caminando, tejer de pie, aserrar, soplar vidrio, calzar aros, mirar y alcanzar (aprendiz) | 9 |
| Objetos de casilla | Estante en 5 niveles × 7 familias; bastidor de pieles; rincón de cestería; curtiduría; telar de pesas; banco de carpintero; torno de arco; tinas de tinte; crisol; horno de vidrio; nicho con pieza; enseña del gremio; ejes y correas; montones de tiestos, chatarra y tablas | ~25 |
| Recipientes y muebles | Cesto, canasto (3 tamaños), odre, vasija a mano, torneada, vidriada (3 colores), gres, tinaja, tonel, cubo, botella, vaso; mesa, banco, arcón, cama, estante, silla (4 maderas) | ~30 |
| Interfaz | 5 marcas de grado, 7 íconos de familia, glifos de marca (generador), sello, chispa de mano encendida, barra de desgaste de 4 tramos | ~16 y un generador |
| Partículas | Olor de curtiduría, gota de vidrio, chispa de mano encendida | 3 |

### Qué cuesta en el teléfono

Con la escala de siempre (500 N0 + 10 000 N1, varias ciudades). La estructura de datos propuesta:

- **Pilas** (lo común): una clave de 32 bits por clase de cosa: forma (8 bits), material (6), calidad (3), estilo (6: cultura, como la lengua), tinte (3), desgaste en tramo (2: nuevo, usado, gastado, por romperse), sellado (1), ajeno (1: hecho afuera), libre (2). Si un mundo tiene más de 63 culturas, la clave pasa a dos palabras. Por ciudad, dos arreglos ordenados (`Uint32Array` de claves y de cuentas) con búsqueda binaria: unas pocas centenas de clases por ciudad (2 KB). **Mover, gastar y contar es sumar y restar**: ningún objeto por vasija. Lo que está en uso en un lugar (vasijas de la despensa, muebles de un cuarto) son los **objetos de casilla** de la 6e (8 bytes) más 2 bytes de material y calidad.
- **Lo que lleva cada uno** (N0): tres huecos por colono en estructura de arreglos: herramienta (forma, material, calidad, desgaste `u16`, pieza `u32` o 0), ropa (forma, material, calidad, color, desgaste) y adorno (clave corta `u16`, pieza `u32`): unos 24 bytes × 500 = **12 KB**. Reemplaza a `toolDur` (la migración: `toolDur > 0` → herramienta de piedra común con ese desgaste; `tools` → pila de herramientas de piedra comunes).
- **Costumbre** por persona: 7 bytes (uno por familia); **marca**: 2 bytes; **maestro**: 4 bytes. Unos 13 bytes × los vivos con detalle.
- **Piezas con nombre**: arreglos crecientes de ~32 bytes (forma, material, calidad, estilo, autor, año, ciudad, nombre en el registro de la lengua, dueño, estado, cuatro dueños previos en un anillo); sus hechos van a la crónica (que ya no tiene tope). Una partida larga junta unas 2000 a 3000: **~100 KB** como mucho. Como la crónica, las piezas **sin dueño vivo, sin hechos importantes y que no son obra** se funden en la pila de su clase después de 50 años (el nombre queda en la crónica).
- **N1 y ciudades dormidas:** las cuadrillas N1 no tienen huecos: su rendimiento lee la **dotación** del barrio (herramientas de la pila ÷ trabajadores, y su calidad media), un multiplicador que es consecuencia de lo que se ve en el estante; gastan la pila a una tasa. Las ciudades dormidas producen y gastan por tasa con acumuladores enteros por grado (determinista, sin tiradas por pieza).
- **Por tick:** nada nuevo. Hacer una pieza es un trabajo del tablero (como tallar hoy); la calidad se calcula **una vez al terminar** (O(1)); el desgaste se descuenta en el gancho que ya existe; las reservas se recalculan **una vez por día** en la pasada de 24 tajadas; la mano encendida es una tirada por persona en la pasada diaria del ánimo. Meta: **menos de 0,02 ms por tick de media** extra y **menos de 0,1 ms por cuadro**, medido en `bench.html`.
- **Dibujo:** la mano pasa a una clave propia, `A_GEAR` (16 bits; `AGENT_STRIDE` de 8 a 9; decidido al cerrar la fase 6, detalle en la ficha "De la mano de hoy a la mano de la 6g"), y libera los 5 bits de `A_FLAGS`; las hojas de enano se cachean por clave con un tope (las combinaciones a la vista son pocas). Los estantes y los muebles se hornean en los mosaicos (6c) y solo cuestan al cambiar de nivel.
- **Guardado:** bloque `elaboracion` con su `FORMAT` (pilas por ciudad, huecos por colono, costumbre, piezas). Una partida vieja sin bloque empieza con la migración de `toolDur` y `tools` y con las obras de `st.artifacts` como piezas con nombre. Con 3000 piezas y 500 colonos: unos 120 KB antes de comprimir.
- **Lo que evitamos de Dwarf Fortress:** cada vaso una entidad que hay que acarrear, buscar y dibujar. Aquí el acarreo mueve **cargas** (hasta N piezas de una pila por viaje) y la búsqueda es "¿hay de esta clase en el estante más cercano?".

### En qué fase entra

- **6g, nueva: Hecho a mano.** Después de cerrar la 6e (mano y objetos de casilla) y el tramo 2 de la 6a (talleres deducidos y calidad de cuartos); puede ir en paralelo con la 6f (recipientes y herramientas del granjero se coordinan con ella) y con la 6b (odre, cántaro, cubo, nasa). Antes de la 7.
  - **Tramo 1: herramientas y recipientes.** Formas como datos; materiales de objeto con sus seis propiedades; calidad con causa y su porqué; los huecos por colono (migración de `toolDur`); desgaste en cuatro tramos con aviso y reparar; restos (tiestos y chamota); pilas por ciudad; reservas de herramientas, cestos y vasijas con su estante y su ajuste de tres niveles; "Lo raro no se gasta solo"; Lasca y filo, Barro cocido, Piedra pulida y Cuerda trenzada con su `seVe` de elaboración; E2 a E4 (E1, "Ojo en el hueso", pasa al tramo 2 con la ropa: decisión "Fase 6 cerrada (completa)"). *Listo cuando:* sin órdenes del jugador, en 20 semillas, desde el día 30 al menos 9 de cada 10 trabajadores llevan la herramienta de su oficio y la despensa tiene las vasijas que pide (±20 %); toda pieza dice sus dos causas y la que restó sin mentir; un artesano de nivel 12 con taller completo hace fino o mejor la mitad de las veces (±10 puntos) y uno de nivel 3 casi nunca pasa de común; la mano muestra el material y el brillo en una captura; y el costo cumple la meta en el teléfono.
  - **Tramo 2: ropa, muebles, oficios y piezas con nombre.** Curtido, huso, telar, carpintería, marca del autor y aprendices (E1 y E5 a E10); ropa con frío y raída; muebles en los cuartos de la 6a; costumbre y títulos; aprender junto a alguien mejor; piezas con nombre, firma y estilo de la cultura; el registro de piezas reemplaza a `st.artifacts`; mano encendida y arrebato con el material de su oficio; la pestaña Hecho a mano, la tarjeta del taller y el encargo de tres toques; las cartas de los artesanos; hecho `Pieza` en la crónica. *Listo cuando:* en la estrategia normal el jugador toca la elaboración **como mucho una vez por día de juego** de media (encargos y cartas) y la colonia no se queda sin abrigos ni herramientas sin un aviso antes; cada pieza con nombre tiene autor, marca, año y al menos un hecho; en 20 semillas aparece al menos una pieza con nombre heredada o perdida en 30 años; la prueba de `seVe` pasa para todo lo nuevo; y el costo cumple la meta.
- **7c (tratos, del comercio):** su tramo 1 (objetos con valor) va con el tramo 1 de la 6g o justo después: necesita pilas, calidad, origen y estilo.
- **6d (sucesos raros):** los ganchos de "Sucesos raros" entran cuando la 6g tenga piezas y talleres; la 6d puede leer objetos desde su tramo de objetos.
- **7 (sociedad):** dueños de talleres como clase, gremios como facción, leyes de colores (tinte), los curtidores "afuera", herencia de herramientas, sello y monopolio.
- **7b (varias ciudades) y el comercio:** pilas por ciudad, envíos, especialidades por lugar, estilo que deriva, y los ganchos del comercio (valor, origen, firma, bien de caravana).
- **9 (guerra):** armas y armaduras con calidad y material, armar a la gente como decisión.
- **10 (eras 3 a 6):** E11 a E21 con sus eras, más la calidad de las máquinas de "Eras futuras" (rueda, muela, fuelle).
- **11 (eras 7 a 9):** E22 y lo que sigue.

### Lo primero que se puede implementar

1. **El material y la calidad de las herramientas de piedra**, sin cambiar nada más: los huecos por colono reemplazan a `toolDur` (con la migración), la calidad con su porqué al tallar, el tinte de pedernal, obsidiana y hueso con su brillo en la mano, y el aviso de "por romperse". Toca `stoneage.ts`, `hand.ts` y `dwarf.ts`.
2. **Vasijas como cosas:** la pila de vasijas, la fosa de cocción, el estante de la despensa con su reserva y las roturas; el −40 % de "Barro cocido" pasa a salir de las vasijas que hay.
3. **El cesto** (E4) y el **odre** (E2): los dos recipientes más baratos y que más cambian (cosecha y agua).
4. **La tarjeta del taller** con "lo que le falta" y el ajuste de tres niveles de cada reserva.

### Fichas finas del tramo 1: herramientas y recipientes

Las escribió el agente de vista y profundidad el 19 de diciembre de 2026, al cerrar la fase 6 y **antes del código de la 6g** (cimiento 19). Completan las reglas, las fichas de sistema (S1 a S3) y las de los descubrimientos (E2 a E4) de arriba sin cambiarlas, salvo donde se dice **"Propuesta"**. Dicen qué se ve a 384 px, qué dice cada texto, qué queda contado y qué pasa si se olvida. Las coordinan con lo que **ya existe**: la mano de la 6e (`Hand` en `src/art/dwarf.ts`, elegida en `src/client/hand.ts`), las vasijas y la repisa junto al fuego de la 6e (`systems/vista.ts`: `OBJ_VASIJAS`, `OBJ_ESTANTES`), el rincón de tallado de la 6a, el granjero y el semillero de la 6f (`systems/huertos.ts`) y el agua de la 6b (sed ligera, pozo, nasa, riego a mano). Los textos son propuestas para `src/content/formas.ts` (nuevo), `src/content/vista.ts` (`PRIMERA_VEZ`), `src/content/cronica.ts` y `src/content/saber.ts` (`seVe`). Límites: carta 31 + 120 letras; línea de tarjeta 52.

**Lo que se miró para estas fichas.** En el código: hoy la mano dice **lo que sabe la persona**, no lo que lleva (el pico pulido sale de `knows("piedra_pulida")`, la punta negra de `knows("punta_endurecida")`); `toolDur` es un número por colono sin material ni autor; las vasijas de la 6e aparecen solas, una por día, sin que nadie las haga; el riego a mano de la 6f ya habla de "la vasija llena" (`tuning.ts`, `REGAR_POR_CASILLA`) aunque nadie sepa barro; el pozo saca "el primer balde" (`PRIMERA_VEZ.galeria`) y no hay balde; la nasa pide "Cuerda trenzada" (en el diseño la abría "Mimbre que guarda"); el granjero no tiene mano (CIE6-15). En la historia real: hoces de lascas de piedra engastadas en un mango de hueso o madera (natufienses del Levante, hacia 12 000 a. C.); palos de cavar con peso de piedra perforada; odres de piel cosida, y cubos de cuero para sacar agua de pozos antes que los de madera con duelas; cestos antes que vasijas para quien camina (ya en las reglas). Todo lo que sigue es propio.

#### 1. Cómo se lee a 384 px

- **La forma dice qué es; el tinte, de qué; el brillo, qué tan bueno; la mella, cuánto le queda.** En la hoja de 12 × 12 del enano, la herramienta ocupa 3 columnas (como hoy). Cada forma tiene **silueta propia** (pico en arco, azada en ángulo recto, hoz curva, lanza recta, arpón con púa, raspador en abanico corto, percutor redondo). El material es **el tinte de la cabeza** (el mango es siempre madera o hueso): obsidiana casi negra con un píxel de reflejo, cuarcita gris clara, piedra común gris parda, hueso crema, piedra pulida gris clara con punta blanca (la de hoy), madera endurecida negra en la punta (la de hoy). En gris se separan por **luminancia en escalones de al menos un cuarto** (obsidiana 15 %, piedra común 45 %, cuarcita 70 %, hueso 85 %) y, entre los claros, por forma (el hueso solo hace arpón, aguja y punzón).
- **El grado en el sprite es solo para lo bueno:** fino, un píxel blanco en el filo; de maestro, borde claro de 1 px en la cabeza; obra (tramo 2), resplandor suave. Tosco, común y bueno se ven iguales en la mano: la palabra está en la tarjeta. Así una captura de la colonia dice "aquí hay maestros" sin ruido.
- **La mella se ve antes del aviso:** usado, igual que nuevo; **gastado**, la cabeza 1 px más corta; **por romperse**, más corta y con un píxel oscuro de grieta. Remendada (tramo 1: atada de nuevo), una vuelta de cuerda color paja en el mango.
- **Lo que se guarda se ve en su lugar, en cinco niveles** (vacío, poco, la mitad, casi, lleno contra la reserva): la **repisa** del rincón de tallado con picos y lanzas apoyados, las **vasijas** de la despensa (el objeto de la 6e, que ya crece de a una), los **canastos** junto al semillero. Ningún número en el mapa: el número está en la tarjeta.

#### 2. De la mano de hoy a la mano de la 6g

La mano deja de salir de lo que la persona **sabe** y pasa a salir de lo que **lleva** (su hueco de herramienta, regla 17). Lo que se sabe sigue importando: **hacerla** pide el saber; **usarla**, no (regla 6 de "Descubrimientos que se ven": quien no sabe endurecer puntas caza con la lanza endurecida que otro hizo).

| Mano de hoy (`Hand`) | Sale hoy de | En la 6g | Material y grado |
| --- | --- | --- | --- |
| `a_mano` (1) | Sin `toolDur` | Igual: sin herramienta en su hueco | — |
| `pico_lasca` (2), `pico_pulido` (3) | Tener herramienta; saber Piedra pulida | **Pico** (forma) con su material: lasca de obsidiana, cuarcita o piedra común; pulido (material "piedra pulida") | Tinte y brillo del hueco |
| `lanza` (4), `lanza_endurecida` (5), `lanza_palo` (6) | Tener herramienta; saber Punta endurecida | **Lanza** con punta de lasca, de madera endurecida o de palo | Tinte de la punta |
| `arpon` (7), `arpon_cuerda` (8) | Saber Arpón y Cuerda | **Arpón** de hueso; "con cuerda" es un atributo del hueco (cuerda atada: no se pierde con el pez grande) | Crema; grado |
| `espeton` (9) | Cocinar junto al fuego | Igual (no es pieza: es un palo) | — |
| `percutor` (10) | Tallar | **Percutor** (piedra redonda): es la herramienta del tallador y su grado entra en los puntos de mano (regla 5) | Tinte; grado |
| `cesto` (11) | Saber Ojo para los hongos | **Cesto de mano** (pila de cestos, G5) | Fibra; grado |
| `haz` (12), `palo_cavar` (13), `cargar` (14), `cargar_presa` (15), `soplar` (16) | Trabajo o pose | Igual (poses, no piezas) | — |
| — (nuevas) | — | **Azada**, **hoz**, **raspador**, **vasija de agua** (en la cabeza), **pozal** (pose de tirar de la cuerda), **odre** (capa al cinto, no mano) | Ver fichas |

**Decidido al cerrar la fase 6 (transporte):** la mano completa pasa a un valor propio por colono en la foto, `A_GEAR` (`AGENT_STRIDE` de 8 a 9: 2 bytes más por colono visible): forma 6 bits, material 4, grado a la vista 2 (nada, fino, de maestro, obra), tramo 2, remendada 1. Los 5 bits de mano de `A_FLAGS` quedan libres, y eso resuelve CIE6-16. Las hojas de enano se cachean por esa clave con un tope de 24 filas por hoja (si se pasa, el tinte cae al de su familia).

#### 3. Las fichas

**G1 · La herramienta de piedra con material y grado** (Lasca y filo, existe)
- *Vista:* el pico, la lanza, el raspador y el percutor con el tinte de su piedra y, si es fino o mejor, su brillo (sección 1). En la ficha de la persona: "Lleva: pico de cuarcita, bueno, de Orla (usado)".
- *Mecánica:* la piedra **la escoge el tallador sola** entre la que hay en el almacén por casilla cavada (`sim.mined` por `Mat`): obsidiana o cuarcita son material **escogido** (+2), basalto, pizarra, diorita y gneis **común** (0), arenisca, conglomerado, toba, caliza y granito **malo** (−3: se desgranan). **El lugar decide qué tan buenas salen** sin que el jugador elija nada (cimiento 9). Los puntos de mano del tramo 1 son los de la regla 5 **sin costumbre ni gusto** (llegan en el tramo 2): nivel, percutor, lugar (al aire −2, junto al fuego −1, en el rincón de tallado de la 6a 0, con repisa y piedra a mano +1), material, ánimo y suerte (±2, dicha).
- *Reemplaza:* `tools` y `toolDur` (migración de la regla 17: cada `toolDur > 0` es un pico o lanza de piedra común, común, con ese desgaste; `tools` es la pila de comunes). Las manos de hoy que salían del saber pasan a salir de la pieza (sección 2).
- *Pérdida:* si se olvida Lasca y filo, las herramientas siguen hasta romperse; la repisa se vacía de a una y su tarjeta dice "Nadie sabe tallar: quedan 4 (2 gastadas)"; al final se cava **a mano** (la pose de hoy). Se ve venir en la mella de cada mano.
- *Historia:* la primera herramienta **fina** y la primera **de maestro** de la colonia son hechos de la crónica (sección 7); "la primera lasca de obsidiana" si el lugar la tiene.
- *Momento:* "{n} talla la primera lasca fina de la colonia" (la primera fina, no la primera pieza: la primera ya la trajo la expedición).

**G2 · Desgaste en cuatro tramos, atar de nuevo y restos** (S3 en el tramo 1)
- *Vista:* la mella (sección 1); en la ficha, una barra de cuatro tramos; en "por romperse", el aviso amarillo y, en la repisa, un hueco con la silueta punteada de lo que se va a reponer.
- *Mecánica:* el desgaste ya se descuenta al trabajar (`toolDur`); ahora con su tramo. En **por romperse**, la colonia sola pone el trabajo de **atar de nuevo** (reparar del tramo 1: rehacer el filo y la atadura junto al fuego, un cuarto del material, baja un poco el máximo, se ve la vuelta de cuerda) o, si ya se ató dos veces, de reponer. Lo roto deja **resto**: la piedra vuelve como lascas al rincón (nada), el hueso como astillas, la vasija como **tiesto** (G6).
- *Reemplaza:* "A {n} se le rompió la herramienta de piedra" sin aviso: ahora el aviso llega antes ("El pico de Orla está por romperse: lo van a atar de nuevo").
- *Pérdida:* sin el saber de su forma, nadie ata de nuevo: el aviso cambia a "nadie sabe repararlo" y la mella llega hasta romperse.
- *Historia:* sin hechos (es lo de todos los días), salvo la rotura de una pieza de maestro.
- *Momento:* ninguno.

**G3 · La repisa: la reserva de herramientas que se ve** (S2 en el tramo 1)
- *Vista:* el rincón de tallado de la 6a suma una **repisa** de piedra (objeto de casilla a su lado) con las herramientas de reserva apoyadas en cinco niveles; sin rincón, la repisa va junto a la hoguera más vieja, como los objetos de la 6e. Tarjeta: "Herramientas: 5 de 8 · Picos 2 · Lanzas 2 · Azadas 1" y "Faltan 3: las tallan en ratos libres".
- *Mecánica:* la reserva es **una por trabajador de cada oficio que la usa** (minería, caza, pesca, huerto, tallado) **más una cada cinco**; reemplaza a `TOOLS_PER` = 2. Ajuste de tres niveles en la tarjeta (poco, lo justo, de sobra: lo de sobra es bien de caravana, 7c tramo 1).
- *Reemplaza:* "tallar hasta tener una cada dos". Si se olvida, la repisa se vacía y queda (resto en el mapa).
- *Historia y momento:* ninguno (rutina). En la crónica queda la **falta**: "El invierno sin picos", si la reserva estuvo vacía 10 días.

**G4 · Las herramientas del granjero** (coordina con la 6f; Lasca y filo y Hongo en la piedra)
- *Vista:* **azada** de lasca (hoja ancha en ángulo recto) para sembrar y escardar, **hoz de lascas** (curva, dientes de 1 px) para cosechar con el **cesto** al lado, **pose de cargar** (la de hoy) para rehacer la cama, y la **vasija de agua** en la cabeza o el **odre** al regar (G8). Es lo que pide CIE6-15; si CIE6-15 se hace antes de la 6g, se dibujan con estas mismas siluetas y sin tinte, y la 6g les suma material y grado.
- *Mecánica:* la herramienta del granjero entra en la condición **cuidado** del bancal: sin azada o con la azada por romperse, el cuidado baja a "justo" (75 %) y la tarjeta lo dice con la regla de siempre ("Crece al 75 %: le falta azada"); con azada fina o mejor, escarda y siembra un 10 % más rápido (regla 4, "Lo que hace su uso"). La hoz con el cesto cosecha en una tanda menos. **ECON-01 se vuelve a medir** con la 6g (20 semillas), porque el granjero sin herramienta pasa a rendir menos.
- *Reemplaza:* el granjero sin nada en la mano. Si se olvida Lasca y filo, la azada y la hoz se gastan y vuelven el palo de cavar (`palo_cavar`) y la mano.
- *Historia:* gancho para la 6d: "la hoz que se quedó en el bancal" (la encuentra un niño años después).
- *Momento:* ninguno propio (la 6f ya tiene el del primer bancal y la primera cosecha).

**G5 · El cesto y el canasto** (Ojo para los hongos, existe; Mimbre que guarda, E4)
- *Vista:* el **cesto de mano** de hoy (`cesto`) sale de la pila de cestos; con E4, el **cesto grande a la espalda** (capa de cuerpo) del recolector y del granjero que cosecha, y **canastos** junto al semillero de la 6f (que ya es "un cesto en la despensa": pasa a ser un canasto de la pila, con su grado).
- *Mecánica:* el cesto de mano lleva lo de hoy; el cesto grande, **el doble por viaje** (menos viajes); el canasto guarda lo seco pero **se moja** (una crecida o una filtración lo arruina, con aviso). La semilla en canasto corre el riesgo de siempre; en **vasija tapada** (G6) baja el riesgo del semillero (regla de "Comida, huertos y agua").
- *Reemplaza:* juntar a mano. El cesto de mano queda para los niños.
- *Pérdida:* si se olvida la cestería, los cestos se deshacen con el uso (fibra suelta en la repisa) y se vuelve a cargar a mano.
- *Historia:* mito "el primer cesto lo tejió una araña para una niña"; gancho "el cesto que se mojó con la semilla".
- *Momento:* "{n} vuelve del campo con el primer canasto lleno".

**G6 · La vasija hecha por alguien, y la fosa** (Barro cocido, existe; coordina con la 6e)
- *Vista:* la **fosa de cocción** (objeto de casilla a 2–6 casillas de la hoguera más vieja, como los de la 6e): un hoyo con ceniza que humea gris mientras cuece una tanda; la **alfarera** con barro en las manos (mano nueva: bola de barro, tinte de su arcilla) y la pose de alisar sentada; las vasijas de la despensa (el objeto `OBJ_VASIJAS` de hoy) con el **grado del mejor** a la vista y, desde el tramo 2, el motivo de la cultura.
- *Mecánica:* las vasijas **dejan de aparecer solas**: una portadora de Barro cocido con artesanía 2 o más las hace en tandas de 3 en la fosa cuando la reserva lo pide (lo crudo guardado ÷ 25, como hoy: **Decidido al cerrar la fase 6:** se queda la capacidad de 25 raciones de la 6e, para no mover ECON-01). En fosa, una de cada tanda puede **rajarse** (tosca o tiesto, más si llueve); en el **horno** de la 6e, junto al fuego vivo, no se raja y suma +1 de lugar. Material: arcilla del mapa (`Mat.Arcilla`) común; barro de charca (`Mat.Barro`) malo, "barro con piedras"; arcilla con **chamota** (tiestos molidos) escogida. El −40 % de lo que se pudre sigue siendo de las vasijas que hay (6e), ahora con su grado ("guarda más tiempo la vasija buena": dura más antes de romperse).
- *Reemplaza:* el alfarero invisible de la 6e (una vasija por día sin trabajo). La rotura de la 6e (1 en 240 por vasija y día) sigue y deja un **tiesto** (resto) en un montón junto a la despensa.
- *Pérdida:* si se olvida, las vasijas sirven hasta romperse (texto de hoy, `OBJETO.vasijas.olvidado`); la fosa queda fría y su tarjeta lo dice; los tiestos se juntan.
- *Historia:* la primera vasija tiene nombre en la lengua (gramática "obra") y entra al Libro de inventos como "primer objeto"; mito propuesto en el catálogo (la decoración dice quién vivió ahí: tramo 2).
- *Momento:* el de hoy ("{n} saca del fuego la primera vasija cocida"), ahora disparado por la primera tanda de la fosa.

**G7 · El odre y el pozal** (Piel que no se pudre, E2, Piedra Viva; coordina con la sed y el pozo de la 6b)
- *Vista:* el **odre** colgado al cinto (capa de cuerpo, 2 px pardos) de quien va a trabajar lejos del agua; el **pozal de cuero** colgando de la cuerda sobre el brocal del pozo (objeto del pozo, 2 variantes: arriba, abajo) y la **pose de tirar de la cuerda** de quien saca agua. Así el "balde" del texto de primera vez del pozo se vuelve verdad.
- *Mecánica:* **odre:** quien trabaja a más de un día de marcha del agua alcanzable (cazadores, mineros hondos, la expedición de la 7b) lleva uno y la sed ligera le aparece **un día más tarde**; solo mejora lo de hoy, nunca empeora. Reserva: uno por cada trabajador lejos del agua más uno cada cinco. **Pozal:** es lo que saca el agua del pozo; se gasta con el uso como una herramienta y se repone solo de la pila de cuero.
- *Reemplaza:* `hide` del almacén pasa a ser la pila de cuero crudo (regla de E2).
- *Pérdida:* si se olvida E2 y el pozal se rompe, el pozo **sigue regando** los huertos pegados (rezuma) pero **ya no da de beber**: aviso en "por romperse" ("El pozal del pozo está por romperse y nadie sabe hacer otro") y, si alguien tiene sed, la carta de la sed de siempre con "Abrir camino al agua" (cimiento 16).
- *Historia:* chispa "{n} ahumó una piel para que no oliera y no se pudrió"; el primer pozal no tiene nombre (es lo de todos los días).
- *Momento:* "{n} sale con agua en un odre" (el primero lleno). El del pozo sigue siendo el de la 6b.

**G8 · La vasija de agua** (Barro cocido; coordina con el riego a mano de la 6f)
- *Vista:* quien riega a mano lleva el agua **en la cabeza en una vasija** (pose nueva: brazo arriba, la vasija sobre el pelo) si la colonia tiene vasijas; si no, en **odre** (al hombro). El cántaro torneado llega con el torno (Bronce) y el cubo de duelas con el tonel (Hierro): en el tramo 1 no hay ni uno ni otro.
- *Mecánica:* el riego a mano de hoy (`REGAR_POR_CASILLA` por casilla de distancia) pasa a ser **el del odre**, así nada empeora; con vasija de agua, la mitad de ticks por casilla (lleva más agua por viaje). Una vasija de agua se rompe como las de la despensa (sale de la misma pila).
- *Reemplaza:* el riego con "la vasija llena" que hoy dice el código sin que haya vasijas.
- *Pérdida:* si se olvida el barro, se vuelve al odre cuando se rompa la última.
- *Historia y momento:* ninguno propio (la primera vasija ya tiene el suyo).

**G9 · La nasa que se gasta** (Cuerda trenzada, existe; coordina con la 6b)
- *Vista:* la nasa de hoy en el agua; con desgaste, la trampa con **mimbre roto** (1 px de hueco) en "gastado" y con el aviso en "por romperse"; rota, un montoncito de fibra en la orilla (resto).
- *Mecánica:* **Propuesta:** la nasa sigue abierta por Cuerda trenzada (como en el código; en el diseño la abría Mimbre que guarda): es una **nasa de fibra** que dura unas 30 vaciadas. Con E4 sale la **nasa de mimbre**: guarda 5 en vez de 3 y dura el doble. Quien la vacía la remienda en "gastado" si sabe trenzar.
- *Reemplaza:* la nasa eterna de hoy.
- *Pérdida:* si se olvida el trenzado, las nasas se gastan y nadie las remienda; la tarjeta de la nasa lo dice y la última rota queda en la orilla.
- *Historia y momento:* los de hoy.

**G10 · La cuerda como cosa** (Cuerda trenzada, existe)
- *Vista:* rollos de cuerda en la repisa (cinco niveles); la vuelta de cuerda en los mangos atados de nuevo (G2); la cuerda del arpón (la de hoy) y la del pozal (G7).
- *Mecánica:* la cuerda es un **intermedio** (sin grado): se trenza en ratos libres de fibra (tallos secos del huerto, como el combustible de hoy) y se gasta al atar de nuevo, al remendar nasas y al colgar el pozal. Sin cuerda, atar de nuevo usa tiras de cuero (más lento).
- *Reemplaza:* "Cuerda trenzada" como saber que solo abre otros: su `seVe.pendiente` deja de decir "solo abre otros saberes".
- *Pérdida:* los rollos se gastan y no se reponen.
- *Historia y momento:* ninguno.

**G11 · El mango con resina** (E3)
- *Vista:* el mango con **un píxel oscuro de nudo** de resina en toda herramienta atada con ella; un **pote de resina** humeando junto al rincón de tallado (objeto de casilla).
- *Mecánica:* sin resina, en una casilla húmeda (junto al agua o con filtración, lo que ya sabe la 6b) la herramienta gasta **el doble** y el aviso dice por qué ("En la galería húmeda los mangos se aflojan"); con resina, no.
- *Reemplaza:* el mango atado solo con tendón, que queda para lo seco. Si se olvida, las herramientas nuevas salen sin resina.
- *Historia:* gancho "la lanza que se soltó del mango en plena caza".
- *Momento:* ninguno (mejora de algo que se ve).

**G12 · La piedra pulida como material** (Piedra pulida, existe)
- *Vista:* el pico pulido de hoy (cabeza clara, punta blanca), ahora porque **es** de piedra pulida, no porque su dueño sepa pulir.
- *Mecánica:* el ×1,5 de duración de hoy (`herramienta_dura`) pasa a ser del material: una herramienta pulida dura ×1,5 y no se mella en la roca dura. Pulir es un paso más (el doble de trabajo): la colonia pule para la reserva de picos y azadas, no para lanzas.
- *Reemplaza:* el multiplicador de saber, que deja de existir (deuda escondida de hoy: `seVe` dice que se ve, pero el ×1,5 no se ve en ninguna pieza).
- *Pérdida:* las pulidas siguen hasta romperse; después, lasca.
- *Momento:* el de hoy ("{n} cava con el primer pico pulido"), ahora con la primera pieza pulida.

**G13 · Lo raro no se gasta solo** (regla 14, tramo 1)
- *Vista:* en la tarjeta de la repisa: "Obsidiana: 6 (rara aquí: se guarda)"; el ámbar y el cuarzo, siempre raros, con un candado chico en la fila del almacén.
- *Mecánica:* una piedra es rara **en este lugar** si la colonia cavó menos de 20 en total; la tallista no la usa sola. En el tramo 1 no hay encargo (llega en el tramo 2), así que lo raro se guarda: es lo que la 7c puede ofrecer y lo que el tramo 2 dejará encargar.
- *Pérdida, historia y momento:* ninguno.

### Fichas de vista del tramo 2 de la 6g (cimiento 19, escritas antes del código)

**G14 · El odre** (E2 "Piel que no se pudre")
- *Vista:* en la ficha de quien lo lleva: "💧 Odre de piel · lleno · usado" (o "vacío"). *Pendiente:* el odre dibujado en la cintura.
- *Mecánica:* se cose de una piel (lo hace el tallador cuando hay quien pasó sed y sobra piel). Va al cinto de quien tuvo sed; se llena al llegar al agua y un trago salva un día de sed lejos de ella. Solo mejora lo de siempre.
- *Momento:* el primer trago del primer odre ("piel_raspada").

**G15 · El pozal** (E2)
- *Vista:* la tarjeta del pozo dice "🪣 Pozal · usado". Avisos: "El pozal del pozo está por romperse: van a coser otro de cuero" y "Le colgaron un pozal nuevo de cuero".
- *Mecánica:* cada pozo con agua gasta su pozal (una sacada por cada cuatro bebedores por día). Roto, se cuelga otro: de cuero si se sabe y hay piel; si no, uno de fibra que dura la mitad. Solo sin piel ni tallos el pozo deja de dar de beber (riega igual) hasta que haya.

**G16 · La nasa que se gasta** (G9; E4 "Mimbre que guarda")
- *Vista:* la tarjeta de la nasa: "Nasa de fibra · gastada" o "Nasa de mimbre · nueva". Avisos al remendarla, al estar por romperse y al deshacerse.
- *Mecánica:* 30 vaciadas la de fibra, 60 la de mimbre (que además junta dos peces más). Gastada (un cuarto), quien la vacía la remienda con un rollo de cuerda si se sabe trenzar; si no, se deshace y hay que tender otra.

**G17 · El abrigo** (E1 "Ojo en el hueso")
- *Vista:* quien lo lleva tiene una capa parda sobre los hombros en el mapa; la ficha dice "🧥 Abrigo de piel · bueno · usado". Aviso en otoño donde hiela fuerte si faltan abrigos.
- *Mecánica:* dos pieles; uno por persona en la estación fría. Se gasta cada día de frío; abriga (+2), raído (−2); sin abrigo, donde hiela fuerte y en la superficie, "Frío sin abrigo" (−3).

**G18 · La resina** (E3 "Mango con resina")
- *Vista:* la ficha de la pieza: "Con resina en el mango". Aviso cada diez días como mucho: "El mango de Orla se afloja con la humedad".
- *Mecánica:* junto al agua, la herramienta sin resina se gasta el doble (el arpón no cuenta); las hechas después de E3 salen con resina.

**G19 · Lascas, cuerda y banco**
- *Vista:* lascas en el suelo junto al rincón (más cuantas más) y su tarjeta; el rollo de cuerda en la línea de la repisa ("Cuerda: 3 rollos"); el banco de trabajo de piedra pulida en el cuarto del taller, con su brillo por grado.
- *Mecánica:* tallar deja una lasca (se barren de a una por día); lo roto de piedra deja dos. La cuerda se trenza de dos haces (para atar mangos, remendar nasas y colgar pozales). El banco lo pide el artesano con una carta (cimiento 13) cuando su taller está en un cuarto propio y ya hizo seis piezas ahí; con él el taller es "completo" (+2 de lugar).

**G20 · Costumbre, título y aprendiz** (reglas 11 y 12)
- *Vista:* la ficha: "🏅 Talladora: 64 piezas" desde las 60 de un oficio; el porqué de la pieza nombra la costumbre cuando suma ("la costumbre de Orla").
- *Mecánica:* 20, 60 y 150 piezas de una familia dan +1, +2 y +3; quien talla mientras otro con cinco niveles más también talla aprende más.

**G21 · Pieza con nombre, firma y encargo** (regla 8, E9, S5)
- *Vista:* la tarjeta de la pieza: "✦ Nombre (su traducción) · de Orla", la marca del autor (glifo de 5 × 5) junto a "Hecho por…", el estilo de la cultura. La repisa lista los encargos con su ✖ y abre "✋ Encargar una pieza": forma → material → para quién (tres toques; "Para la reserva" o una persona).
- *Mecánica:* tienen nombre en la lengua la primera de cada forma (es de la colonia, queda en la repisa), la de maestro (de su autor) y lo encargado con lo mejor que salió fino o mejor (de para quien se hizo); las dos últimas entran en lo suyo de la sociedad (`sociedadOf(sim).pieza`) y se heredan. Como mucho tres encargos; lo encargado sale antes que la reserva y alegra a quien lo recibe.
- *Pérdida e historia:* rota, un hecho en la crónica y pena a su dueño (y a su autor, si hizo pocas).

**Fichas del tramo 3 (19 de diciembre de 2026, decisión "Fase 6g, tramo 3").**

**G22 · Mano encendida** (regla 6, S6)
- *Vista:* una chispa dorada que titila sobre la cabeza de quien la tiene (bit `GEAR_CHISPA` de `A_GEAR`); la ficha: "✨ Mano encendida: le quedan 3 piezas."; el momento "{n} tiene la mano encendida" y su aviso; el porqué de la pieza nombra "la mano encendida de Orla" cuando suma entre las dos que más.
- *Mecánica:* tras tres días seguidos tallando con buen ánimo, cada día 4 % más 2 % por punto de costumbre (flujo "elab-mano"); +3 puntos en las tres piezas siguientes; la que llega a "de maestro" es **obra**, con nombre y hecho. Sin usarla en ocho días, se apaga.

**G23 · La obra del arrebato es una pieza** (S4)
- *Vista:* la tarjeta de la pieza dice "Salió de un arrebato" y "Queda a la vista: no se presta ni se gasta"; con nombre en la lengua, de su autor.
- *Mecánica:* el efecto "artefacto" del director anota la obra en el registro de piezas (`obraHook`); las partidas viejas se migran una vez (`obrasN`). `st.artifacts` queda como memoria del director.

**G24 · Odre al cinto y pozal en el pozo**
- *Vista:* el odre (2 × 2 px de cuero) en la cintura de quien lo lleva (`FLAG_ODRE`); el pozo con su travesaño, la soga y el pozal de cuero colgado, o la soga deshilachada si se rompió.

**G25 · Aprendiz y niños que juegan** (E10, regla 12d)
- *Vista:* carta "{m} pide un aprendiz" con su causa (un solo adulto con artesanía 5 o más); la ficha: "🧑‍🏭 Aprendiz de Selma" / "🧑‍🏭 Enseña a Ivar" / "🧸 Juega a hacer vasijitas de barro junto al taller"; la pieza del aprendiz: "Hecho por Ivar, aprendiz de Selma, año 3"; momento y hecho en la crónica.
- *Mecánica:* Sí por defecto (carta buena); el aprendiz gana experiencia de más cada vez que trabaja; "Ahora no" espera un año. Los niños de quien hizo 20 piezas ganan un punto de costumbre por día en su familia, hasta 20 (llegan a grandes con el primer +1).

**G26 · Pieza de prueba y maestro** (E17, regla 12e)
- *Vista:* carta "{n} quiere su pieza de prueba"; momento "{n} presenta su pieza de prueba"; la pieza queda en el taller con nombre ("Pieza de prueba: queda en el taller con su nombre"); el título "Maestra talladora: 64 piezas"; el veredicto en la crónica, también el que falla.
- *Mecánica:* nivel 12 y 60 de costumbre; "Dale lo mejor" escoge la piedra buena; fina o mejor, maestro (con dos aprendices a la vez); si no, un año.

**G27 · Curtido y la tina** (E5)
- *Vista:* la tina de curtir (objeto 13: dos tinas con agua oscura, las pieles colgando y tres puntos verde pálido de olor) lejos de las camas (6 a 10 casillas de la hoguera más vieja); tarjeta: "3 pieles en la tina: faltan 4 días", "Cuero curtido: 2 piezas", "Huele fuerte: la pusieron lejos de las camas"; momento "{n} saca el primer cuero curtido de la tina".
- *Mecánica:* las pieles que sobran (desde tres más las que se guardan para los mayores, `pielPiso`) van a la tina cuatro días; el odre y el abrigo salen de cuero curtido si hay (+2 de material, dura 160 %). Quien duerme a cuatro casillas o menos de la tina: "Duerme cerca de la tina de curtir" (−2).

**G28 · Huso y telar** (E6, E7)
- *Vista:* la ficha "🧶 Hila con el huso en sus ratos libres"; el telar de pesas (objeto 14: dos palos, cinco hilos que tiemblan mientras teje y las pesas) contra la roca; tarjeta con quién teje, ovillos, telas y "Mantas: 4 de 7 camas"; los cuartos con camas dicen "+1 mantas de tela en las camas" cuando todas las camas tienen la suya.
- *Mecánica:* quien descansa hila un haz de fibra que sobra (más de 30) en dos ovillos por día; cuatro ovillos, una tela; cada tela va a una cama.

**G29 · Muebles de madera** (E8)
- *Vista:* mesa, arcón y estante (objeto 15, con brillo desde fino y el motivo de la colonia) junto a las camas; su tarjeta: la pieza, su porqué, quién la hizo y "suma a la calidad del cuarto"; la calidad del cuarto los nombra ("+2 muebles de madera (mesa y arcón)"); momento "{n} termina la primera mesa de la colonia".
- *Mecánica:* cada tres días, con leña de sobra (tres haces), quien descansa con más artesanía hace un mueble para el primer cuarto sin ninguno (doce como mucho), con los puntos de la regla 5 (en el cuarto, sin taller). No se encargan por la repisa.

**G30 · Hecho a mano, tarjeta del taller, carta de piedra buena y estilo**
- *Vista:* la pestaña "✋ Hecho a mano" del almacén (una fila por familia con cuántas, la barra de calidades en cinco colores y "9 de 11"; al tocarla, las formas, las calidades, las piezas con nombre y el chip "Cuántas guardar"); la tarjeta del puesto de tallado: "Ahora: Orla hace un pico", "Repisa: 9 de 11", el chip y Encargar, sobre lo que le falta del taller; la carta "{n} pide piedra buena" (artesanía 8 o más, cuando sale obsidiana o cuarcita; Sí solo: un encargo con lo mejor para esa persona; una vez por año); el motivo de la cultura (espirales, zigzag, puntos, ondas, rombos o cuerda, en su color) en el borde del abrigo, las vasijas, el banco, el telar y los muebles; el brazo estirado del aprendiz y la vasijita del niño que juega; el nicho con borde dorado de la pieza de prueba (objeto 16).

**G31 · La deuda de dibujo del tramo 3 (arreglos de la f7, 22-12-2026)** (cimiento 19; todo en el módulo perezoso `client/hecho-aparte.ts`, sin subir el bundle de la pantalla)
- *Vista:* (1) **la nube de olor completa** de la tina mientras curte: una mancha verde pálida y muy tenue del radio del olor (4 casillas, `OLOR_R`) con cinco jirones que suben y se deshacen, para que se lea antes de poner camas ahí; sin pieles en la tina, solo los tres puntos de siempre. (2) **La pose de hilar** de quien hila hoy (`EstadoOficios.hila`) mientras descansa: el brazo en alto con la hebra clara y el huso colgando, cuya tortera gira en dos cuadros, y un copo de fibra bajo el otro brazo. (3) **La manta de tela sobre la cama**: una manta doblada a los pies del jergón, color de tela cruda con una franja y el motivo de la cultura, en tantas camas como mantas hay (las primeras camas hechas, en orden fijo). (4) **La azuela** en la mano de quien hizo un mueble hoy (`carpintero`) mientras descansa: mango de madera y hoja de piedra que sube y baja. (5) **El montón de tablas secándose** junto al banco de trabajo mientras se junta el próximo mueble (`muebleDias` > 0): tres tablas cruzadas sobre separadores. El delantal y el calzado no entran (sin quién curte guardado, no salen baratos): siguen en la deuda.
- *Mecánica:* ninguna nueva: todo se lee del estado (`oficiosNivel` en `elaboracion/oficios.ts` da las camas con manta y las tablas del nivel; dos bits de `A_FLAGS`, `FLAG_HILA` y `FLAG_AZUELA`). La manta de una cama que se quita vuelve a la pila de telas (`cuadrarMantas`, en `settleHooks`) y el telar teje solo hasta una manta por cama y dos de repuesto (`TELA_REPUESTO`).

**G32 · La ropa del oficio: delantal, abarcas y abrigo de tela (22-12-2026)** (cimiento 19; cierra lo que G31 dejó en la deuda; todo el dibujo en el módulo perezoso `client/hecho-aparte.ts`)
- *Vista:* (1) **El delantal de cuero** de quien cuida la tina mientras hay pieles adentro: un peto pardo verdoso del pecho a las rodillas, con la tira al cuello y dos manchas oscuras de la curtiembre; en la ficha, "🟫 Cuida la tina de curtir: 3 pieles, faltan 2 días." (2) **Las abarcas**: quien lleva el abrigo de cuero curtido lleva también abarcas, una suela clara bajo cada bota y la tira cruzada encima, que siguen a los pies en las tres posturas (quieto, paso abierto, paso junto). (3) **El abrigo de tela**: la capa en tela cruda con trama (cuadros de medio píxel), más larga (le cae hasta la cintura) y con el motivo de la cultura en su color en el borde; a menos de 16 px por casilla queda la tela clara con una franja, que se distingue igual del pardo de la piel. (4) **La ficha dice de qué es**: "Abriga: abrigo de tela, común (usado)", "Abriga: abrigo de cuero curtido y abarcas, bueno (nuevo)", "Abriga: abrigo de piel…" (antes decía "de piel" siempre, aunque fuera de cuero); el odre también ("odre de cuero curtido").
- *Mecánica:* (1) **Quien cuida la tina** (`EstadoOficios.curte`, al final de su arreglo guardado): al meter las pieles, quien descansa ese día (rotando como el huso, corrido un puesto para que no sea el mismo que hila) o, si nadie, el de más artesanía; lleva el delantal hasta sacar el cuero, y el momento del primer cuero lo nombra a él. (2) **Abarcas**: salen con el abrigo de cuero curtido (los dos cueros dan capa y abarcas; no cuesta más). En la estación fría, quien las lleva suma "Pies secos en sus abarcas" (+1), además de lo que da el abrigo. (3) **Abrigo de tela**: con dos telas sueltas y todas las camas con su manta, el abrigo se cose de tela antes que de piel cruda (el cuero curtido sigue primero). Abriga igual (el frío, `pielPiso` y la reserva de abrigos no cambian) y dura como el de piel; lo que cambia es que ahorra pieles crudas, que quedan para la tina y para los mayores. Material nuevo `tela` (puntos 0, dura 100), agregado al final de `MATERIALES`.
- *Bits:* `FLAG_CURTE` 0x20, `FLAG_ABARCAS` 0x40 y `FLAG_TELA` 0x80 de `A_FLAGS` (bits de la mano vieja, libres desde CIE6-16; 0x10 es `FLAG_AZUELA`). `ENCIMA` recibe además la postura de los pies (0 quieto, 1 y 2 los dos cuadros del paso).

**Decidido al cerrar la fase 6: "Ojo en el hueso" (E1) pasa al tramo 2.** Abre la ropa cosida, pero el frío que la vuelve necesaria y la ropa raída están en el tramo 2: en el tramo 1 el abrigo sería una capa que no cambia nada (un "número invisible" al revés: algo que se ve sin mecánica). El tramo 1 queda con E2, E3 y E4 y los cuatro saberes que ya existen.

#### 4. Tarjetas y "¿Por qué?"

- **Tarjeta de una pieza** (tocarla en la mano o en la ficha), tres líneas:
  1. "Pico de cuarcita · bueno · usado" (forma, material, grado con su marca, tramo).
  2. La línea del porqué (S1): "Bueno: las manos de Orla (nivel 7) y cuarcita escogida. Le restó: tallado al aire." Si la suerte movió el grado: "Salió buena de casualidad." / "Se le saltó una lasca: quedó común."
  3. "Hecho por Orla, año 3" o, si es de la migración, "De las que trajo la expedición".
- **Tarjeta de la repisa** y de las vasijas: la cuenta contra la reserva ("Vasijas: 9 de 12 · la despensa pide 12"), el mejor grado y lo que falta para hacer mejor ("Le falta: rincón de tallado" / "Le falta: arcilla buena" / "Le falta: horno"), como la condición que falta del huerto. El ajuste de tres niveles en un chip.
- **Nunca miente:** la prueba de contenido vuelve a sumar los puntos de cada pieza y comprueba que las dos causas nombradas son las dos que más sumaron y la restada la que más restó (como el "¿Por qué?" de las rarezas y de los huertos).

#### 5. Avisos

| Aviso | Cuándo | Texto (≤ 120) |
| --- | --- | --- |
| Por romperse | Una herramienta, el pozal o una nasa entran en su último tramo | "El pico de Orla está por romperse: lo atan de nuevo esta tarde." / "…y nadie sabe repararlo." |
| Falta en la reserva | Una reserva lleva 3 días bajo la mitad | "Faltan 3 herramientas: hay 2 mineros cavando a mano." (lleva a la repisa) |
| Lo raro se guarda | La primera vez que llega una piedra rara | "Encontraron obsidiana: es rara aquí y se guarda." |
| Se mojó | Crecida o filtración sobre canastos | "El agua llegó a la despensa: se mojaron 2 canastos de semilla." |

Ninguno pausa en "Solo lo importante" salvo el pozal por romperse sin quien lo rehaga si el pozo es la única agua (peligro de sed, cimiento 16).

#### 6. Momentos de primera vez (como mucho uno por día, cola de la 6e)

| id (`PRIMERA_VEZ`) | Tira | Cuándo |
| --- | --- | --- |
| `pieza_fina` (nuevo, `momentoOtro`) | "{n} talla la primera lasca fina de la colonia" | La primera pieza fina de cualquier forma |
| `pieza_maestro` (nuevo) | "{n} hace la primera pieza de maestro de la colonia" | La primera de maestro |
| `barro` (existe) | "{n} saca del fuego la primera vasija cocida" | La primera tanda de la fosa |
| `piel_raspada` (E2) | "{n} sale con agua en un odre" | El primer odre lleno que sale |
| `cesteria` (E4) | "{n} vuelve del campo con el primer canasto lleno" | La primera cosecha o recolección con canasto |
| `piedra_pulida` (existe) | El de hoy | La primera pieza pulida en uso |

#### 7. Crónica y Libro de inventos

- Hasta que el tramo 2 traiga `HechoTipo.Pieza`, los hechos van como `HechoTipo.Otro` con `s = "pieza:<grado>:<forma>"` (como hicieron las rarezas): la primera fina, la primera de maestro, la primera de cada forma nueva (con su **nombre en la lengua** en `s2`, gramática "obra"), la rotura de una de maestro y la falta larga de una reserva ("El invierno sin picos"). La rutina (hacer, atar, reponer) no se escribe.
- El **Libro de inventos** suma en la página de cada saber de elaboración: "Primer objeto: {nombre} («traducción»), de {n}, año {a}", cuántas hay hoy y la mejor ("Hay 11 vasijas; la mejor, fina, de Bruni").

#### 8. Encargo de dibujos del tramo 1, por prioridad

**P1** sin esto no se cierra el tramo 1; **P2** se cierra con su deuda registrada.

| Prioridad | Qué | Cantidad | Nota |
| --- | --- | --- | --- |
| P1 | Tintes de cabeza: obsidiana, cuarcita, piedra común, hueso, pulida, madera endurecida | 6 | Sobre las siluetas de hoy; prueba de gris por luminancia |
| P1 | Brillo de fino y borde de maestro | 2 | Un píxel y un borde, sobre cualquier forma |
| P1 | Mella de gastado y de por romperse; vuelta de cuerda | 3 | Una regla por familia de forma |
| P1 | Azada, hoz de lascas, raspador | 3 manos × 5 cuadros | La azada sirve para sembrar y escardar (CIE6-15) |
| P1 | Repisa del rincón (5 niveles) y canastos junto al semillero (5 niveles) | 10 | Objetos de casilla de la 6e |
| P1 | Fosa de cocción (fría, cociendo con humo gris) y montón de tiestos | 3 | Objeto a 2–6 casillas de la hoguera |
| P1 | Bola de barro (mano) y pose de alisar sentada | 1 + 1 | La alfarera |
| P1 | Pozal de cuero en el brocal (arriba y abajo) y pose de tirar de la cuerda | 2 + 1 | Hace verdad "el primer balde" |
| P2 | Vasija de agua en la cabeza (pose) y odre al cinto y al hombro | 1 + 2 | El riego a mano y la sed |
| P2 | Cesto grande a la espalda (capa) | 1 | E4 |
| P2 | Nasa gastada, de mimbre, y fibra rota en la orilla | 3 | G9 |
| P2 | Rollo de cuerda (repisa) y pote de resina humeando | 2 | G10, G11 |
| P2 | Cinco marcas de grado de 9 × 9 para las tarjetas | 5 | S1 |

#### 9. Qué cuesta la vista

- **Foto:** 2 bytes más por colono visible (`A_GEAR`); los objetos nuevos (repisa, fosa, tiestos, pote, canastos) son objetos de casilla de la 6e, de a uno, dibujados solo en su nivel.
- **Hojas:** una fila por clave de mano usada, con tope de 24 por hoja; 500 enanos visibles siguen en 1,6 a 1,9 ms por cuadro (lo medido en la 6e) si las claves a la vista son pocas: medirlo con `medirDibujo(500, 300, true)` con mezcla de materiales y grados.
- **Núcleo:** nada por tick para la vista; la línea del porqué se arma al abrir la tarjeta.

#### 10. Lo que todavía no se ve de la 6g (lista para el cierre)

Al cierre del tramo 1, el agente de vista marca cada fila con una captura a 384 px y Pixel 7 (color y gris) de una partida sin órdenes, días 1, 10 y 30, más `?demo=` de la 6g.

| # | Qué | Tramo | Cómo se comprueba | Estado |
| --- | --- | --- | --- | --- |
| V6G-01 | Pico y lanza con el tinte de su piedra; obsidiana y cuarcita distintas en gris | 1 | Captura de dos mineros con picos de material distinto | Pendiente |
| V6G-02 | Brillo de fino y borde de maestro en la mano | 1 | Captura | Pendiente |
| V6G-03 | Mella de gastado y por romperse, antes del aviso | 1 | Partida armada con un pico al 20 % | Pendiente |
| V6G-04 | Tarjeta de la pieza con sus dos causas y la que restó, sin mentir | 1 | Captura; la prueba vuelve a sumar los puntos | Pendiente |
| V6G-05 | Repisa en cinco niveles con su reserva y "Le falta…" | 1 | Captura de la repisa y su tarjeta | Pendiente |
| V6G-06 | El granjero con azada, hoz y cesto; "le falta azada" en el bancal | 1 | Captura de un bancal en trabajo (cierra CIE6-15) | Pendiente |
| V6G-07 | Fosa que humea, alfarera con barro, vasijas con su grado, tiestos | 1 | Captura junto a la hoguera | Pendiente |
| V6G-08 | Pozal en el pozo y pose de tirar; odre al cinto de quien va lejos | 1 | `?demo=agua` caso "obras" con un día | Pendiente |
| V6G-09 | Vasija de agua en la cabeza al regar | 1 (P2) | Captura de un riego a mano | Pendiente |
| V6G-10 | Nasa gastada y rota con su resto | 1 (P2) | Partida con una nasa vieja | Pendiente |
| V6G-11 | Lo que se olvida se ve: repisa que se vacía, "nadie sabe repararlo", mano mellada | 1 | Partida armada que pierde Lasca y filo | Pendiente |
| V6G-12 | Momentos de primera fina, primera de maestro, primer odre y primer canasto, nunca dos el mismo día | 1 | Partida hasta el día 60; prueba de la cola | Pendiente |
| V6G-13 | Hechos de la crónica (primera fina, primera de cada forma con nombre, el invierno sin picos) y el primer objeto en el Libro de inventos | 1 | Lector tras 60 días | Pendiente |
| V6G-14 | La deuda de vista no sube: `seVe` de Lasca y filo, Barro cocido, Piedra pulida, Cuerda trenzada, E2, E3 y E4 con lo que se ve de verdad | 1 | `seve.test.ts` | Pendiente |
| V6G-15 | Ropa, muebles, marca, aprendices, piezas con nombre y estilo | 2 | — | Deuda del tramo 2 |

## Historia previa y mundo exterior (fase 8): tramos y fichas de vista

Escrito el 22 de diciembre de 2026 a pedido de David ("partir la fase 8 … dejar avanzado f8"), con la decisión "Fase 8: historia previa por tramos" de `docs/decisiones.md`. *Cimientos 6, 7, 12, 15, 16, 19 y 22.* La fase entera tiene una sola condición ("cada mundo nuevo trae un pasado distinto que se descubre jugando", con sus tres medidas en la tabla de "Orden de implementación"); se reparte en cuatro tramos que pueden ir en paralelo porque hablan por un **contrato** (`src/core/historia/api.ts`, `HistoriaPrevia`).

**El contrato (`HistoriaPrevia`).** Años negativos (el año 0 es la fundación; "hace N años" = −año). Lista de **pueblos** (los que siguen vivos son los clanes del mundo, `clan` ≥ 0; el **propio pueblo**, cultura 0, son los antepasados de la colonia; los demás se acabaron), **sitios** (lugares con tipo, año en que se fundaron y en que cayeron, causa, quién los tomó, restos a la vista, artefactos y saber perdido; si cayeron, son **ruinas**), **figuras** (con papel, epíteto y `padre`: los linajes), **artefactos** (forma, material, autor y dónde están hoy: en una ruina, en un pueblo, en el río o perdidos; las tablillas guardan una **deuda**), **sucesos** por año (con su importancia de 1 a 3), **rencores** entre pueblos (causa, año, peso que ya gastaron los siglos) y **saber perdido** (qué saber, de quién y qué ruina lo guarda), más las **edades** (tramos con lo que más pesó: auge, guerras, peste, frío, sequía). Consultas: `puebloDeClan`, `clanDePueblo`, `puebloPropio`, `ruinasCerca`, `rencoresEntreClanes`, `rencoresContraPropio`. Se guarda entera en la partida (bloque "historia", FORMAT 1), así que cambiar el generador (`HISTORIA_GEN_VERSION`) no cambia el pasado de una partida guardada; lo que la colonia **sabe** va aparte (bloque "historia-sabe").

**Reparto en tramos.**

| Tramo | Qué | Depende de | Lista cuando (medible) | Estado |
| --- | --- | --- | --- | --- |
| **8a. Historia previa** | La simulación de 200 a 1000 años a baja resolución (pueblos que crecen, fundan, descubren, guerrean, prestan, caen y se acaban); el contrato; lo que deja en lo que ya existe (crónica "lo de antes", agravio viejo del comercio); lo que se sabe y lo que cuentan las visitas; la página "Lo que pasó antes" y las ruinas en el mapa del mundo | 4, 6, 7c | En 20 mundos el parecido medio de sus pasados es ≤ 0,25 (`huellaHistoria` y `parecido`); generar 1000 años tarda < 300 ms en la máquina de los agentes (< 1 s en el teléfono); la crónica abre con lo de antes y las visitas cuentan algo del pasado en los dos primeros años; guardar y seguir da lo mismo; una partida sin bloque carga | ◐ hecho el 22 de diciembre de 2026 (rama `fase8-historia`); falta medir en el teléfono |
| **8b. Ruinas y artefactos** | Las ruinas a 5 celdas o menos de la colonia y las del propio pueblo entran al **mapa local** (bloque del generador por celda, subiendo `LOCAL_GEN_VERSION`: muros caídos, hogares fríos y los restos de lo que sabían: tiestos, escoria, pesas de telar, palos con muescas); **estudiar una ruina** es exposición del saber que guarda (chispa, fase 5); los artefactos se encuentran (pieza con nombre en la elaboración, "lo ajeno" con su origen en el comercio); la tablilla de una deuda vieja pide o perdona; el **lingote del río** sale de un artefacto con `donde.k = "rio"`; una ruina del propio pueblo (`reclamable`) se puede **reclamar** con la expedición de la 7b | 8a, 6c-3 (bloques), 6g, 7b | En 20 partidas de 30 años, al menos 15 encuentran una ruina, un artefacto o una tablilla con su crónica; estudiar una ruina adelanta el saber que guarda (con su causa en el "¿Por qué?"); reclamar una ruina propia funda la ciudad sobre sus restos | ◐ hecho el 22 de diciembre de 2026 (rama `fase8-ruinas`); la medida de 20 partidas corre en Actions (`historia/ruinas.slow.test.ts`) |
| **8c. Mundo exterior** (otro agente, rama `fase8-mundo`) | Ejércitos con nombre que se mueven en el mapa del mundo por los rencores (`rencoresEntreClanes`) y la codicia, rumores que llegan con retraso (lo que pasó lejos llega días después y deformado), lo que el director suma de eso y los niveles de dificultad (calmo, clásico, caótico) | 8a (contrato), 7c | Fichas X1 a X4 en "Fase 8: mundo exterior y director" | ◐ hecho en `fase8-mundo` (unido en main el 22 de diciembre de 2026) |
| **8d. Figuras y legado** | Las figuras históricas visibles (linajes de los jefes, el héroe del clan vecino que sigue contándose), el **relato de los antepasados en la tradición oral** (se dejó fuera de la 8a: sumarlo el día 0 movía el azar de la tradición y pruebas de umbral de otras fases; va con su propia medida), una partida que empieza **en el mismo mundo siglos después**, entre las ruinas de la anterior (pregunta 6, si David la quiere), y el ajuste de largo de la historia (corta, media, larga) en la pantalla de elegir lugar | 8a, 8b, pregunta 6 | Una segunda partida en el mismo mundo encuentra la colonia anterior como ruina del propio pueblo con sus nombres y su crónica | ◐ 22 de diciembre de 2026 (rama `fase8-figuras`): linajes, lo que recuerdan los clanes, el relato de los antepasados (sin mover la partida), el largo y el resumen al elegir lugar; el legado, preparado sin vista hasta la pregunta 6 |

**Cómo se simula (8a).** Sobre el mundo ya generado, sin cambiarlo (`WORLD_GEN_VERSION` no sube y el mapa local tampoco cambia: no sube `LOCAL_GEN_VERSION`). Cada familia de lenguas tiene una cuna (el clan más cerca del centro de su familia) que está desde el principio; los demás clanes se separan de su pariente vivo más cercano a lo largo de la historia y se van a su celda. Además hay de 2 a 4 pueblos que ya no están (cultura 200 + k) y el propio pueblo, en tierra con vida lejos de los clanes. Año por año, cada pueblo crece en sus lugares hasta lo que da la celda, funda lugares nuevos cerca cuando se llena (aldea, mina en roca dura, santuario, fortaleza si es belicoso), descubre saberes del Asentamiento respetando sus `requires`, hace artefactos con lo que sabe, presta (tablilla), va a la guerra con su vecino más cercano por rencor, codicia o porque vive de pelear (batallas, lugares tomados, botín robado), y pierde lugares por hambre, peste, crecida, derrumbe, frío o abandono según su celda y la **edad** en que está. La cuna de un clan vivo nunca cae (la saquean); los pueblos que no son clanes se acaban antes del año 0, y lo que sabían y nadie más sabía (para el propio pueblo, todo lo del Asentamiento) queda como **saber perdido** en su último lugar. Los rencores se gastan 30 por siglo. Los nombres (en la lengua de cada pueblo, con `Lenguas` del mundo) se ponen al final. Costo medido: 30 a 100 ms por historia en la máquina de los agentes; ~20 KB comprimidos en el guardado (se escriben una vez).

**Lo que se sabe y cómo se descubre (8a).** Al llegar se sabe lo del propio pueblo (sus últimos sucesos notables y sus ruinas) y las ruinas a 5 celdas o menos. Cada visita de un clan cuenta dos cosas notables de su pasado o del de sus antepasados (`antes:cuentan` en la crónica) y las ruinas que nombra pasan al mapa. Los rencores de un clan contra los antepasados pasan a la colonia como **agravio viejo** (`AgravioK` "viejo" del comercio, con su año y su peso).

**Fichas de vista del tramo 8a (cimiento 19, escritas antes del código de la pantalla).**

- **V8A-1 · Ruinas en el mapa del mundo.** Qué se ve: el ícono de ruina (el mismo de un clan disperso, una celda más chico) en cada ruina sabida; tocarla abre su ficha y la marca con el círculo punteado. Mecánica: dónde estuvieron los de antes (8b lleva ahí la exposición y el reclamo). Historia: su nombre en la lengua de quien la levantó, con su traducción.
- **V8A-2 · "Lo que pasó antes".** Botón de 44 px o más al pie del panel del mundo ("📜 Lo que pasó antes · 560 años · 6 ruinas sabidas · se sabe 18 de 300"). La página: cuántos años, pueblos y ruinas se saben, una barra de lo sabido y "Quedan N cosas por saber: las cuentan los viajeros y las guardan las ruinas", los pueblos (vivos: "Sigue vivo: es el clan X"; los antepasados en dorado), las ruinas, los rencores que siguen, el saber perdido, los nombres que quedaron y "Lo que se cuenta" por siglos. Se carga con `import()` (`src/client/historia-ui.ts`).
- **V8A-3 · Ficha de una ruina.** "🏚 Ruina (de los nuestros)", nombre y glosa, "Qué fue" (tipo, de quién, hace cuántos años y cómo cayó: "lo tomaron y quemaron los X", "se lo llevó una crecida del río"), "Se ve" (los restos) y "Se perdió" (el saber que guarda).
- **V8A-4 · La crónica abre con lo de antes.** Primer hecho de la partida: "Antes de nosotros fueron los X. Se acabaron hace N años, por …; su último lugar fue … Somos lo que quedó de ellos."
- **V8A-5 · Lo que cuentan las visitas.** Una línea de la crónica por cada cosa contada ("Los del clan X contaron algo de antes: hace 312 años: cae …"); la página suma lo nuevo y la barra avanza.
- **V8A-6 · El agravio viejo.** En la ficha del clan, en Agravios: "⚡ lo que les hicieron los de antes: la guerra (hace 140 años) (año 1)"; pesa en lo que piden como cualquier agravio y se gasta con los años.

Capturas de verificación (Pixel 7 y 384 px): `/tmp/claude-0/s/548215010341/scratchpad/8a/` (no van al repositorio).

**Tramo 8d: figuras y legado (22 de diciembre de 2026, rama `fase8-figuras`).** Con la decisión "Fase 8d: figuras, linajes, el relato de los antepasados y el largo del pasado" de `docs/decisiones.md`. Código propio en `src/core/historia/figuras.ts` (linajes y lo que recuerdan los clanes), `src/core/historia/antepasados.ts` (el relato en la tradición oral), `src/core/historia/legado.ts` (la partida como pasado, sin vista) y `src/client/figuras-ui.ts` (largo y resumen al elegir lugar); textos en `src/content/figuras.ts`.

- **Linajes sin estado nuevo.** Cada fundador desciende de una figura del propio pueblo (la elige un hash de la semilla del mundo y de la persona, sin azar del juego: no se guarda nada y no cambia la partida). Se prefieren las figuras con epíteto y los jefes; los fundadores no repiten figura mientras alcance. La distancia en generaciones sale de los años: (año en que nació el fundador − año en que nació la figura) / 28, al menos 1. Lo que hizo la figura sale de la historia: su epíteto, sus sucesos (trajo un saber, venció en una batalla, hizo una obra, mandó) y, si mandó, los lugares que su pueblo fundó mientras mandaba ("que fundó…"). Los nacidos en la colonia heredan el linaje por la madre (o el padre) hasta llegar a un fundador. Los llegados de afuera no tienen linaje de los antepasados.
- **Lo que recuerdan los clanes.** De cada clan vivo: quien lo fundó al separarse, y hasta dos figuras de su pueblo o de sus antepasados con epíteto (las más nuevas). Se muestra solo de los clanes de los que ya se sabe algo (algún suceso suyo contado o una ruina suya vista), igual que la página "Lo que pasó antes".
- **El relato de los antepasados.** Al empezar una partida con mundo, si el propio pueblo se acabó, la tradición suma "De dónde venimos": lo saben todos los fundadores con fidelidad 70 (ya pasó por muchas bocas), importancia 3, tono orgullo si cayeron en guerra y pena si no. Tiene **su propio flujo de azar** (`sim.stream("antepasados")`): se cuenta, se olvida y se gasta con ese flujo y con id 0 (los demás relatos empiezan en 1), y no cuenta para el tope de 40 relatos. Así no mueve el azar de la tradición. Hace lo que hace un relato: deja su pensamiento a quien lo oye por primera vez, se deforma, se vuelve mito y empuja un valor de la cultura (tradición) cuando se cuenta mucho.
- **El largo.** Corta (200–300 años), media (400–700, la de siempre) o larga (800–1000), en la pantalla de elegir lugar. Se guarda en el lugar (`SiteParams.historiaLargo`, solo si no es media, así las partidas de siempre dan la misma huella); el pasado se guarda entero como en la 8a.
- **Legado entre partidas: preparado, sin vista (pregunta 6, pendiente de David).** `legadoDe(sim)` lee la partida en curso como un pedazo de `HistoriaPrevia` (la colonia como pueblo, su lugar como ruina reclamable con restos según lo construido, sus figuras —fundadores y quienes tienen hechos con nombre en la crónica— y sus piezas con nombre como artefactos) y `sumarLegado(h, legado, siglos)` lo agrega a la historia de un mundo como el pueblo propio de una partida nueva, corriendo los años. No hay botón ni opción para el jugador hasta que David responda.

**Fichas de vista del tramo 8d (cimiento 19, escritas antes del código).**

- **V8D-1 · Linaje en la ficha.** Pestaña Familia, fila "Linaje" debajo de "Padres": "Nieta de Urak Dolm, jefe de los Dumak, que fundó Kud Gunuchi («piedra honda») hace 140 años." Si la figura tiene padre con hechos, una segunda frase: "Urak era hijo de Bel, quien trajo «Barro cocido»." En un nacido en la colonia: "Bisnieta de Urak Dolm, por su madre Hilda: …". Mecánica: ninguna (es memoria); Historia: el nombre en la lengua del propio pueblo, el de los colonos.
- **V8D-2 · Lo que recuerdan los clanes.** Ficha del clan en el mapa del mundo, fila "Recuerdan": hasta tres líneas ("Gorim, que nos fundó hace 310 años al dejar a los Rirubes"; "Asta, quien venció a los Dumak, hace 120 años"). Sin nada sabido del clan: "Todavía no nos contaron de los suyos".
- **V8D-3 · "De dónde venimos" en la tradición.** Un relato más en la pestaña Relatos de cada fundador y en el panel de la tradición, con su tono, etapa y fidelidad como los demás: "Fuimos los Dumak. Urak Dolm, jefe, fundó Kud Gunuchi. Hace 40 años se nos acabó todo por una peste; los que quedaron caminaron hasta aquí."
- **V8D-4 · El largo del pasado.** En el pie de la pantalla de elegir lugar, junto a la dificultad (8c): fila "📜 Pasado" con tres botones de 44 px (Corto, Medio, Largo; el elegido con borde dorado). Los años del pasado elegido los dice la primera línea de "Antes de llegar" (sin línea propia: con la dificultad y su lema en el mismo pie, la tarjeta del lugar se apretaba en 384 px).
- **V8D-5 · Lo de antes, en la tarjeta del lugar.** Debajo de ventajas y riesgos, "📜 Antes de llegar": cuántos años y pueblos tiene el pasado, cómo se acabaron los antepasados, las ruinas a 5 días o menos (hasta 3, con de quién y hace cuánto cayeron) y los clanes que guardan rencor a los nuestros. Se recalcula al elegir otra celda o cambiar el largo; mientras se genera, "Leyendo el pasado…".
- **V8D-6 · Legado.** Sin vista hasta la respuesta a la pregunta 6.

Capturas de verificación (Pixel 7 y 384 px): `/tmp/claude-0/s/548215010341/scratchpad/8d/` (no van al repositorio).

**Cómo entra la 8b (ruinas y artefactos).** Decisión "Fase 8b: ruinas y artefactos" de `docs/decisiones.md`. Mientras no exista el mapa por bloques de la 6c-3, el mapa local es **la tierra alrededor de la colonia a escala de juego**: las ruinas a 5 celdas o menos (como mucho 4, las más cercanas) se dibujan en él, en la dirección en que están y más lejos del centro cuanto más lejos están en el mundo (1 celda, unas 14 casillas del centro; 5 celdas, cerca del borde). Las trae el lugar (`SiteParams.ruinas`, opcional, lo pone `conRuinas` al empezar la partida o al fundar una ciudad) y las dibuja el generador local (**`LOCAL_GEN_VERSION` 3**: con un lugar sin ruinas sale el mismo mapa que la versión 2, así que las partidas viejas cargan igual y siguen sin ruinas). El estado de cada ruina en la partida (vista, estudiada, lo hallado) va en el bloque "ruinas" (FORMAT 1); el azar, del flujo "ruinas". Se mira 12 veces por día (cada 100 ticks: quién anda cerca) y se estudia una vez por día: barato (≤ 4 ruinas × colonos N0, una caja por ruina).

**Fichas de vista del tramo 8b (cimiento 19, escritas antes del código).**

- **V8B-1 · Una ruina en el mapa local.** Qué se ve: **muros caídos** (paredes de piedra vieja, material "mampuesto viejo", gris pardo, con huecos: se cavan como roca blanda y dan piedra) que dibujan el contorno roto de las casas o de la muralla, y en el suelo, dentro y alrededor, los **restos de lo que sabían**: tiestos (rojizos), escoria (negra con brillo), pesas de telar (ocre), palos con muescas (pardo claro), huesos (blanco hueso), tumbas (piedra plana gris), hogares fríos (ceniza). Según el tipo: la aldea, casas sueltas; la fortaleza, muralla cuadrada con portón; la mina, montones de escoria y una boca tapada; el santuario, un círculo de piedras. Según la causa: la guerra deja más muros rotos y huesos; la crecida, poco en pie y barro; el derrumbe, piedra amontonada; el frío y el hambre, casas casi enteras y hogares; la peste, tumbas. Tocar una casilla de la ruina: la ficha de la casilla dice el resto y su ruina ("Tiestos de vasijas · Kud Gunuchi, aldea de los Rirubes; cayó por hambre hace 312 años · estudiada 40 %"). Mecánica: cada resto es exposición del saber que lo dejó. Historia: el nombre de la ruina en la lengua de quien la levantó.
- **V8B-2 · Hallar la ruina.** La primera vez que un colono pasa a 8 casillas o menos de la ruina: carta de primera vez (una por ruina, sin pausar) "Ruinas de Kud Gunuchi" con qué fue, de quién y cómo cayó, la crónica (`ruina:hallada`, importancia 2) y la ruina pasa a sabida en el mapa del mundo.
- **V8B-3 · Estudiar la ruina.** Sola, sin toque: desde que se halla, la gente la recorre en sus ratos (1 punto por día) y más con cada colono que anda por la ruina ese día (2 por colono, hasta 3). La ficha de la ruina (V8A-3 en el mapa del mundo y la de la casilla) muestra "Estudiada 40 %" y qué enseña. Al 25 % y al 60 %, cada resto **expone su saber** (tiestos → barro, escoria → horno, pesas → huso o telar, muescas → muescas, tumbas → rito; y el saber perdido que guarda, al 100 %): abre la línea de indagación (o la adelanta si ya está abierta) con el **¿Por qué?** de la ruina: "Los tiestos de Kud Gunuchi dicen cómo cocían el barro los Rirubes." Si todavía no se puede indagar (falta lo de antes), queda esperando y se abre cuando se pueda.
- **V8B-4 · Un artefacto hallado.** Al 35 % de estudio sale cada artefacto que guarda la ruina: carta "Hallazgo en Kud Gunuchi: Tarug («el cuenco del alba»)", crónica (`hallazgo:<id>`, importancia 3) y, si su forma es de la elaboración (vasija, hacha pulida, punta, manto, arcón), **pieza con nombre a la vista** en la repisa (no se usa ni se da: es "lo heredado"), con su origen en la tarjeta: "La hizo Uda de los Rirubes hace 340 años; estaba en Kud Gunuchi." Lo que no es forma de la elaboración (collar, tablilla) queda en "Lo hallado" de la página "Lo que pasó antes".
- **V8B-5 · La tablilla de una deuda vieja.** Si lo hallado es una tablilla con deuda: si un clan vivo debía a los nuestros, carta "La tablilla de una deuda vieja" con **Pedirla** (el clan queda debiendo en la cuenta del comercio y se molesta un poco) o **Perdonarla** (sube la confianza); si los nuestros le debían a un clan vivo, **Honrarla** (la colonia queda debiendo: lo pedirán en una visita, y sube la confianza) o **Callarla** (nada). Si ninguno vive, solo el relato en la crónica.
- **V8B-6 · El lingote del río.** Suceso raro: con río, un artefacto que el río se llevó a 5 celdas o menos (o un pueblo que fundía metal cerca, entonces un lingote), al bajar una crecida aparece en la vega (una vez por partida). Carta con su relato ("los que venían por el agua"), crónica (`hallazgo:rio`, importancia 3), mineral +3 si es lingote y exposición del horno.
- **V8B-7 · Reclamar una ruina de los nuestros.** En la carta de lugares de la expedición (7b), una ruina propia a alcance sale primero: "🏚 Kud Gunuchi, de los nuestros · 6 días". La ciudad que se funda ahí **toma el nombre de la ruina** (con su glosa), su mapa trae los restos, y la crónica dice "Volvimos a Kud Gunuchi, la que fue de los nuestros hace 140 años".
- **V8B-8 · Lo hallado en la página.** "Lo que pasó antes" suma la sección **Lo hallado** (artefactos y tablillas con su origen) y cada ruina dice cuánto se estudió.
- **V8B-9 · Ir a mirar (cabos de la fase 8, 2026-12-23).** Qué se ve: un enano curioso que sale del campamento hacia la ruina sabida más cercana (su ficha dice "Yendo a mirar unas ruinas", y al llegar "Mirando las ruinas"), con la línea en la barra "Selma sale a mirar Kolkal Artir: lo que contaban al llegar le dio curiosidad". Mecánica: a media mañana, desde el día 3, fuera del invierno y con comida para 3 días por enano, si hay una ruina sabida (las de 5 celdas se saben al llegar) que nadie halló, el más curioso que esté libre (curiosidad más ganas de aventura de 100 o más) va a mirarla: un trabajo propio (`JOB_EXPLORAR`, combate) con un solo camino A*; una salida a la vez, cada 12 días como mucho, 3 intentos por ruina, 6 días de plazo. Historia: la carta y la crónica dicen que fue a buscarla ("fue a buscar las ruinas de…, de las que se hablaba desde la llegada, y las encontró"). Costo: una pasada por día sobre los N0 y las cajas de las ruinas.

Capturas de verificación (Pixel 7 y 384 px): `/tmp/claude-0/s/548215010341/scratchpad/8b/` (no van al repositorio).

## Magia y dioses (2026-12-23, diseño de vista y profundidad, antes del código)

Escrito el 23 de diciembre de 2026 por la decisión de David (*"El juego es abierto. Y la idea es que hayan criaturas fantásticas con mecánicas asociadas como en dwart fortress"*, *"Que haya magia real"* y *"Y dioses reales"*). Decisión "Magia y dioses: diseño" de `docs/decisiones.md`. *Cimientos 5, 7, 12, 13, 14, 15, 16, 17, 18 y 19.* Lo diseña el agente de vista y profundidad; las criaturas fantásticas (rama `criaturas-diseno`) y la fase 9 (rama `fase9-diseno`) se diseñan aparte: aquí solo van sus ganchos.

### La idea en una frase

**Los espíritus de la roca que la colonia ya venera pueden despertar y volverse dioses que actúan de verdad, siempre por causas que se leen (antes cuando castigan, después cuando se les antoja); y la magia es saber que vive en las personas, que se aprende, se enseña y se pierde, que ahorra pérdidas, abre información y compra tiempo, nunca crea bienes de la nada ni gana una guerra, y a veces se desboca y arrastra a los demás sistemas.**

### Por qué así

- **Conservar lo hecho.** Ya existen tres espíritus por colonia con esferas, temperamento y mito (`src/core/lore`), un favor que suben y bajan las señales (`SENALES`), una doctrina que nace del mito, la lejanía, el cisma, el lugar del rito y el templo (fase 7, tramo 2). No se tira nada: el dios real **es** ese espíritu, despierto. Mientras ningún espíritu despierte, la partida se juega exactamente como hoy.
- **Lo que frustra en otros juegos, y lo que hacemos al revés.**
  - *Dioses arbitrarios.* En Dwarf Fortress los dioses casi no se ven hasta que una maldición cae sobre alguien por algo que pasó en la generación del mundo; en Black & White la fe es un número que se gasta en milagros. Aquí **cada dios tiene una sola cosa que lo ofende** (la de su doctrina), dicha en el panel desde el primer día.
  - *Castigos sin causa.* Las maldiciones de DF (vampiros, licántropos) llegan escondidas y el jugador las descubre por los cadáveres. Aquí **no hay castigo sin ofensa pendiente ni sin aviso de al menos 3 días** (2 en Caótico, 5 en Calmo) con su remedio; la maldición solo cae sobre quien profanó, y la carta lo dice en el momento.
  - *La magia como botón de ganar.* Los psicasters de RimWorld (Royalty) con Berserk o Skip deshacen incursiones; el nigromante de DF levanta ejércitos. Aquí **ningún efecto arcano mata a un ejército, crea comida o duplica un bien**: cada efecto tiene tope por día y por estación, sustituye una pérdida dentro de los rangos que ya existen y tiene una tecnología que hace lo mismo más tarde y sin riesgo.
  - *Microgestión.* El psyfocus y el calor neural de RimWorld piden mirar barras; los rituales de Ideology piden casillas. Aquí lo cotidiano lo hacen solos (cimiento 13) con un ajuste de tres niveles; el jugador decide solo lo trascendental (un milagro, una profanación, hablar con un muerto, despertar a un dios olvidado), en cartas de tres toques.
- **Lo que tomamos.** De DF: dioses con esferas, templos, profanación y maldición, el secreto de la muerte que da un dios, artefactos con historia, y la idea que Tarn Adams describe para su magia futura (cosmologías y mitos generados que dan panteones que obran maravillas, una magia por mundo en vez de una lista fija de hechizos). De RimWorld: el precio físico de la magia (desgaste, crisis), los lugares que potencian la meditación (árbol ánima), los rituales con calidad, el estudio oscuro de Anomaly que avanza solo. De Black & White y Populous: el poder del dios sale de sus creyentes. De Crusader Kings: lugares santos, herejía, devoción como cosa de personas con nombre. De Frostpunk: la fe como forma de sostener a la gente, con su costo.

### Qué es real y qué sigue siendo creencia

| Lo que ya existe | Qué conserva | Qué gana efecto real, y cuándo |
| --- | --- | --- |
| Espíritus de la roca (`Spirit`: nombre, epíteto, forma, mito, esferas, temperamento, favor `fa`) | Todo, con el mismo bloque "tradicion" (`LORE_FORMAT` 1 no cambia) y la misma generación | El día que **despierta** (abajo), ese espíritu es un dios: su favor, además de cambiar ánimo y creencia, decide sus actos. Los dormidos siguen como hoy |
| `SENALES`: los eventos naturales suben o bajan el favor | Igual: un temblor sigue siendo un temblor (causa natural) y la gente lo lee como señal | Nada nuevo en el evento natural. Su carta, con un dios despierto, suma una línea honesta: "Causa: lluvia de 5 días. Los creyentes lo leen como señal de Bruma." Los actos del dios son otros, con su marca ("Obra de Bruma") |
| Doctrina (`DOCTRINA`: permite, castiga, promete) | Nace igual, del mito más contado | Lo que **castiga** pasa a ser la **ofensa** medible del dios despierto; lo que **promete** deja de decirse "Dicen que…" y se dice "Promete:", porque se cumple (su favor) |
| Lejanía ("la doctrina no responde": +20) | La misma cuenta | Con un dios despierto y enojado, es verdad: no responde a ruegos hasta la expiación |
| Cisma ("la palabra de {espíritu}") | Las mismas reglas | El credo apartado puede **despertar a su propio espíritu**: dos dioses reales que compiten por creyentes (los celos de los dioses, abajo) |
| Lugar del rito y templo (deseo de los creyentes) | Igual: se pide en Pendientes, se pone con un toque | Es **el altar** del dios: hace falta para despertar, sube su poder y es el lugar de los ruegos. Quitarlo con el dios despierto es profanación si no hay rito de despedida (la tarjeta lo avisa antes del toque) |
| Consejo de los mayores | Pleitos y peleas | Decide la expiación cuando nadie reza por todos y la Voz no quiere |
| Ofrendas (efecto `ofrenda` de los eventos) | Igual, con su costo visible | Suben el favor de un dios despierto como hoy y saldan votos |
| Sucesos raros (6d), visiones y prodigios | Siguen con causa natural | Un dios despierto suma su propia familia de actos (`dios:*`), con el mismo presupuesto de rareza |
| Tradición oral: el relato confuso se atribuye a un espíritu | Igual | Los actos de un dios entran como relatos de importancia 3; si se deforman, quedan como mito |

**Regla de honestidad.** La pantalla nunca miente sobre la causa: lo natural dice su causa natural y lo que creen; lo divino dice "Obra de {dios}" y por qué. Los colonos pueden equivocarse (creer que la crecida fue castigo); el jugador lee la verdad en "¿Por qué?".

### Los dioses

#### Cómo despierta un espíritu

Un espíritu despierta cuando la colonia lo sostiene de verdad, todo junto y durante 30 días:

1. es el de la doctrina o el de un credo apartado;
2. tiene altar (lugar del rito) desde hace un año o más;
3. tiene 5 creyentes o un tercio de los adultos, lo que sea menos;
4. su favor está en 30 o más (complacido), o la colonia le hizo una **súplica** en una crisis (abajo).

Ese día: momento en pantalla ("La roca late: {dios} despertó"), crónica de importancia 3, el altar cambia en el mapa y el panel 🗿 pasa a llamarse **Dioses y espíritus**. Sin pausa, salvo que el jugador la pida. En una partida típica de Clásico se espera entre el año 2 y el 6; muchas partidas no despiertan a ninguno en el primer siglo si la fe es tibia (prueba T5).

Un dios **se duerme** (se apaga) si pasa 10 años con menos de 2 creyentes: queda en la crónica, su altar se enfría y vuelve a ser espíritu. Puede volver a despertar. (Si un dios puede morir para siempre es la pregunta 15 para David.)

#### Poder, favor y lo que lo ofende

- **Poder (0 a 100), puro, no se guarda.** Sale de sus creyentes vivos (devoción sumada), del altar (+10) o templo (+20), de las reliquias consagradas (+5 cada una, hasta 15) y de los relatos suyos que se cuentan. El panel lo dice en renglones como el respaldo de la Voz ("12 creyentes +38", "Templo +20", "Nadie le reza en la ciudad hija −0"). El poder decide qué **puede** hacer: señales desde 10, favores desde 30, milagros desde 60, avatar desde 85.
- **Favor (−100 a 100), el de siempre** (`Spirit.fa`), que mueven las señales, las ofrendas, el temperamento y ahora las ofensas y los votos. Decide qué **quiere** hacer.
- **Una ofensa por dios**, la de su esfera principal (lo que castiga su doctrina), medida en el juego, más dos que valen para todos: **profanar** su altar, su templo o una reliquia, y **romper un voto**. Las ofensas que nacen de una orden del jugador se avisan **en la tarjeta antes del toque** ("Ofende a Bruma: es una pared grabada"); las que nacen de lo que hace la gente, en Pendientes cuando se juntan.

#### Lo que hace un dios despierto (escalera de actos)

Siempre en este orden y con su causa:

1. **Señal.** Algo visible, sin efecto en el mundo, que dice qué siente y por qué: la roca del altar late de su color, humo que sube recto, polillas sobre las camas. Carta corta, sin pausa: "Bruma está contenta: se enterró a los muertos con despedida".
2. **Favor.** Con poder ≥ 30 y favor ≥ 30, como mucho uno por estación y dios, el de la esfera que más sirve ahora (tabla abajo). Mejora acotada: nunca más de lo que da una buena obra de la misma era.
3. **Aviso.** Con favor ≤ −30 (enojado) **y una ofensa pendiente**: carta "Bruma está ofendida: {ofensa}. Si sigue, {castigo} en {d} días." con tres opciones: **Expiar** (la ofrenda que pide, con su costo, o el rito de perdón de quien reza por todos, medio día), **Arreglar** (deshacer la causa: enterrar, volver a encender) o **Dejarlo** (se acepta el castigo). La opción sola es la de quien reza por todos (si nadie, la Voz).
4. **Castigo.** Solo si pasaron los días del aviso y la ofensa sigue sin expiar. Es el espejo del favor, local y reversible (tabla), y nunca mata a nadie sin una segunda señal en el lugar (las grietas del derrumbe se ven antes, como hoy). Uno a la vez por dios; después, el favor vuelve a −10 (el dios "se cobró").
5. **Milagro.** Solo pedido: en una crisis (hambruna, peste en todos los bancales, hueste a las puertas, sequía larga) aparece la carta **Súplica** ("Pedirle a Bruma"). Con poder ≥ 60 y favor ≥ 0, responde con un milagro de su esfera; el precio es un **voto** grande (abajo). Uno por dios cada 10 años como mucho.
6. **Avatar.** Rarísimo (poder ≥ 85): el dios toma su forma (la de su mito: "un topo ciego grande como una colina") y anda por la colonia un día, en tres momentos posibles: cuando se consagra su primer templo, cuando se le profana el templo y cuando la colonia pasa de era. No pelea; hace una sola cosa de su esfera y se va. Queda como el relato más contado de la colonia.

#### Las diez esferas como dios (fichas)

Cada dios tiene de 3 a 4 esferas (las reparte `generateSpirits`); la ofensa sale de la **primera**, y los favores y castigos de **cualquiera** de las suyas, la que sirva al caso. Los nombres, epítetos y formas siguen saliendo de la lengua de la colonia y de las gramáticas de `src/content/tradicion.ts`.

| Esfera | Lo ofende (medible) | Favor (acotado) | Castigo (con aviso y remedio) | Señal | Milagro (súplica) | Vista 3D |
| --- | --- | --- | --- | --- | --- | --- |
| Piedra | Demoler lo pulido o grabado | **La veta que se muestra**: una veta a 12 casillas de lo cavado queda a la vista con su material | **La roca que se cierra**: la sala ofensora se cubre de grietas (se ven) y una casilla cae a los 3 días si no se expía; nadie está debajo (el aviso los saca) | La pared del altar late en su color | Un techo que iba a caer no cae (ese día, ningún derrumbe en la colonia) | Vetas que brillan en la roca; polvo dorado |
| Fuego | Dejar morir la hoguera del clan | **La brasa que no se apaga**: la hoguera aguanta una noche sin leña | **El fuego que no prende**: un día sin encender la hoguera (se come frío, como cuando falta leña) | Llamas azules un momento | En el invierno más duro, la hoguera calienta como dos | Llama de color, chispas que suben en espiral |
| Muerte | Muertos sin tumba más de 3 días, o enterrar sin despedida | **El buen morir**: el duelo pesa la mitad a quienes lo lloran | **Los muertos inquietos**: pesadillas a todos 3 noches; en Caótico, gancho de criaturas ("el que vuelve") | Silencio: los sonidos del lugar bajan | Un herido de muerte vive (una vez) | Niebla pálida sobre las tumbas; murciélagos blancos |
| Lo hondo | Cavar solo bajo el nivel 6 | **Lo que se muestra abajo**: una caverna o una veta honda se marca en el mapa | **El aire que pesa**: aire viciado en la galería ofensora (el suceso de siempre, con su aviso) | Eco que contesta | Muestra el camino a una caverna con agua en una sequía | Pulso que sube desde abajo, roca tibia |
| Agua | Ensuciar el agua: tina, tumba o desagüe junto a una cuenca de beber | **El agua que vuelve**: una cuenca no baja de la mitad en la sequía, una estación | **El pozo agrio**: un pozo no se bebe 3 días (aprieta la ronda del agua) | Gotas que caen hacia arriba | Una crecida que iba a anegar se queda en la vega | Gotas del color del dios; superficie que tiembla |
| Hongos | Arrancar un huerto entero o comer la semilla | **El bancal bendecido**: una peste retrocede una etapa, o la cama vieja aguanta una cosecha más | **La peste que llega**: una peste del catálogo en un bancal, con su señal de siempre (cimiento 20) | Esporas que brillan | Todos los bancales con peste retroceden una etapa | Esporas luminosas, setas que crecen alrededor del altar |
| Oscuridad | Matar una criatura de lo oscuro que no atacó (gancho de criaturas) | **La oscuridad que esconde**: en una huida, las fieras y las bestias pierden el rastro de los que huyen | **El que se pierde**: alguien se pierde un día en las galerías y vuelve (el suceso raro de siempre) | Las antorchas bajan | Ante una bestia, la colonia entera se esconde una noche | Sombras que se alargan, ojos que se cierran en la pared |
| Cielo | Dormir arriba sin techo | **El cielo que avisa**: los avisos de tormenta, helada y crecida llegan con 3 días más | **El rayo seco** o la helada temprana en la superficie, con su aviso | Una nube quieta sobre la entrada | Una tormenta que iba a llegar no llega | Nube de su color sobre la colonia, rayo sin trueno |
| Montaña | Cavar de noche | **La montaña quieta**: un temblor no tira nada | **El temblor**: grietas en la sala cavada de noche (como el castigo de la piedra) | Un temblor chico que no rompe | Se cierra una grieta hacia el agua que ya empezaba | La tierra respira: el piso sube y baja apenas |
| Sueños | Despertar a quien duerme (reclutar o mandar a alguien dormido) | **El sueño que dice**: el próximo suceso grande del director se anuncia en un sueño con 5 días más de aviso | **Las noches sin sueño**: todos descansan peor 3 noches | Polillas sobre las camas | Un sueño revela la solución de una línea de indagación (la adelanta un tercio) | Polillas luminosas, el que duerme brilla apenas |

Las ofensas medidas leen lo que ya existe: `construir.ts` (Demoler con pulido o grabado), `burial.ts` (días sin tumba), la hoguera de `stoneage.ts`, `assign.ts` (quién cava solo y a qué hora), `sitio.ts` (lo que está junto al agua), las cartas de huertos (quemar, comer la semilla), `fauna.ts` y la caza, `obras.ts` (dónde duerme cada uno) y `control.ts` (reclutar a quien duerme). Ningún barrido nuevo del mapa.

#### Quien reza por todos

Un papel que sale de la gente, como la Voz: el creyente con más devoción, Trato social y el saber del Ruego. No es un cargo que el jugador compra. Hace los ritos de perdón, los ruegos de siempre y la súplica; si es también la Voz, el clan es de los que **la Voz reza** (gancho con las formas de gobierno del tramo 3: el gobierno de la fe). Sin nadie que rece, el dios despierto actúa igual, pero no hay ruego ni rito de perdón: solo ofrenda o arreglo.

#### Votos: la deuda con un dios

Todo milagro y todo ruego grande deja un **voto** con plazo y algo concreto que cumplir: una reliquia consagrada, un templo en un año, no cavar de noche hasta el invierno, la primera cosecha. El panel lo muestra con su plazo ("Prometimos a Bruma un templo: quedan 40 días"). Romperlo es ofensa grave (favor −40) y carta de aviso como las otras. Los votos se heredan: si muere quien prometió, la colonia sigue debiendo.

#### Los celos de los dioses

Con dos dioses despiertos (por un cisma o por un dios olvidado), lo que sube a uno puede pesar al otro: cada creyente que se pasa de credo baja 3 el favor del dios que deja; una ofrenda a uno con el otro enojado suma "Le dan a {otro} lo que me deben". No es una ofensa nueva: entra en la escalera con su aviso. Así el cisma tiene precio real y una colonia puede vivir siglos entre dos dioses.

#### Otros dioses del mundo

- **Los dioses de los clanes vecinos.** Cada clan tiene su espíritu (fase 4). Duermen o despiertan a baja resolución con su gente (N2, una vez por estación, en `exterior/`): un clan grande y viejo tiene su dios despierto. Lo que hacen llega como **rumor** (8c: "Dicen que la diosa de los Rirubes les secó el río a sus enemigos"), cambia la escasez de su tierra (comercio, cimiento 22) y puede ser causa de guerra (fase 9: la guerra por la fe). Un migrante trae su dios; un credo puede apartarse hacia un dios ajeno.
- **Los dioses olvidados.** Los santuarios de la historia previa (8a, `TipoSitio` "santuario") eran de dioses de pueblos que ya no están. Al estudiar su ruina (8b) al 60 %, su mito entra en la tradición; al 100 %, una carta trascendental: **"Volver a encender su altar"**. Si se acepta, despierta como dios de la colonia, con la memoria de cómo cayó su pueblo: si cayó en guerra, con rencor contra los descendientes de quien lo tomó; si cayó de hambre, agradecido con quien lo alimente. Es una de las fuentes del juego largo.
- **Los dioses nuevos de cada era.** Cada era trae una esfera que la colonia vive por primera vez (tabla de eras, abajo). Cuando un relato de ese dominio (la primera fundición con nombre, la primera ley escrita) llega a mito con 5 creyentes, nace un espíritu nuevo con esa esfera, que puede despertar como los demás. Las esferas viejas no se van.

### La magia: fuentes, mecánica y precio

**Regla de la magia.** Es saber (cimiento 14): cada técnica es un descubrimiento de `src/content/saber.ts` con portadores, enseñanza, olvido y líneas de indagación, del dominio nuevo **"arcano"**. Solo la usa quien la sabe **y** tiene **don** (sensibilidad 0 a 100, pura: sale de la semilla y la persona, sin guardar, más alta en los imaginativos y los devotos; uno de cada cuatro tiene don suficiente). Lo cotidiano lo hacen solos, con el ajuste **"¿Cuánto usan lo arcano?"**: Nada / Lo de siempre / Cuando aprieta. Lo trascendental lo decide el jugador.

**El precio común: la hondura.** Cada lanzador tiene **hondura** (0 a 100), que sube con cada uso y baja con el descanso (5 por día de sueño en cama). Se ve en la ficha como una barra con su causa ("Marcó tres galerías esta semana"). Solos nunca pasan de 60; solo una orden del jugador lo lleva más arriba, y la carta lo dice: "Hondura 85: puede perder la cabeza (1 de cada 4)". Pasado 60: pensamiento "Le pesa lo hondo"; pasado 85: riesgo de crisis con la regla de crisis de siempre (`people/`), con su "¿Por qué?". Se ve en el cuerpo (abajo).

**El tope común.** Ningún efecto arcano buscado crea comida, piedra, mineral ni piezas; ninguno mata (un desborde puede herir, ver "Lo desquiciado"); ninguno pasa los rangos que ya tiene el sistema que toca (la vasija, la despensa, la cuenca, la peste). La suma de lo que la magia ahorra en una partida se mide (prueba T4) y no pasa el 10 % de las pérdidas de la colonia.

#### Ficha M1 · El Ruego (lo que se pide a un dios)

| Campo | Qué es |
| --- | --- |
| De dónde viene | De un dios despierto. El saber "La palabra que pide" aparece como línea de indagación el día que despierta el primer dios (raro, social o fe); lo saben quien reza por todos y los devotos que lo aprenden |
| Mecánica | Quien lo sabe **pide** el favor de la tabla cuando su condición se cumple (sequía → agua; peste → bancal), uno por estación y dios, solo si el dios tiene poder ≥ 30 y favor ≥ 0. Con el ajuste en "Cuando aprieta", solo pide en crisis. La **súplica** (milagro) es siempre del jugador. Pedir con el dios molesto ofende (un dios celoso más) |
| Precio y riesgo | Hondura +15 por ruego, +40 la súplica; un voto por cada favor grande; si el dios no responde, la carta dice por qué ("Bruma no responde: el pozo sigue sucio") |
| Aviso | La carta del ruego antes de pedir, en "Cuando aprieta"; Pendientes muestra los votos con plazo |
| Vista 3D | El que ruega en el altar con los brazos alzados; una columna de luz del color del dios sobre el altar mientras escucha; la respuesta cae como partículas de la esfera en el lugar (gotas en el pozo, esporas en el bancal) |
| Reemplaza / si se pierde | Nada lo reemplaza. Si se olvida, el altar queda y el dios sigue, pero nadie sabe pedir: solo actúa por su cuenta |
| Historia | Crónica: "{n} le pidió agua a Bruma y el pozo volvió" (2); la súplica respondida, importancia 3 y nombre del año ("el Año del Ruego"); palabra en la lengua del concepto "pedir" |
| Momento | El primer ruego respondido: la columna de luz y una línea en la barra |
| Era | Piedra Viva en adelante |

#### Ficha M2 · Las Marcas (lo que se graba y sostiene)

| Campo | Qué es |
| --- | --- |
| De dónde viene | De la piedra y de la escritura: "La marca tallada" (Asentamiento; pide Grabar y Muescas de cuenta) y "Las runas que sostienen" (Bronce y Runas; pide la escritura rúnica, cuya palabra ya sale del concepto "secreto") |
| Mecánica | Una marca se graba en una pared, un suelo, un umbral o una pieza (sobre el Grabar del menú 🔨) y obra en un radio chico mientras dure. Cinco marcas: **firmeza** (en 5 casillas el techo no se derrumba por el suceso de siempre), **frescor** (en la despensa, lo guardado se pudre a la mitad, nunca menos que la vasija), **guarda** (en un umbral, una fiera o bestia no lo cruza sin romperla, y romperla avisa: gancho de criaturas), **calma** (en un dormitorio, sin pesadillas de sucesos) y **hallazgo** (en la mina, la veta más cercana a 8 casillas se ve). La colonia propone marcas nuevas con carta (lo intermedio, cimiento 13: "La marquera propone una marca de firmeza en la galería agrietada": aceptar, mover o rechazar) y **las repasa sola** |
| Precio y riesgo | Cuesta ocre o ceniza de hueso; las fuertes (guarda), un material de criatura (gancho). Hondura +10 al grabar. Se gasta en cuatro tramos como lo hecho a mano (cimiento 21) y avisa antes de apagarse |
| Aviso | "La marca de firmeza se está gastando: repasarla" en Pendientes, si no hay quien la repase |
| Vista 3D | Surcos que brillan suave en la pared, del color de su marca (firmeza ocre, frescor azul, guarda rojo, calma violeta, hallazgo dorado); al gastarse, el brillo late; muerta, el surco queda oscuro |
| Reemplaza / si se pierde | Si se olvida, las marcas siguen hasta gastarse y nadie las repasa: quedan **marcas muertas** a la vista. Las tecnologías que hacen lo mismo más tarde (puntales, despensa fresca, puerta) no las borran |
| Historia | Cada marca lleva firma ("Marcada por Hilda, año 12"); crónica "La galería de Kud no cayó: la sostenía la marca de Hilda" (2); la tarjeta dice "La sostiene una marca" en el "¿Por qué?" del derrumbe que no pasó |
| Momento | La primera marca: el surco se enciende en un trazo |
| Era | Asentamiento (marca tallada, firmeza y frescor); Bronce y Runas (las cinco); Imprenta (libros de marcas: las de firmeza y frescor se aprenden sin maestro) |

#### Ficha M3 · La Vigilia (los lugares que hablan)

| Campo | Qué es |
| --- | --- |
| De dónde viene | De los **lugares de poder** de cada sitio: de 0 a 3 por mapa local, salidos de la semilla del lugar sin cambiar el generador (una lista aparte, como las ruinas): la **veta que canta**, el **agua honda**, la **piedra del rayo**, la **grieta que respira**. Más en montaña y cavernas, menos en llanura. Se dicen en la tarjeta del lugar al elegir dónde empezar (cimiento 9). El saber "Velar" es de la Piedra Viva |
| Mecánica | Quien sabe velar y tiene don va solo, en sus ratos, a velar una noche en el lugar (Lo de siempre): su línea de indagación avanza un día más. El jugador puede pedir una **vigilia larga** ("Que vele por {línea}", tres toques): adelanta la línea un tercio, o da una **visión** de lo que viene (el próximo suceso grande del director con 5 días más de aviso, una por estación), o acerca el despertar de un espíritu (cuenta como 10 días del umbral) |
| Precio y riesgo | Hondura +20 la noche, +50 la vigilia larga; con hondura alta, riesgo de **quedarse en la visión** (dos días ausente, sin comer, con su carta); un lugar velado mucho se **cansa** (rinde la mitad una estación) |
| Aviso | La carta de la vigilia larga dice la hondura con la que sale y el riesgo |
| Vista 3D | El lugar tiene su luz tenue y su partícula (zumbido de polvo dorado en la veta que canta, vapor en el agua honda, chispas en la piedra del rayo, neblina en la grieta); el que vela, sentado, con un halo que crece con la noche |
| Reemplaza / si se pierde | Si se olvida, los lugares siguen ahí y nadie los vela; la tarjeta dice "Antes velaban aquí" |
| Historia | La chispa de un saber cuenta dónde nació: "En la grieta que respira, Ovo soñó la rueda" (crónica 2); el lugar toma nombre en la lengua la primera vez que da una visión |
| Momento | La primera visión: el halo y una línea en la barra |
| Era | Piedra Viva en adelante; en Bronce, la vigilia en el templo; en Gremios, los monasterios de la vigilia (gancho con las academias) |

#### Ficha M4 · La Mezcla (lo que dan los cuerpos)

| Campo | Qué es |
| --- | --- |
| De dónde viene | De los materiales de las **criaturas fantásticas** (gancho: escamas, hiel, ceniza de su hueso; lo define el diseño de criaturas) y de hongos raros que ya existen (luz fría, setas de luz). Saber "La olla que cura" (Asentamiento: pide barro cocido y fuego) |
| Mecánica | Remedios y brebajes que se cuecen en una vasija: **ungüento** (una herida baja un tramo; rutina sola para los heridos), **brebaje del ojo** (ver en lo oscuro 5 días: cavar lo hondo sin antorcha), **brebaje del aguante** (frío y fatiga sin pensamiento malo 3 días), **sueño hondo** (descanso de dos noches en una). Lo cotidiano (ungüento) solo; los brebajes, a pedido o en "Cuando aprieta". El veneno para la caza queda como gancho de la fase 9 y de criaturas |
| Precio y riesgo | Material raro (lo limita la criatura, que no se cría a voluntad); la mezcla sale bien o mal con la misma regla de calidad de lo hecho a mano (cimiento 21: mano, material, saber y una suerte chica que se dice); mal hecha, enferma un día; tomada seguido, **la piden** (pensamiento "Pide el brebaje" una estación) |
| Aviso | La tarjeta del brebaje dice su grado y su riesgo; la dependencia se ve en la ficha antes de que pese |
| Vista 3D | Vasija humeante de su color sobre el fuego; frascos en la repisa; quien tomó el brebaje del ojo tiene los ojos claros que brillan en lo oscuro |
| Reemplaza / si se pierde | El ungüento lo reemplaza la medicina de las eras siguientes (que no la borra: quedan las dos); sin portador, las vasijas hechas se usan y no se hacen |
| Historia | La primera mezcla con material de una criatura lleva su nombre ("la hiel del {criatura} que mató Durna"); crónica 2 |
| Momento | La primera mezcla: el humo de color sube |
| Era | Asentamiento; Bronce (alambiques); Vapor (la química la vuelve oficio) |

#### Ficha M5 · La Callada (el secreto de la muerte)

| Campo | Qué es |
| --- | --- |
| De dónde viene | Raro y prohibido. Lo da un dios con la esfera de la muerte despierto y con poder ≥ 60 a un devoto (un sueño, como el secreto que en Dwarf Fortress da un dios de la muerte), o se halla en la tablilla de un santuario (8b). Saber "Lo que dicen los callados" |
| Mecánica | **Hablar con un muerto** en su tumba (decisión del jugador cada vez, tres toques): recuperar **un saber que el muerto sabía y la colonia perdió** (vuelve a un portador, que lo sabe a medias: cimiento 14, lo perdido tiene un camino de vuelta con precio), saber qué quiso dejar (cierra un pleito de herencia), o qué vio (una ruina, una veta). Levantar a los muertos **no** es de la colonia (pregunta 16 para David): existe solo en el mundo, como gancho de criaturas y de la fase 9 (el nigromante de fuera) |
| Precio y riesgo | Hondura +60; quien habla **envejece** dos años cada vez (canas en el modelo); los demás dioses se ofenden (favor −15, salvo el de la muerte); quienes lo saben se asustan (pensamiento, y el bando "Los que temen a los callados" si son tres o más); un muerto sin tumba no contesta |
| Aviso | La carta dice todo eso antes del toque |
| Vista 3D | Niebla fría sobre la tumba; la figura del muerto, translúcida y azulada, sentada frente a quien habla (el modelo del colono con su `dwarfLook`, sin color propio) |
| Reemplaza / si se pierde | Si se olvida, nadie vuelve a hablar con ellos; la crónica guarda lo que dijeron |
| Historia | Crónica 3: "Ovo habló con Hilda en su tumba: volvió «Barro cocido»"; la palabra en la lengua sale del concepto "silencio" |
| Momento | La primera vez: la niebla, la figura y una línea en la barra, sin pausa |
| Era | Desde el Asentamiento, si se da; más común en Bronce (templos de los muertos) |

#### Las bendiciones y maldiciones de las personas

- **Tocado por un dios.** Una vez por generación, un dios despierto con favor alto marca a un devoto: tiene don alto, aprende el Ruego más rápido y por él habla el avatar si aparece. Se ve (una línea de luz en el gorro) y queda en su biografía.
- **Profanación.** Quitar el altar de un dios despierto sin rito de despedida; llevarse una reliquia de su templo o de un santuario de las ruinas; matar en su templo; vender una reliquia consagrada (el comercio la pone en "Nunca" por defecto: cimiento 22). Toda profanación que nace de una orden del jugador lleva su aviso en la carta o la tarjeta **antes** ("Llevarse el cuenco del alba ofende a Duru, la de los de antes").
- **Maldición.** Cae sobre **quien lo hizo** (si fue por orden, la carta lo dice: "Lo hizo Ovo por orden tuya"), el mismo día, con carta que dice quién, por qué, qué dios y cómo se levanta. Tres maldiciones, con nombres propios:
  - **El Desvelado**: no duerme ni sueña; trabaja de noche; quienes duermen cerca descansan peor (se ve: ojos sin párpado caído, siempre de pie).
  - **El Seco**: lo que cocina se agria y el bancal que cuida no crece (la colonia lo aparta sola de la cocina y los huertos si lo sabe; se ve: manos grises).
  - **El Mudado**: en las noches de la señal de su dios se vuelve una criatura de su esfera (el cuerpo lo pone el diseño de criaturas; sin él, queda como fiera de la fauna). No se contagia en el tramo de las maldiciones; si el diseño de criaturas da contagio, entra con su aviso.
- **Levantarla.** Devolver lo robado, rehacer el altar con el rito, una peregrinación (expedición de la 7b al santuario) o una súplica con voto. Quien muere maldito y sin rito puede no descansar (gancho de criaturas: "el que vuelve"). En Caótico, la maldición puede pasar a un hijo (con su aviso al nacer); en Calmo y Clásico, nunca.
- **Los demás lo saben o no.** La colonia se entera de una maldición cuando la ve (tres noches de Desvelado, dos guisos agrios); antes, solo el jugador lo sabe por la carta. Eso abre decisiones sociales: esconderlo, apartarlo o pedirle al consejo.

#### Reliquias y artefactos

Una pieza con nombre (6g) o un artefacto hallado (8b) se puede **consagrar** a un dios en su templo (carta de tres toques): +5 de poder, ánimo de los creyentes al verla, no se usa ni se da. Una reliquia robada por otro pueblo es agravio grave (comercio y fase 9). Los artefactos de los santuarios ya vienen consagrados a su dios olvidado.

### Cómo crece con las eras

| Era | Dioses | Magia |
| --- | --- | --- |
| 1 · Piedra Viva | Espíritus que despiertan; altar de piedras paradas; señales y favores | Ruego, Vigilia |
| 2 · Asentamiento | Templo en un cuarto; votos de cosecha; dioses olvidados de las ruinas | Marca tallada (firmeza, frescor), Mezcla, Callada (rara) |
| 3 · Bronce y Runas | Esfera nueva: **la fragua**. Templos grandes con nombre, reliquias, peregrinaciones entre ciudades | Las cinco runas; vigilia en el templo; alambiques |
| 4 · Hierro y Reinos | Esfera nueva: **el juramento**. La ley de la fe (leyes que nacen de ofensas repetidas: "Nadie cava de noche"); dioses del reino que valen para todas las ciudades | Runas en armas y puertas (solo guarda: gancho de la fase 9) |
| 5 · Gremios | Esfera nueva: **el oficio**. Cada gremio con su santo (un muerto con nombre que se venera) | Monasterios de la vigilia; Mezcla de gremio |
| 6 · Pólvora e Imprenta | Esfera nueva: **la letra**. Reforma: el credo apartado puede volverse doctrina | Libros de marcas: firmeza y frescor sin maestro |
| 7 · Vapor | Esfera nueva: **el humo**. La fe aprieta: el poder de los dioses baja si los templos se vacían en las ciudades densas (causa en renglones), y la colonia decide si los sostiene | La química vuelve oficio a la Mezcla; las runas en las calderas (menos averías, con su tope) |
| 8 · Rayo | Esfera nueva: **el rayo atado** | Marcas en las máquinas y en las líneas: avisan antes de un corte |
| 9 · Estrellas Profundas | Esfera nueva: **lo que está arriba de todo**. Dioses de las estrellas; los dioses viejos siguen en sus templos hondos | La vigilia de las estrellas (visión desde el observatorio); lo que sigue lo escribe la partida |

Lo viejo no desaparece en silencio (cimiento 19): un altar de piedras paradas sigue en la sala más vieja aunque haya catedral, y la tarjeta dice "Aquí despertó Bruma, año 4".

### El juego abierto (pregunta 3): por qué esto sostiene una partida larga

- **Los dioses tienen vida.** Nacen con las eras, despiertan, envejecen con sus creyentes, se duermen, vuelven desde las ruinas. En cien años una colonia puede tener la edad de un dios y la de otro, y la crónica las nombra ("la Edad de Bruma").
- **El panteón compite.** El cisma con dioses reales, los celos, los dioses ajenos de los migrantes y los olvidados de las ruinas son tensiones que no se cierran.
- **Lo perdido vuelve con precio.** La Callada, las ruinas y la vigilia abren caminos para recuperar saber, y cada uno cuesta algo distinto.
- **Las deudas se heredan.** Los votos y las maldiciones cruzan generaciones y ciudades.
- **El legado.** Si David dice sí a la pregunta 6, los dioses del pueblo pasan a la historia previa de la partida siguiente (`legadoDe` suma `dioses`) y sus templos son santuarios en las ruinas.

### Lo desquiciado: dioses caprichosos, magia que se desboca y cadenas (agregado el 23 de diciembre de 2026)

David, el mismo día: *"Si me preocupa que lo estamos haciendo poco caótico, quiero que de verdad puedan pasar cosas inesperadas, como en nuestros juegos de referencia. Que sea desquiciado el juego"*. Lo de arriba es el piso legible; esto es lo que lo vuelve impredecible. La regla que no se afloja: **todo tiene una causa que se puede leer después** (el "¿Por qué?" arma la cadena entera, eslabón por eslabón), aunque no siempre haya aviso antes. Los cimientos 16 y 18 no se cambian aquí (otro agente prepara la propuesta general del caos, rama `caos-propuesta`); si se acepta esa propuesta ("Propuesta: un juego desquiciado", que además llama "Desquiciado" al nivel Caótico), lo de Caótico de este diseño vale para ese nivel; la tabla del final marca qué avisos de este diseño serían opcionales si se aflojan.

**1. Dioses con antojos.** El temperamento deja de ser solo un multiplicador:
- **Caprichoso:** una vez por año (dos en Caótico) tiene un **antojo** que sale del estado real: la persona que más le rezó, la última cosa de su esfera que pasó, el relato suyo más contado ("Bruma quiso oír otra vez el canto de Ovo"). El antojo se cumple solo, para bien o para mal, sin ofensa: cambia el color del agua del pozo una estación, se lleva a alguien a velar tres noches, hace crecer setas en la cama de la Voz. La carta llega cuando pasa y dice el antojo.
- **Celoso:** si otro dios recibe una ofrenda grande, se cobra una pequeña sin avisar (una vasija rota en su altar, una noche sin sueño a quien la dio). Sin daño a la vida.
- **Generoso:** **regalos de doble filo**: el favor llega más grande de lo pedido y trae su problema: la veta que se muestra pasa justo debajo de una cuenca, la brasa que no se apaga prende la leña acopiada, el bancal bendecido crece tanto que invade el pasillo y pide manos, el tocado por el dios se cree más que la Voz (bando nuevo).
- **Los dioses se meten donde nadie pidió:** con poder ≥ 50, un dios puede tomar partido en un pleito, una sucesión o un cisma (favorece a su devoto: el otro bando lo lee como trampa), o bendecir al hijo de alguien y no al de otro. Es causa de bandos y de rencores, no de muertes.

**2. Magia que se desboca.** Cada uso tiene una probabilidad de **desborde** que crece con la hondura de quien la usa y baja con el grado de su mano (la regla de calidad del cimiento 21; en Calmo la mitad, en Caótico el doble). La carta dice después qué pesó ("Hondura 72, mano torpe, el lugar cansado"):

| Fuente | Desbordes posibles |
| --- | --- |
| Ruego | **Responde otro dios** (el que no se pidió, y ahora quiere su parte: voto nuevo); **responde de más** (llueve tres días en vez de uno: crecida en la vega); el dios **se queda mirando** (señales sin parar una estación: los creyentes no duermen bien) |
| Marcas | **La marca se invierte**: la de firmeza **pega** la roca y un pasillo se cierra (se cava de nuevo); la de guarda **encierra** a los de adentro hasta que alguien la rompe; la de frescor **hiela** lo guardado (se pierde un tercio, pero dura); la de hallazgo muestra una veta **que no existe** (mineros cavando en vano, codicia sin premio) |
| Vigilia | **Visión compartida**: toda la colonia sueña lo mismo y actúa en consecuencia un día (gancho de la "aldea que bailó" de los sucesos raros); el velador vuelve con un **saber torcido** (sabe hacer algo que nadie entiende y que sale mal la primera vez); **el lugar despierta** (un lugar de poder cambia de clase o se apaga para siempre) |
| Mezcla | **La vasija estalla** (herida leve, fuego en la cocina); el brebaje **muda** a quien lo toma (ojos que no se cierran una estación, voz que cambia: los demás lo miran distinto); **plaga de la mezcla** (la hiel de la criatura atrae a otras de su especie: gancho de criaturas) |
| Callada | **El muerto no se va** (se queda junto a su tumba y habla de noche: gancho de criaturas, "el que no se fue"); **dice de más** (un secreto que abre un pleito o un cisma: "Hilda dijo que el pozo era de Durna"); **contesta otro muerto** (uno que nadie llamó, con un saber que nadie sabía que se había perdido) |

**3. Cadenas con los otros sistemas.** Los actos y desbordes entran al motor de sucesos raros (6d) como **detonantes**: detonante divino o arcano × lugar × persona × desenlace, con su presupuesto de rareza y sus ganchos de décadas. Ejemplos de cadenas que deben poder salir (cada eslabón con su causa en la crónica):
- El castigo del agua agria un pozo → la ronda del agua aprieta → alguien rompe su turno → pelea en la orilla → el consejo falla a favor de su sangre → bando → cisma hacia el dios del agua.
- El milagro del fuego en el invierno más duro → la hoguera calienta como dos → chispas en la leña → incendio de la despensa → hambre → la Voz pierde el respaldo → disputa de sucesión.
- La marca de hallazgo muestra una veta rica → la crónica la cuenta → una caravana lo lleva como rumor deformado ("tienen oro de los dioses") → codicia de un clan → hueste (8c, fase 9).
- El avatar del dios de los hongos anda por los huertos → donde pisa crecen setas de luz y la peste retrocede → un bancal ajeno queda sin bendecir → envidia → pleito por el bancal.
- El Seco cocina sin que nadie lo sepa → tres guisos agrios → todos lo culpan al cocinero equivocado → agravio → cuando se sabe la verdad, el consejo decide qué hacer con el maldito.
- Una visión compartida hace que todos caven hacia el mismo lugar → se abre una caverna con una criatura dormida (gancho de criaturas).
- El dios olvidado que se volvió a encender guarda rencor contra los descendientes de quien tomó su santuario → castiga las caravanas de ese clan → el clan culpa a la colonia → guerra por la fe.

**3b. Lo escondido entre nosotros** (idea 10 de la "Propuesta: un juego desquiciado" de `docs/decisiones.md`). Un migrante puede llegar **ya maldito** (profanó en otro lado: el santuario de un clan, una reliquia ajena) o **tocado** por un dios ajeno. Ni la colonia ni el jugador lo saben al llegar; las señales están en el mundo (no duerme, lo que cocina se agria, desaparece en las noches de la señal de su dios) y la crónica cuenta después "lo que de verdad pasó", con la profanación que lo causó. Es la única maldición sin carta en el momento, y solo en Clásico y Caótico (en Calmo, la carta llega cuando entra).

**4. Lo que el jugador puede hacer.** Leer la cadena entera en el "¿Por qué?" de la última carta (hasta 5 eslabones, cada uno tocable a su hecho de la crónica), cortar una cadena en su siguiente eslabón (la carta del pleito, la de la sucesión, la expiación), y en el ajuste "¿Cuánto usan lo arcano?" bajar el riesgo de desborde a cambio de menos efecto.

**5. Qué avisos serían opcionales si se aflojan los cimientos 16 y 18** (hoy todos se cumplen; esta es la lista para la propuesta del caos):

| Aviso de este diseño | Hoy | Si se aflojan 16 y 18 | Recomendación |
| --- | --- | --- | --- |
| Días de aviso antes de un castigo (3 / 5 / 2) | Siempre | Opcional en Caótico: el castigo puede llegar sin aviso, pero solo con una ofensa pendiente que ya se veía en el panel | Aflojar solo en Caótico |
| Aviso en la tarjeta antes de una orden que ofende o profana | Siempre | Opcional: la ofensa se dice después | Mantener (es información que el jugador ya pidió al tocar) |
| Señal en el lugar antes de una muerte por causa divina (grietas, aire que pesa) | Siempre | Opcional en Caótico | Mantener: la muerte sin señal es la que más frustra en DF |
| Carta del riesgo de hondura antes de una orden arcana | Siempre | Opcional: basta la barra de la ficha | Aflojar (es la barra que critican en RimWorld) |
| Antojos, celos, regalos de doble filo, desbordes | **Sin aviso** (solo causa después) | Igual | Ya son lo inesperado |
| Carta de la maldición en el momento | Siempre (después del hecho) | Opcional: el jugador se entera cuando la colonia lo ve | Aflojar en Caótico (es el detective de los vampiros de DF) |
| Aviso al nacer un hijo con maldición de linaje (Caótico) | Siempre | Opcional | Aflojar |
| Tope "ningún efecto arcano mata" | Siempre | Un desborde puede matar en Caótico, con causa después | Mantener en Calmo y Clásico |

**6. Lo que lo mide.** Dos pruebas más en "Las pruebas con semillas": **T10** (todo suceso divino o arcano sin aviso tiene en la crónica su cadena de causas con al menos un eslabón anterior que existe, y el "¿Por qué?" no tiene cláusulas falsas) y **T11** (en 20 semillas × 100 años en Caótico, al menos 15 tienen una cadena de 3 eslabones o más que empieza en un dios o en la magia y termina en otro sistema; en Clásico, al menos 8; en Calmo, al menos 3).

### Integración con lo existente

- **Religión (fase 7, tramo 2).** Ver la tabla "Qué es real y qué sigue siendo creencia". Una regla nueva en la lejanía: "Su dios despertó" (−10: la fe se afirma) y "Su dios no responde" (+20, la de siempre, ahora verdad). Una ley nueva posible (tramo 3): **la ley de la fe**, que nace de una ofensa repetida tres veces en un año, con la misma carta de tres toques.
- **Saber (cimiento 14).** Las técnicas son descubrimientos del dominio "arcano" agregados al final de `src/content/saber.ts`, con `seVe`, portadores y olvido; los lugares de poder y las ruinas son exposición; la Callada es el único camino nuevo para recuperar lo perdido. El medidor de conocimiento las cuenta como cualquier otro saber; ninguna es clave para pasar de era (la magia no reemplaza el camino de la era).
- **Eras.** La tabla de arriba. El medidor de estabilidad suma una causa: "Bruma está complacida +3" o "Dos dioses se disputan la fe −4".
- **Historia previa (8a).** Cada pueblo de la historia tiene dioses (de su espíritu, con un flujo propio "historia:dioses" para no mover lo que ya sale de la semilla); los sucesos de la leyenda suman milagros, profanaciones y templos (como sucesos de importancia 2 y 3 en un arreglo aparte); los santuarios son de dioses con nombre.
- **Ruinas (8b).** El santuario en ruinas muestra su altar caído; estudiarlo da el mito, la tablilla de la Callada (rara) y el altar que se vuelve a encender; sus artefactos vienen consagrados y llevárselos es profanación avisada.
- **Mundo exterior (8c).** Dioses de los clanes, rumores de milagros, la escasez que dejan sus bendiciones y castigos, y la hueste por una profanación (agravio "profanación" que pesa como el de la guerra).
- **Criaturas (ganchos de "Criaturas fantásticas", que este diseño llena con sus nombres).** Por `MagiaCriaturasHook` de `src/core/criaturas/api.ts`:
  - **`origen` y `dios`.** Una Grande **sierva** es mensajera y guardiana de un dios (a menudo de un santuario de las ruinas): matarla es **profanación** de ese dios, y la carta de la cacería lo dice antes ("Es sierva de Duru"). Una Grande **obra** nació de un dios en la leyenda (8a: un castigo o un milagro de los de antes); en la partida no nacen obras nuevas salvo por un desborde rarísimo de una súplica en Caótico, con su cadena después.
  - **`donDe` (el don).** El catálogo de dones sale de las esferas (`DONES` en `src/content/magia.ts`): piel de roca (piedra), aliento de brasa (fuego), mirada que hiela (muerte: golpe de miedo, no de muerte), arrastre (agua), vuelo corto (cielo), temblor al pisar (montaña), esconderse en la sombra (oscuridad), esporas que adormecen (hongos), olor de lo hondo que pierde (profundidad), sueño que llama (sueños). Cada uno con su escalón de aviso y su remedio que se aprende (reglas 2 y 3 de las criaturas).
  - **`esencia`.** `esencia.de` es una esfera; la Mezcla la usa para sus brebajes (ojo: oscuridad o profundidad; aguante: montaña o fuego; sueño hondo: sueños; ungüento: hongos o agua) y las marcas de guarda la piden (cualquier esencia de una Grande); la cantidad `n` es cuántas mezclas o marcas da.
  - **`ofrenda`.** Lo que se le da a una Grande sierva sube el favor de su dios despierto (como una ofrenda en su altar); a una natural, nada más que lo que dicen las criaturas.
  - **`alMorir` y `lugarDeMuerte`.** Los usan los muertos inquietos del dios de la muerte, el Mudado (que muere como su criatura y deja sus restos) y los lugares de poder (el lugar de una muerte grande puede volverse uno). Los muertos que vuelven son de este diseño y, si existen, usan un cuerpo del bestiario.
  - **Criaturas sagradas.** Matar a una criatura de lo oscuro que no atacó es la ofensa del dios de la oscuridad; los dioses mandan criaturas de su esfera como **señal** (bandada, polillas, un pez blanco en el pozo).
- **Fase 9 (enchufes de su regla 17, con sus nombres).**
  - **`FeHook.ganas(clan)`** suma la parte "fe" a las ganas de guerra de un clan cuando su dios despierto tiene una ofensa nuestra: una reliquia suya robada o vendida, su santuario profanado, el dios olvidado que encendimos y que era de sus antepasados, o una maldición que cayó sobre uno de los suyos por algo que le hicimos. La frase sale de la ofensa ("Su diosa pide el cuenco que nos llevamos de Kud"). Va como `Razon` `{ k: "fe" }`, con el enviado y los avisos de la 9: un dios no salta el aviso.
  - **`FeHook.perjurio(bando, dios)`.** La cláusula **juramento** de una tregua es un **voto** ante el dios nombrado; romperlo es la ofensa "voto" (favor −40) de ese dios contra quien rompe, con aviso en la carta que ofrece romperla y castigo con la escalera de siempre.
  - **`MagiaHook.lance(choque, bando)`** devuelve `Modificador` con causa: la marca de guarda en una puerta (aguante +), la oscuridad que esconde (la emboscada no se ve), el cielo que avisa (la hueste no sorprende), la súplica respondida (niebla: fuerza del atacante −20 %). La magia de la colonia **no daña** en la guerra; un **desborde** sí puede, con los grados de golpe de la 9 y su regla de aviso antes de morir.
  - **Lo que queda:** una batalla con milagro o con avatar puede volverse lugar de poder o santuario (la fase 9 anota el hecho; este diseño lo convierte).
  - Maldecir a un enemigo **no existe** para la colonia.
- **Varias ciudades (7b).** El dios es del pueblo; su poder suma los creyentes de todas las ciudades (las dormidas, por su resumen); cada ciudad puede tener su altar; los actos solo ocurren en la ciudad mirada, y en las dormidas como tasa (una sequía aliviada, una peste que retrocede) que se cuenta al despertar.
- **Dificultad.** En `src/content/dificultad.ts`, cinco campos nuevos:

| Campo | Calmo | Clásico | Caótico |
| --- | --- | --- | --- |
| Días de aviso antes de un castigo (`diosAvisoDias`) | 5 | 3 | 2 |
| % de la fuerza del castigo (`diosCastigoPct`) | 50 | 100 | 130 |
| % de lo rápido que se olvida una ofensa (`diosOlvidoPct`) | 200 | 100 | 70 |
| % de la frecuencia de señales, favores y avatares (`diosActosPct`) | 80 | 100 | 160 |
| Maldición que pasa a los hijos (`maldicionLinaje`) | no | no | sí |
| % del riesgo de desborde de la magia (`desbordePct`) | 50 | 100 | 200 |
| Antojos del dios caprichoso por año (`antojosAnio`) | 1 | 1 | 2 |

  En los tres, toda la escalera vale: no hay castigo sin ofensa ni sin aviso. Los antojos, celos, regalos de doble filo y desbordes ("Lo desquiciado") no tienen aviso antes, pero sí su causa después.

### Vista 3D (cimientos 5 y 19)

Modelos por código, low-poly, color por vértice, en `src/tres/modelos/dioses.ts` (registrado por `modelos.ts`; muestras en `inventario.ts`):

| Modelo | Estados | Alto (PC) / bajo (celular) |
| --- | --- | --- |
| Altar (`altar`) | espíritu dormido (piedras paradas de siempre, del modelo `senales`); despierto (la piedra del medio con una franja que late del color del dios); enfriado (se durmió) ; profanado (piedras caídas) | ≤ 300 / 160 triángulos |
| Templo (`templo`) | dintel y altar; con reliquias en nichos; grande (Bronce: columnas cortas, escalones) | ≤ 900 / 500 |
| Columna de luz (`luz_dios`) | escucha; responde | un cono sin luz propia, aditivo; en bajo, sin partículas |
| Partículas de esfera (`esfera_fx`) | diez estilos (polvo dorado, chispas, niebla, pulso, gotas, esporas, sombras, nube, ondulación del piso, polillas) | solo alto; en bajo, un destello de un cuadro |
| Señal en el cielo (`cielo_dios`) | nube quieta o velo de su color sobre la entrada; bajo tierra, la roca del altar y las vetas cercanas laten | un plano con degradé |
| Avatar (`avatar`) | la forma del mito armada por partes (topo, anciana, gusano, pez, ave, gigante, tortuga, oso, polilla, zorro de humo…: las formas de `ESFERAS_DEF.forma`), grande (3 a 5 casillas), con el color del dios y sin sombra dura | ≤ 2500 / 1200; uno a la vez |
| Marca (`marca`) | encendida; gastándose (late); muerta | se funde en la malla del muro como el grabado (`PiezaMalla`) |
| Lanzador (en `colono`) | brazos alzados (ruego); sentado con halo (vigilia); ojos claros (brebaje); canas y espalda curva con la hondura alta; línea de luz en el gorro (tocado); maldiciones: siempre de pie (desvelado), manos grises (seco) | partes nuevas del colono, `soloAlto` las finas |
| Lugar de poder (`lugar_poder`) | los cuatro, con su luz tenue | ≤ 200 / 100 |
| Muerto que habla (`callado`) | el colono translúcido sentado frente a su tumba, con niebla | el mismo modelo del colono, material translúcido |

**Color de cada dios:** sale de un hash de su nombre a una de 10 tintas que no chocan con las de la sociedad (ámbar de la doctrina y violeta del cisma se conservan como borde). **Se lee primero por forma y brillo:** lo divino brilla y no recibe luz; lo natural, no. **Costo de dibujo:** como mucho un avatar y 12 columnas o partículas a la vez; en el celular, sin partículas.

**Pantalla.** El panel 🗿 pasa a **Dioses y espíritus**: cada dios con su poder en renglones, su favor (la barra de siempre), **lo que lo ofende** en una línea, lo que dio y lo que cobró, sus votos con plazo y sus creyentes; los dormidos, como hoy. La ficha suma "Hondura" con su barra en quien usa lo arcano y "Maldito: {nombre} ({por qué})". Todas las cartas nuevas respetan `LIMITES` (título 32, texto 230, opción 40) y los 44 px. El panel se carga con `import()` (`src/client/dioses-ui.ts`, reexportado en `paneles.ts`).

**Lo que se cuenta.** Prefijos nuevos de la crónica (`cronica/api.ts`): `dios:` (despierta, señal, favor, aviso, castigo, milagro, avatar, duerme, olvidado), `magia:` (primera vez de cada técnica, marca que sostuvo, visión, mezcla fallida, habló con un muerto), `profanacion:` y `maldicion:`. Los actos de importancia 3 nombran el año. Las palabras de la magia salen de la lengua de cada cultura por conceptos (pedir, secreto, ojo abierto, hiel, silencio) y derivan en los dialectos de las ciudades hijas.

### Lo que cuesta (cimiento 7)

- **Dioses:** una pasada por día de O(dioses + creyentes) que reusa la lista de creyentes que ya arma la sociedad (meta: mediana < 1 ms con 500 creyentes y 10 dioses, como la sociedad hoy). Las ofensas llegan por ganchos de los sistemas que ya existen, en el momento en que pasa la cosa (sin barrer el mapa). Los dioses de los clanes, una vez por estación en el paso del exterior.
- **Magia:** la hondura vive en el bloque (un mapa persona → número, solo de quienes usan lo arcano: decenas); las marcas son una lista (tope 64 por ciudad) con su casilla y su desgaste, consultada por los ganchos del derrumbe, la despensa, el sueño y la fauna con un índice por bloque de 16 × 16; la sensibilidad es pura.
- **Meta por tick:** menos de 0,01 ms de media; nada en el tick salvo los ganchos (el resto, en la pasada del día en tajadas, como el saber).
- **N1 y ciudades dormidas:** los favores y castigos como tasa en el resumen; nada por persona.
- **Guardado:** bloques chicos (menos de 20 KB con todo despierto).

### Las pruebas con semillas que lo validan

| # | Prueba | Dónde | Cómo se mide |
| --- | --- | --- | --- |
| T1 | Determinismo y guardar y seguir igual a no guardar, con un dios despierto, una ofensa pendiente, un voto, cinco marcas, un lanzador con hondura 70 y una maldición | rápida, `src/core/dioses/dioses.test.ts` | `stateHash` igual guardando a mitad de un aviso |
| T2 | **Lo de antes no cambia**: con el módulo instalado y ningún dios despierto, dos años de las semillas 1, 2026 y la partida guardada de la fase 7 dan el mismo `stateHash` de todos los bloques viejos que sin el módulo (ningún flujo viejo saca un número de más) | rápida | comparación de huellas por bloque |
| T3 | **Ningún castigo sin aviso**: en 20 semillas × 100 años, cada `dios:castigo` tiene antes un `dios:aviso` del mismo dios y la misma ofensa con los días de su dificultad, y cada `maldicion:` tiene antes su `profanacion:` con la carta de aviso; ninguna muerte con causa divina sin señal en el lugar | lenta, partes en `src/core/dioses/partes/` (`reparto.ts`) | recorrido de la crónica |
| T4 | **No es el botón de ganar**: las mismas 20 semillas con lo arcano en "Lo de siempre" y en "Nada": la comida queda en la banda de ECON-01 en las dos; las muertes y las hambrunas no difieren más de 15 %; los milagros ≤ 1 por dios cada 10 años; lo que la magia ahorra ≤ 10 % de las pérdidas | lenta, partes | métricas de `events/` y un contador de lo ahorrado por gancho |
| T5 | **Despiertan, pero no siempre**: en 20 semillas × 100 años, al menos 10 despiertan un dios y como mucho 18; al menos 3 tienen un segundo dios (cisma u olvidado) o uno que se durmió | lenta, partes | crónica |
| T6 | Costo: 500 creyentes, 10 dioses, 64 marcas y 20 lanzadores | rápida con `testing/perf.ts` | pasada del día mediana < `perfLimit(1)`; tick +0,01 ms |
| T7 | Contenido: cada esfera tiene ofensa, favor, castigo, señal, milagro, expiación y textos dentro de `LIMITES`; cada técnica tiene `seVe` y su riesgo | `content.test.ts` | lista |
| T8 | Historia: con dioses previos, `huellaHistoria` de los 20 mundos de la 8a no cambia (los dioses van aparte) y cada santuario tiene dios con nombre | rápida | huella |
| T9 | Vista: el inventario tiene muestra de cada modelo nuevo; capturas en PC (1080p) y Pixel 7 (384 px) del panel, las cartas, el altar despierto, una marca y el avatar | `modelos.test.ts` y Playwright | capturas en el scratchpad, nunca en `docs/` |
| T10 | Lo inesperado se lee después: cada suceso divino o arcano sin aviso tiene su cadena de causas en la crónica | lenta, partes | recorrido de la crónica |
| T11 | Cadenas: en 20 semillas × 100 años, una cadena de 3 eslabones o más que empieza en un dios o en la magia: Caótico ≥ 15, Clásico ≥ 8, Calmo ≥ 3 | lenta, partes | crónica (`dios:`, `magia:` y el hecho que cierra) |

### Tramos paralelos y sus contratos

El primero es corto y abre los demás, que pueden ir a la vez.

| Tramo | Qué | Archivos propios | Contrato que expone o usa | Bloque y flujo | Depende de |
| --- | --- | --- | --- | --- | --- |
| **MD0 · Contrato y contenido** | Tipos, ganchos vacíos y textos | `src/core/dioses/api.ts`, `src/core/magia/api.ts`, `src/content/dioses.ts`, `src/content/magia.ts`; campos nuevos en `dificultad.ts`; `st.arcano` (ganchos que no hacen nada) en `events/state.ts`; prefijos en `cronica/api.ts` | Expone todos los tipos de abajo | — | Nada |
| **MD1 · Los que despiertan** | Despertar, poder, ofensas, escalera de actos, votos, celos, quien reza por todos, súplica; la religión de la fase 7 leyendo al dios | `src/core/dioses/index.ts`, `src/core/dioses/ofensas.ts`, `src/client/dioses-ui.ts` | `diosesOf(sim)`: `DiosesVista`; llena `st.arcano.*` de los favores y castigos; lee `Lore.st.spirits` y la doctrina por `Sociedad` (sin cambiar sus bloques) | "dioses" FORMAT 1; flujos "dioses" y "dioses-actos" | MD0 |
| **MD2 · Ruego, Marcas y Vigilia** | Sensibilidad, hondura, las técnicas como saber, el ajuste de tres niveles, marcas con desgaste, lugares de poder | `src/core/magia/index.ts`, `src/core/magia/marcas.ts`, `src/core/magia/lugares.ts`; saberes al final de `src/content/saber.ts`; el dominio "arcano" en `saber/api.ts` | `magiaOf(sim)`: `MagiaVista`; usa `DiosesApi.pedir` (con un dios de prueba si MD1 no está) | "magia" FORMAT 1; flujo "magia" | MD0 |
| **MD3 · Profanación, maldiciones y reliquias** | Profanaciones con aviso, las tres maldiciones, levantarlas, reliquias consagradas | `src/core/dioses/maldiciones.ts`, `src/core/dioses/reliquias.ts` | `Maldicion`; usa `ObjetosConDueno` y la elaboración para consagrar; `MudadoHook.cuerpo` (si no hay criaturas, fiera de la fauna) y `alMorir` de `MagiaCriaturasHook` | "maldiciones" FORMAT 1; flujo "maldicion" | MD0; MD1 para probar con dioses reales |
| **MD4 · Mezcla y Callada** | Remedios y brebajes; hablar con los muertos y recuperar saber | `src/core/magia/mezcla.ts`, `src/core/magia/callada.ts` | Usa `esencia` de `MagiaCriaturasHook` y `saber.devolver` (un portador a medias) | dentro de "magia" (FORMAT 2) | MD2; criaturas para los materiales |
| **MD5 · Vista 3D y pantalla** | Los modelos de la tabla, la galería, el panel, las cartas, `?demo=dioses` | `src/tres/modelos/dioses.ts`, `src/client/dioses-demo.ts`, partes nuevas de `colono` | Lee `Snapshot.tres.dioses` (`DiosesFoto`) | — | MD0 (con fixtures); MD1 y MD2 para lo real |
| **MD6 · El mundo** | Dioses de la historia previa, santuarios, dioses de los clanes y sus rumores, agravio "profanación", el legado | `src/core/historia/dioses.ts`, cambios chicos en `ruinas.ts`, `exterior/index.ts`, `legado.ts`, `comercio` (agravio) | `HistoriaPrevia.dioses?: DiosPrevio[]` (opcional, con la misma regla de versión del generador que `HistoriaPrevia.bestias` de las criaturas; sin él se genera de la semilla al cargar); da `FeHook` a la 9 | dentro de "historia", "exterior" FORMAT 2 | MD0, MD1 |
| **MD7 · Eras** | Esferas nuevas por era y el crecimiento de las escuelas | Con la fase 10 | `ESFERAS` crece al final (los índices viejos no cambian) | — | MD1, MD2, fase 10 |

**El contrato (MD0), en resumen** (los nombres son el contrato; el detalle lo fija MD0):

```ts
// src/core/dioses/api.ts
export type ActoK = "senal" | "favor" | "aviso" | "castigo" | "milagro" | "avatar" | "antojo" | "celos" | "doble_filo" | "partido";
export interface Eslabon { hecho: number; causa: string } // la cadena que arma el "¿Por qué?" (hasta 5)
export type OfensaK = Esfera | "profanacion" | "voto";
export interface Ofensa { dios: number; k: OfensaK; causa: string; dia: number; avisoDia: number; persona: number }
export interface Voto { dios: number; que: string; plazo: number; de: number }
export interface DiosEstado { espiritu: number; origen: "propio" | "olvidado" | "nuevo"; despierto: number; dormido: number;
  ofensas: Ofensa[]; votos: Voto[]; ultimoFavor: number; ultimoMilagro: number; tocado: number }
export interface DiosesApi {
  despierto(espiritu: number): boolean;
  poder(espiritu: number): { total: number; causas: { texto: string; n: number }[] };
  ofender(k: OfensaK, causa: string, persona: number, casilla?: number): void; // lo llaman los sistemas
  ofenderia(k: OfensaK, casilla?: number): string | null; // para el aviso en la tarjeta antes del toque
  pedir(espiritu: number, favor: Esfera, quien: number): "si" | "no_responde" | "sin_poder";
}
// events/state.ts: lo que consultan los sistemas sin importar dioses ni magia
export interface ArcanoGanchos {
  derrumbe(i: number): string | null;   // causa si no cae (marca de firmeza, montaña quieta)
  podrir(i: number): number;            // % de lo que se pudre (100 sin nada)
  cuencaPiso(c: number): number;        // nivel mínimo en sequía (0 sin nada)
  avisoExtra(k: string): number;        // días más de aviso (cielo, sueños, visión)
  umbral(i: number): boolean;           // marca de guarda: la bestia no cruza
  esconde(): boolean;                   // oscuridad que esconde en una huida
}
// src/core/magia/api.ts
export interface TecnicaDef { id: string; escuela: "ruego" | "marca" | "vigilia" | "mezcla" | "callada";
  saber: string; hondura: number; tope: string; riesgo: string }
export interface Marca { k: "firmeza" | "frescor" | "guarda" | "calma" | "hallazgo"; i: number; c: number; desgaste: number; autor: number; dia: number }
// Criaturas: se usa MagiaCriaturasHook de src/core/criaturas/api.ts (donDe, esencia, alMorir, ofrenda) con los nombres
// de su diseño; la magia le agrega solo esto, para el Mudado:
export interface MudadoHook { cuerpo(esfera: Esfera): number | null } // especie del bestiario; null = fiera de la fauna
// Fase 9: FeHook { ganas(clan), perjurio(bando, dios) } y MagiaHook { lance(choque, bando): Modificador[] } de su contrato
```

**Lo desquiciado, por tramo:** antojos, celos, doble filo y tomar partido van en MD1 (flujo propio "dioses-antojo", para que cambiar su frecuencia no mueva los demás actos); los desbordes de Ruego, Marcas y Vigilia en MD2 y los de Mezcla y Callada en MD4 (flujo "magia-desborde"); los detonantes para los sucesos raros (6d) y la cadena del "¿Por qué?" (`Eslabon`) en MD0, con su registro en `events/rarezas/`.

Los archivos compartidos (`events/state.ts`, `cronica/api.ts`, `dificultad.ts`, `saber/api.ts`, `protocol.ts`, `worker.ts`) se tocan solo en MD0 y con agregados al final.

### Lo primero que se puede implementar

MD0 y, encima, de MD1 solo el despertar, el poder en renglones, la ofensa de la doctrina con su aviso antes del toque y el castigo espejo de la piedra y del fuego; de MD5, el altar despierto y el panel. Con eso ya se juega la promesa: un dios que se ve despertar, que dice qué lo ofende y que avisa antes de cobrar.

## Vista 3D: modelos (2026-12-23, tramo 2 del paso a 3D)

**Qué es.** David decidió el paso a 3D (*"Quiero que hagamos que sea 3d. Ya no sera in pixelart y deberia ser jugable en un pc con gpu"*, *"Pc y celular siempre y cuando alcance el celu"*). Esta ficha es la de los **modelos**: cada cosa que hoy se dibuja en 2D (render.ts, hecho-aparte.ts, agua-aparte.ts y agua-ui.ts, sociedad-draw.ts, plano-draw.ts, construir-draw.ts, trato-draw.ts y src/art/) tiene su modelo 3D, hecho por código (low-poly, sin texturas ni modelos copiados), con el mismo estado que muestra la vista 2D. El motor (rama `tres-motor`) los dibuja con el contrato `src/tres/modelos/api.ts`.

**Estilo propio.** Volúmenes simples de pocas caras, sombreado plano y color por vértice con una variación pequeña por cara (nada de texturas); un oscurecido junto al piso hace de oclusión. Los enanos son anchos y bajos (cabeza grande, barba que cae sobre el pecho, piernas cortas), con el color de pelo, barba, gorro y ropa de `dwarfLook` (el mismo enano en 2D y en 3D). Lo que brilla (llama, chispa, luz fría, señales) no recibe luz.

**Cómo se lee desde la cámara de maqueta.** De lejos importa la silueta y el color: el gorro y la barba identifican a cada enano, la herramienta sobresale de la mano, los muebles tienen alto distinto (mesa, arcón, estante), los fantasmas son translúcidos con un borde de puntos y una chispa encima (como en 2D) y los íconos de lo que falta en un bancal flotan sobre él. El celular usa el detalle bajo (menos caras por pieza, sin partículas ni piezas solo decorativas).

**Dos detalles.** `alto` (PC): todo, sombras, humo en partículas, hasta 8 luces de hoguera. `bajo` (celular): las mismas partes con menos caras (bolas de 20 caras, cilindros de 4 a 6 lados) y sin las piezas `soloAlto` (cejas, bordes, adornos); el humo no existe. `minimo` es igual a bajo.

**Lo que mide (galería, `tres.html?galeria=1`).** Triángulos sumando todas las partes de cada modelo (alto / bajo): colono 2686 / 1520 (46 partes; un enano típico usa de 12 a 15, unos 600 triángulos en alto y 300 en bajo), fauna 1916 / 828, hoguera 348 / 180, objetos 2430 / 1614, obras 1492 / 1166, agua 2634 / 1318, huertos 1100 / 718, construcción 1058 / 738, señales 1212 / 1056. 500 colonos: unos 300 000 triángulos en alto y 152 000 en bajo, unas 6 000 instancias en 17 partes (17 a 35 llamadas de dibujo), y armar el cuadro cuesta de 2 a 3 ms en la CPU.

**Inventario.** Cada fila sale de `src/tres/modelos/inventario.ts` (una muestra por estado, que usan la galería y las pruebas; `modelos.test.ts` falla si a una capa le falta un tipo o si una muestra no dibuja nada).

| Grupo | Lo que se dibuja en 2D | Modelo 3D | Estados que muestra | Sale de |
|---|---|---|---|---|
| Colonos | Colono | `colono` | quieto; andando; cavando (pico de lasca); comiendo (sentado); durmiendo en su jergón; durmiendo en la piedra; muerto; niño con su vasijita; anciano (canas, encorvado); reclutado (casco y escudo); herido con venda; abrigo de piel con el motivo; abrigo de cuero y abarcas; abrigo de tela; delantal de curtir; odre al cinto; mano encendida (chispa); hilando con el huso; con la azuela; aprendiz que alcanza; mano: a mano; mano: pico lasca; mano: pico pulido; mano: lanza; mano: lanza endurecida; mano: lanza palo; mano: arpon; mano: arpon cuerda; mano: espeton; mano: percutor; mano: cesto; mano: haz; mano: palo cavar; mano: cargar; mano: cargar presa; mano: soplar; mano: azada; mano: hoz; mano: barro; pico de obsidiana gastado y atado; pico pulido de maestro | agents, A_ACT, A_GEAR, A_ACT, FLAG_BED, FLAG_CHILD, FLAG_JUGUETE… |
| Colonos | Visitantes (comerciantes) | `colono` | acampados con su tienda | slow.visitors |
| Fauna | corzuelo | `fauna` | cría | fauna / tres.fauna, FA_YOUNG |
| Fauna | hozador | `fauna` | marcado para cazar | fauna / tres.fauna, FA_MARKED |
| Fauna | garrón | `fauna` | fiera (ojos rojos) | fauna / tres.fauna |
| Fauna | tragaluz | `fauna` | fiera (ojos rojos) | fauna / tres.fauna |
| Fauna | lanudo | `fauna` | — | fauna / tres.fauna |
| Fauna | saltarena | `fauna` | — | fauna / tres.fauna |
| Fauna | ojoverde | `fauna` | fiera (ojos rojos) | fauna / tres.fauna |
| Fauna | trotahongo | `fauna` | — | fauna / tres.fauna |
| Fuego | Hoguera | `hoguera` | encendida (llama, luz, humo); brasa dormida; luz toda la noche; apagada (ceniza) | hearths HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA, hearths 0 |
| Fuego | Humo | `humo` | de la hoguera (partículas) | hearths |
| Fuego | Aro de la hoguera | `pieza:aro-hoguera` | piedras fundidas en el terreno | Tile.Hearth |
| Objetos (vista.ts) | Tabla de muescas | `objetos` | 7 días contados | vista tipo 1 |
| Objetos (vista.ts) | Ahumadero | `objetos` | humeando | vista tipo 2 |
| Objetos (vista.ts) | Vasijas | `objetos` | 3; 1, de maestro | vista tipo 3 |
| Objetos (vista.ts) | Horno | `objetos` | con fuego; frío | vista tipo 4 |
| Objetos (vista.ts) | Estantes de la despensa | `objetos` | — | vista tipo 5 |
| Objetos (vista.ts) | Círculo de los mayores | `objetos` | — | vista tipo 6 |
| Objetos (vista.ts) | Piedra de rito | `objetos` | minero; lanza | vista tipo 7 |
| Objetos (vista.ts) | Fosa de cocción | `objetos` | cociendo; fría | vista tipo 8 |
| Objetos (vista.ts) | Repisa de herramientas | `objetos` | 2 de 4; llena | vista tipo 9 |
| Objetos (vista.ts) | Tiestos | `objetos` | 5 | vista tipo 10 |
| Objetos (vista.ts) | Banco de piedra pulida | `objetos` | fino | vista tipo 11 |
| Objetos (vista.ts) | Lascas | `objetos` | 6 | vista tipo 12 |
| Objetos (vista.ts) | Tina de curtir | `objetos` | con 2 pieles (olor) | vista tipo 13 |
| Objetos (vista.ts) | Telar de pesas | `objetos` | tejiendo | vista tipo 14 |
| Objetos (vista.ts) | Mueble: mesa | `objetos` | buena | vista tipo 15 |
| Objetos (vista.ts) | Mueble: arcón | `objetos` | fino | vista tipo 15 |
| Objetos (vista.ts) | Mueble: estante | `objetos` | común | vista tipo 15 |
| Objetos (vista.ts) | Nicho con pieza de prueba | `objetos` | vasija | vista tipo 16 |
| Objetos (vista.ts) | Montón de leña | `objetos` | lleno; casi vacío; vacío | vista tipo 19 |
| Objetos (vista.ts) | Tumba sin piedra | `objetos` | montículo de tierra | vista tipo 20 |
| Objetos (vista.ts) | Manta doblada sobre la cama | `objetos` | — | oficios 17 |
| Objetos (vista.ts) | Tablas secándose | `objetos` | — | oficios 18 |
| Objetos (vista.ts) | Humo del ahumadero, horno, fosa y tina | `humo` | partículas | vista n > 0 |
| Obras solas | Jergón del corro | `obras` | hecho | obras forma 1 |
| Obras solas | Jergón de rincón | `obras` | hecho | obras forma 2 |
| Obras solas | Jergón chico | `obras` | hecho | obras forma 3 |
| Obras solas | Jergón enrollado | `obras` | aquí dormía | obras forma 5 |
| Obras solas | Jergón | `obras` | fantasma (pedido); en obra | obras forma 1 |
| Obras solas | Hueco por cavar | `obras` | fantasma | obras forma 0 |
| Obras solas | Rincón de tallado | `obras` | hecho; fantasma | obras forma 8 |
| Obras solas | Hoguera propuesta | `obras` | fantasma | obras forma 9 |
| Obras solas | No aquí | `obras` | rayado ocre | noObras |
| Agua y aire | Puesto de pesca | `agua` | — | aguaObj tipo 1 |
| Agua y aire | Nasa | `agua` | con peces; en obra | aguaObj tipo 2 |
| Agua y aire | Pozo | `agua` | con agua y pozal; sin pozal; seco; en obra | aguaObj tipo 3 |
| Agua y aire | Acequia | `agua` | con agua (viene del oeste); seca; en obra | aguaObj tipo 4 |
| Agua y aire | Detrás hay agua | `agua` | gota | aguaObj tipo 5 |
| Agua y aire | Vega avisada | `agua` | crecida | aguaObj tipo 6 |
| Agua y aire | Limo | `agua` | — | aguaObj tipo 7 |
| Agua y aire | Grieta | `agua` | filtra; tapada | aguaObj tipo 8 |
| Agua y aire | Chimenea | `agua` | tirando | aguaObj tipo 9 |
| Agua y aire | Cisterna | `agua` | llena; a medias | aguaObj tipo 10 |
| Agua y aire | Velo de humo del cuarto | `agua` | denso | aguaObj tipo 11 |
| Agua y aire | Pluma de humo | `humo` | con viento | aguaObj tipo 12 |
| Agua y aire | Caída de acequia | `agua` | con agua | aguaObj tipo 13 |
| Agua y aire | Sumidero | `agua` | tragando | aguaObj tipo 14 |
| Agua y aire | Cuenca | `agua` | baja (orilla mojada); seca (barro) | waterState 2, waterState 3 |
| Huertos | Bancal | `huertos` | bollo de cueva maduro; barba de roca maduro; oreja de charca maduro; luz fría maduro; bollo, etapa 1; bollo, etapa 2; bollo, etapa 3; bollo, etapa 4; bollo, etapa 5; cama gastada; sin cama (barro); con maleza; moho (señal); moho (brote); mosquilla (brote); ícono: falta agua; ícono: falta sol; ícono: frío; ícono: falta cama; ícono: maleza; ícono: moho; ícono: muy hondo; ícono: sin azada | plots |
| Huertos | Semillero | `huertos` | lleno | semillero |
| Huertos | Marco del bancal | `pieza:bancal` | fundido en el terreno | Tile.Farm |
| Construcción | Marca | `construir` | picar; escalera; demoler; pulir; muro (fantasma); suelo de losas (fantasma); grabar | marks 1, marks 2, marks 3, marks 4… |
| Construcción | Acabado | `construir` | losa; suelo pulido; losa grabada; pared pulida y grabada | pulidas bit 2, pulidas bit 1, pulidas bit 4, pulidas en pared |
| Sociedad y comercio | Piedra del habla | `senales` | respaldo alto; se disputa la voz | sociedad 1 |
| Sociedad y comercio | Lugar del rito | `senales` | doctrina | sociedad 2 |
| Sociedad y comercio | Templo | `senales` | credo apartado | sociedad 2 |
| Sociedad y comercio | Lo disputado | `senales` | estaca con trapo | sociedad 3 |
| Sociedad y comercio | Turnos de la ronda | `senales` | hoy el 2.º | sociedad 4 |
| Sociedad y comercio | Piedra de las leyes | `senales` | 4 leyes; ley escrita | sociedad 5 |
| Sociedad y comercio | Piedra del trato | `senales` | levantada | slow.trato.piedra |
| Sociedad y comercio | Manta de los comerciantes | `senales` | con lo que traen | visitors.manta |
| Sociedad y comercio | Fogata del depósito mudo | `humo` | solo humo | visitors.mudo |
| Sociedad y comercio | Plano: zona | `senales` | dormitorios (5 × 5) | plano |
| Sociedad y comercio | Suceso raro | `senales` | aire dulce; alguien perdido; grietas en el huerto; moho en lo guardado; carne mala | rarezas 1, rarezas 2, rarezas 3, rarezas 4… |
| Terreno y ruinas | Árbol | `pieza:arbol` | — | Tile 2, mat 33 |
| Terreno y ruinas | Matorral | `pieza:matorral` | — | Tile 2, mat 34 |
| Terreno y ruinas | Bayas | `pieza:comestible` | — | Tile 4, mat 36 |
| Terreno y ruinas | Liquen | `pieza:comestible` | — | Tile 4, mat 37 |
| Terreno y ruinas | Cardo dulce | `pieza:comestible` | — | Tile 4, mat 38 |
| Terreno y ruinas | Hongo de ladera | `pieza:comestible` | — | Tile 4, mat 40 |
| Terreno y ruinas | Peñasco | `pieza:penasco` | granito | Tile 1, mat 7 |
| Terreno y ruinas | Escalera | `pieza:escalera` | — | Tile 7, mat 7 |
| Terreno y ruinas | Ruina: muro de mampuesto | `pieza:mampuesto` | mat 41 | Tile 1, mat 41 |
| Terreno y ruinas | Ruina: tiestos | `pieza:restos` | mat 42 | Tile 0, mat 42 |
| Terreno y ruinas | Ruina: escoria | `pieza:restos` | mat 43 | Tile 0, mat 43 |
| Terreno y ruinas | Ruina: pesas de telar | `pieza:restos` | mat 44 | Tile 0, mat 44 |
| Terreno y ruinas | Ruina: tabla de muescas | `pieza:restos` | mat 45 | Tile 0, mat 45 |
| Terreno y ruinas | Ruina: huesos | `pieza:restos` | mat 46 | Tile 0, mat 46 |
| Terreno y ruinas | Ruina: tumba | `pieza:restos` | mat 47 | Tile 0, mat 47 |
| Terreno y ruinas | Ruina: ceniza | `pieza:restos` | mat 48 | Tile 0, mat 48 |

**Lo que no es un modelo (queda para el motor o el HTML).** Los íconos sobre la cabeza (hambre, sueño), los nombres de zona del plano, el brillo de la primera vez (`vista-ui`), los avisos y tarjetas; el color del terreno (`src/tres/colores.ts`, del motor); el mapa del mundo (`art/world.ts`) sigue en 2D, en su panel. La superficie del agua la dibuja el motor con `nivelAgua(estado)` (exportado por `modelos.ts`); el modelo `agua` pone la orilla mojada y el barro seco.

## Criaturas fantásticas: lo que vive en el mundo, lo que deja y lo que se decide

Escrito el 23 de diciembre de 2026 por el agente de "vista y profundidad" (cimiento 19), antes del código, con la decisión de David de ese día: *"El juego es abierto. Y la idea es que hayan criaturas fantásticas con mecánicas asociadas como en dwarf fortress"*, y la que vino después: *"Que haya magia real"* y *"Y dioses reales"*. Decisiones en `docs/decisiones.md`: "Juego abierto y criaturas fantásticas", "Magia y dioses reales" y "Criaturas fantásticas: el diseño" (esta). *Cimientos 3, 5, 7, 9, 10, 12, 13, 15, 16, 17, 18, 19 y 21.* La magia y los dioses los diseña aparte "Magia y dioses" (rama `magia-diseno`); la guerra, la fase 9 (rama `fase9-diseno`). Aquí solo quedan los **ganchos** con las dos.

### La idea en una frase

El mundo tiene criaturas que existen de verdad, cada una **ligada a un lugar** (bioma, profundidad, roca, agua) y a **una pregunta que el jugador tiene que contestar** (¿la cazo, la crío, la evito, le doy de comer, la echo?). Las más grandes tienen **nombre, guarida y una leyenda de siglos** que sale de la historia previa del mundo, se conocen primero **por lo que se cuenta** y **siempre avisan antes de hacer daño**.

### Por qué

- **Juego abierto (pregunta 3).** Sin final, el juego largo necesita algo que no se agote: las criaturas renuevan el peligro y la maravilla en cada era. Lo hondo se abre a medida que se cava, las Grandes duermen, despiertan, crían y mueren, y aparecen nuevas.
- **El lugar importa (cimiento 9).** Elegir dónde fundar ya decide qué fauna hay; con las criaturas, decide también qué materiales raros hay a mano (seda en la caliza húmeda, cuerno en la montaña) y qué leyenda duerme cerca.
- **Historia que se puede leer (15).** Una bestia que derribó una aldea hace 300 años, que hirió a una heroína con nombre y que todavía duerme en la ruina, cruza la historia previa, la crónica y la lengua.

### Qué funciona y qué frustra en otros juegos

La wiki de Dwarf Fortress respondió "429 Too Many Requests" en cada página pedida (bestias olvidadas, megabestias, cavernas) el 23 de diciembre de 2026: lo que se dice de DF sale de lo leído el 18 de diciembre (citado en "Fuentes": bestias olvidadas, criaturas nocturnas, leyendas) y de la memoria. De la wiki de RimWorld se leyeron "Infestation", "Thrumbo", "Manhunter pack" y "Anomaly".

| Juego | Lo que hace | Lo que funciona | Lo que frustra |
| --- | --- | --- | --- |
| Dwarf Fortress: bestias olvidadas | Generadas al crear el mundo: cuerpo (gusano, araña, bulto, ave…), material (piedra, hielo, fuego, carne), rasgos y a veces un aliento o polvo que enferma. Viven en guaridas de las cavernas y suben cuando la fortaleza abre la caverna. Su descripción sale en el anuncio y su historia en Leyendas | Cada mundo tiene las suyas; la frase que las describe es memorable; vencer a una es un hito, y sus restos sirven | Llegan con un anuncio y nada más: si su polvo enferma, la fortaleza puede vaciarse en un día por contagio, sin causa que se lea ni remedio que se pueda aprender. Muchas son solo "más vida y más daño" con un adjetivo |
| Dwarf Fortress: megabestias y semimegabestias | Dragones, hidras, aves gigantes, colosos y titanes generados; atacan cuando la fortaleza pasa ciertos umbrales de gente y riqueza. Tienen biografía: a quién mataron, qué ciudades arrasaron | La leyenda previa (sus víctimas tienen nombre) y que el ataque responda al crecimiento | El umbral no se ve: el jugador no sabe que su riqueza "la llamó". Llega y se pelea o se encierra; poco más se decide |
| Dwarf Fortress: cavernas por capa | Tres estratos, cada uno con su fauna, más peligrosa cuanto más hondo; la seda de araña gigante es un recurso valioso que obliga a convivir con un peligro | El riesgo y la recompensa están en el mismo lugar; bajar es una decisión | Abrir la caverna es irreversible y llena el mapa de criaturas que entran por cualquier lado |
| Dwarf Fortress: no muertos, maldiciones, domar | Biomas malignos, hombres bestia por mordida, vampiros; domar con jaulas y adiestrador; animales de guerra y de carga | La variedad y que la criatura cambie la vida (un animal de guerra, una maldición que se hereda) | La doma es una pantalla de jaulas y adiestradores: mucho toque para poco relato |
| RimWorld: insectoides | Colmenas que nacen bajo montaña, en lo oscuro y templado, cerca de la base; dejan jalea; hay que destruir todas | Reglas claras de dónde nacen; se puede prevenir (frío, muros); la jalea da motivo para convivir | Las aleatorias llegan sin aviso; un insecto herido por otro enfurece a toda la colmena; si queda una, vuelve |
| RimWorld: thrumbo | Manada rara que llega, pasta lejos y se va en un día o dos; tranquila salvo que la ataquen; cuerno y piel muy valiosos; casi imposible de domar | Es una **decisión** limpia: arriesgar por el botín o dejarla pasar, con tiempo para pensar | Ninguna: es el mejor modelo de "amenaza que se elige" |
| RimWorld: manadas que cazan hombres, venganza al cazar | Un suceso del narrador vuelve agresivos a animales del bioma; cazar ciertas especies puede volverlas contra el cazador | El riesgo de la caza depende de la especie | La manada es "más daño" sin causa en el mundo; la venganza al cazar es un porcentaje que no se ve antes |
| RimWorld: Anomaly | Amenazas raras que escalan por niveles si se las estudia; se capturan y se estudian para investigar; hay un modo de "horror ambiental" en que son solo raras | El jugador elige cuánto de lo extraño quiere (frecuencia y modo); estudiar abre saber | Si no se elige el modo raro, lo extraño se vuelve el centro del juego y tapa lo demás |

**Lo que tomamos:** las criaturas generadas con historia (DF), el riesgo y la recompensa en el mismo lugar (cavernas de DF, jalea de RW), la amenaza que se elige (thrumbo), las reglas legibles de dónde nace algo (insectoides) y el dial de cuánto de lo extraño (Anomaly). **Lo que no:** el anuncio sin aviso, el contagio que vacía la colonia sin remedio, el umbral invisible que llama a la bestia, la criatura que es solo números más altos y la doma por pantallas.

### Las reglas

1. **Cada criatura es una pregunta.** Ninguna entra al juego si no tiene las cuatro cosas: **qué la atrae** (algo que la colonia hace y se ve: ruido de cantera, humo, olor de la despensa, ganado, luz en lo oscuro, agua desviada, metal fundido, sangre en su territorio), **qué la aleja** (fuego, humo amargo, silencio, agua corriendo, sal, su propia muda), **qué deja** (un material con un uso que no tiene otro: ver "Materiales") y **qué vínculo admite** (cazar, criar, domar, evitar, apaciguar, ahuyentar). "Más vida y más daño" no es una criatura.
2. **Nunca muerte sin aviso (cimiento 16): la escalera.** Toda criatura que puede herir sube una escalera de señales antes del primer daño a una persona, con días mínimos que no se bajan en ninguna dificultad:
   - **Fauna fiera común:** rastro en el mapa (huellas, mudas, presas a medio comer) y una carta o una línea de pensamiento ("Bruni vio huellas de escarchón junto al ahumadero") **al menos 1 día** antes del primer ataque.
   - **Grandes:** cinco escalones, cada uno visible y con su causa: **se sabe** (rumor, crónica o ruina), **despertó** (rumor o ruido en la roca; ≥ 10 días antes de poder llegar), **rastro** en el mapa (≥ 5 días), **ronda** (ganado perdido, olor, ruido; carta con opciones; ≥ 2 días) y **llegada** (carta que pausa). La primera vez que una Grande entra al mapa en una partida golpea **cosas** (obras, ganado, puertas), no personas, salvo que alguien la ataque.
   - La escalera se puede **saltar hacia arriba** solo por el jugador (cazarla, cavar en su guarida a sabiendas: la carta lo dice antes de confirmar), nunca por el azar.
3. **Lo que ataca tiene remedio que se aprende.** Ninguna criatura contagia a la colonia entera. Cada arma deja un daño que ya existe y se cura (herida grave con su fiebre de `events/heridas.ts`, tos y ceguera de días, susto que baja el ánimo, derrumbe local), y su remedio es un saber que se descubre viviéndolo (como las pestes de los huertos).
4. **Ligada al lugar (cimiento 9).** Cada criatura vive donde su forma lo explica: la que caza bajo la nieve en la tundra, la que teje velos en la caliza húmeda, la que come vetas en la roca ígnea, la que se oculta en las charcas del pantano. La tarjeta de elegir lugar lo dice antes ("⚔ peligro: dicen que cerca duerme Ulvarak, la que bebe el río").
5. **Ligada a la historia (cimiento 15).** Las Grandes salen de la historia previa: llegaron un año, mataron a gente con nombre, hicieron caer un lugar (ruina con causa "bestia"), alguien las hirió (y eso se sabe: "le falta el ojo izquierdo"). Se conocen por rumor con su fidelidad (8c): "dicen que" no es un dato seguro, y la carta lo dice así.
6. **La colonia sola hace lo cotidiano; el jugador, lo que cambia el rumbo (cimientos 13 y 17).** Solos: leer rastros, guardar el ganado de noche, encender la hoguera que la aleja, no cazar en un lindero, juntar seda y cera, cuidar lo criado, refugiarse cuando una carta lo pide y el jugador no contesta. El jugador: trazar un **lindero**, dar una **ofrenda**, mandar una **gran cacería**, **domar** una cría, **sellar** una galería, qué hacer con los **restos** de una Grande. Cada cosa en tres toques como mucho.
7. **No frustrar (18).** Un lugar con una Grande cerca se juega respondiendo a los avisos: la estrategia de las pruebas que responde sobrevive siempre (ver "Pruebas"). El fracaso se entiende: la carta de muerte dice qué la atrajo y qué la habría alejado.
8. **Crecen con las eras y no se acaban (juego abierto).** Cada era abre lo hondo y sus criaturas, cambia qué se puede hacer con ellas (una lanza de piedra resbala en la pizarra de una Grande; el bronce no) y las Grandes **nacen, crían, envejecen y mueren** en el mundo, así que el bestiario se renueva (regla 12 de "Bestias generadas").
9. **Lo que se ve (cimiento 19).** Toda criatura, nido, rastro y material tiene modelo 3D low-poly por código, con silueta propia, y una tarjeta que dice lo que se sabe de ella. Una Grande se arma de piezas según su cuerpo y sus rasgos: cada una se ve distinta.
10. **Magia y dioses: solo ganchos.** Desde el 23 de diciembre hay magia y dioses reales; su diseño es de "Magia y dioses". Las criaturas dejan tres puertas abiertas (ver "Ganchos con la magia y los dioses"): una Grande puede ser **obra** o **sierva** de un dios, tener un **don** (un arma o rasgo mágico del catálogo de la magia) y sus materiales pueden tener **esencia** que la magia usa. Sin ese diseño, todo funciona igual con lo natural.

### El bestiario base

Catorce especies fijas, con nombres, formas y textos propios. Los índices de `SPECIES` se guardan: las nuevas van **al final**, en este orden (8 a 21), reservado por el contrato (tramo C0). Las ocho de hoy (corzuelo, hozador, garrón, tragaluz, lanudo, saltarena, ojoverde, trotahongo) siguen igual; el garrón suma la cría que se doma (ficha 15).

Cada ficha: **dónde vive** · **en 3D** (silueta low-poly, color por vértice, cómo se lee primero por forma y brillo) · **qué hace** · **cómo avisa** · **mecánica** (atrae / aleja / vínculo) · **qué deja** · **qué decide el jugador** · **crónica**.

#### Superficie

**1. Bramador** (`bramador`, índice 8)
- *Dónde:* pradera y bosque abierto; también la tundra en verano. Pasa una vez por año, por una **ruta del paso** que se elige al generar el lugar (de un borde a otro) y se repite.
- *En 3D:* lomo enorme en joroba con crin oscura que cae como cortina, cabeza baja con dos cuernos en arco hacia adelante, patas cortas y gruesas. Una manada de 12 a 30 se lee como una ola parda. Alto 0,9 casillas; detalle bajo: joroba, cabeza y patas en una sola pieza.
- *Qué hace:* la manada cruza el mapa en un día; pisotea lo que hay en la ruta (huertos de superficie, cercas, hogueras apagadas). Uno que se queda atrás (viejo o herido) se queda unos días.
- *Cómo avisa:* 3 días antes, la tierra tiembla (pensamiento "La tierra tiembla de lejos"); 1 día antes, polvo en el horizonte (partículas en el borde) y la carta "Viene el paso de los bramadores". La ruta se dibuja en el mapa como franja de pasto aplastado desde el primer año.
- *Mecánica:* **atrae** el pasto alto (la ruta sigue la pradera sin tocar); **aleja** una línea de fuego (desvía la manada a la ruta vecina, con su costo de leña). **Vínculo:** cazar (el rezagado es mucha carne con poco riesgo; atacar la manada, heridas graves seguras) o domar la cría del rezagado (Asentamiento, con corral).
- *Deja:* carne (12), cuero grueso (3), cuerno en arco (pieza para mango y arco).
- *Decide el jugador:* no sembrar en la ruta (la tarjeta del bancal lo dice), cazar al rezagado o a la manada, encender la línea de fuego.
- *Crónica:* "El paso de los bramadores" cada año; el año que no vienen se anota ("Ese año no vinieron: la pradera ardió en el sur"). El rezagado domado recibe nombre.

**2. Riscón** (`riscon`, índice 9)
- *Dónde:* montaña (y tundra alta), en los riscos de la superficie y las bocas de cueva.
- *En 3D:* cuadrúpedo bajo y ancho, de pelo pardo en mechones, con cuernos que crecen **en capas planas como pizarra** hacia atrás; pezuñas grandes y claras. Se lee por la silueta de los cuernos en escalones.
- *Qué hace:* trepa y topa las piedras sueltas: en primavera, en celo, derriba piedras desde lo alto (pequeños desprendimientos junto a las bocas).
- *Cómo avisa:* balidos que se oyen de lejos y piedras sueltas marcadas en el mapa 2 días antes de cada desprendimiento; la tarjeta de la boca dice "Riscones en celo arriba".
- *Mecánica:* **atrae** la sal (lame las vetas de sal y las piedras del hogar); **aleja** el ruido de cantera. **Vínculo:** domar la cría (Asentamiento): carga en la montaña (una narria que sube pendientes), leche (comida que no se pudre en vasija), lana de mechón.
- *Deja:* cuerno en capas (se parte en láminas: hojas de raspar y peines), lana, carne.
- *Decide el jugador:* poner o no una piedra de sal lejos de las bocas (los atrae lejos de la entrada), domar crías, cazar en celo (más fácil, pero la cría queda sin madre: carta).
- *Crónica:* el primer riscón domado; los desprendimientos que mataron algo ("la piedra del riscón").

**3. Escarchón** (`escarchon`, índice 10)
- *Dónde:* tundra y montaña fría, solo en invierno, bajo la nieve.
- *En 3D:* largo y bajo, blanco azulado, con el lomo de pelo erizado en púas romas y patas delanteras anchas como palas; casi siempre se ve solo un **bulto que avanza bajo la nieve** (un montículo que se mueve) y, al salir, la cabeza estrecha con dos ojos negros. Fiera: ojos que brillan.
- *Qué hace:* caza bajo la nieve: sale junto a lo que huele y vuelve a hundirse.
- *Cómo avisa:* túneles de nieve marcados (montículos en hilera) 1 día antes de acercarse; huellas de pala junto a la carne.
- *Mecánica:* **atrae** el olor de la carne curada al aire (ahumadero y secadero de superficie en invierno); **aleja** fuego y ruido. **Vínculo:** cazar (difícil bajo la nieve; fácil si sale al cebo) o evitar.
- *Deja:* piel blanca espesa (el mejor abrigo de invierno: +1 grado al abrigo, ver "Materiales"), grasa (luz de lámpara).
- *Decide el jugador:* bajar el ahumadero a la roca en invierno, o dejar un **cebo** (carne vieja lejos) para cazarlo.
- *Crónica:* "El invierno del escarchón" si mata ganado; la primera piel blanca.

**4. Zahorillo** (`zahorillo`, índice 11)
- *Dónde:* desierto y pradera seca.
- *En 3D:* pájaro pequeño de patas largas y pico curvo largo, pardo arena, que vuela en bandadas bajas; al alba **se posa en corro** en un punto del suelo. Se lee por el corro.
- *Qué hace:* cava con el pico la arena húmeda donde hay agua honda; nada más.
- *Cómo avisa:* no hace daño.
- *Mecánica:* **atrae** el agua honda: donde se juntan al alba hay agua a 2 o 3 niveles (sale de la cuenca de `agua.ts`; el corro dice la verdad). **Aleja** la caza: si se los caza, se van del mapa por una estación. **Vínculo:** seguirlos (es un saber: "Seguir al zahorillo", que vuelve la señal legible en la tarjeta).
- *Deja:* plumas (adorno y emplumado de flechas, desde el Bronce).
- *Decide el jugador:* cavar el pozo donde se posan; no cazarlos en un año seco.
- *Crónica:* "El pozo del zahorillo" (el pozo toma ese nombre en la lengua).

**5. Bocalodo** (`bocalodo`, índice 12)
- *Dónde:* pantano y selva, en charcas y cuencas quietas (`agua.ts`); también en la cisterna abandonada.
- *En 3D:* casi siempre se ven **dos bultos de ojos y una fila de escamas** a ras del agua; al salir, cabeza ancha y chata de boca enorme, cuerpo corto de escamas en placas verde oscuro y cola gruesa. Fiera: ojos que brillan bajo el agua.
- *Qué hace:* embosca a lo que bebe o saca agua siempre en el mismo sitio.
- *Cómo avisa:* burbujas y ondas en la charca (marca en la casilla) y "el corzuelo no volvió del agua" 1 a 2 días antes; la tarjeta de la charca dice "Algo vive en esta charca".
- *Mecánica:* **atrae** que se saque agua siempre del mismo punto; **aleja** el agua que corre (una acequia que la renueva) y vaciar la charca (desagüe de la 6b-3). **Vínculo:** cazar (con arpón de cuerda: saber "Arpón"), echar o evitar (sacar el agua de un pozo).
- *Deja:* escamas en placas (armadura: gancho con la 9), hiel (acelera el curtido de la tina).
- *Decide el jugador:* cavar un pozo en vez de usar la charca, vaciarla, o cazarlo.
- *Crónica:* "La charca de la boca": el lugar toma el nombre si se lleva a alguien.

**6. Mañoso** (`manoso`, índice 13)
- *Dónde:* selva y bosque, en los árboles de la superficie; en tropa de 4 a 8.
- *En 3D:* trepador pequeño de brazos largos, cola enroscada en espiral y cara clara con anillos oscuros alrededor de los ojos; uno siempre lleva **algo robado en la mano** (una pieza con su color de material).
- *Qué hace:* roba objetos sueltos de la superficie y de la repisa de la boca: herramientas gastadas, tiestos, cuentas.
- *Cómo avisa:* chillidos y "falta la azada de Hilde" la primera vez (pérdida chica); los mañosos solo se llevan lo que está fuera y sin guardar.
- *Mecánica:* **atrae** lo brillante y lo suelto; **aleja** el humo. **Vínculo: el trato mudo con animales.** Si se deja una ofrenda de baratijas en un tocón (tiestos, cuentas), dejan de robar y a veces dejan frutos y semillas raras en el mismo tocón (un depósito mudo como el del comercio, cimiento 22, sin persona: la colonia lo nombra igual).
- *Deja:* nada al cazarlo (piel chica); con el trato, semillas de la selva (una variedad de cultivo que el comercio no trae).
- *Decide el jugador:* el tocón de las ofrendas, guardar lo de afuera o cazarlos.
- *Crónica:* "El tocón de los mañosos" y lo que se llevaron con nombre ("se llevaron la cuenta de Asa, y la devolvieron un año después").

**7. Cornamusgo** (`cornamusgo`, índice 14)
- *Dónde:* bosque viejo y pantano; uno o dos por mapa, casi quietos.
- *En 3D:* el animal más grande de la superficie: lomo alto y largo **cubierto de musgo verde y helechos** que crecen en él, patas como troncos, cabeza pequeña y baja con dos cuernos ramificados como raíces. Quieto, se confunde con un montículo; se mueve despacio. Detalle bajo: lomo y musgo en una pieza.
- *Qué hace:* pasta despacio; en verano baja a los huertos de superficie y se los come.
- *Cómo avisa:* se ve venir: tarda 2 días en cruzar el mapa; la tarjeta del bancal dice "Un cornamusgo viene hacia aquí".
- *Mecánica:* **atrae** lo verde tierno (huertos de superficie); **aleja** el humo de hierba amarga. **Vínculo:** domar con paciencia (un adulto, con comida durante días: lo único que se doma adulto): tira del arado (el surco de un solo animal hace tres bancales) y su musgo es cama de hongos para los huertos de abajo.
- *Deja:* musgo vivo (cama de hongos nueva), cuerno de raíz (pieza para mango).
- *Decide el jugador:* espantarlo con humo, domarlo (cuesta comida días seguidos) o cazarlo (mucha carne, mucho riesgo: es lento pero aplasta).
- *Crónica:* el cornamusgo domado tiene nombre y vive décadas: su muerte de viejo es un hecho notable.

#### Cavernas, por profundidad

La profundidad manda (como los tres estratos de DF, pero cada uno con una pregunta propia): **capa alta** (z 1 a 3 y el primer estrato de cavernas), **capa media** (z 4 a 6 y el segundo), **capa honda** (z 7 en adelante y el último estrato). Hoy el mapa es de 128 × 128 × 10; cuando la 6c-3 abra el marco de 64 niveles, las capas se reparten por tercios de la ventana abierta en la era.

**8. Brasilla** (`brasilla`, índice 15) · capa alta
- *Dónde:* galerías con hongos y charcas de la capa alta; más en la caliza.
- *En 3D:* lagartija del largo de un antebrazo, oscura, con **puntos que brillan** a lo largo del lomo (verde frío; color emisivo, sin luz real salvo en detalle alto, donde una de cada cuatro da una luz chica como la hoguera). Se lee por los puntos de luz en la oscuridad.
- *Qué hace:* come polillas y mohos; huye de la gente.
- *Cómo avisa:* no hace daño.
- *Mecánica:* **atrae** el moho de la despensa húmeda (se ve la brasilla: hay humedad que pudre); **aleja** el fuego. **Vínculo:** criar fácil (corral chico o nicho): una brasilla criada en una galería es **luz viva**: el tragaluz (que huye de la luz) no entra, y se trabaja sin quemar leña. Con el saber "Luz fría" (hongo de luz) se suman.
- *Deja:* nada al cazarla (no vale la pena); criada, nada más que luz.
- *Decide el jugador:* dónde poner las brasillas criadas (galería de trabajo, dormitorio, la boca de la capa media).
- *Crónica:* "La galería de las brasillas" (nombre del lugar); la primera vez que se cría.

**9. Velatriz** (`velatriz`, índice 16) · capa alta y media
- *Dónde:* cavernas húmedas, mejor en caliza; cerca del agua de abajo.
- *En 3D:* bicho de cuerpo largo y segmentado, del tamaño de un enano tendido, de color hueso, con **seis patas finas y altas** y un abdomen claro; cuelga **velos**: láminas blancas casi transparentes tendidas de pared a pared (plano fino de color claro con transparencia, una pieza por velo). Se lee por los velos.
- *Qué hace:* tiende velos para cazar polillas; si alguien rompe un velo, se acerca y muerde solo si la acorralan.
- *Cómo avisa:* velos nuevos en las galerías (se ven); quien entra en un velo queda **enredado** medio día (no herido): la primera vez, carta.
- *Mecánica:* **atrae** las polillas, que siguen la luz (brasillas y hongos de luz); **aleja** el humo y la sequedad. **Vínculo:** criar en un **velario** (saber "Velario": una galería cerrada con luz para las polillas, donde las velatrices tejen y se junta la seda sola).
- *Deja:* **seda de velo** (el hilo más fuerte: cuerda que no se pudre, tela fina con el telar, red de pesca que dura).
- *Decide el jugador:* quemar los velos (se van) o armar un velario (seda de por vida a cambio de una galería y luz).
- *Crónica:* el primer manto de seda de velo es casi siempre una pieza con nombre.

**10. Tamborileros** (`tamborilero`, índice 17) · capa media · *colonia con nido*
- *Dónde:* roca blanda (sedimentaria, caliza) de la capa media, en lo templado.
- *En 3D:* escarabajos del tamaño de un perro, de caparazón pardo rojizo en anillos, con **un cuerno corto con el que golpean la roca**; el **nido** es un montículo de roca masticada y cera clara con bocas redondas (pieza de la malla, que crece en tres tamaños). Se lee por el nido.
- *Qué hace:* la colonia cava su nido y sus túneles; cuando crece, sus túneles **cortan** las paredes de las galerías de la colonia y se encuentran con ellas.
- *Cómo avisa:* **el tamborileo**: un tic-tic en la roca que se oye días antes (pensamiento "Algo golpea dentro de la pared", marca de sonido en las casillas de roca donde cavan) y polvillo en el suelo de la galería vecina; la tarjeta dice hacia dónde cavan. Desde el primer tamborileo hasta que abren paso hay **al menos 5 días**.
- *Mecánica:* **atrae** el calor (hornos y hogueras de la capa media: crecen hacia ellos); **aleja** la roca dura (no cavan ígnea: un muro de piedra dura los frena) y el humo dentro del nido (con la chimenea de la 6b-3 al revés: humo hacia el nido). **Vínculo:** convivir (dejar el nido, sellar con muro duro, y juntar su cera), quemar el nido (humo: se van todos, sin cera) o pelear (si se rompe el nido, todos salen: la regla de RimWorld, pero avisada en la carta antes de confirmar).
- *Deja:* **cera de tambor** (sella vasijas: la comida dura el doble; velas que dan luz sin humo), **quitina** (placas duras: protección; gancho con la 9).
- *Decide el jugador:* convivir con muro, quemar o romper. Es la decisión de RimWorld (¿destruyo la colmena o la ordeño?), pero con un aviso de días y un muro que la resuelve.
- *Crónica:* "El muro de los tambores"; si abren paso a un dormitorio, el susto en la crónica.

**11. Rumiapiedra** (`rumiapiedra`, índice 18) · capa media
- *Dónde:* roca ígnea y metamórfica con vetas, capa media.
- *En 3D:* bulto lento del tamaño de un jabalí grande, de **piel gris con placas como lajas**, sin ojos visibles, boca ancha con dientes planos; deja **raspaduras** en la roca (marca en las vetas). Se lee por el lomo de lajas.
- *Qué hace:* come la roca blanda de las vetas de mineral abiertas: se lleva mineral.
- *Cómo avisa:* raspaduras en la veta 1 día antes de cada pérdida; la tarjeta del almacén dice "Una rumiapiedra come de la veta del este".
- *Mecánica:* **atrae** la veta abierta y sin trabajar; **aleja** el ruido del pico (la veta que se trabaja no la toca). **Vínculo:** domar (de cría, Asentamiento): **carga bajo tierra** (narria por galerías estrechas y escaleras, donde el carro no pasa) y sus **gastrolitos**.
- *Deja:* **gastrolitos** (piedras pulidas del buche: cuentas, pesas del telar, y, con la magia, posibles piedras de esencia), placas de piel, carne dura.
- *Decide el jugador:* trabajar la veta, cerrarla o domar una.
- *Crónica:* la rumiapiedra domada con nombre que "subió la piedra del templo".

**12. Oyelejos** (`oyelejos`, índice 19) · capa honda
- *Dónde:* el último estrato de cavernas y lo más hondo que se cava.
- *En 3D:* cazador grande (dos casillas de largo), de cuerpo bajo y largo, **ciego**, con la cabeza cubierta por **dos abanicos de piel fina como orejas enormes** que se abren y se cierran, y patas de garfio. Se lee por los abanicos. Fiera, sin ojos que brillen: los abanicos se iluminan apenas al abrirse.
- *Qué hace:* caza por el ruido: va hacia lo que golpea.
- *Cómo avisa:* "algo responde al pico" (pensamiento y marca de eco) cuando se cava fuerte en la capa honda; 2 días antes de llegar, sus garfios se oyen en la roca. La carta dice qué ruido lo trae.
- *Mecánica:* **atrae** el ruido (cantera, pico en roca dura, taller ruidoso de la capa honda); **aleja** el silencio: trabajar con pausas (la colonia lo hace sola si se sabe), y los **muros sordos** (de tierra o barro: absorben). **Vínculo:** evitar o cazar con trampa (un foso: el ruido lo atrae al foso).
- *Deja:* **hueso que suena** (sus abanicos tienen huesos finos que vibran: la **campana de hueso** suena sola cuando algo grande se acerca o la roca se mueve: alarma real que da un día más de aviso de derrumbes y de Grandes; gancho con sucesos raros).
- *Decide el jugador:* cavar despacio o rápido en lo hondo; poner el foso.
- *Crónica:* la campana de hueso que sonó antes del derrumbe.

**13. Ascuana** (`ascuana`, índice 20) · lo más hondo, junto a la roca caliente · *desde el Bronce*
- *Dónde:* grietas calientes y, cuando se abra, el Mar de Brasa (eras 3 en adelante).
- *En 3D:* salamandra larga de piel **negra con grietas naranjas que brillan** (emisivo) como brasa, de cola gruesa y patas abiertas; deja un rastro de piedra caliente que humea. Se lee por las grietas encendidas.
- *Qué hace:* busca calor; se mete en hornos apagados y fraguas.
- *Cómo avisa:* rastro de piedra caliente y humo en la galería 1 día antes; el horno "no se enfría".
- *Mecánica:* **atrae** el calor y el combustible (carbón); **aleja** el agua (una cuba o una acequia). **Vínculo:** cazar o criar en una fragua (una ascuana criada mantiene el calor del horno con menos carbón: gancho con la energía de las eras).
- *Deja:* **escama que no arde** (crisol que no se raja, guante de fragua; y, con la magia, esencia de fuego).
- *Decide el jugador:* dejarla en el horno (menos carbón, riesgo de quemaduras) o echarla.
- *Crónica:* la primera fragua "con ascuana".

#### Rara y de paso

**14. Albadón** (`albadon`, índice 21)
- *Dónde:* cualquier bioma abierto; cruza el mapa una vez cada varias décadas (1 cada 20 a 40 años por mundo, según el salvajismo de la celda, `World.savagery`).
- *En 3D:* el más grande de los no Grandes: cuadrúpedo altísimo, **blanco hueso**, de cuello largo, cabeza pequeña con **un cuerno único en espiral hacia atrás** y una crin larga que se mueve con el viento; pasos lentos. Se lee por el blanco en el paisaje y la altura.
- *Qué hace:* llega, pasta lejos de la colonia de 3 a 5 días y se va. Nunca ataca si no lo atacan; si lo atacan, es la cosa más peligrosa de la superficie.
- *Cómo avisa:* rumor de los visitantes 10 días antes ("Vieron un albadón cruzando el río"); llega con carta (pausa en "Solo lo importante").
- *Mecánica:* **atrae** el pasto alto y la quietud; **aleja** el humo y el ruido. **Vínculo:** dejarlo pasar, cazarlo (el botín de una vida: el cuerno y la crin son siempre materia de pieza con nombre) o, desde el Hierro y con el saber "Trato con bestias", **acercarse** (si vuelve varias veces y no se lo caza, un día se queda: un animal sin dueño que vive cerca y protege; la magia puede leerlo como sagrado).
- *Deja:* cuerno espiral, crin blanca, carne y piel (enormes).
- *Decide el jugador:* la decisión del thrumbo: arriesgar o mirar. La carta dice los dos lados en palabras ("Si se lo caza, cuerno y crin para una pieza que se contará siempre. Si se defiende, heridas graves: es más rápido que nadie").
- *Crónica:* "El año del albadón" (nombre del año, como en los sucesos raros); si se lo caza, el cazador gana un epíteto.

#### 15. El garrón de cachorro (especie de hoy, índice 2)

La fiera del invierno suma su vínculo: una **cría de garrón** hallada sin madre (la madre cazada o muerta de frío; la carta pregunta) se cría en el corral y se vuelve **guardián**: avisa de las fieras (da medio día más de aviso a la escalera), acompaña a las caravanas (baja el riesgo de "fieras" del camino de la 7b) y es el primer **animal de pelea** (gancho con la 9). Si se olvida el saber "Amansar", el garrón criado se vuelve arisco y hay que soltarlo (carta).

### Bestias generadas por semilla: las Grandes

**Qué son.** Criaturas únicas, con nombre, de tres tamaños (grande: 2 × 2 casillas; enorme: 3 × 3; colosal: 4 × 4 o más, solo de lo hondo y de eras tardías). Cada mundo tiene **de 4 a 10** (más con más salvajismo y con historia "larga"), de las que como mucho **dos** tienen su guarida a 5 celdas o menos de un lugar donde se puede fundar.

**Cómo se arman (todo entero y por semilla: flujo "historia:bestias").**

`cuerpo × piel × arma × guarida × apetito × lo que la aleja × tamaño × leyenda`

1. **Cuerpo** (8, cada uno con su silueta 3D):
   - *serpentina*: larga, de muchas costillas que se marcan bajo la piel, cabeza de quijada ancha.
   - *mole*: bulto de cuatro patas cortas con el lomo cubierto de losas.
   - *alada*: alas de cuero sin plumas, patas de garfio, cuello corto; anida en lo alto.
   - *coraza*: caparazón de roca, ocho patas, dos pinzas desiguales.
   - *gusano*: tubo sin patas con la boca redonda de dientes en anillos.
   - *seis patas*: fiera de seis patas, cuello largo y cabeza estrecha.
   - *raigambre*: masa de raíces y carne que se arrastra y se planta.
   - *cresta*: lagarto erguido sobre dos patas, con cresta de espinas que se abre.
2. **Piel o rasgo** (10; cada uno cambia una decisión, no un número escondido):
   - *pizarra*: las puntas de piedra resbalan (hace falta bronce, obsidiana o trampa).
   - *muchos ojos*: no se la sorprende (la trampa no sirve; el lindero sí).
   - *dormidora*: duerme décadas y despierta con hambre (la escalera empieza por "despertó").
   - *anfibia*: vive en el agua (guarida en charca o lago; se la echa vaciando o se la evita con pozos).
   - *con crías*: deja un nido (ver "Crías").
   - *luz propia*: brilla (se ve de lejos: más aviso; la luz atrae polillas y velatrices a su guarida).
   - *cavadora*: llega por la roca, no por la boca (el aviso es el tamborileo grande en las paredes).
   - *trepadora*: entra por arriba (por los pozos de luz y las chimeneas).
   - *olfato de sangre*: la caza en su territorio la despierta.
   - *vieja*: lenta, con una herida vieja que la leyenda cuenta ("le falta el ojo izquierdo": acercarse por la izquierda en la cacería).
3. **Arma** (8; cada daño existe ya y se cura; ninguno contagia):
   - *hiel que quema*: herida grave (fiebre de `heridas.ts`); el agua y la ceniza sobre la herida bajan la fiebre (remedio que se descubre).
   - *aliento de polvo*: tos y ceguera de 2 días para los que estaban cerca; no contagia; el paño mojado lo evita (remedio).
   - *espinas*: veneno que da fiebre con aviso (la escalera de las heridas).
   - *cola que barre*: tumba puntales y muros de tierra (derrumbe local con su aviso de grietas).
   - *abrazo*: atrapa a uno; los demás pueden soltarlo (decisión en la carta: ir o no).
   - *chillido*: el ganado huye del corral y baja el ánimo de todos un día ("Nadie durmió").
   - *pisotón*: derriba obras de superficie.
   - *mordida que no suelta*: herida grave a uno, que la bestia se lleva si nadie la sigue.
4. **Guarida** (6), elegida por la celda del mundo y por la historia: *cueva del risco* (montaña), *charca honda o lago* (anfibia), *caverna* (un estrato de cavernas: se llega a ella cavando), *ruina tomada* (un sitio caído de la historia previa: la bestia vive en la aldea que hizo caer), *bosque viejo*, *grieta caliente* (lo hondo).
5. **Apetito** (lo que la despierta y la trae; uno o dos): ruido de cantera en su estrato, humo, olor de la despensa, ganado, metal recién fundido, agua desviada de su charca, luz en lo oscuro, sangre en su territorio. **Siempre es algo que la colonia hace y puede dejar de hacer**, y la carta lo nombra cuando se sabe ("La trae el humo de tus hornos").
6. **Lo que la aleja** (uno): fuego grande, humo amargo, silencio, agua que corre, sal en el lindero, su propia muda (la piel que dejó en un encuentro anterior: guardarla la aleja).
7. **Tamaño** (grande, enorme, colosal): sube su vida y el daño a las obras, y lo que deja.
8. **Leyenda** (sale de la historia previa, ver "Integración"): el año en que llegó, sus víctimas (figuras y pueblos con nombre), el lugar que hizo caer, quién la hirió y cómo, cuántas veces durmió, a quién sirve (si la magia lo decide).

**Nombre.** Lo pone el primer pueblo que la sufrió, **en su lengua** (gramática nueva "bestia" en `idioma/`: raíz de la lengua de ese pueblo + epíteto), con su traducción, y un epíteto en castellano armado del cuerpo, el arma y la leyenda: "Ulvarak, la que bebe el río", "Teshmun Pizarra, la de los seis pasos", "Oronde, la que tumbó Kel-Ama". Cada pueblo puede llamarla distinto: los rumores usan el nombre de quien cuenta (la tarjeta dice los dos).

**Textos propios (muestras, para `src/content/grandes.ts`).**
- Descripción armada: "Una {cuerpo} {tamaño} de piel de {piel}. {Rasgo en una frase}. {Arma en una frase}. Dicen que {leyenda en una frase}."
  - "Una serpentina enorme de piel de pizarra. Duerme en el fondo de la charca de Ama y sale cuando le desvían el agua. Escupe una hiel que quema. Dicen que hace trescientos años se tragó la aldea de Kel-Ama con su gente dentro."
  - "Una coraza grande de ocho patas y dos pinzas desiguales. Llega por la roca: antes se oye un golpe lento en las paredes. Su cola tumba los puntales. Dicen que Hrenna la de la lanza negra le partió la pinza izquierda, y que desde entonces camina en círculo."
- Rumor: "Los de Tolank dicen que Ulvarak despertó: vieron el lago bajar sin sequía." (fidelidad de la 8c; "dicen que" siempre que no se vio).
- Carta de ronda: "**Ulvarak ronda la charca del este.** Se llevó un lanudo anoche. La trae el agua que sacamos de su charca. *Lindero* (no sacar agua de allí) · *Ofrenda* (un lanudo cada estación) · *Esperar*."
- Crónica: "Año 34, otoño · Ulvarak, la que bebe el río, salió de la charca por tercera vez. Le dimos dos lanudos. No volvió en todo el invierno."

**Vida en el mundo (una vez por estación, a baja resolución, como el mundo exterior de la 8c).** Cada Grande tiene un estado: *dormida* (años que le quedan), *ronda* (su territorio, un radio en celdas), *hambrienta* (sale de su territorio hacia lo que la atrae: una aldea de un clan, la colonia), *herida* (se esconde una o dos estaciones), *vieja* (más lenta, duerme más) y *muerta* (sus huesos quedan en la guarida: se pueden hallar). Lo que hace fuera llega como **rumor** (8c): "Una bestia arrasó una aldea de los Tolank" (hecho de fuera nuevo, clase "bestia", con refugiados posibles).

**Contacto con la colonia: la escalera de cinco escalones (regla 2), con lo que el jugador puede hacer en cada uno.**

| Escalón | Lo que se ve | Mínimo antes del siguiente | Lo que se puede hacer |
| --- | --- | --- | --- |
| Se sabe | Línea en "Lo que pasó antes", ruina con causa "bestia", rumor; la guarida en el mapa del mundo si se sabe dónde | — | Leer la leyenda; elegir otro lugar al fundar |
| Despertó | Rumor ("dicen que despertó") o señal en el lugar (el lago baja, la roca golpea) | 10 días | Dejar de hacer lo que la atrae (la carta lo dice si se sabe) |
| Rastro | En el mapa: huellas enormes, árboles tumbados, una muda, un animal a medio comer, piedra raspada; tarjeta con lo que se sabe | 5 días | Trazar un lindero; preparar la cacería; guardar el ganado |
| Ronda | Ganado perdido, olor, ruido; carta con tres opciones | 2 días | Lindero, ofrenda, ahuyentar, cacería, refugio |
| Llegada | Carta que pausa; la bestia en la boca o en la pared | — | Refugio (la colonia baja y cierra; nadie sale), ofrenda en el acto, cacería si está preparada |

**Lo que el jugador decide (cada cosa en tres toques o menos):**
- **Lindero.** Se traza con el dedo una línea en el mapa local (como la acequia) o se elige "no cavar más hondo que aquí" o "no sacar agua de esa charca". La colonia lo respeta sola. Si el apetito de la bestia está detrás del lindero, deja de subir la escalera. Queda en la crónica y en las leyes de la 7 (puede volverse ley: "Nadie caza más allá del arroyo").
- **Ofrenda.** Una cosa por estación en el lindero (ganado, carne, una pieza). La bestia saciada no sube la escalera esa estación. Cuesta de verdad (la comida no sale gratis: ECON-01), y la tarjeta dice cuánto se lleva dado en total. Puede volverse costumbre y credo (sociedad de la 7; con dioses reales, la magia decide si alguien la escucha).
- **Ahuyentar.** Con lo que la aleja, si se sabe (por leyenda, rumor o porque se vio). Si lo que se sabe era un rumor falso, no sirve, y la carta ya había dicho "dicen que".
- **Gran cacería.** Un encargo de tres toques: quiénes van, con qué, dónde (foso, boca, guarida). La carta dice las probabilidades **en palabras** con sus causas ("Muy arriesgado: su piel de pizarra hace resbalar las puntas de piedra; el foso ayuda; Hrenna le partió la pinza izquierda: entrar por la izquierda"). El desenlace va a la crónica con nombres; quien da el golpe gana epíteto; los muertos tienen la causa en su lápida.
- **Dejarla.** Es una opción: la bestia vuelve cada vez que su apetito se cumple, y la colonia aprende a vivir con ella (o se va).

**Lo que deja una Grande muerta (o hallada muerta de vieja).** Sus **restos** son materia de piezas con nombre (cimiento 21): hueso colosal (obra o puerta), diente o pinza (arma), piel (según su rasgo: la de pizarra es escudo), escama, hiel (remedio). Lo que se haga con ellos lo decide el jugador (reliquia expuesta, pieza, venta; o "Nunca", lista del comercio). La guarida queda: se puede explorar (y en ella, lo que se llevó: artefactos de la ruina tomada, `ponerHallada`).

**Crías.** Una Grande *con crías* deja un nido (huevos o crías) en su guarida. Si se halla, carta: **destruir**, **dejar** (crecerá: en unas décadas será una Grande nueva con la leyenda de su madre) o **criar** (desde el Hierro y con "Trato con bestias"; una cría criada es la bestia de la colonia: gancho con la 9). Criar una cuesta comida cada día y su apetito sigue siendo el de su especie.

**Renovación (regla 8, juego abierto).** El mundo no se vacía: cada estación, el mundo puede sumar una Grande nueva (cría que creció en otra parte, una que sube de lo hondo cuando alguien cava, una que llega del borde del mundo), con tope por salvajismo y una media de **una nueva cada 30 a 60 años** por mundo. La historia de su origen se escribe al nacer en la crónica del mundo ("Dicen que en las Lomas Rojas salió algo del pozo de los Tolank").

### Cómo crecen con las eras

| Era | Lo que se abre | Lo que cambia |
| --- | --- | --- |
| Piedra Viva | Superficie por bioma (bramador, riscón, escarchón, zahorillo, bocalodo, mañoso, cornamusgo), capa alta (brasilla, velatriz), el albadón de paso, el garrón de cachorro | Las Grandes casi solo por rumor y ruina; una puede despertar si se funda junto a su guarida (la tarjeta lo dijo) |
| Asentamiento | Capa media al cavar (tamborileros, rumiapiedra); corral y "Amansar": criar riscón, rumiapiedra, cornamusgo, brasilla y garrón; el velario | La primera Grande que despierta suele hacerlo por lo que la colonia hace (cantera, agua, humo): el lindero y la ofrenda nacen aquí |
| Bronce y Runas | Capa honda (oyelejos), grietas calientes (ascuana); el metal fundido atrae; puntas de bronce que no resbalan | La gran cacería se vuelve posible contra la piel de pizarra; la campana de hueso; los bestiarios escritos (lo que se sabe de cada criatura deja de depender de quien lo recuerda) |
| Hierro y Reinos | "Trato con bestias": crías de Grande, el albadón que se queda; bestias en la guerra (fase 9) | Las Grandes cazadas escasean: aparece la decisión de **conservar** ("la última": lindero para siempre) o terminar con ellas; los reinos vecinos tienen sus bestias |
| Gremios en adelante | Lo más hondo (Mar de Brasa, "las que estaban antes": colosales) | El ruido de las máquinas despierta lo hondo; las criaturas criadas entran en la economía (seda, cera, carga) por tasas en las ciudades dormidas |

### Ganchos con la magia y los dioses

Lo diseña "Magia y dioses" (rama `magia-diseno`). Las criaturas dejan estas puertas, que funcionan vacías hasta que se usen:

- **Origen de una Grande:** `origen: "natural" | "obra" | "sierva"` y `dios?: number` (id del catálogo de la magia). Por defecto "natural". Una *sierva* puede guardar un santuario de la historia previa (`TipoSitio` "santuario": su guarida es la ruina) y su apetito puede ser "profanar el santuario"; matarla avisa a su dios (lo que pase lo decide la magia, con su aviso).
- **Don:** `don?: string`, un arma o rasgo mágico del catálogo de la magia que ocupa el lugar del arma o se suma a ella. Debe cumplir la regla 2 (escalera) y la 3 (remedio que se aprende); la carta lo nombra igual que las armas naturales.
- **Esencia de los materiales:** cada material de criatura reserva `esencia?: { de: string; n: number }` (afinidad y cantidad), que la magia lee para sus usos. Candidatos naturales: gastrolito, escama que no arde, hueso que suena, crin de albadón, restos de una Grande.
- **Creencia y realidad:** la ofrenda, el lindero y los credos alrededor de una Grande existen ya como cosa de la gente (sociedad de la 7). Si con los dioses reales una ofrenda "llega" a alguien, es decisión de la magia; las criaturas solo cuentan qué se dio y cuándo (`ofrendas(bestia)`).
- **No muertos y maldiciones:** si los hay, son de la magia (cuerpos, maldiciones, lo que dejan los dioses ofendidos). Las criaturas exponen `alMorir(bestia | animal)` y `lugarDeMuerte` para que la magia pueda engancharse.

Interfaz única: `MagiaCriaturasHook` en `src/core/criaturas/api.ts` (`donDe`, `esencia`, `alMorir`, `ofrenda`), nula por defecto. Si el diseño de la magia nombra distinto estas costuras (como hizo la 9 con las suyas), manda el suyo y este se adapta.

### Gancho con la fase 9 (guerra y diplomacia)

No se diseña la guerra aquí. "Fase 9: guerra y diplomacia" (regla 16 y su contrato) dejó tres enchufes para las criaturas, y este diseño los llena tal como están, sin cambiarles el nombre:

- **`AmenazaHook { pendientes(): AmenazaBestia[] }`** (lo da `criaturas/grandes.ts`, C4): la Grande en **ronda** o **llegada** entra al choque de la 9 como bando `{ k: "bestia"; id }` (el `id` es el de la Grande), con su fuerza y su aguante (del tamaño y la piel), lo que busca (su apetito, su guarida, vengar a su cría) y su causa y su aviso (el escalón y su frase). Una Grande que ronda muchos días seguidos es el **asedio sin hueste**: corta salidas y caravanas, y la 9 lo muestra con su vista de asedio. No hay enviado ni términos: las respuestas son las de aquí (lindero, ofrenda, cebo, ahuyentar, cacería), y la `Razon` "bestia" lleva la frase del apetito.
- **`LuchadoresHook { extra(ciudad): Luchador[] }`** (lo da `criaturas/crianza.ts`, C2): los criados que pueden pelear (garrón de cachorro, riscón; crías de Grande desde el Hierro) entran como `Luchador` con `criatura` = ranura del animal, su fuerza, su riesgo (pueden huir o herir a los propios si se olvidó "Amansar") y la `causa` ("garrón criado por Asa"). Las monturas, si David las quiere (pregunta 11c), entran por aquí.
- **Peligro por celda:** una Grande despierta suma la causa "bestia" al riesgo de su territorio (`riesgoCelda`), y una hueste que lo cruza puede perderse por ella (suceso raro de la 9).
- **Además, para la diplomacia:** cada clan N2 puede criar bestias según su bioma (`bestiasDeClan(clan)`, para que la 9 las ponga en sus huestes), una Grande puede arrasar una aldea de un clan (hecho de fuera "bestia", con refugiados), y matar o apaciguar a la que asolaba a un clan suma a su confianza (`renombre(clan)`, cuenta de favores del comercio, cimiento 22). Escama de bocalodo, quitina, piel de pizarra y dientes de Grande son materiales de armadura y arma (6g tramo 2 y 9c).
- Los `Modificador` que devuelvan las criaturas al choque (el foso, la campana de hueso que avisa, una brasilla que alumbra la boca) siempre llevan su `causa`.

### Integración con lo que existe

- **Fauna (`systems/fauna.ts`, `stoneage.ts`).** Las 14 especies se agregan al final de `SPECIES` con los mismos campos; lo nuevo (atrae, aleja, vínculo, señales, capa) va en una tabla paralela `CRIATURA[sp]` de `src/content/criaturas.ts` para no cambiar `SpeciesDef`. `faunaPlan` suma geología, agua (`waterLevel`), salvajismo de la celda (`World.savagery`, que hoy solo usa el riesgo del camino) y capa. `FAUNA_CAP` (48) no cambia en el primer tramo: los nidos y velos no son animales (van en el bloque "criaturas") y la colonia de tamborileros tiene como mucho 4 fuera a la vez.
- **Caza (`stoneage.ts`, política por especie).** La política de caza de hoy (siempre, si hay hambre, nunca) sirve igual; la tarjeta de cada especie dice su riesgo y lo que deja. La caza de una fiera en su territorio puede subir la escalera (si el rasgo es *olfato de sangre*): la carta de la caza lo dice antes.
- **Heridas (`events/heridas.ts`).** Las armas usan `injure` y la fiebre de siempre; se suman dos daños leves (tos y ceguera de días, sin muerte) y la herida "se la llevó" (carta para seguirla). Toda muerte por criatura nombra en la carta qué la atrajo y qué la habría alejado.
- **Historia previa (`historia/`).** `HistoriaPrevia.bestias?: BestiaPrevia[]` (campo opcional, como pide el contrato de la 8a). El generador de la historia sube a `HISTORIA_GEN_VERSION` 2 y conserva el 1: las Grandes llegan, matan figuras, hacen caer sitios (`CausaCaida` "bestia"), duermen y son heridas, con sucesos nuevos (`SucesoK` "bestia_llega", "bestia_mata", "bestia_herida", "bestia_duerme", "bestia_muere"). Una partida con historia v1 guardada no cambia: sus Grandes salen aparte, por semilla, sin sitios caídos (solo rumor: "se dice que").
- **Ruinas (8b).** Causa "bestia" y resto nuevo "garras" (marcas en la piedra, huesos grandes); la ruina tomada como guarida tiene a la bestia (o sus huesos) dentro. La tarjeta de la ruina cuenta la leyenda. Ruinas de historias v1: iguales (`MISMO_GEN`).
- **Mundo exterior (8c).** Hecho de fuera nuevo "bestia" (aldea arrasada, refugiados) y rumores de las Grandes con la misma fidelidad; el riesgo del camino (`riesgoCelda`) suma la causa "bestia" en el territorio de una Grande despierta.
- **Saber y descubrimientos (fase 5, 6e).** Saberes nuevos al final de `src/content/saber.ts`, cada uno con lo que se ve (`seVe`): **Rastreo** (los rastros se ven un día antes y la tarjeta dice la especie), **Amansar** (criar), **Velario**, **Seguir al zahorillo**, **Trampa de foso**, **Cera de sello**, **Campana de hueso** (Bronce), **Trato con bestias** (Hierro). Los remedios de las armas (agua y ceniza, paño mojado) se descubren viviéndolas, como los de las pestes. Si se olvida "Amansar", los criados se vuelven ariscos (no trabajan, no se van: carta para soltarlos).
- **Oficios y materiales (6g).** Materiales de objeto nuevos al final de `MATERIALES` (ver tabla); la calidad dice el material como causa ("seda de velo: no se pudre"). Los restos de una Grande y lo del albadón son siempre pieza con nombre.
- **Agua (6b).** Bocalodo y Grandes anfibias viven en las cuencas; el zahorillo dice dónde hay agua; desviar agua (acequia) puede despertar a la que vive en la charca: la carta de la acequia lo dice antes de confirmar.
- **Construcción (6a).** El lindero respeta la regla 13b (nunca se cava hacia una guarida sin confirmar); la colonia no pone camas junto a un nido ni en el paso de los bramadores (`sitio.ts`: causa "rondan bestias", que ya existe como "peligro").
- **Sucesos raros (6d).** Tercer catálogo `src/content/rarezas-criaturas.ts` con detonantes del estado real: la muda en el pozo, la velatriz en el dormitorio, la cría que sigue a un niño, la campana de hueso que suena sola antes del derrumbe, el bramador que no siguió a la manada, la Grande que murió de vieja en la boca, el mañoso que devolvió la cuenta.
- **Dificultad (8c).** *Calmo:* las Grandes duermen el doble, la escalera tiene los mínimos × 1,5 y una Grande nunca mata en el acto (deja heridos graves con fiebre). *Clásico:* lo de esta sección. *Caótico:* más Grandes despiertas a la vez, apetitos dobles y crías más seguido; los mínimos de la escalera **no bajan**. Campo nuevo en `Dificultad`: `bestiasPct`, `escaleraPct`, `grandeMata`.
- **Varias ciudades (7b).** Una ciudad dormida tiene sus criaturas como tasa (seda, cera, carga) y las Grandes como noticia con retraso (como la fiera de hoy); al despertar, lo pasado se ve en su mapa.
- **Crónica y lengua (fase 6).** Prefijo nuevo de hechos `criatura:` (fauna, crianza) y `bestia:` (Grandes) en `cronica/api.ts`; gramática "bestia" en `idioma/` (nueva: no cambia lo que sale de las demás, así que no obliga a subir `GEN_VERSION`; si se toca una lista compartida, se sube y se conserva el anterior). En el lector, una pestaña **Bestiario** junto a Leyendas.

### Materiales de criatura

| Material | De | Uso que no tiene otro | Era |
| --- | --- | --- | --- |
| Seda de velo | Velatriz (velario) | Cuerda y red que no se pudren; tela fina | Piedra Viva / Asentamiento |
| Cera de tambor | Tamborileros | Sella vasijas (la comida dura el doble); velas sin humo | Asentamiento |
| Quitina | Tamborileros | Placas duras (protección; 9) | Asentamiento |
| Cuerno en capas | Riscón | Láminas de raspar y peines | Piedra Viva |
| Cuerno en arco, cuerno de raíz | Bramador, cornamusgo | Mangos, arcos | Piedra Viva |
| Piel blanca | Escarchón | Abrigo de invierno (+1 grado) | Piedra Viva |
| Escamas en placa, hiel | Bocalodo | Armadura (9); la hiel acelera el curtido | Asentamiento |
| Gastrolito | Rumiapiedra | Cuentas, pesas del telar; posible esencia | Asentamiento |
| Hueso que suena | Oyelejos | Campana de hueso: alarma real | Bronce |
| Escama que no arde | Ascuana | Crisol y guante de fragua; posible esencia | Bronce |
| Musgo vivo | Cornamusgo | Cama de hongos nueva para los huertos de abajo | Piedra Viva |
| Pluma | Zahorillo | Adorno; emplumado de flechas | Bronce |
| Cuerno espiral, crin blanca | Albadón | Siempre pieza con nombre | Toda era |
| Restos de una Grande | Grande | Hueso colosal, diente, pinza, piel, escama, hiel: piezas con nombre | Toda era |

### Fichas de vista (cimiento 19): lo que la pantalla muestra

- **V1 · Tarjeta de criatura** (al tocar un animal o un nido): nombre, dibujo de su silueta, **qué la atrae / qué la aleja** (solo lo que se sabe: "¿?" si no), **qué deja**, **vínculo** posible con su botón ("Cazar", "Criar", "Dejar"), y su riesgo en palabras. Para una Grande, además la **leyenda** (víctimas con nombre, años) y el **escalón** actual de la escalera.
- **V2 · Rastros en el mapa 3D:** huellas (hendiduras en el suelo, una por especie), mudas, velos, nido, raspaduras, montículos de nieve, burbujas en la charca, piedra caliente; marcas de sonido (ondas finas) donde tamborilean o hay eco. Un toque en el rastro dice de quién es si se sabe "Rastreo".
- **V3 · Bestiario** (pestaña en el lector de la crónica): cada criatura vista o rumoreada con **cuánto se sabe** (oída, vista, estudiada), lo que se sabe de ella y su primer hecho en la crónica. Las Grandes del mundo con su guarida en el mapa del mundo si se sabe.
- **V4 · Mapa del mundo:** guaridas sabidas (ícono por cuerpo), territorio de la que ronda (sombra), rumores de bestia (como los de la 8c).
- **V5 · Elegir lugar:** "⚔ peligro" nombra la Grande cercana y su escalón ("duerme", "despierta").
- **V6 · Primera vez** (6e): la primera brasilla criada, el primer velario, la primera campana de hueso, la primera cacería grande; uno por día como mucho.
- **V7 · Modelos 3D** (`src/tres/modelos/`): las 14 especies en `ESPECIES_3D` (mismo orden que `SPECIES`), con alto y bajo; nidos, velos y rastros como piezas; las Grandes armadas por partes según cuerpo × piel × tamaño (`armarGrande`), una geometría por bestia hecha una vez y guardada en caché. La galería (`tres.html?galeria=1`) muestra una por cuerpo y cada especie con sus estados (quieta, andando, criada con su marca, fiera con ojos que brillan, cría).

### Lo que cuesta

- **Fauna:** las especies nuevas usan los arreglos de siempre (`FAUNA_CAP` 48); sus conductas propias (velo, nido, raspado, ruido, emboscada, robo) corren en un sistema propio cada 10 ticks, solo por los animales con conducta y sin caminos nuevos (los de hoy). Meta: ≤ 0,005 ms de media por tick con la fauna llena.
- **Nidos, velos y rastros:** listas de tope fijo (16 nidos, 32 velos, 64 rastros que se borran por edad), revisadas una vez por día en 24 tajadas como el saber.
- **Grandes:** en el mundo, una pasada por estación (≤ 12 bestias, como el exterior); en el mapa local, como mucho una a la vez, que se mueve cada 5 ticks por los caminos de siempre (A* acotado de la 6c). Meta: ≤ 0,005 ms de media; ningún tick sobre 0,5 ms por ellas.
- **Guardado:** bloques "criaturas" (≤ 2 KB), "crianza" (≤ 1 KB) y "grandes" (≤ 4 KB); la historia v2 suma ≤ 3 KB al bloque "historia".
- **3D:** cada especie ≤ 400 triángulos en alto y ≤ 160 en bajo; una Grande ≤ 2500 en alto y ≤ 800 en bajo; velos y nidos en la malla de su lote. Las brasillas y la ascuana brillan por color emisivo; luces reales solo en alto, con el tope de luces cercanas del motor.

### Pruebas con semillas que validan

1. **Bestiario por mundo** (rápida, `criaturas/grandes-gen.test.ts`): en 20 mundos, cada uno tiene de 4 a 10 Grandes; cada una con nombre, guarida compatible con su cuerpo (la anfibia en agua, la cavadora bajo tierra), apetito que la colonia puede dejar de hacer y leyenda con al menos un suceso; el parecido medio entre dos bestiarios (huella: cuerpo, piel, arma, guarida, apetito) es ≤ 0,25.
2. **Determinismo y guardar-seguir** (rápida): misma semilla, mismas Grandes (v2 y v1 por la vía aparte); guardar a mitad con una Grande en "ronda", un nido de tamborileros cavando, un velario y una cría de garrón da el mismo `stateHash` que no guardar.
3. **Nunca sin aviso** (lenta, en partes): 20 semillas × 30 años con la estrategia que **no responde**: toda herida grave o muerte por criatura tiene antes al menos dos señales visibles (≥ 1 día para la fauna, ≥ 2 días para una Grande desde "ronda"). Cero excepciones.
4. **Responder sirve** (lenta): con la estrategia que responde (lindero, refugio, ahuyentar, sellar el nido), ninguna colonia de las 20 muere por criaturas, y muere menos gente que con la que no responde (diferencia que se anota).
5. **La leyenda llega** (lenta): en al menos la mitad de 20 partidas × 30 años, una criatura con nombre o una Grande aparece en la crónica de la colonia; en al menos una de cada cuatro, una Grande de la historia previa se cruza con la colonia (rumor, rastro o ruina con causa "bestia").
6. **La comida no sale gratis** (lenta, la de ECON-01): con la crianza y las ofrendas, la comida por cabeza sigue en la banda en 20 semillas × 30 años.
7. **Costo** (`criaturas/criaturas.perf.test.ts`): fauna llena + una Grande en el mapa + 3 nidos + 10 velos con 500 N0: la media sube ≤ 0,01 ms por tick y el máximo queda bajo 8 ms.
8. **Se ve** (`modelos.test.ts` y la prueba de `seVe`): cada especie, nido, rastro, material y saber nuevo tiene su muestra en el inventario 3D y su `seVe`.
9. **Juego abierto** (Actions, 300 años): en cada siglo quedan al menos 2 Grandes vivas en el mundo, y al menos una nació durante la partida.

### Tramos paralelos y sus contratos

Un tramo de contrato primero (corto), y después cinco a la vez. Los archivos compartidos se tocan **solo agregando al final** (`systems/index.ts`, `protocol.ts`, `worker.ts`, `content/saber.ts`, `content/formas.ts`, `systems/worktypes.ts`, `content/exterior.ts`, `content/dificultad.ts`, `cronica/api.ts`).

**C0 · Contrato** (primero; un agente, sin conducta).
- `src/core/criaturas/api.ts`: tipos `CriaturaDef` (atrae, aleja, vínculo, señales, capa, deja), `Vinculo`, `Senal`, `Escalon` (`"sabe" | "desperto" | "rastro" | "ronda" | "llegada"`), `GrandeDef` (cuerpo, piel, arma, guarida, apetito, aleja, tamaño, nombre por pueblo, epíteto, leyenda: ids de sucesos; `origen`, `dios?`, `don?`), `GrandeEstado`, `BestiaPrevia` (la que va en la historia), `MaterialCriatura` (con `esencia?`), `MagiaCriaturasHook`, `CriaturasVista`; las criaturas implementan `AmenazaHook` y `LuchadoresHook` del contrato de la 9 (los importan de su tramo 0; si la 9 no unió, C0 copia sus firmas tal cual) (lo que va en la foto).
- Las 14 especies como datos al final de `SPECIES` (índices 8 a 21, orden de "El bestiario base") con sus constantes `SP_*`, y tope 0 en `faunaPlan`: no aparecen hasta que C1 las encienda, así que no cambia ninguna partida ni el guardado; nombres de bloque "criaturas", "crianza", "grandes"; flujos "criaturas", "crianza", "grandes" e "historia:bestias"; prefijos de crónica `criatura:` y `bestia:`.
- Agregados a tipos existentes (opcionales o al final): `HistoriaPrevia.bestias?`, `CausaCaida` + "bestia", `RuinaLocal.c` + "bestia", `Resto` + "garras", `SucesoK` + los cinco de bestia, `Clase` de exterior + "bestia", `CausaCamino` + "bestia", `Snapshot.criaturas?`, mensaje `{type: "criatura", act, ...}` en `protocol.ts`, `Dificultad.bestiasPct/escaleraPct/grandeMata`.
- `src/client/criaturas-fixtures.ts`: datos de ejemplo para que la pantalla y el 3D trabajen sin núcleo.

**C1 · Fauna fantástica** (núcleo). Archivos: `systems/fauna.ts` (las 14 al final de `SPECIES`, `faunaPlan` con geología, agua, salvajismo y capa), `criaturas/fauna.ts` (conductas propias y su sistema), `criaturas/senales.ts` (escalera de la fauna: rastros y cartas), `src/content/criaturas.ts` (`CRIATURA[sp]` y textos). Bloque **"criaturas"** FORMAT 1 (nidos, velos, rastros, ruta del paso, tocón de los mañosos). Pruebas: `criaturas/fauna.test.ts` (cada especie aparece solo donde debe, cada fiera avisa antes) y la parte de la prueba 3.

**C2 · Domar y criar** (núcleo). Archivos: `criaturas/crianza.ts` (criados por ranura de `Fauna`: dueño, nombre, uso; corral, velario, luz viva, carga, guardián), trabajos nuevos al final de `worktypes.ts`, saberes "Amansar", "Velario", "Seguir al zahorillo" al final de `content/saber.ts`. Bloque **"crianza"** FORMAT 1. Gancho: `luzViva(i)` que lee `stoneage.ts` para la timidez del tragaluz (una línea en `shy`), `cargaHook` de la narria. Depende de C0 (las especies ya están como datos), no de C1: prueba con animales puestos a mano aunque C1 no haya unido.

**C3 · Las Grandes en la historia** (núcleo, puro). Archivos: `criaturas/grandes-gen.ts` (semilla + mundo + historia → `GrandeDef[]`; y la vía aparte para historias v1), `historia/gen.ts` (v2 con las bestias, conservando v1), `src/content/grandes.ts` (cuerpos, pieles, armas, guaridas, apetitos, alejas, textos de leyenda y nombre), gramática "bestia" en `src/content/idioma.ts` (agregada, sin tocar las demás), `historia/ruinas.ts` y `world/ruinas-mapa.ts` (causa "bestia" y resto "garras", solo en historias v2). Sin bloque nuevo (va en "historia"). Pruebas 1 y la parte v1/v2 de la 2.

**C4 · Las Grandes en la partida** (núcleo). Archivos: `criaturas/grandes.ts` (vida por estación en el mundo, escalera, cartas, entidad en el mapa local, lindero, ofrenda, ahuyentar, cacería, restos, crías, renovación; `criaturasOf(sim)` con `AmenazaHook`, `bestiasDeClan`, `renombre` y la `magia` nula), `src/content/grandes-cartas.ts`, ganchos agregados en `exterior/` (rumores y hecho "bestia") y `ciudades/caravanas.ts` (causa "bestia"). Bloque **"grandes"** FORMAT 1. Depende de C0; trabaja con `GrandeDef` de las fixtures hasta que C3 una. Pruebas 3, 4 y 5 (partes) y la de guardar-seguir con una Grande.

**C5 · Materiales, saber, oficios y sucesos raros.** Archivos: materiales al final de `MATERIALES` (`content/formas.ts`), saberes "Rastreo", "Trampa de foso", "Cera de sello", "Campana de hueso", "Trato con bestias" al final de `content/saber.ts` (después de los de C2: se unen en orden C2 → C5 si chocan; cada uno agrega su bloque al final), usos en `elaboracion/` (vasija sellada, campana como objeto 17 de `vista.ts`), precio de lo raro en `comercio/valor.ts`, `src/content/rarezas-criaturas.ts` y su registro en `events/rarezas/`. Sin bloque nuevo (usan los de cada módulo; el objeto nuevo va en el de `vista`). Prueba 6 y la de `seVe`.

**C6 · Vista 3D y pantalla.** Archivos: `src/tres/modelos/fauna.ts` (las 14 al final de `ESPECIES_3D`), `src/tres/modelos/criaturas.ts` (nidos, velos, rastros, `armarGrande`), muestras en `inventario.ts`; `src/client/criaturas-ui.ts` (tarjeta V1 y Bestiario V3, reexportado en `paneles.ts`, perezoso), `src/client/criaturas-data.ts` (en el worker), guaridas y rumores en `world-ui.ts` (V4), `?demo=criaturas` en `demos.ts`. Trabaja con las fixtures de C0. Captura Playwright en Pixel 7 y 384 px (toques ≥ 44 px) y en PC. Prueba 8.

**Orden:** C0 → (C1, C2, C3, C5, C6 a la vez) → C4 (puede empezar con fixtures y unir después de C3). Al cerrar, el agente de vista revisa con capturas que cada criatura se vea (paso 2b de `cierre-de-fase`).

### En qué fase entra

**Fase 8e, "Criaturas fantásticas"**, después de la 8 (necesita la historia previa, las ruinas y el exterior, que ya están) y **en paralelo con la 9**, que solo lee sus ganchos. *Lista cuando:* las pruebas 1 a 8 pasan; ninguna carta de criatura dice algo falso; el jugador toca las criaturas como mucho una vez por día de juego de media; y el costo cumple la meta en el teléfono.
## Fase 9: guerra y diplomacia

Escrita el 23 de diciembre de 2026, antes del código (cimiento 19), por el agente de diseño de "vista y profundidad", a pedido de David ("Avancemos con más desarrollo tmbn"). Decisión en `docs/decisiones.md`, "Fase 9: guerra y diplomacia (diseño y tramos)". *Cimientos 7, 12, 13, 14, 15, 16, 17, 18, 19, 21 y 22; el 5 en su forma nueva: todo lo nuevo se ve en 3D.* Todavía sin código de juego: esta sección es el plano para que varios agentes la hagan en paralelo, como la fase 8. Las criaturas fantásticas y la magia y los dioses reales (decisiones de David del 23 de diciembre) tienen sus propios diseños; aquí solo se dejan las costuras (reglas 16 y 17).

### La idea en una frase

**La guerra es una relación que se ve empeorar, no una sorpresa:** cada clan tiene unas **ganas de guerra** que suben y bajan por causas que se leen (agravios, codicia de lo que vio, su carácter, rencores viejos; y lo que depende de nosotros, que resta); antes de golpear manda un **enviado** con lo que quiere; la colonia **se prepara sola** (muros, puerta, guardia, armas, trampas propias) y el jugador decide las tres o cuatro cosas que pesan (pagar, tratar, cerrarse o salir, a quién se manda); el **choque** se resuelve solo, por lances, a la vista en 3D, con heridas que avisan antes de matar; y lo que queda (viudas, secuelas, rencores, la piedra de los caídos, la prenda de paz que vive entre nosotros) dura generaciones.

### Lo que ya se prometió para la fase 9 (y de dónde)

| Promesa | Origen |
| --- | --- |
| Causas que se leen (recursos, venganza, fe, sucesión, ambición); soldados con nombre; la logística pesa como la fuerza; la tecnología cambia la escala (emboscada en túneles, asedio, pólvora); quedan viudas, rencores, artesanos capturados, ruinas | "Sociedad", subsección Guerra |
| La guerra necesita **agravios**, no solo confianza baja | "Comercio", regla 2; decisión "Comercio", punto 2 |
| **Ganas de guerra** por clan = agravios + codicia (lo que vio) + belicosidad − dependencia; ninguna guerra sin que se la haya visto subir (cara del clan; carta "se arman" con las tres causas mayores) | "Comercio", Relaciones |
| Asaltar una caravana ajena, cortar una ruta, **peaje de guerra**, vender armas a un bando, **la paz que se compra** (regalo grande o perdón de deuda) | "Comercio", Relaciones |
| **Alianzas de trato** (el círculo): un clan del círculo atacado pide ayuda | "Comercio", Relaciones |
| Un clan del que dependemos puede **cerrar el paso** (embargo con salida) | "Comercio", Relaciones |
| **Tributo** impuesto o pagado a un clan; pesa en la cuenta y en el apego | "Comercio", Ficha 17 |
| **Rehenes**: los nuestros que viven en una casa de tratos quedan expuestos | "Comercio", Ficha 24 |
| Un peaje en una ruta ajena puede ser causa de guerra | "Comercio", Ficha 19 |
| La hueste de la 8c es la semilla de la guerra: el rencor que deja un saqueo queda anotado; en la 8 nadie muere por una hueste, la sangre es de la 9 | "Fase 8: mundo exterior y director", regla 5 y Ganchos |
| Independencia de una hija, **guerra civil**, sofocar o dejar ir, volver a unirse, conquistar | "Varias ciudades", reglas 10 y 12, En qué fase entra y la tabla por era (Hierro); 7b tramo 2 ("irse es de la fase 9") |
| La independencia de una hija queda fuera de la 7 tramo 3 | "Fase 7", tramo 3, Queda para después |
| **Carro de guerra** (lo abre la rueda de rayos) | "Eras futuras", B14 |
| **Acero de forja: armas de filo duro** con nombre y genealogía | "Eras futuras", H3 |
| La **pólvora** y la cartografía quedan para la fase 9 | "Eras futuras", Era 6 |
| Crisis `era4_armas` "Hierro para cualquiera" (solo los guardias llevan hoja / cada casa su hoja) | "Eras futuras", Hierro |
| **Armar a todos** es decisión del jugador; armas y armaduras con calidad y material | "Elaboración", regla 15 y En qué fase entra |
| El primer color propio es el color de las **banderas** de la fase 9 | "Elaboración", ficha del tinte |
| Sucesos raros de guerra: el desertor que vuelve, el ejército que se pierde en la nieve | "Sucesos raros", En qué era y fase entra |
| Reclutar existe (orden directa); el reclutado ya se ve con **casco y escudo**, solo de vista | "Cómo se juega", Control; `systems/control.ts`; `tres/modelos/colono.ts` |
| La habilidad **Combate** existe en cada enano y casi no se usa | `people/api.ts` |
| Socorro: mandar guardias a una ciudad en peligro; oficio "guardia" en la ciudad dormida | "Varias ciudades", reglas 4 y 6 |
| Dificultad calmo, clásico y caótico, elegida al crear la partida | "Fase 8", regla 7 |
| Condición de la fase: en 20 partidas de 100 años, al menos una guerra nace de un agravio o una codicia que la crónica cuenta, y 30 años después siguen sus viudas, rencores o ruinas | Tabla de "Orden de implementación" |
| *Nuevo (23 de diciembre de 2026):* hay **criaturas fantásticas reales**, **magia real** y **dioses reales**, con diseños aparte (ramas `criaturas-diseno` y `magia-diseno`); la fase 9 solo deja las costuras | Pregunta 4, decisiones de David |

### Qué funciona y qué frustra en otros juegos

- **Dwarf Fortress.** El asedio llega cuando la fortaleza pasa unos 80 habitantes o por una guerra declarada (los humanos, si muere su diplomático, si se destruyen sus carros o si se comercia con su enemigo; los enanos, si se les asaltan sitios o se niega un artefacto pedido); los goblins asedian sin declarar. Llegan con comandante, escuadrones, arietes y trolls que cavan; los invasores **recuerdan las trampas que vieron saltar**; se van tras muchas bajas o si se los espera; las caravanas no llegan a una fortaleza sitiada ([wiki, Siege](https://dwarffortresswiki.org/index.php/Siege)). Desde la 0.47 los ejércitos marchan por el mundo y la fortaleza puede mandar escuadrones a asaltar, exigir tributo o conquistar. *Funciona:* la guerra es del mundo, las trampas y la fortaleza como defensa, la memoria del enemigo, los soldados con nombre y sus heridas por parte del cuerpo, el artefacto que se pide. *Frustra:* el ejército se arma con una pantalla de escuadrones, uniformes, horarios y órdenes de entrenamiento que casi nadie entiende; la causa del asedio casi nunca se ve; el anuncio llega cuando el enemigo ya está en el borde; las jaulas trampa en la entrada vuelven trivial todo asedio (la defensa que gana sola deja de ser una decisión); un necromante puede tener la fortaleza un año encerrada.
- **RimWorld.** El narrador compra el asalto con **puntos** que salen sobre todo de la riqueza y de los colonos, y le da una estrategia (ataque directo, cápsulas, asedio, zapadores que cavan, rompedores); la **buena voluntad** de cada facción va de −100 a 100 (hostil bajo −75, aliada sobre 75), deriva hacia su base, sube con regalos (rinden más cuanto más baja está), comercio y devolver prisioneros, y baja con daño, arrestos y asentarse cerca; los aliados mandan ayuda militar ([wiki, Goodwill](https://rimworldwiki.com/wiki/Goodwill); [Raid](https://rimworldwiki.com/wiki/Raid)). La salud es por parte del cuerpo: el **caído** no muere al instante (se lo rescata, cura o captura) y las heridas dejan cicatrices y miembros perdidos ([wiki, Downed](https://rimworldwiki.com/wiki/Downed)). *Funciona:* caído antes que muerto, el cautivo como decisión moral, las secuelas que cambian a la persona, la ayuda del aliado, el respiro del narrador. *Frustra:* el combate es táctico, casilla por casilla y con pausa (con 15 colonos es microgestión pura); el asalto sale de una facción con la que nunca hablaste y crece con la riqueza aunque no tenga motivo; la "caja de matar" (un laberinto con torretas) es la respuesta óptima y aplana todo; una muerte puede llegar en dos segundos de juego.
- **Crusader Kings.** La guerra necesita un **casus belli** con nombre (reclamo, venganza, fe, conquista), se gana por **puntaje de guerra** hasta que uno acepta los términos, y la paz deja una **tregua** que cuesta caro romper; los prisioneros y los parientes son prenda para negociar. *Funciona:* la causa legible y el final por términos, no por exterminio. *Frustra:* la guerra es de mapa y números, sin la gente que muere. (La wiki de Paradox no se pudo leer desde esta sesión; el dato es conocimiento general del juego.)
- **Going Medieval.** Asaltos que buscan el muro más débil, torres y almenas que dan ventaja de altura. *Funciona:* la forma del muro importa. *Frustra:* el asalto obliga a dirigir a cada colono en la muralla.
- **Battle Brothers.** Hombres con nombre, heridas permanentes y muerte para siempre. *Funciona:* la secuela que se lleva toda la vida. *Frustra (para nosotros):* el combate táctico por turnos es todo el juego.
- **Frostpunk 2.** Las facciones se enojan por causas que se ven en una barra y se negocia con promesas que, si no se cumplen, empeoran. *Funciona:* el "¿por qué están enojados?" siempre a la vista.
- **Lo nuestro.** La guerra de Dwarf Fortress (del mundo, con memoria, con fortaleza que defiende) con la legibilidad de Frostpunk 2 y Crusader Kings (causa y términos), las heridas de RimWorld y Battle Brothers (caído antes que muerto, secuelas) y **sin combate táctico**: el jugador decide la postura y quién va, no dónde pisa cada uno. Lo que más frustra en todos (el golpe sin causa, el aviso tarde, la muerte en un segundo, la defensa que gana sola) queda prohibido por reglas.

**Por qué no hay combate casilla a casilla controlado por el jugador.** En el celular no se puede mandar a 20 enanos con el pulgar (cimiento 17); el combate táctico obliga a pausar y mirar y se pierde por no haber tocado a tiempo (cimiento 18); y aplasta lo que hace distinto al juego, la gente con nombre que decide. Se conserva **Reclutar** como hoy (una orden directa para quien quiera poner a alguien en la puerta o rescatar a un caído), pero nada de la guerra la pide: una guerra se puede jugar entera sin reclutar a nadie.

### Las reglas

1. **Las ganas de guerra, por clan y a la vista.** Un número de 0 a 100 por clan (y por hija díscola, regla 14), que se mueve de a poco cada día hacia su meta, como el apego de la 7b. La meta suma, cada parte con su frase:
   - **agravios** vivos del comercio y de la guerra (su peso, que se gasta con los años);
   - **rencores** viejos contra nuestro pueblo (8a, `RencoresHook`);
   - **codicia**: lo que **vio** (lo que le vendimos, lo que mostramos en la junta, lo que contaron sus viajeros; nunca la riqueza escondida), por cuánto le falta (su "le falta" de la 7c) y por si está apiñado;
   - **carácter**: belicoso (`warlike`), el valor de su cultura que más pesa y su jefe (figura de la 8d) si es ambicioso;
   - **ocasión**: nos vio débiles (una hambruna nuestra, una guerra con otro, pocos con armas, los que marchan afuera) o un aliado suyo nos guarda rencor;
   - **fe**: lo que un dios pide o prohíbe (regla 17);
   - y **resta**: confianza alta, lo que **depende** de nosotros (la sal, las vasijas), parientes y prendas de paz entre los dos, una tregua viva, nuestra fuerza **vista** (muros, guardia, una victoria reciente) y el **peso de la guerra** que ya carga (regla 9).
   La ficha del clan muestra la cara y el tramo: **en calma** (0 a 29), **recelo** (30 a 54: una línea en Pendientes, "Los Durnak nos miran mal: …"), **afilan hachas** (55 a 74: carta de aviso con las tres causas mayores y lo que la bajaría), **guerra a la puerta** (75 o más: manda al enviado, regla 2). "¿Por qué 62?" lista cada causa con su valor, y cada cláusula se vuelve a evaluar en las pruebas contra el estado (nunca miente, como el precio).

2. **Ninguna guerra sin la razón dicha y sin enviado.** Al pasar 75 el clan no ataca: manda un **enviado** (la vara del enviado, W11) que llega como una caravana y dice **la razón** (el casus belli: la causa que más pesa, en una frase que nombra el hecho: "Por el grano con uña negra del año 8", "Por la veta de cobre que vieron y les falta", "Por los muertos de la batalla del vado") y **lo que quiere** para no venir: devolver, pagar, un tributo, una prenda de paz, dejar un paso o una veta, o nada (si es venganza por muertos, quiere sangre, y lo dice). El jugador responde con una carta de tres caminos: **Dar lo que piden** (la colonia arma la propuesta con lo apartado, como en el trato), **Ofrecer otra cosa** (la voz del trato prueba con su mandato: puede bastar o puede ofender) o **No**. Con "No", o sin respuesta en 3 días, el clan **declara la guerra** con la razón dicha, y queda en la crónica. Entre el primer aviso (afilan hachas) y el primer golpe pasan al menos **10 días de juego** en clásico (15 en calmo, 6 en caótico), y la hueste de la 8c suma sus 3 días de aviso encima. Única excepción, solo en caótico: un clan **sin lengua común ni trato** (el del depósito mudo) no manda enviado, pero su hueste llega igual con rumor y aviso de 3 días.

3. **El estado de guerra y su objetivo.** Una guerra es un objeto con dos bandos (la colonia o una ciudad nuestra y un clan, más los aliados que entren), **la razón**, un **objetivo** (lo que quiere quien declaró: cobrar, escarmentar, tomar un paso o una veta, liberar a los suyos, hacer pagar tributo; desde el Hierro, también someter), el **peso de la guerra** de cada bando y su lista de hechos (choques, saqueos, rutas cortadas). Mientras dura no hay comercio con ese clan, sus caravanas no vienen, las rutas que cruzan su tierra se ven **cortadas** (el hacha en el mapa del mundo), y su gente entre nosotros (migrantes de ese clan, prendas) lo dice en su ficha ("Su clan está en guerra con nosotros").

4. **Termina siempre por términos.** Nadie extermina a nadie. Una guerra termina cuando uno **acepta los términos** o cuando el peso de los dos pasa un umbral (**paz blanca**: "Ninguno quiere seguir"). Los términos son una propuesta como la del trato, de cuatro cláusulas como mucho: **tregua** (de 1 a 4 años, siempre entra; romperla es el agravio más grande del juego y todos los clanes lo saben), **devolver** (lo saqueado y los cautivos: la gente vuelve, nunca se cobra por ella), **pagar** una vez, **tributo** por estación durante N años (la caravana del tributo, Ficha 17), **prenda de paz** (regla 6), **dejar** un paso, un peaje o una veta, **juramento** ante un dios (regla 17) y, desde el Hierro, **vasallaje** (el clan nos paga tributo y sigue nuestras guerras). Quien va ganando pide más; la carta de paz dice qué pide cada lado, quién va ganando y por qué ("Ganaron dos choques; nos quedan 9 con armas").

5. **La paz que se compra.** Antes, durante o después de la guerra, **un regalo grande, perdonar una deuda o pagar lo que piden** bajan las ganas, con el número en la carta ("Las ganas bajarían de 78 a 51"). Rinde más cuanto mayor es el agravio que repara y menos si la razón es venganza por muertos: la sangre no se paga del todo, baja pero no se borra. Pagar tributo no deja agravio a nadie, pero pesa en el ánimo y en el respaldo de la Voz (fase 7: "Pagamos a los Durnak").

6. **Prendas de paz (rehenes) y matrimonios.** La gente no se vende (Comercio, regla 3), así que la prenda es un **trato de confianza**, no una mercancía: un joven de cada lado (o de uno solo, si el otro lo impone) **va a vivir** con el otro pueblo por unos años. Mientras están, las ganas entre los dos bajan mucho, y el que vive allá aprende su lengua, su oficio y su gusto, y vuelve con saber de afuera (exposición, cimiento 14) y a veces con pareja. Si se rompe la paz, **quien rompe** decide qué hace con la prenda del otro (devolverla es una carta; dañarla, un agravio que ningún clan olvida); la nuestra, si nos atacan, queda "en peligro" en su ficha y su familia lo sufre. El **matrimonio entre linajes** (desde el Asentamiento, con confianza 40 o más) es una mudanza cruzada con boda: ata a los dos pueblos, cuenta como pariente en las ganas y en el apego y es el camino natural para volver a unir a una hija (regla 14). Ninguno se arma solo: lo pide el clan o lo ofrece el jugador, con carta.

7. **La defensa la prepara la colonia sola (cimiento 13).** Con un clan en "afilan hachas" o una amenaza a la vista, el planificador de obras suma necesidades de defensa con la regla de siempre (necesidad medible y causa dicha, fantasma antes, Quitar, Mover, No aquí):
   - **lo hacen solos**: tapar con muro las bocas que nadie usa (dejan una), poner la **tranca** a la puerta que ya existe, llevar las armas de la repisa a la guardia, entrar la comida, subir al **vigía** al mojón (W5) y que la **guardia** practique en el patio de armas (W8);
   - **lo proponen con carta**: la **puerta de la boca** (W4) si la boca da a la superficie; la **zanja de puntas** (W6) o el **humo en la boca** (W7); subir la guardia de "pocos" a "muchos" por un tiempo; traer adentro a la gente de los huertos de arriba;
   - **lo decide el jugador**: **armar a todos** (Elaboración, regla 15: cada adulto recibe un arma; sube la fuerza, la tensión y los accidentes); el **techo suelto** (W7b: derrumbar una galería sobre quien entre; se pierde la galería); **anegar la vega** (con una acequia o compuerta; se pierde la cosecha); a quién se manda afuera (regla 11).
   **La guardia** es un oficio (ya existe en la ciudad dormida) con un ajuste de tres niveles como "¿Cuánto hacen solos?": **Pocos** (1 de cada 15 adultos, el de siempre en paz), **Lo justo** (1 de cada 8) y **Muchos** (1 de cada 4; cuesta trabajo en todo lo demás y la pantalla dice cuánto: "−20 % en el campo"). La colonia elige a los guardias por Combate, rasgos (valientes, sin hijos chicos) y voluntad; el jugador puede sacar o poner a alguien desde la ficha. La guardia practica (sube Combate, se ve en el patio), lleva lo mejor de la repisa de armas y vigila la boca de noche.

8. **El choque se resuelve solo, por lances, y se ve.** Cuando una hueste llega y no se le dio lo que pedía, el jugador elige **la postura** en una carta (la única carta de la guerra que pausa siempre): **Cerrar la boca** (todos adentro y la puerta trancada; el enemigo acampa, saquea lo de arriba —huertos de superficie, leña, el puesto del trato—, golpea la puerta y, si no la rompe en unos días o se le acaba la comida, se va con lo que se llevó), **Salir al paso** (la guardia y los que se sumen pelean en la boca o en el campo: se arriesga gente y se puede ganar algo) o **Tratar** (la última oferta de la regla 5, con la voz del trato saliendo bajo la vara). La carta dice **lo que se espera de cada una**, en palabras y con la cuenta que la sostiene ("Salir: somos 14 con armas contra unos 25; con el muro, parejo. Se esperan de 2 a 5 heridos y puede morir alguno"). Después, la simulación resuelve el choque en **lances**, uno por hora de juego mientras los dos bandos están en el frente:
   - cada bando tiene una **fuerza**: la suma, por luchador en el frente, de Combate + arma + armadura + ánimo, por un factor de **lugar** (muro con almena ×1,5; puerta trancada: no se pasa hasta romperla; galería de 1 de ancho: solo pelean los de adelante; altura; noche para quien conoce el lugar), de **magia** (regla 17) y de **trampas** (la primera vez que salta cada una quita fuerza fija al otro bando; el clan la **recuerda** y la próxima la evita o la rodea, como en Dwarf Fortress);
   - cada lance reparte **golpes** (azar del flujo "choque") entre los de adelante, pesados por la fuerza contraria: un golpe es **leve**, **grave** o **de muerte** (regla 10) según la armadura, el arma enemiga y la suerte;
   - cada bando tiene **aguante** (el ánimo del grupo: baja con sus heridos y muertos; sube con un jefe valiente, la defensa de la casa, el estandarte); cuando un aguante se rompe, ese bando **cede**: el enemigo huye dejando a sus caídos y lo que cargaba, o los nuestros se repliegan y trancan.
   Un choque dura de 2 a 8 horas de juego; nunca hay más de un choque por día con el mismo enemigo.

9. **El peso de la guerra.** Cada bando suma peso por sus muertos, heridos, días de guerra, lo perdido y el comercio cortado, y lo resta la victoria. Con peso alto el clan acepta términos peores para él; la colonia también lo siente (pensamiento "Estamos cansados de la guerra", respaldo de la Voz que baja, un bando que pide la paz). Así ninguna guerra se eterniza: en clásico, sin choques nuevos, el peso lleva a una paz blanca en 1 a 3 años.

10. **Heridas y muerte con aviso.** Sobre las heridas de hoy (`events/heridas.ts`):
    - **leve**: unos días sin trabajo pesado; **grave**: reposo y riesgo de fiebre, como hoy (aviso y desenlace con hoguera y curandero);
    - **de muerte**: el herido **cae** y vive todavía de 6 a 24 horas de juego; una carta (que pausa si el jugador lo eligió) dice quién, qué lo hirió, que puede morir y qué ayudaría (llevarlo adentro, el curandero, la hoguera); la familia va a su lado; si muere, la carta nombra la herida, quién la dio y lo que faltó. **Nadie muere en el acto en calmo ni en clásico**; en caótico, un golpe de muerte puede matar en el lance, pero la carta de la postura ya lo había dicho;
    - **secuelas** (una de cada tres graves): cojera, un ojo, una mano torpe, la cara marcada; se ven en 3D (W13), cambian oficios (el cojo no carga, el de un ojo caza mal) y a la persona (pensamientos, a veces el epíteto: "Ulda Un-Ojo");
    - los **caídos enemigos** que quedan en el campo son una decisión: curarlos y devolverlos (confianza con su clan, a veces una prenda espontánea) o dejarlos ir solos; no hay ejecuciones.
    **Los cautivos**, de los dos lados, son gente con nombre que vive vigilada: comen, trabajan si quieren, pueden escaparse o quedarse; vuelven con los términos de paz y nunca se cambian por bienes.

11. **Los que marchan: la hueste propia.** Desde el Asentamiento, con un clan en guerra, el jugador lo toca en el mapa del mundo y elige **"Marchar contra ellos"** con un objetivo: **cobrar** (lo que piden nuestros términos), **escarmentar** (saquear su tierra: botín y un agravio grave que los demás clanes ven), **liberar** (a los nuestros, cautivos o prenda) o **socorrer** (a un aliado del círculo atacado). La colonia propone quiénes van (la guardia y los que tienen armas; nunca los últimos portadores de un saber ni padres solos de niños chicos, y la carta dice por qué cada uno) y cuánta comida llevan; el jugador acepta o saca nombres. Es el **objeto caravana de la 7b** (días por celda, comida, riesgo por celda) con gente armada. Allá decide el **choque resumido** (regla 12); vuelven con lo conseguido, sus heridos, sus muertos con nombre y lo que vieron. Mientras están afuera la colonia está más débil, y el mundo lo ve (ocasión, regla 1).

12. **El choque resumido.** Lo que no pasa en la ciudad mirada (los que marchan, dos clanes entre sí, una ciudad dormida asediada, la guerra civil) se resuelve con **la misma fórmula** de fuerza y aguante, por grupos en vez de por luchadores (los clanes por sus cohortes N2 y su era; la ciudad dormida por su resumen: guardias, muros, comida), con un cálculo por día de choque. Los nuestros siguen siendo personas con nombre: los golpes se reparten entre ellos con el mismo azar. Así una guerra entera se puede seguir sin mirar, y lo que llega es una carta con lo que pasó y por qué.

13. **La guerra en el mundo.** Las guerras entre clanes de la 8c pasan a tener **huestes que se ven** en el mapa del mundo (estandarte con su número y línea de marcha), que **cortan rutas** (las celdas por donde marchan suman su peligro a las caravanas: pierden carga o gente con la causa "una hueste de los Rok"), **saquean** caravanas y aldeas (también nuestras ciudades dormidas, con su choque resumido y su noticia) y **piden ayuda** a sus aliados (carta "Los Peñahonda piden ayuda contra los Rok": mandar gente, mandar comida, o no; negarse a un aliado es un agravio). Un clan en guerra con otro tiene menos ganas contra nosotros (ya carga peso) y más ganas de comprarnos armas (vender armas a un bando es un agravio para el otro). **Peaje de guerra:** en una ruta nuestra con paso (puente o túnel), en guerra se le cierra el paso al enemigo o se cobra el doble a sus aliados (agravio leve).

14. **La guerra con las hijas.** La ruptura de la 7b (apego bajo 10 durante una estación, con un gobernador o una facción que empuja) termina en **declara su independencia**, con su razón (la causa que más pesó en el apego). Las cuatro salidas de la 7b, con su mecánica:
    - **Ceder**: vuelve a díscola con una deuda (ya existe);
    - **Negociar**: promesas con plazo (menos tributo, otro gobernador, un templo); si no se cumplen, vuelve la ruptura con el apego más bajo;
    - **Dejarla ir**: se vuelve un **clan vecino** N2 con su dialecto, su gente, su comida y su mapa; empieza con confianza según el apego que tenía y con **parientes** en la principal (los lazos de las mudanzas siguen y restan ganas de guerra). La crónica abre un capítulo ("Tolonus se fue en paz");
    - **Sofocarla**: es la **guerra civil**. Los que marchan van contra la hija, que se defiende con su resumen (choque resumido); los muertos tienen parientes en los dos lados (momento "Hermano contra hermano"). Si la principal gana, la hija vuelve **díscola** con un gobernador nuevo y un rencor que tarda generaciones en gastarse; si pierde, la hija se va como clan con un rencor grande.
    Una hija ida puede **volver** por diplomacia (confianza alta, un enemigo común, un matrimonio entre los linajes de gobierno; regla 6) o, desde el Hierro, por vasallaje tras una guerra. Las ganas de guerra de una hija díscola contra la principal se calculan como las de un clan, más el apego que le falta.

15. **Lo que queda.** Toda guerra deja, por regla: **viudas y huérfanos** con su pensamiento largo y su recuerdo; **rencores** en los dos lados (la 8a y la 8c ya los guardan) con un peso que se gasta lento; **la piedra de los caídos** (W14) con los nombres; **secuelas** que se ven toda la vida; **nombres**: la batalla se nombra en la lengua (por el lugar y lo que pasó: "la Boca Fría", "el Vado de los Siete"), los héroes ganan epíteto y los cobardes también; **prendas** que volvieron hablando otra lengua; y **ruinas** si una aldea cayó. La crónica cuenta la guerra como un capítulo con causa, choques, términos y consecuencias, y 30 años después la ficha del clan todavía dice "nos guardan rencor por la batalla del vado (año 12)".

16. **Las criaturas, solo en la costura.** Desde el 23 de diciembre hay criaturas fantásticas reales (diseño aparte, rama `criaturas-diseno`). La fase 9 no las diseña; deja tres enchufes en su contrato:
    - **Bestias que asedian o atacan**: una amenaza más que entra al mismo choque como bando `{ k: "bestia" }`, con su fuerza, su aguante, lo que busca (comer, su guarida, vengar a su cría) y **su causa y su aviso** (cimientos 16 y 18: rastro, ruido, rumor antes del golpe), por `AmenazaHook`. No hay enviado ni términos (la diplomacia es entre gente), salvo lo que decida el diseño de criaturas (ofrendas, cebo, alejarlas).
    - **Criaturas domadas en la guerra**: si el diseño trae animales de guerra o monturas, entran como luchadores (`Luchador.criatura`) por `LuchadoresHook`, con su fuerza y su riesgo (pueden huir o herir a los propios); el choque reparte golpes también entre ellas.
    - **En el mundo**: una bestia que vive en una celda suma peligro a las rutas y a las huestes que la cruzan (el peligro por celda de la 7b); una hueste puede perderse por ella (suceso raro).

17. **La magia y los dioses, solo en la costura.** Desde el 23 de diciembre la magia y los dioses son reales (diseño aparte, rama `magia-diseno`). La fase 9 no diseña la magia; deja estos enchufes:
    - **Guerra santa o pedida por un dios**: la razón de una guerra puede ser `{ k: "fe" }`, con la frase que diga el diseño de magia ("Su dios pide la piedra roja de nuestra veta"). Entra en las ganas como una parte más (regla 1, "fe") por `FeHook.ganas(clan)`, con su causa a la vista y el mismo enviado y los mismos avisos: un dios no salta el aviso.
    - **Magia en el ataque y la defensa**: el choque pide a `MagiaHook.lance(choque, bando)` modificadores de fuerza o de aguante y golpes extra, **cada uno con su causa en palabras** que la carta y el "¿Por qué?" muestran ("Su hechicera nubló la boca: −20 %"); una magia que dañe a alguien usa los mismos grados de golpe (leve, grave, de muerte) y la misma regla de aviso antes de morir. La carta de la postura incluye lo que se sabe de la magia del otro bando.
    - **La paz bendecida o rota ante un dios**: la cláusula **juramento** pone la tregua bajo un dios; romperla, además del agravio, llama a `FeHook.perjurio(bando, dios)`, cuyo efecto decide el diseño de magia (y debe decirse antes, en la carta que ofrece romperla).
    - **Lo que queda**: la batalla puede volverse rito o lugar sagrado (fase 7) por lo que decida ese diseño; la fase 9 solo anota el hecho en la crónica con su tipo.

### Con el dedo (cimiento 17)

Una guerra típica pide **de 3 a 5 decisiones**: la respuesta al enviado, la postura al llegar la hueste (una o dos veces), los términos de paz y, si se quiere, mandar a los que marchan. Lo demás lo hacen solos. Las cartas son las de siempre (título 32, texto 230, causa 120 letras, como mucho tres botones de 44 px) y todas tienen "¿Por qué?". El panel **⚔ Guerra y paz** (cargado con `import()`; en el celular como hoja inferior y en PC como columna) lista, por clan, la cara y las ganas con sus tres causas; la guerra si la hay (razón, objetivo, peso de cada lado, choques); treguas y prendas; y abajo la guardia con su ajuste de tres niveles y "Armar a todos". Avisos que pausan (si el jugador lo eligió): "afilan hachas", el enviado, la hueste a la vista y un herido de muerte. Ninguno más.

### Descubrimientos y objetos nuevos (fichas de vista 3D, cimiento 19)

Cada ficha dice qué se ve **en 3D** (modelo low-poly por código, color por vértice, silueta propia; detalle `alto` en PC y `bajo` en el celular), qué cambia y qué historia deja. El mapa del mundo sigue siendo un panel (ver "Vista 3D: modelos", Lo que no es un modelo): lo que pasa en el mundo se dibuja allí como dato nuevo de la pantalla; todo lo que llega al mapa local es 3D. Los saberes nuevos van al final de `src/content/saber.ts` y las formas al final de `src/content/formas.ts`, con `seVe` y su prueba.

**Eras 1 y 2 (se juegan hoy):**

- **W1 · Escudo y casco de verdad** (formas `escudo` y `casco`; saber nuevo **"Mano que para"**, artesanía, Piedra Viva: mimbre o cuero sobre un aro). *Vista:* el escudo y el casco que hoy solo lleva el reclutado pasan a ser **piezas** con material y grado (6g): rodela de mimbre (trenzado claro), de cuero (pardo con borde cosido) y, en la era 3, de bronce (brillo cálido); casco de cuero cocido y luego de metal. Los lleva la guardia siempre y quien se arma. *Mecánica:* defensa en el choque (baja la chance de golpe grave); se gastan y se reparan como toda herramienta; reserva de la familia **armas** con su ajuste. *Historia:* el primer escudo que paró un golpe de muerte tiene nombre ("el que salvó a Brom") y se hereda. *Momento:* "{n} para el golpe con la rodela".
- **W2 · Lanza de guerra y maza** (formas `lanza_guerra` y `maza`, del tallado y de "Punta endurecida"). *Vista:* la lanza de guerra, más larga que la de caza, con una tira del color de la colonia; la maza de piedra atada a un mango. *Mecánica:* ataque en el choque; la lanza rinde en la boca angosta (golpea desde atrás del escudo), la maza contra quien lleva casco. *Historia:* la lanza del héroe va a la piedra de los caídos o pasa al hijo.
- **W3 · La honda** (forma `honda`; saber nuevo **"Brazo largo"**, con cuerda trenzada). *Vista:* los honderos en lo alto del muro o de la ladera, la bolsa de piedras al cinto, el brazo que gira. *Mecánica:* pelean **antes** de que el enemigo llegue al frente (un lance gratis por hondero con altura); la piedra pulida rinde más; sin altura, casi nada. *Historia:* el hondero que tiró la piedra que hizo huir al jefe enemigo.
- **W4 · La puerta de la boca** (obra del Asentamiento; la propone la colonia con carta cuando hay amenaza y la boca da a la superficie). *Vista:* dos losas gruesas sobre goznes de madera y la **tranca** cruzada (puesta o quitada); al cerrarse, la boca se oscurece; golpeada, se raja en tres estados. *Mecánica:* cerrada, no se pasa hasta romperla; hace real la postura "Cerrar la boca"; corta el frío y el humo (6b-3). Pide una **segunda salida** (el planificador la propone; si no, un incendio adentro es una trampa propia). *Historia:* la puerta que aguantó tiene nombre; si cayó, la crónica lo dice.
- **W5 · El mojón del vigía** (obra sola desde "recelo", en el punto alto más cercano). *Vista:* una pila de piedras con un palo y un enano arriba con el **cuerno** al hombro; de noche, una brasa. *Mecánica:* la hueste se ve **una celda antes** (un día más de aviso) y el cuerno despierta a la guardia (se oye por distancia). *Historia:* "El cuerno que sonó solo" (suceso raro) y el vigía que se durmió.
- **W6 · La zanja de puntas** (trampa propuesta; Piedra Viva con "Punta endurecida"). *Vista:* una zanja en el camino a la boca con estacas negras de fuego asomando y ramas encima, con su cerco de palos; fantasma translúcido mientras se hace. *Mecánica:* la primera vez quita fuerza a quien llega; el clan la **recuerda** y la próxima la rodea (la trampa cambia por dónde vienen); los propios la evitan; un animal o un niño puede caer si se rompe el cerco (aviso con su causa). *Historia:* "la zanja de los Durnak".
- **W7 · El humo en la boca** (trampa propuesta, del aire de la 6b-3). *Vista:* una hoguera de hongo verde preparada en la galería de la boca; encendida, el velo de humo del cuarto (que ya existe) se llena y sale por la boca. *Mecánica:* quien entra al cuarto lleno pelea a medias y tose; si los nuestros no tienen chimenea ni segunda salida, también los ahoga (la carta lo advierte). *Historia:* el día del humo tiene nombre.
- **W7b · El techo suelto** (decisión del jugador). *Vista:* puntales de madera marcados con cuerda roja en una galería; al soltarse, el derrumbe (la escena de los sucesos) y la galería llena de piedra. *Mecánica:* un golpe fuerte una sola vez; la galería se pierde y hay que volver a cavar; nunca junto al agua ni sobre lo que el jugador marcó (13b). *Historia:* "bajo el techo suelto quedaron siete".
- **W8 · El patio de armas** (cuarto deducido por lo que tiene, cimiento 13d). *Vista:* un poste de golpes forrado de cuero y un muñeco de paja con escudo; la guardia practicando en pareja con palos (poses de golpe y de parar). *Mecánica:* practicar sube Combate (más rápido con un maestro: el saber vive en las personas) y cuesta horas de trabajo; sin patio, practican en cualquier pasillo y más lento. *Historia:* el maestro de armas con epíteto.
- **W9 · El estandarte** (obra sola al primer peligro; usa el color propio de la 6g, y sin tinte, una piel con la marca de la colonia). *Vista:* un palo con la tela del color de la colonia y su signo en su alfabeto, sobre la puerta o el muro; lo lleva quien guía a los que marchan; en el mapa del mundo, la marca de nuestra hueste lleva ese color. *Mecánica:* suma aguante a quienes lo ven; perderlo en un choque baja el ánimo de todos, y el clan que lo tomó lo guarda (recuperarlo puede ser un objetivo). *Historia:* el estandarte perdido y vuelto.
- **W10 · El campamento enemigo** (al acampar una hueste en el mapa local). *Vista:* tiendas con el color de su cultura (otra forma que las de los forasteros: más bajas y apiñadas), su estandarte, fogatas y el jefe con su tocado; los suyos van y vienen; de noche las fogatas se ven desde la ladera. Se dibujan hasta 40 enemigos; el resto es "y 30 más en el campamento" en su tarjeta. *Mecánica:* la tarjeta dice quiénes son, cuántos, qué piden, cuánta comida les queda ("aguantan unos 4 días") y la razón. *Historia:* queda la marca "donde acamparon los Rok".
- **W11 · La vara del enviado**. *Vista:* un forastero solo, sin armas, con una vara alta con cintas, que camina a la piedra del trato; los nuestros no lo tocan. *Mecánica:* trae la razón y lo que quieren (regla 2); matar o retener a un enviado es el peor agravio (todos los clanes lo saben y suben sus ganas). *Historia:* el enviado que se quedó a vivir.
- **W12 · La prenda de paz**. *Vista:* el joven de otro pueblo, con ropa de otro tinte que año a año se va pareciendo a la nuestra (ropa de la 6g); el nuestro allá no se ve en el mapa local (está en su ficha y como un punto en la tierra del clan en el mapa del mundo). *Mecánica:* regla 6. *Historia:* "La prenda que no quiso volver" (suceso raro), las parejas, la lengua prestada.
- **W13 · Caídos y secuelas**. *Vista:* el caído en el suelo con la venda roja y alguien de rodillas a su lado; el cojo con muleta (paso distinto), el de un ojo con parche, la mano envuelta, la cicatriz (una franja más clara en la cara). *Mecánica:* regla 10. *Historia:* epítetos y pensamientos largos.
- **W14 · La piedra de los caídos** (obra sola después del primer muerto en guerra, junto a las tumbas). *Vista:* una piedra alta con una muesca por muerto, y sus nombres grabados cuando hay runas (era 3); los parientes se paran ahí en los aniversarios. *Mecánica:* alivia la pena de las viudas que la visitan; el día de la batalla se vuelve una fecha que se recuerda (fase 7, ritos). *Historia:* los nombres quedan aunque ya nadie recuerde la guerra; una piedra así en una ruina (8b) cuenta una guerra antigua.
- **W15 · Los cautivos**. *Vista:* enanos de otro tinte con un cordón en la muñeca, que comen y duermen en un rincón apartado con un guardia cerca. *Mecánica:* regla 10. *Historia:* el cautivo que se volvió amigo.

**Eras siguientes (la mecánica entra con su era en la fase 10; la ficha queda aquí para que el contrato la prevea):**

- **W16 · El carro de guerra** (Bronce, de la rueda de rayos B14). *Vista:* el carro ligero con un escudo de cuero al frente y dos enanos (uno guía, otro lanza), tirado por su animal. *Mecánica:* en campo abierto (no en galerías) suma mucha fuerza al primer lance y deja a los que marchan llegar en la mitad de días; se rompe en terreno malo; en la ciudad no sirve. *Historia:* el carro que volvió solo.
- **W17 · La hoja de filo duro** (Hierro, "Agua que endurece" H3). *Vista:* la hoja con el borde claro (ficha H3), en la vaina al costado de la guardia. *Mecánica:* ataque alto y poco desgaste; el saber es **secreto** de pocos: si mueren, las hojas quedan y nadie las rehace (cimiento 14); un clan puede **pedir** una hoja con nombre (como el artefacto pedido de Dwarf Fortress), y negarla es un agravio. *Historia:* la genealogía de cada hoja.
- **W18 · Muro con almenas y torre** (Hierro). *Vista:* muro de mampuesto con dientes y una torre cuadrada en la boca. *Mecánica:* el ×1,5 del lugar y altura para los honderos; el planificador los propone en la boca más usada. *Historia:* la torre con nombre.
- **W19 · El polvo que truena** (Pólvora, era 6; saber nuevo **"Polvo que truena"**: salitre de las cuevas de murciélagos, carbón y azufre). *Vista:* barriles chicos marcados en un cuarto apartado y sin fuego; la **carga** en un agujero de la roca que abre una galería de golpe con una nube; después, la bombarda en la torre. *Mecánica:* primero sirve para **cavar** (abre roca dura de un golpe, con peligro de derrumbe que se avisa); después, para la guerra: rompe puertas y muros, y los muros altos dejan de bastar (la defensa pasa a muros gruesos y bajos); el cuarto de la pólvora puede volar (aviso por humedad o fuego cerca). *Historia:* el primero que la probó y lo que perdió.

### Ficha 9d · La guerra en el mapa del mundo (cimiento 19, 23 de diciembre de 2026, antes del código del tramo)

El mapa del mundo sigue siendo un panel en 2D (recomendación del diseño: la vista 3D es de la colonia). Lo nuevo se lee por **forma, color y cifra**, sin depender solo del color:

- **La hueste de una guerra entre clanes:** estandarte rojo oscuro con borde claro y su número (cuántos marchan), sobre la celda donde va ese día, con una línea punteada hasta a donde va (al clan que ataca o, de vuelta, a su casa). Se ve solo si se sabe de esa guerra (un rumor) o si pasa a 4 celdas de la colonia o a 3 de una ciudad nuestra; si no, la guerra existe igual pero no se dibuja.
- **Los nuestros que marchan:** el mismo estandarte en dorado (el color de la colonia) con borde oscuro y su número, y la línea a su destino o de vuelta.
- **Ruta cortada:** una ✕ roja sobre un camino nuestro, en la primera celda por donde marcha una hueste.
- **Lista "La guerra afuera"** en el panel, debajo de "Se dice que…": ⚔ los nuestros ("Tórvalo, Mirta y Erza: marchan hacia los Somom · vuelven en 13 días"), ⚑ cada hueste ("Hueste de los Kris (unos 27) marcha contra los Tigóra"), ✕ cada corte con su causa ("Cortada: por ahí marcha la hueste de los Kris"); y, si hay un camino nuestro hecho, la línea del peaje con su botón (⚖ Cobrar peaje de guerra / Dejar pasar sin peaje, 44 px de alto) y su causa en una línea.
- **Ficha de un clan en guerra con nosotros:** "⚔ Marchar contra ellos" con tres botones de 44 px o más (⚖ Cobrar, 🔥 Escarmentar, ⛓ Liberar, cada uno con su lema); grises con la causa en una línea cuando no se puede ("Somos pocos: si marchan, la colonia queda sin manos.", "Ya hay gente nuestra marchando.", "Falta comida para el camino…").
- **Cartas:** "Marchar contra los X" (Sí/No: quiénes irían, quiénes no y por qué, la comida y los días; en la causa, la cuenta de fuerzas y lo que se espera), "Herido de muerte allá" (nombres, de qué, cuántas horas), "Volvieron de los X" (cómo terminó, lo que trajeron, muertos con nombre, heridos, a quiénes les queda la marca), "Los X piden ayuda" (No / comida / gente, con la causa "son del círculo") y la noticia "Asedian <ciudad>" con el mensajero.
- **Crónica:** familia "campana:" (marcha, choque, vuelta, mundo, rodeo, peaje, ayuda, ayuda_negada).
- **Qué cuesta:** cada hueste y marcha es una cuenta por día; la vista se arma solo cuando se pide el mapa del mundo. Capturas de verificación (Pixel 7 y 384 px) con `?demo=campana` → `demoCampana()`.

### Sucesos raros de guerra (6d)

Con el motor de los sucesos raros (detonante real × lugar × persona × objeto × desenlace, señal antes del daño, "¿Por qué?" sin cláusulas falsas), en un catálogo nuevo, `src/content/rarezas3.ts`, para no chocar con los otros:

| Suceso | Rareza | Detonante (del estado real) | Desenlace |
| --- | --- | --- | --- |
| **El que volvió** | Poco común | Un guardia que huyó de un choque y sigue vivo afuera | Vuelve meses después, flaco: recibirlo (pena y rencor de las viudas) o cerrarle la puerta |
| **La hueste en la nieve** | Raro | Una hueste que marcha en invierno por montaña o tundra | Pierde gente, llega con la mitad o no llega; su clan pierde ganas por un año |
| **El cuerno que sonó solo** | Poco común | Vigía con estrés alto o noche de viento | Falsa alarma, todos a la boca; la segunda vez nadie le cree |
| **La prenda que no quiso volver** | Raro | Prenda de paz con pareja o amigos aquí cuando vence el plazo | Pide quedarse; su clan lo toma como agravio leve o como lazo |
| **El que abre la puerta** | Muy raro | Alguien con un agravio propio grande (el pleito perdido, el hijo muerto) y una hueste a la vista | Antes se ven su ánimo, su rencor y sus visitas a la puerta; si nadie lo nota, abre la tranca de noche |
| **El forastero que pregunta mucho** | Raro | Un migrante o visitante de un clan con ganas altas | Es un espía: lo que vio sube la codicia de su clan; una voz del trato hábil lo nota |
| **La batalla que ganaron los dos** | Raro | Un choque que termina parejo | Cada crónica la cuenta como suya; el rencor crece igual |
| **Los dos hermanos** | Raro | Guerra civil con parientes en los dos bandos | Se encuentran en el choque: uno perdona al otro, o no |
| **El jefe que huyó primero** | Poco común | Jefe enemigo cobarde (rasgo) y aguante bajo | Su hueste se deshace y su clan cambia de jefe (8d) |
| **El caído que curamos** | Poco común | Un enemigo caído curado y devuelto | Vuelve años después con un regalo, o guiando a otra hueste |
| **La hoja que pidieron** | Raro (Hierro) | Una hoja de filo duro con nombre que un clan vio | La piden como término de paz |
| **El estandarte en la ruina** | Raro | Una ruina de la 8b con una guerra antigua | Aparece el estandarte de un pueblo que ya no existe; un clan pariente lo reclama |

### La dificultad

| | Calmo | Clásico | Caótico |
| --- | --- | --- | --- |
| Ganas de guerra | Suben a la mitad; la codicia casi no cuenta | Como en las reglas | Codicia y ocasión pesan el doble |
| Aviso mínimo hasta el primer golpe | 15 días | 10 días | 6 días (el clan mudo, sin enviado) |
| Muerte | Nadie muere por guerra: el golpe de muerte deja secuela | Solo por herida de muerte, con 6 a 24 horas de aviso | Puede morir en el lance, dicho antes en la carta |
| Guerras entre clanes | La mitad | Como hoy (8c) | Más y más largas |
| Peso de la guerra | Sube rápido: paces pronto | Normal | Sube lento: guerras largas |
| Hijas | La ruptura pide dos estaciones | Una | Una, y la hija puede atacar primero |

### Lo que cuesta (cimiento 7)

- **En paz** (casi siempre): las ganas de unos 10 clanes y de las hijas, una vez por día (unas sumas por clan: menos de 0,005 ms por tick de media); la guardia y la defensa entran al planificador de la 6a, que ya corre por barrios una vez por día.
- **En guerra en el mundo:** cada hueste avanza una celda por día (pocas a la vez) y el choque resumido es un cálculo por día de choque.
- **En un choque en la ciudad mirada:** un lance por hora de juego (cada 50 ticks) sobre los luchadores del frente (hasta 60 nuestros y 40 enemigos dibujados), en O(n) con enteros y sin caminos por luchador. Los enemigos son **forasteros hostiles** (agentes livianos como los visitantes: sin necesidades, con un solo campo de marcha por grupo desde el borde hasta el frente, calculado una vez); los nuestros van al frente con el tablero de trabajos de siempre. Meta: el tick con lance cumple el máximo de 8 ms con 500 N0 + 10 000 N1, y la media del día del choque sigue en 0,5 ms o menos.
- **En 3D:** las fichas suman unas 12 piezas al modelo `colono` y unos 10 modelos chicos de objeto, todo instanciado; 40 enemigos son 40 colonos más, dentro de lo medido para 500.
- **Guardado:** bloques chicos en JSON compacto (tabla de tramos); los hechos de guerra viejos se funden en cuentas por año, como la crónica.

### Las pruebas que la validan (medidas con semillas)

Deterministas con `sim.stream`; las lentas, repartidas en partes (`testing/reparto.ts`).

1. **Causa:** en 20 partidas de 100 años (clásico, estrategia de las pruebas con mundo), al menos una guerra nace de un agravio o una codicia que la crónica cuenta; **toda** declaración tiene su razón, y esa razón se vuelve a evaluar como verdadera contra el estado del día en que se dijo.
2. **Consecuencias que duran:** en esas partidas, 30 años después de cada guerra con muertos, la crónica tiene sus viudas, su piedra de los caídos o su rencor, y la ficha del clan sigue nombrando el rencor (condición de la fase).
3. **Aviso:** en 50 semillas, ningún choque en la ciudad mirada ocurre sin "afilan hachas" al menos 10 días antes y sin enviado (6 en caótico; el clan mudo, con sus 3 días de la 8c).
4. **Muerte con aviso:** en calmo, ninguna muerte por guerra en 20 partidas; en clásico, toda muerte por guerra la precede una carta de herida de muerte al menos 6 horas de juego antes.
5. **No frustrar:** con una estrategia scriptada que responde a los avisos (paga si la fuerza no alcanza, cierra la boca si no puede pagar), ninguna colonia de 20 semillas pierde más del 30 % de su gente en una guerra, y todas siguen vivas al final.
6. **Poco toque:** la media de cartas con decisión por guerra es de 5 o menos, y la de cartas que pausan, de 3 o menos.
7. **La defensa no gana sola:** la misma trampa rinde menos la segunda vez contra el mismo clan (la recuerda), medido en la fuerza que quita.
8. **Hijas:** en 6 semillas con una hija forzada a la ruptura, cada salida (ceder, negociar, dejar ir, sofocar) da su estado esperado, y dejar ir crea un clan con dialecto y parientes.
9. **Determinismo y guardado:** guardar a mitad de un choque y seguir da el mismo `stateHash` que no guardar; una partida vieja sin los bloques nuevos carga y empieza en paz.
10. **Costo:** prueba de costo con un choque de 60 contra 40 en una colonia de 500 N0 + 10 000 N1 (umbral holgado en `npm test`, estricto con `PERF=1`).
11. **Se ve:** cada saber nuevo pasa la prueba de `seVe`; cada estado nuevo de 3D tiene su muestra en `tres/modelos/inventario.ts` y `modelos.test.ts` la exige.

### Tramos paralelos y sus contratos

Como en la fase 8: primero un **tramo 0** chico que escribe solo el contrato (tipos y funciones puras) y se une a main; después, los tramos 9a a 9g van a la vez, cada uno en su rama y en sus archivos, y tocan los archivos compartidos solo con agregados al final.

**Tramo 0 · El contrato** (`src/core/guerra/api.ts` y `src/core/guerra/formula.ts`; sin estado ni sistema; con la prueba de la fórmula):

- `BandoId` = `{ k: "colonia"; ciudad: number } | { k: "clan"; clan: number } | { k: "hija"; ciudad: number } | { k: "bestia"; id: number }` (la bestia la llena el diseño de criaturas).
- `Razon` = `{ k: "agravio" | "codicia" | "rencor" | "venganza" | "ruptura" | "aliado" | "fe" | "bestia"; frase: string; t: number; peso: number }`.
- `Objetivo` = `"cobrar" | "escarmentar" | "tomar" | "liberar" | "tributo" | "someter" | "socorrer" | "comer" | "guarida"`.
- `Clausula` = `{ k: "tregua" | "devolver" | "pagar" | "tributo" | "prenda" | "dejar" | "juramento" | "vasallaje" | "matrimonio"; … }`, cada una con su línea en palabras.
- `Luchador` = `{ agente: number; persona: number; combate: number; arma: number; armadura: number; animo: number; criatura?: number; causa: string }` (la `causa` dice de dónde sale su fuerza) y `GrupoResumido` = `{ n: number; fuerza: number; aguante: number; nombrados: Luchador[] }`.
- `Lugar` = `{ muro: 0 | 1 | 2; puerta: number /* aguante; 0 sin puerta */; ancho: number; altura: boolean; noche: boolean; trampas: TrampaEnFrente[] }`.
- `ChoqueEntrada` = `{ guerra: number; atacante: BandoId; defensor: BandoId; nuestros: Luchador[] | GrupoResumido; ellos: Luchador[] | GrupoResumido; lugar: Lugar; postura: "cerrar" | "salir" | "tratar" }`.
- `Golpe` = `{ lance: number; a: number; grado: "leve" | "grave" | "muerte"; de: string }` y `ChoqueResultado` = `{ golpes: Golpe[]; cede: "nosotros" | "ellos" | null; lances: number; botin: …; causas: string[] }`.
- `Modificador` = `{ bando: 0 | 1; fuerzaPct: number; aguante: number; golpes: Golpe[]; causa: string }` (lo devuelven la magia y las criaturas; nunca sin causa).
- Funciones **puras** en enteros: `fuerzaGrupo(l, lugar, mods)`, `lance(rng, a, b, lugar, mods)` y `aguante(…)`; las usan 9b (choque en la ciudad) y 9d (choque resumido), así los dos cálculos no se separan.
- `GuerraView` (para la pantalla, `Snapshot.guerra?`): por clan, ganas, tramo y tres causas; guerras abiertas; postura pedida; guardia.
- Ganchos: `ArmasHook { fuerza(agente): { arma; armadura; causa } }` (lo da 9c); `LuchadoresHook { extra(ciudad): Luchador[] }` (criaturas domadas); `AmenazaHook { pendientes(): AmenazaBestia[] }` (bestia que viene, con causa y aviso; criaturas); `MagiaHook { lance(entrada, bando): Modificador[]; conocida(bando): string[] }` y `FeHook { ganas(clan): { p: number; frase: string } | null; perjurio(bando, dios): string }` (magia y dioses); `CampanaHook { enviar(…); enCamino(): … }` (lo da 9d). Cada gancho es opcional: sin él, el choque y las ganas funcionan igual.

| Tramo | Qué | Archivos propios | Bloque y flujo | Lee | Da | Listo cuando |
| --- | --- | --- | --- | --- | --- | --- |
| **9a. Relaciones: ganas, enviado, guerra y paz** | Reglas 1 a 6, 9 y 15 (salvo la piedra): ganas por clan con causas, tramos y cartas; el enviado y la razón; el estado de guerra y su objetivo; términos, tregua, tributo, prenda de paz, matrimonio, juramento, la paz que se compra; peso de la guerra; lo que queda en la crónica | `src/core/guerra/index.ts`, `guerra/ganas.ts`, `guerra/paz.ts`, `src/content/guerra.ts` | **"guerra"** (JSON, FORMAT 1), flujo **"guerra"**, sistema diario con desfase propio | comercio (agravios, confianza, cuenta, dependencia), exterior (huestes, rencores), historia (figuras), ciudades (apego), `FeHook` | `guerraOf(sim)`: `ganas(c)`, `enGuerra(c)`, `abrir`, `cerrar`, `registrarChoque(res)`; en la 8c, la salida "No darles nada" pasa a llamar al choque | Pruebas 1, 2, 3 y 6; guardar y seguir |
| **9b. La defensa y el choque en la ciudad** | Reglas 7, 8 y 10: guardia con su ajuste; obras de defensa en el planificador (tranca, muro en bocas, puerta, vigía, zanja, humo, techo suelto, patio de armas, estandarte, piedra de los caídos); postura; lances; forasteros hostiles; herida de muerte, secuelas, caídos enemigos y cautivos | `src/core/defensa/index.ts`, `defensa/choque.ts`, `defensa/hostiles.ts`, `src/content/defensa.ts`; agregados al final en `events/heridas.ts` (grado "muerte" y secuelas) y en `systems/obras.ts` (necesidades de defensa) | **"defensa"** (JSON, FORMAT 1), flujo **"choque"** | `formula.ts`, `ArmasHook`, `LuchadoresHook`, `AmenazaHook`, `MagiaHook`, aire (humo por cuarto), agua (anegar) | `defensaOf(sim)`: `fuerzaVista()` (para las ganas), `choque(entrada)`; objetos nuevos (`OBJ_*` al final de `vista.ts`) | Pruebas 4, 5, 7 y 10 |
| **9c. Armas y armaduras** | W1, W2, W3 y W17: formas `escudo`, `casco`, `lanza_guerra`, `maza`, `honda` (y las de eras siguientes como datos sin abrir); familia de reserva **armas**; "Armar a todos" con su tensión; saberes "Mano que para" y "Brazo largo" ("Polvo que truena" como dato de la era 6); casco y escudo reales en `A_GEAR` | Al final de `src/content/formas.ts` y de `src/content/saber.ts`; `src/core/elaboracion/armas.ts` | En el bloque **"elaboracion"** (formas nuevas: no cambia su FORMAT); "armar a todos" con la orden `{type:"armar"}`, guardada en "defensa" | `api.ts` | `ArmasHook` | Cada forma con grado y desgaste; `seVe`; la guardia lleva lo mejor de la repisa |
| **9d. La guerra en el mundo** | Reglas 11 a 13: huestes visibles de las guerras entre clanes, rutas cortadas y caravanas saqueadas, ciudades dormidas asediadas, pedidos de ayuda del círculo, peaje de guerra; **los que marchan** (sobre `Viaje` de `comercio/caravana.ts` y `ciudades/caravanas.ts`, con un tipo nuevo al final); choque resumido | `src/core/campana/index.ts`, `campana/resumido.ts`, `src/content/campana.ts`; dibujo al final de `client/world-ui.ts` | **"campana"** (JSON, FORMAT 1), flujo **"campana"** | `formula.ts`, exterior (guerras entre clanes), 9a (`enGuerra`), peligro por celda de las bestias | `CampanaHook` (`enviar`, `enCamino`, `asedioDormida`) | Una hueste propia va, choca y vuelve con nombres; una ruta se corta con su causa; prueba de costo |
| **9e. Las hijas** | Regla 14: independencia con su razón, negociar con plazo, dejar ir (la hija se vuelve clan N2 con dialecto, gente, mapa y parientes), sofocar (guerra civil por `CampanaHook`), volver por diplomacia o vasallaje | `src/core/ciudades/independencia.ts`; textos al final de `src/content/ciudades.ts`; `world.sumarClan` (función nueva al final de `world/index.ts`) | **"independencia"** (JSON, FORMAT 1), flujo **"independencia"** (el bloque "ciudades" no cambia de FORMAT) | apego (7b), world, 9a, 9d | `hijaComoBando(ciudad)` para 9a | Prueba 8 |
| **9f. Vista 3D y pantalla** | W1 a W15 en 3D (W16 a W19 como muestras de galería); el panel ⚔ Guerra y paz; las cartas (enviado, postura, términos, herida de muerte); "¿Por qué?" de las ganas; el mapa del mundo con huestes, rutas cortadas y la prenda allá | `src/tres/modelos/guerra.ts` (registrado al final de `modelos.ts` y de `inventario.ts`); partes nuevas al final de `tres/modelos/colono.ts` (escudo y casco por material, honda, muleta, parche, cordón); `src/client/guerra-ui.ts` (con `import()` desde `paneles.ts`) | Ninguno | `GuerraView` (agregado al final de `Snapshot` en `protocol.ts`), los `OBJ_*` de 9b | — | Captura Playwright (PC, Pixel 7 y 384 px) de cada ficha; bundle bajo 260 KB; toques de 44 px o más |
| **9g. Sucesos raros y crónica de guerra** | La tabla de sucesos raros de guerra; los nombres de batalla en la lengua; epítetos de héroes y cobardes; el capítulo de la guerra en la crónica; el momento "Hermano contra hermano" | `src/content/rarezas3.ts`; detonantes al final de `events/rarezas/`; tipos de hecho al final de `cronica/api.ts` (`HechoTipo.Guerra*`) | En **"rarezas"** (catálogo nuevo; no cambia su FORMAT) | lo que publican 9a, 9b, 9d y 9e por el contrato (`registrarChoque`, `GuerraView`) | — | Prueba de la huella con guerra; ningún "¿Por qué?" falso |

**Orden y choques.** El tramo 0 primero (un día); después 9a, 9b, 9c, 9d y 9f en paralelo; 9e y 9g pueden empezar a la vez con el contrato y esperan a 9a y 9d para su prueba final. Archivos compartidos, con cambios chicos y al final: `systems/index.ts` (instalar `guerra`, `defensa`, `campana` e `independencia`, en ese orden, después de `exterior`), `protocol.ts` (`Snapshot.guerra`), `worker.ts` (la vista), `main.ts` y `paneles.ts` (el panel), `content/saber.ts` y `content/formas.ts`, `world-ui.ts`, `vista.ts` (`OBJ_*` nuevos), `events/heridas.ts`. La 8c cambia en un solo punto (la llegada sin pago llama al choque): lo hace 9a y lo prueba 9b. Las ramas de criaturas y de magia enchufan sus ganchos sin tocar los archivos de la fase 9.

### Ganchos con otros sistemas

- **Comercio (7c):** agravios de guerra nuevos (enviado dañado, tregua rota, saqueo, prenda dañada); sin comercio en guerra; vender armas a un bando; peaje de guerra; la paz que se compra usa la propuesta del trato.
- **Exterior (8c):** la hueste de la 8c es el primer choque; las guerras entre clanes tienen huestes visibles (9d).
- **Historia (8a, 8d):** rencores viejos en las ganas; el jefe del clan pesa; una piedra de los caídos en una ruina cuenta una guerra antigua.
- **Sociedad (7):** el peso de la guerra baja el respaldo de la Voz; un bando de paz y uno de guerra; pagar tributo pesa; "Hierro para cualquiera" decide quién lleva hoja.
- **Ciudades (7b):** hijas como bando, socorro con guardias, ciudades dormidas asediadas.
- **Saber (5) y elaboración (6g):** armas con material, grado y autor; saberes de guerra con portador; la hoja de filo duro secreta; la pólvora que cava.
- **Construcción (6a):** la defensa como necesidades del planificador, con fantasma y veto.
- **Aire y agua (6b):** humo en la boca, anegar la vega, la puerta que corta el frío.
- **Criaturas, magia y dioses (diseños aparte):** `AmenazaHook`, `LuchadoresHook`, `MagiaHook` y `FeHook` (reglas 16 y 17).

### Lo que todavía no entra

Tomar la ciudad de un clan para hacerla nuestra (el vasallaje sí entra; la conquista va con la fase 10 si David la quiere, ver las preguntas), las guerras entre bandos dentro de una misma ciudad (la 7 ya tiene revueltas), la logística fina (raciones por día de la hueste propia: va con la comida que lleva y vuelve si se acaba) y el asedio con máquinas (ariete y torre, con la era 4 en la fase 10).

## Orden de implementación por fases

El orden propuesto parte de lo que el repositorio ya tiene (colonia bajo tierra, piedra, huertos de hongos y guardado automático) y deja la Era de la Piedra Viva jugable y profunda antes de sumar eras. Cada fase termina con algo jugable y con una condición para darla por cerrada.

### Estado y orden de lo que sigue (19 de diciembre de 2026)

Leyenda: ✅ cerrada · ◐ en curso o hecha en parte · ○ por hacer. Las condiciones marcadas *(review)* las propuso el review del 19 de diciembre de 2026 para que toda fase tenga una condición que se pueda medir; la fase que las programe puede ajustarlas en su decisión.

| Fase | Estado | Depende de | Condición medible (si la de la lista no lo es) |
| --- | --- | --- | --- |
| 1 a 5 | ✅ (18 dic) | — | — |
| 6 | ✅ (19 dic, completa) | 5 | — |
| 6a | ✅ tramo 1 | 6 | — |
| 6a-2 | ✅ cuartos, Mover, Así no, deseos; ✅ talleres y calidad (tramo 2, primera parte); ○ despensa y comedor cavados, leña, tumbas, paso ancho, reparar, lente de cuartos (tramo 2, segunda parte) | La segunda parte va con la 6g tramo 1 o después: reparar usa el desgaste y la despensa pide las vasijas de la 6g | La de la lista, más: la colonia cava sola una despensa y una tumba apartada con su causa, y lo roto se repara antes de 3 días |
| 6b | ✅ primera y segunda parte | 6 | — |
| 6b-3 | ✅ humo y chimenea, viento, cisterna, desagüe, acequias entre niveles | 6g tramo 1 (hornos y fosa suman humo); antes de la 10 | La de "Agua" (En qué fase entra) |
| 6c | ✅ tramos 1 y 2 (caminos por páginas, sin picos); falta medir en el teléfono (REV6C-04) | 6 | — |
| 6c-3 | ◐ tajada 1 (guardado v6 por partes); faltan bloques que duermen, marco y ventana, generador por bloque, mosaicos, guardado v6, "el fondo se abre al bajar", "tomar tierra" | 6c-2; antes de que el mapa pase de 128 × 128 × 10 y de que la 7b tenga más de dos ciudades | La de la 6c en la lista |
| 6d | ✅ tramo 1; ○ catálogo restante, prueba de las 100 semillas, rumores del lugar, página de rarezas | 6; las piezas de cada sistema van con él | La de la lista |
| 6e | ✅ (con deuda de vista 4 + 4) | 6 | — |
| 6f | ✅ tramo 1; ○ tramo 2 (superficie, remedios, cepas, restos del tramo 1), ○ tramo 3 (con la 6d) | 6b; el tramo 3, la 6d | La de la lista |
| 6g | ◐ tramo 1 (unido: herramientas y recipientes con material, grado y desgaste; quedan sus pendientes); ○ tramo 2 | 6e, 6a tramo 2 primera parte | La de la lista |
| 7 | ◐ tramo 1 | 6, 6a; la ronda del agua, 6b | *(review)* En 20 semillas × 100 años (en GitHub Actions), al menos la mitad tiene un cisma, una disputa de sucesión o una revuelta con su causa en la crónica y un "¿Por qué?" sin cláusulas falsas; el jugador toca la sociedad como mucho una vez por día de juego de media; el costo cumple la meta |
| 7b | ◐ tramo 1 | 6, 6a; 6c-3 antes de agrandar el mapa | La de la lista |
| 7c | ✅ tramo 0; ✅ tramo 1 (19 de diciembre de 2026); ○ tramo 2 (después de la 7b tramo 2) | 6g, 7b | La de la lista y las de cada tramo en "Comercio" |
| 8 | ◐ 8a historia previa (22 dic, rama `fase8-historia`); 8c mundo exterior y director (22 dic, rama `fase8-mundo`: rumores, huestes con aviso, refugiados, pedidos, dificultad; ver "Fase 8: mundo exterior y director"); ○ 8b y 8d (ver "Historia previa y mundo exterior (fase 8)") | 4, 6, 6d; 7b para las ciudades viejas del pueblo | *(review)* En 20 mundos, el parecido medio de sus historias previas es ≤ 0,25; en una partida de 30 años al menos una ruina, objeto o rencor del pasado aparece en la crónica de la colonia; generar la historia tarda menos de un minuto en el teléfono |
| 8e | ○ diseño hecho (23 dic, rama `criaturas-diseno`: "Criaturas fantásticas", tramos C0 a C6) | 8 (8a, 8b, 8c), 6g; en paralelo con la 9 | Las pruebas 1 a 8 de "Criaturas fantásticas": ningún daño de criatura sin dos señales antes, la estrategia que responde no pierde ninguna colonia por criaturas, la leyenda llega a la crónica en la mitad de 20 partidas de 30 años, y el costo cumple la meta |
| 9 | ○ diseñada el 23 de diciembre de 2026 (rama `fase9-diseno`; ver "Fase 9: guerra y diplomacia": tramo 0 de contrato y tramos 9a a 9g en paralelo) | 7, 7b, 7c, 6g tramo 2 (armas), 8c | *(review)* En 20 partidas de 100 años, al menos una guerra nace de un agravio o una codicia que la crónica cuenta, y 30 años después siguen sus viudas, rencores o ruinas en la crónica y en la relación con ese pueblo |
| MD (magia y dioses) | ○ (diseño del 23 dic, "Magia y dioses") | 7 tramo 2, 5, 6g; 8a y 8b para los dioses olvidados; criaturas para la Mezcla y el Mudado | T3, T4 y T5 de "Magia y dioses": ningún castigo sin aviso, la magia no saca a la comida de la banda de ECON-01, y en 20 semillas × 100 años despierta un dios en 10 a 18 |
| 10 | ○ | 6b-3, 6c-3, 6g, 7, 7b, 7c | *(review)* En 20 semillas de 300 años con la estrategia de las pruebas, al menos una llega a la Pólvora y menos de la mitad pasa del Hierro; cada saber nuevo pasa la prueba de `seVe`; lo nuevo de cada era suma menos de 0,02 ms por tick |
| 11 | ○ | 10 | *(review)* La última era se alcanza en alguna semilla larga de las pruebas y en menos de 1 de cada 10; la electricidad no corta al azar |

**Orden propuesto de lo que sigue:** terminar lo que está en curso (los pendientes de la 6g tramo 1, 7 tramo 1, 7b tramo 1); luego, en paralelo, 7c tramo 1 y la segunda parte del tramo 2 de la 6a (las dos esperan a la 6g), 6f tramo 2, 6d tramo 2 y 6b-3; después 6c-3 (antes de agrandar el mapa o de la tercera ciudad), 6g tramo 2 y 7c tramo 2 con el tramo 2 de la 7b; al final 8, 9, 10 y 11.


1. ✅ **Cimientos de la simulación.** Generador de azar con semilla y flujos separados, reloj de simulación en un Web Worker, guardado versionado en IndexedDB, registro de eventos y prueba automática de determinismo. *Lista cuando:* la misma semilla da la misma colonia después de 10 años simulados.
2. ✅ **Enanos como personas.** Rasgos, valores, gustos, habilidades que suben con la práctica, necesidades, estrés, recuerdos cortos y relaciones básicas; la interfaz de RimWorld en el celular: panel de ánimo con sus motivos, prioridades de trabajo, órdenes directas, reclutar y cartas de evento. *Lista cuando:* dos colonias con distinta semilla “se sienten” distintas por sus habitantes.
3. ✅ **Era de la Piedra Viva completa.** Caza, recolección, fuego, piedra tallada, nacimientos y muertes, generaciones, tradición oral y espíritus, y las primeras 40 plantillas de eventos (personales, naturales, del subsuelo y el arrebato creador). *Lista cuando:* una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden.
4. ✅ **Mundo generado.** Mapa por capas, biomas, geología y cavernas; otros clanes como poblaciones resumidas; migrantes y visitantes. *Lista cuando:* la ubicación elegida cambia de verdad qué se puede hacer.
5. ✅ **Conocimiento y primera transición.** Descubrimientos como datos, portadores, pérdida del saber, líneas de indagación, los cinco medidores y la transición a la Era del Asentamiento con su crisis. *Lista cuando:* se puede pasar de era, y también fallar y retroceder.
6. ✅ **Crónica y textos.** Registro consultable, biografías, mitos y nombres con gramáticas, idioma generado por cultura. *Lista cuando:* el jugador puede leer la historia de su colonia como un relato.
   - ✅ **6a. Se acomodan solos** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Construcción: lo hacen ellos, decides tú"). La próxima fase después de cerrar la 6; puede ir en paralelo con la 6b. Tramo 1: jergones y nichos para dormir cavados solos, reparto diario de camas por familia, fantasma, "por qué" y Quitar / No aquí, ajuste de autonomía en tres niveles y una primera carta de propuesta (el rincón de tallado). Se cierra con el tramo 1 (decisión "Cierre de la fase 6a", 2026-12-18); las habitaciones deducidas y el tramo 2 pasan a la 6a-2. *Lista cuando:* sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo, ninguna obra sola pisa lo marcado ni corta un camino, ninguna causa de obra es falsa y el costo cumple la meta en el teléfono.
   - ◐ **6a-2. Cuartos y obras de la colonia** (separada de la 6a el 18 de diciembre de 2026, decisión "Cierre de la fase 6a"). *Hecho:* cuartos deducidos, Mover, Así no, deseos y la primera parte del tramo 2 (talleres deducidos y calidad en cuatro tramos). *Falta* la segunda parte del tramo 2, que va con la 6g tramo 1 o después (ver la tabla de arriba). Habitaciones deducidas de lo que tienen (dormitorio de familia o común, cimiento 13d), Mover y Así no, deseos en Pendientes, y el tramo 2 de la 6a: despensa, leña, tumbas apartadas, reparar, comedor y talleres, las cartas de la Piedra Viva y el Asentamiento, calidad en cuatro tramos, lente de cuartos y obras en la crónica. *Lista cuando:* la tarjeta de casilla dice "Dormitorio de…" o "Dormitorio común" (y guardar y cargar da lo mismo), cada carta de propuesta tiene Sí / Mover / No con una causa verdadera, y el costo cumple la meta en el teléfono.
   - ✅ **6b. Agua viva** (agregada el 18 de diciembre de 2026, ver "Agua, viento y energía"). Cuencas con nivel que suben y bajan con lluvia y sequía, beber y sed ligera, pozo, acequia trazada con el dedo, pesca (arpón y nasa), crecida de la vega, filtraciones con aviso, humo por región y chimeneas, viento del lugar. Se hace después de cerrar la 6 y antes de la 7. *Lista cuando:* en el desierto una charca se seca en verano, la colonia lo ve venir y responde, y ninguna galería se anega sin aviso. *Hecha en dos partes; lo que faltó pasa a la 6b-3.*
   - ○ **6b-3. Aire, viento y lo que faltó del agua** (agregada en el review del 19 de diciembre de 2026). Humo por región y chimenea, viento del lugar en la tarjeta, cisterna, desagüe de una galería anegada, acequias entre niveles y la acequia que se embarra si se olvida el saber. Después de la 6g tramo 1 y antes de la 10; en paralelo con la 7. *Lista cuando:* una galería cerrada con hoguera junta humo, la tarjeta y un pensamiento lo dicen y la colonia cava una chimenea con su causa; la tarjeta de elegir lugar muestra el viento con el número de la simulación; ninguna galería anegada queda sin salida; y el costo cumple la meta en el teléfono.
   - ◐ **6c. Mapa hondo y ancho** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Mapa por bloques de 16 × 16 × 1 que duermen, marco fijo de 384 × 384 × 64 con ventana abierta por era, generador por bloque, ventana de caminos, barridos por resumen, dibujo por mosaicos, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra". Después de la 6b y antes de la 7. *Lista cuando:* 192 × 192 × 24 con 500 N0 + 10 000 N1 da media ≤ 0,5 ms y máximo ≤ 4 ms por tick en el teléfono de David, 60 fps, y guardar a mitad y seguir sigue siendo igual a no guardar. *Hechos los tramos 1 (caminos por páginas y barridos por bloque) y 2 (sin picos en mapas grandes); el resto pasa a la 6c-3. El máximo de 4 ms es la meta propia de la 6c; el tope duro del cimiento 7 es 8 ms.*
   - ◐ **6c-3. Mapa por bloques que duermen** (agregada en el review del 19 de diciembre de 2026). Bloques de 16 × 16 × 1 que duermen, marco de 384 × 384 × 64 con ventana abierta por era, generador por bloque, mosaicos, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra". Antes de que el mapa pase de 128 × 128 × 10 y de que la 7b tenga más de dos ciudades. *Lista cuando:* la condición de la 6c de arriba, medida en el teléfono de David, y el autoguardado de menos de 150 KB. *Tajada 1 hecha (19 de diciembre): guardado v6 por partes, solo los bloques tocados, y el autoguardado del teléfono que escribe solo las partes que cambiaron (decisión "Fase 6c-3, tajada 1"). Lo que se ve: en el registro, "N KB (M KB escritos)" al guardar; en `bench.html` → «Mapas grandes», una fila con el mapa guardado, cargar y lo que escribe un autoguardado (✅ bajo 150 KB). Faltan los bloques que duermen en memoria, el marco y su ventana, el generador por bloque, los mosaicos, "el fondo se abre al bajar" y "tomar tierra".*
   - ◐ **6d. Sucesos raros** (agregada el 18 de diciembre de 2026, ver "Sucesos raros y una historia que no se repite"). Sucesos compuestos (causa × lugar × persona × objeto × desenlace) armados desde el estado real, riesgo que crece con la exposición, presupuesto de rareza, memoria de lo ocurrido, cadenas que despiertan de decisiones viejas, peculiaridades del lugar como rumor, sello de buena o mala suerte en la carta, y la prueba de la huella de 100 semillas. Después de cerrar la 6; puede ir en paralelo con la 6b y la 6c. *Lista cuando:* el parecido medio entre las crónicas de 100 semillas es ≤ 0,25, la mitad tiene al menos 3 sucesos raros propios y ningún "¿Por qué?" dice algo falso. *Tramo 1 hecho (16 detonantes); la prueba de las 100 semillas y el resto del catálogo, pendientes.*
   - ✅ **6e. Lo que se sabe se ve** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Descubrimientos que se ven"). Paga la deuda de los 27 descubrimientos de hoy (21 no se ven): campo `seVe` con su prueba, capa de objetos de casilla, herramientas en la mano y pose de cargar, escena de primera vez (una por día como mucho), Libro de inventos, el saber que revela (huellas, hongos venenosos, números del almacén, fecha de la helada), brasa dormida, narria con sendas, postes y grietas, vasijas que se rompen, velada y cortejo. Después de cerrar la 6; puede ir en paralelo con la 6a a la 6d, coordinando los objetos que comparten (horno y ahumadero con la 6a, acequia y arpón con la 6b). *Lista cuando:* ninguno de los 27 es solo un número (la prueba de `seVe` pasa y cada uno se ve en una captura del mapa o la interfaz), la escena de primera vez sale como mucho una vez por día y el costo cumple la meta en el teléfono.
   - ◐ **6f. Huertos vivos** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Huertos vivos: lo que se siembra vive, enferma y se cuida"; va con la revisión de la comida, ECON-01). Bancales con cultivos propios y ciclo de vida, condiciones con la ley del mínimo (manda la que falta), cama de hongos y fuerza de la tierra que se gastan, el granjero con rutinas solas y mano que cambia la cosecha, semilla guardada y la carta de comerla, pestes con señal antes del daño y causa que se lee, y diez remedios que se descubren viviéndolas. Después de la primera parte de la 6b y antes de la 7; puede ir en paralelo con la 6a, la 6c y la 6e; la saltona y los sucesos de peste van con el motor de la 6d. *Lista cuando:* con 20 semillas y la estrategia normal la comida por cabeza al final de cada otoño queda entre 10 y 60 días sin hambrunas, toda peste muestra su señal al menos 1 día antes del daño con un "¿Por qué?" que no miente, un granjero de nivel 3 alimenta a 4 o 5 personas, lo nuevo pasa la prueba de `seVe` y el costo cumple la meta en el teléfono. *Tramo 1 hecho (ECON-01 en la banda en 20 semillas); tramos 2 y 3 pendientes.*
   - **6g. Hecho a mano** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Elaboración: lo que se hace con las manos"). Formas como datos, materiales de objeto con propiedades, seis grados de calidad con su porqué y suerte acotada, desgaste en cuatro tramos con aviso y reparación, pilas por ciudad y piezas con nombre, reservas que se ven en estantes con ajuste de tres niveles, encargo de tres toques y cartas de los artesanos, costumbre y aprendices, firma y estilo de la cultura. Después de la 6e y del tramo 2 de la 6a; en paralelo con la 6b y la 6f; antes de la 7. Tramo 1: herramientas y recipientes (con la migración de `toolDur`). Tramo 2: ropa, muebles, oficios y piezas con nombre. *Lista cuando:* sin órdenes, desde el día 30 al menos 9 de cada 10 trabajadores llevan la herramienta de su oficio y la despensa tiene las vasijas que pide; toda pieza dice sus dos causas y la que restó sin mentir; un artesano de nivel 12 con taller completo hace fino o mejor la mitad de las veces; el jugador toca la elaboración como mucho una vez por día de juego de media; lo nuevo pasa la prueba de `seVe`; y el costo cumple la meta en el teléfono.
7. **Sociedad.** Religión con doctrinas, liderazgo y sucesión, facciones, leyes, propiedad y comercio por caravanas. *Lista cuando:* aparece un cisma o una disputa de sucesión sin que nadie la haya programado como evento fijo. Tramos en "Fase 7, tramos: cómo entra la sociedad": tramo 1, lo suyo, la Voz, la ronda del agua y los bandos (disputa de sucesión y pleito de herencia); tramo 2, creencias, cisma y consejo; tramo 3, leyes y clases. **Estado:** tramos 1, 2 y 3 hechos (19 de diciembre de 2026; en las semillas de montaña aparece un cisma sin programar; el tramo 3 trae leyes que nacen de un problema con su disputa, clases y gobierno por era y por ciudad: `leyes.slow.test.ts`). Las deudas que se heredan entraron con la 7c tramo 2 (ficha 32). Queda para después: las leyes del comercio y los gremios.
   - **7b. Varias ciudades** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Expedición y aldea hija (hasta 2 en el Asentamiento), ciudad dormida con tasas aprendidas y despertar con obras de sueño, envíos y mudanzas, caravanas con riesgo, apego con tramos y peticiones, gobernador, encargo y tributo, lengua que deriva. *Lista cuando:* un año dormida y uno despierta quedan a menos de 15 % en población y comida, despertar cuesta menos de 300 ms en el teléfono, y una ciudad hija pide algo sin que nadie lo haya programado.
   - **7c. Tratos (comercio)** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Comercio: lo que se da, se cambia y se vende"). Tramo 0 (hecho el 18 de diciembre de 2026): carta de trato con "¿Por qué este precio?", voz del trato, reserva mínima y lista Nunca, cuenta de favores, hartazgo y la piedra del trato con forasteros que acampan a la vista. Tramo 1 (con los objetos de la elaboración): valor por material, calidad, trabajo y autor, gusto de cada cultura, escasez por región, tabúes, agravios, depósito mudo y el objeto ajeno en la mano. Tramo 2 (con la 7b): caravanas propias, rutas en el mapa del mundo, la junta, la vara partida, comercio entre ciudades y entre clanes. *Lista cuando:* un trato se hace en 3 toques o menos, ningún "¿Por qué?" miente, el comercio no saca la comida de la banda de ECON-01 en 20 semillas × 30 años, vender lo mismo cansa (la quinta venta paga la mitad o menos) y el costo cumple la meta en el teléfono.
8. ○ **Historia previa y mundo exterior.** Simulación de siglos antes de empezar, ruinas y artefactos, figuras históricas, ejércitos y rumores que llegan con retraso; el director (que existe desde la fase 3) suma lo que el mundo exterior hace posible y los niveles de dificultad. *Lista cuando:* cada mundo nuevo trae un pasado distinto que se descubre jugando (medida en la tabla de arriba).
   - ○ **8e. Criaturas fantásticas** (agregada el 23 de diciembre de 2026 por la decisión de David, ver "Criaturas fantásticas"). Fauna fantástica de superficie y de cavernas por capa, criaturas que se crían, el albadón de paso y las Grandes generadas por semilla con su leyenda en la historia previa, escalera de avisos, lindero, ofrenda, cacería, restos y crías; ganchos con la 9 y con "Magia y dioses". Tramos C0 (contrato) y C1 a C6 en paralelo. *Lista cuando:* lo dice la tabla de arriba.
9. ○ **Guerra y diplomacia.** Ejércitos de enanos con nombre, logística, asedios, tratados, rencores entre pueblos; independencia de una ciudad propia, guerra civil y reunificación. *Lista cuando:* una guerra deja consecuencias que duran generaciones. Diseño, reglas, fichas 3D, pruebas y tramos en "Fase 9: guerra y diplomacia" (23 de diciembre de 2026).
10. ○ **Eras 3 a 6.** Bronce, hierro, gremios, imprenta y pólvora; el jugador pasa de dirigir una colonia a dirigir una red de ciudades (topes de ciudades y de mapa por era, moneda y mercaderes, ciudades libres, caverna honda y Mar de Brasa). Incluye la fuerza mecánica: noria, rueda hidráulica, acueducto, presa, compuertas, molino de viento y bombas de mina. *Lista cuando:* se puede llegar a la Era de la Pólvora en una partida larga, y la mayoría no llega. Las fichas de sus descubrimientos, crisis y sucesos raros están en "Eras futuras: fichas listas para programar".
11. ○ **Eras 7 a 9.** Vapor, electricidad y futuro, con un nivel de abstracción mayor (ciudades y naciones como unidades, enanos destacados como individuos). La energía va por los tres caminos (carbón, vapor de magma, ruedas) y la electricidad por barrios con acumuladores, sin cortes al azar. *Lista cuando:* la última era es alcanzable pero rara.

Las fases 1 a 3 son la base de todo y conviene pulirlas bien antes de seguir: si la Era de la Piedra Viva no es entretenida por sí sola, las demás tampoco lo serán.

## Preguntas abiertas para David

Estas decisiones cambian el diseño de fondo y son tuyas; la propuesta de arriba asume la primera opción de cada una. Las marcadas como decididas salen de tu mensaje del 18 de diciembre (Dwarf Fortress en el azar y el mundo, RimWorld en la jugabilidad).

1. **Cómo pasa el tiempo.** Confirmada por ti el 18 de diciembre: una colonia continua en tiempo real con pausa y velocidades, como RimWorld, con avance rápido de temporada cuando está estable. Las eras avanzan a lo largo de generaciones de esa colonia.
2. **Qué dirige el jugador a medida que crece.** Decidida en parte: se juega una colonia con control de RimWorld. *Propuesta del 18 de diciembre ("Varias ciudades y mapas grandes"), a pedido tuyo:* desde el Asentamiento el pueblo funda otras ciudades; el jugador mira y maneja una a la vez con el control de siempre, y a las demás les da órdenes de alto nivel desde la principal (encargo, tributo, gobernador, envíos).
3. **Cómo termina.** ¿La última era es una meta con final, o el juego es abierto y sigue para siempre? *Decidida por David el 23 de diciembre de 2026: "El juego es abierto". No hay final: la última era no cierra la partida, que sigue mientras el jugador quiera.*
4. **Magia y criaturas.** ¿Mundo “realista” donde lo fantástico es solo creencia, o hay magia, monstruos y dioses que actúan de verdad? *Decidida por David el 19 de diciembre de 2026: lo fantástico es solo creencia (espíritus de la roca, mitos, sucesos raros con causa natural que la gente lee como señal). No hay magia ni monstruos que actúen de verdad.* *Cambiada en parte por David el 23 de diciembre de 2026: "la idea es que hayan criaturas fantásticas con mecánicas asociadas como en dwarf fortress". Hay criaturas fantásticas que existen de verdad, cada una con mecánicas propias (diseñado el 23 de diciembre de 2026: "Criaturas fantásticas", fase 8e). Y luego: "Que haya magia real" y "Y dioses reales" (23 de diciembre de 2026): la magia y los dioses existen y actúan de verdad (diseño en "Magia y dioses", 23 de diciembre de 2026: los espíritus que la colonia sostiene despiertan como dioses con causa legible; la magia es saber con precio y a veces se desboca).*
5. **Otros pueblos.** ¿Solo enanos de culturas distintas, o también otras razas propias del juego? *Decidida por David el 19 de diciembre de 2026: solo enanos de culturas distintas, cada clan con su lengua (fase 6).*
6. **Legado entre partidas.** ¿Quieres que una nueva partida pueda empezar en el mismo mundo, siglos después, entre las ruinas de la anterior? *Pendiente. La 8d (22 de diciembre de 2026) dejó preparado lo que no compromete y no se ve (`legadoDe` y `sumarLegado` en `src/core/historia/legado.ts`): si dices que sí, falta la opción al terminar o empezar una partida.*
7. **Estilo visual.** ¿Símbolos tipo texto, mosaicos 2D sencillos o pixel art? *Decidida, y confirmada por David el 19 de diciembre de 2026: pixel art generado por código. Cambiada por David el 23 de diciembre de 2026: 3D low-poly generado por código (ver "Vista 3D" y `src/tres/`); el pixel art queda solo en el 2D de respaldo.*
8. **Tono.** ¿Serio e histórico, o con el humor negro de las historias de Dwarf Fortress?
9. **Cantidad de eras.** ¿Te sirven las nueve propuestas o prefieres menos, más largas?
10. **Nombre del juego.** “Colonia enana” es el nombre del repositorio; ¿quieres un nombre propio para el juego?
11. **Criaturas (gusto, 23 de diciembre de 2026).** Tres preguntas del diseño "Criaturas fantásticas"; vale la recomendación mientras no contestes. (a) ¿Las Grandes son terribles o maravillosas? *Recomendado: más extrañas y maravillosas que sangrientas; el miedo sale de los avisos, no del gore.* (b) ¿Alguna criatura entiende o habla? *Recomendado: ninguna habla; las siervas de un dios se entienden por ofrendas si la magia lo quiere.* (c) ¿Se montan? *Recomendado: monturas desde el Bronce (riscón, bramador criado); la cría de una Grande, solo desde el Hierro y muy rara.*

11. **Muerte en batalla (fase 9).** ¿Quieres que enanos con nombre puedan morir en una batalla en el nivel clásico? *Propuesta (23 de diciembre de 2026, "Fase 9: guerra y diplomacia", regla 10):* sí, pero solo por **herida de muerte**, con 6 a 24 horas de aviso para llevarlo adentro y curarlo; en calmo nadie muere por guerra y en caótico se puede morir en el acto, dicho antes en la carta.
12. **Conquista (fase 9 y 10).** ¿Quieres poder tomar la ciudad de otro clan y hacerla tuya? *Propuesta:* en la fase 9 no; sí el **vasallaje** desde el Hierro (el clan vencido te paga tributo y sigue tus guerras), y la conquista con la fase 10 si la quieres.
13. **El mapa del mundo en 3D.** Las huestes, rutas cortadas y prendas de la fase 9 se dibujan en el mapa del mundo, que hoy es un panel. ¿Lo quieres también en 3D? *Propuesta:* en la fase 9 sigue como panel (es interfaz, cimiento 19) y todo lo que llega al mapa local se ve en 3D; un mapa del mundo en 3D (relieve low-poly con las huestes andando) como tarea aparte del paso a 3D.
14. **Tono de los dioses.** ¿Cercanos y caseros (espíritus de la roca que se enojan como abuelos y se contentan con una lasca) o lejanos y terribles? *Propuesta del agente ("Magia y dioses", 23 de diciembre de 2026): cercanos en la Piedra Viva y el Asentamiento, más grandes y terribles con las eras (templos, avatares, reinos), siempre con causa y aviso.*
15. **¿Un dios puede morir para siempre?** *Propuesta: no; sin creyentes se duerme y queda en la crónica, y puede volver a despertar desde su altar o desde las ruinas. Si prefieres que muera, se borra del panteón y su altar queda como ruina sin dueño.*
16. **¿Los muertos se levantan?** *Propuesta: la colonia puede hablar con sus muertos (la Callada, con precio) pero no levantarlos; levantar muertos existe solo fuera (el nigromante como amenaza, con el diseño de criaturas y la fase 9). Si quieres que la colonia pueda, entra como lo más prohibido, con la ofensa de todos los demás dioses.*

## Fuentes

- Criaturas fantásticas (leídas el 23 de diciembre de 2026): [Infestation](https://rimworldwiki.com/wiki/Infestation), [Thrumbo](https://rimworldwiki.com/wiki/Thrumbo), [Manhunter pack](https://rimworldwiki.com/wiki/Manhunter_pack) y [Anomaly](https://rimworldwiki.com/wiki/Anomaly) en la wiki de RimWorld. La wiki de Dwarf Fortress respondió 429 ([Forgotten beast](https://dwarffortresswiki.org/index.php/Forgotten_beast), [Megabeast](https://dwarffortresswiki.org/index.php/Megabeast), [Cavern](https://dwarffortresswiki.org/index.php/Cavern)): lo de DF sale de las páginas leídas el 18 de diciembre y de la memoria.
- [Dwarf Fortress, Wikipedia](https://en.wikipedia.org/wiki/Dwarf_Fortress)
- [Generación de mundo, wiki de Dwarf Fortress](https://dwarffortresswiki.org/index.php/DF2014:World_gen)
- [Personalidad, wiki de Dwarf Fortress](https://dwarffortresswiki.org/Personality)
- [Actividades del mundo, wiki de Dwarf Fortress](https://dwarffortresswiki.org/World%20activities)
- [Tarn Adams, “Characterization and Emergent Narrative in Dwarf Fortress”](https://wileywiggins.com//documents/dorf/Adams%20-%20Characterization%20and%20Emergent%20Narrative%20in%20Dwarf%20F.pdf)
- [Los desafíos de desarrollar simuladores de colonias, PC Gamer](https://www.pcgamer.com/games/strategy/the-challenges-of-developing-the-colony-sim-from-dungeon-keeper-to-dwarf-fortress-and-beyond/)
- [Grinblat y Bucklew, generación de historia mítica en Caves of Qud](https://pcgworkshop.com/archive/grinblat2017subverting.pdf)
- [Edades de Civilization VII, diario de desarrollo](https://2k.com/games/civilization/civ-vii/archive/dev-diary/ages/)
- [Estrellas de era, wiki de Humankind](https://humankind.fandom.com/wiki/Era_Star)
- [Investigación en Stellaris, diario de desarrollo 11](https://forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-11-research-technology.893377/)
- [Conocimiento, wiki de Songs of Syx](https://songsofsyx.com/wiki/index.php/Knowledge)
- [Narradores de RimWorld, wiki de RimWorld](https://rimworldwiki.com/wiki/AI_storyteller)
- [Joseph Tainter, Wikipedia](https://en.wikipedia.org/wiki/Joseph_Tainter)
- [Simulación determinista en Factorio, Friday Facts 76](https://factorio.com/blog/post/fff-76)
- [Funcionamiento sin conexión y en segundo plano de las web apps, MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_Web_Apps/Guides/Offline_and_background_operation)

* [Trabajo y prioridades, wiki de RimWorld](https://rimworldwiki.com/wiki/Work)
* [Ánimo, wiki de RimWorld](https://www.rimworldwiki.com/wiki/Mood)
* [Estados extraños, wiki de Dwarf Fortress](https://dwarffortresswiki.org/Mood)
* [Criaturas nocturnas, wiki de Dwarf Fortress](https://dwarffortresswiki.org/Night_creature)
* Wiki de Dwarf Fortress, leídas completas el 18 de diciembre de 2026: [Water](https://dwarffortresswiki.org/index.php/Water), [Flow](https://dwarffortresswiki.org/index.php/Flow), [Pressure](https://dwarffortresswiki.org/index.php/Pressure), [Aquifer](https://dwarffortresswiki.org/index.php/Aquifer), [Well](https://dwarffortresswiki.org/index.php/Well), [Irrigation](https://dwarffortresswiki.org/index.php/Irrigation), [Mud](https://dwarffortresswiki.org/index.php/Mud), [Flood](https://dwarffortresswiki.org/index.php/Flood), [Power](https://dwarffortresswiki.org/index.php/Power), [Water wheel](https://dwarffortresswiki.org/index.php/Water_wheel), [Windmill](https://dwarffortresswiki.org/index.php/Windmill), [Screw pump](https://dwarffortresswiki.org/index.php/Screw_pump), [Fisherdwarf](https://dwarffortresswiki.org/index.php/Fisherdwarf), [Fishery](https://dwarffortresswiki.org/index.php/Fishery), [Thirst](https://dwarffortresswiki.org/index.php/Thirst), [Smoke](https://dwarffortresswiki.org/index.php/Smoke), [Magma](https://dwarffortresswiki.org/index.php/Magma)
* Wiki de RimWorld, leídas completas: [Power](https://rimworldwiki.com/wiki/Power), [Watermill generator](https://rimworldwiki.com/wiki/Watermill_generator), [Wind turbine](https://rimworldwiki.com/wiki/Wind_turbine), [Geothermal generator](https://rimworldwiki.com/wiki/Geothermal_generator), [Battery](https://rimworldwiki.com/wiki/Battery), [Fishing zone](https://rimworldwiki.com/wiki/Fishing_zone), [Events: Zzztt y llamarada solar](https://rimworldwiki.com/wiki/Events)
* Wikipedia, historia de cada técnica: [Shadoof](https://en.wikipedia.org/wiki/Shadoof), [Saqiyah](https://en.wikipedia.org/wiki/Saqiyah), [Noria](https://en.wikipedia.org/wiki/Noria), [Water wheel](https://en.wikipedia.org/wiki/Water_wheel), [Watermill](https://en.wikipedia.org/wiki/Watermill), [Archimedes' screw](https://en.wikipedia.org/wiki/Archimedes%27_screw), [Windmill](https://en.wikipedia.org/wiki/Windmill), [Acequia](https://en.wikipedia.org/wiki/Acequia), [Cistern](https://en.wikipedia.org/wiki/Cistern), [Aqueduct](https://en.wikipedia.org/wiki/Aqueduct_(water_supply)), [Fish trap](https://en.wikipedia.org/wiki/Fish_trap), [Fishing weir](https://en.wikipedia.org/wiki/Fishing_weir), [Quern-stone](https://en.wikipedia.org/wiki/Quern-stone), [Newcomen atmospheric engine](https://en.wikipedia.org/wiki/Newcomen_atmospheric_engine), [Hydroelectricity](https://en.wikipedia.org/wiki/Hydroelectricity)
* [Agua que fluye y sequía, wiki de Timberborn](https://timberborn.wiki.gg/wiki/Water/Flowing), [Drought](https://timberborn.wiki.gg/wiki/Drought), [guía de energía](https://timberborn.org/articles/power-systems-guide)
* [Riego, wiki de Songs of Syx](https://songsofsyx.com/wiki/index.php/Irrigation)
* [Sistema eléctrico, wiki de Factorio](https://wiki.factorio.com/Electric_system)
* [Manejo de temperatura y turbina de vapor, wiki de Oxygen Not Included](https://oxygennotincluded.wiki.gg/wiki/Guide/Temperature_Management)
* [Agricultura y fertilidad, guía de Farthest Frontier](https://www.farthestfrontier.com/guide/gameplay/farming)
* Varias ciudades y mapas grandes (18 de diciembre de 2026). Wiki de Dwarf Fortress, leídas completas: [Embark](https://dwarffortresswiki.org/index.php/DF2014:Embark), [Z-level](https://dwarffortresswiki.org/index.php/DF2014:Z-level), [Cavern](https://dwarffortresswiki.org/index.php/DF2014:Cavern), [Magma sea](https://dwarffortresswiki.org/index.php/Magma_sea), [Underworld](https://dwarffortresswiki.org/index.php/Underworld), [Maximizing framerate](https://dwarffortresswiki.org/index.php/DF2014:Maximizing_framerate), [Path](https://dwarffortresswiki.org/index.php/DF2014:Path), [Reclaim fortress mode](https://dwarffortresswiki.org/index.php/DF2014:Reclaim_fortress_mode), [Noble](https://dwarffortresswiki.org/index.php/DF2014:Noble), [Caravan](https://dwarffortresswiki.org/index.php/DF2014:Caravan). Wiki de RimWorld: [Caravan](https://rimworldwiki.com/wiki/Caravan) (hasta 5 colonias, velocidad por carga, caminos), [Menus](https://rimworldwiki.com/wiki/Menus); tamaños de mapa: [Steam](https://steamcommunity.com/app/294100/discussions/0/1741139653397448716), [foro de Ludeon](https://ludeon.com/forums/index.php?msg=377049). Wikipedia: [Frostpunk 2](https://en.wikipedia.org/wiki/Frostpunk_2), [Anno 1800](https://en.wikipedia.org/wiki/Anno_1800), [Against the Storm](https://en.wikipedia.org/wiki/Against_the_Storm_(video_game)), [Crusader Kings III](https://en.wikipedia.org/wiki/Crusader_Kings_III), [Oxygen Not Included](https://en.wikipedia.org/wiki/Oxygen_Not_Included). Por resúmenes de búsqueda (los sitios no abren desde la red del entorno): [CK3, diario 19: facciones y guerras civiles](https://forum.paradoxplaza.com/forum/threads/ck3-dev-diary-19-factions-and-civil-wars.1363951/), [Victoria 3, diario 42: secesiones](https://www.paradoxinteractive.com/games/victoria-3/news/dev-diary-42-cultural-secessions), [Frostpunk 2, varias colonias](https://wccftech.com/frostpunk-2-developer-diary-reveals-multiple-colonies-feature/), [Songs of Syx, el mundo](https://songsofsyx.com/wiki/index.php/World) y [devlog](https://songsofsyx.itch.io/songs-of-syx/devlog/157425/the-world-and-beyond), [Anno, rutas](https://anno-union.com/devblog-your-own-trading-empire/), [Against the Storm, ciclo](https://against-the-storm.fandom.com/wiki/Blightstorm_Cycle), [ONI, cúmulos](https://oxygennotincluded.wiki.gg/wiki/Planetoid_Clusters), [Timberborn, mapas](https://timberborn.wiki.gg/wiki/Maps) y [rendimiento en mapas grandes](https://timberborn.featureupvote.com/suggestions/563827/comment/644451), [Minecraft, distancia de simulación](https://learn.microsoft.com/en-us/minecraft/creator/documents/simulationrenderdistanceguide)
* Sucesos raros (leídas el 18 de diciembre de 2026): [Estados extraños](https://dwarffortresswiki.org/index.php/Strange_mood), [Bestias olvidadas](https://dwarffortresswiki.org/index.php/DF2014:Forgotten_beast) y [Leyendas](https://dwarffortresswiki.org/index.php/DF2014:Legends) en la wiki de Dwarf Fortress; [Narradores](https://rimworldwiki.com/wiki/AI_storytellers) y [Eventos](https://rimworldwiki.com/wiki/Events) en la wiki de RimWorld; Wikipedia: [RimWorld](https://en.wikipedia.org/wiki/RimWorld), [Crusader Kings III](https://en.wikipedia.org/wiki/Crusader_Kings_III), [Stellaris](https://en.wikipedia.org/wiki/Stellaris_(video_game)), [Caves of Qud](https://en.wikipedia.org/wiki/Caves_of_Qud), [Ultima Ratio Regum](https://en.wikipedia.org/wiki/Ultima_Ratio_Regum), [Kenshi](https://en.wikipedia.org/wiki/Kenshi), [Darkest Dungeon](https://en.wikipedia.org/wiki/Darkest_Dungeon), [Wildermyth](https://en.wikipedia.org/wiki/Wildermyth), [Fallen London](https://en.wikipedia.org/wiki/Fallen_London), [Left 4 Dead (el director)](https://en.wikipedia.org/wiki/Left_4_Dead); [RimWorld como "generador de historias" y sus críticas](https://gamedeveloper.com/design/rimworld-dwarf-fortress-and-procedurally-generated-story-telling); [Compton, Kybartas y Mateas, "Tracery", ICIDS 2015](https://link.springer.com/10.1007/978-3-319-27036-4_14). Citadas sin leer completas porque la red de la sesión no las alcanza: [Emily Short, narrativa por cualidades y por relevancia](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/), [Emily Short, storylets](https://emshort.blog/2019/11/29/storylets-you-want-them/), [Elan Ruskin, diálogo dinámico por reglas, GDC 2012](https://gdcvault.com/play/1015528/AI-driven-Dynamic-Dialog-through).
* Sucesos reales usados como modelo (Wikipedia): [erupción límnica](https://en.wikipedia.org/wiki/Limnic_eruption), [temblor de hielo](https://en.wikipedia.org/wiki/Cryoseism), [lluvia de sangre](https://en.wikipedia.org/wiki/Blood_rain), [año sin verano](https://en.wikipedia.org/wiki/Year_Without_a_Summer), [arcoíris lunar](https://en.wikipedia.org/wiki/Moonbow), [rayo globular](https://en.wikipedia.org/wiki/Ball_lightning), [luces de terremoto](https://en.wikipedia.org/wiki/Earthquake_light), [evento Carrington](https://en.wikipedia.org/wiki/Carrington_Event), [grisú](https://en.wikipedia.org/wiki/Firedamp), [aire de después](https://en.wikipedia.org/wiki/Afterdamp), [incendio de vetas de carbón](https://en.wikipedia.org/wiki/Coal-seam_fire), [desastres mineros](https://en.wikipedia.org/wiki/List_of_mining_disasters), [dolinas](https://en.wikipedia.org/wiki/Sinkhole), [perlas de caverna](https://en.wikipedia.org/wiki/Cave_pearl), [piedras que se deslizan](https://en.wikipedia.org/wiki/Sailing_stones), [llama natural](https://en.wikipedia.org/wiki/Eternal_flame_(natural)), [radón](https://en.wikipedia.org/wiki/Radon), [intoxicación por monóxido](https://en.wikipedia.org/wiki/CO_poisoning), [baile de 1518](https://en.wikipedia.org/wiki/Dancing_plague_of_1518), [enfermedad psicógena masiva](https://en.wikipedia.org/wiki/Mass_psychogenic_illness), [trastorno psicótico compartido](https://en.wikipedia.org/wiki/Folie_%C3%A0_deux), [triquinosis](https://en.wikipedia.org/wiki/Trichinosis), [bocio](https://en.wikipedia.org/wiki/Goitre), [langosta](https://en.wikipedia.org/wiki/Locust), [migración animal](https://en.wikipedia.org/wiki/Animal_migration), [varamientos](https://en.wikipedia.org/wiki/Cetacean_stranding), [rey de ratas](https://en.wikipedia.org/wiki/Rat_king_(folklore)), [lluvia de animales](https://en.wikipedia.org/wiki/Raining_animals), [madera que brilla](https://en.wikipedia.org/wiki/Foxfire), [fuegos fatuos](https://en.wikipedia.org/wiki/Will-o%27-the-wisp), [corros de brujas](https://en.wikipedia.org/wiki/Fairy_ring).
* Construcción con autonomía (leídas el 18 de diciembre de 2026). Wiki de Dwarf Fortress: [Bedroom](https://dwarffortresswiki.org/index.php/Bedroom), [Dining room](https://dwarffortresswiki.org/index.php/Dining_room), [Zone](https://dwarffortresswiki.org/index.php/Zone), [Tomb](https://dwarffortresswiki.org/index.php/Tomb), [Noble](https://dwarffortresswiki.org/index.php/Noble), [Petition](https://dwarffortresswiki.org/index.php/Petition), [Room (versiones viejas)](https://dwarffortresswiki.org/index.php/DF2014:Room). Wiki de RimWorld: [Rooms](https://rimworldwiki.com/wiki/Rooms) (funciones, impresión y su fórmula), [Bed](https://rimworldwiki.com/wiki/Bed), [Thoughts](https://rimworldwiki.com/wiki/Thoughts), [Ideoligion](https://rimworldwiki.com/wiki/Ideoligion) (requisitos de los altares), [Colony Building Guide](https://rimworldwiki.com/wiki/Colony_Building_Guide); [discusión sobre cómo construyen los colonos](https://steamcommunity.com/app/294100/discussions/0/594023073721667339). Wikipedia: [Cities: Skylines](https://en.wikipedia.org/wiki/Cities:_Skylines), [SimCity](https://en.wikipedia.org/wiki/SimCity), [Townscaper](https://en.wikipedia.org/wiki/Townscaper), [Banished](https://en.wikipedia.org/wiki/Banished_(video_game)), [Going Medieval](https://en.wikipedia.org/wiki/Going_Medieval), [The Sims](https://en.wikipedia.org/wiki/The_Sims), [Space syntax](https://en.wikipedia.org/wiki/Space_syntax), [Model synthesis (colapso de función de onda)](https://en.wikipedia.org/wiki/Model_synthesis). Por resúmenes de búsqueda: [Going Medieval, cuartos](https://goingmedieval.fandom.com/wiki/Rooms) y [gran salón](https://www.escapistmagazine.com/going-medieval-great-hall-guide/), [Songs of Syx, vivienda](https://songsofsyx.com/wiki/index.php/Home) y [foro](https://steamcommunity.com/app/1162750/discussions/0/3414306773851607235), [Manor Lords, parcelas](https://wiki.hoodedhorse.com/Manor_Lords/Burgage_plots), [Townscaper por dentro](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making), [Emilien y otros, "Procedural generation of villages on arbitrary terrains", 2012](https://perso.liris.cnrs.fr/egalin/Articles/2012-villages.pdf), [Merrell, Schkufza y Koltun, "Computer-generated residential building layouts", 2010](https://doi.org/10.1145/1866158.1866203) y la competencia GDMC (Generative Design in Minecraft; el artículo no abre desde la red de la sesión).
* Descubrimientos que se ven (leídas el 18 de diciembre de 2026). Wikipedia: [Wheel](https://en.wikipedia.org/wiki/Wheel), [Ljubljana Marshes Wheel](https://en.wikipedia.org/wiki/Ljubljana_Marshes_Wheel), [Bronocice pot](https://en.wikipedia.org/wiki/Bronocice_pot), [Travois](https://en.wikipedia.org/wiki/Travois), [Cart](https://en.wikipedia.org/wiki/Cart), [Wheelbarrow](https://en.wikipedia.org/wiki/Wheelbarrow), [Wagonway](https://en.wikipedia.org/wiki/Wagonway) (los *Hunde* de Agricola), [Domestication of the horse](https://en.wikipedia.org/wiki/Domestication_of_the_horse), [Pottery](https://en.wikipedia.org/wiki/Pottery), [Kiln](https://en.wikipedia.org/wiki/Kiln), [Plough](https://en.wikipedia.org/wiki/Plough), [History of writing](https://en.wikipedia.org/wiki/History_of_writing), [Tally stick](https://en.wikipedia.org/wiki/Tally_stick), [Ferrous metallurgy](https://en.wikipedia.org/wiki/Ferrous_metallurgy), [Bloomery](https://en.wikipedia.org/wiki/Bloomery), [Watermill](https://en.wikipedia.org/wiki/Watermill), [Quern-stone](https://en.wikipedia.org/wiki/Quern-stone), [Harpoon](https://en.wikipedia.org/wiki/Harpoon), [Rope](https://en.wikipedia.org/wiki/Rope), [Smoked fish](https://en.wikipedia.org/wiki/Smoked_fish), [Printing press](https://en.wikipedia.org/wiki/Printing_press), [Steam engine](https://en.wikipedia.org/wiki/Steam_engine); juegos: [Civilization VI](https://en.wikipedia.org/wiki/Civilization_VI), [Anno 1800](https://en.wikipedia.org/wiki/Anno_1800), [Northgard](https://en.wikipedia.org/wiki/Northgard), [The Settlers](https://en.wikipedia.org/wiki/The_Settlers), [Banished](https://en.wikipedia.org/wiki/Banished_(video_game)), [Manor Lords](https://en.wikipedia.org/wiki/Manor_Lords), [Against the Storm](https://en.wikipedia.org/wiki/Against_the_Storm_(video_game)), [Frostpunk](https://en.wikipedia.org/wiki/Frostpunk), [Age of Empires II](https://en.wikipedia.org/wiki/Age_of_Empires_II), [Age of Empires IV](https://en.wikipedia.org/wiki/Age_of_Empires_IV), [Factorio](https://en.wikipedia.org/wiki/Factorio). Wiki de Dwarf Fortress: [Wheelbarrow](https://dwarffortresswiki.org/index.php/Wheelbarrow), [Minecart](https://dwarffortresswiki.org/index.php/Minecart), [Hauling](https://dwarffortresswiki.org/index.php/Hauling), [Kitchen](https://dwarffortresswiki.org/index.php/Kitchen). Wiki de RimWorld: [Research](https://rimworldwiki.com/wiki/Research), [Campfire](https://rimworldwiki.com/wiki/Campfire), [Fueled stove](https://rimworldwiki.com/wiki/Fueled_stove), [Electric stove](https://rimworldwiki.com/wiki/Electric_stove). De memoria, sin poder abrirlas desde la red de la sesión (las wikis de fandom, Factorio, Manor Lords y Against the Storm están bloqueadas): el aspecto de los edificios por era en Civilization y Age of Empires, las casas por nivel y las calles de Anno 1800, los burros en los tramos cargados de The Settlers II, los bueyes de tiro de Manor Lords, los bonos de temporada de Against the Storm, las tecnologías en porcentajes de Songs of Syx y Northgard, y la carretilla y el carro de mano de Age of Empires II como bonos de los aldeanos.
* Fichas de la fase 6a (leídas el 18 de diciembre de 2026). Wiki de Dwarf Fortress: [Sleep](https://dwarffortresswiki.org/index.php/Sleep), [Bedroom](https://dwarffortresswiki.org/index.php/Bedroom), [Dormitory](https://dwarffortresswiki.org/index.php/Dormitory), [Bedroom design](https://dwarffortresswiki.org/index.php/Bedroom_design). Wiki de RimWorld: [Bed](https://rimworldwiki.com/wiki/Bed), [Rest](https://rimworldwiki.com/wiki/Rest), [Room](https://rimworldwiki.com/wiki/Room), [Home area](https://rimworldwiki.com/wiki/Home_area). Wikipedia: [Bed](https://en.wikipedia.org/wiki/Bed), [Sibudu Cave](https://en.wikipedia.org/wiki/Sibudu_Cave), [Border Cave](https://en.wikipedia.org/wiki/Border_Cave), [Skara Brae](https://en.wikipedia.org/wiki/Skara_Brae), [Box-bed](https://en.wikipedia.org/wiki/Box-bed), [Polyphasic sleep](https://en.wikipedia.org/wiki/Polyphasic_sleep) (sueño en dos tramos, Ekirch), [Co-sleeping](https://en.wikipedia.org/wiki/Co-sleeping), [Hearth](https://en.wikipedia.org/wiki/Hearth). Los foros de jugadores (Reddit) no se alcanzan desde la red de la sesión: las quejas citadas salen de las propias wikis.
* Eras futuras: fichas listas para programar (leídas el 18 de diciembre de 2026). Wiki de Dwarf Fortress: [Smelter](https://dwarffortresswiki.org/index.php/Smelter), [Fuel](https://dwarffortresswiki.org/index.php/Fuel), [Bronze](https://dwarffortresswiki.org/index.php/Bronze), [Steel](https://dwarffortresswiki.org/index.php/Steel), [Metal](https://dwarffortresswiki.org/index.php/Metal), [Magma forge](https://dwarffortresswiki.org/index.php/Magma_forge), [Wheelbarrow](https://dwarffortresswiki.org/index.php/Wheelbarrow), [Minecart](https://dwarffortresswiki.org/index.php/Minecart), [Water wheel](https://dwarffortresswiki.org/index.php/Water_wheel), [Windmill](https://dwarffortresswiki.org/index.php/Windmill), [Millstone](https://dwarffortresswiki.org/index.php/Millstone), [Quern](https://dwarffortresswiki.org/index.php/Quern), [Library](https://dwarffortresswiki.org/index.php/Library), [Scholar](https://dwarffortresswiki.org/index.php/Scholar). Wiki de RimWorld: [Research](https://rimworldwiki.com/wiki/Research), [Fueled smithy](https://rimworldwiki.com/wiki/Fueled_smithy), [Electric smelter](https://rimworldwiki.com/wiki/Electric_smelter), [Component](https://rimworldwiki.com/wiki/Component), [Watermill generator](https://rimworldwiki.com/wiki/Watermill_generator), [Wind turbine](https://rimworldwiki.com/wiki/Wind_turbine), [Books](https://rimworldwiki.com/wiki/Books), [Deep drill](https://rimworldwiki.com/wiki/Deep_drill). Wikipedia: [Wheel](https://en.wikipedia.org/wiki/Wheel), [Spoke](https://en.wikipedia.org/wiki/Spoke), [Cart](https://en.wikipedia.org/wiki/Cart), [Sweet Track](https://en.wikipedia.org/wiki/Sweet_Track), [Wagonway](https://en.wikipedia.org/wiki/Wagonway), [Bronze Age](https://en.wikipedia.org/wiki/Bronze_Age), [Arsenical bronze](https://en.wikipedia.org/wiki/Arsenical_bronze), [Timna Valley](https://en.wikipedia.org/wiki/Timna_Valley), [Great Orme](https://en.wikipedia.org/wiki/Great_Orme), [Uluburun shipwreck](https://en.wikipedia.org/wiki/Uluburun_shipwreck), [Late Bronze Age collapse](https://en.wikipedia.org/wiki/Late_Bronze_Age_collapse), [Fire-setting](https://en.wikipedia.org/wiki/Fire-setting), [Charcoal](https://en.wikipedia.org/wiki/Charcoal), [Charcoal pile](https://en.wikipedia.org/wiki/Charcoal_pile), [Bellows](https://en.wikipedia.org/wiki/Bellows), [Bloomery](https://en.wikipedia.org/wiki/Bloomery), [Trip hammer](https://en.wikipedia.org/wiki/Trip_hammer), [Hallstatt culture](https://en.wikipedia.org/wiki/Hallstatt_culture), [Watermill](https://en.wikipedia.org/wiki/Watermill), [Barbegal aqueduct and mills](https://en.wikipedia.org/wiki/Barbegal_aqueduct_and_mills), [Windmill](https://en.wikipedia.org/wiki/Windmill), [Panemone windmill](https://en.wikipedia.org/wiki/Panemone_windmill), [Post mill](https://en.wikipedia.org/wiki/Post_mill), [Dust explosion](https://en.wikipedia.org/wiki/Dust_explosion), [Falun Mine](https://en.wikipedia.org/wiki/Falun_Mine), [Cuneiform](https://en.wikipedia.org/wiki/Cuneiform), [Clay tablet](https://en.wikipedia.org/wiki/Clay_tablet), [Runes](https://en.wikipedia.org/wiki/Runes), [Bi Sheng](https://en.wikipedia.org/wiki/Bi_Sheng), [Movable type](https://en.wikipedia.org/wiki/Movable_type), [Printing press](https://en.wikipedia.org/wiki/Printing_press), [Newcomen atmospheric engine](https://en.wikipedia.org/wiki/Newcomen_atmospheric_engine), [Boiler explosion](https://en.wikipedia.org/wiki/Boiler_explosion). De memoria, sin abrir: la "Biblia malvada" de 1631 y los incendios de molinos de viento por el roce del freno. Los foros de jugadores no se alcanzan desde la red de la sesión: las quejas citadas salen de las propias wikis.
* Huertos vivos (leídas el 18 de diciembre de 2026). Wiki de Dwarf Fortress: [Farming](https://dwarffortresswiki.org/index.php/DF2014:Farming), [Seed](https://dwarffortresswiki.org/index.php/DF2014:Seed), [Grower](https://dwarffortresswiki.org/index.php/DF2014:Grower), [Irrigation](https://dwarffortresswiki.org/index.php/DF2014:Irrigation), [Plump helmet](https://dwarffortresswiki.org/index.php/DF2014:Plump_helmet). Wiki de RimWorld: [Plants](https://rimworldwiki.com/wiki/Plants), [Blight](https://rimworldwiki.com/wiki/Blight), [Growing zone](https://rimworldwiki.com/wiki/Growing_zone), [Plant Harvest Yield](https://rimworldwiki.com/wiki/Plant_Harvest_Yield), [Rice plant](https://rimworldwiki.com/wiki/Rice_plant), [Hydroponics basin](https://rimworldwiki.com/wiki/Hydroponics_basin), [Light](https://rimworldwiki.com/wiki/Light). Wikipedia: [Crop rotation](https://en.wikipedia.org/wiki/Crop_rotation), [Fallow](https://en.wikipedia.org/wiki/Fallow), [Three-field system](https://en.wikipedia.org/wiki/Three-field_system), [Liebig's law of the minimum](https://en.wikipedia.org/wiki/Liebig%27s_law_of_the_minimum), [Wood ash](https://en.wikipedia.org/wiki/Wood_ash), [Potash](https://en.wikipedia.org/wiki/Potash), [Green manure](https://en.wikipedia.org/wiki/Green_manure), [Fungiculture](https://en.wikipedia.org/wiki/Fungiculture), [Stem rust](https://en.wikipedia.org/wiki/Stem_rust), [Robigalia](https://en.wikipedia.org/wiki/Robigalia), [Ergot](https://en.wikipedia.org/wiki/Ergot), [Great Famine (Ireland)](https://en.wikipedia.org/wiki/Great_Famine_(Ireland)), [Landrace](https://en.wikipedia.org/wiki/Landrace), [Locust](https://en.wikipedia.org/wiki/Locust), [Scarecrow](https://en.wikipedia.org/wiki/Scarecrow), [Four Pests campaign](https://en.wikipedia.org/wiki/Four_Pests_campaign), [Granary](https://en.wikipedia.org/wiki/Granary), [Three Sisters (agriculture)](https://en.wikipedia.org/wiki/Three_Sisters_(agriculture)), [Weed](https://en.wikipedia.org/wiki/Weed), [Hessian fly](https://en.wikipedia.org/wiki/Hessian_fly), [Smut (fungus)](https://en.wikipedia.org/wiki/Smut_(fungus)). Para las fichas finas del tramo 1: [Trichoderma](https://en.wikipedia.org/wiki/Trichoderma), [Sciaridae](https://en.wikipedia.org/wiki/Sciaridae) y [Fungiculture](https://en.wikipedia.org/wiki/Fungiculture). No se pudieron abrir desde la red de la sesión la guía de Farthest Frontier ni las wikis de Stardew Valley y Oxygen Not Included: lo que se dice de ellos sale de la memoria.
* Comercio: lo que se da, se cambia y se vende (leídas el 18 de diciembre de 2026, con curl). Wiki de Dwarf Fortress: [Trading](https://dwarffortresswiki.org/index.php/DF2014:Trading), [Caravan](https://dwarffortresswiki.org/index.php/DF2014:Caravan), [Trade depot](https://dwarffortresswiki.org/index.php/DF2014:Trade_depot), [Broker](https://dwarffortresswiki.org/index.php/DF2014:Broker), [Item value](https://dwarffortresswiki.org/index.php/DF2014:Item_value), [Diplomat](https://dwarffortresswiki.org/index.php/DF2014:Diplomat), [Outpost liaison](https://dwarffortresswiki.org/index.php/DF2014:Outpost_liaison), [Ethic](https://dwarffortresswiki.org/index.php/DF2014:Ethic). Wiki de RimWorld: [Trade](https://rimworldwiki.com/wiki/Trade), [Traders](https://rimworldwiki.com/wiki/Traders), [Silver](https://rimworldwiki.com/wiki/Silver), [Caravan](https://rimworldwiki.com/wiki/Caravan), [Goodwill](https://rimworldwiki.com/wiki/Goodwill), [Social](https://rimworldwiki.com/wiki/Social). Wikipedia: [Barter](https://en.wikipedia.org/wiki/Barter), [Debt: The First 5,000 Years](https://en.wikipedia.org/wiki/Debt:_The_First_5,000_Years), [Gift economy](https://en.wikipedia.org/wiki/Gift_economy), [Kula ring](https://en.wikipedia.org/wiki/Kula_ring), [Potlatch](https://en.wikipedia.org/wiki/Potlatch), [Silent trade](https://en.wikipedia.org/wiki/Silent_trade), [Obsidian](https://en.wikipedia.org/wiki/Obsidian), [Obsidian use in Mesoamerica](https://en.wikipedia.org/wiki/Obsidian_use_in_Mesoamerica), [Amber Road](https://en.wikipedia.org/wiki/Amber_Road), [Salt road](https://en.wikipedia.org/wiki/Salt_road), [Tin sources and trade during antiquity](https://en.wikipedia.org/wiki/Tin_sources_and_trade_during_antiquity), [Uluburun shipwreck](https://en.wikipedia.org/wiki/Uluburun_shipwreck), [Kültepe](https://en.wikipedia.org/wiki/K%C3%BCltepe), [Shekel](https://en.wikipedia.org/wiki/Shekel), [Hacksilver](https://en.wikipedia.org/wiki/Hacksilver), [Cowrie](https://en.wikipedia.org/wiki/Cowrie), [Gresham's law](https://en.wikipedia.org/wiki/Gresham%27s_law), [Tally stick](https://en.wikipedia.org/wiki/Tally_stick), [Champagne fairs](https://en.wikipedia.org/wiki/Champagne_fairs), [Lex mercatoria](https://en.wikipedia.org/wiki/Lex_mercatoria), [Hanseatic League](https://en.wikipedia.org/wiki/Hanseatic_League), [Merchant guild](https://en.wikipedia.org/wiki/Merchant_guild), [Negotiable instrument](https://en.wikipedia.org/wiki/Negotiable_instrument), [Letter of credit](https://en.wikipedia.org/wiki/Letter_of_credit), [Usury](https://en.wikipedia.org/wiki/Usury), [Sound Dues](https://en.wikipedia.org/wiki/Sound_Dues), [Staple right](https://en.wikipedia.org/wiki/Staple_right), [Caravanserai](https://en.wikipedia.org/wiki/Caravanserai), [Mississippian copper plates](https://en.wikipedia.org/wiki/Mississippian_copper_plates), [Patrician II: Quest for Power](https://en.wikipedia.org/wiki/Patrician_II:_Quest_for_Power), [Anno 1404](https://en.wikipedia.org/wiki/Anno_1404), [Anno 1800](https://en.wikipedia.org/wiki/Anno_1800), [Mount & Blade](https://en.wikipedia.org/wiki/Mount_%26_Blade), [Mount & Blade: Warband](https://en.wikipedia.org/wiki/Mount_%26_Blade:_Warband), [Kenshi](https://en.wikipedia.org/wiki/Kenshi_(video_game)), [Banished](https://en.wikipedia.org/wiki/Banished_(video_game)), [Victoria 3](https://en.wikipedia.org/wiki/Victoria_3). No abrieron desde aquí (el proxy los rechaza): los wikis de jugadores de fandom (Banished, Kenshi, Mount & Blade, Patrician, Anno 1800) y vic3.paradoxwikis.com; lo de esos juegos es su mecánica general.

**Elaboración** (leídas con curl el 18 de diciembre de 2026). Dwarf Fortress Wiki: [Item quality](https://dwarffortresswiki.org/index.php/Item_quality), [Item value](https://dwarffortresswiki.org/index.php/Item_value), [Decoration](https://dwarffortresswiki.org/index.php/Decoration), [Glaze](https://dwarffortresswiki.org/index.php/Glaze), [Masterwork](https://dwarffortresswiki.org/index.php/Masterwork), [Strange mood](https://dwarffortresswiki.org/index.php/Strange_mood), [Wear](https://dwarffortresswiki.org/index.php/Wear), [Workshop](https://dwarffortresswiki.org/index.php/Workshop), [Work order](https://dwarffortresswiki.org/index.php/Work_order). RimWorld Wiki: [Quality](https://rimworldwiki.com/wiki/Quality), [Mental inspiration](https://rimworldwiki.com/wiki/Inspiration), [Stuff](https://rimworldwiki.com/wiki/Stuff), [Bill](https://rimworldwiki.com/wiki/Bills), [Crafting](https://rimworldwiki.com/wiki/Crafting), [Deterioration](https://rimworldwiki.com/wiki/Deterioration), [Art](https://rimworldwiki.com/wiki/Art), [Production specialist](https://rimworldwiki.com/wiki/Production_specialist). Wikipedia: [Pottery](https://en.wikipedia.org/wiki/Pottery), [Pit fired pottery](https://en.wikipedia.org/wiki/Pit_fired_pottery), [Kiln](https://en.wikipedia.org/wiki/Kiln), [Ceramic glaze](https://en.wikipedia.org/wiki/Ceramic_glaze), [Wood ash](https://en.wikipedia.org/wiki/Wood_ash), [Potter's wheel](https://en.wikipedia.org/wiki/Potter%27s_wheel), [Basket weaving](https://en.wikipedia.org/wiki/Basket_weaving), [Spindle whorl](https://en.wikipedia.org/wiki/Spindle_whorl), [Warp-weighted loom](https://en.wikipedia.org/wiki/Warp-weighted_loom), [Tanning (leather)](https://en.wikipedia.org/wiki/Tanning_(leather)), [Hafting](https://en.wikipedia.org/wiki/Hafting), [Flint knapping](https://en.wikipedia.org/wiki/Flint_knapping), [Cooperage](https://en.wikipedia.org/wiki/Cooperage), [Pole lathe](https://en.wikipedia.org/wiki/Pole_lathe), [Glassblowing](https://en.wikipedia.org/wiki/Glassblowing), [Terra sigillata](https://en.wikipedia.org/wiki/Terra_sigillata), [Mason's mark](https://en.wikipedia.org/wiki/Mason%27s_mark), [Hallmark](https://en.wikipedia.org/wiki/Hallmark), [Masterpiece](https://en.wikipedia.org/wiki/Masterpiece), [Apprenticeship](https://en.wikipedia.org/wiki/Apprenticeship), [Journeyman](https://en.wikipedia.org/wiki/Journeyman), [Guild](https://en.wikipedia.org/wiki/Guild), [Kintsugi](https://en.wikipedia.org/wiki/Kintsugi), [Sumptuary law](https://en.wikipedia.org/wiki/Sumptuary_law), [Craft production](https://en.wikipedia.org/wiki/Craft_production), [Vintage Story](https://en.wikipedia.org/wiki/Vintage_Story), [Stonehearth](https://en.wikipedia.org/wiki/Stonehearth), [Kenshi (video game)](https://en.wikipedia.org/wiki/Kenshi_(video_game)), [Anno 1800](https://en.wikipedia.org/wiki/Anno_1800). No se pudieron abrir desde la red de la sesión la wiki de Vintage Story ni las de Fandom (Kenshi, Stonehearth, Going Medieval, Banished, Anno), y la página de Wikipedia de Going Medieval y de Banished no respondió: lo que se dice de Kenshi, Stonehearth, Going Medieval, Banished y Anno sale de la memoria, y de Vintage Story, de su artículo en Wikipedia. La API de Wikipedia limitó los pedidos ("too many requests"); se leyeron las páginas comunes.

**Fase 9: guerra y diplomacia** (leídas el 23 de diciembre de 2026). Wiki de Dwarf Fortress: [Siege](https://dwarffortresswiki.org/index.php/Siege). Wiki de RimWorld: [Goodwill](https://rimworldwiki.com/wiki/Goodwill), [Raid](https://rimworldwiki.com/wiki/Raid), [Downed](https://rimworldwiki.com/wiki/Downed). La wiki de Crusader Kings III (ck3.paradoxwikis.com) no se pudo abrir desde la sesión; lo de Crusader Kings, Going Medieval, Battle Brothers y Frostpunk 2 es conocimiento general de esos juegos.
**Magia y dioses** (23 de diciembre de 2026). Leídas: RimWorld Wiki, [Psycasts](https://rimworldwiki.com/wiki/Psycasts) y [Anomaly](https://rimworldwiki.com/wiki/Anomaly); PC Gamer, [Tarn Adams sobre el sistema de magia](https://www.pcgamer.com/dwarf-fortress-creator-tarn-adams-talks-about-simulating-the-most-complex-magic-system-ever) y [la actualización de mito y magia](https://www.pcgamer.com/games/sim/holy-crap-its-happening-dwarf-fortress-gets-its-first-myth-and-magic-update-later-this-year-bringing-each-players-world-its-own-procedural-magic-system/). La wiki de Dwarf Fortress respondió 429 (demasiados pedidos): lo de dioses, templos, profanación, vampiros, licántropos, nigromantes y artefactos sale de lo que ya sabíamos y de las páginas citadas en la fase 3 ([deidades](https://dwarffortresswiki.org/Deity), [templos](https://dwarffortresswiki.org/Temple), [criaturas nocturnas](https://dwarffortresswiki.org/Night_creature)).
