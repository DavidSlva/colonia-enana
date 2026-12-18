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
| Escala | Asentamiento activo de 150 a 200 enanos en detalle (hoy 500 N0 + 10 000 N1: ver la decisión "Escala" en `docs/decisiones.md`); mundo de unas 65 × 65 regiones (el tamaño “pequeño” de Dwarf Fortress); el resto, figuras históricas y poblaciones |
| Historia previa | Entre 200 y 1000 años, con meta de menos de un minuto de generación y una pantalla que muestre la crónica mientras se escribe |
| App cerrada | Una web app no puede simular mientras está cerrada: el navegador detiene su código en segundo plano y la sincronización periódica puede no ocurrir nunca ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_Web_Apps/Guides/Offline_and_background_operation)). Al abrir, se calcula el tiempo transcurrido y se avanza en modo resumido |
| Guardado | IndexedDB, guardado automático frecuente y exportación de partida a archivo |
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

## Orden de implementación por fases

El orden propuesto parte de lo que el repositorio ya tiene (colonia bajo tierra, piedra, huertos de hongos y guardado automático) y deja la Era de la Piedra Viva jugable y profunda antes de sumar eras. Cada fase termina con algo jugable y con una condición para darla por cerrada.

1. **Cimientos de la simulación.** Generador de azar con semilla y flujos separados, reloj de simulación en un Web Worker, guardado versionado en IndexedDB, registro de eventos y prueba automática de determinismo. *Lista cuando:* la misma semilla da la misma colonia después de 10 años simulados.
2. **Enanos como personas.** Rasgos, valores, gustos, habilidades que suben con la práctica, necesidades, estrés, recuerdos cortos y relaciones básicas; la interfaz de RimWorld en el celular: panel de ánimo con sus motivos, prioridades de trabajo, órdenes directas, reclutar y cartas de evento. *Lista cuando:* dos colonias con distinta semilla “se sienten” distintas por sus habitantes.
3. **Era de la Piedra Viva completa.** Caza, recolección, fuego, piedra tallada, nacimientos y muertes, generaciones, tradición oral y espíritus, y las primeras 40 plantillas de eventos (personales, naturales, del subsuelo y el arrebato creador). *Lista cuando:* una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden.
4. **Mundo generado.** Mapa por capas, biomas, geología y cavernas; otros clanes como poblaciones resumidas; migrantes y visitantes. *Lista cuando:* la ubicación elegida cambia de verdad qué se puede hacer.
5. **Conocimiento y primera transición.** Descubrimientos como datos, portadores, pérdida del saber, líneas de indagación, los cinco medidores y la transición a la Era del Asentamiento con su crisis. *Lista cuando:* se puede pasar de era, y también fallar y retroceder.
6. **Crónica y textos.** Registro consultable, biografías, mitos y nombres con gramáticas, idioma generado por cultura. *Lista cuando:* el jugador puede leer la historia de su colonia como un relato.
   - **6b. Agua viva** (agregada el 18 de diciembre de 2026, ver "Agua, viento y energía"). Cuencas con nivel que suben y bajan con lluvia y sequía, beber y sed ligera, pozo, acequia trazada con el dedo, pesca (arpón y nasa), crecida de la vega, filtraciones con aviso, humo por región y chimeneas, viento del lugar. Se hace después de cerrar la 6 y antes de la 7. *Lista cuando:* en el desierto una charca se seca en verano, la colonia lo ve venir y responde, y ninguna galería se anega sin aviso.
7. **Sociedad.** Religión con doctrinas, liderazgo y sucesión, facciones, leyes, propiedad y comercio por caravanas. *Lista cuando:* aparece un cisma o una disputa de sucesión sin que nadie la haya programado como evento fijo.
8. **Historia previa y director de eventos.** Simulación de siglos antes de empezar, ruinas y artefactos, y el director que dosifica eventos con causa. *Lista cuando:* cada mundo nuevo trae un pasado distinto que se descubre jugando.
9. **Guerra y diplomacia.** Ejércitos de enanos con nombre, logística, asedios, tratados, rencores entre pueblos. *Lista cuando:* una guerra deja consecuencias que duran generaciones.
10. **Eras 3 a 6.** Bronce, hierro, gremios, imprenta y pólvora; el jugador pasa de dirigir una colonia a dirigir una red de ciudades. Incluye la fuerza mecánica: noria, cisterna, rueda hidráulica, acueducto, presa, compuertas, molino de viento y bombas de mina. *Lista cuando:* se puede llegar a la Era de la Pólvora en una partida larga, y la mayoría no llega.
11. **Eras 7 a 9.** Vapor, electricidad y futuro, con un nivel de abstracción mayor (ciudades y naciones como unidades, enanos destacados como individuos). La energía va por los tres caminos (carbón, vapor de magma, ruedas) y la electricidad por barrios con acumuladores, sin cortes al azar. *Lista cuando:* la última era es alcanzable pero rara.

Las fases 1 a 3 son la base de todo y conviene pulirlas bien antes de seguir: si la Era de la Piedra Viva no es entretenida por sí sola, las demás tampoco lo serán.

## Preguntas abiertas para David

Estas decisiones cambian el diseño de fondo y son tuyas; la propuesta de arriba asume la primera opción de cada una. Las marcadas como decididas salen de tu mensaje del 18 de diciembre (Dwarf Fortress en el azar y el mundo, RimWorld en la jugabilidad).

1. **Cómo pasa el tiempo.** Confirmada por ti el 18 de diciembre: una colonia continua en tiempo real con pausa y velocidades, como RimWorld, con avance rápido de temporada cuando está estable. Las eras avanzan a lo largo de generaciones de esa colonia.
2. **Qué dirige el jugador a medida que crece.** Decidida en parte: se juega una colonia con control de RimWorld. Queda abierto si en eras avanzadas el jugador también dirige otras ciudades fundadas por su pueblo o siempre juega desde la ciudad principal.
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
