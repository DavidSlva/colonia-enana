---
name: revision-jugabilidad
description: Revisa si Colonia Enana cumple los criterios de jugabilidad en el celular (las tres pruebas del diseño, legibilidad en 384 px, respuesta al toque, ritmo de sesión, claridad de causas, primeros minutos). Úsala al cerrar cada tarea grande o fase, o cuando se pida revisar la jugabilidad.
---

# Revisión de jugabilidad

Evalúa el juego **tal como está en `main`** contra criterios medibles y deja el resultado en `docs/revisiones/`. Es una revisión, no una implementación: lo que falle se anota con una propuesta concreta y se manda al backlog (`docs/experiencia/backlog.md`).

## Cimientos

Antes de empezar, lee `docs/cimientos.md`. El informe incluye una tabla con ✅ / ❌ por cada cimiento que toque lo revisado, con una frase de evidencia. Un cimiento roto sin justificación registrada en `docs/decisiones.md` es un hallazgo P0.

## Preparación

1. `npm test` y `npm run build` deben pasar. Si fallan, ese es el primer hallazgo (bloqueante).
2. Levanta la versión de producción: `npx vite preview --port 4180` en segundo plano (guarda el PID y detenlo al final).
3. Corre `node scripts/revision-ui.mjs http://localhost:4180/ docs/revisiones/capturas/<fecha>-fase-<N>`. Mira cada captura con la herramienta Read: el juicio visual es parte de la revisión.
4. Juega de verdad con Playwright (pantalla de 384×832 con toque): una partida nueva, los primeros 10 minutos de juego (acelerados a 4x), excavar, bajar de nivel, abrir fichas y cartas. Anota cada momento de duda o fricción.

## Criterios (cada uno: ✅ cumple / ⚠️ parcial / ❌ no cumple, con evidencia)

### A. Las tres pruebas del diseño (por cada sistema nuevo de la fase)
Según `docs/diseno.md` ("La regla que mantiene esto jugable"):
1. **Cambia lo que hace algún enano.** Señala el código o la prueba que lo demuestra.
2. **Se entiende en una carta o ficha de celular.** Señala la pantalla y la captura donde se ve.
3. **Genera historias que el jugador querría contar.** Da un ejemplo concreto que haya salido en la partida de prueba.
Si un sistema no pasa las tres, va a la auditoría (skill `auditoria-eliminar-mejorar`) como candidato a simplificar o posponer.

### B. Legibilidad en pantalla chica (384 px de ancho, vertical y horizontal)
- 0 errores de página y 0 desbordes horizontales (los mide el script).
- Objetivos táctiles de al menos 44×44 px (meta: 48). El script lista los que fallan.
- Ningún texto menor a 12 px. Los textos de estado importantes deben medir al menos 14 px.
- Cada tipo de casilla, marca y estado de colono se distingue sin depender solo del color (forma, borde o ícono). Revísalo en las capturas.
- El nivel actual y la fecha siempre están a la vista.

### C. Respuesta al toque
- Cada toque produce una respuesta visible en menos de 100 ms (mide con `performance.now()` en Playwright, desde el evento hasta el cambio del DOM o del canvas).
- Las acciones destructivas (partida nueva, cancelar zonas grandes) piden confirmación o se pueden deshacer.
- Los gestos no se confunden: un dedo pinta y dos dedos mueven. Pruébalo.

### D. Ritmo de sesión (meta: sesiones de 5 a 15 minutos, interrumpibles)
- En 3 minutos se logra algo con sentido (por ejemplo, excavar la primera sala o plantar un huerto).
- La app se pausa sola al ocultarse y al llegar algo importante (crisis, muerte, evento con opciones).
- Al volver a la partida se entiende qué pasó: registro, cartas pendientes, alertas.
- No hay esperas muertas largas sin nada que decidir. Si las hay, anota cuánto duran.

### E. Claridad de causas
- Cada cambio de ánimo, muerte o crisis muestra su motivo en la ficha o la carta.
- El jugador puede responder "¿por qué pasó esto?" en dos toques o menos.

### F. Primeros minutos
- Sin leer instrucciones, se entiende qué hacer en los primeros 30 segundos.
- No se puede perder la colonia en los primeros 10 minutos por algo que el jugador no podía saber.

### G. Rendimiento percibido
- `bench.html` sigue en ✅ (pide a David que lo corra en su teléfono si hubo cambios grandes de simulación o de dibujo).
- Los fps del juego en la captura del script son estables (sin tirones visibles al mover la cámara).

### H. Lo nuevo se ve y tiene historia (cimiento 19)
Para cada descubrimiento, mejora, obra o máquina nueva de la fase (la lista sale de las fichas del agente de vista y profundidad y de `src/content/`):
1. **Se ve.** Una captura donde aparece en el mapa (objeto, herramienta en la mano, pose, lugar que cambia) o en la interfaz (un dato nuevo, la tarjeta, el Libro de inventos), reconocible en gris y sin leer un texto largo.
2. **Trae una mecánica.** Qué hace distinto algún enano o qué decisión nueva tiene el jugador. Un multiplicador que no está atado a algo visible es ❌.
3. **Reemplaza con transición.** Lo viejo que deja de usarse sigue en el mapa hasta que se cambia (no desaparece de golpe), y la ficha dice qué queda si se olvida el saber.
4. **Tiene historia y momento.** La primera vez que se usa sale la escena corta (tira con "Ver", brillo, sonido) y queda un hecho en la crónica con quién; el Libro de inventos lo muestra.
5. **No abruma.** Como mucho una escena de primera vez por día en la partida de prueba; ninguna pausa que el jugador no pidió.
Anota la tabla por cosa nueva (✅/⚠️/❌ en cada punto, con la captura). Un ❌ en 1 o 2 sin justificación registrada en `docs/decisiones.md` es P0. Si la fase no trae nada nuevo que se descubra o construya, anótalo y sigue.

## Resultado

Escribe `docs/revisiones/<AAAA-MM-DD>-fase-<N>-jugabilidad.md` (en español) con:
1. **Veredicto:** apta / apta con reparos / no apta para cerrar la fase.
2. **Tabla de criterios** con ✅/⚠️/❌, evidencia (archivo, captura o medición) y propuesta.
3. **Fricciones observadas al jugar**, en orden de gravedad.
4. **Tareas nuevas** agregadas a `docs/experiencia/backlog.md`, cada una con criterio de aceptación.

Una fase no se cierra con ❌ en A, B o F, ni con un ❌ en H.1 o H.2 sin justificación registrada. Si los hay, arréglalos o deja documentado por qué se aceptan.
