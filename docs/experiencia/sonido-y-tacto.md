# Sonido y tacto: audio, vibración y "sensación" de juego

Fecha: 2026-12-18. Responsable: equipo de diseño (audio y sensación de juego).

Código: `src/audio/` (motor, efectos, ambiente, música), `src/feel/` (vibración, interpolaciones, partículas, eventos, lector de instantáneas). Vista previa: `sound.html` (en el sitio publicado, `/colonia-enana/sound.html`).

Todo el sonido se **sintetiza en el teléfono** con Web Audio. No hay archivos de audio. Las recetas y la música son originales: de los otros juegos se toma solo la idea de cómo se usa el sonido.

## 1. Investigación

### RimWorld

- Su música es de Alistair Lindsay: un "western espacial" de guitarras y cuerdas ([Steam, banda sonora](https://store.steampowered.com/app/990430/RimWorld_Soundtrack); [blog de Ludeon](https://ludeon.com/blog/2015/10/rimworld-original-soundtrack-by-alistair-lindsay-released/)).
- Según el historial de la wiki, desde la versión 0.4 hay música de tensión durante el combate. En la 1.5 llegó un sistema que cambia de canción según el estado del juego ([wiki, Soundtrack](https://rimworldwiki.com/wiki/Soundtrack)).
- La música no suena todo el tiempo. Las piezas se separan con silencio y el ambiente (viento, lluvia, máquinas) llena el resto. Esto lo recordamos de jugarlo, no lo verificamos en una fuente.
- Los eventos llegan como "cartas" con sonidos distintos según su gravedad. Los jugadores eligen en las opciones qué amenazas pausan el juego, y hay mods para cambiar el sonido de alerta ([Steam Workshop, "Red Alert!"](https://steamcommunity.com/sharedfiles/filedetails/?id=2425530959)).
- **Lo que funciona:** el oído distingue al instante una carta buena de una amenaza grande, sin mirar la pantalla.
- **Lo que frustra:** la alerta grande se repite y cansa. Por eso existen mods para bajarla o cambiarla.

### Dwarf Fortress (edición de Steam)

- La música es de Dabu (Omar Dabbous) y Simon Swerwer, con canciones en idioma enano ([PCGamesN](https://www.pcgamesn.com/dwarf-fortress/soundtrack); [Bandcamp](https://dabuaudio.bandcamp.com/album/dwarf-fortress-official-steam-soundtrack)).
- La tienda describe un **sistema de música dinámico** que da una experiencia sonora distinta en cada partida ([Steam](https://store.steampowered.com/app/2232370/Dwarf_Fortress_Soundtrack_Fortress)).
- **Lección:** la variedad y el estado de la fortaleza importan más que una pista épica. En sesiones de horas, la música repetida es lo primero que la gente silencia.

### Vibración en el celular

- **Android:** `navigator.vibrate` funciona en Chrome y Firefox.
- **iPhone (Safari):** la API no existe. Caniuse y el informe del W3C la marcan sin soporte, y WebKit tiene una posición negativa ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate); [W3C](https://w3c.github.io/vibration/reports/implementation.html); [Bugzilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1653318)).
- **El truco de iPhone:** desde iOS 18, tocar un `<input type="checkbox" switch>` produce el "tic" del sistema. Solo funciona dentro de un gesto del jugador ([WebHaptics](https://www.mintlify.com/lochie/web-haptics/advanced/browser-support); [Ionic #29942](https://github.com/ionic-team/ionic-framework/issues/29942)).
- **Guías de Apple y Android:** usar la vibración con moderación, darle a cada patrón un significado fijo y preferir efectos cortos y nítidos a zumbidos largos ([Apple HIG, Playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics); [Android, principios de diseño háptico](https://developer.android.com/develop/ui/views/haptics/haptics-principles)).

### Web Audio en el celular

- **Desbloqueo:** el AudioContext solo arranca dentro de un gesto del jugador. En iOS, `touchstart` no cuenta como gesto; `touchend`, `pointerup` y `click` sí ([foro de Apple](https://developer.apple.com/forums/thread/23499); [unmute-ios-audio](https://www.github.com/feross/unmute-ios-audio)).
- **Interruptor de silencio del iPhone:** desde Safari 16.4, `navigator.audioSession.type` elige el comportamiento.
  - `"playback"` ignora el interruptor.
  - `"ambient"` lo respeta y se mezcla con otra música que esté sonando ([WebKit #261554](https://bugs.webkit.org/show_bug.cgi?id=261554); [unmute](https://github.com/swevans/unmute)).
- **Interrupciones:** tras una llamada o al bloquear la pantalla, el contexto puede quedar `interrupted`. Hay que reanudarlo al volver a la página ([WebKit #237878](https://bugs.webkit.org/show_bug.cgi?id=237878)).
- **Batería:** un AudioContext en marcha mantiene despierto el hardware de audio. Conviene suspenderlo con la página oculta y no programar notas si el volumen está en cero.
- **Programar notas:** para que el ritmo sea preciso sin gastar CPU, se usa un temporizador lento que programa con margen sobre el reloj del audio. Es el patrón de "A Tale of Two Clocks" ([web.dev](https://web.dev/articles/audio-scheduling)).

### Audio procedural

- sfxr/jsfxr y ZzFX muestran que se pueden generar efectos de juego completos con osciladores, ruido y envolventes, en pocos bytes y sin archivos ([jsfxr](https://www.Github.com/chr15m/jsfxr); [ZzFX](https://npmjs.com/package/zzfx)).
- El libro de Web Audio de O'Reilly recomienda *Designing Sound* de Andy Farnell para el diseño de sonido sintético ([O'Reilly, cap. 6](https://www.oreilly.com/library/view/web-audio-api/9781449332679/ch06.html)).
- Nosotros escribimos recetas propias (unas 15 líneas cada una) en vez de depender de una librería, para controlar el timbre, el eco de cueva y la posición en el mapa.

### "Juice": efectos que dan sensación

- La charla "Juice it or lose it" (Jonasson y Purho, 2012) mostró cómo partículas, sacudidas, estiramientos y sonido cambian la sensación de un mismo juego ([Wikipedia, Game feel](https://Www.wikipedia.org/wiki/Game_feel)).
- **Advertencias de las guías:**
  - Sacudidas cortas (50 a 300 ms) que se apagan con suavidad ([guía de pygame](https://slicker.me/python/game_feel_pygame.htm)).
  - El efecto debe reforzar la mecánica central, no taparla ([Game Developer](https://gamedeveloper.com/design/6-mistakes-that-ll-drain-the-juice-out-of-your-game)).
- La sacudida "por trauma" (trauma que decae y amplitud igual a trauma²) es de la charla GDC 2016 de Squirrel Eiserloh, "Math for Game Programmers: Juicing Your Cameras With Math".
- **En un juego de gestión** la mirada está en la información: el efecto confirma y orienta, no celebra cada clic.

### Accesibilidad

- `prefers-reduced-motion` refleja el ajuste del sistema. Panear, hacer zoom y sacudir son disparadores vestibulares ([web.dev, movimiento](https://web.dev/learn/accessibility/motion); [MDN](https://developer.mozilla.org/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)).
- Las Game Accessibility Guidelines piden subtítulos para los sonidos importantes y no depender solo del audio para avisar algo ([gameaccessibilityguidelines.com](https://gameaccessibilityguidelines.com/)).

## 2. Decisiones

### Qué hacemos distinto en el celular

1. **Sesión de audio "ambient" en iPhone.**
   - Respetamos el interruptor de silencio, y el juego se mezcla con el pódcast o la música del jugador.
   - Un juego de colonias se juega en el transporte o en el sillón con otra cosa sonando: el juego no debe pisar el audio del jugador.
   - Por eso los avisos importantes también tienen subtítulos y vibración.
2. **Silencio entre piezas.**
   - Música generativa en piezas de 1 a 2 minutos, separadas por 20 a 60 s de silencio en los que suena el ambiente.
   - Con tensión alta el silencio baja a unos 3 s.
   - Resuelve la fatiga de las sesiones largas que se ve en los dos juegos, y gasta menos batería.
3. **Música que sigue a la colonia con dos números:** `valence` (-1..1) y `tension` (0..1).
   - `valence` elige el modo, del más brillante al más oscuro: lidio, jónico, mixolidio, dórico, eólico y frigio.
   - `tension` sube el tempo (54 a 88 pulsos por minuto) y la densidad de notas, agrega un pulso grave y quita silencio.
   - Con calma, la melodía usa la pentatónica del modo (sin semitonos, nunca suena "mal").
   - Los cambios se aplican compás a compás, sin cortes.
   - Una crisis (salto de tensión mayor a 0,3) corta el silencio y empieza a tocar en unos 2 s.
4. **Ambiente por profundidad** (capas continuas que se mezclan según el nivel z visible):

| Capa | Superficie (z=0) | Poco profundo (z 1–3) | Profundo (z ≥ 4) |
|---|---|---|---|
| Viento | fuerte, con ráfagas (algo más de noche) | lejano, por el pozo | — |
| Pájaros | de día, cada ~6 s | — | — |
| Goteo con eco | — | ~0,8 gotas/s | va bajando hasta 0,45 |
| Retumbo grave | — | suave | presente |
| "Entrañas" (zumbido que bate a 0,6 Hz) | — | desde z 3 | pleno en z 7 |
| Crujido de roca | — | — | raro (~1 cada 25 s) |
| Eco de cueva en todos los efectos | 0 | 0,5–0,75 | hasta 1 |

   - El cambio de nivel es la acción más frecuente del jugador. El ambiente le dice dónde está sin leer el número de nivel.

5. **Efectos con posición en el mapa:**
   - Lo que pasa fuera de la vista suena más bajo, amortiguado (filtro pasa bajos) y paneado a izquierda o derecha.
   - Lo de otro nivel suena "a través de la roca": un 40 % del volumen y amortiguado.
   - Lo que queda muy lejos (volumen menor al 6 %) no se sintetiza.
   - Los avisos importantes (muerte, crisis, carta, mineral, nivel) son **globales**: se oyen siempre.
6. **Vibración con significado fijo y escasa:**
   - Ocho patrones, ninguno de más de unos 0,4 s.
   - Nunca por eventos repetitivos: los golpes de pico no vibran.
   - En iPhone solo hay "tic" en los toques de interfaz (iOS 18 o más nuevo). El resto queda en sonido, imagen y subtítulos.
7. **"Juice" sutil:**
   - Lo frecuente lleva partículas mínimas (3 por golpe), sin texto ni vibración.
   - Lo raro lleva anillo, texto que sube y vibración.
   - La sacudida de cámara queda reservada a la crisis (0,25 de trauma) y la muerte (0,35), con un máximo de 6 px.
   - El tinte de pantalla es una viñeta en los bordes, para no tapar el mapa.

### Paleta de sonidos

| Familia | Timbre | Duración | Por qué |
|---|---|---|---|
| Interfaz (toque, herramienta, pausa, velocidad) | madera suave (triangular), muy corto | 40–150 ms | Se oye cientos de veces: no debe cansar. Las herramientas suenan como dos notas que suben, y la pausa como un barrido que baja |
| Marcar excavación | tiza sobre piedra (ruido agudo filtrado) | 60 ms | Confirma cada casilla al arrastrar; enfriamiento de 45 ms y tono variado |
| Golpe de pico | roca: clic + cuerpo + "tin"; tierra: golpe sordo; mineral: golpe + campanita; hongos: blando y húmedo | 70–350 ms | El material se distingue de oído; ±2 semitonos al azar para que no suene a metralleta |
| Casilla excavada | grava que cae + retumbo | 0,45 s | Cierre del trabajo |
| Mineral | arpegio pentatónico de campanas | 1,2 s | Recompensa rara: el sonido más "brillante" |
| Sube de nivel | 5 notas que suben + campana | 1,4 s | Alegría breve |
| Necesidad | dos tonos que bajan (tercera menor) | 0,6 s | Avisa sin alarmar; enfriamiento de 2,5 s |
| Crisis | tritono grave que late | 1,6 s | Tensión clara sin ser estridente |
| Muerte | una campanada grave e inarmónica | 3,5 s | Única, solemne y reconocible |
| Carta | pergamino + campanilla (neutra); dos campanas (buena); cuerno grave disonante (mala) | 0,8–1,6 s | El tono se reconoce antes de leer, como en RimWorld |
| Día, noche y estación | campanas suaves; la estación lleva un motivo de 5 notas | 1–2 s | Marca el paso del tiempo |
| Reclutar | tambor doble | 0,4 s | Llamado a las armas |
| Llegada | cuerno lejano | 1,4 s | Alguien llega |

### Volumen y ajustes (`src/feel/settings.ts`, en localStorage con la clave `colonia-enana:sonido-tacto`)

- **Silencio** total, más los volúmenes **general, música, efectos y ambiente** de 0 a 1. Se aplican en curva cuadrática, para que el deslizador se sienta lineal.
- **Valores iniciales:**
  - General: 0,8.
  - Música: 0,5. Va más baja que los efectos porque estos llevan información.
  - Efectos: 0,8.
  - Ambiente: 0,6.
- **Vibración:** sí o no (sí por defecto).
- **Movimiento:** "según el sistema" (por defecto), "reducido" o "completo".
- **Subtítulos:**
  - "Si no hay sonido" (por defecto): se muestran cuando está en silencio o con volumen en cero.
  - "Siempre".
  - "Nunca".
- Con volumen en cero, la música y el ambiente **no programan notas ni gotas** (ahorro de batería). Los bucles de ruido del ambiente siguen corriendo en silencio; el contexto entero se suspende con la página oculta.

### Reglas visuales (`src/feel/fx.ts`, `src/feel/tween.ts`)

| Qué | Cuánto dura | Curva | Con movimiento reducido |
|---|---|---|---|
| Partículas (polvo, astillas, chispas, esporas, hojas, humo) | 0,35–1,6 s | arrastre exponencial + gravedad propia | no se dibujan |
| Texto que sube ("¡Mineral!", "Minería 6", "+3 comida") | 1,3 s | sube con outCubic, aparece con outBack, se apaga en el último 30 % | no sube: aparece y se apaga |
| Anillo sobre una casilla | 0,35–1,8 s | radio con outCubic, opacidad lineal | anillo quieto que se apaga |
| Viñeta de pantalla (crisis roja, muerte negra) | 0,9–2,2 s | pulso (sube y baja) | a la mitad de intensidad |
| Sacudida | decae a 1,6 de trauma por segundo | suma de senos (sin saltos) | desactivada |

- **Topes:** 192 partículas, 12 textos y 16 anillos a la vez. Lo que sobra se descarta.
- Las partículas viven en arreglos planos, sin crear objetos por cuadro.

### Accesibilidad

- Los sonidos importantes tienen subtítulo: mineral, nivel, necesidad, crisis, fin de crisis, muerte, llegada, carta, estación y órdenes imposibles.
- Ningún aviso depende de un solo sentido: cada aviso importante tiene al menos sonido + imagen, o imagen + texto.
- Se respeta `prefers-reduced-motion`, y además hay un ajuste propio.

## 3. Tabla evento → respuesta

`feedback.emit(tipo, datos)` en `src/feel/feedback.ts`. "Global" = se oye aunque ocurra fuera de la vista.

| Evento | Datos | Sonido | Vibración | Visual | Subtítulo |
|---|---|---|---|---|---|
| `ui.tap` | — | tap | tap (8 ms) | — | — |
| `ui.back` | — | back | tap | — | — |
| `ui.tool` | tool? | tool | select (14 ms) | — | — |
| `ui.toggle` | on? | toggle | tap | — | — |
| `ui.denied` | reason?, x,y,z? | denied | denied | anillo rojo | sí |
| `ui.pause` | paused | pause / resume | select | — | — |
| `ui.speed` | speed | speed | tap | — | — |
| `ui.depth` | z, from? | depth (más agudo al subir) + cambia el ambiente | select | — | — |
| `designate` | x,y,z?, count? | designate | tap | anillo ámbar | — |
| `designate.cancel` | x,y,z? | designate_cancel | tap | — | — |
| `dig` | material, x,y,z | dig_rock / dig_soil / dig_ore / dig_fungus (con posición) | — | 3 partículas del material | — |
| `dig.done` | material, x,y,z | dig_done (con posición) | — | polvo + partículas del material | — |
| `ore.found` | x,y,z? | ore_found (global) | good | chispas + anillo dorado + "¡Mineral!" | sí |
| `farm.planted` | x,y,z | farm_planted | — | hojas | — |
| `harvest` | x,y,z, amount? | harvest | — | hojas + "+N comida" | — |
| `build.done` | x,y,z | build_done | confirm | polvo + anillo | — |
| `stock` | label, delta, x,y,z? | — | — | "+1 piedra" / "-2 comida" | — |
| `levelup` | name?, skill?, level?, x,y,z? | level_up | good | chispas + "Minería 6" | sí |
| `need.warning` | name?, need?, x,y,z? | need_warning | warning | anillo naranja | sí |
| `crisis` | name?, kind?, x,y,z? | crisis | alarm | viñeta roja + anillo + sacudida 0,25 | sí |
| `crisis.end` | name? | crisis_end | — | — | sí |
| `death` | name?, cause?, x,y,z? | death | death (260 ms) | viñeta negra + humo + anillo + sacudida 0,35 | sí |
| `draft` / `undraft` | name?, x,y,z? | draft / undraft | confirm / tap | anillo rojo (draft) | — |
| `arrival` | name?, x,y,z? | arrival | confirm | anillo azul | sí |
| `card` | tone (good/bad/neutral), title? | card_good / card_bad / card | confirm | — | sí (título) |
| `day` / `dusk` | day | dawn / dusk | — | — | — |
| `season` | season, name? | season | confirm | — | sí |
| `hunt.kill` | name?, species?, meat?, x,y,z? | hunt_kill (golpe sordo + dos notas que suben) | confirm | polvo + "+N comida" | sí |
| `injury` | name?, by?, grave?, x,y,z? | injury (zarpazo + tono grave, global) | warning | anillo rojo + sacudida 0,15 | sí |
| `hearth.lit` | x,y,z | fire_lit (soplo y chasquidos) | — | chispas + anillo naranja | — |
| `hearth.out` | x,y,z | fire_out (siseo) | — | humo | sí |
| `colony` | avgMood, alive, inBreak, hungry, drafted, recentDeath, food | — (cambia el ánimo de la música) | — | — | — |

Los patrones de vibración, en ms (vibrar, pausa, vibrar...):

| Patrón | ms |
|---|---|
| tap | 8 |
| select | 14 |
| confirm | 10·40·18 |
| denied | 30·40·30 |
| good | 12·50·12·50·24 |
| warning | 40·80·40 |
| alarm | 70·60·70·60·140 |
| death | 260 |

Hay un mínimo de 60 ms entre dos vibraciones.

## 4. Lista de integración (para `src/main.ts` y el worker)

1. **Al cargar:** `import { feedback, SnapshotWatcher } from "./feel";` y luego `feedback.start();`.
   - Instala el desbloqueo en el primer gesto y, al desbloquear, arranca el ambiente y la música.
2. **Botones:** en cada botón de la interfaz, `feedback.emit("ui.tap", {})`. Usar `ui.tool`, `ui.pause`, `ui.speed`, `ui.back` y `ui.toggle` donde corresponda.
   - Si la orden falla al instante: `ui.denied`.
3. **Pintar una zona:** `feedback.emit("designate", { x, y, z })` por cada casilla nueva al arrastrar. El sonido ya tiene enfriamiento.
   - Al borrar marcas: `designate.cancel`.
4. **Instantáneas:**
   - Crear `const watch = new SnapshotWatcher((t, p) => feedback.emit(t, p));`.
   - En `worker.onmessage`, con cada `snapshot`, llamar `watch.update(m)` antes de dibujar.
   - Esto deduce, sin tocar la simulación: excavación por material, golpes de pico, mineral, huertos, nivel, crisis, muerte, hambre, cartas, día, noche, estación, cambio de nivel y el ánimo de la música.
5. **Cámara:** cuando cambie, `feedback.setView({ x: centroX, y: centroY, z: viewZ, halfW, halfH })`, en casillas.
6. **Bucle de dibujo:**
   - `feedback.update(dt)`.
   - Después del mapa, `feedback.fx.drawCanvas2D(ctx, viewZ, (x, y) => tileToScreen(cam, x, y), tilePx)`.
   - Sumar `feedback.shake.x/y` (en píxeles CSS) al desplazamiento de la cámara.
   - Mientras `feedback.fx.busy` sea verdadero, hay que seguir redibujando.
7. **Subtítulos:** `feedback.onCaption((texto) => ...)` para mostrarlos en una franja (la `sound.html` muestra un ejemplo).
8. **Ajustes:**
   - Pantalla de opciones con `settings.set({...})` de `src/feel/settings.ts`.
   - Mínimo: un botón de silencio visible en la barra, y deslizadores de música y efectos.
9. **Mejor que deducir (pendiente en el núcleo):** que el worker mande `events: {type, ...}[]` en la instantánea, emitidos donde ocurren.
   - `completeJob`: excavación y mineral con posición exacta, también en otros niveles.
   - Subida de nivel con persona y oficio.
   - Inicio y fin de crisis.
   - Muerte con causa.
   - Con eso `SnapshotWatcher` queda solo como respaldo.
10. **Batería:** el motor ya suspende el audio con la página oculta. Si la partida se pausa por mucho tiempo, se puede llamar `feedback.music.stop()` y volver a `start()` al seguir.

## 5. Para `docs/decisiones.md` (entrada propuesta)

**2026-12-18 · Sonido, vibración y sensación de juego**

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
