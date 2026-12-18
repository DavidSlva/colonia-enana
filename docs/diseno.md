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

## Orden de implementación por fases

El orden propuesto parte de lo que el repositorio ya tiene (colonia bajo tierra, piedra, huertos de hongos y guardado automático) y deja la Era de la Piedra Viva jugable y profunda antes de sumar eras. Cada fase termina con algo jugable y con una condición para darla por cerrada.

1. **Cimientos de la simulación.** Generador de azar con semilla y flujos separados, reloj de simulación en un Web Worker, guardado versionado en IndexedDB, registro de eventos y prueba automática de determinismo. *Lista cuando:* la misma semilla da la misma colonia después de 10 años simulados.
2. **Enanos como personas.** Rasgos, valores, gustos, habilidades que suben con la práctica, necesidades, estrés, recuerdos cortos y relaciones básicas; la interfaz de RimWorld en el celular: panel de ánimo con sus motivos, prioridades de trabajo, órdenes directas, reclutar y cartas de evento. *Lista cuando:* dos colonias con distinta semilla “se sienten” distintas por sus habitantes.
3. **Era de la Piedra Viva completa.** Caza, recolección, fuego, piedra tallada, nacimientos y muertes, generaciones, tradición oral y espíritus, y las primeras 40 plantillas de eventos (personales, naturales, del subsuelo y el arrebato creador). *Lista cuando:* una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden.
4. **Mundo generado.** Mapa por capas, biomas, geología y cavernas; otros clanes como poblaciones resumidas; migrantes y visitantes. *Lista cuando:* la ubicación elegida cambia de verdad qué se puede hacer.
5. **Conocimiento y primera transición.** Descubrimientos como datos, portadores, pérdida del saber, líneas de indagación, los cinco medidores y la transición a la Era del Asentamiento con su crisis. *Lista cuando:* se puede pasar de era, y también fallar y retroceder.
6. **Crónica y textos.** Registro consultable, biografías, mitos y nombres con gramáticas, idioma generado por cultura. *Lista cuando:* el jugador puede leer la historia de su colonia como un relato.
   - **6a. Se acomodan solos** (agregada el 18 de diciembre de 2026 a pedido de David, ver "Construcción: lo hacen ellos, decides tú"). La próxima fase después de cerrar la 6; puede ir en paralelo con la 6b. Tramo 1: jergones y nichos para dormir cavados solos, habitaciones deducidas de lo que tienen, reparto diario de camas por familia, fantasma, "por qué" y Quitar / No aquí, ajuste de autonomía en tres niveles y una primera carta de propuesta. Tramo 2: despensa, leña, tumbas apartadas, reparar, comedor y talleres, las cartas de la Piedra Viva y el Asentamiento, deseos en Pendientes, calidad en cuatro tramos, lente de cuartos y obras en la crónica. *Lista cuando:* sin órdenes del jugador, desde el día 10 al menos 9 de cada 10 duermen en un lugar suyo, ninguna obra sola pisa lo marcado ni corta un camino, ninguna causa de obra es falsa y el costo cumple la meta en el teléfono.
   - **6b. Agua viva** (agregada el 18 de diciembre de 2026, ver "Agua, viento y energía"). Cuencas con nivel que suben y bajan con lluvia y sequía, beber y sed ligera, pozo, acequia trazada con el dedo, pesca (arpón y nasa), crecida de la vega, filtraciones con aviso, humo por región y chimeneas, viento del lugar. Se hace después de cerrar la 6 y antes de la 7. *Lista cuando:* en el desierto una charca se seca en verano, la colonia lo ve venir y responde, y ninguna galería se anega sin aviso.
   - **6c. Mapa hondo y ancho** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Mapa por bloques de 16 × 16 × 1 que duermen, marco fijo de 384 × 384 × 64 con ventana abierta por era, generador por bloque, ventana de caminos, barridos por resumen, dibujo por mosaicos, guardado v6 por partes, "el fondo se abre al bajar" y "tomar tierra". Después de la 6b y antes de la 7. *Lista cuando:* 192 × 192 × 24 con 500 N0 + 10 000 N1 da media ≤ 0,5 ms y máximo ≤ 4 ms por tick en el teléfono de David, 60 fps, y guardar a mitad y seguir sigue siendo igual a no guardar.
   - **6d. Sucesos raros** (agregada el 18 de diciembre de 2026, ver "Sucesos raros y una historia que no se repite"). Sucesos compuestos (causa × lugar × persona × objeto × desenlace) armados desde el estado real, riesgo que crece con la exposición, presupuesto de rareza, memoria de lo ocurrido, cadenas que despiertan de decisiones viejas, peculiaridades del lugar como rumor, sello de buena o mala suerte en la carta, y la prueba de la huella de 100 semillas. Después de cerrar la 6; puede ir en paralelo con la 6b y la 6c. *Lista cuando:* el parecido medio entre las crónicas de 100 semillas es ≤ 0,25, la mitad tiene al menos 3 sucesos raros propios y ningún "¿Por qué?" dice algo falso.
7. **Sociedad.** Religión con doctrinas, liderazgo y sucesión, facciones, leyes, propiedad y comercio por caravanas. *Lista cuando:* aparece un cisma o una disputa de sucesión sin que nadie la haya programado como evento fijo.
   - **7b. Varias ciudades** (agregada el 18 de diciembre de 2026, ver "Varias ciudades y mapas grandes"). Expedición y aldea hija (hasta 2 en el Asentamiento), ciudad dormida con tasas aprendidas y despertar con obras de sueño, envíos y mudanzas, caravanas con riesgo, apego con tramos y peticiones, gobernador, encargo y tributo, lengua que deriva. *Lista cuando:* un año dormida y uno despierta quedan a menos de 15 % en población y comida, despertar cuesta menos de 300 ms en el teléfono, y una ciudad hija pide algo sin que nadie lo haya programado.
8. **Historia previa y director de eventos.** Simulación de siglos antes de empezar, ruinas y artefactos, y el director que dosifica eventos con causa. *Lista cuando:* cada mundo nuevo trae un pasado distinto que se descubre jugando.
9. **Guerra y diplomacia.** Ejércitos de enanos con nombre, logística, asedios, tratados, rencores entre pueblos; independencia de una ciudad propia, guerra civil y reunificación. *Lista cuando:* una guerra deja consecuencias que duran generaciones.
10. **Eras 3 a 6.** Bronce, hierro, gremios, imprenta y pólvora; el jugador pasa de dirigir una colonia a dirigir una red de ciudades (topes de ciudades y de mapa por era, moneda y mercaderes, ciudades libres, caverna honda y Mar de Brasa). Incluye la fuerza mecánica: noria, cisterna, rueda hidráulica, acueducto, presa, compuertas, molino de viento y bombas de mina. *Lista cuando:* se puede llegar a la Era de la Pólvora en una partida larga, y la mayoría no llega.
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
