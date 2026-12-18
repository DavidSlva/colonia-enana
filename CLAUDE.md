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

## Desarrollo

```bash
npm install
npm test        # pruebas (vitest)
npm run build   # tsc + vite build, salida en dist/
npm run dev     # servidor local
```

- Antes de cada commit, `npm test` y `npm run build` deben pasar.
- Verifica los cambios visuales con Playwright emulando un teléfono (por ejemplo, Pixel 7).
- En el navegador, `juego()` en la consola devuelve el estado de la partida, para depurar.
- Cada push a `main` publica el juego en GitHub Pages (`.github/workflows/deploy.yml`).
- Si cambia el formato de `save()` en `src/sim.ts`, sube la versión `v` para no cargar partidas incompatibles.

## Estructura

- `src/world.ts`: mapa, tipos de casilla y generación.
- `src/path.ts`: búsqueda de caminos (BFS).
- `src/sim.ts`: colonos, trabajos, hambre, recursos, huertos y guardado.
- `src/render.ts`: dibujo en canvas.
- `src/main.ts`: bucle del juego y controles táctiles.

## Referencias

- Documento de diseño general (Claude Docs): https://claude.ai/artifact/DAEmSTcUhKYVGgjPodsX1g
