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

La misma capacidad se alcanza por rutas diferentes que dejan sociedades distintas. Ejemplo de la energía industrial: carbón (contamina, crea mineros y patrones), magma y vapor geotérmico (muy enano, peligroso, concentra el poder en quien controla las chimeneas), o ruedas hidráulicas a gran escala (limpio, depende de ríos subterráneos). Cada ruta cambia la política y los conflictos de la era siguiente.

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

## Orden de implementación por fases

El orden propuesto parte de lo que el repositorio ya tiene (colonia bajo tierra, piedra, huertos de hongos y guardado automático) y deja la Era de la Piedra Viva jugable y profunda antes de sumar eras. Cada fase termina con algo jugable y con una condición para darla por cerrada.

1. **Cimientos de la simulación.** Generador de azar con semilla y flujos separados, reloj de simulación en un Web Worker, guardado versionado en IndexedDB, registro de eventos y prueba automática de determinismo. *Lista cuando:* la misma semilla da la misma colonia después de 10 años simulados.
2. **Enanos como personas.** Rasgos, valores, gustos, habilidades que suben con la práctica, necesidades, estrés, recuerdos cortos y relaciones básicas; la interfaz de RimWorld en el celular: panel de ánimo con sus motivos, prioridades de trabajo, órdenes directas, reclutar y cartas de evento. *Lista cuando:* dos colonias con distinta semilla “se sienten” distintas por sus habitantes.
3. **Era de la Piedra Viva completa.** Caza, recolección, fuego, piedra tallada, nacimientos y muertes, generaciones, tradición oral y espíritus, y las primeras 40 plantillas de eventos (personales, naturales, del subsuelo y el arrebato creador). *Lista cuando:* una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden.
4. **Mundo generado.** Mapa por capas, biomas, geología y cavernas; otros clanes como poblaciones resumidas; migrantes y visitantes. *Lista cuando:* la ubicación elegida cambia de verdad qué se puede hacer.
5. **Conocimiento y primera transición.** Descubrimientos como datos, portadores, pérdida del saber, líneas de indagación, los cinco medidores y la transición a la Era del Asentamiento con su crisis. *Lista cuando:* se puede pasar de era, y también fallar y retroceder.
6. **Crónica y textos.** Registro consultable, biografías, mitos y nombres con gramáticas, idioma generado por cultura. *Lista cuando:* el jugador puede leer la historia de su colonia como un relato.
7. **Sociedad.** Religión con doctrinas, liderazgo y sucesión, facciones, leyes, propiedad y comercio por caravanas. *Lista cuando:* aparece un cisma o una disputa de sucesión sin que nadie la haya programado como evento fijo.
8. **Historia previa y director de eventos.** Simulación de siglos antes de empezar, ruinas y artefactos, y el director que dosifica eventos con causa. *Lista cuando:* cada mundo nuevo trae un pasado distinto que se descubre jugando.
9. **Guerra y diplomacia.** Ejércitos de enanos con nombre, logística, asedios, tratados, rencores entre pueblos. *Lista cuando:* una guerra deja consecuencias que duran generaciones.
10. **Eras 3 a 6.** Bronce, hierro, gremios, imprenta y pólvora; el jugador pasa de dirigir una colonia a dirigir una red de ciudades. *Lista cuando:* se puede llegar a la Era de la Pólvora en una partida larga, y la mayoría no llega.
11. **Eras 7 a 9.** Vapor, electricidad y futuro, con un nivel de abstracción mayor (ciudades y naciones como unidades, enanos destacados como individuos). *Lista cuando:* la última era es alcanzable pero rara.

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
