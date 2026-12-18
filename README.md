# Colonia Enana

Juego de gestión de una colonia bajo tierra para celular, inspirado en los simuladores de colonias como Dwarf Fortress. Corre en el navegador y se puede instalar como app (PWA).

## Cómo se juega (v0.1)

- **⛏ Excavar:** toca o arrastra sobre la roca para marcarla. Los colonos van solos a excavarla.
- **✖ Cancelar:** quita las marcas.
- **✋ Mover:** arrastra para mover la cámara.
- **🌱 Huerto:** cuesta 5 piedras y se pone sobre suelo excavado. Cada huerto produce comida con el tiempo.
- La partida se guarda sola en el teléfono. ⟲ empieza una nueva.
- La roca da 🪨 piedra, el mineral dorado da ✨ mineral y los hongos morados dan 🍄 comida.
- Los colonos comen cuando tienen hambre. Si se acaba la comida, mueren.

## Desarrollo

```bash
npm install
npm run dev     # servidor local
npm test        # pruebas
npm run build   # versión para publicar, en dist/
```

Cada push a `main` publica el juego en GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Estructura

- `src/world.ts`: mapa, tipos de casilla y generación.
- `src/path.ts`: búsqueda de caminos.
- `src/sim.ts`: colonos, trabajos, hambre y recursos.
- `src/render.ts`: dibujo en canvas.
- `src/main.ts`: bucle del juego y controles táctiles.
