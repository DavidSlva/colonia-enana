/**
 * Pistas contextuales: aparecen cuando hacen falta, una por vez, en vez de un tutorial al inicio.
 * Texto propio. Formato: src/content/types.ts. Reglas de aparición: docs/experiencia/jugabilidad.md §1.3.
 *
 * Reglas (las aplica la interfaz):
 *  - Una pista a la vez, como burbuja de una o dos líneas junto a su `ancla`. Nunca tapa una carta.
 *  - Al menos 40 s reales entre dos pistas; cada una sale una sola vez por partida.
 *  - Se cierra tocándola. "Ya sé esto" silencia todo su `tema`.
 *  - Todas quedan en Menú → Guía para releerlas.
 */
import type { Pista } from "./types";
import { FARM_COST, piedrasEnPalabras } from "../core/systems/tuning";

export const PISTAS: readonly Pista[] = [
  // --- Cámara y mapa ---
  { id: "pista_bienvenida", tema: "camara", momento: "inicio", prioridad: 100, ancla: "mapa", texto: "Esta es tu colonia. Arrastra para moverte. Con dos dedos acercas, giras (tuerce los dedos) e inclinas (los dos hacia arriba o abajo); dos toques con dos dedos vuelven a la vista. Con ratón: rueda y clic derecho." },
  { id: "pista_tocar_colono", tema: "colonos", momento: "inicio", prioridad: 60, ancla: "mapa", texto: "Con 👆 Elegir, toca a un colono para ver quién es y cómo se siente." },

  // --- Excavar y niveles ---
  { id: "pista_escalera", tema: "niveles", prioridad: 90, ancla: "herramienta_escalera", si: [{ m: "profundidad_max", op: "==", v: 0 }, { m: "dia", op: ">=", v: 1 }], texto: "Tus colonos ya eligen dónde bajar a la roca (lo punteado). ¿Otro lugar? 🔨 Construir → 🪜 Escalera y toca el suelo." },
  { id: "pista_niveles", tema: "niveles", momento: "bajo_nivel", prioridad: 80, ancla: "boton_nivel", texto: "Con ▲ y ▼ cambias de nivel (o desliza el dedo sobre ellos para pasar varios). Lo de abajo se ve como una sombra." },
  { id: "pista_excavar", tema: "excavar", prioridad: 85, ancla: "herramienta_excavar", si: [{ m: "profundidad_max", op: ">=", v: 1 }, { m: "casillas_excavadas", op: "<", v: 4 }], texto: "Elige ⛏ Excavar y arrastra un dedo sobre la roca para marcar lo que quieres abrir." },
  { id: "pista_inalcanzable", tema: "excavar", momento: "excavacion_inalcanzable", prioridad: 70, ancla: "herramienta_escalera", texto: "Nadie llega a esa marca. Hace falta una escalera (🔨 Construir → 🪜 Escalera) o un pasillo hasta ella." },
  { id: "pista_cancelar", tema: "excavar", prioridad: 20, ancla: "herramienta_cancelar", si: [{ m: "casillas_excavadas", op: ">=", v: 20 }], texto: "¿Marcaste de más? ✖ Cancelar borra las marcas que arrastres." },
  { id: "pista_mineral", tema: "excavar", momento: "primer_mineral", prioridad: 50, ancla: "hud_piedra", texto: "Las vetas brillantes dan mineral ✨. Hay más cuanto más hondo cavas." },
  { id: "pista_derrumbe", tema: "peligro", prioridad: 75, ancla: "mapa", si: [{ m: "sala_mayor", op: ">=", v: 25 }], texto: "Las salas muy grandes pueden derrumbarse. Deja columnas de roca sin cavar." },
  { id: "pista_agua", tema: "peligro", prioridad: 65, ancla: "mapa", si: [{ m: "agua_expuesta", op: ">=", v: 1 }], texto: "Cavaste junto al agua. Las paredes húmedas pueden filtrar y anegar la galería." },

  // --- Comida ---
  { id: "pista_huerto", tema: "comida", prioridad: 88, ancla: "herramienta_huerto", si: [{ m: "huertos", op: "==", v: 0 }, { m: "dia", op: ">=", v: 1 }], texto: `En 🔨 Construir elige 🌱 Huerto y marca suelo libre. Cada casilla gasta ${piedrasEnPalabras(FARM_COST)} 🪨 y da hongos.` },
  { id: "pista_huerto_sin_piedra", tema: "comida", momento: "huerto_sin_piedra", prioridad: 70, ancla: "hud_piedra", texto: "Sin piedra no hay huerto. Excava roca para juntar más." },
  { id: "pista_comida", tema: "comida", prioridad: 80, ancla: "hud_comida", si: [{ m: "comida", op: "<", v: 3, porColono: true }], texto: "La comida 🍄 baja. Más huertos, y que alguien tenga Agricultura en prioridad 1." },

  // --- Trabajo y colonos ---
  { id: "pista_prioridades", tema: "trabajo", momento: "colono_ocioso", prioridad: 60, ancla: "boton_trabajo", texto: "En 📋 Trabajo eliges quién hace qué: 1 es lo primero, – es nunca." },
  { id: "pista_ficha", tema: "colonos", momento: "abrio_ficha", prioridad: 40, ancla: "ficha", texto: "El ánimo es la suma de sus motivos. Toca la barra para ver por qué está así." },
  { id: "pista_ordenar", tema: "colonos", momento: "abrio_ficha", prioridad: 30, ancla: "ficha", texto: "🎯 Ordenar manda a este colono a un trabajo ya, antes que cualquier otro." },
  { id: "pista_reclutar", tema: "colonos", prioridad: 35, ancla: "ficha", si: [{ m: "heridos", op: ">=", v: 1 }], texto: "🛡 Reclutar deja a alguien bajo tu mando directo. Toca el mapa para moverlo." },
  { id: "pista_dormir", tema: "colonos", prioridad: 45, ancla: "mapa", si: [{ m: "duermen_bajo_tierra", op: "<", v: 50 }, { m: "casillas_excavadas", op: ">=", v: 12 }], texto: "Quien duerme bajo tierra descansa mejor que a la intemperie." },
  { id: "pista_animo", tema: "colonos", prioridad: 70, ancla: "boton_colonos", si: [{ m: "animo_medio", op: "<", v: -10 }], texto: "El ánimo cae. Revisa los motivos en 👥 Colonos: hambre, cansancio, peleas." },
  { id: "pista_crisis", tema: "colonos", momento: "primera_crisis", prioridad: 90, ancla: "pendientes", texto: "Alguien entró en crisis y no obedece. Se le pasa con el tiempo y buenos motivos." },
  { id: "pista_heridos", tema: "colonos", prioridad: 55, ancla: "boton_colonos", si: [{ m: "heridos", op: ">=", v: 1 }], texto: "Los heridos sanan descansando. Bájales las prioridades mientras tanto." },
  { id: "pista_muerte", tema: "colonos", momento: "primera_muerte", prioridad: 95, ancla: "pendientes", texto: "Una muerte golpea a toda la colonia. Cuida a quienes eran cercanos." },

  // --- Cartas, pendientes y encargos ---
  { id: "pista_carta", tema: "cartas", momento: "primera_carta", prioridad: 90, ancla: "boton_cartas", texto: "Las cartas cuentan lo que pasa. Toca «¿Por qué?» para ver la causa." },
  { id: "pista_pendientes", tema: "cartas", prioridad: 50, ancla: "pendientes", si: [{ m: "dia", op: ">=", v: 2 }], texto: "Arriba ves lo que pide tu atención, de lo más urgente a lo menos." },
  { id: "pista_encargos", tema: "encargos", momento: "inicio", prioridad: 80, ancla: "encargos", texto: "Los encargos son ideas de la colonia, no órdenes. Cúmplelos cuando quieras." },
  { id: "pista_encargo_cumplido", tema: "encargos", momento: "primer_encargo_cumplido", prioridad: 40, ancla: "encargos", texto: "¡Encargo cumplido! Sale otro según lo que la colonia necesite." },

  // --- Fuego y caza (fase 3) ---
  { id: "pista_invierno_fuego", tema: "fuego", momento: "invierno_sin_hoguera", prioridad: 92, ancla: "herramienta_construir", texto: "Hace frío arriba. En 🔨 Construir, una 🔥 Hoguera calienta, cocina y aleja a las fieras." },
  { id: "pista_hoguera", tema: "fuego", momento: "primera_hoguera", prioridad: 60, ancla: "mapa", texto: "Junto a la hoguera se cocina y se tallan herramientas de piedra, sin que lo pidas. No la pegues a hongos ni huertos." },
  { id: "pista_sin_combustible", tema: "fuego", momento: "hoguera_sin_combustible", prioridad: 85, ancla: "almacen", texto: "Una hoguera se apagó. Excavar tierra u hongos da raíces y tallos para el fuego 🪵." },
  { id: "pista_fiera", tema: "caza", momento: "fiera_a_la_vista", prioridad: 93, ancla: "mapa", texto: "Una fiera ronda. Le teme al fuego: lejos de una 🔥 hoguera puede herir. Tócala para cazarla." },
  { id: "pista_caza", tema: "caza", momento: "animal_a_la_vista", prioridad: 45, ancla: "mapa", texto: "Toca un animal para cazarlo. Con «Si falta comida» los cazan solos cuando haga falta." },
  { id: "pista_almacen", tema: "caza", momento: "almacen_nuevo", prioridad: 40, ancla: "almacen", texto: "Toca la barra de arriba para ver el almacén: cuero, hueso, herramientas y combustible." },

  // --- Tradición, espíritus y vida (fase 3) ---
  { id: "pista_tradicion", tema: "tradicion", momento: "primer_relato", prioridad: 62, ancla: "menu", texto: "Los relatos que cuentan tus enanos están en ☰ Menú › Tradición. Si solo uno lo sabe, puede perderse." },
  { id: "pista_espiritus", tema: "tradicion", momento: "primera_senal", prioridad: 58, ancla: "menu", texto: "Los espíritus son lo que creen tus enanos. En ☰ Menú › Espíritus ves su favor y sus mitos." },
  { id: "pista_nacimiento", tema: "vida", momento: "primer_nacimiento", prioridad: 66, ancla: "mapa", texto: "¡Nació un enano! Los niños juegan y aprenden de los adultos cercanos. En su ficha, Familia muestra a sus padres." },
  // --- El lugar (fase 4) ---
  { id: "pista_huerto_seco", tema: "comida", momento: "huerto_seco", prioridad: 86, ancla: "herramienta_huerto", texto: "Un huerto sin agua a 3 casillas rinde poco donde llueve poco. Plántalo junto a una charca o al agua de lo hondo." },
  { id: "pista_se_pudre", tema: "comida", momento: "comida_se_pudre", prioridad: 63, ancla: "almacen", texto: "Lo crudo guardado se pudre, más con calor y humedad. Lo cocinado aguanta; lo que sobra, mejor en bocas o en tratos." },
  { id: "pista_otono_helado", tema: "fuego", momento: "otono_helado", prioridad: 94, ancla: "herramienta_construir", texto: "Aquí el otoño también hiela: la ladera ya no da. Guarda comida y prende una 🔥 hoguera arriba." },
  { id: "pista_acuifero", tema: "peligro", momento: "acuifero", prioridad: 84, ancla: "boton_nivel", texto: "Más abajo la roca está empapada: el agua no se excava. Rodéala o baja por otro lado." },
  { id: "pista_cuenta_invierno", tema: "vida", momento: "cuenta_invierno", prioridad: 64, ancla: "almacen", texto: "❄ junto a la comida: cuántos días del invierno cubre lo guardado. Toca la barra para ver la cuenta." },

  // --- Saber y eras (fase 5, REV5-06) ---
  { id: "pista_saber_lineas", tema: "saber", momento: "primera_linea", prioridad: 87, ancla: "boton_saber", texto: "Tus enanos tienen ideas. En 💭 Saber elige quién indaga cada una: la saca antes y deja otros trabajos." },
  { id: "pista_saber_peligro", tema: "saber", momento: "saber_en_peligro", prioridad: 83, ancla: "boton_saber", texto: "Lo que sabe un solo enano se pierde si muere. En 💭 Saber pídele que lo enseñe." },
  { id: "pista_era", tema: "saber", momento: "era_medidores", prioridad: 72, ancla: "indicador_era", texto: "La colonia cambia de era cuando sus cinco medidores llegan al umbral. «3/5» dice cuántos llegan: tócalo." },
  // --- Obras solas (fase 6a) ---
  { id: "pista_obras", tema: "obras", momento: "primera_obra", prioridad: 70, ancla: "mapa", texto: "Lo punteado es una obra que la colonia decidió sola. Tócala: «🗑 Demoler» la deshace y «No aquí» prohíbe la zona." },

  // --- Ritmo ---
  { id: "pista_velocidad", tema: "ritmo", prioridad: 55, ancla: "boton_velocidad", si: [{ m: "dia", op: ">=", v: 1 }, { m: "casillas_excavadas", op: ">=", v: 4 }], texto: "Toca la velocidad para acelerar. ⏩ avanza hasta que pase algo." },
  { id: "pista_pausa", tema: "ritmo", momento: "primera_carta", prioridad: 30, ancla: "boton_pausa", texto: "Pausa cuando quieras: puedes dar órdenes con el tiempo detenido." },
  { id: "pista_volver", tema: "ritmo", momento: "vuelve_a_la_app", prioridad: 40, ancla: "pendientes", texto: "El tiempo se detuvo mientras no estabas. Nada se perdió." },
  { id: "pista_estacion", tema: "ritmo", momento: "cambio_estacion", prioridad: 50, ancla: "mapa", texto: "Cambió la estación. Mira el resumen en la crónica: Menú → Crónica." },
];

/**
 * La Guía (Menú → Guía) explica siempre el saber y la era, aunque sus pistas no hayan salido todavía (REV5-06).
 * Cada entrada: título corto y una o dos frases.
 */
export const GUIA_FIJA: readonly { titulo: string; texto: string }[] = [
  {
    titulo: "💭 Líneas de indagación",
    texto: "Cada idea que tiene la colonia es una línea: si sale, la colonia sabe algo nuevo (cocer barro, curar heridas…). Sin nadie, avanza despacio, en los ratos libres de quien tuvo la idea. Si eliges quién indaga, la saca antes, pero deja otros trabajos.",
  },
  {
    titulo: "📚 Lo que sabemos",
    texto: "Un saber vive en quienes lo saben. Si muere el único que lo sabe, se pierde. Los enanos enseñan solos cuando tienen tiempo; en 💭 Saber puedes pedir que lo enseñen ya.",
  },
  {
    titulo: "⏳ La era y sus medidores",
    texto: "El indicador de arriba muestra la era y cuántos de sus cinco medidores pasan el umbral («3/5»). Cuando pasan los cinco unos días, empieza el cambio de era: un mes con tres crisis. Si un medidor cae bajo el umbral, el cambio flaquea y puede fracasar. Toca el indicador para ver qué falta.",
  },
  {
    titulo: "👆 Con los dedos",
    texto: "Un dedo mueve el mapa y un toque elige. Dos dedos: separarlos acerca, torcerlos gira la vista, arrastrarlos juntos hacia arriba o abajo la inclina. Dos toques con dos dedos (o la brújula que sale cuando la vista está girada) vuelven a la vista de siempre. ▲ ▼ cambian de nivel; desliza el dedo sobre ellos para pasar varios. El botón de arriba a la izquierda despliega la era, Colonos, Trabajo, Saber y Pueblo. 🔊 está en Menú → Sonido y avisos.",
  },
];
