# Investigación: escala de la población (2026-12-18)

## Dwarf Fortress
- Figuras históricas con tope por civilización (MAX_POP_NUMBER, 500) y por sitio (MAX_SITE_POP_NUMBER, 50). El resto es población abstracta. https://dwarffortresswiki.org/index.php/Entity_token , https://www.bay12games.com/dwarves/dev_2013.html
- Unas 15 000 figuras vivas en el mundo. El límite de población total solo cuenta figuras. https://dwarffortressbugtracker.com/view.php?id=7547
- Ejércitos formados con población abstracta y figuras. El mundo sigue activo fuera de pantalla ("world activation"). https://dwarffortresswiki.org/index.php/Army , https://dwarffortresswiki.org/index.php/World_activities
- Límite práctico de 200 a 220 enanos. Hay un reporte de 1 FPS con 750 enanos y más de 3000 animales. https://steamcommunity.com/app/975370/discussions/0/3047231300183251230

## RimWorld
- Los personajes del mundo quedan "dormidos" y desde la 1.3 se borran los que sobran. Al eliminar unos 1300, un jugador pasó de 200–300 a 900 ticks por segundo. https://steamcommunity.com/sharedfiles/filedetails/comments/2945201476

## Otros juegos
- **Songs of Syx:** de 5000 a 12 000 ciudadanos fluidos. Bajó el lag con "decisiones más inteligentes, menos caminatas". https://songsofsyx.itch.io/songs-of-syx/devlog/107266/songs-of-syx-048
- **Farthest Frontier:** tope de 1000 habitantes por rendimiento, retirado en la v0.9. https://steamcommunity.com/app/1044720/discussions/0/3463850618798507090
- **Victoria 3:** el costo crece con el número de pops, no de personas. La 1.6 evita dividir grupos, con un 15–20% menos de pops. https://www.paradoxinteractive.com/games/victoria-3/news/dev-diary-76-performance
- **Cities: Skylines 1:** un millón de habitantes registrados y 65 535 agentes activos. https://steamcommunity.com/app/255710/discussions/0/357286033301141730

## Técnicas
- **Niveles de detalle para multitudes:** reducen el costo de la IA a menos del 1%. Ojo con los cambios de nivel repetidos (se evitan con histéresis). https://cs.huji.ac.il/%7Ejeff/aamas11/papers/C5_B67.pdf
- **Campos de flujo** para miles de unidades. https://howtorts.github.io/2014/01/09/continuum-crowds.html
- **ECS con arreglos tipados** (bitECS): alrededor de 1 ns por entidad en una iteración simple, medido en PC. https://andymai.github.io/ecsia/guide/performance
- **Bucle de juego en TypeScript sin crear objetos:** p95 de 0,93 a 4,18 ms en un Android de gama media. https://dev.to/grzott/zero-allocation-typescript-game-loops-60-fps-on-a-mid-range-android-phone-4653
- **PixiJS v8:**
  - 100 000 sprites en movimiento cuestan unos 15 ms de CPU en PC.
  - ParticleContainer llega a un millón de partículas en un M3.
  - https://pixijs.com/blog/particlecontainer-v8
- Estimación propia, sin verificar en dispositivo: de 5000 a 10 000 sprites en movimiento en un celular de gama media.

## Medición propia (servidor de la nube, Node 22)
Agentes en arreglos tipados que actualizan dos necesidades y se mueven siguiendo un campo de flujo en un mapa de 256×256:

| Agentes | ms por tick |
|---|---|
| 1 000 | 0,009 |
| 10 000 | 0,096 |
| 100 000 | 1,03 |
| 1 000 000 | 9,1 |
