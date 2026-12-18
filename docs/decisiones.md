# Registro de decisiones de diseño

Formato: fecha · duda · qué hacen Dwarf Fortress y RimWorld · qué decidimos y por qué.

## 2026-12-18 · Plataforma

- **Duda:** cómo jugar en el celular sin tiendas de apps ni PC.
- **Decisión:** una PWA en TypeScript publicada en GitHub Pages. Se instala desde el navegador, funciona sin conexión y se desarrolla entera en la nube.

## 2026-12-18 · Tecnología: ¿web (PWA) o motor nativo (Godot u otro)?

- **Duda:** si una app web aguanta una simulación tan pesada como Dwarf Fortress en el celular, o conviene Godot, Unity u otra opción nativa.
- **Cómo lo resuelven ellos:**
  - Dwarf Fortress está escrito en C++ propio y corre en un solo hilo. Sus caídas de rendimiento ("FPS death") vienen de la línea de visión entre unidades (crece con el cuadrado del número de unidades), de las rutas imposibles, de los fluidos, la temperatura y la cantidad de objetos. Los multihilos que agregó en 2023 dieron poca mejora.
  - RimWorld corría en Unity/C# hasta su versión 1.6, simulando 60 ticks por segundo con tareas "raras" y "largas" que se ejecutan menos seguido. En la 1.6 hizo los caminos multihilo y redujo la simulación fuera de cámara. En la 1.7 cambió a un motor propio.
  - En ambos, el cuello de botella es la arquitectura de la simulación, no el lenguaje.
- **En celular:** los juegos de colonias que llegaron al teléfono (Prison Architect: Mobile, Ember Outpost) achican el mapa y la población, y su mayor problema fue la interfaz táctil, no la CPU.
- **Opciones evaluadas:**
  - **Web (TypeScript):** el único camino igual en Android y en iPhone, sin tienda, sin Mac y sin firmar apps. Cada cambio se ve en el teléfono en 1 a 3 minutos.
  - **Godot (GDScript):** más rendimiento nativo y un APK compilable en la nube. Pero en iPhone exige Mac, cuenta de Apple (99 USD al año) y TestFlight, y cada prueba en Android implica instalar un APK (5 a 10 minutos).
  - **Godot con C#:** no se puede exportar a web.
  - **Unity y Rust/Bevy:** iteración lenta y menos aptos para un trabajo hecho solo por agentes.
  - **WebAssembly:** acelera de 1,5 a 3 veces una simulación típica, no 10 veces.
- **Decisión:** seguimos con la PWA en TypeScript, con estas reglas de arquitectura:
  1. **Simulación en un Web Worker propio, separado de la pantalla.** Un solo hilo de simulación, sin SharedArrayBuffer, porque GitHub Pages no permite las cabeceras que lo habilitan.
  2. **Datos orientados a rendimiento:** mapa y colonos en arreglos tipados planos, y objetos como pilas con cantidad, no como objetos sueltos.
  3. **Simulación determinista:** tick fijo de 10 Hz, semilla fija y sistemas lentos escalonados (cada 10 y cada 100 ticks). La pantalla interpola.
  4. **Caminos:** mapa de conectividad para saber en O(1) si algo es inalcanzable, búsqueda jerárquica por trozos de 16×16 y campos de flujo para destinos compartidos.
  5. **Trozos dormidos:** fluidos, temperatura y zonas estables no se simulan hasta que algo cambie. Percepción con radio limitado. Población y volúmenes acotados por diseño.
  6. **Dibujo:** Canvas 2D mientras el mapa sea chico. Pasar a WebGL (PixiJS) cuando el perfilado lo pida.
  7. **WebAssembly (Rust) solo para núcleos calientes**, si el perfilado lo justifica, sin tocar el resto.
  8. **Partidas seguras:** `navigator.storage.persist()`, guardado al salir de la app y exportar e importar la partida a un archivo. La simulación se pausa cuando la app queda en segundo plano.
  9. **Tiendas:** primero PWA. Luego Play Store como TWA (Bubblewrap). La App Store es opcional, por el riesgo de rechazo.
  10. **Interfaz táctil desde el inicio:** botones grandes, órdenes por zonas y prioridades, y jugar pausando para planear.
- **Cuándo revisar esta decisión:** si un Android de gama media o un iPhone antiguo no sostiene unos 100 colonos en un mapa de 128×128×16 a 10 ticks por segundo después de optimizar. La alternativa entonces es Godot (GDScript), con APK para Android.
- **Detalle y fuentes:** `docs/investigacion/tecnologia.md`.

## 2026-12-18 · ¿Servidor para la simulación?

- **Duda:** si la simulación debería correr en un servidor (mundo vivo con la app cerrada, más potencia) o en el celular.
- **Decisión de David:** sin servidor por ahora. La simulación corre entera en el celular y el juego funciona sin conexión. Un servidor se puede reconsiderar más adelante, por ejemplo para mundos compartidos entre jugadores.

## 2026-12-18 · ¿Avanzar la colonia mientras la app está cerrada?

- **Duda:** si al volver a abrir el juego la colonia debería avanzar en resumen el tiempo que estuvo cerrado.
- **Cómo lo resuelven ellos:** Dwarf Fortress y RimWorld se detienen cuando no juegas. Su diseño se basa en pausar y planear: las crisis ocurren mientras el jugador puede reaccionar.
- **En celular:** los juegos de progreso pasivo, como los "idle", avanzan con la app cerrada. En un juego de colonias eso deja que muera gente o se pierda la fortaleza sin que el jugador pueda hacer nada, y eso frustra.
- **Decisión:**
  - La simulación se pausa cuando la app se cierra o queda en segundo plano, y la partida se guarda.
  - No se avanza tiempo ausente por defecto.
  - **Pendiente de evaluar más adelante:** un avance "seguro" y opcional, que solo haga crecer cosechas y acumular producción sin eventos peligrosos, si las pruebas muestran que las sesiones cortas en el celular lo necesitan.

## 2026-12-18 · Escala: muchísimos colonos, de tribu a naciones

- **Duda:** cómo tener un juego a gran escala en el celular, con muchísimos colonos y eras que van de tribu a ciudades y naciones.
- **Cómo lo resuelven ellos:**
  - **Dwarf Fortress:** sigue en detalle solo a las "figuras históricas" (hasta 500 por civilización y 50 por sitio). El resto de la población es una cuenta abstracta por sitio, y alguien pasa a figura histórica cuando empieza a importar. En la práctica su fortaleza se vuelve lenta pasados unos 200 enanos. Caravanas y asedios son eventos generados, no viajes simulados.
  - **RimWorld:** los personajes fuera del mapa quedan "dormidos" (se guardan pero no se simulan) y los que no importan se borran. Con demasiados acumulados el juego se vuelve lento: un jugador pasó de 200–300 a 900 ticks por segundo borrando unos 1300.
- **Juegos más grandes:**
  - **Songs of Syx:** simula de 5000 a 12 000 ciudadanos fluidos en PC.
  - **Victoria 3:** agrupa la población en "pops" (grupos con el mismo oficio, cultura y lugar). El costo crece con el número de grupos, no de personas.
  - **Cities: Skylines:** muestra un millón de habitantes, pero solo 65 535 caminan como agentes.
- **Medición propia:** en JavaScript con arreglos planos, mover y actualizar necesidades de 100 000 agentes simples toma unos 1 ms por tick en un servidor (en el celular, estimado de 3 a 5 veces más). Los caminos y la búsqueda de trabajo cuestan mucho más, y por eso se reparten entre ticks.
- **Decisión: simulación por niveles de detalle (LOD), todos en el mismo Web Worker**

| Nivel | Qué es | Frecuencia | Meta en celular de gama media |
|---|---|---|---|
| N0 Detallado | Colonos en la zona activa: necesidades completas, caminos, trabajos, relaciones | Cada tick (10 Hz), caminos repartidos entre ticks | **500** (hasta 1500 en teléfonos potentes) |
| N1 Simplificado | Mismo mapa, fuera de la zona activa: campos de flujo, necesidades gruesas, progreso de trabajo abstracto | Por turnos, de 1/4 a 1/10 por tick | **10 000** |
| N2 Agregado | Pueblos, ciudades y naciones como grupos por oficio, cultura, edad y lugar, al estilo de los pops | Diario o mensual (del juego) | **De 1000 a 5000 grupos, que representan de 100 000 a 10 millones de personas** |
| Registro de nombrados | Líderes, héroes, familia y personajes con historia, como fichas compactas en cualquier nivel | Por eventos | **5000** |

- **Reglas de este diseño:**
  - **Subir y bajar de nivel:**
    - Al bajar de nivel, un colono se funde en su grupo, pero si importa conserva su ficha en el registro.
    - Al subir, se crea desde la estadística del grupo o se restaura su ficha.
    - Se usa histéresis (unos segundos mínimos) para que nadie cambie de nivel una y otra vez.
  - **Grupos:** se limita su fragmentación. Grupos similares se fusionan y hay un tamaño mínimo, que es la lección de Victoria 3.
  - **Lo que pasa fuera del mapa** (caravanas, incursiones) se genera desde el estado del mundo. Solo se simula como una ficha que viaja por el mapa cuando el juego lo necesite.
  - **La unidad de simulación cambia con la era:**
    - Tribu: individuos.
    - Pueblo: hogares.
    - Ciudad: grupos y edificios.
    - Nación: pops.
  - En cualquier era se puede tocar a una persona y ver su ficha, generada desde los datos de su grupo si no estaba en el registro.
  - **Trabajos:** cola de prioridad por zona. Los colonos N1 toman trabajos sin buscar uno por uno.
  - **Dibujo:**
    - A lo sumo unos 5000 sprites en pantalla, usando WebGL (PixiJS ParticleContainer) cuando haga falta.
    - Al alejar la cámara, mapas de calor e íconos con cantidades en vez de personas.
  - **Rendimiento:**
    - Presupuesto de simulación de 4 a 6 ms por tick en el worker.
    - Nada de crear objetos en los bucles calientes, para evitar pausas de recolección de basura.
- **¿Cambia la decisión de tecnología?** No. Con niveles de detalle, la escala depende de la arquitectura más que del lenguaje, y se mantiene la PWA en TypeScript.
  - **Nuevo criterio para revisar la decisión:** reemplaza al de "100 colonos". Si en un Android de gama media no se logran 500 colonos N0 más 10 000 N1 a 10 ticks por segundo dentro de 6 ms por tick, primero se pasan los núcleos a WebAssembly. Si aun así no alcanza, se evalúa Godot.
  - Las metas de la tabla son estimaciones. Hay que confirmarlas pronto con una prueba de rendimiento en un teléfono real.
- **Fuentes:** `docs/investigacion/escala.md`.

## 2026-12-18 · Fase 1 cerrada: cimientos de la simulación

- **Hecho:**
  - Simulación en un Web Worker a 10 Hz con sistemas escalonados.
  - Mapa 3D de 128×128×10 con escaleras.
  - Colonos en arreglos planos.
  - Caminos con conectividad por regiones y A*.
  - Tablero de trabajos y necesidades (hambre y cansancio).
  - Azar xoshiro128** con flujos por nombre.
  - Guardado binario versionado en IndexedDB, con exportar e importar.
  - Página de rendimiento (`bench.html`).
- **Calendario:** 1 día = 1200 ticks, que a 1x son 2 minutos reales. 15 días por estación y 4 estaciones por año, así que un año dura 2 horas reales a 1x.
  - RimWorld usa 60 000 ticks por día a 60 Hz (unos 17 minutos). En el celular conviene un ritmo más corto, con avance rápido cuando la colonia está estable.
- **Registro de órdenes:** toda orden del jugador pasa por `Sim.apply` y queda en `sim.commandLog`. Repetir el registro con la misma semilla reproduce la partida exacta (probado en `determinism.test.ts`).
  - **Pendiente:** guardar el registro dentro de la partida y guardar el estado interno de los sistemas (reclamos de trabajos, caminos). Hoy, al cargar, ese estado se reconstruye. La partida sigue siendo coherente, pero no idéntica tick a tick a una que no se cerró.
- **Condición de la fase cumplida:** la misma semilla da la misma colonia después de 10 años simulados (huella del estado idéntica, en unos 2 segundos de prueba).
- **Balance de supervivencia:** la prueba de 10 años mostró que la colonia moría de hambre en unos 10 minutos porque la superficie no tenía comida.
  - Hasta que llegue la recolección de la fase 3: un 4% de la superficie son plantas comestibles (se cosechan como los hongos) y se empieza con 10 piedras para los primeros huertos.
  - En la prueba, con 2 huertos, la colonia sobrevive 10 años.

## 2026-12-18 · Rendimiento medido en el teléfono de David: escala confirmada

- **Teléfono:** Android 10, 8 núcleos, 8 GB de RAM, Chrome 159. Resultado de `bench.html` con 8 sistemas registrados.
- **Meta 500 N0 + 10 000 N1:** ✅ media de 0,58 ms por tick, p95 de 2,80 ms, máximo de 3,70 ms. El presupuesto es de 6 ms.
- **Simulación completa:**
  - 100 N0: media 0,07 ms.
  - 250 N0: 0,16 ms.
  - 500 N0: 0,47 ms, con p95 de 3,4 ms y un pico de 11,6 ms.
  - 1000 N0: 0,42 ms.
- **N1 solo:** 10 000 en 0,16 ms, 50 000 en 0,26 ms y 100 000 en 0,38 ms.
- **Dibujo:** 60 fps con 10 000 puntos en movimiento (2,4 ms de dibujo por cuadro).
- **Decisión:** se confirman la PWA en TypeScript y las metas de escala. Hay margen de unas 10 veces sobre el presupuesto medio.
- **Advertencias:**
  - La prueba mide solo 200 ticks al inicio, con la versión de la fase 1. Que 1000 N0 cueste menos que 500 indica que no todos alcanzan a tener trabajo en ese tramo.
  - Los sistemas de personas de la fase 2 sumarán costo. Hay que repetir la prueba al cerrar cada fase.
- **El pico de 11,6 ms:** lo más probable es el recálculo completo de la conectividad del mapa al excavar (0,86 ms en el servidor, varias veces más en el teléfono), sumado a una ráfaga de búsquedas de trabajo en el mismo tick.
  - Es un tick aislado, por debajo de lo que se notaría con la simulación en el worker a 10 Hz.
  - **Acción:** pasar la conectividad a recálculo por trozos de 16×16, lo que ya figura como pendiente del módulo de caminos. También limitar las búsquedas por tick según el tiempo transcurrido, no solo por cantidad. Se hace al cerrar la fase 2.

## 2026-12-18 · Fase 2: prioridades, órdenes directas y reclutar

- **Duda:** cómo elige trabajo un enano, qué pasa con una orden directa y cómo se comporta un enano reclutado.
- **Cómo lo resuelven ellos:**
  - RimWorld: tabla de trabajo por colono con prioridades 1 a 4 o desactivado; primero se hace todo lo de prioridad 1 y, dentro de un nivel, lo más cercano. "Priorizar" obliga a un colono a hacer un trabajo concreto ya. Reclutar corta la tarea en curso y despierta; el reclutado no busca comida ni cama por su cuenta, y si el descanso llega a cero se desploma donde esté. Una crisis mental impide controlarlo.
  - Dwarf Fortress: oficios (labores) activados o no por enano, sin niveles de prioridad; las escuadras militares se mueven con órdenes y dejan de trabajar.
- **Decisión:**
  - Oficios de `SKILLS`; excavar y tallar escaleras son **minería**; cosechar y plantar serán **agricultura**; acarrear aún no existe.
  - Matriz por colono, 0 = no lo hace, 1 a 4 (3 por defecto). Al llegar, cada enano tiene sus 2 mejores oficios (a lo sumo 2 niveles por debajo del mejor) en 2, para que la colonia se organice sola y el jugador solo retoque.
  - Asignación: niveles 1 → 4; en cada nivel, el trabajo libre más cercano de esos oficios. Un nivel mejor gana aunque uno peor tenga algo más cerca (como RimWorld). Desactivar un oficio suelta el trabajo en curso de ese oficio.
  - Orden directa: toma el trabajo de la casilla (también una marca que el barrido aún no vio), se lo quita a quien lo tuviera y va. Saca al enano del reclutamiento y lo despierta. Sin trabajo en la casilla, aviso y nada más. Un enano en crisis no obedece.
  - Reclutar: suelta el trabajo, despierta y deja de deambular. **Mover** a un enano no reclutado lo recluta (un toque menos en el celular). El reclutado solo come con hambre crítica (200 de 255) y solo duerme si se desploma (fatiga al máximo); al despertar sigue reclutado. Una crisis lo libera del reclutamiento.
  - Velocidad de trabajo en % (`people.workSpeed`), experiencia mientras trabaja (1 por tick) y pensamientos en los momentos clave (comer, pasar hambre, dormir en el suelo, encontrar mineral, terminar un trabajo).
- **Por qué:** es el control de RimWorld, que el diseño ya eligió, con menos toques: valores iniciales útiles, mover recluta solo y la orden directa no exige soltar antes al reclutado. Que un reclutado no coma ni duerma por su cuenta mantiene la tensión de RimWorld sin matarlo por descuido: come y se desploma en el último momento.

## 2026-12-18 · Fase 2: cómo funciona la vida interior de los enanos (módulo de personas)

- **Duda:** cómo modelar personalidad, ánimo, estrés, crisis, recuerdos y relaciones para que dos colonias "se sientan" distintas, se entienda en una pantalla chica y cueste poco con 500 enanos.
- **Cómo lo resuelven ellos:**
  - **Dwarf Fortress:** 50 facetas de personalidad (0–100, casi todas neutras), unos 30 valores culturales, gustos de materiales y comidas. Las emociones se filtran por la personalidad y suman o restan estrés; con estrés alto llegan crisis (rabietas, depresión, locura). Ocho recuerdos cortos y ocho largos: los fuertes o repetidos pasan a largo plazo y, con el tiempo, pueden cambiar facetas y valores ([wiki: personalidad](https://dwarffortresswiki.org/Personality_trait), [estrés](https://dwarffortresswiki.org/Stress), [recuerdos](https://dwarffortresswiki.org/Memory)). Es profundo pero opaco: el jugador rara vez entiende por qué un enano estalló.
  - **RimWorld:** el ánimo es la suma visible de pensamientos con su valor y su duración, con topes de acumulación; el ánimo se mueve poco a poco hacia esa suma. Bajo umbrales (35 %, 20 %, 5 %) hay crisis menores, mayores o extremas; la crisis da "catarsis" al terminar. Las opiniones entre colonos salen de charlas y suben o bajan amistades y rivalidades ([wiki: ánimo](https://rimworldwiki.com/wiki/Mood), [crisis](https://rimworldwiki.com/wiki/Mental_break), [relaciones](https://rimworldwiki.com/wiki/Social)). Es legible, pero los colonos se parecen mucho entre sí.
- **Decisión (src/core/people):**
  1. **24 rasgos** (0–100) en tres dados promediados (casi todos neutros) más **dos extremos por enano**, para que cada uno tenga una "seña" visible. En la ficha solo aparecen los que salen de 25–75, con una frase propia.
  2. **10 valores** (−50..50) = **cultura del clan** (sale de la semilla, con dos valores muy marcados) + desviación personal + una convicción propia. Así dos colonias con distinta semilla difieren en lo colectivo (un clan devoto y belicoso frente a uno tradicionalista y pacífico) y no solo persona a persona. Lo comprueba una prueba.
  3. **Gustos** (material, comida, color, animal) y **un miedo** posible (oscuridad de lo hondo, agua, cielo abierto, muertos, soledad); los temerosos tienen miedos más a menudo. El material favorito cambia el pensamiento de excavar roca o mineral ("Trabajó con cobre, su material favorito", +8).
  4. **Ánimo al estilo RimWorld:** base (12 + alegría) + pensamientos con valor, duración y tope de acumulación + necesidades insatisfechas, siempre visibles como motivos ordenados por peso. El ánimo se mueve 2 puntos cada 10 ticks hacia ese objetivo.
  5. **Estrés al estilo Dwarf Fortress, pero explicado:** se acumula solo con ánimo bajo −10, más rápido en los ansiosos y vulnerables, y baja con buen ánimo. Con estrés ≥ 70 hay probabilidad de crisis; **la personalidad elige cuál** (coléricos → Rabieta, sombríos → Melancolía, temerosos → Huida, soñadores → Ánimo creativo). Cada crisis abre una carta que nombra **el motivo que más pesaba**, para que el jugador sepa qué arreglar. Al terminar hay desahogo (+10) y dos días sin otra crisis, para evitar cadenas frustrantes.
  6. **Necesidades que nacen de la personalidad:** compañía (gregarios más), ocio (perezosos más), fe (solo devotos) y crear (solo soñadores o amantes de la artesanía). Quien no tiene una necesidad no la ve en su ficha: menos ruido en el teléfono.
  7. **Memoria:** 12 pensamientos cortos y 8 recuerdos largos por enano. Un pensamiento fuerte (|valor| ≥ 15) o repetido 3 veces pasa a recuerdo largo y puede mover un rasgo (la muerte de la pareja vuelve a alguien más sombrío y huraño para siempre).
  8. **Relaciones:** hasta 16 por enano, con opinión −100..100 y tipo (conocido, familia, pareja, amistad, rencor; con histéresis). Charlan quienes están a ≤ 3 casillas en el mismo nivel; la calidad depende de valores compartidos, cortesía, cólera, humor y la opinión previa. Las opiniones tibias se enfrían sin trato. Entre fundadores hay familias y quizá una pareja; las parejas nuevas abren una carta.
  9. **Habilidades:** nivel 0–20, experiencia cuadrática (200 + 30·L² por nivel), pasión 35/100/150 % como RimWorld; sobre nivel 10 se oxidan lento tras 3 días sin uso. Avisos solo en 5, 10, 15 y 20 (maestro, con carta) para no saturar el registro. Velocidad de trabajo 75 % + 6 % por nivel + ánimo/5, entre 50 y 200 %; en crisis, 50 %.
  10. **Metas de vida** elegidas según valores y rasgos; algunas se cumplen solas (llegar a maestro, pareja, cuatro amigos, llegar al fondo, agricultura 12) y dan +20 durante 30 días y una carta.
- **Rendimiento:** arreglos tipados por persona, sin objetos en los bucles; sistemas escalonados que nunca coinciden en el mismo tick (necesidades cada 10, social cada 20, crisis y entorno cada 50, habilidades cada 200, N1 cada 400). 500 enanos detallados cuestan unos 0,05 ms por tick de media en la prueba.
- **Pendiente:** belleza de salas (pensamientos `lugar_hermoso` y `lugar_feo` ya definidos), comida favorita, valores que hagan negarse a órdenes, y maestros y aprendices.

## 2026-12-18 · Sonido, vibración y sensación de juego

- **Duda:** cómo dar inmersión con sonido y tacto en un juego de colonias para celular, sin archivos de audio y sin molestar.
- **Qué hacen ellos:**
  - RimWorld: música con silencios, música de tensión en combate y sonidos distintos según la gravedad de la carta.
  - Dwarf Fortress (Steam): música dinámica.
- **Decisión:**
  - Audio 100 % sintetizado con Web Audio, en sesión "ambient" (respeta el silencio del iPhone y se mezcla con la música del jugador).
  - Música generativa modal con silencios, guiada por el ánimo y la tensión de la colonia.
  - Ambiente por profundidad.
  - Efectos con posición en el mapa.
  - Vibración escasa con 8 patrones (en iPhone solo toques de interfaz).
  - Efectos visuales sutiles, con topes, que respetan "reducir movimiento".
  - Subtítulos para los sonidos importantes.
- **Por qué:**
  - Cero bytes de descarga.
  - Variedad infinita sin fatiga.
  - El jugador sabe dónde está y qué pasó sin mirar.
  - Bajo consumo: nada se programa en silencio ni con la página oculta.
- **Detalle y fuentes:** `docs/experiencia/sonido-y-tacto.md`. Código en `src/audio/` y `src/feel/`; vista previa en `sound.html`.

## 2026-12-18 · Primeros minutos, sesiones cortas y director de eventos

- **Duda:** cómo enseñar el juego sin tutorial pesado, cómo encajar partidas de pocos minutos en el celular y cómo repartir los eventos para que haya historias sin castigos injustos.
- **Qué hacen ellos:**
  - RimWorld: "narradores" (Cassandra, Phoebe, Randy) que dosifican amenazas según la riqueza y el ritmo, con dificultades separadas; avisos con pausa automática.
  - Dwarf Fortress: sin director; las amenazas salen de la riqueza y la fama de la fortaleza; la versión de Steam agregó un tutorial y consejos, pero el inicio sigue siendo duro.
- **Decisión** (detalle y fuentes en `docs/experiencia/jugabilidad.md`; tareas EXP-01 a EXP-27 en `docs/experiencia/backlog.md`; contenido en `src/content/`):
  - Sin pantallas de tutorial: carta de llegada de dos líneas, **encargos** (máximo 3, sin castigo por ignorarlos), **pistas** de contexto (una a la vez, separadas al menos 40 s, con "ya sé esto") y las cartas de evento.
  - El juego **siempre abre en pausa** con un "Resumen al volver". Nueva velocidad ⏩ "Hasta que pase algo" (corre rápido y para ante cualquier novedad, o tras 2 días como máximo). Pausa automática según la gravedad de la carta.
  - **Avance mientras la app está cerrada: descartado.** El resumen al volver y ⏩ cubren la necesidad sin servidor y sin sorpresas. Tampoco hay notificaciones: no hay nada que avisar con el juego cerrado.
  - **Director v1 adelantado a la fase 3** (el diseño lo ponía en la 8): ritmos Madre Musgo / Viejo Martillo / Hueso Loco y durezas Refugio / Crónica / Leyenda / Polvo y Ceniza. La riqueza solo fija el tamaño de una amenaza; todo evento necesita una causa real en el mundo, explicada con "¿Por qué?". Red de seguridad en los primeros 5 días; si todos mueren, "Fin de un capítulo" en lugar de "game over".
  - Tono por defecto: sobrio con humor seco, español neutro con "tú", textos cortos con límites de largo; la primera opción de una carta es siempre la prudente.
- **Por qué:** los jugadores de ambos juegos se frustran con muertes sin causa clara y con inicios opacos. En el celular la partida se juega a ratos, así que el juego debe parar solo cuando importa y resumir lo que pasó.
- **Para David (con valor por defecto mientras tanto):** tono, magia, final, legado entre partidas y nombre del juego. Están en el backlog.

## 2026-12-18 · Estilo visual (pregunta abierta 7)

- **Duda:** ASCII o gráficos, y cómo hacerlos legibles en una pantalla chica.
- **Qué hacen ellos:** Dwarf Fortress pasó de ASCII a mosaicos de 32×32 en Steam porque el ASCII depende del color y excluía a jugadores daltónicos y con dislexia. RimWorld usa sprites simples con siluetas claras.
- **Decisión:** pixel art de 12×12 generado por código (`src/art/`), legible primero por brillo y forma y después por color. Cada nivel hacia abajo se ve más frío y oscuro. Ningún dato depende solo del color (patrones propios por casilla, colores Okabe-Ito en las marcas, cara + color en el ánimo). Enanos: sombrero y barba = identidad, pose = actividad, casco y escudo = reclutado. Zoom en escalas enteras.
- **Por qué:** cero archivos de imagen, contenido original, y se lee bien en 384 px. Detalle y fuentes en `docs/experiencia/visual.md`; vista previa en `art.html`.

## 2026-12-18 · Caminos: conectividad incremental por bloques y búsquedas con costo acotado

- **Duda:** cómo quitar el pico de 11,6 ms medido en el teléfono (500 enanos detallados y 10 000 simples, 0,58 ms por tick de media) sin perder el `reachable()` en O(1) ni el determinismo.
- **Medición previa (servidor, 128×128×10):** excavar una casilla disparaba el recálculo completo de la conectividad, 1,0 ms de media (3,5 ms en 256×256×8). Además, la asignación hacía hasta 16 búsquedas de 3000 nodos por pasada: 1,7 ms de media por pasada y picos de 5,3 ms. Un `path()` largo llegaba a 58 000 nodos expandidos (11,6 ms en 256×256×8). En el teléfono todo esto cuesta de 3 a 5 veces más.
- **Cómo lo resuelven ellos:**
  - Dwarf Fortress guarda un mapa de conectividad (un número de grupo caminable por casilla) para descartar destinos imposibles. Unir grupos es barato, pero cerrar un paso obliga a recalcular mucho, y las rutas largas o imposibles siguen siendo una causa conocida de caídas de rendimiento.
  - RimWorld divide el mapa en regiones de hasta 12×12 celdas y solo reconstruye las regiones tocadas ("sucias") al cambiar el terreno. La alcanzabilidad se consulta sobre regiones y salas, y en las rutas largas el A* usa distancias entre regiones como heurística.
- **Decisión:**
  1. **Bloques de 16×16 por nivel.** Dentro de cada bloque, un flood fill da las regiones locales. Encima hay un grafo de regiones, con aristas en los bordes entre bloques vecinos y en las escaleras alineadas entre niveles, y un union-find sobre ese grafo. `reachable()` sigue siendo O(1). `GameMap.setTile` anota la casilla en un registro circular (`changeLog`, 1024 entradas). Al consultar, solo se recalculan los bloques tocados y las aristas de sus bordes, y luego se rehace el union-find sobre las regiones, que son pocos miles. Si el registro se desborda, si la versión cambió por otra vía (como al cargar una partida) o si se ensució más de la mitad de los bloques, se recalcula todo. Los ids de componente dependen solo del contenido del mapa: el cálculo incremental y el completo dan exactamente los mismos.
  2. **`path()` con costo acotado:** primero un A* exacto de hasta 1024 expansiones. Si no le alcanza, busca un camino en el grafo de regiones y luego un A* restringido a ese corredor, como el HPA*. Siempre encuentra camino cuando `reachable()` es cierto. En la medición, el camino sale un 0,4 % más largo de media y un 8 % en el peor caso. Pasar un `maxNodes` chico conserva el comportamiento anterior: solo A* exacto y null si se agota.
  3. **Asignación con presupuesto de nodos:** 18 000 nodos expandidos por pasada (`ASSIGN_NODE_BUDGET`), sumando todas las búsquedas. Al agotarse, la pasada se corta y la siguiente retoma desde el mismo enano. Todo se cuenta en nodos, no en milisegundos, así que la simulación sigue siendo determinista.
- **Resultado (servidor):** excavar una casilla pasa de 1,0 a 0,06 ms en 128×128×10 y de 3,8 a 0,10 ms en 256×256×8. El peor `path()` pasa de 11,6 a 2,2 ms en 256×256×8. En la simulación de la prueba de rendimiento con 500 enanos (ticks 300 a 3000), el tick medio pasa de 0,49 a 0,29 ms, el p99 de 2,7 a 1,2 ms y el máximo de 5,3 a 2,9 ms. La asignación baja de 1,7 a 0,77 ms por pasada.
- **Costo:** con 500 enanos sin nada que hacer cerca, la excavación arranca algo más lenta (unas 1270 casillas cambiadas en el tick 500, frente a 1420), pero termina casi al mismo tiempo (tick 750 a 1000). El recálculo completo cuesta lo mismo que antes, y la memoria extra es de unos pocos arreglos del tamaño del mapa.
- **Por qué:** es la idea de las regiones de RimWorld con bloques fijos, que son más simples y suficientes con un mapa cúbico chico. El pico venía de hacer O(tamaño del mapa) en un solo tick. Ahora el trabajo por edición es O(bloque + regiones), y el de las búsquedas tiene un tope fijo por llamada y por pasada.
- **Pendiente:** si el número de regiones crece mucho (mapas muy porosos), hacer incremental también el union-find o usar el grafo de regiones como heurística en todos los caminos largos. Repetir la prueba en el teléfono (`bench.html`).

## 2026-12-18 · Arreglos de la auditoría de la fase 2: compañía, inspiración, entierros, huida, pensamientos y oficios visibles

- **Dudas:** (#5) la compañía nunca bajaba; (#7) el "Ánimo creativo" funcionaba como una crisis; (#8) los cadáveres quedaban para siempre y el "Vio un cadáver" se repetía; (#10) la Huida no movía al enano; (#11) había pensamientos definidos y nunca emitidos; (#6) la tabla de prioridades mostraba 8 oficios y solo uno tenía trabajos.
- **Qué hacen ellos:**
  - Inspiración: en RimWorld la inspiración llega con ánimo alto, es buena y no quita el control (trabaja mejor o crea algo). El "strange mood" de Dwarf Fortress sí quita el control hasta terminar el artefacto, y a muchos jugadores les frustra porque puede terminar en locura.
  - Muertos: RimWorld tiene tumbas y el trabajo de enterrar; Dwarf Fortress tiene la tarea "Burial" y, sin entierro, los muertos vuelven como fantasmas. En los dos, enterrar quita el malestar de ver cuerpos.
  - Crisis de huida: en RimWorld el "deambular" y la huida mueven al colono lejos de la colonia; lo que dice la carta se ve en el mapa.
  - Tabla de trabajo: RimWorld muestra todas las columnas siempre; con muchas, la pestaña se vuelve ilegible y existen mods solo para compactarla (Compact Work Tab) o para apagar columnas (Many Jobs). Dwarf Fortress también muestra todas las labores.
- **Decisión:**
  - **Compañía:** la pasada de necesidades corre con tick ≡ 7 (mod 10); se usa `Math.floor(tick / 10) % 2`.
  - **Ánimo creativo = inspiración:** `inBreak` ya no lo cuenta. El enano trabaja, obedece y se puede reclutar, con +25 % de velocidad en todo oficio durante 1 día (antes 3). Su carta es buena, no dispara la alerta 💢 ni el evento de crisis, y la ficha lo muestra como "✨ Ánimo creativo". Ya no sale de una crisis por estrés: solo del buen ánimo. Al terminar deja "Terminó la obra que imaginaba".
  - **Entierros:** cada cadáver crea un trabajo `JOB_BURY` del oficio **construcción** (cavar una tumba). Un enano va al cuerpo, trabaja 30 ticks y el cuerpo se retira del mapa (su ranura queda libre). Aviso "X enterró a Y" y pensamiento leve "Le dimos sepultura a Y" (+3) para quienes están a 8 casillas o menos. Los trabajos de entierro no se guardan: un sistema los recrea cada 20 ticks. Sin casilla de tumba por ahora (no hay arte ni salas): llega con los cementerios.
  - **Huida:** el enano se aleja al menos 10 casillas más del centro del grupo (BFS `PathFinder.nearest` acotado a 4000 nodos), una vez por crisis, y al terminar vuelve a donde estaba si no tiene otra cosa que hacer. Textos de Rabieta y Melancolía ajustados a lo que se ve.
  - **Pensamientos:** se emiten `excavo` (excavar roca; se vuelve "material favorito" a quien le gusta una roca), `reclutado` (al reclutar) y `creo_algo` (al llenar la necesidad de crear en ratos libres). `comio_favorita`, `comio_mal`, `durmio_bien`, `lugar_hermoso` y `lugar_feo` quedan marcados `pending` (no se borran porque el índice se guarda); una prueba comprueba que solo esos quedan sin uso.
  - **Prioridades:** la tabla y la pestaña Habilidades muestran botones solo para los oficios con trabajos (`ACTIVE_SKILLS` en `systems/worktypes.ts`: hoy minería y construcción). Debajo, una línea "Aún sin trabajos: …". Los niveles de todos los oficios siguen visibles en la ficha.
- **Por qué:** en el celular cada columna sin efecto es ruido y un toque perdido; mejor pocas columnas que sirven y que aparezcan solas al sumar trabajos. Premiar el buen ánimo en vez de castigarlo, y que el jugador tenga una acción ante una muerte (y la vea ocurrir), evita la frustración que los jugadores de los dos juegos describen.
- **Pendiente:** el punto de partida de la huida no se guarda (si se carga a mitad, el enano se queda donde está). Tumbas visibles y cementerio cuando existan salas.

## 2026-12-18 · Motor de eventos: métricas, director v1 y encargos (EXP-08 a EXP-11, EXP-13)

- **Duda:** cómo ejecutar el contenido de `src/content` (eventos, encargos, hitos) sin que cueste con 500 enanos, sin castigos injustos y con detalles que el diseño no fijaba: quién protagoniza un evento con dos actores, qué pasa con las setas si nadie las cosecha, si una herida de evento puede matar, cuándo se ve un encargo cumplido y cómo se guarda todo.
- **Qué hacen ellos:**
  - RimWorld: el narrador decide cada cierto tiempo con presupuesto por riqueza y adaptación; elige al colono afectado entre los que cumplen el requisito del incidente y, si no hay, el incidente no sale. Las cartas explican la causa. Las heridas sí matan, pero la dificultad baja la probabilidad al principio. Los alimentos silvestres se cosechan solo si el jugador los marca o hay zonas de cultivo.
  - Dwarf Fortress: sin narrador; los peligros (cavernas, agua, derrumbes) salen del mapa que cavó el jugador, y los enanos actúan solo sobre lo designado. Sus jugadores se quejan de muertes cuya causa no se ve.
- **Decisión** (código en `src/core/events/`, enganchado en `registerSystems` con la opción `events`):
  1. **Métricas** (`metrics.ts`): todo en enteros. Lo de los colonos es O(colonos) cada 10 ticks; lo del mapa se recalcula **solo en los niveles que cambiaron** (registro de cambios de `GameMap`), como mucho cada 20 ticks. `sala_mayor` = mayor grupo 4-conexo de suelo (abierto o huerto) en un nivel bajo tierra; las escaleras y la roca la parten. Unos 22 µs por tick para todo el módulo con 500 enanos. No se usan las regiones de `path` porque otro trabajo las está cambiando y no separan salas.
  2. **Actores:** se eligen con vuelta atrás (hasta 64 candidatos por rol): si el rol `b` exige relación con `a`, se prueba otro `a` antes de rendirse. Un mismo enano no protagoniza dos eventos en 2 días, salvo en cadenas, que heredan sus actores.
  3. **Director** (`director.ts`): cada 300 ticks, exactamente como `jugabilidad.md` §5. La primera amenaza nunca sale antes de `max(primeraAmenaza, redSeguridad + 1)`. **"El director rescata la comida":** dentro de la red de seguridad, si hay menos de una ración por colono, salen las setas sin sorteo (si no están en enfriamiento ni es invierno).
  4. **Setas ya marcadas para cosechar:** a diferencia de RimWorld y Dwarf Fortress, el evento deja las matas designadas. En el celular, un rescate que exige descubrir otra herramienta no rescata.
  5. **Heridas v1:** leve = −4 de ánimo 2 días; grave = −10 y sin trabajar 4 días ("Convalece de una herida"). **Ninguna herida mata todavía** (lo decide EXP-17), y dentro de la red de seguridad una grave se vuelve leve. Las pausas de evento también cortan el trabajo con su motivo visible.
  6. **Pensamientos de eventos** con etiqueta propia ("Vio el cielo otra vez"): viven en el estado de eventos y el módulo de personas los suma por un gancho (`People.moodHook`), así el guardado de personas no cambia.
  7. **Relaciones:** un efecto `relacion` cambia la opinión de a sobre b por completo y la de b sobre a a la mitad (los dos se enteran, pero quien actúa siente más).
  8. **Cartas:** llevan `gravity`, `cause` ("¿Por qué?") y `source`. Sin opciones, los efectos se aplican al aparecer; con opciones, al elegir. Si nadie responde en 2 días (o la carta se cae de la lista), se aplica la primera opción, la prudente.
  9. **Encargos** (`goals.ts`): se revisan cada 10 ticks (1 s real a 1×), así un encargo cumplido se reemplaza enseguida. Hasta 3, con al menos uno de progreso o curiosidad si existe. No se ofrece uno que ya está cumplido. Vencido o descartado, no vuelve en 3 días. Descartar es la orden `discard_goal` (una por día), registrada para repetir la partida. Los hitos al cumplirse dejan una carta azul.
  10. **Guardado:** bloque JSON "eventos" con su propio formato y **`SAVE_VERSION` 3**, que además guarda las cartas pendientes y el contador de ids (AUD2-01). La huella de estado incluye "sistemas", "eventos" y las cartas (AUD2-02). `registerSystems` valida todos los bloques antes de tocar la simulación (AUD2 #4).
- **Por qué:** cada evento sigue saliendo de una causa visible y queda explicado en la carta. El rescate de comida y las heridas que no matan cumplen la promesa de los primeros días sin depender de que el jugador conozca el juego. Lo caro (recorrer el mapa) se hace solo donde cambió.
- **Comprobado:** 200 semillas × 20 días sin órdenes: nadie muere antes del día 6 y no hay amenazas antes del día 8. Viejo Martillo da entre 0,6 y 1,2 eventos por día en una colonia que trabaja. Cada una de las 29 plantillas y cada opción se dispara en un escenario armado, sin llaves sin resolver.
- **Pendiente:** interfaz de encargos, de hitos y de crónica; "¿Por qué?" en la carta; elegir ritmo y dureza en la partida nueva (EXP-12). Columnas para partir salas (EXP-16), heridas completas (EXP-17) y obras con nombre (EXP-20).

## 2026-12-18 · Integración del arte, el sonido y las sesiones

- **Duda:** cómo conectar al juego el arte (`src/art`), el sonido y el tacto (`src/audio`, `src/feel`) y las sesiones cortas (EXP-01, EXP-03) sin romper el determinismo ni el rendimiento, y qué hacer en los detalles que los documentos dejaban abiertos.
- **Qué hacen ellos:** RimWorld pausa según el tipo de carta y la abre si es una amenaza, y la velocidad vuelve a 1× ante lo grave. Dwarf Fortress deja configurar, por tipo de aviso, si pausa o centra la cámara. Ninguno de los dos abre la partida en marcha. Los dos usan sonidos ligados a hechos concretos de la simulación (golpe de pico, aviso de combate).
- **Decisión:**
  - **Hechos explícitos del núcleo.** `Sim.emit` anota excavación (con lo que había: mineral), subida de nivel con título, inicio y fin de crisis y muerte con causa (`SimEvent`). Salen del estado, nunca del azar. No se guardan, no entran en la huella de estado y tienen tope (256). El worker los traduce a `Snapshot.events` con posición en cualquier nivel. `SnapshotWatcher` usa esos hechos y solo deduce lo demás (golpes de pico, huertos, día y noche, cartas, hambre).
  - **Pausa automática en el worker, tick por tick,** con la tabla de `jugabilidad.md` §3.4 (`src/core/autopause.ts`). Así para en el tick exacto, también a 4×. Las cartas con opciones sin respuesta se resuelven con la primera opción a los 2 días. Esto ocurre dentro de la simulación y no se registra como orden, así que la repetición da lo mismo.
  - **Siempre abre en pausa con el resumen.** El resumen se muestra en cada apertura de la app (el CA de EXP-01 lo pide al recargar) y al volver de segundo plano tras más de 2 minutos. La hora real del guardado va en `localStorage`, fuera de la partida.
  - **Zoom entero al soltar el gesto:** el tamaño de casilla queda en múltiplos de 12/dpr (en el Pixel 7: 4,57 · 9,14 · 13,7 · 18,3 · 22,9 px…). Por debajo de 10 px CSS se ven colores planos y puntos.
  - **Hora del día:** el día del juego empieza al amanecer, porque ahí ya sonaba "Amanece". La primera mitad del día es de luz y la segunda, de noche. La partida empieza de día.
  - **Respaldo de partidas incompatibles:** si la carga falla al arrancar, la partida se copia a una ranura `respaldo` que nunca se pisa con una más vieja, y se ofrece exportarla.
- **Por qué:** los hechos explícitos dan el sonido en el lugar justo, también en otros niveles, sin costo apreciable y sin tocar la simulación. Pausar en el worker evita que a 4× pasen varios ticks entre la carta y la pausa. El resumen siempre visible cumple la regla de "parar solo cuando importa y resumir lo que pasó". El zoom entero mantiene el pixel art nítido.
- **Medido:** con Playwright en Pixel 7 (dpr 2,625, Chrome sin interfaz y con raster por software), `medirDibujo(500)` en la consola con los 500 enanos en pantalla da 4,5 ms de CPU por cuadro (p95: 6 ms), contra 0,1 ms sin enanos. Con raster por software los cuadros llegan cada 44 ms; en el teléfono el raster va por GPU. Fuera de los gestos y los efectos, el mapa se redibuja solo cuando cambia el cuadro de animación (cada 140 ms). Falta medirlo en el teléfono de David.

## 2026-12-18 · Revisión fase 2 en la simulación: comida silvestre, muertes con causa, metas, escaleras marcadas (REV2-01, 04, 05, 06, 07)

- **Duda:** sin huerto, la colonia moría de hambre entre los días 8 y 9 aunque la superficie está llena de hongos comestibles, porque solo dan comida si el jugador los marca para excavar y nada lo dice. ¿Los enanos deben buscar comida solos? ¿Cuánto debe rendir para no quitarle sentido al huerto? Además: la muerte no tenía carta ni causa en la ficha, "Formar una familia" se cumplía el día 1 y marcar una sala pisaba la escalera marcada.
- **Qué hacen ellos:**
  - RimWorld: las bayas silvestres se cosechan solo si se marcan (o con zonas de cultivo); la wiki la describe como la fuente principal antes del primer cultivo y dice que alcanza para vivir, pero que cuesta mucho trabajo, por eso conviene sembrar. En invierno las plantas se congelan y ya no se pueden comer.
  - Dwarf Fortress: la recolección de plantas exige la labor activada y marcar los arbustos; cada arbusto desaparece al recogerlo y la cosecha sube con la habilidad de herbolaria. La wiki la llama un arreglo rápido para una escasez: cultivar da más por el mismo trabajo.
  - En los dos, un jugador nuevo que no sabe marcar se muere de hambre. Es justo la frustración que vimos en la revisión.
- **Decisión:**
  1. **Recolección automática** (`systems/forage.ts`, trabajo `JOB_FORAGE` sin marca, oficio **agricultura**, que pasa a `ACTIVE_SKILLS`): si la comida (más la que prometen las recolecciones abiertas y las setas marcadas) no alcanza para 1,5 días de los vivos, se abre un trabajo sobre la casilla de hongos libre más cercana a un colono. Hay como mucho una recolección por cada 3 colonos. Cada casilla da 2 de comida en primavera y verano y 1 en otoño e invierno (1 más con agricultura 8 o más), lleva 60 ticks de trabajo y desaparece (queda suelo). Con menos de medio día de comida, recolectar vale como prioridad 1 para quien tenga agricultura activada, para que una mina grande no mate de hambre a la colonia. Si hay comida de sobra, se sueltan las recolecciones que nadie empezó. El registro avisa "Queda poca comida: los enanos salen a recolectar… Un huerto da más y sin trabajo" (como mucho cada 3 días).
  2. **Convive con el rescate del director** (`events/mapfx.ts`, setas ya marcadas para excavar): la recolección nunca toma una casilla marcada, cede la suya si el jugador o un evento la marca, y cuenta las setas marcadas como comida en camino.
  3. **Ficha:** un enano con hambre y sin comida figura como "Buscando comida" en vez de "Sin hacer nada"; recolectando, "Buscando comida" o "Recolectando hongos silvestres".
  4. **Muerte (REV2-05):** `kill` abre una carta **mala** "Murió X" con la causa, quiénes lo lloran (pareja, familia y amigos vivos) y, si fue de hambre, la pista del huerto; `EventCard.cause` dice "Murió de hambre.". `PersonCard.death` (opcional) trae causa, tick y "Murió de hambre el día 8 de primavera.". El módulo de personas lo guarda en dos columnas nuevas (**formato de personas 2**; el formato 1 se sigue leyendo). Con 0 vivos sale la carta **amenaza** "Fin de un capítulo" (lo mínimo de EXP-22), que la pausa automática detiene.
  5. **Mayúsculas (REV2-06):** el motivo de la carta de crisis baja solo su primera letra, y no la toca si empieza con un nombre de la colonia (`lowerFirst`).
  6. **Metas (REV2-07):** un fundador que llega con pareja no puede tener "Formar una familia" (se elige otra con los mismos pesos), y nadie recibe "Hacer florecer la tierra" si ya tiene el nivel de agricultura que la cumple.
  7. **Escaleras marcadas (REV2-04):** pintar Excavar sobre una casilla marcada como Escalera conserva la escalera, porque la escalera ya incluye excavar (`Sim.designate`). Además `systems/reach.ts`, cada 100 ticks, revisa por nivel si hay trabajos de marcas y ninguno está reclamado ni tiene acceso alcanzable por algún colono. Si eso dura 1000 ticks, el registro avisa "Nadie puede llegar a lo marcado en el nivel −N: falta una escalera." (como mucho cada 2 días).
- **Por qué:** en el celular, el jugador no tiene que conocer una herramienta para que la colonia no se muera en 4 minutos. La comida silvestre mantiene la colonia viva pero **al filo**: siempre con menos de 2 días de comida, enanos ocupados recolectando en vez de cavar y menos rendimiento con el frío. El huerto (8 de comida por día, sin trabajo) sigue siendo la forma de prosperar y apaga la recolección sola. Avisar en el registro y en la carta convierte cada muerte y cada bloqueo en una causa que se ve.
- **Comprobado sin pantalla** (mapa normal, 7 colonos, sin órdenes, sin director de eventos): semillas 11 y 2026 viven **60 días** con los 7 colonos (antes, la primera muerte llegaba en el día 7,4 y no quedaba nadie en el día 9). La comida oscila entre 11 y 13 (mínimo 4) y la recolección ocupa un 4–6 % del tiempo de los enanos. Con el director, 9 y 10 vivos a los 60 días. Con 2 huertos, 217 de comida en el día 20 y ninguna recolección. 50 semillas en 64×64: nadie muere antes del día 10. Pruebas en `systems/revision2.test.ts`.
- **Pendiente (interfaz, otro agente):** alerta "Comida para ~N días" (REV2-01 b), mostrar `PersonCard.death` en la ficha del muerto sin Ordenar ni Reclutar, y llevar con un toque al nivel del aviso de REV2-04. Con la colonia al filo, la alerta de comida necesita histéresis para no saltar a cada rato. Las recolecciones no se ven en el mapa porque no tienen marca. Si hiciera falta, la interfaz puede pintarlas desde el tablero de trabajos.
