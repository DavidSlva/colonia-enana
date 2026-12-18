---
name: cierre-de-fase
description: Procedimiento obligatorio para cerrar una fase de Colonia Enana (de docs/diseno.md). Verifica las pruebas y la condición de la fase, corre en paralelo la revisión de jugabilidad y la auditoría, registra todo y publica. Úsala cuando una fase parezca terminada.
---

# Cierre de fase

Una fase de `docs/diseno.md` ("Orden de implementación por fases") solo se da por cerrada si pasa todos estos pasos.

0. **Cimientos.** Lee `docs/cimientos.md`. La fase solo se cierra si respeta cada cimiento que toca; los dos revisores del paso 3 lo comprueban.
1. **Verificación técnica**
   - `npm test` y `npm run build` en verde (aquí). Las pruebas lentas nunca corren en la máquina de los agentes: al cerrar una subfase se corren solo las partes lentas acotadas a lo que cambió, si hacen falta; al cerrar una fase completa (por ejemplo, la 6) se empuja la etiqueta `fase-N` y la batería completa corre en GitHub Actions (`pruebas-lentas.yml`). Actions informa y no bloquea la publicación; sus fallas pasan a ser tareas.
   - La prueba de determinismo (`src/core/determinism.test.ts`) en verde. Si la fase agregó estado a la simulación, ese estado debe entrar en `stateHash` y en el guardado (`src/core/save.ts`, con `SAVE_VERSION` incrementado si cambió el formato).
   - La prueba de rendimiento de la simulación en verde, sin una regresión notable frente a la fase anterior.
2. **Condición de la fase**
   - Escribe una prueba automática o una demostración reproducible (semilla y órdenes) que muestre que se cumple el *"Lista cuando"* de la fase.
2b. **Vista y profundidad (cimiento 19).** Junta las fichas de lo nuevo de la fase (cada descubrimiento, mejora, obra o máquina: vista, mecánica, reemplazo y pérdida, historia, momento, según la plantilla de "Descubrimientos que se ven" en `docs/diseno.md`), que el agente de vista y profundidad escribió antes del código. Para cada cosa nueva comprueba en el juego (captura con `scripts/revision-ui.mjs` o Playwright) que se ve en el mapa o la interfaz sin leer un texto largo, que cambia lo que hace algún enano o pide una decisión, que su primera vez tiene momento y deja hecho en la crónica, y que lo que pasa si se olvida se ve. Si falta la ficha o algo nuevo es solo un número invisible sin justificación registrada en `docs/decisiones.md`, es P0 (cimiento roto). Pasa la tabla a la revisión de jugabilidad (criterio H).
3. **Revisiones en paralelo:** lanza dos subagentes a la vez:
   - uno con la skill `revision-jugabilidad`;
   - otro con la skill `auditoria-eliminar-mejorar`.
   Pídeles explícitamente que lean `docs/cimientos.md` y anoten ✅ / ❌ por cada cimiento que toque la fase.
   Cuando terminen, arregla los ❌ bloqueantes y los P0 (un cimiento roto sin justificación registrada es P0). Si algo bloqueante no se arregla, la fase no se cierra.
4. **Registro**
   - Agrega a `docs/decisiones.md` una entrada "Fase N cerrada" con lo hecho, la condición cumplida, los enlaces a las dos revisiones y lo que quedó pendiente.
   - Actualiza `CLAUDE.md` (sección Estructura) si cambió la organización del código.
5. **Publicación**
   - Haz commit y push a `main`, y confirma que el despliegue de GitHub Pages terminó bien (`gh run list -R DavidSlva/colonia-enana -L 1`).
   - Si hubo cambios grandes de simulación o de dibujo, pide a David que corra `bench.html` en su teléfono y anota el resultado cuando llegue.
6. **Aviso:** manda un resumen corto (3 a 5 frases simples) de lo que ya se puede hacer en el juego y de lo que viene. Después pasa a la fase siguiente sin esperar respuesta.
