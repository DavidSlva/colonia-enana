# Revisión de jugabilidad · Fase 6 "Crónica y textos"

- **Fecha:** 2026-12-18
- **Versión revisada:** commit `46e887f` (comparado con `9cd87ea`). Otra sesión tenía cambios sin guardar en el árbol (agua, huertos, `main.ts`, `estrategia.ts`). `cronica/`, `idioma/`, `content/cronica.ts`, `content/idioma.ts` y `cronica-ui.ts` no estaban tocados. La construcción y las partidas se hicieron con ese árbol, así que algún detalle fuera de la crónica puede cambiar.
- **Condición de cierre (`docs/diseno.md`, fase 6):** "el jugador puede leer la historia de su colonia como un relato".
- **Cómo se probó:**
  - `npm run build` pasa. `npm test` da 544 de 545. Falla `events/perf.test.ts` (0,1013 ms contra 0,1 ms) por la carga de la suite en paralelo: sola pasa (ya está en AUD6-09).
  - **Lectura como jugador** de los dos relatos de 100 años (`scratchpad/fase6/relato-semilla-2026.md` y `relato-semilla-7.md`).
  - **Partidas cortas generadas para esta revisión** (lo que vive un jugador real), en lugares distintos de mundos distintos: mundo 11 (sugerencia 0, 2 años), 42 (sug. 1, 3 años), 99 (sug. 2, 5 años), 314 (sug. 0, 4 años) y 5150 (sug. 3, 2,5 años). Usan la estrategia adaptada con líneas de indagación, hogueras y crisis respondidas, como un jugador de la fase 5. Se sumaron 4 partidas descuidadas de 3 años (semillas 3, 8, 21 y 77) para el fin de partida y el resumen. Se leyeron el relato, los mitos, las biografías y el registro. Scripts en `scratchpad/rev6/gen/` y textos en `scratchpad/rev6/relatos/`.
  - **Navegador (Playwright, Pixel 7 y 384×832 con toque, y 832×384):** `scripts/revision-ui.mjs` y un recorrido del lector con `?demo=cronica` y `demoFin()`: índice, capítulo, referencias, globo de traducción, lápida y ficha desde el lector, registro con filtros y "Ver más", leyendas con "Lo que de verdad pasó", papel y tamaño de letra, y fin de partida. También una partida real: crónica a los pocos días, pestaña Historia de la ficha y recarga con "Resumen al volver".
- **Capturas y notas:** fuera del repositorio, en `/tmp/claude-0/s/548215010341/scratchpad/rev6/` (`ui/`: el script; `shots/`: el lector; `lector-out.txt` y `real-out*.txt`: medidas y textos).

## 1. Veredicto

**No apta para cerrar la fase hasta arreglar 1 P0 chico. Después de eso, apta con reparos.**

**La condición se cumple a medias.** El lector está muy bien hecho: se lee cómodo en 384 px (18 px con 29,7 px de interlínea y unos 40 caracteres por renglón), responde en 2 a 75 ms, recuerda dónde quedaste y abre la lápida o el Saber encima. Los primeros capítulos de un siglo sí se leen como historia, con causas y personajes que vuelven. Por ejemplo: *"En el año 19, las heridas pudieron más que Doran. Todavía con el duelo, la colonia despidió a su primer muerto y nació un rito… Una vez Lisbet dejó una piedra tallada sobre una tumba y otros lo imitaron. Lo que Lisbet Brasa aprendió ese día se llama rito de la última piedra."* Otro: el saber que se pierde y "Ivar volvió a dar con algo perdido hacía tiempo".

Pero en lo que de verdad juega una persona (2 a 5 años), el relato es sobre todo una lista de descubrimientos y llegadas. Y la frase más frecuente se contradice: dice que una persona tuvo la idea y que otra dio con el saber. Del año 30 en adelante, el siglo se vuelve una lista de sucesos de cartas que se repiten, con errores de concordancia en casi cada capítulo.

**Lo que bloquea:**

- **P0 (REV6-01). En las partidas reales, el descubrimiento nombra a dos personas en la misma frase.** *"Erza Raíz trenzó tallos secos mientras esperaba que se apagara el fuego. Lo que Hilda aprendió ese día tiene nombre: cuerda trenzada."* Pasa en 37 de 44 descubrimientos (84 %) de las 5 partidas cortas con indagación, y en 0 de 27 de los relatos de 100 años: la prueba lenta no asigna a nadie a las líneas. Es la frase más común de los primeros años, y por eso también de "Lo que se contará", del resumen y de las biografías. Rompe la claridad de causas (E): el jugador no puede saber quién descubrió qué.

**Reparos importantes (P1):** errores de concordancia y listas con nombres repetidos (REV6-02); títulos de relatos cortados a la mitad (REV6-03); niños de 8 años, en etapa de niñez, que tienen arrebatos y crean obras que después titulan capítulos (REV6-04); un fin de partida y un resumen que no cuentan lo que el jugador vivió (REV6-05); causas falsas o duplicadas (REV6-06); y cartas que se cuentan sin lo que se eligió, o en presente (REV6-07). La repetición de las plantillas de cartas ya está en la auditoría (AUD6-02 y AUD6-03), y aquí se confirma como lo que más cansa al leer.

## 2. Tabla de criterios

### A. Las tres pruebas del diseño, por sistema nuevo de la fase

Columnas: (1) cambia lo que hace algún enano, (2) se entiende en una carta o ficha del celular, (3) genera historias que el jugador querría contar.

| Sistema | (1) | (2) | (3) | Evidencia y comentario |
| --- | --- | --- | --- | --- |
| Registro de hechos (Registro) | — | ✅ | ✅ | Es memoria y no cambia la conducta, como corresponde a la fase. Filtros por grupo, "★ Notable", orden y "Ver más" paginado responden en 2 a 43 ms (`shots/384-07-registro.png`). Lápida a un toque desde una muerte. |
| Capítulos y relato | — | ⚠️ | ⚠️ | El índice y el capítulo se leen muy bien (`384-04-capitulo.png`, `384-13-fin-leer.png`). **Pero** REV6-01 a 03 y 06 a 07 aparecen en casi cada capítulo, y del año 30 en adelante se lee como lista (AUD6-02). Historia: "Doran murió de sus heridas; con él nació el rito de los muertos dentro de la montaña, y Lisbet empezó a dejar una piedra tallada". |
| Biografías (ficha, Historia, y lápida) | — | ⚠️ | ⚠️ | Origen, carácter y oficio bien concordados ("Se la recuerda curiosa y pausada"). **Pero** el cuerpo es "En el año 1, … En el año 1, … En el año 2, …", con hechos que no la nombran y resultados de carta sueltos (REV6-11). La pestaña Historia queda fuera de la pantalla (REV6-14). |
| Mitos (Leyendas) | — | ✅ | ⚠️ | "🔎 Lo que de verdad pasó" plegado y legible (`384-09-leyendas.png`, `pixel7-10-verdad.png`). El contraste con el mito funciona: "Atidrú se llevó a alguien de los primeros a lo hondo" frente a "Coldo Hondo murió viejo, a los 96 años". **Pero** dice "Cuentan los viejos que Apareció…", lleva títulos con metadatos y habla de "los viejos" en el año 1 (REV6-10). |
| Lengua por cultura | — | ✅ | ⚠️ | Toda palabra tiene traducción en un toque ("Kud Gunuchi" → «la Piedra del Cobre»), y las obras con traducción quedan bien ("Drirneke Odra, «el Camino de la Cumbre»"). **Pero** hay espíritus de género mezclado y con nombres casi iguales, nombres que chocan (Nike, Pamir, Mean, Crapo) y circunflejos que en castellano no suenan (REV6-08 y 09). |
| Resumen al volver y fin de partida | — | ✅ | ❌ | Bien armados y legibles (`384-12-fin.png`). **Pero** con datos reales no muestran lo que se vivió: el fin siempre son la fundación, "La colonia llegó a diez almas" y los dos primeros saberes. El resumen pone "Los heridos de la colonia volvieron a trabajar" dos veces (REV6-05). |

**Resultado A: ⚠️.** Ninguno de los sistemas cambia la conducta, como pide la fase, que es de memoria y texto. La prueba (3) queda a medias por los errores del texto y por un fin de partida genérico.

### B. Legibilidad en pantalla chica

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| 0 errores de página | ✅ | `revision-ui.mjs`, el recorrido del lector en Pixel 7 y 384, y la partida real: `errores: []`. | — |
| 0 desbordes horizontales | ✅ | Índice, capítulo, registro, leyendas, fin y lector en 832×384. | — |
| Objetivos táctiles ≥ 44 px | ⚠️ | Botones del lector, pestañas, filtros y "Ver más": 0 bajo 44 px. **Las referencias dentro del texto miden 30 px de alto en el relato y las leyendas, y 24 px en el registro, con vecinas muy cerca** ("Tilsa" 38×24 y "Duna" 41×24, en `384-07-registro.png`). La decisión dice "0 objetivos < 44 px" porque no se midieron las `.ref`. | REV6-12 |
| Ningún texto < 12 px | ✅ | 0 en todas las pantallas. Cuerpo del relato a 18 px (16, 18 o 21 px con "Aa"), con papel. | — |
| Sin depender solo del color | ✅ | Las referencias van subrayadas y con ícono (💭 saber; punteado e itálica para palabras y lugares). En el índice, ★ y 🔖 "aquí quedaste" y el capítulo abierto con borde punteado. | — |
| Nivel y fecha a la vista | ✅ | El lector es un panel, y al cerrarlo vuelven la fecha y el nivel. El registro agrupa por estación y año. | — |

### C. Respuesta al toque

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| < 100 ms | ✅ | Del toque al DOM (Pixel 7 / 384): abrir la crónica 73 / 75 ms (la primera vez carga el módulo de ejemplo), un capítulo 15 / 2 ms, el registro 24 / 7 ms, "Ver más" 43 / 35 ms, un filtro 3 / 2 ms, las leyendas 2 / 2 ms. | — |
| Destructivas con confirmación | ✅ | El lector no tiene acciones destructivas. El fin de partida sigue con "Otra colonia" y "Otra montaña" como antes. | — |
| No perder el lugar | ⚠️ | La lápida y el Saber se abren encima y vuelven al lector. **Tocar a alguien vivo cierra el lector y abre su ficha, y al cerrarla no se vuelve** (`384-06-persona.png`). El marcador guarda el párrafo, pero hay que volver a entrar por ☰ → Crónica. | REV6-13 |

### D. Ritmo de sesión

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Al volver se entiende qué pasó | ⚠️ | El resumen toma los 3 hechos más nuevos de importancia 2 o más. Sale "Los heridos de la colonia volvieron a trabajar" dos veces (semilla 21) o "La colonia mira hacia abajo" (semilla 3). "📖 Leer la crónica" solo aparece si hubo algo notable desde la última vez (dos recargas reales: "Lo último", sin el enlace). | REV6-05, REV6-17 |
| Leer en sesiones cortas | ✅ | El marcador por partida ("🔖 Seguir leyendo", "aquí quedaste") y la lectura con la partida en pausa funcionan. Un capítulo de 10 años se lee en 2 a 3 minutos. | — |

### E. Claridad de causas

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Cada muerte, crisis o pérdida dice su motivo | ❌ | Las muertes sí ("no se recuperó del ataque de un garrón y murió a los 80 años"). **Pero** el descubrimiento nombra a dos personas en el 84 % de los casos en partidas reales (REV6-01). "Murió el último que lo sabía" aparece cuando nadie murió (año 3, semilla 2026: Ivar, que lo descubrió, vivía y lo recordó al año siguiente). Hay ataques contados dos veces seguidas (REV6-06). | REV6-01, REV6-06 |
| "¿Por qué pasó?" en dos toques | ✅ | Desde una muerte del registro, "🪦 Lápida" (1 toque). Desde un mito, "🔎 Lo que de verdad pasó" (1 toque). Desde una persona del relato, su ficha o lápida con la Historia (2 toques). | — |

### F. Primeros minutos

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| Se entiende qué hacer en 30 s | ✅ | La fase no toca la llegada. La crónica vive en ☰ y no estorba. El primer capítulo existe desde el día 1 ("El primer fuego", "Esta parte de la historia todavía se está escribiendo"). | — |
| No se pierde por algo imposible de saber | ✅ | Sin cambios de simulación que afecten al principio. | — |

### G. Rendimiento percibido

| Criterio | Estado | Evidencia | Propuesta |
| --- | --- | --- | --- |
| `bench.html` y fps | ✅ | La crónica se arma bajo pedido en el worker (10 a 40 ms por libro de un siglo, según la decisión), y el lector pregunta cada 4 s solo si está abierto. No hace falta correr `bench.html` en el teléfono: no hubo cambios de dibujo ni de la simulación por tick. El sondeo está en AUD6-12. | — |

## 3. Fricciones observadas al leer y jugar, en orden de gravedad

### REV6-01 · P0 · El descubrimiento nombra a dos personas
`saber/index.ts:1228` anota `a` (quien terminó la línea) y `s2` (la chispa, escrita con el nombre de quien tuvo la idea). Las plantillas de `F_DESCUBRIMIENTO_PORQUE` suponen que son la misma persona: "{porque} Lo que {a} aprendió ese día tiene nombre". Con alguien asignado a la línea, que es lo que se le enseña al jugador en la fase 5, salen frases como *"Ivar Piedrafría notó que la carne colgada sobre el fuego no se echó a perder. Lo que Tórvalo Cobrizo aprendió ese día tiene nombre: humo que guarda."* o *"Todo empezó porque Erza Vetaoscura siguió el hilo de agua… Al final, Jorna Drenteno dio con un saber nuevo"*. Medido: 4 de 5, 7 de 8, 9 de 11, 9 de 11 y 8 de 9 en las cinco partidas cortas, y 0 de 27 en los relatos de 100 años y 0 en las descuidadas. Eso explica por qué la prueba lenta no lo vio. Sale también en las biografías: la de Mirta cuenta como suyo un saber que "vio Ruda".

### REV6-02 · P1 · Concordancia y listas
- **Nombres repetidos en las listas de ataques:** 13 de 46 frases de ataque en el siglo de la semilla 2026, y 13 de 36 en la semilla 7. Por ejemplo, "Lejos del fuego, las fieras alcanzaron a Faldo Cardo y Faldo", "Selma y Selma volvieron con marcas de garras" o "Corvo Cardo, Corvo, Berta Martillo y Berta". La causa: `texto.ts:1061` pone una entrada por ataque, no por persona.
- **Plural con una sola persona:** 6 por siglo ("Orvar volvieron con marcas de garras", "Hubo zarpazos: Rilda salieron heridos", "Frida Martillo lo pagaron con heridas").
- **Nacimientos y muertes "varios" con uno:** "Hubo cunas nuevas: nacieron Runa Martillo", "Llegaron al mundo Wodo Cardo", "Nacieron Halda Martillo, y la colonia se hizo más ruidosa" (8 en la semilla 2026). Pasa en `texto.ts:1045` y `1052`, con `nb <= 4` incluido el 1.
- **Cuentas:** "Lo saben 1 en la colonia" (mitos) y "llegaron 1 del clan vecino" (resultado de carta).

### REV6-03 · P1 · Títulos de relatos cortados
`firstSentence` (`texto.ts:136`) corta en el primer `[.!?]`, también dentro de «…». Ejemplos: *"Al poco tiempo, Erza contó «¡Derrumbe! Poco después, Bastián Musgo soñó con Trutimir."*, *"Bastián y Dagna discutieron cómo fue «¿De quién es lo guardado? Ruda y Nardo…"* y *"Corla temió que «¡Derrumbe! En invierno…"*. Pasa 7 veces en la semilla 2026 y 8 en la 7. Queda una comilla sin cerrar y se pierde el resto de la frase ("junto al fuego").

### REV6-04 · P1 · Niños que crean obras maestras
El arrebato (`arrebato_vision`, `content/events-era1.ts:1378`) no filtra por edad. Medido en la semilla 2026: Elmo Cardo, con **8 años y en etapa de niño**, "quiso tallar la cara de Atidrú" y creó "Gurke Rírye"; Lisbet Brasa, con 8 años, igual. En el relato del siglo, casi todas las obras son de quien nació 1 a 3 años antes (Hodo nace y crea en el año 44; Ilsa nace en el 79 y crea en el 80). Como el título del capítulo sale de la obra, **9 de 13 capítulos** de la semilla 2026 se llaman como la obra de un niño ("El Pacto del Guardián: Wodo Cardo creó…", dos años después de "Llegaron al mundo Wodo Cardo"). El error es de la fase 3, pero la crónica lo vuelve el centro del relato.

### REV6-05 · P1 · El fin de partida y el resumen no cuentan lo que se vivió
- **"Lo que se contará"** (`main.ts:1397`) pide los 4 primeros hechos de importancia 3 en orden cronológico. Con datos reales, siempre son "En la primavera del año 1, 10 enanos llegaron…", "La colonia llegó a diez almas" y los dos primeros saberes (semillas 3, 8 y 21). Lo que terminó la partida (la última muerte, la hambruna) no entra si hubo 4 hechos grandes antes. La demostración (`demoFin()`) se ve bien porque sus datos están escritos a mano (REV6-16).
- **"Mientras no estabas / Lo último"** toma los 3 más nuevos de importancia 2 o más, sin quitar los rutinarios ni los repetidos: "Los heridos de la colonia volvieron a trabajar" ×2 y la chispa de un saber (semilla 21), o "La colonia mira hacia abajo" (semilla 3).

### REV6-06 · P1 · Causas falsas o contadas dos veces
- "Murió el último que lo sabía, y con él se fue un saber" (`F_SABER_PERDIDO[1]`) se elige aunque no haya muerte. Para eso ya existe `F_SABER_PERDIDO_TRAS`.
- El mismo ataque se cuenta dos veces seguidas, una por la carta del director y otra por el registro: *"Brunilda quedó malherida después de que un garrón la atacara. Un garrón atacó a Brunilda y la dejó malherida."* (semilla 3). Lo mismo con las llegadas: "un forastero llegó siguiendo el humo. Halvar Cardo llegó siguiendo el humo y se quedó." (semilla 7).
- "La colonia llegó a diez almas" justo después de "10 enanos llegaron" (partidas cortas).

### REV6-07 · P1 · Las cartas se cuentan sin la elección, o en presente
- "La colonia decidió de quién es lo que se guarda" sale 12 veces en el siglo de la semilla 2026 y 13 en la 7, sin decir qué se decidió. "En el consejo del fuego, la colonia eligió su rumbo" tampoco lo dice. Justo ahí, el relato se engancha con lo que eligió el jugador.
- Cuando sí la cuenta, el resultado va en presente, como en la carta: "La colonia resolvió: Tórvalo se encierra con el mineral. Se oyen golpes día y noche.", "Esta noche hay caras nuevas junto al fuego.", "Se decidió así: Tórvalo tiene aprendices y mejor ración.", "la colonia mira hacia abajo", "Algunos ya le hablan.", "Gundo no lo olvida.". Choca con el relato en pasado.
- Junto con AUD6-02 (las mismas plantillas 15 a 26 veces por siglo: "Se derrumbó la sala grande; sacaron a X…" 26 veces, "La montaña tembló en…" 23, "quiso tallar la cara de" 23), esto hace que del año 30 en adelante el relato sea una lista: cada párrafo junta 4 a 6 sucesos sin relación entre sí y casi sin causas.

### REV6-08 · P2 · Espíritus: género y nombres que se confunden
- **Género mezclado** en la misma ficha: "Tujumur, el Viejo del Techo… Tujumur, el Eco de Hongo… Se lo imaginan como una anciana con ojos de mica"; "Bidobik, la Madre del Techo… Bidobik, el Padre Hondo"; "Crapo, la Abuela… Se lo imaginan como una vieja"; "Trutimir, la Soñadora de la Noche… Quien dice haberlo visto…".
- **Nombres casi iguales** en la misma colonia: Atidrú, Atiru; Tagâl, Tagagu; Pajurchi, Pajurjúdur. Al leer "soñó con Atidrú" y "dejó una ofrenda para Atiru" no se sabe si son el mismo espíritu.
- "Nadie recuerda ya qué pasó de verdad." debajo de cada espíritu en el día 3 de la colonia (partida real).

### REV6-09 · P2 · Nombres que chocan o suenan raros
- Hay nombres que ya significan algo: "Nike Lakir" (una marca), "Trimñem Pamir" (una cordillera), "Omot" (un pueblo real), el espíritu "Mean" (inglés) y "Crapo" (suena a "crap"). El filtro (`idioma/filtro.ts`) solo mira groserías.
- El circunflejo tiene peso 4 de 10 en `DIACRITICO_PESO` ("Cûl Limbim", "Zûgodul", "Mêtejlud"): en castellano no cambia cómo se dice, cuesta escribirlo y recuerda a "Khazad-dûm". Hay grupos impronunciables en las obras: "Trurtinke Drit", "Drirneke Odra", "Ínakrinmam".
- La glosa del lugar: tocar el nombre de la montaña ("Trimñem Pamir") muestra "el Camino del Hierro"; en otra partida, "Ujadi", "el Bosque de Sombra". Una montaña que se traduce como camino o bosque confunde.

### REV6-10 · P2 · Mitos con mayúsculas, metadatos y "viejos" de un año
"Cuentan los viejos que Apareció un animal de piedra…" y "Cuentan los viejos que Alguien de los primeros creó…" (mayúscula a mitad de frase). Los títulos llevan datos de depuración, y además entran al relato: "Tórvalo contó «Una obra sin igual (Hilda, año 5)» junto al fuego" y "Gerda contó «Lo que soñó Gerda Martillo (invierno del año 94)»". En una colonia de un año, "Cuentan los viejos que un forastero llegó siguiendo el humo. Dicen que nadie lo había logrado antes." Además, en la partida corta del mundo 42 hay mitos repetidos con el mismo título más un año ("Pasos en la ladera" y "Pasos en la ladera (año 1)"; "Lo que soñó Brunilda Martillo" y "… (año 2)").

### REV6-11 · P2 · Biografías como lista
"En el año 1, nació la canción de Mirta… En el año 1, Ruda Piedrafría vio que… En el año 2, los huertos siguen siendo de todos. Mirta no lo olvida. En el año 2, medio surco para cada uno. Ninguno queda contento." Cada frase empieza con el año. Hay resultados de cartas sin su carta y hechos que no la nombran ("En el año 3, apareció un animal de piedra dormido en la roca", en la biografía de Erza). También "Pasó otra vez después." y "No fue la única vez: hubo una más." uno tras otro, y "Se lo recuerda terco y sombrío" para alguien que vive y tiene 23 años.

### REV6-12 · P2 · Referencias tocables chicas
Miden 30 px de alto en el relato y las leyendas, y 24 px en el registro, donde quedan una debajo de otra ("(Tilsa)" y "(Duna)" en renglones contiguos). Con el dedo, en el registro es fácil tocar la de al lado.

### REV6-13 · P2 · Tocar a alguien vivo cierra el lector
`onRefTap` cierra el lector y abre la ficha. Al cerrar la ficha, el jugador queda en el mapa. Con la lápida y el Saber sí se vuelve (`returnToReader`).

### REV6-14 · P3 · La Historia se busca
La crónica está solo en ☰ → 📖 Crónica. En la ficha, "Historia" es la 6.ª de 8 pestañas y queda fuera de la pantalla en 384 px (la tira empieza en −326 px). Va junto con AUD6-16.

### REV6-15 · P3 · Detalles de texto
- En el índice real, el resumen repite los años: "Desde el año 1 · sigue" y debajo "Desde el año 1. La historia empieza…".
- Capítulos que comparten un año: "Del año 74 al 79" y "Del año 79 al 88"; "Del año 3 al 4" y "Del año 4 al 13".
- "Los años difíciles" (años 3 a 4) para un capítulo con "tres años de abundancia".
- "Un día de primavera, un día apareció…", "Entonces lejos de la luz del fuego" (falta la coma), "Pasó el invierno y, en el año 64, la montaña tembló en primavera" al abrir un capítulo, "Con el invierno, … La montaña tembló en invierno".
- "Pasaron 2 años" y "Hubo 6 cunas" junto a "nacieron siete": números en cifras y en letras mezclados.

### REV6-16 · P3 · La demostración no se parece a la crónica real
`?demo=cronica` usa prosa escrita a mano ("Llegaron en primavera, siete y una brasa…"), mucho mejor que la generada. Revisar con la demo esconde REV6-01 a 03 y REV6-05. Además, "Dûm Karak" recuerda a Khazad-dûm y a las "Karak" de otros juegos (límite de contenido de `CLAUDE.md`).

### REV6-17 · P3 · "📖 Leer la crónica" solo a veces en el resumen
Si no hubo hechos notables nuevos, el resumen queda con las líneas de antes y sin enlace a la crónica.

## 4. Tareas nuevas

Se agregaron a `docs/experiencia/backlog.md`, en "Revisión de jugabilidad fase 6", de REV6-01 a REV6-17, cada una con su criterio de aceptación. La repetición de plantillas no se duplica: va en AUD6-02 y AUD6-03, y REV6-07 la complementa. Las pruebas de rendimiento que fallan por carga van en AUD6-09. Las pestañas de la ficha, en AUD6-16.
