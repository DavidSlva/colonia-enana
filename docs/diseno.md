# Diseño general del juego de enanos: de la Edad de Piedra al futuro

Dec 18, 2026 · @David Silva

## Visión y pilares

Un simulador de colonia enana para celular que mezcla el mundo de Dwarf Fortress con la jugabilidad de RimWorld: un mundo vivo, con historia y eventos casi tan profundos y azarosos como los de Dwarf Fortress, que se juega con la claridad y el control de RimWorld desde la pantalla de un teléfono. Una sola civilización recorre el camino desde clanes de la Edad de Piedra hasta una era futurista, y cada era se gana con mucho esfuerzo. La historia no está escrita: surge de las decisiones del jugador, de la semilla del mundo y de lo que hace cada enano.

Cinco pilares guían cada decisión de diseño:

1. **Mundo como Dwarf Fortress.** Mundo, historia previa, pueblos, criaturas y eventos generados con mucho detalle; el resto del mundo sigue viviendo mientras juegas, y casi cualquier cosa puede pasar.
2. **Jugabilidad como RimWorld.** Se ve quién es cada enano y por qué se siente como se siente, se dan prioridades y órdenes directas, y cada evento llega con la información necesaria para decidir.
3. **Historia emergente, no guion.** No hay eventos fijos como “la Revolución Industrial”. Hay condiciones (excedente de comida, carbón, ciudades densas, escritura) y, cuando se cumplen, la sociedad puede dar el salto, o no.
4. **Avanzar cuesta mucho.** Cada era exige sostener a la vez población, conocimiento, energía, materiales y estabilidad. Retroceder (colapsos, edades oscuras) es posible y forma parte de la historia.
5. **Todo se genera y todo es reproducible.** Mundo, culturas, historia previa, eventos y descubrimientos salen de una semilla. Misma semilla y mismas decisiones dan la misma historia.
6. **Hecho para el celular.** Partidas que se juegan en ratos cortos, pausa automática cuando pasa algo importante, y una interfaz que se maneja con el pulgar.

El juego toma ideas de mecánicas de otros juegos, pero sus razas, dioses, nombres, tecnologías y textos son propios.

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
- **Cartas de evento.** Cada evento importante pausa el juego y muestra una carta: qué pasó, quién está involucrado, por qué (su causa en el mundo) y, si hay, opciones.

### Ritmo en el celular

- Velocidades 1×, 2×, 3× y pausa; pausa automática ante eventos que el jugador elige.
- Sesiones de 5 a 15 minutos deben dejar algo resuelto: una cosecha, una construcción, un evento.
- Un “avance rápido de temporada” para cuando la colonia está estable, que se detiene solo ante cualquier evento importante.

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

Lo que se conserva siempre entre eras son los propios enanos, sus linajes, la crónica, las ruinas y los artefactos. Lo que cambia son las herramientas, las instituciones y la escala a la que juega el jugador.

## Árbol tecnológico no lineal

El conocimiento es una red de descubrimientos que viven dentro de enanos y libros; el jugador orienta la investigación, pero lo que se descubre, cuándo y quién lo descubre depende de las condiciones del mundo y del azar.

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

1. **Detalle completo:** el asentamiento activo, con un tope de unos 150 a 200 enanos simulados uno por uno. *(Superado: la decisión "Escala: muchísimos colonos" en `docs/decisiones.md` sube el tope a 500 en detalle (N0) más 10 000 en simulación gruesa (N1). Manda la decisión.)*
2. **Figuras históricas:** líderes, héroes, sabios y enemigos de otros lugares. Tienen nombre, rasgos y biografía, pero se simulan con eventos de años, no de minutos.
3. **Poblaciones:** el resto del mundo, como números por cultura, oficio y clase. Cuando alguien de una población se vuelve importante (migra a tu colonia, lidera una revuelta), se genera como individuo con una historia coherente con su origen.

El control es el de RimWorld (prioridades, órdenes directas y reclutar), pero cada enano conserva la vida interior de Dwarf Fortress: puede negarse si su estrés o sus valores lo empujan a ello, y sus decisiones propias generan historias.

## Sociedad: religión, política, economía, guerra y ciencia

Las instituciones no se “construyen” con un botón: surgen cuando los enanos las necesitan y las sostienen, y el jugador decide cómo encauzarlas.

### Religión

- Cada cultura empieza con espíritus o dioses generados a partir de “esferas” (la piedra, el fuego, la muerte, la herrería, la profundidad), con mitos escritos por gramáticas.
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

### Ciencia y cultura

- La ciencia es el sistema de descubrimientos de la sección anterior, sostenido por instituciones (escuelas, archivos, academias).
- Cada cultura tiene un idioma generado (sonidos, raíces, reglas para nombres), arte, oficios preferidos y valores colectivos, que son el promedio vivo de los valores de sus enanos y por eso cambian con las generaciones.

## Generación procedural: mundo, historia, culturas y eventos

Todo el contenido sale de reglas y datos, en cinco capas que se generan en orden y quedan guardadas.

1. **Mundo físico.** Capas de elevación, temperatura, lluvia, drenaje y vulcanismo; luego ríos, lagos, biomas y capas geológicas, siguiendo el orden que usa Dwarf Fortress ([wiki](https://dwarffortresswiki.org/index.php/DF2014:World_gen)). Para un juego de enanos se agregan capas subterráneas: cavernas, ríos ocultos, vetas, bolsas de gas y el mar de magma. Los minerales siguen la geología, así que dónde hay estaño o carbón tiene lógica y decide la historia.
2. **Pueblos y culturas.** Varios pueblos enanos con valores, idioma, estética, dioses y oficios distintos, y otros pueblos o criaturas (ver preguntas). Cada cultura nace del bioma donde aparece: un clan de cavernas húmedas no piensa igual que uno de montañas volcánicas.
3. **Historia previa.** Antes de empezar, el juego simula entre 200 y 1000 años a baja resolución: pueblos que crecen, migran, guerrean, descubren y caen. El resultado son ruinas, artefactos, rencores antiguos, linajes y saber perdido que el jugador encuentra al jugar.
4. **Eventos.** Cada evento es un dato con precondiciones sobre el estado del mundo, una probabilidad, consecuencias y posibles eventos siguientes (cadenas). Ejemplo: “Epidemia en la ciudad” exige densidad alta y poca higiene; si un sabio con medicina está vivo, la cadena puede terminar en un descubrimiento.
5. **Textos.** Crónicas, mitos, biografías, nombres y canciones se escriben con gramáticas de reemplazo, como en Caves of Qud ([Grinblat y Bucklew](https://pcgworkshop.com/archive/grinblat2017subverting.pdf)). En la historia previa lejana se puede rellenar la causa de un hecho con lo que ya existe; en la historia jugable las causas son siempre reales.

### El director de eventos

Un director, parecido al narrador de RimWorld ([wiki de RimWorld](https://rimworldwiki.com/wiki/AI_storyteller)), mira tensión, riqueza, muertes recientes y tiempo desde el último golpe, y elige qué eventos con precondiciones cumplidas se disparan. La diferencia con RimWorld es que el director no inventa amenazas: solo puede escoger entre lo que el mundo ya hace posible (un ejército que existe, una enfermedad que existe), así que todo tiene causa dentro del mundo.

### La crónica

Todo hecho relevante queda en un registro consultable por persona, lugar, pueblo y año, como el modo Leyendas de Dwarf Fortress. Es lo que el jugador lee, comparte y recuerda.

## Mundo vivo y catálogo de eventos

El corazón del juego es que el mundo no espera al jugador: fuera de la colonia hay gente, pueblos y criaturas con biografía que siguen viviendo, y lo que hacen llega a la colonia como eventos con causa.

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
| Criaturas | Bestias de las profundidades generadas con cuerpo, poderes y biografía propios; maldiciones lanzadas por dioses ofendidos; muertos que no fueron enterrados como corresponde. Dwarf Fortress genera criaturas así a partir de la historia del mundo ([wiki, criaturas nocturnas](https://dwarffortresswiki.org/Night_creature)) | Historia previa, religión, profundidad excavada (depende de la pregunta sobre magia) |
| Externos | Caravanas, migrantes, refugiados de una guerra lejana, enviados, espías, ladrones de artefactos, asedios | Pueblos y figuras del mundo vivo |
| Descubrimientos | Ruinas con saber perdido, artefactos antiguos, una veta nueva, un pueblo desconocido | Historia previa y exploración |
| De era | Resistencia del orden viejo, revoluciones, colapsos, edades doradas | Los cinco medidores de la sociedad |

### Volumen de contenido

Para acercarse a la variedad de Dwarf Fortress hace falta mucho contenido, construido de a poco: unas 40 plantillas para que la Era de la Piedra Viva se sienta viva, y varios cientos al final, repartidas entre eras. Los generadores (criaturas, dioses, nombres, textos) multiplican esa variedad sin escribir cada caso a mano.

## Sucesos raros y una historia que no se repite

Pedido de David (18 de diciembre de 2026): que el mundo tenga muchísimos sucesos raros que **puedan** pasar, plausibles como en la vida real, con harta variedad pero **poco frecuentes**, de modo que cada partida sea distinta de la otra; un sinfín de posibilidades que no necesariamente ocurren y que, cuando ocurren, nacen de la historia, de las decisiones tomadas y de la suerte o la mala suerte. Decisión completa en `docs/decisiones.md` (2026-12-18, "Sucesos raros").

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

- **Fase 6 (en curso, crónica y textos): nada que la frene.** Los sucesos raros se anotan con el tipo `Otro` o `Carta` hasta que exista uno propio; se pide para después un tipo de hecho "Rareza" (firma y marca de suerte).
- **Fase 6d, nueva: Sucesos raros** (después de cerrar la 6; puede ir en paralelo con la 6b y la 6c, porque toca módulos distintos: eventos y crónica, no agua ni mapa). El motor (piezas, riesgo por exposición, presupuesto, firmas, ganchos, flujo `rarezas`), la carta con "¿Por qué?", rareza y sello de suerte, el hecho en la crónica y el relato en la tradición, las peculiaridades del lugar en el mundo generado y como rumor al elegir lugar, el catálogo de la Piedra Viva y el Asentamiento (unos 30 detonantes) y la prueba de la huella. *Lista cuando:* en 100 semillas el parecido medio de las huellas es ≤ 0,25, la mitad de las semillas tiene al menos 3 sucesos raros propios, ninguna cláusula del "¿Por qué?" es falsa y el costo en el teléfono está dentro de la meta.
- **Fase 6b (agua):** suma detonantes de agua (crecida rara, charca que se seca de golpe, hundimiento por acequia).
- **Fase 7 (sociedad):** la familia social completa (pleitos, herencias, modas, ideas compartidas, falsos herederos) y ganchos de leyes y propiedad.
- **Fase 8 (historia previa y director):** ganchos que vienen de la historia previa (ruinas, objetos, rencores) y peculiaridades del mundo que nacen de lo que pasó antes; el director y los sucesos raros comparten la separación entre golpes.
- **Fase 9 (guerra):** sucesos raros de guerra (un desertor que vuelve, un ejército que se pierde en la nieve).
- **Fases 10 y 11:** el catálogo de cada era (Bronce a Estrellas Profundas), con los ejemplos de arriba como punto de partida.

### Lo primero que se puede implementar

1. **La prueba de la huella**, antes que el motor: mide hoy cuán distintas son 100 semillas y deja la línea base.
2. **El motor mínimo** en `src/core/events/rarezas/` con datos en `src/content/rarezas.ts`: riesgo por exposición, presupuesto, firmas y el sello de suerte, con **seis sucesos** de la Piedra Viva que usan solo lo que ya existe (la madera que brilla, el invierno que tronó, el ciervo que se quedó, lo que trajo el niño de la caverna, el gas en la veta, la piedra que atrae el hierro). Cambia de verdad lo que pasa en una partida larga y no depende del agua, la sociedad ni la historia previa.

## RNG con semilla y determinismo

La misma semilla y las mismas decisiones del jugador deben producir exactamente la misma historia, en cualquier teléfono; eso permite compartir mundos, repetir partidas y encontrar errores.

- **Un generador propio, nunca el azar del navegador.** Un generador pequeño y conocido (por ejemplo PCG32 o xoshiro128\*\*) implementado en el código, en vez de `Math.random()`, que no se puede sembrar.
- **Flujos separados.** Cada subsistema (terreno, historia previa, eventos, nacimientos, cada enano) tiene su propio flujo de azar, derivado de la semilla y de un identificador estable. Así, agregar un sistema nuevo no cambia el mundo que generaba una semilla antigua.
- **Matemática predecible.** En la simulación, preferir enteros o punto fijo y evitar funciones como seno o potencias del motor, que pueden variar entre navegadores. Factorio, que depende de una simulación idéntica en cada máquina, advierte que cualquier comportamiento impredecible que se cuele termina en partidas que divergen ([Factorio](https://factorio.com/blog/post/fff-76)).
- **Orden fijo.** Los enanos y eventos se procesan siempre en el mismo orden (por id), nunca según el orden de un objeto o de la llegada de una promesa.
- **Guardado = semilla + estado + registro de decisiones.** Con el registro se puede reproducir una partida entera, útil para depurar y para “ver la historia de nuevo”.
- **Semillas compartibles.** Un código corto que otro jugador ingresa para jugar el mismo mundo.
- **Pruebas automáticas.** Una prueba genera un mundo con una semilla fija, avanza N años y compara el resultado con uno guardado; si cambia sin querer, la prueba falla.

## Dificultad y fracaso

Llegar a la última era debe ser raro: la meta es que la mayoría de las historias se estanquen, retrocedan o caigan en algún punto, y que eso sea interesante en vez de frustrante.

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

Niveles de dificultad propuestos: velocidad del coste de complejidad, ritmo del director de eventos (calmo, clásico, caótico, inspirado en los narradores de RimWorld) y si el saber se puede perder del todo o queda “semi-recordado”.

## Qué es viable en un celular

Todo lo anterior cabe en una web app para celular si se cuidan tres cosas: cuánto se simula en detalle, dónde corre la simulación y cómo se muestra la información.

| Tema | Decisión propuesta |
| --- | --- |
| Dónde corre | La simulación en un Web Worker, separada de la pantalla, para que la interfaz no se trabe |
| Escala | Asentamiento activo de 150 a 200 enanos en detalle (hoy 500 N0 + 10 000 N1: ver la decisión "Escala" en `docs/decisiones.md`); mundo de unas 65 × 65 regiones (el tamaño “pequeño” de Dwarf Fortress; hoy 40 × 56 celdas: ver la fase 4); el resto, figuras históricas y poblaciones |
| Mapa local | Hoy 128 × 128 × 10 (unos 60 bytes por casilla, 10 MB). Crece con las eras hasta 384 × 384 × 64 guardado por bloques de 16 × 16 × 1 que duermen: lo que nadie tocó no ocupa memoria ni guardado, los caminos usan una ventana fija y el dibujo va por mosaicos de la pantalla. Meta: 20 MB típicos y 56 como mucho en la última era, el mismo costo por tick y 60 fps (ver "Varias ciudades y mapas grandes") |
| Varias ciudades | Se mira una ciudad a la vez, simulada entera; las demás (hasta 12) duermen como resúmenes de unos 3 KB que avanzan una vez por día y despiertan en menos de 300 ms. A diferencia de RimWorld, que simula todos sus mapas abiertos, el costo no crece con la cantidad de ciudades |
| Historia previa | Entre 200 y 1000 años, con meta de menos de un minuto de generación y una pantalla que muestre la crónica mientras se escribe |
| App cerrada | Una web app no puede simular mientras está cerrada: el navegador detiene su código en segundo plano y la sincronización periódica puede no ocurrir nunca ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_Web_Apps/Guides/Offline_and_background_operation)). Al abrir, se calcula el tiempo transcurrido y se avanza en modo resumido |
| Guardado | IndexedDB, guardado automático frecuente y exportación de partida a archivo. Con mapas grandes y varias ciudades, guardado por partes: solo los bloques tocados y, en cada autoguardado, solo los que cambiaron (meta: menos de 150 KB por autoguardado) |
| Contenido | Descubrimientos, eventos, culturas, gramáticas y materiales en archivos de datos (JSON), no en código, para crecer sin reescribir |
| Interfaz | Mapa por niveles de profundidad con gestos; listas y fichas de enanos; crónica tipo línea de tiempo; notificaciones que se pueden filtrar |
| Batería | Pausa automática al salir, velocidad de simulación limitada y menos detalle cuando la pantalla está en segundo plano |

La regla de diseño: cada sistema nuevo debe mostrar su estado en una pantalla de celular. Si no se puede explicar en una ficha o una notificación, se simplifica.

## Agua, viento y energía

Pedido de David (18 de diciembre de 2026): que el agua, la pesca, el viento y la energía sean mecánicas de verdad, con riego, pozos, molinos, norias y lo que de ahí salga. Hoy el agua es una casilla quieta: las charcas y bolsas solo hacen rendir a un huerto a 3 casillas, no se gastan, no se beben y no fluyen. La decisión completa, con lo que hacen otros juegos, está en `docs/decisiones.md` ("Agua, viento y energía", 2026-12-18).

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

- **Fase 6 (en curso, crónica y textos): nada.** Solo se piden a la crónica dos tipos de hecho para después ("la charca de X se secó", "la galería se anegó").
- **Fase 6b, nueva: Agua viva** (después de cerrar la 6, antes de la 7). Cuencas con nivel y sequía, beber y sed ligera, pozo, acequia trazada, pesca con arpón y nasa (peces según el tamaño de la cuenca), aguas que se hielan en invierno, cisterna si alcanza, crecida de la vega, filtraciones con aviso, humo y chimeneas, viento del lugar en la tarjeta. Es la Piedra Viva y el Asentamiento: los dos que ya se juegan. *Lista cuando:* en el desierto una charca se seca en el verano, la colonia lo ve venir (aviso y tarjeta) y responde (pozo, acequia o mudar huertos), y en ningún lugar una galería se anega sin aviso previo; costo medido en el teléfono dentro de la meta.
- **Fase 7 (sociedad):** el agua da conflictos: de quién es el pozo o la nasa, turnos de riego, una "ronda del agua" como institución que reparte las acequias en sequía.
- **Fase 10 (eras 3 a 6):** cigoñal, noria de tiro, tornillo de agua, rueda hidráulica, acueducto, presa, compuertas, molino de viento, muelas y fuelles movidos, bombas de mina; la fuerza entra al medidor de energía.
- **Fase 11 (eras 7 a 9):** vapor por carbón o magma, humo industrial, agua sucia, electricidad por barrios, acumuladores.

### Lo primero que se puede implementar

Las **cuencas con nivel y la sequía que las baja**, en `src/core/systems/` como un sistema diario nuevo, con la tarjeta de la cuenca y la franja de agua de huertos que ya existen leyendo "seca o no". No toca caminos ni trabajos, cambia de verdad el desierto y el verano seco, y es la base de todo lo demás (pozo, acequia, pesca y ruedas leen el nivel de una cuenca). La pesca va justo después: es una cuenta por cuenca y un puesto de una casilla.

## Varias ciudades y mapas grandes

Pedido de David (18 de diciembre de 2026): que el pueblo pueda tener **varias ciudades en el mismo mundo**, que compartan y muevan recursos y personas, comercien entre ellas y respondan a una ciudad principal, con los problemas que eso trae (una ciudad que quiere irse), y que el **mapa local sea más ancho y más hondo** que los 128 × 128 × 10 de hoy, para que una colonia con miles de habitantes tenga dónde construir, excavar y sacar recursos, sin perder la escala ya medida en su teléfono (500 N0 + 10 000 N1: media 0,30 ms por tick, máximo 2,8 ms; dibujo a 60 fps). La decisión completa está en `docs/decisiones.md` ("Varias ciudades y mapas grandes", 2026-12-18). Responde la pregunta abierta 2.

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
5. **Despertar determinista y barato.** El mapa de la ciudad dormida es el que tenía al dormirse (sus bloques tocados, guardados aparte). Lo que avanzó dormida se aplica al despertar: las **obras de sueño** (si dormida "excavó 300 casillas y puso 3 huertos", un constructor con reglas fijas y su semilla las pone junto a lo que ya había, repartido en los primeros ticks) y la gente (quiénes murieron se elige por edad con su flujo; los nacidos se crean desde la estadística de la cohorte, como al subir de N1 a N0). Meta: despertar en menos de 300 ms en el teléfono. **Prueba de fidelidad:** una ciudad que pasa un año dormida y una que pasa el mismo año despierta, con la misma semilla, deben terminar a menos de 15 % en población y comida. Mirar cambia el detalle, no las reglas.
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

**Costo por tick y de dibujo.** La meta es la misma de hoy en el mapa más grande: con 500 N0 + 10 000 N1, **media ≤ 0,5 ms y máximo ≤ 4 ms** por tick (el presupuesto es 6 ms; hoy, 0,30 y 2,8), y 60 fps. Se cumple porque lo que crece con el mapa sale de los bucles: los N1 no dependen del área; los caminos tienen su ventana y su tope de expansión (ya existe: "búsquedas con costo acotado"); la conectividad se rehace por bloque, solo en los despiertos; los barridos van por resúmenes y tajadas; generar bloques nuevos, a lo sumo 2 por tick (unos 0,5 ms); despertar una caverna, por tajadas. Las ciudades dormidas cuestan unas pocas decenas de operaciones por día cada una (12 ciudades, menos de 0,05 ms al día) y las caravanas, una cuenta por hora. Lo que sí sube es el **largo de los caminos** (un mapa de 384 tiene viajes de 400 casillas): por eso los N0 prefieren trabajos de su **barrio** (un grupo de bloques de 64 × 64) y el almacén más cercano, como hoy prefieren lo alcanzable. Cada fase que toque esto se cierra midiendo con `bench.html` en el teléfono de David, con un mapa de la era más grande de esa fase.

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

- **Fase 6 (en curso): nada de código.** Solo se pide a la crónica que cada hecho pueda llevar la ciudad donde pasó (hoy hay una sola: la 0), para no tener que migrar después.
- **Fase 6c, nueva: mapa hondo y ancho (motor).** Después de la 6b y antes de la 7. Bloques de 16 × 16 × 1 que duermen, marco fijo de 384 × 384 × 64 con ventana abierta, generador por bloque, ventana de caminos, barridos por resumen, dibujo por mosaicos y ventana visible, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra", con los tamaños de la Piedra Viva y el Asentamiento. *Lista cuando:* una partida de 192 × 192 × 24 con 500 N0 + 10 000 N1 cumple media ≤ 0,5 ms y máximo ≤ 4 ms en el teléfono de David, dibuja a 60 fps, y guardar a mitad y seguir sigue siendo igual a no guardar.
- **Fase 7 (sociedad):** las caravanas de comercio con clanes vecinos usan el mismo objeto caravana; las leyes y el gobierno valen para todas las ciudades.
- **Fase 7b, nueva: varias ciudades.** Expedición, aldea hija, ciudad dormida con tasas aprendidas, despertar con obras de sueño, envíos y mudanzas, caravanas con riesgo, apego con sus tramos y peticiones, gobernador, encargo y tributo, la lengua que deriva. *Lista cuando:* la prueba de fidelidad pasa (un año dormida y uno despierta quedan a menos de 15 %), despertar cuesta menos de 300 ms en el teléfono, y en una partida larga una ciudad hija pide algo sin que nadie lo haya programado como evento fijo.
- **Fase 8 (historia previa):** ciudades viejas del propio pueblo, en ruinas o vivas, que se pueden reclamar.
- **Fase 9 (guerra):** independencia, guerra civil, sofocar o dejar ir, volver a unirse, conquistar.
- **Fase 10 (eras 3 a 6):** topes de ciudades y de mapa por era, moneda y mercaderes, ciudades libres, caverna honda y Mar de Brasa.
- **Fase 11 (eras 7 a 9):** túneles de vapor, telégrafo y la ciudad como unidad del juego.

### Lo primero que se puede implementar

Una **prueba de rendimiento antes que el juego**: sumar a `bench.html` un mapa de 192 × 192 × 24 y uno de 384 × 384 × 56 casi vírgenes, medir en el teléfono de David la memoria y el costo por tick con el diseño de hoy y con un `GameMap` por bloques. No cambia nada de lo que se juega, no choca con la fase 6 y dice con números si la ventana de caminos y los bloques bastan. En paralelo, sin tocar el mapa, se puede escribir la **ciudad dormida** en el núcleo (resumen, paso diario con tasas aprendidas y despertar) y su prueba de fidelidad, durmiendo y despertando la colonia de siempre: es la pieza de la que dependen todas las ciudades.

## Construcción: lo hacen ellos, decides tú

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Me gusta la idea de que las cosas básicas se puedan construir automáticamente, que ellos mismos vayan decidiendo dónde colocarlas, que de repente de manera inteligente definan habitaciones y cosas así, y que ellos se vayan acomodando automáticamente ahí dentro de la ciudad, y que decisiones que ya sean más trascendentales sean mías. Que por ejemplo, lo que tú mencionaste, si es que ellos quieren hacer cosas, que lo sugieran."* Y después: *"me interesaría que eso quedara en una fase temprana para poder empezar a ver cómo es"*. Decisión completa en `docs/decisiones.md` ("Construcción: lo hacen ellos, decides tú", 2026-12-18).

### La idea en una frase

Las obras se reparten en **tres manos**: lo **básico** que responde a una necesidad que se puede medir (dónde dormir, dónde guardar, el humo, lo roto, los muertos) lo hacen **solos**, eligiendo el sitio con reglas de vecindad que el jugador puede leer; lo **intermedio** lo **proponen** con una carta que dice quién lo quiere, dónde y por qué ("Bruni quiere un rincón de tallado junto a la hoguera: hoy camina 40 casillas por piedra"), y el jugador lo acepta, lo mueve o lo rechaza; lo **trascendental** (un barrio, un templo, una muralla, un molino caro, sellar una mina) lo **decide el jugador**, aunque los enanos puedan pedirlo. Un ajuste de tres niveles dice cuánto hacen solos. Todo lo que hicieron solos se ve, se explica y se deshace con un toque.

### Qué hay hoy en el código

Hoy no hay muebles ni habitaciones. El "lugar" es un cupo abstracto: 10 más uno por cada 8 casillas excavadas bajo tierra (`housingFor` en `people/life.ts`), que solo frena los nacimientos. Todos duermen donde caen y reciben "Durmió sobre la piedra pelada" (−4); "Durmió en una buena cama" (+3), "Una sala digna de los ancestros" (+5) y "Le pesa vivir entre escombros" (−4) ya existen en `people/data.ts` marcados como pendientes ("camas", "salas y belleza"). La hoguera (`Tile.Hearth`) la pone el jugador; tallar herramientas junto a ella (`stoneage.ts`) y juntar tallos para el fuego ya son automáticos cuando falta. Los entierros son automáticos y se cavan donde cayó el muerto (`burial.ts`). Las marcas del jugador (`Mark`: excavar, escalera) y los huertos son órdenes. La comida está en un almacén global (`sim.stock`) que se pudre según el lugar (`lugar.ts`), y la "Despensa de roca" (`almacen`) ya baja lo que se pudre. Es decir: **el primer automatismo ya existe** (tallar y juntar combustible cuando falta), y esta sección lo vuelve una regla general.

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

David pidió verlo pronto. Por eso entra **apenas se cierre la fase 6**, como la próxima fase, antes o al mismo tiempo que la 6b, con un primer tramo chico que se vea en el juego en pocos días:

- **Fase 6 (en curso): nada de código.** Solo se pide a la crónica un tipo de hecho "Obra" (quién, qué, dónde) para después; mientras, se anota con `Otro`.
- **Fase 6a, nueva: Se acomodan solos** (la próxima después de cerrar la 6; puede ir en paralelo con la 6b: toca `jobs.ts` y la tarjeta de casilla, que la 6b también toca, así que se coordinan en el tablero de trabajos y en `place-ui.ts`).
  - **Tramo 1 (pocos días, lo primero que se ve):** el bloque `obras` y su contenido; **jergones y nichos para dormir** cavados solos con su fantasma, su "por qué" y Quitar / No aquí; **habitación deducida** (dormitorio de familia o común); **reparto diario de camas** (parejas, niños con su madre, ancianos al fuego); "Durmió en una buena cama" deja de estar pendiente y "Durmió sobre la piedra pelada" sale solo si de verdad falta lugar; "su lugar" en la ficha; el ajuste de tres niveles; y **una** carta de propuesta (el rincón de tallado junto a la hoguera) para probar Sí / Mover / No. *Listo cuando:* en una partida de 30 días sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo; ninguna obra sola pisa una marca, un huerto ni una zona prohibida, ni corta un camino; y el costo cumple la meta.
  - **Tramo 2:** despensa, montón de leña, tumbas apartadas, paso ancho y reparar; comedor y talleres deducidos; las cartas de la tabla de la Piedra Viva y el Asentamiento; deseos en Pendientes; calidad en cuatro tramos con "sala digna" y "entre escombros"; lente de cuartos; hechos de obra en la crónica y nombres en la lengua. *Lista cuando:* en 10 semillas de 2 años sin órdenes de obra la colonia tiene despensa, dormitorios por familia y tumbas apartadas; ninguna causa de una tarjeta o carta de obra es falsa (se vuelve a evaluar en la prueba); y en una partida del Asentamiento el jugador recibe entre 2 y 6 propuestas por estación.
- **Fase 6b (agua):** chimenea sola por humo, pozo y acequia corta como cartas, dormitorios lejos de cuencas.
- **Fase 6c (mapa):** barrios de 64 × 64 y resúmenes por bloque para el planificador.
- **Fase 6d (sucesos raros):** las habitaciones como lugares de las piezas; ganchos de propuestas rechazadas.
- **Fase 7 (sociedad):** rango y rasgos en el reparto (envidia, codicia, austeridad), el líder y sus exigencias con causa, deseos que pesan en la legitimidad, lugar de ritos y templo como obra tuya pedida por los creyentes.
- **Fase 7b (varias ciudades):** obras de sueño con este planificador, autonomía por ciudad según el gobernador, peticiones de la ciudad tibia.
- **Fase 10 (eras 3 a 6):** casas en barrios marcados, zonificación que crece sola, obras de gremio.
- **Fase 11 (eras 7 a 9):** barrios y servicios como unidad.

### Lo primero que se puede implementar

**Jergones y nichos que cavan solos.** Un sistema diario en `src/core/systems/obras.ts` con su contenido en `src/content/obras.ts`: cuenta quién durmió en el suelo, elige con las reglas de sitio un nicho junto a la galería más cercana al calor de una hoguera (sin pisar marcas ni huertos, sin cortar caminos), crea el trabajo de cavar y poner el jergón (oficio construcción, como el entierro), y reparte los lugares una vez por día. Usa solo lo que ya existe (hogueras, regiones de caminos, tablero de trabajos, pensamientos pendientes), se ve en el juego en la primera noche de una partida nueva y es la base de todo lo demás: despensa, talleres, cartas y obras de sueño usan el mismo planificador.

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

Al escribir estas fichas no hay código de la 6a en el repositorio, así que todo está **pendiente**. Al cerrar, el agente de vista marca cada fila con una captura (de noche en el día 1 y en el día 10 de una partida sin órdenes, y con el fantasma a la vista). Una fila de tramo 1 sin hacer y sin justificación en `docs/decisiones.md` es P0 (cimiento 19).

| Id | Qué tiene que verse | Tramo | Cómo se comprueba | Estado |
| --- | --- | --- | --- | --- |
| V6A-01 | Jergones en el mapa, bajo los que duermen | 1 | Captura de noche, día 10 | Pendiente |
| V6A-02 | Pose acurrucada en la piedra distinta de la pose en jergón | 1 | Capturas de noche, día 1 y día 10, lado a lado | Pendiente |
| V6A-03 | Corro del fuego: jergones comunes en la luz, ninguno pegado a la hoguera | 1 | Captura junto a la hoguera | Pendiente |
| V6A-04 | Rincón y nicho cavados con su jergón; la tarjeta de casilla dice de quién, quién lo cavó y por qué ahí | 1 | Captura de la tarjeta | Pendiente |
| V6A-05 | "Su lugar" en la ficha, que lleva la cámara al jergón | 1 | Captura de la ficha | Pendiente |
| V6A-06 | Fantasma de puntos un día antes, con línea en la barra y contador | 1 | Captura al atardecer | Pendiente |
| V6A-07 | Tarjeta del fantasma con ¿Por qué? y ¿Por qué aquí? verdaderos, y Quitar y No aquí de 44 px | 1 | Captura en 384 px; la prueba vuelve a evaluar la causa | Pendiente |
| V6A-08 | "No aquí" visible (rayado) y "Permitir" en la tarjeta de casilla | 1 | Captura | Pendiente |
| V6A-09 | Aviso cuando no hay dónde construir, con causa | 1 | Partida armada con todo prohibido | Pendiente |
| V6A-10 | Momento de la primera obra sola (tira, Ver, pista) | 1 | Captura del día del primer fantasma | Hecho (cierre 6a: momento de la 6e, pista `pista_obras`) |
| V6A-11 | Momento de la primera noche propia, con brillo de un día | 1 | Captura del alba siguiente | Hecho (cierre 6a) |
| V6A-12 | Hechos en la crónica: primera obra sola, primer lugar propio, pareja que estrena nicho | 1 | Lector de la crónica tras 30 días | Pendiente (si el tipo "Obra" no está, va con `Otro` y se registra) |
| V6A-13 | Carta del rincón de tallado con su fantasma y Sí / Mover / No; tras el Sí, el rincón en el mapa y quien lo pidió tallando allí | 1 | Capturas de la carta y del rincón | Hecho (cierre 6a; tallan allí todos los que tallan, no solo quien lo pidió) |
| V6A-14 | Ajuste de tres niveles en el menú y al pie de la primera carta, y el ícono de la barra que lo muestra | 1 | Captura | Hecho (cierre 6a) |
| V6A-15 | La mudanza con motivo, en la barra | 1 | Partida con una unión | Pendiente |
| V6A-16 | "Aquí dormía": jergón enrollado y rincón vacío unos días | 1 | Partida con una muerte | Pendiente |
| V6A-17 | Pensamiento "Durmió en el corro, entre todos" en el panel de ánimo | 1 | Captura del ánimo | Pendiente |
| V6A-18 | Jergón aplastado que se rehace; jergón quemado | Después | — | Deuda |
| V6A-19 | Lente de cuartos; función "revuelta" con su motivo | Después (tramo 2) | — | Deuda |
| V6A-20 | Nombre en la lengua del primer rincón; Mover y Así no; deseos en Pendientes | Después (tramo 2) | — | Deuda |
| V6A-21 | La vela de medianoche; hierba olorosa contra bichos; cortina; mito de la primera cama en la tradición | Después (tramo 2 o 6e) | — | Deuda |

## Descubrimientos que se ven

Pedido de David (18 de diciembre de 2026), en sus palabras: *"Me interesa también que dentro del juego, por ejemplo, cosas que se vayan mejorando, obviamente quizá no vamos a poder abarcar todo, pero que siempre hayan agentes de diseño, que si por ejemplo se descubre algo nuevo, en la UI se pueda ver algo de eso. Por ejemplo, que se descubre que se puede mover cosas con... Se descubre la rueda, por ejemplo. Que eso implique que de repente no se vayan carruajes, donde se vayan moviendo cosas. Y eso introduce mecánicas nuevas [...] que cada punto tenga una historia súper, súper profunda. Y que además, en la medida de lo posible, que siempre ojalá se vaya colocando cosas nuevas en la UI, en la vista, sobre lo nuevo que se está haciendo. Por ejemplo, si es que se elimina la hoguera y se empiezan a hacer cocinas a leña [...]"*. Decisión completa en `docs/decisiones.md` ("Descubrimientos que se ven", 2026-12-18) y cimiento 19.

### La idea en una frase

**Lo que se sabe se ve, cambia lo que hacen y tiene quién y por qué.** Cada descubrimiento (y cada mejora, obra o máquina nueva) deja algo en la vista o en la interfaz (un objeto, una obra, una herramienta en la mano, una manera distinta de moverse o un dato que la pantalla antes no sabía), trae una **mecánica** (una decisión, una conducta, un riesgo o un uso nuevo; nunca solo un número), **reemplaza** algo viejo de forma visible y con transición, guarda su **historia** (quién tuvo la idea, cómo la nombró la colonia, qué cuenta la crónica, qué mito queda) y tiene un **momento** en pantalla la primera vez, corto y sin abrumar. Así, una captura de la colonia dice qué sabe, como en Age of Empires se sabe la edad de un rival con solo ver sus edificios, pero aquí lo dice lo que de verdad se descubrió, no una etiqueta de era.

### Qué hay hoy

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
- **Fase 6 (en curso): nada de código.** Se pide a la crónica un hecho "Primer uso" (o el tipo "Obra" ya pedido por la 6a) para la escena de primera vez.
- **Fase 6a (se acomodan solos):** el horno, el ahumadero, el corral y el rincón de tallado entran como cartas de propuesta con su ficha; jergón, despensa con vasijas, cortinas y paredes alisadas, con su sprite.
- **Fase 6b (agua):** acequia, pozo, nasa, arpón y muela con su vista y su momento; el humo distinto por fuego.
- **Fase 6e, nueva: Lo que se sabe se ve** (después de cerrar la 6; puede ir en paralelo con la 6a a la 6d, coordinando con ellas los objetos que comparten). Paga la deuda de los 27: campo `seVe` y su prueba, capa de objetos de casilla, herramientas en la mano y pose de cargar, escena de primera vez, Libro de inventos, el saber que revela (huellas, hongos venenosos, números del almacén, fecha de la helada), brasa dormida, narria con sendas, postes y grietas, vasijas que se rompen, velada y cortejo. *Lista cuando:* ninguno de los 27 descubrimientos es solo un número (la prueba de `seVe` pasa y cada uno tiene algo en el mapa o en la interfaz que se ve en una captura), la escena de primera vez sale como mucho una vez por día, y el costo cumple la meta en el teléfono de David.
- **Fase 7 (sociedad):** lo viejo que se extraña como semilla de facción; el consejo con carta; quién tiene metal o muele a mano como clase.
- **Fase 10 (eras 3 a 6):** rueda, carro, carretilla y caminos allanados; molinos; escritura y archivo; metal; imprenta. Cada era trae su lista de fichas antes del código.
- **Fase 11 (eras 7 a 9):** vapor, vías y vagonetas, electricidad por barrios con su vista.

### Lo primero que se puede implementar

1. **El campo `seVe` y su prueba de contenido** (solo datos): vuelve medible la deuda (hoy 21 de 27 no se ven) y obliga a cada descubrimiento nuevo a traer su ficha.
2. **Lo que llevan en la mano:** herramienta por oficio según el saber (lanza, punta ennegrecida, arpón, cesto, vasija) y la pose de cargar, solo en `src/art/` y el dibujante. No toca la simulación y cambia la vista desde el primer minuto.
3. **Dos descubrimientos que pasan de número a mecánica:** **Brasa dormida** (la hoguera duerme de noche: luz o leña) y **Muescas de cuenta** (el almacén pasa de palabras a números). Tocan `stoneage.ts` y la pantalla del almacén, nada más.
4. **La escena de primera vez y el Libro de inventos** en el panel Saber, leyendo los hechos de la crónica que ya existen.

## Eras futuras: fichas listas para programar

Encargo del coordinador (18 de diciembre de 2026): diseñar, antes del código de las fases 10 y 11, las eras que siguen al Asentamiento con sus descubrimientos como datos y la ficha del cimiento 19 para cada uno: la Era del Bronce con la rueda y el transporte, los molinos de agua y de viento (sobre "Agua, viento y energía"), el metal (minería, fundición, herrería y aleaciones) y, más breve, la escritura, la imprenta y el vapor. Decisión completa en `docs/decisiones.md` ("Eras futuras", 2026-12-18). Esta sección amplía "Ejemplos de eras posteriores" de "Descubrimientos que se ven" sin cambiar lo que allí se decidió: la rueda y el carro, los molinos, la escritura, el metal, la imprenta y el vapor siguen siendo como dicen esos ejemplos, y aquí se vuelven datos, crisis y sucesos.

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

### La idea en una frase

**La comida sale del trabajo de alguien, de un lugar que sirve o no sirve, y de un cultivo que vive, se cansa y enferma.** Cada **bancal** (un grupo de casillas de huerto juntas) tiene un cultivo con su ciclo de vida, unas condiciones que se leen en una línea ("crece al 50 %: le falta agua"), un **granjero** que lo cuida solo con sus rutinas y su mano, una tierra o una cama de hongos que se gasta, una semilla que hay que guardar, y pestes con **señal visible antes del daño y causa que se lee**. Los remedios se descubren **viviendo la peste**, con quién tuvo la idea y qué se ve cuando se usa (cimientos 14 y 19). Lo cotidiano lo hacen ellos; el jugador decide qué se siembra y dónde, cuándo descansa la tierra, si se quema lo enfermo y si se come la semilla.

### Qué hay hoy en el código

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

11. **La comida obliga a decidir (ECON-01).** Hoy una casilla da 8 de comida por día sin trabajo. Con esta mecánica, un bollo de cueva da 3 por casilla cada 8 días (0,375 por día; 0,47 con un granjero de nivel 3) menos lo que se pierde por peste, maleza y la semilla, así que **cada boca pide unas 3 casillas** y **cada granjero alimenta a 4 o 5 personas** contándose. La comida pasa a ser una **cuenta de manos y lugar**: cuántos granjeros se apartan de la mina, qué cultivo para el invierno (la barba y el grano guardan, el bollo y la oreja no), cuánta semilla, cuánta tierra descansa. La **meta de ECON-01** (comida por cabeza al final del otoño entre 10 y 60 días, sin hambrunas con la estrategia normal) se vuelve la condición de la fase. El techo de lo guardado lo siguen poniendo lo que se pudre (`lugar.ts`) y la despensa; ahora además lo podrido **vuelve a la cama**.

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

**Fase 6f, nueva: Huertos vivos (con la revisión de la comida, ECON-01).** Después de la primera parte de la 6b (necesita cuencas, riego y beber) y antes de la 7; puede ir en paralelo con la 6a, la 6c y la 6e (coordinando la capa de objetos y las poses con la 6e, y las cartas de propuesta con la 6a).

- **Tramo 1 (lo que más cambia la partida):** el bloque `huertos` con los bancales; el ciclo de vida de bollo, barba, oreja y luz; las cinco condiciones con la ley del mínimo y su línea en la tarjeta; la cama que se gasta; el granjero con sus rutinas y su mano; la semilla guardada y la carta de comerla; maleza, moho y mosquilla con su señal; la lente 🌱 con lo que falta; y el **ajuste de la comida** con la prueba de semillas de ECON-01.
- **Tramo 2:** la superficie (H1, grano, raíz, vaina, fuerza de la tierra, helada), roya, uña negra, raíz negra, picoteo y ratas; los descubrimientos H2 a H9 con su `seVe`; las cepas; N1 y ciudades dormidas.
- **Tramo 3 (con el motor de la 6d):** la saltona y "El año sin pájaros" como sucesos compuestos, "El rastrojo que se escapó", el fuego en las manos y H10.

*Lista cuando:* (1) con 20 semillas y la estrategia normal, la comida por cabeza al final de cada otoño queda **entre 10 y 60 días** y no hay hambrunas (la condición de ECON-01); (2) con la estrategia descuidada (sin rotar, sin escardar, un solo cultivo), en al menos la mitad de las semillas hay una peste en 5 años, **siempre** con su señal en el bancal al menos 1 día antes del daño y un "¿Por qué?" que no miente, y la colonia que responde a los avisos no se muere; (3) un granjero de nivel 3 alimenta a entre 4 y 5 personas; (4) los diez descubrimientos nuevos y los siete cambiados pasan la prueba de `seVe` y se ven en una captura; (5) el costo cumple la meta en el teléfono.

### Lo primero que se puede implementar

1. **El bancal y su ciclo para el bollo de cueva**, con la cama y el granjero que siembra y cosecha, reemplazando la comida que hoy sale sola de `farms.ts`. Con eso solo ya se arregla la mayor parte de ECON-01 y el huerto se ve vivir.
2. **La tarjeta del bancal con la condición que falta** y la lente 🌱 con su ícono: hace legible lo que hoy es `dryFarmPct` escondido.
3. **La semilla guardada** con su línea en el almacén y la carta de comerla.
4. **Moho con señal**, rehacer la cama a mano y la ficha de **Ceniza en la tierra**: la primera peste y su primer remedio descubierto, de punta a punta.

## Orden de implementación por fases

El orden propuesto parte de lo que el repositorio ya tiene (colonia bajo tierra, piedra, huertos de hongos y guardado automático) y deja la Era de la Piedra Viva jugable y profunda antes de sumar eras. Cada fase termina con algo jugable y con una condición para darla por cerrada.

1. **Cimientos de la simulación.** Generador de azar con semilla y flujos separados, reloj de simulación en un Web Worker, guardado versionado en IndexedDB, registro de eventos y prueba automática de determinismo. *Lista cuando:* la misma semilla da la misma colonia después de 10 años simulados.
2. **Enanos como personas.** Rasgos, valores, gustos, habilidades que suben con la práctica, necesidades, estrés, recuerdos cortos y relaciones básicas; la interfaz de RimWorld en el celular: panel de ánimo con sus motivos, prioridades de trabajo, órdenes directas, reclutar y cartas de evento. *Lista cuando:* dos colonias con distinta semilla “se sienten” distintas por sus habitantes.
3. **Era de la Piedra Viva completa.** Caza, recolección, fuego, piedra tallada, nacimientos y muertes, generaciones, tradición oral y espíritus, y las primeras 40 plantillas de eventos (personales, naturales, del subsuelo y el arrebato creador). *Lista cuando:* una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden.
4. **Mundo generado.** Mapa por capas, biomas, geología y cavernas; otros clanes como poblaciones resumidas; migrantes y visitantes. *Lista cuando:* la ubicación elegida cambia de verdad qué se puede hacer.
5. **Conocimiento y primera transición.** Descubrimientos como datos, portadores, pérdida del saber, líneas de indagación, los cinco medidores y la transición a la Era del Asentamiento con su crisis. *Lista cuando:* se puede pasar de era, y también fallar y retroceder.
6. **Crónica y textos.** Registro consultable, biografías, mitos y nombres con gramáticas, idioma generado por cultura. *Lista cuando:* el jugador puede leer la historia de su colonia como un relato.
   - **6a. Se acomodan solos** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Construcción: lo hacen ellos, decides tú"). La próxima fase después de cerrar la 6; puede ir en paralelo con la 6b. Tramo 1: jergones y nichos para dormir cavados solos, reparto diario de camas por familia, fantasma, "por qué" y Quitar / No aquí, ajuste de autonomía en tres niveles y una primera carta de propuesta (el rincón de tallado). Se cierra con el tramo 1 (decisión "Cierre de la fase 6a", 2026-12-18); las habitaciones deducidas y el tramo 2 pasan a la 6a-2. *Lista cuando:* sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo, ninguna obra sola pisa lo marcado ni corta un camino, ninguna causa de obra es falsa y el costo cumple la meta en el teléfono.
   - **6a-2. Cuartos y obras de la colonia** (separada de la 6a el 18 de diciembre de 2026, decisión "Cierre de la fase 6a"; justo después de la 6f). Habitaciones deducidas de lo que tienen (dormitorio de familia o común, cimiento 13d), Mover y Así no, deseos en Pendientes, y el tramo 2 de la 6a: despensa, leña, tumbas apartadas, reparar, comedor y talleres, las cartas de la Piedra Viva y el Asentamiento, calidad en cuatro tramos, lente de cuartos y obras en la crónica. *Lista cuando:* la tarjeta de casilla dice "Dormitorio de…" o "Dormitorio común" (y guardar y cargar da lo mismo), cada carta de propuesta tiene Sí / Mover / No con una causa verdadera, y el costo cumple la meta en el teléfono.
   - **6b. Agua viva** (agregada el 18 de diciembre de 2026, ver "Agua, viento y energía"). Cuencas con nivel que suben y bajan con lluvia y sequía, beber y sed ligera, pozo, acequia trazada con el dedo, pesca (arpón y nasa), crecida de la vega, filtraciones con aviso, humo por región y chimeneas, viento del lugar. Se hace después de cerrar la 6 y antes de la 7. *Lista cuando:* en el desierto una charca se seca en verano, la colonia lo ve venir y responde, y ninguna galería se anega sin aviso.
   - **6c. Mapa hondo y ancho** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Mapa por bloques de 16 × 16 × 1 que duermen, marco fijo de 384 × 384 × 64 con ventana abierta por era, generador por bloque, ventana de caminos, barridos por resumen, dibujo por mosaicos, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra". Después de la 6b y antes de la 7. *Lista cuando:* 192 × 192 × 24 con 500 N0 + 10 000 N1 da media ≤ 0,5 ms y máximo ≤ 4 ms por tick en el teléfono de David, 60 fps, y guardar a mitad y seguir sigue siendo igual a no guardar.
   - **6d. Sucesos raros** (agregada el 18 de diciembre de 2026, ver "Sucesos raros y una historia que no se repite"). Sucesos compuestos (causa × lugar × persona × objeto × desenlace) armados desde el estado real, riesgo que crece con la exposición, presupuesto de rareza, memoria de lo ocurrido, cadenas que despiertan de decisiones viejas, peculiaridades del lugar como rumor, sello de buena o mala suerte en la carta, y la prueba de la huella de 100 semillas. Después de cerrar la 6; puede ir en paralelo con la 6b y la 6c. *Lista cuando:* el parecido medio entre las crónicas de 100 semillas es ≤ 0,25, la mitad tiene al menos 3 sucesos raros propios y ningún "¿Por qué?" dice algo falso.
   - **6e. Lo que se sabe se ve** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Descubrimientos que se ven"). Paga la deuda de los 27 descubrimientos de hoy (21 no se ven): campo `seVe` con su prueba, capa de objetos de casilla, herramientas en la mano y pose de cargar, escena de primera vez (una por día como mucho), Libro de inventos, el saber que revela (huellas, hongos venenosos, números del almacén, fecha de la helada), brasa dormida, narria con sendas, postes y grietas, vasijas que se rompen, velada y cortejo. Después de cerrar la 6; puede ir en paralelo con la 6a a la 6d, coordinando los objetos que comparten (horno y ahumadero con la 6a, acequia y arpón con la 6b). *Lista cuando:* ninguno de los 27 es solo un número (la prueba de `seVe` pasa y cada uno se ve en una captura del mapa o la interfaz), la escena de primera vez sale como mucho una vez por día y el costo cumple la meta en el teléfono.
   - **6f. Huertos vivos** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Huertos vivos: lo que se siembra vive, enferma y se cuida"; va con la revisión de la comida, ECON-01). Bancales con cultivos propios y ciclo de vida, condiciones con la ley del mínimo (manda la que falta), cama de hongos y fuerza de la tierra que se gastan, el granjero con rutinas solas y mano que cambia la cosecha, semilla guardada y la carta de comerla, pestes con señal antes del daño y causa que se lee, y diez remedios que se descubren viviéndolas. Después de la primera parte de la 6b y antes de la 7; puede ir en paralelo con la 6a, la 6c y la 6e; la saltona y los sucesos de peste van con el motor de la 6d. *Lista cuando:* con 20 semillas y la estrategia normal la comida por cabeza al final de cada otoño queda entre 10 y 60 días sin hambrunas, toda peste muestra su señal al menos 1 día antes del daño con un "¿Por qué?" que no miente, un granjero de nivel 3 alimenta a 4 o 5 personas, lo nuevo pasa la prueba de `seVe` y el costo cumple la meta en el teléfono.
7. **Sociedad.** Religión con doctrinas, liderazgo y sucesión, facciones, leyes, propiedad y comercio por caravanas. *Lista cuando:* aparece un cisma o una disputa de sucesión sin que nadie la haya programado como evento fijo.
   - **7b. Varias ciudades** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Expedición y aldea hija (hasta 2 en el Asentamiento), ciudad dormida con tasas aprendidas y despertar con obras de sueño, envíos y mudanzas, caravanas con riesgo, apego con tramos y peticiones, gobernador, encargo y tributo, lengua que deriva. *Lista cuando:* un año dormida y uno despierta quedan a menos de 15 % en población y comida, despertar cuesta menos de 300 ms en el teléfono, y una ciudad hija pide algo sin que nadie lo haya programado.
8. **Historia previa y director de eventos.** Simulación de siglos antes de empezar, ruinas y artefactos, y el director que dosifica eventos con causa. *Lista cuando:* cada mundo nuevo trae un pasado distinto que se descubre jugando.
9. **Guerra y diplomacia.** Ejércitos de enanos con nombre, logística, asedios, tratados, rencores entre pueblos; independencia de una ciudad propia, guerra civil y reunificación. *Lista cuando:* una guerra deja consecuencias que duran generaciones.
10. **Eras 3 a 6.** Bronce, hierro, gremios, imprenta y pólvora; el jugador pasa de dirigir una colonia a dirigir una red de ciudades (topes de ciudades y de mapa por era, moneda y mercaderes, ciudades libres, caverna honda y Mar de Brasa). Incluye la fuerza mecánica: noria, cisterna, rueda hidráulica, acueducto, presa, compuertas, molino de viento y bombas de mina. *Lista cuando:* se puede llegar a la Era de la Pólvora en una partida larga, y la mayoría no llega. Las fichas de sus descubrimientos, crisis y sucesos raros están en "Eras futuras: fichas listas para programar".
11. **Eras 7 a 9.** Vapor, electricidad y futuro, con un nivel de abstracción mayor (ciudades y naciones como unidades, enanos destacados como individuos). La energía va por los tres caminos (carbón, vapor de magma, ruedas) y la electricidad por barrios con acumuladores, sin cortes al azar. *Lista cuando:* la última era es alcanzable pero rara.

Las fases 1 a 3 son la base de todo y conviene pulirlas bien antes de seguir: si la Era de la Piedra Viva no es entretenida por sí sola, las demás tampoco lo serán.

## Preguntas abiertas para David

Estas decisiones cambian el diseño de fondo y son tuyas; la propuesta de arriba asume la primera opción de cada una. Las marcadas como decididas salen de tu mensaje del 18 de diciembre (Dwarf Fortress en el azar y el mundo, RimWorld en la jugabilidad).

1. **Cómo pasa el tiempo.** Confirmada por ti el 18 de diciembre: una colonia continua en tiempo real con pausa y velocidades, como RimWorld, con avance rápido de temporada cuando está estable. Las eras avanzan a lo largo de generaciones de esa colonia.
2. **Qué dirige el jugador a medida que crece.** Decidida en parte: se juega una colonia con control de RimWorld. *Propuesta del 18 de diciembre ("Varias ciudades y mapas grandes"), a pedido tuyo:* desde el Asentamiento el pueblo funda otras ciudades; el jugador mira y maneja una a la vez con el control de siempre, y a las demás les da órdenes de alto nivel desde la principal (encargo, tributo, gobernador, envíos).
3. **Cómo termina.** ¿La última era es una meta con final, o el juego es abierto y sigue para siempre?
4. **Magia y criaturas.** ¿Mundo “realista” donde lo fantástico es solo creencia, o hay magia, monstruos y dioses que actúan de verdad?
5. **Otros pueblos.** ¿Solo enanos de culturas distintas, o también otras razas propias del juego?
6. **Legado entre partidas.** ¿Quieres que una nueva partida pueda empezar en el mismo mundo, siglos después, entre las ruinas de la anterior?
7. **Estilo visual.** ¿Símbolos tipo texto, mosaicos 2D sencillos o pixel art?
8. **Tono.** ¿Serio e histórico, o con el humor negro de las historias de Dwarf Fortress?
9. **Cantidad de eras.** ¿Te sirven las nueve propuestas o prefieres menos, más largas?
10. **Nombre del juego.** “Colonia enana” es el nombre del repositorio; ¿quieres un nombre propio para el juego?

## Fuentes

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
* Huertos vivos (leídas el 18 de diciembre de 2026). Wiki de Dwarf Fortress: [Farming](https://dwarffortresswiki.org/index.php/DF2014:Farming), [Seed](https://dwarffortresswiki.org/index.php/DF2014:Seed), [Grower](https://dwarffortresswiki.org/index.php/DF2014:Grower), [Irrigation](https://dwarffortresswiki.org/index.php/DF2014:Irrigation), [Plump helmet](https://dwarffortresswiki.org/index.php/DF2014:Plump_helmet). Wiki de RimWorld: [Plants](https://rimworldwiki.com/wiki/Plants), [Blight](https://rimworldwiki.com/wiki/Blight), [Growing zone](https://rimworldwiki.com/wiki/Growing_zone), [Plant Harvest Yield](https://rimworldwiki.com/wiki/Plant_Harvest_Yield), [Rice plant](https://rimworldwiki.com/wiki/Rice_plant), [Hydroponics basin](https://rimworldwiki.com/wiki/Hydroponics_basin), [Light](https://rimworldwiki.com/wiki/Light). Wikipedia: [Crop rotation](https://en.wikipedia.org/wiki/Crop_rotation), [Fallow](https://en.wikipedia.org/wiki/Fallow), [Three-field system](https://en.wikipedia.org/wiki/Three-field_system), [Liebig's law of the minimum](https://en.wikipedia.org/wiki/Liebig%27s_law_of_the_minimum), [Wood ash](https://en.wikipedia.org/wiki/Wood_ash), [Potash](https://en.wikipedia.org/wiki/Potash), [Green manure](https://en.wikipedia.org/wiki/Green_manure), [Fungiculture](https://en.wikipedia.org/wiki/Fungiculture), [Stem rust](https://en.wikipedia.org/wiki/Stem_rust), [Robigalia](https://en.wikipedia.org/wiki/Robigalia), [Ergot](https://en.wikipedia.org/wiki/Ergot), [Great Famine (Ireland)](https://en.wikipedia.org/wiki/Great_Famine_(Ireland)), [Landrace](https://en.wikipedia.org/wiki/Landrace), [Locust](https://en.wikipedia.org/wiki/Locust), [Scarecrow](https://en.wikipedia.org/wiki/Scarecrow), [Four Pests campaign](https://en.wikipedia.org/wiki/Four_Pests_campaign), [Granary](https://en.wikipedia.org/wiki/Granary), [Three Sisters (agriculture)](https://en.wikipedia.org/wiki/Three_Sisters_(agriculture)), [Weed](https://en.wikipedia.org/wiki/Weed), [Hessian fly](https://en.wikipedia.org/wiki/Hessian_fly), [Smut (fungus)](https://en.wikipedia.org/wiki/Smut_(fungus)). No se pudieron abrir desde la red de la sesión la guía de Farthest Frontier ni las wikis de Stardew Valley y Oxygen Not Included: lo que se dice de ellos sale de la memoria.
