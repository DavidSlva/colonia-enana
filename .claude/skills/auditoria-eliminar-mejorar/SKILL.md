---
name: auditoria-eliminar-mejorar
description: Audita Colonia Enana (sistemas, interfaz, código, contenido y documentos) y lista qué conviene eliminar, mejorar o reemplazar, con motivo, prioridad y esfuerzo. Úsala al cerrar cada fase o cuando algo parezca sobrar, estorbar o estar mal resuelto.
---

# Auditoría: eliminar, mejorar o reemplazar

El objetivo es que el juego **no acumule** sistemas, pantallas ni código que no se ganan su lugar. Cada hallazgo tiene una de cuatro decisiones:

| Decisión | Cuándo |
|---|---|
| **Eliminar** | No pasa las tres pruebas del diseño, nadie lo usa, duplica otra cosa o es código muerto |
| **Reemplazar** | Cumple un propósito real, pero la solución es mala (confusa en el celular, lenta, frágil) y existe una mejor |
| **Mejorar** | La idea es buena y le faltan ajustes concretos |
| **Mantener** | Revisado y bien. Lista solo lo que estaba en duda |

## Cimientos

Antes de empezar, lee `docs/cimientos.md`. El informe incluye una tabla con ✅ / ❌ por cada cimiento que toque lo revisado, con una frase de evidencia. Un cimiento roto sin justificación registrada en `docs/decisiones.md` es un hallazgo P0.

## Qué revisar (en paralelo con subagentes cuando convenga)

1. **Sistemas de juego** (`src/core/systems`, `src/core/people` y los que vengan): aplica las tres pruebas de `docs/diseno.md`. Mide su costo con la prueba de rendimiento (`src/core/systems/perf.test.ts` o la página `bench.html`). Un sistema caro que pasa las pruebas a medias se simplifica.
2. **Interfaz** (`src/client`, `index.html`, `src/style.css`): botones o pantallas que nadie necesita, información duplicada, pasos de más para acciones frecuentes, textos largos para un teléfono. Usa las capturas de la última revisión de jugabilidad (`docs/revisiones/`).
3. **Código:** exportaciones sin uso (`npx tsc --noEmit` más búsqueda de referencias con Grep), archivos huérfanos, adaptadores provisionales (busca `PROVISIONAL`, `TODO`, `ADAPTADOR`), objetos creados en bucles calientes, `Math.random` en `src/core`, duplicación entre módulos.
4. **Contenido** (`src/content` y cartas de evento): eventos que no tienen causa en el mundo, textos que no caben en una carta, plantillas repetidas.
5. **Documentos:** decisiones superadas que siguen sin marcar en `docs/decisiones.md`, contradicciones entre `docs/diseno.md` y `docs/decisiones.md` (manda la decisión más reciente), un `CLAUDE.md` desactualizado.
6. **Comparación con referentes:** cuando una decisión sea dudosa, aplica la regla de `CLAUDE.md`: investiga cómo lo hacen Dwarf Fortress y RimWorld y decide cómo hacerlo mejor en el celular.

## Prioridad y esfuerzo

- **P0:** rompe la partida, pierde datos o bloquea el cierre de fase.
- **P1:** daña la jugabilidad o el rendimiento de forma visible.
- **P2:** molesta o complica el mantenimiento.
- **P3:** pulido.
- **Esfuerzo:** S (menos de 1 hora), M (unas horas) o L (un día o más).

## Resultado

Escribe `docs/revisiones/<AAAA-MM-DD>-fase-<N>-auditoria.md` (en español) con una tabla:

| # | Qué | Decisión | Motivo (con evidencia) | Prioridad | Esfuerzo | Propuesta concreta |
|---|---|---|---|---|---|---|

Después:
- **Haz tú mismo** los arreglos P0 y los "eliminar" de esfuerzo S que sean seguros (pruebas en verde), en commits separados.
- Pasa el resto a `docs/experiencia/backlog.md`, con criterio de aceptación.
- Si una eliminación o un reemplazo cambia una decisión registrada, agrega la nueva decisión a `docs/decisiones.md`.
