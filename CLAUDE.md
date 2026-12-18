# Colonia Enana: guía para agentes

Juego de gestión de una colonia bajo tierra para celular (PWA en TypeScript + Vite, dibujado en canvas). El autor trabaja sin PC: todo se desarrolla en sesiones de Claude Code en la nube.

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

Ambas revisiones se corren en paralelo al cerrar cada fase, o al terminar una tarea grande. Sus hallazgos quedan en `docs/revisiones/` y las tareas que salen, en `docs/experiencia/backlog.md`.

## Desarrollo

```bash
npm install
npm test        # pruebas (vitest)
npm run build   # tsc + vite build, salida en dist/
npm run dev     # servidor local
```

- Antes de cada commit, `npm test` y `npm run build` deben pasar.
- Verifica los cambios visuales con Playwright emulando un teléfono (por ejemplo, Pixel 7).
- En el navegador, `juego()` en la consola devuelve la última instantánea y la cámara.
- Cada push a `main` publica el juego en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

- `src/core/`: simulación pura, sin DOM. Corre en un Web Worker.
  - `rng.ts`: azar determinista xoshiro128** con flujos por nombre (`sim.stream("nombre")`). Nunca `Math.random()` en `core`.
  - `map.ts`: mapa 3D en arreglos planos. z = 0 es la superficie y z crece hacia abajo. `setTile` sube `map.version`.
  - `agents.ts`: colonos en estructura de arreglos (SoA), con niveles de detalle (`Tier`).
  - `sim.ts`: clase `Sim`, con sistemas escalonados (`addSystem` con periodo y desfase) y órdenes del jugador.
  - `worldgen.ts`: generación del mapa.
  - `path/`: conectividad por regiones (`reachable` en O(1)) y A*/BFS sin crear objetos.
  - `systems/`: necesidades, tablero de trabajos, asignación, movimiento y huertos. Las constantes están en `tuning.ts`.
  - `save.ts`: guardado binario versionado (`SAVE_VERSION`). Súbelo si cambia el formato.
  - `protocol.ts`: mensajes entre el worker y la pantalla.
- `src/client/`: worker, dibujo en canvas, gestos táctiles, cámara y almacenamiento (IndexedDB y exportar/importar).
- `src/main.ts`, `index.html`, `src/style.css`: interfaz.
- `bench.html` y `src/bench/`: prueba de rendimiento para correr en el teléfono (`/colonia-enana/bench.html`).
- `docs/diseno.md`: documento de diseño general, con eras y fases. `docs/decisiones.md`: registro de decisiones. Cuando se contradicen, manda la decisión más reciente.

## Referencias

- Documento de diseño general (Claude Docs): https://claude.ai/artifact/DAEmSTcUhKYVGgjPodsX1g
