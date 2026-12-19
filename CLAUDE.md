# Colonia Enana: guía para agentes

Juego de gestión de una colonia bajo tierra para celular (PWA en TypeScript + Vite, dibujado en canvas). El autor trabaja sin PC: todo se desarrolla en sesiones de Claude Code en la nube.

## Antes de trabajar: los cimientos

**Lee `docs/cimientos.md` antes de cualquier tarea.** Son las bases que toda solución debe respetar (escala, celular, agua viva, varias ciudades y mapas grandes, sucesos raros, construcción con autonomía, saber, crónica, avisos y causas). Si tu tarea choca con un cimiento, manda el cimiento; si crees que un cimiento está mal, regístralo en `docs/decisiones.md` y cámbialo allí primero. Cada fase se valida contra ellos al cerrar.

## Regla de diseño: investigar y decidir sin supervisión

Cuando quede una duda de diseño o de mecánica (necesidades, trabajos, combate, economía, interfaz, ritmo, etc.):

1. **Investiga** cómo lo resuelven Dwarf Fortress y RimWorld. Busca en la web: wikis, notas de desarrollo y discusiones de jugadores.
2. **Analiza** qué funciona, qué frustra a los jugadores y por qué.
3. **Propón cómo hacerlo mejor y adaptado al celular:** partidas cortas, controles táctiles, pantalla chica y poca información a la vez.
4. **Decide e implementa** sin esperar la aprobación de una persona. El desarrollo debe avanzar de forma independiente.
5. **Registra la decisión** en `docs/decisiones.md`, con la fecha, la duda, lo que hacen los dos juegos, lo que decidimos y por qué.

## Regla de trabajo: exhaustivos y en paralelo

No hay que preocuparse por el uso de tokens. Hay que ser exhaustivos, pero también rápidos: todo lo que se pueda hacer en paralelo se hace en paralelo. Por ejemplo, lanzar varios subagentes a la vez para investigar, implementar y revisar partes independientes.

## Límite de contenido

Inspirarse en sus mecánicas está bien, pero los nombres, personajes, arte, textos y música deben ser propios. No se copia contenido de esos juegos.

## Revisiones y cierre de fase

Skills del proyecto, en `.claude/skills/`:
- `cierre-de-fase`: procedimiento obligatorio para dar por cerrada una fase de `docs/diseno.md`.
- `revision-jugabilidad`: criterios medibles de jugabilidad en el celular (las tres pruebas del diseño, legibilidad en 384 px, respuesta al toque, ritmo, claridad de causas y primeros minutos). Se apoya en `scripts/revision-ui.mjs`.
- `auditoria-eliminar-mejorar`: lista lo que conviene eliminar, mejorar o reemplazar, con su prioridad.

En cada fase de código corre a la vez un agente de diseño de "vista y profundidad" (no toca código): antes del código escribe la ficha de cada cosa nueva, durante la fase investiga y propone textos, al cerrar revisa con capturas que lo nuevo se vea (cimiento 19), y entre fases lleva la "deuda de vista". Ver el paso 2b de `cierre-de-fase`.

Ambas revisiones se corren en paralelo al cerrar cada fase, o al terminar una tarea grande. Sus hallazgos quedan en `docs/revisiones/` y las tareas que salen, en `docs/experiencia/backlog.md`.

## Desarrollo

```bash
npm install
npm test        # pruebas (vitest)
npm run test:lento  # pruebas largas (100 años): NUNCA en la máquina de los agentes; solo en GitHub Actions (ver abajo)
npm run test:fallidas  # repite solo las que fallaban la última vez (según el registro); `rapidas` o `lentas` para una sola suite
npm run build   # tsc + vite build, salida en dist/ (y scripts/revisar-bundle.mjs: el bundle de la pantalla sin núcleo)
npm run dev     # servidor local
```

- Antes de cada commit, `npm test` y `npm run build` deben pasar.
- **Regla de pruebas (David, 2026-12-18): ninguna corrida larga aquí, nunca.** La máquina de los agentes tiene pocos núcleos y la comparten muchos agentes. Por eso:
  - Cada subfase (o tarea) corre aquí solo sus pruebas limitadas: `npm test` (o solo los archivos que tocó: `npx vitest run <ruta o filtro>`), `npm run build`, y como mucho una parte lenta suelta y acotada de lo que cambió (`LENTO=1 npx vitest run src/core/partes/<una parte>`), si hace falta para comprobar un arreglo. Nunca `npm run test:lento` completo.
  - La batería completa (`test:lento`) corre solo en GitHub Actions (`.github/workflows/pruebas-lentas.yml`): al cerrar una fase completa (por ejemplo, la 6) empujando una etiqueta `fase-N` o a mano (`gh workflow run pruebas-lentas.yml -f ref=<rama>`). Se reparte en 4 máquinas.
  - Actions no bloquea la integración: lo que pasa `npm test` y `npm run build` se une a main y se publica. Si la batería completa falla, sus fallas se arreglan como tareas, sin frenar lo demás.
- **Registro de pruebas (`docs/registro-pruebas/`).** Cada corrida de `npm test` y `npm run test:lento` se anota sola (reporter `scripts/registro-pruebas.mjs`): `README.md` es el índice (lo que falla ahora y la tabla de corridas, lo último arriba) y `corridas/<fecha>_<suite>.md` el detalle (comando, commit, máquina, cada prueba con su tiempo, por qué falló, lo que imprimieron las lentas y la comparación con la corrida completa anterior de la misma suite: más lentas, más rápidas, fallas nuevas y arregladas). Se guardan las últimas 50 corridas (10 parciales como mucho); `datos/` tiene lo que usan la comparación y `test:fallidas`. Las corridas parciales (un archivo, `-t`) se anotan pero no cambian la base de comparación. `REGISTRO=0` lo apaga. **Los agentes revisan el registro**: antes de tocar algo que pese, miren los tiempos de la última corrida; después, comparen la suya en su detalle (sección "Comparación con la anterior") y anoten en `docs/decisiones.md` si algo se puso más lento. Commiteen los archivos del registro junto con el cambio: es lo que David lee desde el celular. Los tiempos dependen de la máquina (va anotada en cada detalle): comparen corridas de la misma.
- **Pruebas lentas repartidas.** vitest reparte por archivo, así que una prueba lenta con varias semillas o lugares se parte en archivos de una línea en `partes/` junto al principal (`src/core/partes/siglo.semilla-2026.slow.test.ts` importa `siglo.slow.test.ts` y corre solo esa semilla). Cómo: `src/core/testing/reparto.ts` (`parte`, `principal`, `compartir`, `tomar`). Lo que junta resultados de varias semillas corre solo en el principal y lee lo que dejaron las partes. Una prueba nueva con muchas semillas: pasa su bucle por `parte(...)` y agrega sus partes; correr un principal solo (`LENTO=1 npx vitest run src/core/siglo.slow.test.ts`) calcula todo en él, y `LENTO=1 npx vitest run siglo` corre el principal con sus partes.
- **Registro de diagnóstico del juego (Menú → 🧾 Registro).** El juego anota en el teléfono (localStorage, tope ~200 KB, se borran las líneas más viejas) el arranque con la versión y el commit, la partida (semilla, lugar, era), cargas y guardados con su tamaño y tiempo, cartas, pausas automáticas, cambios de era, muertes, nacimientos y llegadas, avisos de la pantalla, ticks lentos (más de 8 ms: el día siguiente se mide por sistema y se nombra al culpable, más un resumen del día), cuadros lentos y todo error (de la pantalla, del worker y promesas no atrapadas). "Copiar registro" o "Descargar registro (.txt)" para pegarlo en el chat. Código: `src/client/registro.ts` (pantalla), `src/client/diag.ts` (worker) y el mensaje `diag` de `protocol.ts`. El núcleo no sabe de él: las horas se miden en el worker o la pantalla. Cuando David mande un registro, léanlo antes de buscar la causa.
- Verifica los cambios visuales con Playwright emulando un teléfono (por ejemplo, Pixel 7).
- En el navegador, `juego()` en la consola devuelve la última instantánea y la cámara.
- Cada push a `main` publica el juego en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

- `src/core/`: simulación pura, sin DOM. Corre en un Web Worker.
  - `rng.ts`: azar determinista xoshiro128** con flujos por nombre (`sim.stream("nombre")`). Nunca `Math.random()` en `core`.
  - `map.ts`: mapa 3D en arreglos planos. z = 0 es la superficie y z crece hacia abajo. `setTile` sube `map.version` y anota la casilla en los registros que usan los barridos por bloque (`tileLog`, `waterLog`). **Las marcas se ponen con `map.setMark`** (nunca escribiendo `map.marks`, salvo para borrar): el barrido de marcas (`systems/marcas.ts`) salta las páginas sin pista (`markHint`).
  - `agents.ts`: colonos en estructura de arreglos (SoA), con niveles de detalle (`Tier`).
  - `sim.ts`: clase `Sim`, con sistemas escalonados (`addSystem` con periodo y desfase) y órdenes del jugador.
  - `world/`: el mundo de la partida (fase 4): generador en enteros (`gen.ts`, `noise.ts`), del mundo al lugar (`eval.ts`: `siteAt`, ventajas y riesgos, sugerencias), clanes vecinos como cohortes N2 (`index.ts`) y el contrato `SiteParams` (`site.ts`).
  - `worldgen.ts`: mapa local según el lugar (bioma, geología, ríos, cavernas). `materials.ts`: 40 materiales por casilla (`GameMap.mats`).
  - `vivo.ts`: estado vivo (trabajos, caminos, esperas) que se guarda genérico para que guardar y seguir sea igual a no guardar.
  - `deflate.ts`: DEFLATE determinista para el guardado v5.
  - `path/`: conectividad por regiones de bloques de 16 × 16 (`reachable` en O(1)) y A*/BFS sin crear objetos. Fase 6c: nada del tamaño del mapa; la región por casilla y los búferes de búsqueda van por páginas de 256 casillas (`paged.ts`) que solo existen donde hay algo caminable o se buscó.
  - `systems/`: necesidades, tablero de trabajos, asignación, movimiento, huertos, recolección, estaciones, entierros, huida, cuadrilla N1 (`n1.ts`), Edad de Piedra (`stoneage.ts`, `fauna.ts`: caza, hogueras, piedra tallada), clima del lugar (`clima.ts`), lo que el lugar aprieta (`lugar.ts`: huertos secos, comida que se pudre, fieras), cavernas (`cavernas.ts`), marcas (`marcas.ts`, fase 6c: barrido que salta páginas sin marcas; toda marca nueva se pone con `map.setMark`), lo que se ve de los saberes (`vista.ts`, fase 6e: tabla de muescas, primera vez) y obras del agua (`agua-obras.ts`, fase 6b-2: filtraciones con "Detrás hay agua", nasa, pozo, acequia y crecida con limo; bloque "agua-obras"; contrato para la 6f: `aguaOf(sim).fuenteAgua`, `aguaDisponible`, `limo`) y obras solas (`obras.ts`, fase 6a: jergones, rincones y nichos para dormir que la colonia pone sola, el reparto del alba, Quitar y No aquí; la vuelta del día va en 24 tajadas con su estado en el bloque, como la del saber; textos en `src/content/obras.ts`; se engancha al sueño con `sleepHook`, `wakeHook` y `restHook` de `state.ts`; fase 6a-2: el cuarto deducido de cada cama, `cuarto`/`funcion`, sin guardar, Mover y Así no, los deseos y la hoguera pedida; casos de `?demo=obras` en `src/client/obras-demo.ts`; fase 6a, tramo 2: talleres deducidos, el contrato con la 6g (`tallerDe`, `tallerDeOficio`, `talleres`: grado, puntos de lugar y lo que falta; el banco lo pone la 6g con `bancoHook`) y la calidad de los cuartos en cuatro tramos (`calidad`), sin guardar). Las constantes están en `tuning.ts`.
  - `people/`: vida interior de cada enano (rasgos, valores, ánimo, estrés, crisis, recuerdos, relaciones, habilidades) y vida (`life.ts`: edad, nacimientos, herencia, vejez).
  - `events/`: métricas, condiciones, efectos, director (ritmos y durezas), encargos, hitos, heridas. Sucesos raros (fase 6d) en `events/rarezas/`: detonante × lugar × personas × desenlace, con señal antes del daño, presupuesto, ganchos y su bloque `rarezas` con flujo de azar propio (catálogo en `src/content/rarezas.ts`, `?demo=rarezas`). El contenido (plantillas, encargos, pistas, gramáticas) está en `src/content/`.
  - `saber/` (fase 5): descubrimientos como datos (`src/content/saber.ts`), portadores por persona, enseñanza, pérdida y líneas de indagación (con sus candidatos: `candidates`). La pasada del día va en 24 tajadas y el estado de la vuelta se guarda en su bloque. El contrato con eras y pantalla está en `saber/api.ts`; `version` sube cuando algo cambia. `saber/testkit.ts`: partidas armadas para sus pruebas.
  - `eras/` (fase 5): los cinco medidores, la transición con sus crisis (`src/content/eras.ts`), el legado y el retroceso. Se instala después del saber y le dice al director la era (`ctx.eraNum`): plantillas, encargos e hitos llevan `eras` (contenido del Asentamiento en `src/content/asentamiento.ts`).
  - `elaboracion/` (fase 6g, tramo 1): piezas hechas a mano en arreglos (forma, material, grado de tosco a maestro, desgaste, ataduras, autor, día; bloque "elaboracion"), la reserva por familia (Poco / Lo justo / De sobra), la repisa, la fosa y los tiestos (objetos `OBJ_FOSA`, `OBJ_REPISA`, `OBJ_TIESTOS` de `vista.ts`) y la migración de `tools`/`toolDur` en `alCargar()` (tras `liveRestore`). Lo que lleva cada uno va en el campo `A_GEAR` de `agents.ts` (AGENT_STRIDE 9). Formas en `src/content/formas.ts`; tarjetas en `src/client/elab-ui.ts`; `?demo=hecho` en `src/client/hecho-demo.ts`. La tarjeta de cada pieza dice siempre sus dos causas y la que restó.
  - `comercio/` (fase 7c): tratos con los clanes vecinos. `valor.ts` arma el precio en enteros por cláusulas (escasez, distancia, gusto, hartazgo) y cada cláusula es una línea del "¿Por qué este precio?"; `index.ts` guarda el bloque `comercio` (propuestas, reserva, lista Nunca, favores, piedra del trato). Los bienes pasan por `FuenteBienes` (hoy `AlmacenHoy`) para que la 6g ponga objetos con calidad. Textos en `src/content/comercio.ts`; carta en `src/client/trato-ui.ts`.
  - `ciudades/` (fase 7b, tramo 1): varias ciudades. La ciudad mirada es la `Sim`; las dormidas van como archivo de guardado más un resumen (`dormida.ts`: tasas aprendidas de sus últimos 60 días, paso diario barato) en el bloque "ciudades". `index.ts`: expedición (carta Sí/No, quién va y qué lleva), aldea hija, `irA` (solo al alba, `alAlba`) con obras de sueño al despertar, `ensayoSueno` para la prueba de fidelidad; `testkit.ts` mide esa fidelidad. Textos en `src/content/ciudades.ts`; panel 🏘 Pueblo en `src/client/pueblo-ui.ts`; `?demo=pueblo` (`src/client/pueblo-demo.ts`).
  - `lore/`: tradición oral (relatos que se deforman) y espíritus de la roca.
  - `idioma/` (fase 6): una lengua generada por cultura (la de la colonia es la 0 y cada clan vecino tiene la suya, con familias emparentadas) y gramáticas de nombres (personas, lugares, obras, espíritus, capítulos, mitos, clanes, epítetos) con su traducción. Queda en `sim.lengua`; `name` es puro, `fresh` anota el nombre en el registro (bloque "idioma"), así que leer no debe usar `fresh`. **Regla de `GEN_VERSION` (`idioma/gen.ts`):** lo que sale de una semilla no puede cambiar, porque `colonia()` y los nombres que arma el lector no se guardan. Si cambias el generador, `src/content/idioma.ts` (sílabas, gramáticas, pesos) o las listas de `idioma/filtro.ts`, sube `GEN_VERSION` y conserva el generador anterior (cada partida guarda el suyo); `idioma.test.ts` compara contra valores fijos. `World.naming` dice cómo se llamaron los clanes del mundo (0: listas de la fase 4, 1: generador 1, 2: generador 2) y `ln` es la lengua de cada clan.
  - `cronica/` (fase 6): la crónica. Contrato con la lengua y la pantalla en `cronica/api.ts`. `store.ts` es el registro compacto de hechos (`Hecho`, columnas en arreglos tipados, sin tope: los menores viejos se funden en cuentas por año, los importantes nunca); `index.ts` lo instala al final de `registerSystems` (`sim.cronica`, `cronicaOf`), clasifica lo que escribe `chronicle` del director (`fromChronicle`) y lleva el sistema diario (hambrunas, niveles); `texto.ts` arma bajo pedido, con caché por `version()`, los hechos escritos, capítulos con título, el relato, biografías y mitos (gramáticas en `src/content/cronica.ts`). Los módulos anotan sus hechos con `sim.cronica?.record({...})` (con `c` = ciudad si no es la principal). Una partida vieja sin bloque se siembra con la crónica del director, People, la tradición y las eras. Consultas: `facts`/`count` con `person` (índice perezoso `store.rowsOf`), `city` y `seleccion` ("fin": lo que se contará al terminar; "resumen": "Mientras no estabas"); `notableVersion()` para sondear sin rearmar por cada hecho menor. La lista `chronicle` de `events/state.ts` NO es la crónica: es la memoria reciente del director (no repetir plantillas ni actores), de las heridas y de la tradición.
  - `testing/reparto.ts`: reparto de las pruebas lentas en archivos que corren en paralelo (ver Desarrollo). `testing/partidas/`: partidas guardadas de fases anteriores (v3, v4, v5 de la fase 5) para probar que cargan. `testing/perf.ts`: umbrales de tiempo holgados en `npm test` y estrictos con `PERF=1`.
  - `names.ts`: índice de nombres sin repetir. `testing/estrategia.ts`: estrategia scriptada para pruebas largas (con `strategyInquiries` para las líneas de indagación y `foodCeiling`, el techo de la comida); `testing/eras.ts`: `playEras` (partidas hasta el Asentamiento, con lugar y estrategia adaptada).
  - Cada módulo guarda su bloque con `sim.saveHooks`; `stateHash` los recorre todos. Un bloque nuevo no obliga a subir `SAVE_VERSION` (una partida vieja sin él empieza ese módulo de cero); si cambia el formato de un bloque, sube su `FORMAT` y el bloque viejo debe cargar o empezar de cero (como `ERAS_FORMAT`).
  - **Estado que se rearma perezoso y tiene efectos** (cancela trabajos, cambia el mapa) se pone al día en `sim.settleHooks` (al final de cada tick y tras cada orden; hoy los bancales de `huertos.ts` y el índice de cuencas de `agua.ts`), nunca al leerlo: si no, mirar la partida (pantalla, `stateHash`, guardar) la cambia y guardar y seguir deja de ser igual a no guardar.
  - `save.ts`: guardado binario versionado (`SAVE_VERSION`). Súbelo si cambia el formato (hoy v5, comprimido; lee v3 y v4).
  - `protocol.ts`: mensajes entre el worker y la pantalla.
- `src/client/`: registro de diagnóstico (`registro.ts` en la pantalla, `diag.ts` en el worker: ticks lentos con el sistema culpable, errores, eventos de la partida), worker, dibujo en canvas, gestos táctiles, cámara, almacenamiento (IndexedDB, respaldo y exportar/importar) y paneles (ficha, Pendientes, pistas, tradición, lápidas, mapa del mundo y elegir lugar en `world-ui.ts`, tarjeta de casilla en `place-ui.ts`, agua de huertos en `farm-water.ts`, lo que llevan en la mano en `hand.ts` (fase 6e: trabajo, herramienta y saber de cada persona → `Hand` de `src/art/dwarf.ts`), obras solas en `obras-ui.ts`, saber en `saber-ui.ts`, era y medidores en `eras-ui.ts`). `saber-data.ts` arma en el worker lo que viaja del saber y la era (solo cuando cambian sus `version`). `saber-fixtures.ts` tiene datos de ejemplo que se cargan solo con `?demo=saber` (y `demoEra()` en la consola). La crónica (fase 6): `cronica-ui.ts` (el lector: Relato, Registro y Leyendas; biografías en la ficha y la lápida), `cronica-data.ts` (en el worker: responde los pedidos de la crónica con la API del núcleo, paginados y solo si cambió su `version`) y `cronica-fixtures.ts` (datos de ejemplo, solo con `?demo=cronica`).
- `src/art/` (pixel art generado por código, vista en `art.html`), `src/audio/` y `src/feel/` (sonido sintetizado, vibración y efectos, vista en `sound.html`).
- `src/main.ts`, `index.html`, `src/style.css`: interfaz.
- `bench.html` y `src/bench/`: prueba de rendimiento para correr en el teléfono (`/colonia-enana/bench.html`).
- `docs/cimientos.md`: las bases que toda tarea respeta (leer primero).
- `docs/registro-pruebas/`: registro de cada corrida de pruebas (índice en su `README.md`); `scripts/registro-pruebas.mjs` lo escribe y `scripts/repetir-fallidas.mjs` lo usa. Las partes de las pruebas lentas están en `src/core/partes/` (y `src/core/*/partes/`).
- `docs/diseno.md`: documento de diseño general, con eras y fases. `docs/decisiones.md`: registro de decisiones. Cuando se contradicen, manda la decisión más reciente.

## Referencias

- Documento de diseño general (Claude Docs): https://claude.ai/artifact/DAEmSTcUhKYVGgjPodsX1g
