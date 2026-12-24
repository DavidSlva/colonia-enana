# Dirección visual de Colonia Enana

Reescrita el 23 de diciembre de 2026 para la vista 3D (cimiento 5: "PC y celular, en 3D", low-poly generado por código, sin texturas copiadas). La dirección del pixel art de la primera versión queda al final como sección del 2D de respaldo, que está congelado. Decisión: "2026-12-23 · Vista 3D: gráficos" en `docs/decisiones.md`; ficha "Vista 3D: gráficos" en `docs/diseno.md`.

## 1. Resumen

- **Maqueta low-poly hecha por código.** Bloques y piezas de pocos triángulos con color por vértice; no hay texturas ni archivos de imagen. La única "textura" es una mancha radial de 64 × 64 generada al vuelo (sombras de contacto y halos de fuego).
- **Legible primero por valor y forma; el color va después** (lo mismo que en 2D). Lo excavado resalta, lo macizo cortado es una tapa de pizarra calma, los enanos son lo más vivo de la escena.
- **La luz cuenta la hora.** Cielo, sol, luz del cielo y niebla salen de una tabla de momentos del día (`cieloDe` en `src/tres/aspecto.ts`). De noche manda la hoguera. Bajo tierra la luz es estable (`CIELO_HONDO`).
- **Lo caro solo en alta.** El celular (calidad baja) no paga más que antes: lo que suma ahí cuesta lo mismo que el ruido de la medida.
- **Nada esencial solo por color** (sigue valiendo): las marcas tienen forma, los minerales y gemas se leen por brillo además del tono.

## 2. Investigación (2026-12-23)

- **Townscaper (Oskar Stålberg).** Estilo low-poly de sombreado plano con iluminación simple. Su autor contó que al llevarlo a equipos más débiles escribió su propia iluminación y simplificó la luz ambiente, y que el sombreado plano con luz simple se ve bien sin gastar mucho ([80.lv](https://80.lv/articles/a-custom-lighting-solution-set-up-in-unity), [Game Developer](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making)). Más tarde sumó atardecer y noche con luz cálida en las casas ([80.lv](https://80.lv/articles/townscaper-adds-lighting-options-flying-towns)). **Lección:** la noche gana con pocas luces cálidas y legibles, no con oscuridad total.
- **Timberborn, Going Medieval, Stonehearth, Teardown.** No encontramos notas técnicas de sus autores sobre iluminación en esta búsqueda. Lo que se observa en sus capturas públicas: maqueta de bloques con ciclo de día marcado (Timberborn, Going Medieval), corte por nivel con la tapa cortada en tono propio (Going Medieval), personajes grandes y de colores saturados frente a un terreno apagado (Stonehearth), niebla de distancia con el color del cielo (todos). No se copia nada de su arte.
- **Neutral contra ACES y AgX.** Khronos presentó "PBR Neutral" para reproducir fiel el color base, el tono y la saturación, y advierte que ACES desatura y corre los tonos ([Khronos](https://www.khronos.org/news/cn/khronos-pbr-3d), [model-viewer](https://modelviewer.dev/examples/tone-mapping)); three lo trae como `NeutralToneMapping`. En nuestras capturas A/B, ACES oscureció y corrió los verdes y AgX lavó todo; Neutral conservó la paleta.
- **Dorfromantik** (ya citado en el 2D): legibilidad por valor primero y prueba en gris ([80.lv](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)).

## 3. Decisiones

| # | Duda | Decisión | Por qué |
| --- | --- | --- | --- |
| T1 | Mapeo de tonos | `NeutralToneMapping`, exposición 1,05, salida sRGB | ACES oscurece y corre los verdes; AgX lava. Neutral deja el color del material como se eligió. |
| T2 | Luz por hora | Tabla de 9 momentos (noche, alba, mañana, mediodía, tarde, atardecer, ocaso…) con cénit, horizonte, sol, luz del cielo y del suelo, y cuánto pesa el fuego; interpolada suave | Un solo lugar para ajustar la hora; el atardecer es naranja y la noche azul legible (luz del cielo nunca menos de 0,25). |
| T3 | Cielo y niebla | Cúpula con degradado cénit → horizonte, dibujada después de lo opaco (solo pinta lo que nada cubre); niebla lineal con el mismo color del horizonte, cerca y lejos según la distancia de la cámara | La niebla funde el borde del mapa con el cielo sin costura; dibujar el cielo al final no gasta en píxeles tapados. |
| T4 | Sombras | En alta, PCF con radio 3 (suaves) y la caja de sombra ajustada a lo que se ve (`radioSombra`), con el centro anclado a la rejilla del mapa de sombra | three 0.188 quitó `PCFSoftShadowMap`. Ajustar la caja da más detalle donde mira la cámara y anclar evita que las sombras tiemblen al mover. |
| T5 | Oclusión ambiental | Se queda la AO por vértice del mallado (esquinas), sin SSAO/GTAO | three 0.188 no trae pasadas de SSAO para WebGL; la AO por vértice cuesta cero en el cuadro. |
| T6 | Suelo | Color por esquina promediado entre las casillas vecinas (se acabó el damero) y manchas de ruido de baja frecuencia (`manchas`): zonas secas en el pasto y variación de brillo | El damero de casillas era lo primero que delataba "prototipo". |
| T7 | Matas de pasto | Matas de 3 hojas en la mitad del pasto de la superficie, solo con detalle alto (PC) | Dan escala y vida de cerca; suman triángulos al lote, por eso no van en el celular. |
| T8 | Paredes y tapa | Caras laterales más oscuras con estratos (bandas por profundidad con ruido); la tapa de lo macizo cortado en pizarra calma, con menas, gemas y hongos más marcados | Lo cortado no debe competir con lo excavado, pero los minerales tienen que buscarse. |
| T9 | Agua | Sombreado propio barato: olas, reflejo del color del cielo por Fresnel y brillo del sol, animado | El agua quieta y plana se leía como suelo azul. |
| T10 | Enanos | 1,2 veces más grandes, túnica y gorro más saturados (`vivo`), sombra de contacto bajo cada uno (y bajo los animales), luz de borde suave en los modelos | Se pierden menos entre las piedras y se distinguen de lejos. |
| T11 | Árboles y rocas | Cajas con la tapa más angosta (`cajaG` con `ar`): copas en capas que se afinan, rocas achaflanadas | Más silueta con los mismos triángulos. |
| T12 | Fuego | Halo aditivo en cada hoguera (un solo dibujo para todas) y la luz de la hoguera mucho más fuerte de noche | Da el efecto de bloom sin su costo. |
| T13 | Posproceso | Bloom + AA de posproceso: probado y **apagado** también en alta | Costó +44 % del cuadro a 1080p por un brillo que los halos ya dan. El código queda (`posproceso` en `GRAFICOS`). |

## 4. Guía de estilo 3D

- **Jerarquía de valor** (de más apagado a más llamativo): roca cortada y lejanía con niebla → suelo y paredes → menas, hongos y agua → hogueras → enanos.
- **Colores de los enanos** pasan por `vivo()`: saturación × 1,3 y luminosidad mínima 0,36 (el gorro 1,35 y 0,4). Un gris sigue gris.
- **Luz:** el sol nunca baja de 0,22 de elevación (sombras siempre legibles); bajo tierra luz pareja desde arriba.
- **Sin texturas:** todo color sale de `colores.ts`, `materials.ts` y los modelos; las variaciones, de ruido determinista por posición (`ruidoSuave`, `manchas`).
- **Contenido propio:** ningún modelo, textura ni paleta copiada de otro juego.

## 5. Qué lleva cada calidad (`GRAFICOS` en `src/tres/aspecto.ts`)

| Efecto | Alta (PC) | Baja (celular) | Mínima |
| --- | --- | --- | --- |
| Cielo con degradado | sí | sí | no |
| Niebla de distancia | sí | sí | no |
| Sombras suaves | sí | (sin sombras) | no |
| Sombra de contacto | sí | sí | no |
| Halos del fuego | sí | sí | sí |
| Luz de borde | sí | sí | no |
| Agua viva | sí | sí | no |
| Matas de pasto | sí | no | no |
| Posproceso (bloom) | no (medido caro) | no | no |
| Tope de dibujo (plano lejano) | 420 casillas | 200 | 260 (sin niebla) |

El tope de dibujo crece con la distancia de la cámara (al menos 2,2 veces) y la niebla se cierra antes de él: con la cámara libre del jugador (rama `tres-camara`), la vista rasante y lejana no dibuja lotes que la niebla ya tapa.

`tres.html?hora=0..1` fija la hora y `?graficos=efecto:0|1,…` prende o apaga cada efecto para medir.

## 6. Pendiente y riesgos

- **Medir en una GPU real.** Las cifras de la decisión son de SwiftShader (CPU), que exagera el costo de los píxeles.
- **La tapa cortada** todavía deja ver un mosaico suave entre roca y tierra; si molesta, bajar más la mezcla del material.
- **Escala 1,2 de los enanos:** si el toque o la selección se calculan por altura fija, revisar.

## 7. 2D de respaldo (pixel art, congelado desde el 23 de diciembre de 2026)

Lo que sigue es la dirección visual del 2D (18 de diciembre de 2026), que sigue dibujando `render.ts` con `src/art/` cuando el equipo no alcanza para el 3D. No recibe cosas nuevas.

Fecha: 18 de diciembre de 2026. Responsable: grupo de diseño, área visual.

Este documento reúne la investigación, las decisiones de arte con sus razones, la guía de estilo y la lista ordenada para conectar el arte al dibujante (`src/client/render.ts`). El arte vive en `src/art/` y se revisa en `art.html` (`/colonia-enana/art.html` una vez publicado).

### 1. Resumen

- **Pregunta abierta 7 (estilo visual): pixel art sencillo**, con casillas de 12×12 y enanos de 12×12, generado entero por código a partir de paletas y semillas. No se usan símbolos de texto (ASCII) ni archivos de imagen.
- **Legibilidad primero por valor (luz y sombra) y por forma; el color va después.** Lo excavado es oscuro, las paredes que lo rodean son claras y tienen relieve, y la roca maciza se ve como una masa apagada. Los enanos son lo más llamativo de la escena.
- **Ningún dato depende solo del color.** Cada tipo de casilla, marca y estado tiene un patrón o una forma propia.
- **La profundidad se nota en el color:** cada nivel hacia abajo es más frío y oscuro, pero el mineral y los hongos conservan su brillo.
- **El día y las estaciones solo cambian la superficie.** Bajo tierra la luz es estable.
- **Zoom con escala entera:** cada píxel del arte ocupa un número entero de píxeles del teléfono, así no se deforma.

### 2. Investigación

#### Dwarf Fortress: de ASCII a mosaicos

- La versión de Steam (2022) trajo un juego de mosaicos de 32×32 hecho por dos modders veteranos, Mayday y Meph. Según la prensa, fue también una reforma completa de la interfaz, no solo un cambio de gráficos ([PC Gamer](https://www.pcgamer.com/dwarf-fortress-is-coming-to-steam-with-graphics-and-mod-support/), [GamesRadar](https://www.gamesradar.com/dwarf-fortress-finally-added-graphics-after-20-years-and-now-it-lets-players-remove-them)).
- Tarn Adams contó que en ASCII un goblin y un ganso son los dos una "g" y solo se distinguen por el color. Dijo que eso dificultaba el juego a las personas daltónicas y con dislexia. También dijo que los mosaicos aclaran cosas que el ASCII no mostraba, como las pendientes ([Vice](https://www.vice.com/en/article/dwarf-fortress-is-abandoning-its-text-based-graphics-but-not-its-soul)).
  - **Lección:** un símbolo distinto por forma vale más que un color distinto.
- Algunos jugadores se quejaron de que la fuente y los mosaicos cuadrados se leen mal ([debate en Steam](https://steamcommunity.com/app/975370/discussions/0/3709307511570020167)).
  - **Lección:** el texto no debe ir dentro del arte pixelado. Va en la interfaz, con la fuente del sistema.
- **Profundidad en Dwarf Fortress:** se ve un solo nivel z a la vez ([wiki, Z-level](https://dwarffortresswiki.org/index.php/Z-level)). Los niveles de abajo se insinúan con una bruma, una textura superpuesta. Los jugadores se quejan de que entre dos niveles seguidos casi no se nota la diferencia y eso los confunde sobre en qué nivel están ([comentarios en Steam](https://steamcommunity.com/sharedfiles/filedetails/comments/2898829756)). Una barra lateral indica la profundidad actual. Las vistas de varios niveles a la vez quedan para herramientas externas como [Stonesense](https://github.com/Caldfir/stonesense).
  - **Lección:** la profundidad necesita un cambio de color bien visible y un indicador en la interfaz. La bruma sutil no alcanza.

#### RimWorld: sprites simples con siluetas claras

- Tynan Sylvester describió el arte de RimWorld como "simple e icónico". Al principio adoptó el estilo de Prison Architect porque no se consideraba lo bastante buen artista para crear uno propio ([GameWatcher, 2013](https://www.gamewatcher.com/news/2013-13-12-rimworld-prepares-name-in-game-reward-system-unveils-new-art-style)). Las reseñas destacan que el arte muestra justo lo necesario y deja que el jugador imagine el resto.
  - No pudimos leer las notas de su charla de GDC 2017 sobre el estilo, porque el sitio de la comunidad no era accesible desde este entorno.
- **Luz:** cada casilla tiene un nivel de luz entre 0 y 100 %. Por debajo del 30 % los colonos trabajan más lento y se ponen de peor ánimo, salvo cuando duermen ([wiki de RimWorld, Light](https://www.rimworldwiki.com/wiki/Light)). La oscuridad es una mecánica, no solo un efecto visual.
- **Muchos colonos:** la barra de colonos de RimWorld se satura cuando la colonia crece. Los jugadores piden filas, grupos, ver de un vistazo quién está reclutado o enfermo, y poder reordenarlos ([foro de Ludeon](https://ludeon.com/forums/index.php?msg=347751)).
  - **Lección:** el estado de cada colono tiene que verse sobre el propio enano, con forma (casco y escudo al reclutarlo, una cara para el ánimo), y además en la lista.

#### Juegos para celular y otros referentes

- **Dorfromantik:** sus autores construyen la legibilidad "primero con el valor, y luego agregan atmósfera con el tono y la saturación". Revisan todo en escala de grises y definieron temprano una hoja de estilo con formas, proporciones, luz y paleta ([80.lv](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)). En la pantalla chica su arte "resalta" ([Game Informer](https://www.gameinformer.com/review/dorfromantik/falling-into-place)).
  - **Adoptado:** `art.html` incluye una prueba en gris de la escena.
- **Mini Metro:** las estaciones y los pasajeros se distinguen por forma (círculo, triángulo, cuadrado) y las líneas por color ([Wikipedia](https://www.wikipedia.org/wiki/Mini_Metro_(game))). Cada dato tiene su propio canal visual.
- **Kingdom:** su creador eligió el pixel art por su efecto "impresionista": el que mira completa los detalles ([Retronator](https://medium.com/retronator-magazine/the-fall-and-rise-of-kingdom-f6a3da699f0d)). El ciclo de día y noche organiza el juego.
  - En Graveyard Keeper, la hora del día se pinta con tablas de color (LUT): 10 tablas para las distintas horas, y las luces se vuelven azuladas al anochecer ([Game Developer](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made)).
  - **Adoptado:** un tinte que multiplica los colores según la hora, interpolado entre momentos clave del día.
- **Pixel Dungeon:** las reseñas dicen que su pixel art limpio se ve bien en pantallas diminutas ([Indie Game Reviewer](https://indiegamereviewer.com/?p=19448)). Las guías de pixel art piden escalar siempre por números enteros y sin suavizado ([guía de tamaños](https://freegamesprites.com/news/tile-size-2d-game-pixel-art-guide)), y advierten que con casillas demasiado chicas no se distinguen los personajes del terreno y cuesta tocar con precisión ([notas de un roguelike para celular](https://drwjf.github.io/roc/notes/tile.html)). Con pocos píxeles, cada píxel debe tener una función ([Slynyrd, "Tiny Pixels"](https://www.slynyrd.com/blog/2023/11/26/pixelblog-47-tiny-pixels)).
- **Oxygen Not Included:** usa capas de información (oxígeno, temperatura y otras) que se activan con un botón ([wiki](https://oxygennotincluded.wiki.gg/wiki/Overlays)). Los jugadores elogian la idea, pero critican que haya demasiadas capas y que algunas usen colores poco claros ([foro de Klei](https://forums.kleientertainment.com/forums/topic/89800-overlay-suggestions-and-criticisms/)).
  - **Lección:** pocas capas, cada una con un propósito, y que resalten lo que importa en vez de teñir todo el mapa.
- Townscaper y los juegos tipo Banished no aportaron información concreta sobre legibilidad en las búsquedas. No sacamos conclusiones de ellos.

#### Accesibilidad y contraste

- **No transmitir nada esencial solo con color.** Siempre se agrega un símbolo, una forma o un patrón ([Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/), [Xbox Accessibility Guideline 103](https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/103)).
- **Paleta Okabe-Ito:** 8 colores que se distinguen con los tipos comunes de daltonismo ([Color Universal Design, Okabe e Ito](https://jfly.uni-koeln.de/color)). Los usamos en las marcas del mapa.
- **Contraste mínimo según WCAG 2.1:**
  - Texto: 4,5:1 ([1.4.3](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum)).
  - Íconos y gráficos con significado: 3:1 ([1.4.11](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast)).
- **Autotiling (bordes automáticos):** con 4 vecinos alcanzan 16 combinaciones. La versión de 8 vecinos necesita 47 piezas ([Tuts+](https://code.tutsplus.com/how-to-use-tile-bitmasking-to-auto-tile-your-level-layouts--cms-25673t), [Godot](https://docs.godotengine.org/en/3.3/tutorials/2d/using_tilemaps.html)).
  - **Elegido:** 4 vecinos, más simple y suficiente con la cara frontal y las sombras. El paso a 47 piezas queda como mejora futura.

### 3. Decisiones y razones

| # | Duda | Decisión | Por qué |
| --- | --- | --- | --- |
| V1 | Estilo (pregunta 7) | Pixel art de 12×12 generado por código | Con el ASCII, Dwarf Fortress perdió jugadores daltónicos y con dislexia. El pixel art se lee bien en pantallas chicas (Pixel Dungeon, Kingdom). Hacerlo por código permite que los agentes lo cambien sin herramientas de dibujo y garantiza que el arte sea propio. |
| V2 | Tamaño de casilla | 12 píxeles de arte; en pantalla, entre 24 y 36 px CSS al jugar | 8 px no alcanzan para dibujar un enano con sombrero, barba y herramienta. 16 px aumentan el trabajo por casilla sin mejorar la lectura en un teléfono. A 24 px CSS caben unas 16 casillas a lo ancho de 384 px, y el toque sigue siendo cómodo. |
| V3 | Escala | Escala entera de píxeles de dispositivo: `n = round(css × dpr / 12)` | Si cada píxel del arte no ocupa un número entero de píxeles del teléfono, unas columnas salen más anchas que otras y el arte se ve deformado. |
| V4 | Paredes y suelos | Vista 3/4 sugerida: borde claro arriba, cara frontal oscura al sur, sombra sobre el suelo | Así se ve de inmediato qué es pared y qué es suelo, sin depender del color. |
| V5 | Roca maciza | Se dibuja como "masa" oscura y lisa, con el mineral y los hongos tenues | Lo que el jugador excavó es lo que importa. La roca sin excavar no debe competir con eso, pero los minerales tienen que seguir viéndose para poder buscarlos. |
| V6 | Tipos de casilla | Silueta propia: grietas (roca), terrones (tierra), gemas en rombo (mineral), sombreros de hongo, olas, surcos, peldaños | Se reconocen en gris y con daltonismo (ver las pruebas en `art.html`). |
| V7 | Profundidad | Paleta por nivel: bruma azul oscura de hasta 42 % y hasta 26 % menos luz en el nivel más hondo; los acentos se tiñen la mitad | Corrige la queja sobre Dwarf Fortress, donde casi no se nota la diferencia entre niveles. El tono dice "voy hondo" sin leer un número, y lo valioso sigue brillando. Además, la interfaz debe mostrar el número de nivel. |
| V8 | Enanos | Sombrero (8 colores × 3 formas) y barba (7 colores × 4 estilos) = identidad; pose = actividad; casco y escudo = reclutado | La identidad se distingue por la forma del sombrero y de la barba, no solo por color. La actividad se lee en la pose: caminar, picar, comer, dormir y yacer muerto se reconocen sin texto. |
| V9 | Muchos colonos | Al alejar el zoom (casilla de menos de 10 px CSS), cada enano es un punto del color de su sombrero con borde oscuro. Si hay más de 3 en una casilla, se muestra una insignia con el número. | Sigue la regla del diseño: al alejar, íconos con cantidades en vez de personas. |
| V10 | Estado sobre la cabeza | Un solo ícono de 9×9 por enano, por prioridad: alerta > reclutado > hambre > ánimo bajo > dormir. El ánimo bueno no se muestra salvo con el enano seleccionado. | Así no se llena la pantalla de íconos. Cada ícono tiene su propia forma, y el ánimo es una cara además de un color. |
| V11 | Marcas | Excavar: rayado amarillo. Escalera: peldaños celestes. Huerto: puntos verdes. Selección: esquinas claras. Todas con esquinas en L. | Colores Okabe-Ito más un patrón distinto para cada una. Las esquinas dejan ver el terreno de abajo. |
| V12 | Día, noche y estaciones | Solo en la superficie: tinte que multiplica los colores según la hora. Los enanos se dibujan después del tinte, con un tercio de su intensidad. El césped cambia con la estación. | La cueva es un refugio estable, como en Dwarf Fortress. Que el exterior cambie da ritmo sin cansar la vista. Los enanos siguen legibles de noche. |
| V13 | Interfaz | Tema oscuro de cueva con tokens de color (`UI` en `palette.ts`) y fuente del sistema | La fuente del sistema se lee bien en cada teléfono y soporta acentos. El contraste se verifica en pruebas automáticas. |

### 4. Guía de estilo

#### Jerarquía de valor (de más oscuro a más claro)

1. Fondo y roca maciza: valor muy bajo, poca textura.
2. Suelo excavado: oscuro y cálido, con piedritas sueltas.
3. Cara superior de las paredes expuestas: valor medio-alto, con borde claro.
4. Mineral y hongos: los acentos más saturados del terreno.
5. Enanos: contorno oscuro de 1 px, sombra de contacto, y el sombrero como el color más saturado.
6. Marcas e íconos de la interfaz: colores Okabe-Ito con patrón o forma.

Si una escena no se entiende en gris, el problema es de valor, no de tono.

#### Luz

- Viene de arriba a la izquierda: bordes claros al norte y al oeste, oscuros al este, cara frontal al sur.
- Las paredes proyectan sombra hacia el sur y el este sobre el suelo.

#### Contorno

- Los enanos y los íconos llevan contorno `OUTLINE` (#15100c) generado automáticamente.
- El terreno no lleva contorno: su borde lo dan las caras y los labios.

#### Animación

- **Enanos:** 2 cuadros por acción, cambiando cada 250 a 300 ms.
- **Agua:** 4 cuadros, cada 300 a 400 ms.
- **Nada más se anima en reposo**, por batería y por calma visual. La única excepción es el latido de la selección y de las crisis, que ya existe.

#### Tipografía (`TYPE`)

- Usa la fuente del sistema. Los números van con `tabular-nums`.
- **Tamaños en px CSS:** 12 (nota), 14 (cuerpo), 15 (etiqueta), 17 (título), 20 (encabezado).
- **Sobre el mapa:** nunca menos de 12 px y siempre con un contorno oscuro de 3 px (`strokeText` antes de `fillText`).

#### Contraste (verificado en `art.test.ts` y en `art.html`)

- Texto: 4,5:1 o más.
- Íconos, marcas y colores de estado: 3:1 o más.

#### Colores de la interfaz

| Token | Valor | Uso |
| --- | --- | --- |
| `bg` | #0e0c0a | fondo del lienzo |
| `surface` | #1b1712 | barras |
| `panel` | #26201a | hojas y tarjetas |
| `panelHi` | #332a21 | elemento seleccionado, botón secundario |
| `text` | #f2e3c6 | texto principal |
| `textDim` | #c4b296 | texto secundario |
| `accent` | #ffd36b | acción principal; texto `onAccent` #1b1712 |
| `ok` | #5fd0a0 | estado: bien |
| `warn` | #ffb347 | estado: atención |
| `danger` | #ff6f4f | estado: peligro |
| `info` | #6bc4ff | estado: información |
| `markDig` | #f0e442 | marca: excavar |
| `markStair` | #56b4e9 | marca: escalera |
| `markFarm` | #3fcf8e | marca: huerto |
| `markHaul` | #cc79a7 | marca: acarrear (futuro) |
| `select` | #fff4c2 | selección |

#### Contenido propio

Las plantillas de enanos, íconos y patrones fueron dibujadas para este juego. No se copian mosaicos ni sprites de Dwarf Fortress, RimWorld ni de ningún paquete de recursos.

### 5. API de `src/art/`

Todo es determinista y sin `Math.random`. La generación de píxeles (clase `Sprite`) no usa el DOM, así que corre en Node para las pruebas. Solo `atlas.ts` usa canvas, o `OffscreenCanvas` dentro de un worker.

| Función | Qué hace |
| --- | --- |
| `terrainPalette({ z, maxZ, season })` | Paleta del nivel |
| `buildAtlas(12, pal)` | Devuelve `{ canvas, rect(kind, mask, variant), mark(name) }`, de 192 × 492 px y en pocos ms. Se rehace al cambiar de nivel o de estación. |
| `kindOf(tile, z)` | Tipo visual de una casilla. `Tile.Open` en z = 0 es césped. |
| `tileMask(tileAt, x, y, z)` | Máscara de 4 bits (N = 1, E = 2, S = 4, O = 8). `tileAt` devuelve -1 fuera del mapa. |
| `variantOf(x, y, z)` | Variante estable por posición |
| `VARIANTS` | 4. En el agua, la variante es el cuadro de animación; en el huerto, la etapa de crecimiento. |
| `dwarfLook(seed)` | Rasgos del enano |
| `dwarfSprite(seed, activity, frame, { drafted, flip })` | Sprite de 12×12 de un enano |
| `DwarfCache.get(seed)` | Devuelve `{ canvas, rect(activity, frame, drafted) }`, una hoja de 144 × 24 por persona |
| `buildIconAtlas()` | Devuelve `{ canvas, rect(name) }` con los íconos de 9×9 (`ICON_NAMES`) |
| `moodIcon(mood)` | Ícono de ánimo según el valor |
| `ambient(dayFrac)` | Devuelve `{ color, k }`, el color para multiplicar sobre la superficie |
| `flatColor(pal, kind)` | Color plano para el zoom lejano y el minimapa |
| `UI`, `TYPE`, `CONTRAST_RULES` | Tokens de interfaz |
| `contrast(a, b)`, `simulateCVD`, `gray` | Revisión de contraste y simulación de daltonismo |

### 6. Lista para conectar el arte al dibujante (en orden)

1. **Atlas por nivel.** En `Renderer`, importar desde `../art`. Al cambiar `s.z` (o la estación), hacer `this.atlas = buildAtlas(12, terrainPalette({ z: s.z, maxZ: s.d - 1, season }))`. `T` pasa de 6 a 12.
2. **Horneado con el atlas.** Reemplazar `bakeTile`: para cada casilla que cambió, calcular `kind = kindOf(t, z)`, `mask = tileMask(at, x, y, z)` y `v = variantOf(x, y, z)`, y luego `offCtx.drawImage(atlas.canvas, r.x, r.y, 12, 12, x*12, y*12, 12, 12)`.
   - Ojo: la máscara depende de los vecinos, así que al cambiar una casilla hay que rehornear también sus 4 vecinas.
   - Así se eliminan `PALETTE`, `detailAt` y `pix`.
   - Un mapa de 128×128 ocupa 1536 × 1536 px en el lienzo horneado (unos 9 MB), aceptable. Si pesa en teléfonos viejos, hornear por trozos de 32×32.
3. **Agua animada.** Hornear el agua con la variante 0. Cada 350 ms, redibujar solo las casillas de agua visibles con `frame % VARIANTS`, o mantener cuatro capas de agua.
4. **Zoom con escala entera.** En `camera.ts`, limitar `cam.tile` a los valores donde `cam.tile * dpr` sea múltiplo de 12 al jugar (por ejemplo 12/dpr × n). Al pellizcar, ajustar el valor final al soltar, no durante el gesto.
5. **Zoom lejano.** Si `cam.tile < 10`, dibujar el lienzo de colores planos (`flatColor`) y los enanos como puntos de 3×3 del color de su sombrero con borde oscuro. Agrupar los que comparten casilla con un número.
6. **Enanos.** Reemplazar los círculos por `dwarves.get(ag[k + A_PERSON]).rect(act, frame, drafted)`, con `frame = (time / 280 | 0) & 1`. Dibujar primero la sombra de contacto (elipse negra al 45 %) y voltear según la dirección del paso si se conoce.
   - Mantener el anillo de selección. El escudo pentagonal ya no hace falta: el sprite reclutado lleva casco y escudo.
   - Llamar a `dwarves.retain(idsVivos)` cada tanto.
7. **Ícono único sobre la cabeza.** Uno de 9×9 a escala `k` (`icons.rect(name)`), elegido por prioridad: `alert` (crisis) > `drafted` > `hungry` (hambre ≥ 180) > `moodLow`/`moodBad` > `sleep` (si `act === Sleeping`). Reemplaza al punto de ánimo de color.
8. **Marcas.** Usar `atlas.mark("dig" | "stair")` en lugar de los trazos actuales. Sin zoom suficiente (casilla de menos de 12 px CSS), mantener el relleno translúcido, con los colores `UI.markDig` y `UI.markStair`.
9. **Escaleras.** Usar `icons.rect("up")` y `icons.rect("down")` en lugar de `tri()`.
10. **Profundidad en la interfaz.** Indicador vertical de nivel (z actual entre 0 y d-1) junto a los botones de subir y bajar, con el color de `flatColor(Kind.Rock)` de cada nivel.
    - Esto lo diseña o implementa quien edite `index.html` y `style.css`. Las órdenes de construcción que dejan ver el nivel de abajo se pueden dibujar más adelante con `terrainPalette({ z: z + 1 })` al 40 %.
11. **Superficie.** Si `s.z === 0`, aplicar `ambient(dayFrac)` con `globalCompositeOperation = "multiply"` después del terreno, y otra vez a un tercio de intensidad después de los enanos. `dayFrac` sale del calendario: `(tick % 1200) / 1200`.
12. **Interfaz.** Pasar los colores de `style.css` a variables CSS con los valores de `UI` y verificar el contraste con `CONTRAST_RULES`.
13. **Verificación.** Captura de Playwright en Pixel 7 y en 384 px de ancho, a zoom 24 y 36 px CSS. Hacer la prueba en gris con `art.html` y la revisión de jugabilidad (`.claude/skills/revision-jugabilidad`).

### 7. Pendiente y riesgos

- **Autotiling de 8 vecinos (47 piezas)** para esquinas interiores más limpias. No hace falta todavía.
- **Luz bajo tierra.** Antorchas y hongos luminosos, si la oscuridad llega a ser una mecánica como en RimWorld. Hoy el arte no oscurece la cueva para no castigar la lectura.
- **Más tipos de casilla** (muros construidos, puertas, muebles, objetos en el suelo). Se agregan sumando un `Kind` con su rampa en `BASE_RAMPS` y su patrón en `paintTile`.
- **Prueba con personas daltónicas reales**, porque la simulación es aproximada (método de Machado, Oliveira y Fernandes, 2009).

### 8. Entrada propuesta para `docs/decisiones.md`

> **2026-12-18 · Estilo visual (pregunta abierta 7).** Dwarf Fortress pasó de ASCII a mosaicos de 32×32 porque el ASCII depende del color y excluía a jugadores daltónicos y con dislexia. RimWorld usa sprites simples con siluetas claras. **Decisión:** pixel art de 12×12 generado por código (`src/art/`), legible primero por valor y forma. La profundidad se muestra con una paleta más fría y oscura en cada nivel. Ningún dato depende solo del color. Detalle y fuentes en `docs/experiencia/visual.md`.
