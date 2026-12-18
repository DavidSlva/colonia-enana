# Revisión de jugabilidad · Fase 3 "Era de la Piedra Viva completa"

- **Fecha:** 2026-12-18
- **Versión revisada:** commit `07d4795`, exportado a un worktree aparte, construido y servido con `npx vite preview --port 4197`. Los cambios sin commit del árbol de trabajo **no** entran en esta revisión.
- **Condición de cierre (`docs/diseno.md`, fase 3):** "una colonia puede vivir 100 años con historias propias, o morir por causas que se entienden".
- **Cómo se probó:**
  - `npm test` (296 pruebas en 31 archivos) y `npm run build` pasan.
  - `scripts/revision-ui.mjs` en 384×832 y 832×384.
  - Partidas con Playwright y toque real (eventos táctiles por CDP) en **Pixel 7** y en **384×832**: los primeros 10 minutos a 4×, huerto, escalera, sala, ⏩, ficha, lista, cartas y "¿Por qué?".
  - **Partidas armadas sin pantalla** con `src/core/testing/estrategia.ts`: 5 semillas × 100 años (3, 11, 42, 777 y 2026), 2 semillas sin órdenes (3 y 42) y 1 semilla con 6 años. Con ellas se guardaron partidas (`saveSim`) en el año 1 (día 44 y víspera de la hambruna), el año 30 y el año 60, y se **importaron en el navegador** para jugar el invierno, nacimientos, relatos, espíritus, caza, hoguera y ⏩ en años avanzados.
  - Los scripts de apoyo (`_rev_siglo.ts` y `_rev_save.ts`) vivieron solo en el worktree temporal, que se borró al terminar.
- **Capturas y notas:** `docs/revisiones/capturas/2026-12-18-fase-3/`. Los archivos `notas-*.txt` tienen las mediciones y los textos de cada partida.

## 1. Veredicto

**No apta para cerrar la fase hasta arreglar 2 P0 chicos.** Después de eso, queda **apta con reparos**.

Lo que funciona: la interfaz nueva se lee bien en 384 px (0 textos chicos, 0 objetivos chicos, 0 desbordes y 0 errores, también en Tradición, Espíritus, Crónica, Almacén y la ficha con Familia y Relatos). Todo responde en menos de 100 ms. Las 5 semillas llegan a 100 años con 28 a 84 enanos y hasta la 5.ª generación. Cada semilla tiene sus propios espíritus, mitos, relatos y nombres. Sin órdenes, la colonia muere de hambre en el primer invierno, con aviso 24 días antes, una pausa "Casi sin comida" 3 días antes y una carta por cada muerte.

Lo que falla es la **calidad de las historias a lo largo de los años**. Dos errores repiten lo mismo decenas de veces y llenan la crónica y la tradición:

- **P0-1, el arrebato sin salida.** "La cara de X" y "Un fuego en las manos" salen con 3 de mineral, pero la opción "Darle el mineral" pide 6. Con 3 a 5 de mineral, la única respuesta posible es "No hay mineral para eso", que termina en crisis. El mismo enano pierde "la obra de su vida" **entre 38 y 82 veces por siglo** (Tilda Pedernal, semilla 777: 82 veces, unas 2 por año desde el año 57).
- **P0-2, los sueños inundan la tradición.** Los mitos de "Un sueño con dueño" no pasan por el tope de relatos repetidos. Al año 100, "Lo que soñó Nardo Guijarro" ocupa **22 de los 40** relatos de la semilla 3, y "Lo que soñó Gaspar Roblehondo" ocupa 27 de 40 en la semilla 42. El commit dice "relatos sin repetir", pero esto no se cumple.

El problema de fondo, que no bloquea, es que **en 100 años solo se muere de vejez**. Los 1170 derrumbes (unos 2,3 por año en cada semilla), las fieras y el frío nunca matan. Además, la comida se acumula sin límite: 74 000 en el año 60. Con un huerto, el invierno deja de importar después del primer año. "Morir por causas que se entienden" se cumple solo para el hambre y la vejez.

## 2. Tabla de criterios

### A. Las tres pruebas del diseño, por sistema nuevo de la fase

Las columnas son: (1) cambia lo que hace algún enano, (2) se entiende en una carta o ficha del celular, (3) genera historias que el jugador querría contar.

| Sistema | (1) | (2) | (3) | Evidencia y comentario |
| --- | --- | --- | --- | --- |
| Nacimientos, niños y generaciones | ✅ | ✅ | ✅ | Los niños siguen a quien los cuida y no minan (`life.test.ts`). La ficha muestra "8 años · Niña" y la pestaña Familia tiene los padres como enlaces (`p7a30-34-ficha-nino.png`, `p7a30-35-ficha-nino-familia.png`; tocar a la madre abre su ficha en 1 toque). Carta: "Albra Raíz, hija de Ruda Raíz y Gundo Vetaoscura, nació el día 3 de verano. Tiene el carácter cortés de su padre" (semilla 2026, año 2). Hay 5 generaciones en las semillas 11 y 2026. |
| Muertes (vejez y hambre) | ✅ | ⚠️ | ✅ | Hay carta con "¿Por qué?" y la lista dice "Murió de hambre, día 11 de invierno" (`p7-26-hambre-23.png`, `p7-29-lista-muertos.png`). **Pero** al enterrarlo, el muerto desaparece de la lista, la Crónica no registra muertes (sí nacimientos) y el padre muerto en Familia no se puede tocar ("Ivar Hondo †", `v60-54-ficha-Familia.png`). Con más de 40 vivos, la vejez no tiene carta (`CARD_POP_LIMIT`). Ver E. |
| Fauna y caza | ✅ | ✅ | ⚠️ | La tarjeta del corzuelo es clara: qué da, "Cazar este corzuelo" y la regla para todos (`v-inv-61-animal.png`, `v-inv-62-animal-marcado.png`). Hay historias: "Wenda Raíz cazó un garrón", "Un garrón hirió a Halvar Cardo". Las fieras **nunca matan** (`kill` solo se llama con "hambre" y "vejez"). |
| Fuego y hoguera | ✅ | ✅ | ✅ | Menú Construir con su costo (`v-inv-63-menu-construir.png`). Si se toca una casilla inválida, el aviso es claro: "La hoguera va sobre suelo libre, sin marcas". "Cuentos junto al fuego" sale en todas las semillas. Hoguera apagada por falta de combustible en las partidas largas (ya está en AUD3-02). |
| Piedra tallada y herramientas | ✅ | ✅ | ⚠️ | El Almacén dice "0 guardadas, 16 en uso: excavar y cazar rinde más". "Una figura en la piedra" sale **255 a 500 veces por siglo**. |
| Tradición oral (relatos) | ✅ | ✅ | ❌ | (1) "Miedo de segunda mano": Petra Guijarro no entra a la galería por un relato de derrumbe. (2) La pantalla Tradición se lee bien (`v60-50-tradicion-detalle.png`). (3) **Se degrada:** la lista queda llena de copias del mismo sueño (P0-2). En el año 30 de la semilla 11, la ficha de una niña muestra 8 veces "Lo que soñó Tórvalo Cobrizo" (`notas-p7a30-partida-larga.txt`). |
| Espíritus | ✅ | ✅ | ✅ | Las ofrendas cuestan comida y "Risas que no caen bien" enfrenta a devotos y escépticos. Pantalla clara (`v60-51-espiritus.png`). Cada semilla tiene su panteón: Krubil "la Espalda de las Raíces" (11), Maska "la Paciente de las Sombras Tibias" (2026), Geverdaul "el Atizador del Hogar" (777). |
| Arrebato creador | ✅ | ⚠️ | ❌ | La carta "La cara de Daugtre" ofrece **una sola opción**, "No hay mineral para eso", y 1 o 2 días después llega la crisis. Se repite unas 2 veces por año con la misma persona (P0-1). La crónica del año 60 está llena de "★ X perdió la obra de su vida" (`v60-52-cronica.png`). |
| Invierno y economía de estaciones | ✅ | ✅ | ⚠️ | El HUD muestra "❄0/5" y "❄1/8" en rojo, y el Almacén da la cuenta entera (`p7-21-hud-invierno.png`, `p7-22-almacen.png`). La carta "Se acerca el invierno" llega 25 días antes y dice qué hacer. Después del año 1 la comida no se gasta: 883 en el día 44, 28 986 en el año 30 y 74 800 en el año 60, así que el invierno ya no genera historias (ya está en AUD3-11). |
| Director v2 y migrantes | ✅ | ✅ | ⚠️ | Hay variedad por semilla: en el año 1 salen entre 21 y 28 plantillas distintas, y los títulos de carta de un siglo comparten solo el 14 % entre semillas (Jaccard medio 0,14). Hay unas 50 cartas por año. Pero "La voz de los viejos" sale entre 460 y 631 veces por siglo, y "Amistad de pico y pala" entre 517 y 606 (unas 6 por año cada una). En la semilla 3 sin órdenes, "Pasos en la ladera" dice "la colonia tiene comida de sobra" 7 días después de avisar que la comida no alcanzará para el invierno. |

**Resultado A: ❌** por la tradición y el arrebato. Los dos se arreglan con cambios chicos (P0-1 y P0-2).

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | `revision-ui.mjs` y todas las partidas: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | En vertical, en horizontal y con cada diálogo abierto (`notas-v60-legibilidad.txt`, `notas-h30-legibilidad.txt`). | — |
| Objetivos táctiles ≥ 44 px | ✅ | 0 objetivos chicos en el HUD, la lista, la ficha (Familia, Relatos, Recuerdos), Tradición, Espíritus, Crónica, Almacén y la tarjeta del animal. | — |
| Ningún texto < 12 px | ✅ | 0 textos chicos en las mismas pantallas. | — |
| Estados sin depender solo del color | ✅ | Los niños tienen su propio sprite, más chico; los ancianos, barba canosa (`p7a30-32-nivel-1.png`). El ánimo usa emoji. Las cartas dicen "Mala", "Buena", "Aviso" o "Amenaza" con ícono. | — |
| Nivel y fecha a la vista | ⚠️ | Están en el HUD ("D1 · Prim. · A61 · Nivel −1"). En partidas importadas, la burbuja de bienvenida tapa la etiqueta de nivel del costado (`p7a30-32-nivel-1.png`). | Ver F (pistas en partidas importadas). P2. |

### C. Respuesta al toque

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Respuesta < 100 ms | ✅ | Medido en la página, desde el clic hasta la primera mutación del DOM: lista de colonos 50 ms; ficha 8 ms; Familia 7 ms; Relatos 14 ms; Tradición 4 ms; Espíritus 3 ms; Almacén 14 ms; velocidad 1 ms (`p7.mjs`, partida del año 30 con 32 enanos). | — |
| Destructivas con confirmación | ✅ | "Partida nueva" pide confirmación. Importar un archivo roto deja la partida intacta: "No se pudo importar: El archivo no es una partida de Colonia Enana. Sigues con tu partida." (`v-70-importar-basura.png`). | — |
| Gestos | ⚠️ | Con Excavar, un gesto de dos dedos no pinta (12 marcas antes y después). En Chromium sin pantalla no se pudo comprobar que dos dedos muevan la cámara. Un dedo con Elegir sí la mueve. | Repetir en el teléfono de David. P2. |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Algo con sentido en 3 minutos | ✅ | El huerto se planta al instante, "Encargo cumplido: Sembrar hongos" llega a los 30 s a 4× y "Tórvalo Martillo talló la primera figura" en el día 2 (`notas-v-primeros-minutos.txt`). | — |
| Pausa al ocultarse y en lo importante | ✅ | La app se pausa al ocultarse. Pausas con "⏸ Casi sin comida", "Murió…" y "Algo para Mibo". | — |
| Al volver se entiende qué pasó | ⚠️ | "Resumen al volver" está bien (`p7a30-30-resumen-al-volver.png`). Pero las cartas pendientes se abren **de la más vieja a la más nueva**, con información vencida. En plena hambruna (comida 1) se abrió "Cuentos junto al fuego: **con la panza llena**…" y después "El invierno está cerca… Hoy hay 107 de comida" (`p7-26-hambre-10.png`). | Ver REV3-05. P1. |
| Sin esperas muertas | ⚠️ | En una colonia madura, la mayoría está "Sin hacer nada" (20 de 30 en el año 30) y nada pide decisiones salvo las cartas. Además, después de algunas cartas la velocidad baja a 1× y se queda así (`v-inv-66-juego-12.png`). A 1× un día dura unos 85 s reales. | REV3-12 (volver a la velocidad anterior). P2. Presión económica en AUD3-11. |

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Muerte con motivo en carta o ficha | ✅ | "Bastián Hondo murió de hambre. Sin comida, la colonia no aguanta: un huerto 🌱 da comida segura." La vejez dice "Murió de vejez a los 94 años" y nombra la descendencia. | — |
| Aviso previo | ✅ | Hambre: carta "Se acerca el invierno" 25 días antes, ❄ en rojo en el HUD, carta del día 6 de otoño, registro "la comida alcanzará para 8 días de 15", pausa "Casi sin comida" 3 días antes y Pendientes "🍽 Casi sin comida: planta huertos". Vejez: "X entra en la vejez" y "mayor" en la lista. | — |
| "¿Por qué?" en ≤ 2 toques | ⚠️ | En el momento de la muerte sí, pero la respuesta es circular: "¿Por qué?" → "Murió de hambre." (`p7-27-porque-23.png`). **Después del entierro no hay forma:** el muerto sale de la lista, la Crónica no tiene muertes y el difunto de Familia no se abre. Con más de 40 vivos, la vejez solo deja una línea en el registro. | REV3-03 y REV3-04. P1. |
| Muertes que el jugador podía evitar | ⚠️ | Las 10 muertes de hambre ocurren **en el mismo tick** (día 11 de invierno), así que no hay tiempo de reaccionar entre la primera y la última. La crisis del arrebato no se puede evitar con 3 a 5 de mineral (P0-1). Ninguna otra causa mata. | REV3-06 (escalonar el hambre) y REV3-07 (más causas). |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ✅ | La carta "Llegada a la montaña" dice qué hacer (excavar ⛏ y huertos 🌱). Aparecen la pista de cámara y los encargos "Sembrar hongos" y "Entrar en la montaña" (`v-01-tras-empezar.png`, `vertical-384.png`). | — |
| No se pierde la colonia en 10 min | ✅ | Sin órdenes, las primeras muertes llegan el día 55 (año 0,92), unos 27 min a 4×. `seguridad.test.ts`: 200 semillas × 20 días sin muertes antes del día 6. | — |
| Errores comunes | ⚠️ | Si se marca la escalera solo en la superficie y la sala abajo, nadie baja: "Nadie llega al nivel −1" durante 5 días, y la pista dice "Hace falta una escalera" aunque ya se ve una (`v-08-10min.png`). El huerto inicial se come las 10 piedras (2 casillas) y deja 0 de piedra sin decirlo. | REV3-10. P2. |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| bench.html | ⚠️ | No se corrió en el teléfono. La fase cambió mucho la simulación: niños, fauna, tradición y director v2. Un siglo sin pantalla tarda entre 70 y 150 s. | **Pedirle a David** que corra `bench.html` en su teléfono (AUD3-06 ajusta el bench). |
| Fps estables | ✅ | No se vieron tirones en las capturas. La pestaña y la lista responden en menos de 50 ms con 41 enanos. | — |

## 3. Fricciones observadas al jugar, por gravedad

1. **Un artesano condenado a fracasar para siempre (P0-1).** Con 3 a 5 de mineral, "La cara de Daugtre" pide mineral y solo ofrece "No hay mineral para eso". Tilda Pedernal sufrió melancolía y perdió "la obra de su vida" 82 veces en la semilla 777. Coldo Guijarro, Tormo Vetaoscura y Nora Cobrizo pasan por lo mismo en las otras semillas. El jugador no puede hacer nada.
2. **La tradición se llena del mismo sueño (P0-2).** Hasta 27 de los 40 relatos se titulan "Lo que soñó X". Lo que distingue a una colonia (sus relatos) termina igual en todas.
3. **Los muertos desaparecen.** Después del entierro no queda rastro en la lista ni en la Crónica, y el difunto no se abre desde Familia. "¿Por qué murió el abuelo?" no tiene respuesta una semana después.
4. **Cartas viejas que contradicen el presente.** Al volver o al usar ⏩, las cartas se abren de la más vieja a la más nueva: "con la panza llena" en plena hambruna, "Hoy hay 107 de comida" con 1 en el almacén.
5. **Solo dos formas de morir.** Los derrumbes (2,3 por año), los garrones y el frío no matan nunca. Después del año 1, una colonia con huerto solo pierde gente por vejez.
6. **La comida no tiene límite.** Con 74 000 raciones en el año 60, el pronóstico del invierno, la caza y la cocina dejan de importar.
7. **Todos mueren de hambre a la vez.** 10 cartas de muerte con la misma hora: el jugador no tiene tiempo de reaccionar entre la primera y la última.
8. **Repetición de cartas.** "La voz de los viejos" y "Amistad de pico y pala" salen unas 6 veces por año. "Una figura en la piedra" sale hasta 500 veces por siglo.
9. **En la hambruna, la respuesta automática gasta comida.** "Sin respuesta a «Algo para Valvaul»: se eligió «Dejar la ofrenda (−3 comida)»", con la colonia sin comida.
10. **Pistas de principiante en una partida avanzada importada.** "Esta es tu colonia. Arrastra con dos dedos…" sale en el año 61 y tapa la etiqueta de nivel.
11. **"Llegaron un garrón a la montaña."** Falla la concordancia (`stoneage.ts:653`).
12. **Algunas cartas de muerte no tienen "Ver ficha".** Pasa con Tórvalo Hondo, Gundo Raíz y Selma Vetaoscura: cuando muere toda la colonia junta, unas tienen el botón y otras no (`notas-p7-hambruna-2.txt`).

## 4. Tareas nuevas (en `docs/experiencia/backlog.md`, sección "Revisión fase 3")

| Id | Tarea | Prioridad | Archivo principal |
| --- | --- | --- | --- |
| REV3-01 | El arrebato solo sale si se puede cumplir, y no se repite con la misma persona | **P0** | `src/content/events-era1.ts` (`arrebato_inicio`, `arrebato_vision`) |
| REV3-02 | Los sueños respetan el tope de relatos repetidos | **P0** | `src/core/lore/index.ts` (efecto `mito`, `addStory`) |
| REV3-03 | Muertes en la Crónica y lápida del difunto | P1 | `src/client/worker.ts`, `src/client/lore-ui.ts`, `src/client/people-ui.ts` |
| REV3-04 | "¿Por qué?" de una muerte con la cadena de causas | P1 | `src/core/systems/needs.ts` (`kill`), `src/core/people/life.ts` |
| REV3-05 | Cartas pendientes: la más nueva primero y sin datos vencidos | P1 | `src/main.ts` (cola de cartas), `src/core/systems/seasons.ts` |
| REV3-06 | El hambre no mata a todos en el mismo tick | P1 | `src/core/systems/needs.ts` |
| REV3-07 | Una tercera causa de muerte que se entienda | P1 | `src/core/events/effects.ts` (`injure`), EXP-17 |
| REV3-08 | Menos repetición de cartas sociales | P2 | `src/content/director.ts`, `src/content/events-era1.ts` |
| REV3-09 | La respuesta automática no gasta comida en una hambruna | P2 | `src/core/events/director.ts` |
| REV3-10 | Escalera de dos niveles y piedra del primer huerto | P2 | `src/main.ts`, `src/content/hints.ts` |
| REV3-11 | Textos y pistas sueltos | P2 | `src/core/systems/stoneage.ts:653`, `src/client/hints.ts`, `src/core/events/conditions.ts` |
| REV3-12 | Volver a la velocidad anterior después de frenar | P2 | `src/main.ts` (`autoPause.slowDown`) |

Se apoyan en tareas que ya existen: AUD3-01 (cerrar cartas informativas), AUD3-02 (combustible), AUD3-06 (bench), AUD3-11 (presión de comida) y EXP-17 (heridas).
