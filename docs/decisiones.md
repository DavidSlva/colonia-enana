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
  - **Pendiente:** ~~guardar el registro dentro de la partida~~ (✅ resuelto: el registro y las órdenes van en el guardado desde `SAVE_VERSION` 2) y guardar el estado interno de los sistemas (reclamos de trabajos, caminos). Hoy, al cargar, ese estado se reconstruye. La partida sigue siendo coherente, pero no idéntica tick a tick a una que no se cerró.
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
- **Pendiente:** ~~interfaz de encargos, de hitos y de crónica; "¿Por qué?" en la carta~~ (✅ resuelto en "Interfaz de la fase 3: Pendientes, ⏩, encargos, pistas, "¿Por qué?" y fecha corta"); elegir ritmo y dureza en la partida nueva (EXP-12). Columnas para partir salas (EXP-16), heridas completas (EXP-17) y obras con nombre (EXP-20).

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

## 2026-12-18 · Fase 3: fauna y caza, fuego y piedra tallada

- **Duda:** cómo meter caza, fuego y herramientas de piedra en la Era de la Piedra Viva sin microgestión en el celular, sin romper la presión de comida que dejó REV2-01 y sin costo con 500 enanos. Detalles que el diseño no fijaba: qué animales hay y cuándo, quién caza y qué se arriesga, qué quema una hoguera, qué gana la comida cocinada, cómo se gastan las herramientas y qué pasa si no existe un sistema de heridas.
- **Qué hacen ellos:**
  - RimWorld: se caza solo lo que el jugador marca, uno por uno; algunas especies se vuelven contra el cazador cada vez que reciben un golpe (y en manada), y los cazadores disparan desde lejos para reducir ese riesgo ([Hunt](https://rimworldwiki.com/wiki/Hunt), [Turn Manhunter Chance](https://rimworldwiki.com/wiki/Property:Turn_Manhunter_Chance_When_Attacked)). Los jugadores cuentan colonias arrasadas por un animal con 10 % de revancha. La fogata quema 10 de madera por día (más con lluvia sin techo), calienta, cocina y hay que reabastecerla a mano ([Campfire](https://rimworldwiki.com/wiki/Campfire)). Comer crudo da −7 de ánimo y la comida simple rinde ~180 % de lo crudo ([Food](https://rimworldwiki.com/wiki/Food)). El fuego se propaga con brasas a unas dos casillas y depende de la inflamabilidad ([Fire](https://rimworldwiki.com/wiki/Fire)), algo que los jugadores viven como injusto.
  - Dwarf Fortress: el cazador elige presa solo y no la suelta aunque se le quite el oficio; duerme afuera y se amarga; la elección de arma falla ([Hunter](https://dwarffortresswiki.org/index.php/DF2014:Hunter)). La fauna llega con un tope de población por especie que se puede extinguir localmente ([Extinction](https://dwarffortresswiki.org/Extinction)).
  - (Las wikis no se pudieron abrir desde esta sesión; lo de arriba sale de los extractos del buscador.)
- **Decisión** (código en `src/core/systems/stoneage.ts` y `fauna.ts`; constantes en `tuning.ts`):
  1. **Fauna propia y barata:** 4 especies (corzuelo, hozador, garrón, tragaluz) en arreglos de 48 ranuras fijas. Se mueven sin buscar caminos: un paso por animal cada 5 ticks (deambular, huir, acechar, irse). **Por estación:** los corzuelos llegan en primavera en manada por un borde, crían hasta su tope y se van al llegar el invierno; los garrones (fieras) bajan **solo en invierno**; los hozadores y tragaluces salen de grietas en lo ya excavado (los tragaluces desde z ≥ 3). Ninguna fiera antes del día 10. Una manada de corzuelos pasta lejos del campamento al empezar.
  2. **Caza a pedido, con un toque:** por defecto **no se caza nada** (la recolección ya es la red automática y no queremos quitarle la presión al huerto). El jugador marca un animal (orden `hunt`) o pone una especie en "cuando falta comida" o "siempre" (orden `hunt_species`): un toque cubre toda la estación, no uno por animal como en RimWorld. La fiera que hiere a alguien queda marcada sola (defensa). Oficio **combate** (como Tiro en RimWorld; no hay oficio de caza en `SKILLS` y agregarlo cambiaría el guardado de personas).
  3. **Cómo se caza:** el trabajo sigue al animal; el cazador se acerca y lanza desde 3 casillas. La presa huye de quien camina cerca pero no de quien está quieto apuntando (acecho). Acertar: 50 % + 2 por nivel de combate + 15 con herramienta (tope 95). Abatida da carne (a la comida), cuero y hueso; una cría, la mitad.
  4. **Riesgo con causa:** una fiera responde a cada intento con 35 % de ataque; una presa mansa, 4 % de coz leve. Las fieras atacan a quien anda cerca **fuera de la luz de una hoguera** (45 % de herir, 25 % grave). **Heridas:** se usa el sistema que ya tiene el motor de eventos (`injure`: leve −4 dos días; grave −10 y reposo cuatro días; en la red de seguridad la grave se vuelve leve; ninguna mata, como EXP-17). La herida grave abre carta con "¿Por qué?". Más el pensamiento "Lo atacó una fiera".
  5. **Hoguera (`Tile.Hearth`, orden `hearth`)**: cuesta 3 de piedra y se arma al instante, como el huerto. **Es el taller de la era:** luz (las fieras no entran en 5 casillas), calor, cocina y tallado. **Combustible sin acarreo:** cada hoguera toma sola 1 unidad del almacén cada 600 ticks (2 por día) y vuelve a prender sola cuando hay. El combustible sale de **excavar tierra (raíces y turba) y hongos (tallos)**, cosas que la colonia ya hace; en RimWorld el reabastecimiento es un trabajo más que en el celular solo suma toques.
  6. **Frío:** en invierno, quien está en los niveles 0 a 2 sin una hoguera encendida cerca recibe "Pasó frío" (−6); junto al fuego, "Se calentó" (+3). Más hondo la roca abriga. Cada cuero abriga a un enano.
  7. **Cocina:** con una hoguera encendida y comida cruda, se cocina en un puesto junto al fuego (oficio cocina): 2 crudas → 3 raciones (4 con cocina ≥ 8). Las raciones cocinadas son parte de la comida y se comen primero: "Comió algo cocinado al fuego" (+5). Nada de castigo por comer crudo: preferimos premiar.
  8. **Incendio con causa clara:** solo una hoguera **pegada** (8 vecinos) a hongos o a un huerto puede soltar chispas (3 ‰ por pasada de 100 ticks, ~3,5 % por día). Quema esas casillas, chamusca a quien esté al lado y abre una carta que dice la causa. Al armarla junto a ellos, el aviso lo advierte. Lejos, nunca: sin la propagación que frustra en RimWorld.
  9. **Piedra tallada:** junto a una hoguera (encendida o no) se tallan herramientas (oficio artesanía) con 2 de piedra, o 1 de piedra y 1 de hueso, hasta tener 1 por cada 2 enanos. Quien excava o caza toma una sola del almacén: +30 % de velocidad (y acierta más cazando). Se gasta con ~2 días de trabajo y se rompe con aviso. Sin pantalla de inventario: es automático, como las mesas de trabajo "hasta tener N" de RimWorld.
  10. **Código compartido, cambios mínimos:** `JobBoard.custom` registra trabajos de módulos (tiempo, fin y etiqueta) y `validateJobs` no los toca; `worksOnTile` (entierro, cocinar, tallar); `JobBoard.move` para que la caza siga a la presa; ganchos `speedHook`, `eatHook`, `digHook` en `SystemsState`. `ACTIVE_SKILLS` suma cocina, artesanía y combate.
  11. **Guardado y determinismo:** bloque "piedra" (formato en `stoneage.ts`, versión propia) vía `saveHooks`, sin subir `SAVE_VERSION`; entra en `stateHash`. Azar de los flujos "fauna", "caza" y "fuego".
- **Por qué:** cada cosa nueva se maneja con uno o dos toques (marcar, política por especie, poner una hoguera) y todo lo demás es automático. Cada riesgo tiene una causa que se ve y una respuesta: encender fuego, no cazar fieras, no poner la hoguera junto al huerto. La hoguera junta luz, calor, cocina y taller en un solo objeto: en una pantalla chica, un objeto que sirve para mucho es mejor que cinco edificios.
- **Comprobado:** 16 pruebas en `systems/stoneage.test.ts` (hoguera y combustible, cocina, frío, pieles, incendio, tallado y desgaste, caza, política, ataque, luz, migración, cría, guardado, repetición del registro de órdenes). Con 500 enanos, 48 animales cazados y 16 hogueras: unos 0,06 ms por tick para fauna, caza y fuego (`stoneage.perf.test.ts`). Las pruebas de REV2-01 siguen pasando: sin órdenes, la colonia sigue al filo.
- **Pendiente:** ~~interfaz~~ (✅ resuelto en "Interfaz de la fase 3: caza, fuego y almacén"). Reclutados que atacan animales. Cuero para ropa y hueso para algo más que herramientas en la era 2. ~~El combustible no tiene otra fuente que excavar~~ (✅ resuelto en "Combustible que alcance: tallos secos de los huertos", AUD3-02).

## 2026-12-18 · Interfaz de la fase 3: Pendientes, ⏩, encargos, pistas, "¿Por qué?" y fecha corta

- **Duda:** cómo mostrar en una pantalla de 384 px lo que pide atención, los encargos, las pistas y el avance rápido sin llenarla de paneles.
- **Qué hacen ellos:**
  - **RimWorld:** alertas apiladas a la derecha (cada una lleva a su causa al tocarla), cartas con color según la gravedad, el "Aprendiz" con conceptos que aparecen según el contexto y velocidades hasta 3× (4× en modo desarrollador). Funciona en pantalla grande; en el teléfono la columna de alertas taparía el mapa.
  - **Dwarf Fortress (Steam):** avisos que pausan y una lista de anuncios. El jugador nuevo no sabe qué mirar primero, y el exceso de avisos se apaga a mano en archivos de configuración.
- **Decisión:**
  1. **Pendientes:** un solo botón de una línea bajo el HUD, con lo más urgente y el total; se oculta si no hay nada. Si hay un solo elemento, tocarlo lleva directo a donde se arregla; con varios abre la lista. Los rangos son los de `jugabilidad.md` §3.5. La lista la arma la pantalla (`src/client/pending.ts`, función pura con pruebas), porque "carta sin leer" y "muerte sin ver" son del jugador; el worker manda en la foto lenta lo que solo él sabe: heridos graves, ociosos (más de medio día), marcas que nadie alcanza (misma regla que `reach.ts`, pero a medio día en lugar de uno) y encargos cumplidos. Los ociosos llevan a ⛏ si no hay nada marcado y a 📋 Trabajo si hay trabajo. "Nadie llega al nivel −N" lleva la cámara a ese nivel y elige 🪜.
  2. **Comida con histéresis:** la recolección automática deja la comida mucho tiempo bajo 3 días. El aviso pausa una vez al bajar de 3 días y otra solo si empeora (menos de medio día o hambre crítica). Se rearma al pasar de 4 días, o pasa del nivel crítico al de "poca comida" si sube de 1,5 días.
  3. **⏩ "Hasta que pase algo":** cuarta posición del botón de velocidad, a 8×. Arranca aunque el juego esté en pausa y se detiene ante cualquier novedad: carta nueva (de cualquier color, y la abre), muerte, crisis, encargo cumplido, herida grave, comida para menos de un día, marcas nuevas que nadie alcanza, o tras 2 días. Al detenerse queda en pausa y a 1×, con el motivo en la etiqueta de pausa. Pausar a mano también lo termina.
  4. **Encargos:** barra plegable arriba a la derecha (se recuerda plegada o abierta), con hasta 3 renglones de 48 px: ícono, título, porcentaje y barra. Las necesidades llevan un borde ámbar. Tocar uno abre su descripción, plazo, progreso y pista, con "Mostrar dónde" (burbuja sobre la herramienta) y "Descartar" (uno por día; el botón lo dice si ya se usó). Al cumplirse uno, destello de la barra y aviso; queda en Pendientes hasta abrir la barra.
  5. **Pistas:** motor en `src/client/hints.ts` con las reglas de `hints.ts`: una a la vez, 40 s entre pistas, una vez por partida (por semilla), "Ya sé esto" silencia el tema para siempre, nunca con una carta, panel o modo de orden abiertos (si una carta la tapa, vuelve a la fila). La burbuja apunta a su ancla con una flecha y resalta el botón. Las pistas sin ancla visible van al tercio inferior para no tapar a la colonia. Menú → Guía lista las vistas y deja reactivar los temas silenciados.
  6. **Cartas:** "¿Por qué?" despliega `card.cause` en la misma carta y no se cierra con la actualización de la lista. El sonido de la carta sale de `card.gravity` (las palabras quedan solo de respaldo).
  7. **Fecha corta:** "D4 · Prim. · A1" en el HUD (la larga, en el title). Si no cabe con el nivel, el nivel baja a una segunda línea y todo lo de abajo se acomoda (`--hud-b`, medido con ResizeObserver). La barra de niveles se ancló abajo a la derecha para dejar sitio a los encargos, y la etiqueta de pausa pasó a estar sobre las herramientas.
  8. **Menú:** Crónica (por estación, ★ para lo importante), Camino de la era (hitos con progreso) y Guía.
  9. **Recolección visible:** las casillas con recolección automática pendiente llevan un punto claro pequeño en la esquina (sin marca del jugador, para que se entienda por qué los enanos van hacia ahí).
- **Por qué:** en el teléfono cabe una sola línea de alertas, no una columna. Un botón que lleva a la causa cumple la regla E de `revision-jugabilidad` (claridad de causas) sin tapar el mapa. ⏩ reemplaza al "avance con la app cerrada" para sesiones de 3 minutos.

## 2026-12-18 · Fase 3: tradición oral y espíritus de la roca

- **Duda:** cómo hacer que la colonia recuerde su historia sin escritura (era 1), cómo nacen las creencias y cómo pasar de 29 a 40 plantillas de eventos sin perder la regla de "causa en el mundo".
- **Dwarf Fortress:** los dioses salen de "esferas" (piedra, fuego, muerte…) y los enanos devotos necesitan rezar; sin un lugar donde hacerlo se ponen tristes o distraídos, y quien venera a varios dioses a veces nunca reza a todos ([wiki: oración](https://dwarffortresswiki.org/index.php/Pray), [templos](https://dwarffortresswiki.org/Temple), [deidades](https://dwarffortresswiki.org/Deity)). Las formas de poesía, música y danza se generan y se difunden porque los personajes se las enseñan unos a otros, pero el jugador casi no las lee ([MetaFilter](https://metafilter.com/148240/Dorf-poetry-music-and-dance)). Las notas de Threetoe (Dog-man) piden leyendas que se olvidan con el tiempo, que solo conservan personas importantes o libros, y un mismo hecho contado de muchas maneras ([Bay 12](https://mail.bay12games.com/dwarves/story/tt_dogman.html)). Lo profundo existe, pero queda escondido en Legends.
- **RimWorld (Ideology):** la ideología se cree con una "certeza" que sube con el buen ánimo y baja con intentos de conversión; los rituales tienen calidad y dan ánimo ([wiki: ideoligión](https://rimworldwiki.com/wiki/Ideoligion)). Los jugadores se quejan de la microgestión (casillas que marcar antes de jugar), de los castigos de ánimo por rituales obligatorios que no se hicieron y de rituales que se cortan ([Steam](https://steamcommunity.com/app/294100/discussions/0/3058491773335001492)).
- **Qué decidimos (todo en `src/core/lore`, datos y gramáticas en `src/content/tradicion.ts`):**
  1. **Relatos que nacen de la crónica.** Cada línea de importancia 2 o 3 (no los encargos) y cada muerte se vuelve un relato que saben los testigos, cada uno con su fidelidad (0..100). Al empezar, el clan ya sabe el mito de origen de cada espíritu.
  2. **De boca en boca.** Cada cuarto de día, con una probabilidad que baja con los años del hecho, alguien lo cuenta: entre dos que lo saben habla el **mayor**, y entre tres oyentes se prefiere al que no lo sabe y al **más joven**. El oyente pierde algo de fidelidad (menos si quien cuenta valora la tradición o tiene trato social), y la memoria se gasta despacio aunque nadie lo cuente.
  3. **Cuatro etapas de texto, sin guardar texto extra:** fiel, exagerado (una frase que agranda según el tono), confuso (los nombres se vuelven "un ancestro del clan" y se atribuye a un espíritu) y mito ("En los tiempos de antes, …"). El texto se arma de la fidelidad y el id del relato.
  4. **Olvido.** Lo que nadie cuenta en 60 días empieza a olvidarse. Sin nadie vivo que lo sepa, el relato se pierde y queda en la crónica ("Ya nadie recuerda…"). Hay como mucho 40 relatos vivos.
  5. **Efectos en la gente:** oír un relato por primera vez deja un pensamiento según su tono (orgullo, miedo, pena, asombro); saber dos o más de orgullo o de miedo deja un pensamiento diario. Un relato contado 6, 12 y 24 veces empuja un punto un valor de la cultura (trabajo, tradición, familia, saber, artesanía, naturaleza o fe) y el de quienes lo saben.
  6. **Espíritus por semilla.** Tres por colonia, con nombre de sílabas propias, epíteto, forma, temperamento (generoso, celoso, caprichoso) y mito de origen hechos con gramáticas. Se reparten **todas** las esferas (piedra, fuego, muerte, profundidad, agua, hongos, oscuridad, cielo, montaña, sueños), así toda señal tiene dueño.
  7. **Señales sin magia (decisión por defecto de la pregunta 4: ambiguo, solo creencia).** Los eventos de `SENALES` (temblor, derrumbe, crecida, setas, veta…) suben o bajan el **favor** que la colonia le atribuye al espíritu de esa esfera. El favor solo cambia creencias y ánimo: los creyentes temen al espíritu enojado y se alegran con el complacido. Nunca cambia el mapa ni las reservas.
  8. **Creencia por enano:** devoción 0..100 con base en la piedad y el valor fe; creyente desde 50. Cada uno venera al espíritu de la esfera de su mejor oficio (minería → piedra, agricultura → hongos…). Las ofrendas suben el favor y la devoción y satisfacen la necesidad de fe ya existente.
  9. **Sin rituales obligatorios ni pantallas de configuración.** Las ofrendas y los ritos llegan como cartas con dos opciones y costo visible ("Dejar la ofrenda (−3 comida)"); negarse cuesta poco ánimo a uno solo. Es lo contrario de la microgestión que critican en Ideology.
  10. **49 plantillas de la era 1** (antes 29; 4 solo salen encadenadas; el texto decía 48, corregido en la auditoría de la fase 3): 6 de tradición (relato junto al fuego, dos versiones, relato en peligro, canción de hazaña, miedo heredado, preguntas sin fin), 7 de espíritus (ofrenda pedida, enojo, buenas señales, sueño con dueño, burla, primer altar, palabras para el muerto) y 6 naturales, del subsuelo y de arrebato (rayo seco, bandada, geoda, río oscuro, hongos que brillan, arrebato por una visión). Todas con causa en `condiciones` y "¿Por qué?". Condiciones nuevas: `relatos` (por tono y estado deformado o en peligro) y `espiritu` (enojado, complacido). Filtros nuevos: `creyente`, `sabeRelatos`, `custodio`, `edad`. Efectos nuevos: `contarRelatos`, `fijarRelato`, `ofrenda`, `devocion`, `valorCultura`, `mito`. Variables nuevas: `{espiritu}` y `{relato}`.
  11. **Estado y determinismo:** bloque propio "tradicion" en el guardado (`LoreState`, JSON), en `stateHash` y validado antes de instalar (un bloque dañado no carga). Azar de los flujos "tradicion" y "espiritus". Vistas para la interfaz: `storiesOf` (ficha), `beliefOf` (ficha), `traditionView` y `pantheonView` (menú).
- **Por qué:** en el teléfono no cabe un modo Leyendas; la tradición tiene que verse en la ficha y en cartas cortas. Que los relatos se deformen solos da la variedad de "un hecho, muchas versiones" sin escribir cada versión, y que los mayores los pasen a los jóvenes conecta con las generaciones de la fase 3. Mantener lo sobrenatural como creencia deja abierta la pregunta 4 sin romper nada si después se decide que los espíritus actúan.
- **Pendiente:** ~~la interfaz~~ (✅ resuelto en "Interfaz de la fase 3: vida, tradición y espíritus"); un lugar de rezo construible (hoy, la bandera `altar_de_piedra`); cismas cuando la devoción de muchos se aleje de la cultura (fase 7).

## 2026-12-18 · Fase 3: nacimientos, muertes y generaciones

- **Duda:** cómo envejecen, se reproducen, crían y mueren los enanos para que una colonia pueda vivir 100 años con historias propias (o morir por causas que se entienden) sin reventar el rendimiento del teléfono.
- **Qué hacen ellos:**
  - **Dwarf Fortress:** bebé hasta 1 año, niño hasta los 12, adulto después; los enanos mueren de viejos entre los 150 y 170 años y la edad no cambia sus capacidades. Los nacimientos los frena un tope en un archivo de configuración (`BABY_CHILD_CAP`, por defecto 100 niños o 1000 % de los adultos), que solo impide embarazos nuevos: las oleadas de migrantes lo rebasan. Los jugadores se quejan de oleadas con un tercio de niños, de que los niños casi no trabajan ("The Children are not our future") y de la lentitud con mucha población (el punto dulce de muchos es ~100 enanos; 140 da 10–15 FPS).
  - **RimWorld (Biotech):** bebé 0–3, niño 3–13, adulto desde 13; por defecto la niñez corre ×4 hasta los 13 porque a ritmo real tardaba demasiado. Momentos de crecimiento a los 7, 10 y 13 eligen rasgos y pasiones según lo que aprendió. Embarazo de 18 días; la probabilidad por pareja = fertilidad de la madre × fertilidad del padre × enfoque (evitar ×0,25, normal ×1, buscar ×4); la fertilidad baja con la edad. Los rasgos no se heredan (solo los genes). Quejas: niños que tardan en crecer, bebés que exigen atención constante y controles de natalidad en menús.
  - Fuentes: [DF, edad](https://dwarffortresswiki.org/index.php/Age), [DF, niños](https://dwarffortresswiki.org/Children), [Steam, tope de niños](https://steamcommunity.com/app/975370/discussions/0/4353368163569073359), [Steam, demasiados niños migrantes](https://steamcommunity.com/app/975370/discussions/0/3727324132816628923), [RimWorld, niños](https://www.rimworldwiki.com/wiki/Children), [RimWorld, momentos de crecimiento](https://www.rimworldwiki.com/wiki/Growth_moments), [RimWorld, reproducción](https://rimworldwiki.com/wiki/Reproduction), [RimWorld, fertilidad](https://www.rimworldwiki.com/wiki/Fertility). (Los wikis no se pudieron abrir desde la sesión; los datos salen de los extractos del buscador.)
- **Decisión** (`src/core/people/life.ts` con las constantes, sección "Vida" de `people.ts`):
  1. **Edad en años del calendario** (72 000 ticks/año) y **tres etapas:** niño (0–11), adulto (12–74) y anciano (75+). La **niñez corre ×3** (RimWorld usa ×4): un recién nacido es adulto a los 4 años del calendario. Así, en 100 años caben 4 a 6 generaciones.
  2. **Qué puede hacer cada etapa:** el niño menor de 6 no trabaja: juega, sigue a quien lo cuida y aprende. De 6 a 11 solo ayuda con agricultura (recolectar), al 60 % de velocidad. No se lo puede reclutar ni darle órdenes directas (en DF los niños acaban en los asedios). El anciano trabaja al 80 % y enseña la mitad más. En la ficha, "Niña: juega y aprende…" lo explica en una línea.
  3. **Parejas y embarazo:** además de las parejas que nacen en las charlas, hay un **cortejo diario** entre adultos sin pareja que se aprecian (opinión mutua ≥ 30, diferencia de edad ≤ 30, sin parentesco), más probable cuanto más se aprecian. Hay embarazo en parejas vivas de distinto sexo, con probabilidad diaria = base × fertilidad por edad de los dos (mujeres hasta los 60, hombres hasta los 90) × deseo de familia (valor "familia" de los dos) × comida × lugar. Dura una estación y le sigue un año de crianza sin nuevo embarazo. Sin menús de natalidad: la colonia se regula sola.
  4. **Control de población, con causa visible:** la **comida** guardada (0 % por debajo de 2 días por cabeza, 100 % desde 8) y el **lugar** (cupo = 10 + casillas excavadas bajo tierra / 8; la fertilidad baja en el último cuarto y es 0 al llenarse) frenan los embarazos. Si una pareja fértil no busca hijos por eso, el registro lo dice una vez por estación ("No queda lugar para más familias: hay que excavar más salas."). `growthStatus()` da los números para la interfaz. Además, los que nacen con **500 detallados** quedan en N1 (decisión de escala) y suben a N0 cuando se libera lugar (con 10 de margen).
  5. **Herencia con mutación:** rasgos = 60 % la media de los padres + 40 % propio; 1 de cada 10 rasgos muta del todo y la mitad de los niños trae una seña extrema propia. Valores = media de los padres ± 8, y 1 de cada 5 trae una convicción propia. Gustos y miedos se heredan a veces; cada pasión de un padre pasa con 40 % y, si no queda una mayor, nace una propia. La ficha y la carta de nacimiento dicen lo heredado ("Tiene el carácter colérico de su madre, Hilda Musgo"). A diferencia de RimWorld, el carácter se hereda en parte porque las familias con rasgos comunes dan historias.
  6. **Crianza:** cada 200 ticks, cada niño aprende los oficios de los adultos cercanos (mismo nivel, ≤ 8 casillas) hasta un nivel menos que su maestro; si no hay nadie cerca, aprende a medias de sus padres. Los ancianos enseñan la mitad más. A veces un valor del niño se acerca al de quien lo cría. El maestro recibe "Le enseñó lo que sabe a {o}". Los niños van a buscar a quien los cuida (madre, padre u otro pariente adulto) si se alejan más de 5 casillas o cambian de nivel.
  7. **Vejez:** desde los 65, la probabilidad de morir crece con el cuadrado de los años de más (mediana ≈ 100 años; a los 140, segura). La muerte pasa por `kill` y abre una carta **neutra** "X murió de viejo" ("se apagó en paz a los 97 años. Deja 3 hijos y 5 nietos."), no la carta mala de una muerte evitable. La expedición inicial pasa a tener entre 20 y 74 años (media 47, antes 20–98 con media 59) para que haya parejas fértiles.
  8. **Duelo:** la muerte de un hijo pesa más que ninguna (−35 durante 20 días, con recuerdo y cambio de carácter). Una muerte de vejez pesa menos a parientes y amigos ("Despidió a X, que vivió largos años"), pero no a la pareja. Quien pierde a su pareja guarda un año de luto antes de volver a emparejarse; la pareja muerta sigue en la ficha como difunta y, si forma una pareja nueva, pasa a "Familia (difunto)".
  9. **Linaje y nombres:** madre, padre y generación se guardan; hijos y nietos se calculan. `PersonCard` suma `sex`, `stage`, `lineage` (padres, hijos, generación y una frase), `pregnancy` e `inherited`, y la API `lineage(id)` sirve para la crónica. Los recién nacidos reciben un nombre de pila propio (40 de mujer y 40 de hombre) y el apellido de la madre (hijas) o del padre (hijos), sin repetir nunca un nombre de la colonia (vivo o muerto). Si se agotan, se agrega un ordinal ("Runa Musgo II").
  10. **Cartas sin saturar:** nacimiento (buena) y muerte de vejez (neutra) tienen carta solo con 40 vivos o menos; en una colonia grande van al registro. El embarazo, la llegada a adulto y la vejez solo van al registro.
  11. **Estado:** el formato de personas pasa a 3 (nueve columnas nuevas, que entran en el guardado y en `stateHash`). Los formatos 1 y 2 se siguen leyendo: el sexo sale del nombre del fundador y todos quedan como fundadores. Todo usa enteros y el flujo `personas:vida`.
- **Comprobado:** `src/core/people/life.test.ts` cubre partos, herencia, envejecimiento, vejez con y sin sistemas, niños en la colonia completa, determinismo, guardar y cargar, y la lectura del formato 2. También hay **un siglo sin pantalla**, solo con el módulo de personas, comida puesta a mano y un recién llegado cada 8 años, como el "llegaColono" del director. Tarda unos 17–20 s. Con la semilla 2026 deja 34 vivos, 5 generaciones y ~35 nacimientos, y el lugar frena el crecimiento cerca del cupo de 42. En otras semillas, entre 7 y 40 vivos. Sin recién llegados, un clan de 7 fundadores casi nunca pasa de la generación 1: los hijos son hermanos entre sí. Es lo esperable sin migrantes (fase 4); el director ya trae colonos sueltos.
- **Economía medida con la colonia completa** (64×64×4, 10 colonos, sin director, 3 años; dato para el agente de equilibrio):
  - **Sin órdenes:** la comida se queda en 16–17 durante primavera y verano (la recolección automática). En otoño, cuando la recolección rinde 1, todos mueren de hambre: los primeros en los días 37 (semilla 2026) y 40 (semilla 11), y los 10 antes de terminar la estación. Causas: 10 de hambre.
  - **Con un huerto de 12×4:** ninguna muerte en 3 años, y la comida sube unos 100 por estación (130 → 1211).
  - **Sin nacimientos en esos 3 años:** con 10 colonos y nada excavado, el cupo de lugar es 10. Es el freno que se buscaba: hay que excavar para crecer.
- **Rendimiento:** la vida corre una vez por día y la crianza cada 200 ticks; las dos cuestan menos del 1 % de un tick. Con la colonia completa, lo caro de un siglo es la asignación de trabajos: unos 0,8 s por año con 19 enanos. Por eso la prueba larga usa pasos rápidos (solo personas).

## 2026-12-18 · Interfaz de la fase 3: caza, fuego y almacén

- **Duda:** cómo mostrar fauna, hogueras y los recursos nuevos (cuero, hueso, herramientas, combustible, comida cocinada) y cómo dar las órdenes de caza y de hoguera en 384 px, con una barra de herramientas que ya tenía 5 botones.
- **Qué hacen ellos:**
  - **RimWorld:** caza con la herramienta "Cazar" del menú de órdenes (se pinta o se toca cada animal) y, al seleccionar un animal, una ficha con botones; las construcciones van en el menú "Arquitecto" por categorías. Los recursos se ven en una lista a la izquierda que crece con la partida; en el teléfono taparía el mapa. La fogata muestra su radio de luz y calor al ubicarla.
  - **Dwarf Fortress:** la caza no se ordena por animal (el cazador elige solo), lo que los jugadores viven como falta de control; los recursos se consultan en pantallas aparte (existencias), completas pero lejos del juego.
- **Decisión:**
  1. **Barra de 5 botones:** Huerto y Hoguera se agrupan en **🔨 Construir**, que abre un menú de dos renglones de 56 px con el costo a la vista; el botón muestra la herramienta elegida. Escalera queda a un toque porque es parte de excavar. Las construcciones de la era 2 entran en ese menú sin tocar la barra. Al abrirlo se cierra la ficha del colono (taparía el mapa).
  2. **Hoguera de un toque**, no rectángulo: arrastrar mueve la cámara. Mientras está elegida se ve el borde de la luz de cada hoguera (la zona donde no entran fieras), como el radio de la fogata de RimWorld. Tocar una hoguera abre su tarjeta con "Quitar".
  3. **Caza con un toque sobre el animal**, en una tarjeta (no una herramienta más): "Cazar este" y la regla de toda la especie (Nunca / Si falta comida / Siempre) en el mismo lugar. Al tocar, el colono gana al animal.
  4. **Almacén en una hoja**, no en la barra: tocar las reservas del HUD abre todo lo guardado con una línea de para qué sirve cada cosa, y la caza por especie. Las hogueras sin combustible van a Pendientes y avisan una vez (histéresis: se rearma con 4 de combustible).
  5. **Dibujo barato:** fauna y hogueras viajan en cada foto como arreglos tipados del nivel visible; los animales se dibujan desde una hoja hecha una vez y la luz es un degradado prerrenderizado escalado (aditivo, sutil: 0,14 bajo tierra y hasta 0,4 de noche arriba). Fieras con anillo rojo discontinuo sobre uno oscuro y presas marcadas con una mira: se distinguen en gris.
  6. **Sonido:** caza, herida y fuego se deducen en la pantalla (registro, cartas y hogueras de la foto) para no tocar el núcleo; cuatro recetas nuevas.
- **Por qué:** cada cosa nueva cuesta uno o dos toques y nada agrega botones fijos a la pantalla chica. La información aparece donde se toca (el animal, la hoguera, las reservas) en vez de en paneles permanentes.
- **Comprobado:** Playwright en 384×832 y Pixel 7 (día, noche, gris, apaisado) y `scripts/revision-ui.mjs` sin objetivos menores de 44 px ni textos chicos. Tocar un corzuelo y "Cazar" deja a un enano "Cazando" en segundos.
- **Pendiente:** que la simulación anote la caza, las heridas y el fuego como `SimEvent` con posición exacta (hoy se deducen y la herida no siempre sabe dónde fue); avisar el frío en invierno también en Pendientes si la pista no alcanza.


## 2026-12-18 · Fase 2 cerrada: enanos como personas

- **Hecho:** rasgos, valores del clan, gustos y miedos; ánimo con motivos visibles, estrés y crisis explicadas; recuerdos y relaciones; habilidades con pasión; prioridades, órdenes directas y reclutar; ficha y lista de colonos; cartas de evento con gravedad y "¿Por qué?". Además: arte en pixel art, sonido sintetizado, abrir en pausa con resumen, pausa automática, Pendientes, ⏩ "Hasta que pase algo", encargos, pistas, crónica, motor de eventos y director v1, recolección automática, entierros, conectividad incremental sin picos.
- **Condición ("dos colonias con semillas distintas se sienten distintas"):** se cumple en los habitantes y en la cultura (prueba en `src/core/people/people.test.ts`; semilla 11: tradición +30 y fe +27; semilla 2026: ley +34 y naturaleza −31; fundadores, miedos y algunas cartas propias). Punto débil: los eventos se parecen entre semillas (siempre las mismas 9 plantillas en 6 semillas); se corrige en la fase 3 con 48 plantillas y el director.
- **Revisiones:** `docs/revisiones/fase-2-jugabilidad.md`, `docs/revisiones/fase-2-auditoria.md` y `docs/revisiones/fase-2-reverificacion.md`. Todos los P0 y ❌ quedaron arreglados (el último, un texto de 11 px en la pestaña Habilidades, se corrigió al cerrar).
- **Pendiente (no bloquea):** P2 y P3 de la reverificación (nombres de pila repetidos, rasgos contradictorios, "Seleccionar" cortado en 384 px, error técnico al importar un archivo dañado, la prueba de rendimiento mide en frío) y medir `bench.html` en el teléfono de David.

## 2026-12-18 · Economía de las estaciones: rebrote, invierno helado, acopio parcial y "Se acerca el invierno"

- **Duda:** con la colonia completa (64×64×4, 10 colonos, sin director ni órdenes), la comida se quedaba en 16–17 en primavera y verano y en otoño morían los 10 de hambre (días 36–40) sin ningún aviso. Medido de nuevo, la causa no era el rendimiento de otoño sino que **los hongos silvestres no rebrotaban**: las 162 matas de la superficie se acababan el día 33. ¿Cómo hacer que una colonia sin órdenes sufra con aviso y tiempo para reaccionar, y que una con decisiones razonables (un huerto, algo de caza) prospere, sin romper REV2-01?
- **Qué hacen ellos:**
  - **RimWorld:** las plantas silvestres crecen solo en la estación de cultivo; en invierno se hielan y dejan de ser comestibles (las bayas maduras se pueden cosechar un poco más). La guía de eventos recomienda acopiar al menos 20 días de comida antes de tener invernadero, más cuanto más corta sea la estación de cultivo; la caza sirve para juntar carne para el invierno. Cada bioma tiene su estación de cultivo (de 0 días en la tundra a todo el año en los trópicos). ([Food production](https://rimworldwiki.com/wiki/Food_production), [Events Guide](https://rimworldwiki.com/wiki/Events_Guide), [Biomes](https://rimworldwiki.com/wiki/Biomes), [Plants](https://www.rimworldwiki.com/wiki/Plants))
  - **Dwarf Fortress:** las plantas silvestres son un recurso que vuelve a crecer; la recolección vale sobre todo en verano y otoño, y en invierno no se puede sembrar aunque algunos arbustos sigan cosechables. Los arbustos no se plantan: solo se recogen los que crecen solos. ([Plant](https://dwarffortresswiki.org/plant), [Shrub](https://dwarffortresswiki.org/index.php/DF2014:Shrub), [Herbalist](https://dwarffortresswiki.org/Herbalist), [Crop](https://www.dwarffortresswiki.org/index.php/23a:Crop))
  - Lo que frustra en los dos: el invierno llega y el jugador nuevo no sabe que tenía que acopiar. RimWorld avisa "comida baja" cuando ya es tarde. (Extractos del buscador: las wikis no se abrieron desde la sesión.)
- **Decisión** (`systems/seasons.ts` nuevo, `forage.ts`, `farms.ts`, `jobs.ts`; constantes en `tuning.ts`):
  1. **Rebrote:** una vez por día, si la superficie tiene menos de `WILD_CAP_PCT` = 4 % de hongos (163 casillas en 64×64), brotan `WILD_REGROW_PCT` = [5, 5, 2, 0] % de ese tope (≈ 8 por día en primavera y verano, 3 en otoño, 0 en invierno). Cada brote nace a 1–2 casillas de una mata existente (una ladera pelada o un mapa sin hongos sigue así), en suelo libre sin marca ni colonos, sin escalera debajo, con sus 8 vecinos caminables y **nunca pegado a una hoguera** (el incendio tendría una causa que el jugador no puso). Azar del flujo "silvestre". La ladera alimenta a ~10–15 enanos mientras hace calor; los huertos siguen siendo la forma de crecer.
  2. **Invierno helado:** los hongos de la superficie no rinden en invierno (`FORAGE_YIELD` = [2, 2, 1, 0]): la recolección no los toma y suelta las que tenía abiertas; excavarlos marcados da 1 (`FUNGUS_FOOD_FROZEN`). Los **hongos de cueva** (z ≥ 1) rinden 2 todo el año (`FORAGE_CAVE_YIELD`): cavar hacia abajo es una respuesta al invierno.
  3. **Huertos:** en invierno los de la superficie producen la mitad (1 de cada 2 pasadas, `FARM_WINTER_SURFACE_EVERY`); los de abajo, igual todo el año. Es lo que ya decía la carta de la helada.
  4. **Acopio parcial:** la meta de la recolección depende de la estación (`FORAGE_TARGET_BY_SEASON` = [1,5; 5; 8; 1,5] días). En primavera e invierno sigue al filo como en REV2-01; en verano y otoño los enanos juntan para el frío, pero **solo 8 de los 15 días del invierno**. La recolección sola nunca alcanza: hace falta una decisión. El registro lo dice: "Los enanos juntan hongos silvestres para el frío. Solo no alcanza para el invierno: un huerto 🌱 sí."
  5. **Aviso con la cuenta en días:** el día 6 del verano se estima la comida al empezar el invierno (lo guardado, los huertos con la helada y lo que la recolección acopia sola hasta su meta de otoño, sin pasar de los hongos que quedan) y cuántos de los 15 días cubre (`winterOutlook`, también `winterOutlookOf(sim)` para la interfaz). Si no alcanza: carta **roja** "Se acerca el invierno" (la pausa automática la abre), p. ej. "Faltan 25 días para el invierno… Hoy hay 48 de comida para 10 enanos. Al ritmo de ahora, la comida alcanzará para 8 días de los 15 del invierno: faltan unos 70. Qué hacer: plantar un huerto 🌱 (bajo tierra no se hiela), cazar corzuelos antes de que se vayan y cocinar en una hoguera 🔥 (2 crudas dan 3 raciones)." y "¿Por qué?" con la comida prevista y la necesaria. El día 6 del otoño, si sigue sin alcanzar, carta ámbar "El invierno está cerca". Al llegar el invierno y la primavera, una línea en el registro. Sin estado propio: todo sale de la fecha (guardar y cargar no cambia nada).
  6. **Sin cambios** en caza (corzuelo 4 de carne), cocina (2 → 3) ni consumo (1 por enano y día): ya rinden. El rescate de setas del director (12 setas marcadas, 3 de comida cada una, solo en los primeros días y nunca en invierno) se mantiene: no se pisa con el acopio porque la recolección cuenta las setas marcadas como comida en camino.
  7. **Nacimiento para la pantalla:** `SimEvent` `{ type: "birth", agent, person, mother, father, gen }`, emitido en el parto (`people.ts` `giveBirth`). El cliente puede sonar o destellar con él.
- **Por qué:** el invierno pasa a ser la prueba de la estación (como en RimWorld), pero con el aviso **antes** de que sea tarde y con la cuenta hecha: el jugador del celular no tiene que calcular raciones. Entre el aviso y la primera muerte hay más de 30 días de juego (≈ 1 hora a 1×), y la carta dice tres respuestas de un toque. El acopio parcial deja a la recolección como red (nadie muere en primavera ni verano) sin quitarle sentido al huerto.
- **Números** (64×64×4, 10 colonos, sin director):
  - **Sin órdenes** (semillas 11 y 2026): comida 16 en primavera, 40–50 en verano, 81 en otoño; aviso rojo el día 6 del verano ("alcanzará para 8 días de los 15"), recordatorio el día 6 del otoño, ~80 de comida al empezar el invierno. Las muertes de hambre llegan en los días 12–14 del invierno (semilla 2026: los 10; semilla 11: queda 1 vivo en la primavera). Antes: todos muertos en los días 36–40, sin aviso. REV2-01 (7 colonos, 15 días, nadie muere, nunca más de 3 días de comida en primavera) y las 50 semillas sin muertes antes del día 10 siguen pasando.
  - **Con un huerto** (2 casillas, lo que alcanza la piedra inicial): sin aviso y sin muertes; 130 de comida el día 15, 320 al empezar el invierno, 309 tras él.
- **Prueba de 100 años con todos los sistemas** (`src/core/siglo.slow.test.ts`, `npm run test:lento`; `npm test` la excluye vía `vitest.config.ts`). Estrategia scriptada en `src/core/testing/estrategia.ts` (solo órdenes del jugador): huerto en la superficie el día 1, escalera y sala de 12×12 en el nivel −1 (en la celda con menos agua), caza de corzuelos "cuando falta comida", hoguera en la sala, más huerto bajo tierra mientras dé menos de 1,5 raciones por enano, otra sala al acercarse al cupo de lugar, y volver a marcar escalera y salas tras derrumbes y crecidas. Director de eventos encendido. **Las 3 semillas llegan a 100 años:**

    | Semilla | Vivos (años 10/30/50/70/100) | Nacimientos | Generación máx. | Muertes | Tiempo |
    |---|---|---|---|---|---|
    | 2026 | 16 / 20 / 17 / 14 / 14 | 7 | 1 | 17 de vejez | 53 s |
    | 11 | 14 / 14 / 16 / 15 / 20 | 15 | 3 | 15 de vejez | 46 s |
    | 7 | 16 / 18 / 14 / 13 / 15 | 5 | 1 | 19 de vejez | 50 s |

    Ninguna muerte de hambre, frío ni heridas en un siglo; todas de vejez. La población la sostienen los nacimientos y los recién llegados del director.
- **Rendimiento:** perfilado con `node --cpu-prof`. Dominaban dos barridos de mapa que corrían aunque no hubiera nada que ver: el de marcas (`scanMarks`, cada tick, 27 % del tiempo) y el recuento de huertos (12 %). Arreglos: (1) el barrido de marcas lee de a 4 casillas con una vista `Uint32Array` sobre `map.marks` y salta las palabras en cero (27 % → ~8 %, el resto es por salas marcadas); (2) `GameMap.farmSeq` cuenta los `setTile` que ponen o quitan un huerto, y el recuento solo barre cuando cambió (más un ciclo completo por día, por si alguien escribe `tiles` a mano). Con 16–20 enanos el año bajó de ~0,8 s a ~0,45–0,55 s (unos 50 s el siglo). Lo que queda está repartido: necesidades y ánimo de personas (~20 %), movimiento (~12 %), asignación (~11 %), fauna (~7 %). Más de 60 s con 3 semillas: por eso es prueba lenta aparte.
- **Pendiente:**
  - ✅ *Resuelto en "Generaciones: migrantes que equilibran al clan y expedición pareja".* **Pocas generaciones:** en 2 de 3 semillas la generación máxima es 1. No es la comida (sobra) ni el lugar: entre los fundadores se forman parejas del mismo sexo por las charlas, los hijos de una misma pareja son hermanos y los recién llegados del director son pocos y al azar. Para el módulo de personas o de eventos: equilibrar el sexo de los recién llegados, traerlos más seguido con la colonia estancada, o migrantes (fase 4).
  - **Comida sin techo:** con huertos bajo tierra y cocina, la estrategia simple junta ~800 de comida por año (83 000 al cabo del siglo). No rompe nada, pero en la era 2 conviene que la comida se eche a perder sin un lugar para guardarla (como en los dos juegos).
  - ✅ *Resuelto en "Interfaz de la fase 3: vida, tradición y espíritus" (F3-VIDA-04 para `birth`).* **Interfaz:** mostrar `winterOutlookOf(sim)` ("Invierno: 8 de 15 días") junto a la comida, y sonar o mostrar el hecho `birth`.

## 2026-12-18 · Interfaz de la fase 3: vida, tradición y espíritus

- **Duda:** cómo mostrar en 384 px la edad, la familia, el embarazo, la herencia, los relatos y la creencia de cada enano, la tradición de la colonia, los espíritus, las señales, los nacimientos, el crecimiento y la cuenta del invierno, sin saturar la ficha ni el HUD y sin mandar todo en cada foto.
- **Qué hacen ellos:**
  - **Dwarf Fortress:** la ficha tiene pestañas de relaciones (familia incluida) y de pensamientos; los dioses y las formas de arte están, pero escondidas en Legends o en la pantalla de la civilización, y el jugador casi nunca las ve. La tradición existe y no se lee.
  - **RimWorld (Biotech/Ideology):** la ficha muestra edad biológica y etapa (bebé, niño, adulto), el embarazo como un estado de salud y la familia en la pestaña Social con enlaces; la ideología tiene su propia pantalla con "certeza" por colono. Funciona con ratón y pantalla grande; las pestañas no caben en un teléfono.
- **Qué decidimos:**
  1. **Ficha con 7 pestañas desplazables**: Relaciones pasa a **Familia** (etapa y qué puede hacer, embarazo, Padres / Pareja / Hijos tocables, generación, "Heredó: …" y después las demás relaciones) y se suma **Relatos** (creencia arriba, relatos plegables con tono y etapa como forma + palabra). La cabecera dice "10 años · Niña · tarea" (🤰 si espera). A los niños no se les ofrece Ordenar ni Reclutar.
  2. **Menú: 📜 Tradición y 🗿 Espíritus** en una sola fila junto a la Crónica; se piden con `query` al abrir y cada 3 s mientras están abiertos (no viajan en la foto). Espíritus: favor como marcador sobre una barra con ▼▼/▼/●/▲/▲▲ y palabra (se lee en gris), mito plegado para que las tres tarjetas quepan con un desplazamiento.
  3. **Señal en la carta sin tocar el núcleo:** el worker reconoce la señal porque el espíritu guarda el id y el tick del último evento que se le atribuyó (`ue`, `ut`) y la carta nace en el mismo tick. La carta lleva una línea bajo "¿Por qué?". Si se quiere más precisión (dos señales el mismo tick), el núcleo puede agregar `card.spirit`.
  4. **Invierno junto a la comida solo cuando importa:** "🍄 61 ❄8/15" desde el verano y únicamente si la comida no alcanza (si alcanza no aporta: poca información a la vez). Tocar la barra abre el Almacén con la cuenta completa (comida al llegar, necesaria, huertos con helada y qué hacer). Va en `SlowInfo.winter`.
  5. **Crecimiento en el Almacén** ("Familias: lugar para N (vivos M)" y la causa en ámbar) y un aviso único al frenarse, con histéresis como el combustible. `growthStatus()` recorre el mapa, así que se calcula cada 50 ticks.
  6. **Nacer y morir de viejo suenan distinto:** nacimiento con arpegio suave, destello cálido y 👶; vejez con campana en mayor, sin sacudida ni destello negro (la muerte mala conserva la campanada grave). Los nacimientos se agregan a la Crónica desde el linaje guardado (`born`, `mother`, `father`, `gen`), así sobreviven a guardar y cargar sin cambiar el formato.
  7. **Pistas:** relato (Menú › Tradición), espíritus, primer nacimiento y la cuenta del invierno (ancla nueva `menu`; temas `tradicion` y `vida`).
- **Por qué:** todo lo nuevo aparece donde se toca (la ficha, la carta, la barra de reservas) o detrás de un botón del menú, y nada agrega elementos fijos a la pantalla salvo el chip del invierno, que solo sale como aviso. Los datos pesados viajan bajo pedido (ficha abierta, panel abierto) o en la foto lenta.
- **Comprobado:** Playwright en Pixel 7 y 384×832 con dos partidas armadas sin pantalla (semilla 11 con la estrategia simple, 12 años, 3 nacimientos; y semilla 2026 en el verano sin órdenes): sin errores, sin objetivos < 44 px ni textos < 12 px en HUD, Almacén, Tradición, Espíritus, carta y ficha; los relatos abiertos siguen abiertos tras el refresco; tocar a la madre en Familia abre su ficha. `scripts/revision-ui.mjs` limpio. Pruebas en `src/client/lore-ui.test.ts`.
- **Pendiente:** ~~niños más chicos en el mapa y separados en la lista (F3-VIDA-02)~~ (✅ resuelto en "Niños y ancianos en el mapa y en la lista"); linaje de difuntos y N1 en la crónica (F3-VIDA-05). Visto en la partida de prueba (núcleo, no interfaz): un relato de derrumbe dice que una niña viva "quedó bajo las piedras", y en una colonia con muchos derrumbes la Tradición se llena de relatos con el mismo título "¡Derrumbe!".

## 2026-12-18 · Niños y ancianos en el mapa y en la lista (F3-VIDA-02)

- **Duda:** cómo distinguir a los niños (y, si sale barato, a los ancianos) en un mapa de pixel art de 12×12 visto en 384 px, y cómo separarlos en la lista de colonos sin agregar pantallas.
- **Qué hacen ellos:**
  - **RimWorld (Biotech):** los niños se dibujan con el mismo cuerpo reducido (escala del cuerpo según la etapa) y la barra de colonos los mezcla con los adultos, aunque no se los puede reclutar y sus trabajos son limitados. (De memoria, sin búsqueda web en esta sesión.)
  - **Dwarf Fortress:** en ASCII los niños usan otro símbolo; en la versión con mosaicos tienen su propio sprite más chico. En la lista de unidades aparecen con su profesión "Niño"/"Bebé" y no tienen trabajos.
- **Qué decidimos:**
  1. **Sprite propio en vez de escalar a 0,7.** Escalar rompe la escala entera de píxeles (decisión V3) y deforma el arte. El niño tiene una plantilla de 12×12 de 7 px de alto (el adulto ocupa 11), cabeza grande, sin barba y con un gorrito del color de su sombrero, así conserva su identidad. Se distingue por forma y tamaño, también en gris. Su sombra es más chica, el ícono de estado baja con la cabeza y en zoom lejano su punto es más chico. Nunca lleva casco ni escudo.
  2. **Ancianos con canas:** pelo y barba se mezclan 75 % con un gris cálido. No se distinguen de quien ya era rubio muy claro; se acepta, porque la etapa del anciano no cambia qué se le puede pedir.
  3. **La etapa viaja en la foto como bits** (`FLAG_CHILD`, `FLAG_ELDER` en `A_FLAGS`) y como `stage`/`age` en `ColonistSummary`: no agranda el bloque por colono.
  4. **Lista agrupada solo si hay niños:** "Adultos (N)", "Niños (N)" con una línea que explica qué hacen, y "Muertos (N)". Cada fila muestra la edad. Sin niños, la lista queda como antes. Los niños no aparecen en la tabla de Trabajo (no tienen prioridades) y el pie lo aclara.
- **Por qué:** en una pantalla chica, la forma se lee antes que el texto, y agrupar evita buscar a quién se puede dar órdenes entre filas que no las aceptan. No hace falta un filtro con botones: los grupos ya lo resuelven sin toques.

## 2026-12-18 · Director v2: eventos según la cultura, la gente y la semilla

- **Duda:** la reverificación de la fase 2 vio que dos colonias reciben casi las mismas cartas en los mismos días (en 6 semillas, siempre las mismas 9 plantillas de 29): cambia **quién** protagoniza, no **qué** pasa. Además, "la primera figura de la colonia" y "Nació la canción de…" se repetían en la misma partida.
- **Qué hacen ellos:**
  - **RimWorld:** cada narrador sortea incidentes por categoría y, dentro de ella, por peso (`baseChance` y curvas por población o riqueza); cada incidente tiene días mínimos antes de repetirse. Los colonos que se unen dependen de la *population intent*: un factor que baja de 8 con la colonia vacía a −1 con 20 colonos y que se reinicia cuando llega alguien. Quejas de jugadores: con el tiempo "siempre los mismos" incidentes (todo racimos mecánicos o infestaciones), y que Randy "dejó de sentirse al azar" porque el peso dentro de la categoría lo decide todo; los mods más usados (Vanilla Events Expanded) sirven para tocar esos pesos. ([Population intent](https://rimworldwiki.com/wiki/Population_intent), [Event](https://www.rimworldwiki.com/wiki/Event), [Steam: variedad de incursiones](https://steamcommunity.com/app/294100/discussions/0/3160957541882594447), [Steam: Randy](https://steamcommunity.com/app/294100/discussions/0/4737210531940178234))
  - **Dwarf Fortress:** no hay narrador; lo que pasa sale de la cultura y la historia del mundo generado (las formas de arte, los dioses, los valores de la civilización) y de lo que el jugador cava. Por eso dos fortalezas se sienten distintas aunque las mecánicas sean las mismas, pero casi todo queda escondido en Legends.
- **Decisión** (`src/core/events/director.ts`, datos en `src/content/director.ts`):
  1. **Peso de sorteo = peso del contenido (con `modPeso`) × afinidad × sabor de la semilla × novedad**, todo en enteros.
  2. **Afinidad con el clan** (tabla `AFINIDAD`, 36 plantillas de gente, tradición y espíritus): valores de la cultura del clan (−40..40; ×4 % por punto y peso, entre ×0,4 y ×2,5), rasgos que abundan en los vivos (% con el rasgo alto − % con el bajo, ×1,5 % por punto), cuántos creen (de ×0,5 sin creyentes a ×2 con todos) y el temperamento de los espíritus (×1,5: un espíritu celoso trae más enojos; uno generoso, más buenas señales). Un clan que valora la tradición cuenta más relatos; uno que desprecia la paz tiene más rencillas; uno con muchos coléricos, más peleas. **Los peligros del mapa** (derrumbe, crecida, aire viciado, temblor, helada, rayo) **no tienen afinidad**: los decide su causa, no lo que el clan cree.
  3. **Sabor de la semilla:** cada plantilla recibe un % fijo para toda la partida, que sale de un hash de la semilla y el id (no consume azar ni se guarda): ×0,05 a ×5 en lo que hace la gente ("costumbres" de cada clan), ×0,6 a ×1,6 en lo que trae el mundo.
  4. **"Nada" también compite** (`pesoNada` = 400, como dos eventos de peso 2): lo ajeno al clan no sale solo porque sea lo único posible en ese momento, y el director prueba la gravedad siguiente, más leve. Baja un poco la cantidad de eventos (≈ 0,7 por día en vez de 0,85 con la estrategia simple), dentro del ritmo de Viejo Martillo.
  5. **Novedad:** lo que salió hace poco pesa 40 % y recupera 3 puntos por día hasta 130 %. Sin estado nuevo: sale de `lastFired`.
  6. **Primeras veces:** campo `primeraVez` (título, texto o crónica) en la plantilla; la primera vez se usa ese texto y después el normal, que no dice "primera". La figura y la canción lo usan. La crónica de "Un montón de piedras" ya no dice "el primer altar" (salía aunque se negara y se repetía). Una prueba de contenido rechaza "primer/primera" en plantillas que se repiten.
  7. **Migrantes** (plantilla `social_migrantes` y métricas `lugar_libre` y `sin_pareja`): ver la decisión siguiente.
- **Por qué:** el peso es la palanca que los jugadores de RimWorld piden tocar; aquí lo toca el propio clan. La cultura, los rasgos y los espíritus ya existían y ya hacían distinta a cada colonia en la ficha: ahora también deciden qué pasa. El sabor por semilla da costumbres propias sin escribir contenido nuevo, y "nada" evita que la variedad se diluya en "todo sale alguna vez".
- **Medido** (10 semillas × 60 días, 64×64×4, 10 colonos, estrategia simple de `testing/estrategia.ts`; prueba `src/core/events/variedad.test.ts`):

  | | Antes | Después |
  |---|---|---|
  | Plantillas distintas por semilla (mín./media/máx.) | 19 / 22,8 / 25 | 16 / 20,2 / 23 |
  | Jaccard medio entre semillas (conjuntos) | 0,72 | 0,53 |
  | Jaccard ponderado por frecuencia | 0,57 | 0,37 |
  | Plantillas que salen en las 10 semillas | 11 | 1 (las setas de la red de seguridad) |
  | "Primera figura" o "nació la canción" repetidas | en casi todas | nunca |

  20 días sin órdenes, 6 semillas (el caso de la reverificación): Jaccard 0,58 → 0,44 y plantillas en todas 5 → 2. Rendimiento con 500 colonos: 31 → 39 µs por tick para todo el módulo de eventos. La red de seguridad (200 semillas) sigue pasando.
- **Pendiente:** con la estrategia simple solo se cava el nivel −1, así que 17 de 49 plantillas (las de lo hondo y de arrebatos) casi no salen; en partidas reales la variedad debería ser mayor. Mostrar en la carta, si ayuda, "Es costumbre de este clan" para las de sabor alto.

## 2026-12-18 · Generaciones: migrantes que equilibran al clan y expedición pareja

- **Duda:** en la prueba de 100 años, 2 de 3 semillas terminaban con generación máxima 1. La causa: expedición con sexos al azar (a veces 3 mujeres y 7 hombres), parejas del mismo sexo entre los fundadores por las charlas, hijos de una misma pareja que son hermanos y recién llegados pocos, al azar y viejos (20–74 años).
- **Qué hacen ellos:**
  - **Dwarf Fortress:** las olas de migrantes dependen de la riqueza creada y de un tope de población; las dos primeras son fijas. Llegan adultos de cualquier edad y a veces con niños; nada equilibra el sexo, y los jugadores se quejan de olas con un tercio de niños. ([Immigration](https://dwarffortresswiki.org/immigration), [Migrant](https://dwarffortresswiki.org/index.php/DF2014:Migrant), [Steam: demasiados niños](https://steamcommunity.com/app/975370/discussions/0/3727324132816628923))
  - **RimWorld:** la *population intent* sube la probabilidad de "Se une un vagabundo", cápsulas y refugiados cuando hay pocos colonos y la baja cuando hay muchos. Las parejas del mismo sexo no tienen hijos y el juego base no tiene adopción (los jugadores la piden como mod). ([Population intent](https://rimworldwiki.com/wiki/Population_intent), [Steam: adopción](https://steamcommunity.com/app/294100/discussions/0/3473990693214087015))
- **Decisión:**
  1. **Expedición pareja:** `Sim.founderName` elige para cada fundador un nombre de pila que nadie lleva, del sexo que menos hay (5 y 5 con 10 colonos; con impares, uno de diferencia).
  2. **Recién llegados que equilibran** (`People.newcomer`, efectos `llegaColono` y `llegaMigrantes`): adulto joven (18–35) del sexo que más les falta a los solteros sin pareja posible (y, si no, del que menos hay entre los adultos), con apellido de un clan vecino (`MIGRANT_SURNAMES`) y nombre de pila que no lleva nadie vivo. Azar del flujo "personas:llegadas". El "Pasos en la ladera" de siempre también lo usa.
  3. **Migrantes del director** (`social_migrantes`, carta buena con "Recibirlos" / "Que sigan su camino"): sale desde el día 20, en primavera o verano, solo si hay **lugar libre** (≥ 2), **prosperidad** (≥ 5 de comida por enano y 10 días sin hambre) y al menos un adulto **sin pareja posible** (`sin_pareja`: 18–45 años, sin pareja, sin nadie de distinto sexo, soltero, sin parentesco y de edad parecida). Pesa ×2 con 3 o más solos, ×1,5 con años de excedente y ×2 con 8 enanos o menos (como la *population intent*). Llegan tantos como solos haya (1 a 3, nunca más que el lugar libre). Enfriamiento de 40 días.
  4. **Sin adopción por ahora:** no resuelve las generaciones (un hijo adoptado no agrega una generación nueva) y pide un vínculo nuevo en el guardado. Queda anotado para huérfanos.
- **Por qué:** la causa del estancamiento era demográfica y se ve en la colonia (jóvenes sin con quién formar familia), así que la respuesta también tiene causa visible y llega como carta. A diferencia de Dwarf Fortress, los migrantes no traen niños ni ancianos que el jugador no pidió; a diferencia de RimWorld, no hace falta un menú: la prosperidad y el lugar los atraen.
- **Medido** (`npm run test:lento`, 64×64×4, 10 colonos, estrategia simple, director encendido):

  | Semilla | Antes: vivos a los 100 años / nacimientos / gen. máx. / tiempo | Después |
  |---|---|---|
  | 2026 | 14 / 7 / **1** / 53 s | 73 / 74 / **5** / 124 s |
  | 11 | 20 / 15 / **3** / 46 s | 84 / 89 / **5** / 147 s |
  | 7 | 15 / 5 / **1** / 50 s | 34 / 33 / **5** / 86 s |

  Generación 3 se alcanza entre los años 40 y 60. Todas las muertes siguen siendo de vejez. El tiempo de la prueba sube porque la colonia es 2 a 5 veces más grande (≈ 0,03 ms por tick con 80 enanos: el juego no lo nota); la prueba lenta ahora también exige generación ≥ 3 en 2 de 3 semillas.
- **Pendiente:** con comida sin techo la población crece hasta el cupo de lugar; cuando la comida se eche a perder (era 2) habrá que volver a medir.

## 2026-12-18 · Fichas legibles, archivos dañados y relatos repetidos (P2 de la reverificación y de la interfaz)

- **Duda:** tres "Hilda" a la vez; fichas con 9 rasgos y pares contradictorios ("Colérico" e "Imperturbable"); al importar un archivo truncado, "No se pudo importar: Unterminated string in JSON at position 6428"; un relato de derrumbe decía que una niña viva "quedó bajo las piedras"; la Tradición se llenaba de relatos llamados todos "¡Derrumbe!", y muchas colonias empezaban sin un solo creyente.
- **Qué hacen ellos:** RimWorld da 1 a 3 rasgos por colono y tiene una tabla de rasgos incompatibles (no salen juntos); Dwarf Fortress muestra decenas de facetas en una pantalla de texto, completa pero imposible de leer en el teléfono. Los dos evitan nombres repetidos en lo posible. En Dwarf Fortress casi todo enano empieza adorando a algún dios de su civilización.
- **Decisión:**
  1. **Nombres de pila:** los fundadores no repiten nombre de pila; los recién nacidos y los recién llegados prefieren uno que no lleve nadie vivo (`uniqueName` con `livingFirst`), y solo si no queda ninguno repiten (con otro apellido u ordinal).
  2. **Rasgos:** `FACET_CONFLICTS` (10 pares: Colérico/Contenido, Colérico/Imperturbable, Sereno/Impulsivo, Ansioso/Valiente, Imperturbable/Temeroso, Imperturbable/Vulnerable, Sombrío/Bromista, Paciente/Impulsivo, Temeroso/Aventurero, Perezoso/Enérgico): si salen los dos, el menos marcado vuelve a 60/40. Como mucho `MAX_SHOWN_TRAITS` = 5 rasgos visibles; los que sobran quedan apenas dentro de lo neutro (70/30) y siguen pesando un poco. Se aplica al generar fundadores, recién llegados y recién nacidos (sin azar extra).
  3. **Archivos dañados:** `loadSim` y la validación de bloques de `registerSystems` lanzan `LoadError` con una frase simple ("El archivo está dañado o incompleto.", "El archivo no es una partida de Colonia Enana." o "La partida es de otra versión del juego…"); el detalle técnico queda en `detail`. El cliente ya muestra `message` tal cual.
  4. **Relatos:** la crónica del derrumbe dice "sacaron a X de entre las piedras, con heridas" (la herida es lo que pasa de verdad; en la red de seguridad, leve). Con 2 relatos vivos del mismo hecho, el siguiente se funde con el más reciente (gana testigos y vuelve a estar fresco) en vez de crear otro (`MAX_SAME_EVENT`). Los títulos repetidos llevan protagonista y año: "¡Derrumbe! (Elva, año 3)"; si aún se repite, la estación. `{espiritu}` en el título se llena con el espíritu del relato.
  5. **Creyentes iniciales:** devoción de base = 45 + ¾ (piedad − 50) + ½ valor fe (antes 35 + ½ (piedad − 50) + ½ fe). Con 7 fundadores, clanes sin ningún creyente: 53 de 100 → 12 de 100, y todos esos 12 tienen la fe del clan en negativo (−9 a −35): un clan descreído sigue pudiendo serlo. Media de creyentes: 0,85 → 2,46 de 7.
  6. **`EventCard.spiritId`:** índice del espíritu (el de `pantheonView`) en las cartas que son señales (`SENALES`: el dueño de la esfera) y en las de espíritus (el nombrado en `{espiritu}`). Se llama `spiritId` y no `spirit` porque `UICard` de `protocol.ts` ya usa `spirit` para el nombre.
- **Comprobado:** `src/core/people/demografia.test.ts` (200 expediciones sin nombres repetidos, 5 y 5 en sexo, sin pares contradictorios y con ≤ 5 rasgos; recién llegados), `save.test.ts` (truncado, basura y bloque roto dan la frase simple), `lore.test.ts` (5 derrumbes → 2 relatos con títulos distintos; clanes de fe neutra o alta con creyentes), `events.test.ts` (primera vez, afinidad, novedad) y `content.test.ts` (afinidades válidas, textos de primera vez).

## 2026-12-18 · Combustible que alcance: tallos secos de los huertos (AUD3-02)

- **Duda:** con una colonia normal la hoguera pasaba apagada la mayor parte del tiempo (encendida el 24 % con la semilla 11 y el 31 % con la 2026, en 240 días). El único combustible eran los tallos de los hongos silvestres al excavar, que se agotan; y la carta del invierno aconsejaba cocinar aunque no hubiera fuego posible.
- **Dwarf Fortress:** la madera viene de talar árboles; bajo tierra se cultivan hongos árbol (*tower-caps*) en cavernas o granjas subterráneas para tener madera sin salir, y el carbón se hace quemando troncos en un horno. La fuente es renovable si el jugador la planta.
- **RimWorld:** una fogata gasta unas 10 maderas al día y los cargadores la recargan solos; la madera viene de talar, y el jugador planta árboles cuando se acaban. El problema típico es olvidarse de la reserva antes del invierno.
- **Decidimos:** una fuente renovable que ya existe en la colonia: **los huertos de hongos**. Trabajo nuevo "Juntar tallos secos" (`JOB_FUEL`, agricultura, parado sobre un huerto, 60 ticks, +3 de combustible; el huerto no se pierde). El fuego lo pide solo cuando el combustible guardado y en camino no alcanza para 3 días por hoguera (2 por día), sobre el huerto más cercano a una hoguera del mismo nivel, uno por hoguera y como mucho 2 a la vez; cancela los que sobran. Recolectar hongos silvestres también da sus tallos (+1). Sin hoguera, la carta del invierno aconseja armarla si alcanza la piedra; sin fuego ni huertos, solo cazar.
- **Por qué:** en el celular no queremos otra cadena de producción (talar, cargar, apilar) que vigilar. Como en RimWorld, la recarga es automática; como en Dwarf Fortress, la fuente se cultiva bajo tierra. El jugador solo tiene que tener huertos, que ya necesita para comer, y la hoguera queda ligada a algo que entiende.
- **Medido** (`src/core/testing/estrategia.ts`, 240 días): encendida el 100 % del tiempo y del invierno con las semillas 11, 2026 y 7. Prueba: `src/core/systems/combustible.test.ts` (≥ 80 % en total y en invierno, 3 semillas; muestrea solo mientras vive la colonia).
- **Hallazgo para otro agente:** con la muerte de frío nueva (`needs.ts`), la semilla 2026 pierde unos 12 colonos de frío casi a la vez en los días 47-48 aun con la hoguera encendida. Revisar si el frío considera bien el calor de la hoguera.

## 2026-12-18 · Cartas leídas, caducas y en orden (AUD3-01, REV3-05, REV3-12)

- **Duda:** las cartas informativas nunca se cerraban (Pendientes las mostraba para siempre), la pila se abría por la más vieja con datos ya pasados y, tras una carta, el juego quedaba en 1×.
- **Dwarf Fortress** apila anuncios en una lista que se lee y se archiva sola; los importantes pausan. **RimWorld** usa cartas en el borde que se descartan al leerlas y caducan; las amenazas quedan arriba.
- **Decidimos:**
  1. Orden `read_card` (queda en el registro de órdenes y en la huella; se guarda con la partida). La pantalla la manda al mostrar una carta informativa. Pendientes y el número del botón 📜 solo cuentan cartas sin leer o con opciones.
  2. Una informativa leída caduca a los 2 días; sin leer, a los 4. Con más de 20 cartas se descarta primero una leída, luego una informativa sin leer y al final la más vieja.
  3. La pila se abre en este orden: amenazas, muertes, cartas con opciones, informativas sin leer y leídas; la más nueva primero en cada grupo. Una carta de más de un día dice "de ayer" o "de hace N días". Los pronósticos del invierno se reemplazan entre sí y se quitan al llegar el invierno.
  4. Si una carta baja la velocidad, al cerrarla (o a los 8 s si no hubo carta) vuelve la velocidad anterior, salvo que el jugador la haya cambiado.
  5. Las pistas de primeros pasos no salen en partidas de más de un año (importadas o avanzadas).
- **Por qué:** en el celular la pila tiene que vaciarse sola y mostrar primero lo que importa ahora; un toque para leer basta.

## 2026-12-18 · Huella, restauración y reglas en una sola copia (AUD3-03, 04, 08, 09, 10, 14)

- `stateHash` recorre todos los bloques de `saveHooks` (ordenados por nombre); una prueba falla si un bloque nuevo no cambia la huella. "piedra" se valida antes de instalar nada.
- `new Sim({ restore })` reemplaza el adaptador `restoreSimAdapter`.
- El worker usa las reglas del núcleo (`foodLowForHunt`, `Beast`, `unreachableLevels`, `currentTaskLabel`) en vez de copias, y no tiene `try/catch` vacíos. Un solo `esc` en `colony-ui.ts`.
- `designate`/`farm` con coordenadas fuera del mapa no se aplican ni se registran.
- `noUnusedLocals` activado; se quitaron los `export` sin uso fuera de su archivo.
- Textos de pensamientos con voz propia ("Durmió sobre la piedra pelada", "Pasó junto a un muerto sin sepultura", "Soltó lo que llevaba adentro", etc.). Queda renombrar la dureza "Polvo y Ceniza" (`src/content/director.ts`, de otro agente).

## 2026-12-18 · Revisión fase 3: arrebatos, relatos, difuntos y otras muertes (REV3-01, 02, 03, 04, 06, 07, 10)

### El arrebato siempre tiene salida (REV3-01)
- **Duda:** `arrebato_inicio` y `arrebato_vision` salían con 3 de mineral, pero "Darle el mineral" pedía 6. Con 3 a 5, la única opción llevaba a `arrebato_fracaso`, y el mismo artesano perdía "la obra de su vida" decenas de veces (Tilda Pedernal, 82).
- **Dwarf Fortress:** el humor extraño le da al enano un taller y él junta los materiales; si no hay, espera, y si no los consigue enloquece. Le pasa a cada enano **una sola vez en la vida**: quien ya hizo un artefacto no vuelve a tener otro. **RimWorld:** la inspiración creativa dura unos días y vence sin castigo si no se usa; no hay un pedido que no se pueda cumplir.
- **Decidimos:** la condición y la opción piden lo mismo (≥ 4 de mineral; "Darle el mineral (−4 mineral)"). Bajamos de 6 a 4 en vez de subir la condición, porque con 6 la carta casi no salía y el solapamiento de `variedad.test.ts` subía a 0,626; con 4 queda en 0,59. Filtro nuevo `arrebato: true` (`arrebatoPosible` en `conditions.ts`): no le da arrebatos a quien ya tiene un artefacto (como Dwarf Fortress), a quien ya perdió 2 obras (`ARREBATO_MAX_PERDIDAS`), ni antes de 120 días desde su última pérdida (`ARREBATO_ENTRE_DIAS`). El efecto nuevo `obraPerdida` lo anota en `lostWorks`.
- **Las demás plantillas:** se revisaron todas. Otras 4 tenían una sola opción posible en algún caso, y les dimos una salida gratis propia: filtración ("Cavarle una zanja"), ofrenda pedida ("Que le cante en vez de dar"), enojo del espíritu ("Rezar todos, sin ofrendas") y primer altar ("Que junte piedras sueltas"). Prueba de contenido (`content.test.ts`): toda carta con opciones tiene al menos 2 cuyo `requiere` queda garantizado por las condiciones de la plantilla, y otra prueba comprueba que ese detector encuentra el caso viejo de 3 contra 6.

### Los sueños pasan por los topes (REV3-02)
- **Duda:** el efecto `mito` agregaba relatos sin `MAX_SAME_EVENT` ni `uniqueTitle`, y "Lo que soñó X" llegaba a 27 de 40.
- **Dwarf Fortress y RimWorld:** las leyendas de Dwarf Fortress guardan todo, pero el jugador las lee por filtros. El registro de RimWorld (*Tale*) descarta los cuentos viejos y repetidos con un tope por tipo.
- **Decidimos:** como RimWorld, con topes chicos porque la pantalla es chica. Como mucho 2 sueños vivos por soñador (el tercero se funde con el último) y 3 en total (`MAX_DREAMS`), con título único. Como mucho 3 relatos de muerte (`MAX_DEATH_STORIES`). Un mismo protagonista principal no tiene más de 3 relatos vivos sin ser mito: se olvida el más viejo (`MAX_PER_PERSON`).
- **Medido** (`revision3.slow.test.ts`, 100 años, semillas 777, 42 y 3, cada 10 años): ninguna plantilla ni protagonista pasa de 3 relatos vivos entre 15 y 28 (≤ 15 % o 3).

### Registro de difuntos y su "¿por qué?" (REV3-03, REV3-04)
- **Duda:** los muertos desaparecían de la interfaz al enterrarlos, y la causa decía solo "Murió de hambre".
- **Dwarf Fortress** guarda a todo muerto en las leyendas y en la lista de unidades ("muertos/desaparecidos"), con causa y fecha. **RimWorld** deja la tumba con el nombre y una carta con la causa, pero la cadena de causas casi nunca se explica.
- **Decidimos:** el registro de difuntos se arma desde People (`deathTick`, `deathCause`, edad y linaje; `src/client/graves.ts`). En la interfaz:
  - La lista de colonos termina con "Difuntos (N)".
  - Cada difunto tiene una **lápida** (`grave-ui.ts`) con nombre, fecha, causa, el "¿Por qué?" completo, la familia y los relatos que lo nombran.
  - En Familia, un pariente muerto (†) abre su lápida.
  - La Crónica tiene una línea "🪦 Murió X, de causa, a los N años. …" con un botón "Lápida".
  - En una carta de muerte, "Ver ficha" abre la lápida si el cuerpo ya se enterró.
- **La causa de fondo:** `kill` arma el porqué y lo guarda en `deathWhy`.
  - Hambre: cuántos días sin comer, la fecha de la última comida, cuántos huertos había y que un huerto bajo tierra da comida todo el año.
  - Vejez: la edad y que "la mitad de los enanos no llega a los 100".
  - Heridas: el origen y por qué no sanó.
  - Con más de 40 vivos, la vejez sigue sin carta, pero queda en la Crónica y en la lápida.

### Cada uno aguanta el hambre distinto (REV3-06)
- **Decidimos:** los niños y los ancianos se debilitan con el ritmo de siempre (cada 2 pasadas). A cada adulto le toca un ritmo fijo entre 2 y 4, sacado del hash de su id y de la semilla. Con eso, las muertes de hambre se reparten en varios días sin agregar azar. Prueba (`heridas.test.ts`): semillas 3 y 42 sin comida, con al menos 2 días entre la primera y la última muerte.

### Morir de otra cosa que de viejo (REV3-07)
- **Duda:** en 5 semillas × 100 años, las 86 muertes eran de vejez. Los derrumbes, las fieras y el frío nunca mataban.
- **RimWorld:** una herida sin tratar sangra y se puede infectar. La infección avanza con la inmunidad; sin medicina ni descanso mata en uno o dos días, y el juego la muestra en la salud del colono. La hipotermia pasa por etapas (leve, seria, extrema) antes de matar, y el colono busca calor solo. El aviso llega tarde, y los jugadores se quejan de enterarse cuando ya no hay nada que hacer (rimworldwiki.com/wiki/Infect, rimworldwiki.com/wiki/Hypothermia, hilos de Steam).
- **Dwarf Fortress:** los derrumbes y las fieras matan en el acto. El frío casi no importa. La muerte es parte de la gracia ("Losing is fun"), pero la causa se entiende solo leyendo el registro (dwarffortresswiki.org/cave-in, dwarffortresswiki.org/Fun).
- **Decidimos (adaptado al celular: aviso antes, una causa clara, algo que hacer):**
  1. **Heridas que se complican** (`src/core/events/heridas.ts`): una herida grave de un derrumbe o de una fiera se complica con un 4 % de probabilidad (24 % si es un anciano), y siempre si se vuelve a herir de gravedad antes de sanar. A los 1,5 días sale la carta "X tiene fiebre", que dice qué ayuda: una hoguera encendida y alguien con medicina 3 o más. Dos días después muere con un 45 % de probabilidad, −15 con hoguera, −20 con curandero y +15 si es anciano, nunca menos del 10 %. Si no muere, la carta dice que venció la fiebre. La ficha dice "Tiene fiebre: la herida empeoró". El porqué de la muerte nombra el origen de la herida (por ejemplo, "La sala más grande no tiene columnas") y lo que faltó.
  2. **Frío, solo para ancianos y nunca en masa:** la primera versión dejaba juntar frío a todos en la superficie y mató a 13 de 13 colonos en los días 47 y 48 con la semilla 2026, aun con la hoguera encendida, porque la cuenta era de quien estaba fuera de su radio. Ahora solo los ancianos (`lifeStage` 2) a la intemperie (superficie, sin la luz de una hoguera ni pieles) juntan frío, que se borra al bajar a la roca, al acercarse al fuego o con una piel. A las 2 revisiones (un día) sale la carta "X se está helando"; a las 4 (dos días), muere de frío. Como mucho muere uno de frío por día en toda la colonia.
  3. **Siempre se respetan** la red de seguridad de los primeros días (`ctx.safetyNet`) y la dureza: en Refugio (`eventosMatan: false`) nada de esto mata.
- **Medido** (`revision3.slow.test.ts`, 100 años con `testing/estrategia.ts`, que no deja columnas; semillas 777, 42 y 3): en la última corrida, vejez 42 y heridas 14 (777: 13 y 5; 42: 16 y 3; 3: 13 y 6). En 4 corridas, mientras otros agentes cambiaban el director, la vejez varió entre 38 y 46 y las heridas entre 9 y 14. Ninguna colonia se extinguió, nadie murió de frío en estas semillas y toda muerte tiene su porqué.

### Escalera marcada solo en la superficie (REV3-10, la parte de la escalera)
- **Decidimos:** al marcar una escalera en un nivel que no tiene escalera ni marca encima, si la casilla de abajo es roca que se puede cavar, también se marca abajo (`designate` en `sim.ts`). Así la escalera baja de verdad y los colonos llegan a la sala. Lo mismo hace RimWorld con sus planos: lo que el jugador quiso decir queda completo, sin otro paso.

### Nombre de la dureza
- "Polvo y Ceniza" pasa a llamarse **"Montaña Hambrienta"** (solo el texto; el id sigue siendo `polvo_y_ceniza` por las partidas guardadas). El cambio también se hizo en `docs/experiencia/jugabilidad.md`.

## 2026-12-18 · N1 real y barato: la cuadrilla (AUD3-07)

- **Duda:** pasados los 500 N0, los colonos N1 solo comían y quedaban quietos. Qué deben hacer, cuánto puede costar y cuándo suben a N0.
- **Dwarf Fortress:** fuera de la fortaleza, la población es una cuenta por sitio; una persona pasa a "figura histórica" (detalle completo) cuando importa. Dentro de la fortaleza todos son detallados, y por eso se vuelve lenta pasados unos 200.
- **RimWorld:** los personajes que no están en el mapa quedan dormidos (guardados, sin simular); los que están en el mapa se simulan todos, y con muchos el juego se arrastra.
- **Victoria 3 / Songs of Syx:** el trabajo de muchos se calcula en grupo (por oficio y lugar), no persona por persona; lo individual se genera al mirar.
- **Decidimos:** los N1 son una **cuadrilla** (`src/core/systems/n1.ts`), con tres sistemas baratos:
  1. **`n1-paso`** (cada tick, 1/8 de los N1, `N1_MOVE_STRIDE`): paseo corto alrededor de un frente de trabajo reciente o de su lugar (radio 5, mismo nivel), un paso por eje sin A*; si algo bloquea, desiste. Sin azar de un flujo: un hash de (id, tick), así no se gasta el flujo de nadie y sigue siendo determinista.
  2. **`n1-trabajo`** (cada 50 ticks): trabajo **agregado**. Abre hasta 32 frentes (uno por cada 2 adultos N1) sobre los trabajos del tablero que nadie tomó (excavar, escaleras, etc., no los propios de N0) y alcanzables; cada frente tiene dos manos y avanza al 50 % del ritmo de un N0. Al terminar, el trabajo se completa como cualquier otro (piedra, mapa, conectividad). Los adultos sin frente recolectan comida a ritmo de estación (`N1_GATHER_MILLI`), sin cargar ni caminar.
  3. **`n1-importancia`** (cada 150 ticks, 1/8 por vez): **sube a N0 a quien importa** cuando N0 está lleno: embarazada, pareja de un N0 o niño con su madre o padre en N0. Baja a cambio al último adulto N0 que no esté reclutado, embarazado, en pareja, en descanso ni herido, y que lleve al menos 2 días en su nivel (histéresis `N1_MIN_TIER_TICKS`). Con lugar libre en N0, sube sin bajar a nadie (lo hacía ya personas/vida).
- **Lo que siguen haciendo los N1:** comen, duermen y envejecen por turnos (`necesidadesN1`, `personas-n1`), forman pareja y tienen hijos (vida por tajadas). No tienen ficha detallada de pensamientos ni toman encargos.
- **Por qué:** en el teléfono no se puede pagar A* y búsqueda de trabajo para 10 000. Mover 1/8 por tick y trabajar en grupo cuesta unos 60 µs por tick con 10 000 N1 (servidor), y la colonia grande se ve viva: se mueven, cavan y juntan comida. Quien importa para la historia (familias, nacimientos) se ve en detalle, como las figuras históricas de Dwarf Fortress.
- **Comprobado:** `src/core/systems/n1.test.ts` (los N1 cavan 10 casillas y suman 10 de piedra, juntan comida; una N1 embarazada sube y baja el último N0 libre; sube sin bajar a nadie si hay lugar; determinismo con huella).

## 2026-12-18 · Escala real: picos del director, nombres y vida por tajadas (AUD3-05, AUD3-06)

- **Duda:** con 500 N0 y 10 000 N1 reales, la media era buena pero había ticks de 50 a 84 ms (el director, la tradición, la vida diaria) y crear 10 000 colonos tardaba 8,7 s (`founderName` O(n²)). El bench medía N1 falsos y solo 250 ticks, sin los sistemas diarios.
- **Qué hacen ellos:** Dwarf Fortress reparte sus tareas caras (temperatura, búsqueda de caminos, "historia") en turnos espaciados, y los picos de los meses se notan igual. RimWorld usa *TickRare* (cada 250 ticks) y *TickLong* (2000) y reparte las cosas por id para que no caigan juntas.
- **Decidimos:**
  1. **Listas por nivel** en `Agents` (`n0`, `n1`, con `tierVersion`): los sistemas de N0 recorren solo los 500, no los 10 500. `syncAgents` solo se rehace si cambió algún nivel.
  2. **Director y métricas:** el censo con roster y actores es solo de N0; los N1 se cuentan aparte (población, hambre, muertes) en una pasada ligera. Para saber si una plantilla tiene actores, `hayActores` corta en el primer candidato válido en vez de armar la lista completa. Menos basura: sin cierres en `updateNeeds`, `forEach` en los mapas del director, poda de relatos en su lugar (antes `splice` O(n²)).
  3. **Nombres:** `NameIndex` (`src/core/names.ts`), un índice incremental de nombres y nombres de pila; `founderName`, nacimientos y llegadas lo usan. Crear 10 000 colonos: **8,7 s → 0,13 s**.
  4. **Vida por tajadas:** `personas-vida` corre 24 veces por día y cada vez atiende a 1/24 de las personas (vejez, partos, cortejo, embarazos); el estado de crecimiento se calcula una vez por día. `personas-n1` en 8 tajadas cada 50 ticks. La tradición iniciaba los mitos con todos: ahora solo con N0.
  5. **Bench:** `bench.html` arma la colonia real (todos los sistemas, 500 N0 + 10 000 N1 de `Tier.Simple`, excavación grande, hogueras y caza), calienta 1 día y mide **2 días de juego** a máxima velocidad. Muestra media, p95, p99, máximo, ticks de más de 8 ms, el peor sistema y el costo por sistema. Agrega dos casos de referencia (500 N0 sin N1 y 500 N0 + 50 000 N1). Veredicto: ✅ si el p99 ≤ 6 ms y ningún tick pasa de 16 ms.
- **Números en el servidor (500 N0 + 10 000 N1, todos los sistemas, 2 días tras 1 de calentamiento):**

| | Antes | Después |
|---|---|---|
| Crear 10 000 N1 | 8 859 ms | 125–190 ms |
| Media por tick | 0,76 ms | 0,21–0,25 ms |
| p95 | 1,59 ms | 0,80–0,86 ms |
| p99 | 2,30 ms | 1,2–1,8 ms |
| Máximo | 50,7 ms (director 49 ms) | 2,7–8,3 ms (ruido y GC; sin ruido, 2,6 ms) |
| Basura en 2 días | ~50 MB | ~12 MB |

  "Antes" se midió con vite-node; "después", con el paquete de esbuild (el de vite-node exagera los bucles calientes, pero el pico del director era real en ambos). "Sin ruido": mínimo de 4 corridas por tick. Lo más caro que queda: `asignacion` (~67 µs por tick), `n1-paso` (~50 µs) y `personas-necesidades` (~27 µs). El peor tick ya no tiene un dueño fijo: varía entre corridas (asignación, n1-paso, director al empezar el día), lo que indica ruido o GC más que un sistema. En Chrome emulando un Pixel 7 en el servidor: media 0,36 ms, p99 3,1 ms, máximo 6,3 ms.
- **Pendiente:** que David corra `/colonia-enana/bench.html` en su teléfono y pegar aquí el resultado.

## 2026-12-18 · Cartas que no se repiten y hambruna sin gastos automáticos (REV3-08, REV3-09)

- **Duda:** "La voz de los viejos" y "Amistad de pico y pala" salían unas 6 veces por año; en una hambruna, la respuesta automática de una carta gastaba comida y llegaban migrantes con el pronóstico de invierno en déficit.
- **RimWorld:** cada incidente tiene un enfriamiento propio y el narrador evita repetir; los visitantes llegan aunque la colonia pase hambre (molestia frecuente en foros). **Dwarf Fortress:** los migrantes llegan por oleadas según la riqueza, sin mirar la comida, y la "hambruna de migrantes" es un clásico que frustra.
- **Decidimos:**
  1. **Tope anual:** una plantilla sale por sorteo como mucho `MAX_PER_YEAR` = 2 veces en `REPEAT_WINDOW_DAYS` = 60 días (un año), contado desde la crónica (sin estado nuevo). Mientras descansa, 3/16 de su peso pasa a "Nada" (`CAPPED_REST_16`): con 0, el tope empujaba todo a las demás y todas las colonias veían lo mismo (Jaccard entre semillas 0,67); con el peso completo salían pocas cartas. Con 3/16: 16 a 24 plantillas por semilla y Jaccard 0,55.
  2. **Por persona:** nadie protagoniza la misma plantilla dos veces en 60 días (`avoid` en `elegirActores`/`hayActores`).
  3. **Hambruna** (`Director.famine`): menos de 3 raciones por colono, alguien con hambre o pronóstico de invierno con déficit vigente (desde el aviso del día 6 del verano hasta el fin del invierno; `winterShortNow` en `seasons.ts`). En hambruna no salen las plantillas que traen gente (desde el primer día del verano si el invierno no alcanza, para que una carta no se resuelva ya con el aviso). La respuesta automática elige la opción que menos comida cuesta; recibir a alguien cuenta como lo que come en un invierno (15 por boca).
- **Medido** (`testing/estrategia.ts`, 20 años): en las semillas 11, 2026 y 777 ninguna carta de sorteo supera 2 por año. Superan 2 solo "relato perdido" (una línea del registro de la tradición, sin carta) y "Derrumbe" encadenado a sus grietas (consecuencia, no sorteo). Semilla 3 sin órdenes: después del pronóstico con déficit, ninguna respuesta automática gasta comida y no llega nadie ese verano ni otoño (antes: "Pasos en la ladera" respondido con "Recibirlo"). Prueba: `src/core/events/repeticion.test.ts`.
- **Queda:** "Cuidar a los heridos" (un encargo, no una carta del director) sale hasta 7 veces por año porque hay muchas heridas; es parte de REV3-07.

## 2026-12-18 · Fase 3 cerrada: Era de la Piedra Viva completa

- **Hecho:** nacimientos, crianza, herencia, vejez y linajes; fauna propia, caza a pedido, heridas que pueden complicarse, hogueras (luz, calor, cocina) con combustible sostenible, piedra tallada; tradición oral que se deforma y se olvida; tres espíritus de la roca por colonia (solo creencia); 49 plantillas de eventos con causa y "¿Por qué?"; director v2 con variedad por semilla y cultura, migrantes que equilibran el clan, freno en hambrunas; economía de estaciones con aviso de invierno; lápidas y registro de difuntos; cuadrilla N1 real y escala sin picos (servidor: 500 N0 + 10 000 N1, media 0,21–0,25 ms, p99 1,2–1,8 ms).
- **Condición ("una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden"):** `npm run test:lento` (`src/core/siglo.slow.test.ts`, `src/core/revision3.slow.test.ts`): las semillas probadas llegan a 100 años con generación 5; mueren de vejez y de heridas complicadas, cada muerte con su causa; sin órdenes, la colonia muere de hambre en el primer invierno tras 25 días de aviso. Cada semilla tiene panteón, mitos y eventos propios (solapamiento entre semillas 0,55).
- **Revisiones:** `docs/revisiones/fase-3-jugabilidad.md` (2 P0: arrebato sin salida y sueños que llenaban la tradición, arreglados) y `docs/revisiones/fase-3-auditoria.md` (sin P0; P1 de cartas y hoguera arreglados).
- **Pendiente (no bloquea):** medir el nuevo `bench.html` en el teléfono de David; comida sin techo a largo plazo (AUD3-11, para la era 2); aviso cuando el primer huerto deja la piedra en 0 (REV3-10); un evento puede llegar con 0 vivos; "Cuidar a los heridos" sale muy seguido; registro de órdenes sin tope.
