# Investigación: tecnología del juego (2026-12-18)

Resumen de tres investigaciones en paralelo. Las fuentes están en los enlaces.

## 1. Web/PWA en el celular

- **WebAssembly frente a JS:**
  - Wasm rinde de 1,67 veces más en Chrome a 11,7 veces más en Firefox (IMC'21, https://weihang-wang.github.io/papers/imc21.pdf).
  - En una simulación típica, esperar de 1,5 a 3 veces más; más en bucles numéricos con SIMD.
- **Hilos:**
  - Necesitan SharedArrayBuffer, que exige las cabeceras COOP/COEP. GitHub Pages no permite ponerlas (https://github.com/orgs/community/discussions/13309).
  - Hay un parche con service worker (coi-serviceworker), pero es frágil. Si hicieran falta hilos, mejor hospedar en Cloudflare Pages o Netlify.
- **Memoria en iOS:**
  - No hay un límite fijo publicado. Se reportan cierres de la pestaña cerca de 1,4 a 1,5 GB (https://bugs.webkit.org/show_bug.cgi?id=221530).
  - Presupuesto razonable: de 300 a 500 MB.
- **Segundo plano:** Chrome frena o congela las pestañas pesadas (https://developer.chrome.com/blog/freezing-on-energy-saver). Hay que guardar al salir y pausar.
- **Dibujo:**
  - WebGPU viene activado en Safari de iOS 26. En Chrome Android requiere Android 12+ y GPU Qualcomm o ARM.
  - WebGL2 funciona en todos los equipos. PixiJS v8 con @pixi/tilemap dibuja cada trozo de mapa en una sola llamada.
- **Almacenamiento:**
  - Safari borra los datos de un sitio tras 7 días sin uso. Las apps instaladas en la pantalla de inicio están exentas, aunque hay reportes de borrados.
  - Por eso conviene usar `persist()` y exportar las partidas.
- **Tiendas:**
  - Play Store: TWA con Bubblewrap.
  - App Store: Capacitor, con riesgo de rechazo por la guía 4.2.
- **Juegos que lo hacen hoy:** OpenTTD y Warzone 2100 corren en Wasm. Vampire Survivors dejó JS y pasó a Unity por rendimiento.

## 2. Alternativas nativas

| Opción | Compilar en la nube | Probar en el teléfono | Ver un cambio | Trabajo con agentes |
|---|---|---|---|---|
| PWA en TS | Trivial | Navegador en Android e iOS | 1–3 min | Excelente |
| Godot 4 (GDScript) | Sí (godot-ci) | APK en Android. iOS requiere Mac, cuenta de Apple y TestFlight | 5–10 min | Bueno |
| Godot 4 (C#) | Solo Android | No exporta a web | 8–12 min | Muy bueno |
| Unity | GameCI, licencia complicada | APK o TestFlight | 10–25 min | Débil |
| Kotlin, Flutter | Fácil | Kotlin solo Android. Flutter en iOS requiere Mac | 3–8 min | Excelente |
| Rust (Bevy) | Lento | APK o Wasm | 10+ min | Regular |

- Godot tiene un editor oficial para Android que compila APK en el propio teléfono. Sirve como respaldo sin PC, pero solo para quien tiene Android.
- Fuentes:
  - Godot, exportar a Android: https://docs.godotengine.org/en/4.8/tutorials/export/exporting_for_android.html
  - Godot, exportar a web: https://docs.godotengine.org/en/stable//tutorials/export/exporting_for_web.html
  - Godot, exportar a iOS: https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_ios.html

## 3. Dwarf Fortress, RimWorld y juegos de colonias en celular

- **Dwarf Fortress:**
  - Más del 60% del tiempo se va en los turnos de las unidades, y la línea de visión crece con el cuadrado del número de unidades (https://dwarffortresswiki.org/index.php/Lag).
  - Los multihilos de la v50 dieron poca mejora.
  - Los jugadores reducen la lentitud limitando la población, destruyendo objetos y apagando la temperatura.
- **RimWorld:**
  - Simula 60 ticks por segundo, con tareas "raras" cada 250 ticks y "largas" cada 2000 (https://rimworldwiki.com/wiki/Tick).
  - La 1.6 hizo los caminos multihilo, menos ticks fuera de cámara, y ganó de 20 a 30% más de ticks por segundo.
  - La 1.7 migró a un motor propio y Ludeon afirma que rinde de 2 a 4 veces más (https://rimworldwiki.com/wiki/Version_1.7).
- **Juegos de colonias en celular:**
  - Ember Outpost y Prison Architect: Mobile achicaron el mapa y la población. Su problema principal fue la interfaz táctil (https://148apps.com/reviews/prison-architect-mobile-review).
- **Recomendaciones** (adoptadas en `docs/decisiones.md`):
  - Tick fijo bajo y sistemas escalonados.
  - Arreglos planos, y objetos como pilas.
  - Conectividad para descartar rutas imposibles, y caminos jerárquicos (HPA*, https://webdocs.cs.ualberta.ca/~mmueller/ps/hpastar.pdf) con campos de flujo.
  - Trozos dormidos y percepción con radio limitado.
  - Simulación determinista.
  - Interfaz táctil pensada desde el inicio.
