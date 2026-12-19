# Cierre de la fase 6 · vista y profundidad (cimiento 19)

**Fecha:** 19 de diciembre de 2026 · **Commit revisado:** `34daf13` (main) · **Quién:** agente de vista y profundidad (paso 2b de `cierre-de-fase`).
**Alcance:** todo lo nuevo de la fase 6 entera: 6 (crónica y lengua), 6a, 6a-2, 6b (primera y segunda parte), 6c, 6d-1, 6e, 6f-1, "Solo lo importante pausa" (menos pausas) y 7c-0. Esta tabla pasa a la revisión de jugabilidad (criterio H).

## Cómo se revisó

- **Fichas:** `docs/diseno.md` (fichas 1 a 11 de la 6a y 6a-2 con la tabla V6A; catálogo de los 27 de "Descubrimientos que se ven"; fichas de "Huertos vivos" con la tabla V6F; fichas 1, 2, 4, 5, 10 y 11 del comercio), `seVe` de los 27 en `src/content/saber.ts` y las decisiones de cada subfase en `docs/decisiones.md`.
- **Capturas** (Playwright 1.63, `vite build` + `vite preview`): 384 × 832 y Pixel 7, en color y en gris (filtro `grayscale(1)` sobre la página). Páginas `?demo=vista` (noche y día), `?demo=obras` (fantasma, tallado, bajo, union, muerte, prohibido, hoguera, asino), `?demo=agua` (obras, obras + 3 días, aviso, crecida), `?demo=huertos` (bancales y tarjetas), `?demo=rarezas` (gas en el nivel −1, imán, carta y "¿Por qué?"), `?demo=trato` (carta y "¿Por qué este precio?"), el panel de autonomía y 2,5 minutos de partida real a ⏩ (hasta el día 4). 56 capturas en la carpeta de la sesión (`cierre6/vista/`), no en el repositorio.
- **Partida real sin pantalla:** `playEras(2026, 3 años, inquire)` con un script de `vite-node` (no es prueba lenta; 2,2 s): primeras veces, momentos, objetos y hechos de la crónica que salen jugando.
- **Pérdida:** leída en el código (`systems/vista.ts`, `agua-obras.ts`, `huertos.ts`, `people.ts`), sin captura: ninguna demo arma un saber olvidado.
- No se corrió `npm run test:lento`.

## Resultado

| Cimiento | Nota | Por qué |
| --- | --- | --- |
| 19 · Lo que se descubre se ve | ❌ → ✅ con este cierre | Un P0 documental: la 6b se programó sin fichas (VIS6-01); quedaron escritas en este cierre. Lo demás se ve, cambia conductas y tiene momento y crónica. La pérdida no se ve en 3 objetos de la 6e y en las obras del agua (P1). |
| 16 · Causas claras y avisos antes | ⚠️ | Las tarjetas del horno y del círculo **mienten** cuando el saber se olvidó (VIS6-02). |
| 5 · Celular primero | ✅ | Todo lo revisado se lee en 384 px sin texto largo; en gris se distinguen jergones, objetos del saber, bancales, piedra del trato y forasteros. Dos lecturas débiles: la acequia en gris y la mosquilla sobre la cama oscura (ya anotada en la 6f). |
| 20 · Huertos vivos | ⚠️ | El granjero no tiene mano ni pose (P1 del encargo de dibujos de la 6f; CIE6-15). |
| 21 · Hecho a mano | — (preparación) | Fichas finas del tramo 1 de la 6g escritas en `docs/diseno.md` (segundo entregable). |

**P0 abiertos para el cierre: ninguno**, si el coordinador acepta las fichas de la 6b escritas hoy (VIS6-01). Los P1 no bloquean, pero dos de ellos son textos que mienten (VIS6-02) y conviene arreglarlos antes de publicar.

## La tabla (criterio H)

Leyenda: ✅ cumple · ⚠️ a medias · ❌ no · — no aplica. "Olvido" = si se pierde el saber (o se quita la cosa), ¿se ve?

| Fase | Cosa nueva | Ficha | Se ve sin texto largo | Cambia lo que hace alguien / pide decisión | Primera vez y crónica | Olvido se ve | Captura | Hallazgo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6 | Crónica, lengua, biografías, mitos | — (es el canal de la historia, no una cosa) | ✅ lector | — | — | — | (cierre de la 6) | Nombres del Libro sin relación con el saber (VIS6-09) |
| 6a | Jergón | ✅ ficha 1 | ✅ óvalos bajo los que duermen | ✅ duermen en lo suyo (+3) | ✅ "Lugar propio" + hecho | — (no es saber) | `6e-dia-384`, `real-superficie-384` | — |
| 6a | Rincón y nicho | ✅ ficha 2 | ✅ hueco con jergón | ✅ pareja y familia se mudan | ✅ "Gundo y Ruda ya no duermen entre todos" | — | `6a-bajo-*`, `6a-union-*` | — |
| 6a | Corro del fuego | ✅ ficha 2 | ✅ | ✅ pensamiento propio | ✅ | — | `6e-noche-384` | — |
| 6a | Reparto del alba, mudanza con motivo | ✅ ficha 3 | ✅ línea en la barra | ✅ | — (rutina) | — | `6a-union-384` | — |
| 6a | Fantasma, Quitar, No aquí | ✅ ficha 4 | ✅ punteado y tarjeta | ✅ decisión de un toque | ✅ "Obra sola" + hecho | — | `6a-fantasma-*`, `6a-bajo-tarjeta-384` | — |
| 6a | Carta del rincón de tallado | ✅ ficha 5 | ✅ carta y rincón | ✅ Sí / Mover / No | ✅ hecho "armó su rincón" | — | `6a-tallado-384` | Hecho repetido al año siguiente (VIS6-10) |
| 6a | "¿Cuánto hacen solos?" | ✅ ficha 6 | ✅ menú y barra | ✅ | — | — | `pausas-autonomia-*` | — |
| 6a-2 | Cuarto deducido (dormitorio de familia o común) | ✅ ficha 7 | ✅ en la tarjeta | ✅ pensamiento por cuarto | — | — | (revisado en 6a-2) | Lente de cuartos en deuda (V6A-19) |
| 6a-2 | Mover y Así no | ✅ ficha 8 | ✅ botones de 44 px | ✅ | — | — | `6a-bajo-tarjeta-384` | — |
| 6a-2 | Deseos: sala nueva y hoguera pedida | ✅ ficha 9 | ✅ Pendientes y carta | ✅ | ✅ carta | — | `6a-hoguera-384`, `6a-prohibido-384` | — |
| 6a-2 | "Aquí dormía", la llegada | ✅ fichas 10 y 11 | ✅ jergón enrollado | ✅ | ✅ | — | `6a-muerte-384` | — |
| 6b-1 | Cuencas con nivel, sed ligera, "Abrir camino al agua" | ❌ → ✅ (escrita hoy) | ✅ | ✅ | ✅ cartas | — | `6b-*` | VIS6-01 |
| 6b-1 | Arpón de hueso (descubrimiento nuevo) | ✅ catálogo | ✅ mano con púa | ✅ sin cuerda se pierde | ✅ | ⚠️ solo en el Libro | (6e) | Pez más grande sin hecho (VIS6-11) |
| 6b-2 | Nasa | ❌ → ✅ (escrita hoy) | ✅ trampa en el agua | ✅ pesca sola | ✅ | ❌ queda y sigue pescando, nada cambia | `6b-obras-*` | VIS6-01, VIS6-05 |
| 6b-2 | Pozo | ❌ → ✅ | ✅ brocal | ✅ bebe y riega | ✅ (texto nombra un balde que no existe) | ❌ | `6b-obras-3dias-*` | VIS6-01, VIS6-05 |
| 6b-2 | Acequia trazada | ✅ catálogo + hoy | ✅ canal azul (débil en gris) | ✅ decisión de cuánto regar | ✅ | ❌ no se embarra | `6b-obras-3dias-*` | VIS6-05, VIS6-08 |
| 6b-2 | "Detrás hay agua", tapar la grieta | ❌ → ✅ | ✅ gota y carta | ✅ decisión | ✅ hecho | — | `6b-aviso-*` | VIS6-01 |
| 6b-2 | Crecida y limo | ❌ → ✅ | ✅ vega marcada y carta | ✅ | ✅ hecho | — | `6b-crecida-*`, `6a-union-*` | El limo no se ve (CIE6-01) |
| 6c | Mapa por bloques, caminos por páginas, sin picos | — (motor: no cambia la partida, decisiones 6c) | — | — | — | — | — | — |
| 6d-1 | Sucesos raros con señal | — (sucesos, no cosas; reglas en "Sucesos raros") | ✅ señal en el mapa, banda y borde de la carta | ✅ dos opciones | ✅ carta + hecho + mito + nombre del año | — | `6d-gas-*`, `6d-iman-*` | Los desenlaces que dejan un objeto no lo dejan en el mapa (VIS6-12) |
| 6e | `seVe` y deuda medida | ✅ | — | — | — | — | — | Deuda escondida (VIS6-04) |
| 6e | Herramientas en la mano (17 manos) | ✅ catálogo | ✅ también en gris | ✅ a mano es más lento | — (mejora) | ✅ "a mano" al perder Lasca y filo | `6e-*` | Ninguna mano para granjero y obras del agua (CIE6-15) |
| 6e | Brasa dormida y soplar | ✅ | ✅ brasa roja, pose | ✅ luz o leña | ✅ | ✅ "Nadie sabe tapar la brasa" | `6e-noche-*`, `6e-tarjeta-centro-384` | — |
| 6e | Tabla de muescas y números del almacén | ✅ | ✅ | ✅ (saber que revela) | ✅ | ✅ "la tabla sigue ahí, pero…" | `6e-noche-384` | — |
| 6e | Primera vez, Novedades, Libro de inventos | ✅ | ✅ tira con Ver, brillo | — | ✅ uno por día | ✅ "✝ Se olvidó" en gris | `6e-saber-*`, `6e-libro-384` | "(fase 6f)" a la vista del jugador (VIS6-03) |
| 6e | Ahumadero | ✅ | ✅ | ✅ efecto solo si humea | ✅ | ✅ "o sin nadie que sepa ahumar" | `6e-dia-384` | — |
| 6e | Vasijas | ✅ | ✅ | ✅ cubren lo crudo, se rompen | ✅ | ✅ "nadie sabe cocer barro" | `6e-*` | Las hace nadie: aparecen solas (6g, G6) |
| 6e | Horno | ✅ | ✅ | ✅ ración solo cerca y con fuego | ✅ | ❌ la tarjeta sigue diciendo "da una ración más" | `6e-dia-384` | VIS6-02 |
| 6e | Estantes de la despensa | ✅ | ✅ | ✅ | ✅ | ❌ siguen quitando lo que se pudre, nada cambia | `6e-dia-384` | VIS6-02 |
| 6e | Círculo de los mayores | ✅ | ✅ | ✅ | ✅ | ❌ la tarjeta dice "deja la mitad de rencor" sin el saber | `6e-*` | VIS6-02 |
| 6e | Piedra del rito, venda, presa al hombro | ✅ | ✅ | ✅ | ✅ | ✅ (sin rito, tumba sin piedra) | `6e-dia-384` | — |
| 6e | Pose acurrucada / manta | ✅ | ✅ | — | — | — | `6e-noche-384` | — |
| 6f-1 | Bancal, etapas, cama, maleza, pestes con señal | ✅ fichas finas | ✅ también en gris | ✅ ley del mínimo, tarjeta de 3 líneas | ✅ primer bancal, primera cosecha, primera semilla, peste a tiempo | ⚠️ (huerto olvidado: no se siembra; sin texto) | `6f-*` | — |
| 6f-1 | Semillero y carta de comer la semilla | ✅ | ✅ | ✅ decisión | ✅ | — | (decisión 6f) | — |
| 6f-1 | Granjero (sembrar, escardar, cosechar, regar, cama) | ✅ (dibujos P1) | ❌ sin mano ni pose | ✅ | — | — | `6f-bancales-*` | VIS6-06 = CIE6-15 |
| 6f-1 | Luz fría sembrable | ✅ | ✅ azul | ⚠️ no alumbra | ✅ | — | (demo huertos) | En "Queda" de la 6f |
| 6f-1 | Surco de esporas en los bancales | ✅ (ficha 6f) | ❌ | ❌ ×1,25 y escarda en la mitad, invisibles | — | — | — | VIS6-07 |
| menos pausas | "¿Cuándo paran el juego?" | — (ajuste de pantalla) | ✅ | ✅ | — | — | `pausas-autonomia-*` | — |
| 7c-0 | Piedra del trato y forasteros con mantas | ✅ ficha 1 | ✅ también en gris | ✅ | ✅ "La piedra del trato" + hecho | — (sin saber en el tramo 0) | `7c-carta-*` | — |
| 7c-0 | Carta de trato, "¿Por qué este precio?", voz, cuenta de favores | ✅ fichas 2, 4, 5, 10, 11 | ✅ carta sin scroll | ✅ 2 toques | ✅ | — | `7c-carta-abierta-384`, `7c-porque-384` | — |

**En partida real** (semilla 2026, 3 años con indagación): salieron 10 primeras veces de saberes (muescas día 23, barro 34, ahumado 41, hierba 52, piedra pulida 55, consejo 62, despensa 106, horno 109, brasa 116, punta endurecida 169) y 5 momentos de las obras y los huertos (obra sola, primer bancal, noche propia, primera semilla, primera cosecha), cada uno con su hecho en la crónica, y aparecieron los cinco objetos del saber. Se descubrieron **surco, corral y narria y no se ve nada** de ellos (la deuda), y "Galería apuntalada" no tuvo primera vez: su vista es el pozo, que la estrategia nunca hace.

## Deuda de vista

`DEUDA_TOPE` sigue en **4** (el último paso fue la luz fría de la 6f-1); quedan: **relato** (la velada), **surco** (hileras y cepas), **corral** (valla y hozadores) y **narria** (narria y sendas). Los cuatro tienen su `pendiente`.

**Deuda escondida** (el `seVe` tiene `vista`, así que la prueba no los cuenta, pero su efecto principal sigue siendo un número que no se ve):

| Saber | Lo que se ve | Lo que no se ve | Desde |
| --- | --- | --- | --- |
| `galeria` | El pozo | +15 % al excavar (`stoneage.ts:1384`) | Fase 5 |
| `acequia` | El canal trazado | `huerto_riego`: los bancales secos rinden más (`huertos.ts:456`, `:1141`); la 6b dejó a la 6f decidir y la 6f no decidió | Fase 5 |
| `piedra_pulida` | El pico pulido | Las herramientas duran ×1,5 (`herramienta_dura`): no se ve en ninguna pieza (la 6g lo vuelve material, G12) | Fase 5 |
| `hongo_luz` | Hongos azules | No alumbra (anotado en la 6f) | 6f |
| `arpon` | El arpón en la mano | +1 ración por pesca (se acepta: es la consecuencia de algo que se ve en la mano) | 6b |

Con la escondida, lo que todavía no se ve es **8 de 27** (4 contados + galería, acequia, piedra pulida, luz fría).

## Hallazgos

| Id | Prioridad | Qué | Dónde |
| --- | --- | --- | --- |
| VIS6-01 | P0 (cerrado en documentos) | La 6b (cuencas, sed, nasa, pozo, filtraciones, crecida) se programó sin fichas de la plantilla. Escritas hoy en `docs/diseno.md` ("Fichas de la 6b, escritas al cierre de la fase 6"), con su columna *Falta*. | diseño |
| VIS6-02 | P1 | Olvidar "Horno", "Ronda de los mayores" o "Despensa de roca" no se ve, y dos tarjetas mienten: el horno sigue diciendo "da una ración más" (la ración pide el saber, `stoneage.ts:1360`) y el círculo "deja la mitad de rencor" (pide `consejo`, `people.ts:1317`). Los estantes siguen actuando sin el saber, sin desgaste ni texto. | `content/vista.ts` (`OBJETO`), `systems/vista.ts` (`tarjetaEn`) |
| VIS6-03 | P2 | El Libro de inventos muestra "(fase 6f)" al jugador: sale de `seVe.vista` de `huerto` y `hongo_luz`. | `content/saber.ts:132`, `:528` |
| VIS6-04 | P2 | Deuda escondida: la prueba de `seVe` no ve los efectos invisibles de un saber que ya tiene algo visible. | `content/seve.test.ts` |
| VIS6-05 | P2 | Olvidar el trenzado, la galería o la acequia no cambia nada en el mapa: nasa, pozo y acequia siguen iguales para siempre (lo dice solo la tarjeta al intentar hacer otra). La 6g trae el desgaste de nasa y pozal (G7, G9). | `agua-obras.ts` |
| VIS6-06 | P1 | El granjero no tiene mano ni pose (P1 del encargo de dibujos de la 6f). Ya es CIE6-15; las siluetas están en G4 de la 6g. | `client/hand.ts` |
| VIS6-07 | P1 | La 6f volvió a cablear el surco (×1,25 por cosecha y escarda en la mitad, `huertos.ts:811`, `:879`, `:1155`) sin hileras ni cepas y sin anotarlo en su "Queda"; su ficha decía que el `seVe` del surco "se completa en esta fase". | `huertos.ts`, `decisiones.md` |
| VIS6-08 | P3 | La acequia en gris se lee poco (segmentos claros sobre pasto claro). | `render.ts` |
| VIS6-09 | P3 | El nombre de cada saber en la lengua no tiene relación con lo que es ("Asar en la brasa" → «la Luz del Invierno»); el diseño propone el campo `concepto`. | `vista-ui.ts`, `saber.ts` |
| VIS6-10 | P3 | "Armó su rincón de tallado junto a la hoguera, como había pedido" sale dos veces en la crónica (año 1 y año 2, semilla 2026). | `obras.ts` |
| VIS6-11 | P3 | "El pez más grande pescado queda en la crónica" (catálogo) no está. | `agua.ts` |
| VIS6-12 | P3 | Los desenlaces de rarezas que dejan un objeto (colgante de ámbar, hueso en la pared, aguja imantada) no dejan nada en el mapa ni en el almacén: esperan a las piezas con nombre de la 6g (tramo 2). | `content/rarezas.ts` |

Las tareas están en `docs/experiencia/backlog.md`, "Cierre fase 6 · vista".

## Segundo entregable: fichas de la 6g, tramo 1

En `docs/diseno.md`, "Elaboración" → "Fichas finas del tramo 1: herramientas y recipientes": cómo se lee a 384 px (forma, tinte, brillo, mella), la tabla de la mano de hoy a la de la 6g (con el valor propio `A_GEAR` que libera los bits de `A_FLAGS`), las fichas G1 a G13 (herramienta de piedra con material y grado, desgaste y atar de nuevo, la repisa, las herramientas del granjero, cesto y canasto, la vasija hecha por alguien y la fosa, odre y pozal, la vasija de agua, la nasa que se gasta, la cuerda, el mango con resina, la piedra pulida como material, lo raro), tarjetas y "¿Por qué?", avisos, momentos, crónica y Libro, dibujos por prioridad, costo y la lista V6G-01 a 15 para el cierre. Tres propuestas para que decida quien programe: la mano en `A_GEAR`; las vasijas siguen guardando 25 raciones (no 10), y "Ojo en el hueso" (E1) pasa al tramo 2.
