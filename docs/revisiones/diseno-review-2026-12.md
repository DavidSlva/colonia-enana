# Review del diseño con los cimientos (19 de diciembre de 2026)

Pedido de David: revisar `docs/diseno.md` con los cimientos nuevos para que todo quede conectado y alineado. Se revisó contra `docs/cimientos.md` (22 cimientos), `docs/decisiones.md` (manda la más reciente), el código de `src/`, las revisiones de la fase 6 y el backlog. No se tocó código. Los cambios en `docs/diseno.md` son por sección, sin reordenar, para que se una fácil con lo que agregan los agentes de la 6g, la 7b y la fase 7.

## Qué cambió en el diseño

1. **Mapa del documento** (sección nueva, antes de "Regla de trabajo para los agentes"): tabla de cada cimiento con su sección, sus fases y su estado; tabla "Cómo se tocan los sistemas" (agua, huertos, sociedad, elaboración, comercio, crónica, ciudades, saber, eras, sucesos raros); lista de "Números vigentes" (10 Hz, 1200 ticks por día, 60 días por año, 500 N0 + 10 000 N1, 0,5 ms de media y 8 ms de máximo, mapa 128 × 128 × 10, mundo 40 × 56, guardado v5, vasija de 25 raciones, 27 saberes y otros).
2. **Secciones nuevas para cimientos sin sección:** "Avisos, causas y pocos toques" (cimientos 16, 17 y 18, dentro de "Cómo se juega") y "El lugar aprieta" (cimiento 9).
3. **Cada sección de mecánica dice sus cimientos y su estado** (hecho, a medias, falta): eras, árbol tecnológico, sociedad, director, crónica, mundo vivo, sucesos raros, dificultad, agua, varias ciudades, construcción, descubrimientos que se ven, huertos, comercio y elaboración.
4. **Ganchos con otros sistemas** (subsecciones nuevas) en agua, varias ciudades y huertos; tabla de lo que las demás secciones le piden a la fase 7 (sociedad).
5. **Lista de fases:** tabla "Estado y orden de lo que sigue" con dependencias y condiciones medibles; marcas ✅ ◐ ○ en cada fase; fases nuevas 6b-3 (aire, viento y lo que faltó del agua) y 6c-3 (mapa por bloques que duermen), cada una con su "Lista cuando". Condiciones medibles propuestas para 7, 8, 9, 10 y 11, marcadas *(review)* para que su fase las confirme. No se tocaron los renglones de la 6g, la 7, la 7b ni la 7c para no chocar con los agentes que las escriben (solo el "Tramo 0" de la 7c pasa a "hecho").
6. **Texto viejo puesto al día:** "Fase 6 (en curso)", "Qué hay hoy" y "Lo primero" en varias secciones; estados de las tablas V6A y V6F; propuestas de la elaboración que ya se decidieron.
7. **Preguntas abiertas para David:** la 4 (magia), la 5 (otros pueblos) y la 7 (estilo visual) dicen qué vale hoy.

## Contradicciones y cómo se resolvieron

| Dónde | Decía | Vale (y por qué) |
|---|---|---|
| Resumen | "Cinco pilares" | Seis (el documento ya listaba seis). |
| Cómo se juega | Velocidades 1×, 2×, 3× | 1×, 2×, 4× y ⏩ (código, `main.ts`). |
| Cómo se juega | Las cartas pausan siempre | Solo lo urgente pausa (decisión "Solo lo importante pausa"). |
| Nivel de detalle | 150 a 200 enanos | 500 N0 + 10 000 N1 (cimiento 7 y decisiones de escala). |
| Viable / mundo | Mundo de 65 × 65 | 40 × 56, unos 10 clanes (código, `world/`). |
| Viable | La colonia avanza con la app cerrada | No hay avance ausente; "Mientras no estabas" resume lo último jugado (decisión "¿Avanzar la colonia mientras la app está cerrada?"). |
| Viable | Contenido en JSON | Módulos TypeScript en `src/content/`. |
| Varias ciudades | 60 bytes por casilla como hoy | Medido como referencia; el mapa real es 128 × 128 × 10 (unos 4 MB). |
| Varias ciudades | Máximo de 4 ms | 4 ms es la meta propia de la 6c; el tope del cimiento 7 sigue en 8 ms. |
| Elaboración | Vasija de unas 10 raciones | 25 (`VASIJA_CAP` en `systems/vista.ts`). |
| Elaboración | Lo que llevan en la mano en bits sueltos | `A_GEAR` (16 bits, `AGENT_STRIDE` 9), ya en el código desde la 6g tramo 1. |
| Elaboración | E1 en el tramo 1 | E2 a E4 en el tramo 1; E1 y E5 a E10 en el tramo 2. |
| Sucesos raros | Presupuesto en otras unidades | El del código: 1 punto por día, tope 120, 12 días entre sucesos, detonante cada 30 años. |
| Crónica | Pedía tipos nuevos de hecho | Hoy se usa `HechoTipo.Otro` con prefijo `familia:clave` (rareza:, agua:, huerto:, peste:, trato:, uso:). Queda como convención vigente; pasar a tipos propios va al backlog. |
| Fase 8 | "Director" como novedad | El director existe desde la fase 3; la fase 8 se llama "Historia previa y mundo exterior". |
| Fase 6a-2 | "Justo después de la 6f" | Primera parte hecha; la segunda va con la 6g tramo 1 o después. |
| Fase 6b | Humo, viento, cisterna y desagüe como hechos | Pasan a la 6b-3. |
| Fase 6c | Su "Lista cuando" como cumplido | Tramos 1 y 2 hechos; bloques que duermen, marco 384 × 384 × 64, guardado v6 y lo demás pasan a la 6c-3. |
| Fase 10 | Cisterna | Sale de ahí (va en la 6b-3). |
| Huertos, "Lo primero" | Ceniza como hecha | Pasa al tramo 2 de la 6f (CIE6-16). |
| Dificultad | Niveles sin fase | Entran con la fase 8, junto al director. |

Ningún cimiento pareció equivocado, así que no se cambió ninguno.

## Huecos que quedan (por prioridad)

- **P1. Prueba de las 100 semillas de los sucesos raros (6d).** El presupuesto está medido en pocas semillas.
- **P1. Saber y eras con varias ciudades (7b).** Se dejaron reglas propuestas (el saber pide portador en la ciudad; población, energía y conocimiento suman ciudades; instituciones y estabilidad son de la principal). La 7b las confirma o las cambia en `decisiones.md`.
- **P1. 6c-3 antes de crecer el mapa o pasar de dos ciudades.** Sin bloques que duermen, el costo no escala.
- **P2. El multiplicador escondido de `huerto_riego` (6f tramo 2).** Hoy pesa sin que se vea (cimiento 19).
- **P2. Hechos de la crónica con tipo propio** en vez de `Otro` + prefijo, o un filtro documentado por prefijo.
- **P2. Sucesos raros en ciudades dormidas (7b).**
- **P2. Medir en el teléfono tras la 6c** (ya está como REV6C-04).
- **P2. Volver a medir ECON-01 con bancales y comercio.**
- **P3. Rumores del lugar y página "Rarezas de esta colonia".**
- **P3. Preguntas abiertas 3, 6, 8, 9 y 10** siguen sin respuesta de David.

## Tareas nuevas

Están en `docs/experiencia/backlog.md`, sección "Review del diseño (2026-12-19)", con los códigos DREV-01 a DREV-09.
