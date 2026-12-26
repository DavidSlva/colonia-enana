/**
 * Fase 6g, tramo 1 ("Hecho a mano": herramientas y recipientes). Las formas, los materiales de objeto, los grados y
 * los textos de las piezas, como datos (regla 1 de "Elaboración" en docs/diseno.md; fichas G1–G13). Texto propio.
 *
 * Los ids y el ORDEN de FORMAS y MATERIALES se guardan en partidas (bloque "elaboracion"): agregar al final, nunca
 * reordenar. Límites: línea de tarjeta 52 letras; aviso 120.
 */
/** Ids de `Mat` (src/core/materials.ts), en números para no cargar el núcleo en la pantalla. */
const Mat = { None: 0, Arenisca: 1, Lutita: 2, Conglomerado: 3, Caliza: 4, Dolomia: 5, Toba: 6, Granito: 7, Basalto: 8, Obsidiana: 9, Diorita: 10, Pizarra: 11, Marmol: 12, Gneis: 13, Esquisto: 14, Cuarcita: 15, Arcilla: 24, Barro: 28 } as const;

/** Formas del tramo 1 (índice = id guardado). */
export const enum Forma {
  Pico = 0,
  Lanza = 1,
  Azada = 2,
  Hoz = 3,
  Percutor = 4,
  Arpon = 5,
  Cesto = 6,
  Vasija = 7,
  // Tramo 2 (y lo pendiente del tramo 1): al cinto, en el cuerpo y en el taller.
  Odre = 8,
  Abrigo = 9,
  Banco = 10,
  // Tramo 3 (E8, carpintería): muebles de madera que van a los cuartos (holder MUEBLE, objeto OBJ_MUEBLE).
  Mesa = 11,
  Arcon = 12,
  Estante = 13,
}
export const NUM_FORMAS = 14;
/** Los muebles de madera (E8), en el orden en que se hacen para un cuarto. */
export const MUEBLES = [Forma.Mesa, Forma.Arcon, Forma.Estante] as const;
/** Formas que se llevan en la mano (las herramientas del trabajo): de 0 a Cesto. */
export const MANO_HASTA = Forma.Vasija;

/** Grados de calidad (regla 4): tosco, común, bueno, fino, de maestro, obra. */
export const enum Grado {
  Tosco = 0,
  Comun = 1,
  Bueno = 2,
  Fino = 3,
  Maestro = 4,
  Obra = 5,
}

export interface FormaDef {
  id: string;
  nombre: string;
  plural: string;
  /** "el pico", "la lanza" (para los avisos). */
  art: "el" | "la";
  /** Clase del material de la cabeza (lo que el artesano escoge). */
  clase: "piedra" | "hueso" | "fibra" | "arcilla" | "cuero" | "madera" | "metal";
  /** Familia (regla 2): 0 herramientas, 1 recipientes, 2 ropa, 3 muebles. La costumbre se cuenta por familia. */
  fam: number;
  /** Saber (clave de `unlocks`) que hace falta para hacerla; "" = sin saber propio (la abre "tallar"). */
  clave: string;
  /** Qué hace: la palabra de "Lo que hace su uso". */
  uso: string;
}

export const FORMAS: readonly FormaDef[] = [
  { id: "pico", nombre: "pico", plural: "picos", art: "el", clase: "piedra", fam: 0, clave: "tallar", uso: "cava" },
  { id: "lanza", nombre: "lanza", plural: "lanzas", art: "la", clase: "piedra", fam: 0, clave: "tallar", uso: "caza" },
  { id: "azada", nombre: "azada", plural: "azadas", art: "la", clase: "piedra", fam: 0, clave: "tallar", uso: "siembra y escarda" },
  { id: "hoz", nombre: "hoz", plural: "hoces", art: "la", clase: "piedra", fam: 0, clave: "tallar", uso: "cosecha" },
  { id: "percutor", nombre: "percutor", plural: "percutores", art: "el", clase: "piedra", fam: 0, clave: "tallar", uso: "talla" },
  { id: "arpon", nombre: "arpón", plural: "arpones", art: "el", clase: "hueso", fam: 0, clave: "tallar", uso: "pesca" },
  { id: "cesto", nombre: "cesto", plural: "cestos", art: "el", clase: "fibra", fam: 1, clave: "tallar", uso: "junta" },
  { id: "vasija", nombre: "vasija", plural: "vasijas", art: "la", clase: "arcilla", fam: 1, clave: "vasijas", uso: "guarda" },
  { id: "odre", nombre: "odre", plural: "odres", art: "el", clase: "cuero", fam: 1, clave: "odre", uso: "lleva agua" },
  { id: "abrigo", nombre: "abrigo", plural: "abrigos", art: "el", clase: "cuero", fam: 2, clave: "ropa_cosida", uso: "abriga" },
  { id: "banco", nombre: "banco de trabajo", plural: "bancos de trabajo", art: "el", clase: "piedra", fam: 3, clave: "herramienta_dura", uso: "sostiene la pieza" },
  // Tramo 3 (agregar al final).
  { id: "mesa", nombre: "mesa", plural: "mesas", art: "la", clase: "madera", fam: 3, clave: "muebles_madera", uso: "junta a la mesa" },
  { id: "arcon", nombre: "arcón", plural: "arcones", art: "el", clase: "madera", fam: 3, clave: "muebles_madera", uso: "guarda lo de cada uno" },
  { id: "estante", nombre: "estante", plural: "estantes", art: "el", clase: "madera", fam: 3, clave: "muebles_madera", uso: "ordena" },
  // Fase 9, tramo 9c (agregar al final): armas y armaduras (ver ARMAS al final del archivo). Las de eras siguientes
  // quedan como datos sin abrir: su clave no la abre ningún saber de hoy.
  { id: "escudo", nombre: "rodela", plural: "rodelas", art: "la", clase: "cuero", fam: 2, clave: "parar", uso: "para el golpe" },
  { id: "casco", nombre: "casco", plural: "cascos", art: "el", clase: "cuero", fam: 2, clave: "parar", uso: "cubre la cabeza" },
  { id: "lanza_guerra", nombre: "lanza de guerra", plural: "lanzas de guerra", art: "la", clase: "piedra", fam: 0, clave: "caza_certera", uso: "golpea desde atrás del escudo" },
  { id: "maza", nombre: "maza", plural: "mazas", art: "la", clase: "piedra", fam: 0, clave: "tallar", uso: "golpea al que lleva casco" },
  { id: "honda", nombre: "honda", plural: "hondas", art: "la", clase: "fibra", fam: 1, clave: "honda", uso: "tira desde lo alto" },
  { id: "hacha_guerra", nombre: "hacha de guerra", plural: "hachas de guerra", art: "el", clase: "metal", fam: 0, clave: "bronce_armas", uso: "corta escudos" },
  { id: "hoja_dura", nombre: "hoja de filo duro", plural: "hojas de filo duro", art: "la", clase: "metal", fam: 0, clave: "agua_que_endurece", uso: "corta y no se mella" },
  { id: "carro_guerra", nombre: "carro de guerra", plural: "carros de guerra", art: "el", clase: "madera", fam: 3, clave: "rueda_rayos", uso: "carga en campo abierto" },
  // "Enfermería y zonas", tramo E2 (agregar al final): la tablilla y la muleta (E8, E-V4 y E-V6). Las cuenta la
  // enfermería en pilas (src/core/enfermeria/tratar.ts), no los arreglos de piezas de la elaboración.
  { id: "tablilla", nombre: "tablilla", plural: "tablillas", art: "la", clase: "madera", fam: 0, clave: "entablillar", uso: "sostiene el hueso derecho" },
  { id: "muleta", nombre: "muleta", plural: "muletas", art: "la", clase: "madera", fam: 0, clave: "entablillar", uso: "sostiene al cojo" },
  // Fase 8e, tramo C5d (agregar al final): el trofeo de caza (FORMA_TROFEO). No se hace: se trae de una bestia.
  { id: "trofeo", nombre: "trofeo", plural: "trofeos", art: "el", clase: "hueso", fam: 3, clave: "", uso: "se mira" },
  // Salas equipadas, parte 1 (2026-12-25, src/core/systems/salas.ts; agregar al final): el banco para sentarse y la
  // lámpara. No son piezas de la elaboración (no van a la repisa ni a la mano): las guarda la sala (FORMA_ASIENTO y
  // FORMA_LAMPARA, abajo, con sus escalones en ESCALONES).
  { id: "asiento", nombre: "banco", plural: "bancos", art: "el", clase: "piedra", fam: 3, clave: "", uso: "se sientan a la mesa" },
  { id: "lampara", nombre: "lámpara", plural: "lámparas", art: "la", clase: "piedra", fam: 3, clave: "", uso: "alumbra la sala" },
  // Taller y despensa completos (2026-12-25, systems/salas.ts; agregar al final): el tajo de piedra donde se apoya la
  // pieza al tallar (lo hace la sala sin saber pulir; el banco de piedra pulida de la elaboración cuenta igual) y el
  // anaquel de la despensa (losas sobre pilares que alejan la comida del suelo húmedo). Como el banco y la lámpara de
  // las salas, no van a la repisa ni a la mano (FORMA_TAJO y FORMA_ANAQUEL, abajo).
  { id: "tajo", nombre: "tajo", plural: "tajos", art: "el", clase: "piedra", fam: 3, clave: "", uso: "sostiene la pieza al tallar" },
  { id: "anaquel", nombre: "anaquel", plural: "anaqueles", art: "el", clase: "piedra", fam: 3, clave: "", uso: "guarda la comida lejos del suelo" },
  // Salas equipadas, parte 3 (2026-12-25, systems/salas.ts; agregar al final): la cama de madera, el armazón que levanta
  // el jergón del suelo (FORMA_CAMA, abajo). No es un objeto aparte: va debajo del jergón que ya existe.
  { id: "cama", nombre: "cama", plural: "camas", art: "la", clase: "madera", fam: 3, clave: "muebles_madera", uso: "levanta el jergón del suelo" },
];
/** Las formas de la enfermería (E2): índices de FORMAS. */
export const FORMA_TABLILLA = 22, FORMA_MULETA = 23;

/** Familias (regla 2) con costumbre en el tramo 2, y el título del oficio desde COSTUMBRE_TITULO piezas. */
export const FAMILIAS = ["herramientas", "recipientes", "ropa", "muebles"] as const;
export const NUM_FAM = 4;
/** Costumbre (regla 11): +1 desde 20 piezas de la familia, +2 desde 60, +3 desde 150. */
export const COSTUMBRE_DESDE = [20, 60, 150] as const;
export const COSTUMBRE_TITULO = 60;
/** Títulos del oficio por familia (masculino, femenino). */
export const TITULOS: readonly (readonly [string, string])[] = [
  ["tallador", "talladora"],
  ["alfarero", "alfarera"],
  ["costurero", "costurera"],
  ["picapedrero", "picapedrera"],
];

/**
 * Tinte de la cabeza en la mano (4 bits de A_GEAR; src/art/dwarf.ts lo pinta). 0 = el de siempre. En gris se separan
 * por luminancia en escalones de un cuarto (ficha §1): obsidiana 15 %, piedra común 45 %, cuarcita 70 %, hueso 85 %.
 */
export const enum Tinte {
  Ninguno = 0,
  Obsidiana = 1,
  Cuarcita = 2,
  Comun = 3,
  Parda = 4,
  Hueso = 5,
  Pulida = 6,
  Fibra = 7,
  Barro = 8,
  Cuero = 9,
}

export interface MaterialObjeto {
  id: string;
  /** "cuarcita", "basalto", "piedra" (en "pico de cuarcita"). */
  nombre: string;
  /** Puntos de mano del material (regla 5): escogido +2, común 0, malo −3. */
  puntos: number;
  /** La causa en la línea del porqué ("cuarcita escogida", "arenisca que se desgrana"). */
  causa: string;
  tinte: Tinte;
  /** Cuánto dura respecto de lo común (%): la obsidiana corta más y se quiebra. */
  dura: number;
  /** Material del mapa del que sale (Mat.None si no sale de una casilla). */
  mat: number;
  /** Raro de por sí (no se gasta solo nunca): ninguno en el tramo 1 salvo los que el lugar hace raros. */
  escogido: boolean;
  /**
   * Fase 8e, tramo C5 (agregado opcional): los materiales de criatura dicen de qué especie salen (índice de SPECIES;
   * −1 restos de una Grande), si son siempre pieza con nombre y su esencia para la magia (`MagiaCriaturasHook.esencia`).
   */
  sp?: number;
  conNombre?: boolean;
  esencia?: { de: string; n: number };
}

/** Materiales de objeto del tramo 1 (índice = id guardado). */
export const MATERIALES: readonly MaterialObjeto[] = [
  { id: "piedra", nombre: "piedra", puntos: 0, causa: "piedra común", tinte: Tinte.Comun, dura: 100, mat: Mat.None, escogido: false },
  { id: "obsidiana", nombre: "obsidiana", puntos: 2, causa: "obsidiana escogida", tinte: Tinte.Obsidiana, dura: 80, mat: Mat.Obsidiana, escogido: true },
  { id: "cuarcita", nombre: "cuarcita", puntos: 2, causa: "cuarcita escogida", tinte: Tinte.Cuarcita, dura: 110, mat: Mat.Cuarcita, escogido: true },
  { id: "basalto", nombre: "basalto", puntos: 0, causa: "basalto común", tinte: Tinte.Comun, dura: 100, mat: Mat.Basalto, escogido: false },
  { id: "pizarra", nombre: "pizarra", puntos: 0, causa: "pizarra común", tinte: Tinte.Comun, dura: 100, mat: Mat.Pizarra, escogido: false },
  { id: "diorita", nombre: "diorita", puntos: 0, causa: "diorita común", tinte: Tinte.Comun, dura: 100, mat: Mat.Diorita, escogido: false },
  { id: "gneis", nombre: "gneis", puntos: 0, causa: "gneis común", tinte: Tinte.Comun, dura: 100, mat: Mat.Gneis, escogido: false },
  { id: "lutita", nombre: "lutita", puntos: 0, causa: "lutita común", tinte: Tinte.Comun, dura: 100, mat: Mat.Lutita, escogido: false },
  { id: "dolomia", nombre: "dolomía", puntos: 0, causa: "dolomía común", tinte: Tinte.Comun, dura: 100, mat: Mat.Dolomia, escogido: false },
  { id: "esquisto", nombre: "esquisto", puntos: 0, causa: "esquisto común", tinte: Tinte.Comun, dura: 100, mat: Mat.Esquisto, escogido: false },
  { id: "marmol", nombre: "mármol", puntos: 0, causa: "mármol común", tinte: Tinte.Cuarcita, dura: 100, mat: Mat.Marmol, escogido: false },
  { id: "arenisca", nombre: "arenisca", puntos: -3, causa: "arenisca que se desgrana", tinte: Tinte.Parda, dura: 100, mat: Mat.Arenisca, escogido: false },
  { id: "conglomerado", nombre: "conglomerado", puntos: -3, causa: "conglomerado que se desgrana", tinte: Tinte.Parda, dura: 100, mat: Mat.Conglomerado, escogido: false },
  { id: "toba", nombre: "toba", puntos: -3, causa: "toba que se desgrana", tinte: Tinte.Parda, dura: 100, mat: Mat.Toba, escogido: false },
  { id: "caliza", nombre: "caliza", puntos: -3, causa: "caliza que se desgrana", tinte: Tinte.Parda, dura: 100, mat: Mat.Caliza, escogido: false },
  { id: "granito", nombre: "granito", puntos: -3, causa: "granito que no da filo", tinte: Tinte.Parda, dura: 100, mat: Mat.Granito, escogido: false },
  { id: "hueso", nombre: "hueso", puntos: 0, causa: "hueso común", tinte: Tinte.Hueso, dura: 100, mat: Mat.None, escogido: false },
  { id: "fibra", nombre: "fibra", puntos: 0, causa: "fibra común", tinte: Tinte.Fibra, dura: 100, mat: Mat.None, escogido: false },
  { id: "arcilla", nombre: "arcilla", puntos: 0, causa: "arcilla del lugar", tinte: Tinte.Barro, dura: 100, mat: Mat.Arcilla, escogido: false },
  { id: "barro", nombre: "barro", puntos: -3, causa: "barro con piedras", tinte: Tinte.Barro, dura: 100, mat: Mat.Barro, escogido: false },
  { id: "chamota", nombre: "arcilla con chamota", puntos: 2, causa: "arcilla con chamota escogida", tinte: Tinte.Barro, dura: 100, mat: Mat.None, escogido: false },
  // Tramo 2 (agregar al final).
  { id: "piel", nombre: "piel", puntos: 0, causa: "piel ahumada", tinte: Tinte.Cuero, dura: 100, mat: Mat.None, escogido: false },
  { id: "mimbre", nombre: "mimbre", puntos: 2, causa: "mimbre escogido", tinte: Tinte.Fibra, dura: 200, mat: Mat.None, escogido: false },
  // Tramo 3 (agregar al final): el cuero de la tina (E5) y la madera de la carpintería (E8).
  { id: "cuero", nombre: "cuero curtido", puntos: 2, causa: "cuero curtido en la tina", tinte: Tinte.Cuero, dura: 160, mat: Mat.None, escogido: false },
  { id: "madera", nombre: "madera", puntos: 0, causa: "madera seca", tinte: Tinte.Fibra, dura: 100, mat: Mat.None, escogido: false },
  // Ficha G32 (agregar al final): el abrigo de tela del telar (abriga y dura como el de piel; ahorra pieles crudas).
  { id: "tela", nombre: "tela", puntos: 0, causa: "tela del telar", tinte: Tinte.Fibra, dura: 100, mat: Mat.None, escogido: false },
  // Fase 9, tramo 9c (agregar al final): los metales de las armas de las eras siguientes (datos sin abrir hoy).
  { id: "bronce", nombre: "bronce", puntos: 2, causa: "bronce colado", tinte: 10 as Tinte, dura: 180, mat: Mat.None, escogido: false },
  { id: "acero", nombre: "acero de forja", puntos: 3, causa: "acero de forja templado en agua", tinte: 11 as Tinte, dura: 260, mat: Mat.None, escogido: false },
  // Fase 8e, tramo C5 (agregar al final): los materiales de criatura, en el orden de MATERIALES_CRIATURA
  // (src/content/criaturas.ts; la prueba de criaturas/oficios.test.ts los compara). La causa es su uso que no tiene otro;
  // `sp` es el índice de SPECIES (8 a 21; −1 de una Grande). Ninguno sale de una casilla ni es "escogido" del lugar.
  { id: "seda_velo", nombre: "seda de velo", puntos: 3, causa: "seda de velo, que no se pudre", tinte: Tinte.Fibra, dura: 240, mat: Mat.None, escogido: false, sp: 16 },
  { id: "cera_tambor", nombre: "cera de tambor", puntos: 0, causa: "cera de tambor, que sella", tinte: Tinte.Barro, dura: 100, mat: Mat.None, escogido: false, sp: 17 },
  { id: "quitina", nombre: "quitina", puntos: 2, causa: "placas de quitina, duras", tinte: Tinte.Cuero, dura: 200, mat: Mat.None, escogido: false, sp: 17 },
  { id: "cuerno_capas", nombre: "cuerno en capas", puntos: 2, causa: "cuerno en capas, que se parte en láminas", tinte: Tinte.Hueso, dura: 140, mat: Mat.None, escogido: false, sp: 9 },
  { id: "cuerno_arco", nombre: "cuerno en arco", puntos: 2, causa: "cuerno en arco, que se dobla sin quebrarse", tinte: Tinte.Hueso, dura: 160, mat: Mat.None, escogido: false, sp: 8 },
  { id: "cuerno_raiz", nombre: "cuerno de raíz", puntos: 1, causa: "cuerno de raíz, que agarra", tinte: Tinte.Hueso, dura: 140, mat: Mat.None, escogido: false, sp: 14 },
  { id: "piel_blanca", nombre: "piel blanca", puntos: 3, causa: "piel blanca de escarchón, la que más abriga", tinte: Tinte.Cuero, dura: 160, mat: Mat.None, escogido: false, sp: 10 },
  { id: "escama_placa", nombre: "escama en placa", puntos: 2, causa: "escama en placa de bocalodo", tinte: Tinte.Cuero, dura: 220, mat: Mat.None, escogido: false, sp: 12 },
  { id: "hiel", nombre: "hiel de bocalodo", puntos: 0, causa: "hiel de bocalodo, que apura la tina", tinte: Tinte.Ninguno, dura: 100, mat: Mat.None, escogido: false, sp: 12 },
  { id: "gastrolito", nombre: "gastrolito", puntos: 2, causa: "gastrolito pulido en el buche", tinte: Tinte.Pulida, dura: 200, mat: Mat.None, escogido: false, sp: 18, esencia: { de: "piedra", n: 1 } },
  { id: "hueso_suena", nombre: "hueso que suena", puntos: 3, causa: "hueso que suena, que avisa", tinte: Tinte.Hueso, dura: 120, mat: Mat.None, escogido: false, sp: 19, esencia: { de: "profundidad", n: 1 } },
  { id: "escama_no_arde", nombre: "escama que no arde", puntos: 3, causa: "escama que no arde", tinte: Tinte.Obsidiana, dura: 260, mat: Mat.None, escogido: false, sp: 20, esencia: { de: "fuego", n: 1 } },
  { id: "musgo_vivo", nombre: "musgo vivo", puntos: 0, causa: "musgo vivo de cornamusgo", tinte: Tinte.Fibra, dura: 100, mat: Mat.None, escogido: false, sp: 14 },
  { id: "pluma", nombre: "pluma de zahorillo", puntos: 1, causa: "pluma de zahorillo, que guía la flecha", tinte: Tinte.Fibra, dura: 100, mat: Mat.None, escogido: false, sp: 11 },
  { id: "cuerno_espiral", nombre: "cuerno espiral", puntos: 3, causa: "cuerno espiral de albadón", tinte: Tinte.Hueso, dura: 300, mat: Mat.None, escogido: false, sp: 21, conNombre: true, esencia: { de: "cielo", n: 2 } },
  { id: "crin_blanca", nombre: "crin blanca", puntos: 3, causa: "crin blanca de albadón", tinte: Tinte.Fibra, dura: 200, mat: Mat.None, escogido: false, sp: 21, conNombre: true, esencia: { de: "cielo", n: 1 } },
  { id: "restos_grande", nombre: "restos de una Grande", puntos: 3, causa: "restos de una Grande", tinte: Tinte.Hueso, dura: 300, mat: Mat.None, escogido: false, sp: -1, conNombre: true, esencia: { de: "sueno", n: 2 } },
  // Fase 10, tramo 10·0 (agregar al final; contrato en src/core/edades/api.ts, `METALES`): los metales del Bronce y del
  // Hierro que faltaban (bronce y acero ya están arriba). Datos sin abrir: nadie los hace hasta 10a y 10g. Tintes 12 a
  // 14 de A_GEAR, reservados (el bronce de arsénico usa el del bronce).
  { id: "cobre", nombre: "cobre", puntos: 1, causa: "cobre fundido", tinte: 12 as Tinte, dura: 140, mat: Mat.None, escogido: false },
  { id: "bronce_gris", nombre: "bronce gris", puntos: 1, causa: "bronce de la veta gris", tinte: 10 as Tinte, dura: 160, mat: Mat.None, escogido: false },
  { id: "hierro", nombre: "hierro", puntos: 2, causa: "hierro martillado", tinte: 13 as Tinte, dura: 220, mat: Mat.None, escogido: false },
  { id: "hierro_colado", nombre: "hierro colado", puntos: 0, causa: "hierro colado, que se quiebra", tinte: 14 as Tinte, dura: 120, mat: Mat.None, escogido: false },
];
export const MAT_PIEDRA = 0, MAT_HUESO = 16, MAT_FIBRA = 17, MAT_ARCILLA = 18, MAT_BARRO = 19, MAT_CHAMOTA = 20, MAT_PIEL = 21, MAT_MIMBRE = 22;
export const MAT_CUERO = 23, MAT_MADERA = 24, MAT_TELA = 25;
/** Fase 8e, tramo C5: el primer material de criatura (los 17 de MATERIALES_CRIATURA van de 28 a 44). */
export const MAT_CRIATURA_DESDE = 28;
/** Fase 10, tramo 10·0: el fin (sin incluir) de los materiales de criatura; desde aquí, los metales de las eras 3 a 6. */
export const MAT_CRIATURA_HASTA = 45;
export const MAT_COBRE = 45, MAT_BRONCE_GRIS = 46, MAT_HIERRO = 47, MAT_HIERRO_COLADO = 48;
/** Fase 8e, tramo C5c/C5d: los materiales de criatura que entran a las piezas (índices de MATERIALES). */
export const MAT_QUITINA = 30, MAT_PIEL_BLANCA = 34, MAT_ESCAMA_PLACA = 35, MAT_CUERNO_ESPIRAL = 42, MAT_CRIN_BLANCA = 43, MAT_RESTOS_GRANDE = 44;

/** Índice de material de objeto de una piedra del mapa (-1 si esa piedra no se talla). */
export const MATERIAL_DE_MAT: Readonly<Record<number, number>> = Object.fromEntries(
  MATERIALES.map((m, i) => [m.mat, i] as const).filter(([mat]) => mat !== Mat.None),
);

export interface GradoDef {
  nombre: string;
  /** Femenino ("buena", "fina"): concuerda con la forma. */
  fem: string;
  /** Marca en la tarjeta (regla 4): raya quebrada, nada, uno, dos y tres puntos, rombo. */
  marca: string;
  /** Duración relativa (%) y lo que hace su uso (% sobre lo de siempre). */
  dura: number;
  uso: number;
  /** Factor de valor del comercio (×100). */
  valor: number;
}

export const GRADOS: readonly GradoDef[] = [
  { nombre: "tosco", fem: "tosca", marca: "〰", dura: 60, uso: -10, valor: 60 },
  { nombre: "común", fem: "común", marca: "", dura: 100, uso: 0, valor: 100 },
  { nombre: "bueno", fem: "buena", marca: "•", dura: 130, uso: 5, valor: 150 },
  { nombre: "fino", fem: "fina", marca: "••", dura: 160, uso: 10, valor: 250 },
  { nombre: "de maestro", fem: "de maestro", marca: "•••", dura: 200, uso: 20, valor: 400 },
  { nombre: "obra", fem: "obra", marca: "◆", dura: 300, uso: 30, valor: 0 },
];

/** Tramos de desgaste (regla 7): nuevo, usado, gastado, por romperse. */
export const TRAMOS = ["nuevo", "usado", "gastado", "por romperse"] as const;
export const TRAMOS_FEM = ["nueva", "usada", "gastada", "por romperse"] as const;

/**
 * Las causas de la calidad (regla 5), en el orden fijo en que se desempatan. `PTS_*` es el índice en los seis puntos
 * guardados de cada pieza.
 */
export const PTS_NIVEL = 0, PTS_HERR = 1, PTS_LUGAR = 2, PTS_MAT = 3, PTS_ANIMO = 4, PTS_SUERTE = 5, PTS_COSTUMBRE = 6, PTS_MANO = 7;
/**
 * Ocho puntos desde el tramo 3 (la mano encendida, regla 6); el tramo 2 guardaba siete (la costumbre) y el 1, seis: lo
 * que falta cuenta 0.
 */
export const NUM_PTS = 8;
/** La mano encendida (regla 6, S6): lo que suma en cada una de sus próximas piezas, y cuántas. */
export const MANO_PTS = 3, MANO_PIEZAS = 3;

/** Puntos de la herramienta con que se hace (regla 5): sin ella −4; por grado. */
export const HERR_PUNTOS = [-2, 0, 1, 2, 3, 3] as const;
export const SIN_HERR = -4;

/** Umbrales de grado (regla 5): hasta 2 tosco; 3–8 común; 9–13 bueno; 14–18 fino; desde 19 de maestro con nivel 12. */
export const GRADO_DESDE = [3, 9, 14, 19] as const;
export const MAESTRO_NIVEL = 12;

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const fem = (f: number) => FORMAS[f]?.art === "la";
export const gradoDe = (f: number, g: number) => (fem(f) ? GRADOS[g].fem : GRADOS[g].nombre);
export const tramoDe = (f: number, t: number) => (fem(f) ? TRAMOS_FEM[t] : TRAMOS[t]);

/** Lo que se dice de cada causa en la línea del porqué. `v` es el valor; `who`, el nombre de pila del autor. */
export const CAUSA = {
  nivel: (who: string, nivel: number) => `las manos de ${who} (nivel ${nivel})`,
  herr: (g: number) => (g < 0 ? "sin percutor" : g === Grado.Tosco ? "un percutor tosco" : `su percutor ${GRADOS[g].nombre}`),
  lugar: (txt: string) => txt,
  animo: (v: number) => (v >= 2 ? "el buen ánimo" : v > 0 ? "el ánimo tranquilo" : v <= -3 ? "una crisis encima" : "el ánimo bajo"),
  /** Costumbre (regla 11): "la costumbre de 64 piezas". */
  costumbre: (n: number) => `la costumbre de ${n} piezas`,
  aguja: (g: number) => (g < 0 ? "sin aguja" : "su aguja de hueso"),
  /** Tramo 3: la mano encendida (regla 6). */
  mano: (who: string) => `la mano encendida de ${who}`,
};

/** Cómo se dice el lugar según sus puntos (contrato con obras.ts: −2 aire, 0 rincón, +1 taller, +2 completo). */
export const LUGAR_CAUSA: Readonly<Record<number, string>> = {
  [-2]: "tallado al aire, en el borde del fuego",
  [0]: "su rincón",
  [1]: "un taller de su oficio",
  [2]: "un taller completo",
};
export const LUGAR_COCER: Readonly<Record<number, string>> = {
  [-1]: "cocida en fosa, al aire",
  [0]: "cocida en su fosa",
  [1]: "la fosa junto al horno",
};

/** Lo que dice la suerte cuando movió el grado (regla 5). */
export const SUERTE = {
  sube: (f: number) => `Salió ${fem(f) ? "buena" : "bueno"} de casualidad.`,
  baja: (f: number, g: number) => (f === Forma.Vasija ? `Se rajó un poco al cocer: quedó ${gradoDe(f, g)}.` : `Se le saltó una lasca: quedó ${gradoDe(f, g)}.`),
};

/** "Le falta oficio para más" (fino que pudo ser de maestro sin nivel 12). */
export const FALTA_OFICIO = "Le falta oficio para más.";

/** Nombre de una pieza: "pico de cuarcita", "pico pulido de basalto", "cesto de fibra". */
export function nombrePieza(f: number, mat: number, pulida: boolean): string {
  const fd = FORMAS[f];
  const m = MATERIALES[mat];
  if (!fd || !m) return "herramienta";
  const pul = pulida ? (fd.art === "la" ? " pulida" : " pulido") : "";
  return `${fd.nombre}${pul} de ${m.nombre}`;
}

/** Textos de la elaboración (tarjetas, ficha, avisos, crónica). */
export const ELAB = {
  /** Ficha: "Lleva: pico de cuarcita, bueno, de Orla (usado)". */
  lleva: (pieza: string, grado: string, autor: string, tramo: string) => `Lleva: ${pieza}, ${grado}${autor ? `, de ${autor}` : ""} (${tramo})`,
  nada: "No lleva herramienta.",
  /** Línea 1 de la tarjeta de la pieza. */
  l1: (pieza: string, grado: string, marca: string, tramo: string) => `${cap(pieza)} · ${grado}${marca ? ` ${marca}` : ""} · ${tramo}`,
  /** Línea 3: quién y cuándo. */
  hecho: (who: string, anio: number) => `Hecho por ${who}, año ${anio}`,
  expedicion: "De las que trajo la expedición",
  ajena: "Vino de afuera: nadie aquí sabe repararla",
  atada: (n: number) => (n === 1 ? "Atada de nuevo una vez." : `Atada de nuevo ${n} veces.`),
  /** La línea del porqué: "Bueno: las manos de Orla (nivel 7) y cuarcita escogida. Le restó: tallado al aire." */
  porque: (grado: string, causas: string[], resto: string) =>
    `${cap(grado)}: ${causas.length ? causas.join(" y ") : "sin nada a favor"}.${resto ? ` Le restó: ${resto}.` : ""}`,
  // Repisa (G3).
  repisa: "Repisa de herramientas",
  repisaCuenta: (hay: number, pide: number) => `Herramientas: ${hay} de ${pide}`,
  repisaFormas: (partes: string[]) => partes.join(" · "),
  faltan: (n: number) => `Faltan ${n}: las tallan en ratos libres.`,
  sobran: "Llena: lo que sobra se puede tratar.",
  nadieTalla: (n: number, gastadas: number) => `Nadie sabe tallar: quedan ${n}${gastadas ? ` (${gastadas} gastadas)` : ""}.`,
  rara: (nombre: string, n: number) => `${cap(nombre)}: ${n} (rara aquí: se guarda)`,
  mejor: (grado: string, autor: string) => `La mejor, ${grado}${autor ? `, de ${autor}` : ""}.`,
  reserva: ["poco", "lo justo", "de sobra"] as const,
  reservaPorque: ["Poco: una por trabajador, sin repuesto.", "Lo justo: una por trabajador y una de repuesto cada cinco.", "De sobra: la mitad más; lo que sobra se puede tratar."] as const,
  reservaPorqueVasijas: ["Poco: cuatro de cada cinco de las que pide la despensa.", "Lo justo: una por cada 25 raciones crudas guardadas.", "De sobra: la mitad más, por si se rompen o para tratar."] as const,
  // Fosa y vasijas (G6).
  fosa: "Fosa de cocción",
  fosaCociendo: (who: string) => `${who} cuece una tanda: humea.`,
  fosaFria: "Fría: no hace falta cocer.",
  fosaOlvidada: "Fría: nadie recuerda cocer el barro.",
  fosaSinBarro: "Fría: no hay arcilla a mano (se usa barro con piedras).",
  vasijasPide: (hay: number, pide: number) => `Vasijas: ${hay} · la despensa pide ${pide}`,
  tiestos: "Tiestos",
  tiestosTexto: (n: number) => `${n} ${n === 1 ? "vasija rota" : "vasijas rotas"}. Molidos, son chamota: mejoran el barro nuevo.`,
  // Avisos (≤ 120).
  porRomperse: (forma: string, who: string, repara: boolean) =>
    `${cap(forma)} de ${who} está por romperse: ${repara ? "lo atan de nuevo esta tarde." : "nadie sabe repararlo."}`,
  rota: (forma: string, who: string) => `A ${who} se le rompió ${forma}.`,
  faltaReserva: (n: number, quienes: string) => `Faltan ${n} herramientas: hay ${quienes} a mano.`,
  raraLlega: (nombre: string) => `Encontraron ${nombre}: es rara aquí y se guarda.`,
  // Momentos (≤ 60) y crónica (≤ 100).
  momentoFina: (a: string) => `${a} talla la primera lasca fina de la colonia`,
  momentoMaestro: (a: string) => `${a} hace la primera pieza de maestro de la colonia`,
  cronicaFina: (a: string, pieza: string) => `${a} talló la primera pieza fina de la colonia: ${pieza}.`,
  cronicaMaestro: (a: string, pieza: string) => `${a} hizo la primera pieza de maestro de la colonia: ${pieza}.`,
  cronicaPrimera: (a: string, forma: string, nombre: string, trad: string) => `${a} hizo ${forma}, y le pusieron por nombre ${nombre} («${trad}»).`,
  cronicaFalta: (estacion: string, que: string) => `${estacion === "primavera" ? "La" : "El"} ${estacion} sin ${que}: la repisa estuvo vacía diez días.`,
  cronicaRotaMaestro: (a: string, pieza: string) => `Se rompió ${pieza} de ${a}, una pieza de maestro.`,

  // ------------------------------------------------------------------ tramo 2 y pendientes del tramo 1
  /** Al cinto y en el cuerpo (ficha). */
  cinto: (pieza: string, lleno: boolean, tramo: string) => `Al cinto: ${pieza}${lleno ? ", lleno" : ", vacío"} (${tramo})`,
  ropa: (pieza: string, grado: string, tramo: string) => `Abriga: ${pieza}, ${grado} (${tramo})`,
  /** La costumbre como título en la ficha ("Talladora: 64 piezas"). */
  titulo: (t: string, n: number) => `${t[0].toUpperCase()}${t.slice(1)}: ${n} piezas`,
  // Cuerda (G10).
  cuerda: (n: number) => (n === 1 ? "Cuerda: 1 rollo" : `Cuerda: ${n} rollos`),
  sinCuerda: "Sin cuerda: los mangos se atan con tiras de cuero.",
  // Resina (G11).
  resina: "Mango con resina: no se afloja con la humedad.",
  sinResina: "Mango atado con tendón: en lo húmedo se afloja.",
  humedo: (who: string) => `En la galería húmeda los mangos se aflojan: ${who} gasta su herramienta el doble.`,
  // Nasa (G9).
  nasaTramo: (t: string, mimbre: boolean) => `Nasa de ${mimbre ? "mimbre" : "fibra"} · ${t}`,
  nasaRemendada: (who: string) => `${who} remendó la nasa con un rollo de cuerda.`,
  nasaPorRomperse: (repara: boolean) => `La nasa está por romperse: ${repara ? "la remiendan al vaciarla." : "nadie sabe remendarla."}`,
  nasaRota: "Se deshizo la nasa: quedó un montoncito de fibra en la orilla.",
  // Pozal y odre (G7).
  pozal: (t: string) => `Pozal · ${t}`,
  pozalNuevo: "Le colgaron un pozal nuevo de cuero.",
  pozalPorRomperse: (cuero: boolean) => `El pozal del pozo está por romperse: ${cuero ? "van a coser otro de cuero." : "van a trenzar uno de fibra, que dura la mitad."}`,
  pozalRoto: "El pozal se rompió y no hay piel ni tallos para otro: el pozo riega pero no da de beber.",
  momentoOdre: (a: string) => `${a} sale con agua en un odre`,
  // Ropa (E1).
  faltanAbrigos: (n: number) => `Faltan ${n} ${n === 1 ? "abrigo" : "abrigos"} para el invierno: los cosen con piel y aguja de hueso.`,
  momentoAbrigo: (a: string) => `${a} cose el primer abrigo de la colonia`,
  momentoCanasto: (a: string) => `${a} vuelve del campo con el primer canasto lleno`,
  // Banco (muebles) y su carta.
  banco: "Banco de trabajo",
  bancoCarta: (a: string) => `${a} pide un banco de trabajo`,
  bancoTexto: (a: string) => `${a} talla en el suelo: con un banco de piedra pulida el taller queda completo y sus piezas salen mejor.`,
  bancoCausa: (a: string, n: number) => `${a} hizo ${n} piezas en un taller sin banco (le falta para ser completo).`,
  bancoOpciones: ["Sí, que lo tallen", "Ahora no"] as const,
  bancoSi: (a: string) => `Van a tallar el banco de ${a}: tres piedras y un día de trabajo.`,
  bancoNo: "No habrá banco por ahora: lo volverán a pedir en un año.",
  // Piezas con nombre (regla 8).
  nombre: (word: string, trad: string) => `«${word}» («${trad}»)`,
  marca: "Lleva la marca de su autor en el fondo.",
  estilo: (motivo: string) => `Estilo de la colonia: ${motivo}.`,
  dueno: (who: string) => `Es de ${who}.`,
  cronicaNombre: (a: string, pieza: string, word: string, trad: string) => `${a} hizo ${pieza}, y le pusieron por nombre ${word} («${trad}»).`,
  cronicaNombreRota: (pieza: string, word: string) => `Se rompió ${word}, ${pieza}.`,
  // Encargo (S5).
  encargo: (pieza: string, para: string, mejor: boolean) => `${pieza}${para ? ` para ${para}` : ""}${mejor ? " (lo mejor que se pueda)" : ""}`,
  encargoListo: (pieza: string, para: string) => `Terminaron el encargo: ${pieza}${para ? ` para ${para}` : ""}.`,
  encargoLleno: "Ya hay tres encargos: espera a que terminen uno.",
  encargoNoSabe: (forma: string) => `Nadie aquí sabe hacer ${forma}.`,
  // Libro de inventos.
  libroPrimer: (nombre: string, trad: string, who: string, anio: number) => `Primer objeto: ${nombre} («${trad}»), de ${who}, año ${anio}.`,
  libroHay: (n: number, plural: string, mejor: string) => `Hay ${n} ${plural}${mejor ? `; la mejor, ${mejor}` : ""}.`,

  // ------------------------------------------------------------------ tramo 3
  // Mano encendida (regla 6, S6). Momento ≤ 60; aviso y crónica ≤ 120.
  momentoMano: (a: string) => `${a} tiene la mano encendida`,
  manoAviso: (a: string, dias: number) => `${a} tiene la mano encendida: lleva ${dias} días contento en su oficio y sus próximas tres piezas saldrán mejor.`,
  manoFicha: (n: number) => `✨ Mano encendida: ${n === 1 ? "le queda una pieza" : `le quedan ${n} piezas`}.`,
  manoApaga: (a: string) => `Se le apagó la mano a ${a}.`,
  manoObra: "La mano encendida la volvió obra.",
  // Aprendiz formal (E10, regla 12d). Carta: título ≤ 31, texto ≤ 120.
  aprCarta: (m: string) => `${m} pide un aprendiz`,
  aprTexto: (m: string, a: string) => `Solo ${m} sabe hacer lo fino. Si le pasa algo, se pierde la mano: ¿le damos a ${a} de aprendiz?`,
  aprCausa: (m: string) => `${m} es la única de la colonia con oficio para lo fino (artesanía 5 o más).`,
  aprOpciones: ["Sí, que aprenda", "Ahora no"] as const,
  aprSi: (m: string, a: string) => `${a} trabaja ahora junto a ${m}: aprende más rápido y firma con la marca del taller.`,
  aprNo: "Nadie toma aprendiz por ahora: lo volverán a pedir en un año.",
  momentoAprendiz: (m: string, a: string) => `${m} toma a ${a} de aprendiz`,
  cronicaAprendiz: (m: string, a: string) => `${m} tomó a ${a} de aprendiz en el taller.`,
  fichaAprendiz: (m: string) => `🧑‍🏭 Aprendiz de ${m}.`,
  fichaMaestroDe: (a: string) => `🧑‍🏭 Enseña a ${a}.`,
  fichaJuega: (que: string) => `🧸 Juega a hacer ${que} junto al taller.`,
  juguetes: ["herramientitas de palo", "vasijitas de barro", "ropitas de trapo", "banquitos de piedra"] as const,
  hechoTaller: (who: string, m: string, anio: number) => `Hecho por ${who}, aprendiz de ${m}, año ${anio}`,
  // Pieza de prueba y título de maestro (E17, regla 12e).
  pruebaCarta: (a: string) => `${a} quiere su pieza de prueba`,
  pruebaTexto: (a: string, n: number) => `Lleva ${n} piezas hechas. Pide la mejor piedra para mostrar que es maestro: si sale fina o mejor, lo será.`,
  pruebaCausa: (a: string, nivel: number, n: number) => `${a} tiene artesanía ${nivel} y ${n} piezas de su oficio.`,
  pruebaOpciones: ["Dale lo mejor", "Que espere"] as const,
  pruebaSi: (a: string) => `${a} hará su pieza de prueba con lo mejor que haya.`,
  pruebaNo: (a: string) => `${a} esperará un año para su pieza de prueba.`,
  momentoPrueba: (a: string) => `${a} presenta su pieza de prueba`,
  pruebaOk: (a: string, pieza: string) => `${a} presentó su pieza de prueba (${pieza}) y la colonia le dio el título de maestría.`,
  pruebaMal: (a: string, grado: string) => `La pieza de prueba de ${a} salió ${grado}: lo volverá a intentar en un año.`,
  cronicaPruebaOk: (a: string, pieza: string, word: string) => `${a} presentó su pieza de prueba, ${pieza} llamada ${word}, y recibió el título de maestría.`,
  cronicaPruebaMal: (a: string, grado: string) => `La pieza de prueba de ${a} salió ${grado}; todavía no tiene el título de maestría.`,
  maestroTitulo: (t: string) => `Maestra ${t}`.replace("Maestra tallador", "Maestro tallador").replace("Maestra alfarero", "Maestro alfarero").replace("Maestra costurero", "Maestro costurero").replace("Maestra picapedrero", "Maestro picapedrero"),
  prueba: "Pieza de prueba: queda en el taller con su nombre.",
  cronicaObraMano: (a: string, pieza: string, word: string, trad: string) => `Con la mano encendida, ${a} hizo ${pieza}, y le pusieron por nombre ${word} («${trad}»): una obra.`,
  // La obra del arrebato (regla 6): una forma de su familia, con el material de su oficio.
  obraArrebato: (pieza: string) => `Obra de un arrebato: ${pieza}.`,
  expuesta: "Está a la vista en el taller: no se gasta ni se presta.",
  // Pérdida de una pieza con nombre (regla 8).
  cronicaNombrePerdida: (pieza: string, word: string, who: string) => `${who} perdió ${word}, ${pieza}.`,
};

/** Motivos del estilo de una cultura (regla 9), de su semilla. */
export const MOTIVOS = ["espirales", "zigzag", "puntos", "ondas", "rombos", "cuerda"] as const;

/**
 * Tramo 3 (E5 a E8): curtido, huso, telar y carpintería. Los oficios de los ratos libres y del taller, con lo que dicen
 * sus tarjetas, la ficha, los momentos y la crónica. Límites: tarjeta 52 letras por línea; aviso 120.
 */
export const OFICIOS = {
  // E5 · la tina de curtir (objeto OBJ_TINA), lejos de las camas por el olor.
  tina: "Tina de curtir",
  tinaCurtiendo: (n: number, dias: number) => `${n === 1 ? "Una piel" : `${n} pieles`} en la tina: ${dias === 1 ? "falta un día" : `faltan ${dias} días`}.`,
  tinaSeca: "La tina está seca: espera pieles de sobra (tres o más).",
  tinaOlvidada: "Nadie recuerda cómo curtir: la tina quedó seca y el cuero se vuelve a pudrir.",
  cueroHay: (n: number) => `Cuero curtido: ${n} ${n === 1 ? "pieza" : "piezas"} (odres y abrigos que duran más).`,
  tinaOlor: "Huele fuerte: la pusieron lejos de las camas.",
  momentoCuero: (n: string) => `${n} saca el primer cuero curtido de la tina`,
  cronicaCuero: (n: string) => `${n} sacó de la tina el primer cuero curtido de la colonia.`,
  // E6 · el huso, en ratos libres.
  fichaHila: "🧶 Hila con el huso en sus ratos libres.",
  momentoHilo: (n: string) => `${n} hila el primer ovillo`,
  hiloHay: (n: number) => `Ovillos de hilo: ${n}.`,
  // E7 · el telar de pesas (objeto OBJ_TELAR).
  telar: "Telar de pesas",
  telarTeje: (who: string) => `${who} teje de pie frente a las pesas.`,
  telarQuieto: "Quieto: espera cuatro ovillos para una tela.",
  telarOlvidado: "Nadie recuerda cómo tejer: la tela quedó a medio hacer.",
  telaHay: (n: number) => `Telas: ${n}.`,
  mantas: (n: number, camas: number) => `Mantas: ${n} de ${camas} ${camas === 1 ? "cama" : "camas"}.`,
  momentoTela: (n: string) => `${n} corta la primera tela del telar`,
  cronicaTela: (n: string) => `${n} cortó la primera tela del telar de pesas.`,
  // E8 · carpintería y muebles.
  momentoMesa: (n: string) => `${n} termina la primera mesa de la colonia`,
  fichaCarpintero: "🪚 Hace muebles en sus ratos libres.",
  muebleEn: "Está en su cuarto: suma a la calidad del cuarto.",
  calidadMuebles: (que: string) => `muebles de madera (${que})`,
  calidadMantas: "mantas de tela en las camas",
  // Hecho a mano (la pestaña del almacén).
  hechoTitulo: "✋ Hecho a mano",
  familia: ["🔨 Herramientas", "🏺 Recipientes", "🧥 Ropa", "🪑 Muebles"] as const,
  conNombre: "Piezas con nombre",
  reservaDe: (hay: number, pide: number) => `${hay} de ${pide}`,
  sinPiezas: "Todavía nada.",
  oficiosTitulo: "Del taller",
  // La tarjeta del taller.
  tallerAhora: (who: string, que: string) => `Ahora: ${who} hace ${que}.`,
  tallerQuieto: "Ahora: nadie trabaja aquí.",
  tallerFalta: (que: string) => `Le falta para hacer mejor: ${que}.`,
  tallerCompleto: "Tiene todo para hacer lo mejor.",
  // Cartas de los artesanos (regla 13): piden material o lugar, con su causa; se responden solas.
  cartaMaterial: (who: string) => `${who} pide piedra buena`,
  cartaMaterialTexto: (who: string, mat: string) => `${who} dice que con ${mat} le saldría mejor. ¿Le guardamos la que salga para su próxima pieza?`,
  cartaMaterialCausa: (who: string, n: number) => `${who} tiene artesanía ${n} y talla con piedra común.`,
  cartaMaterialOpciones: ["Guárdensela", "Que use la común"] as const,
  cartaMaterialSi: (who: string, mat: string) => `La próxima ${mat} que salga es para ${who}.`,
  cartaMaterialNo: (who: string) => `${who} sigue con la piedra común.`,
  // Ficha G32: quien cuida la tina (delantal) y lo que lleva puesto, con su material.
  fichaCurte: (n: number, dias: number) => `🟫 Cuida la tina de curtir: ${n === 1 ? "una piel" : `${n} pieles`}, ${dias <= 1 ? "falta un día" : `faltan ${dias} días`}.`,
  conAbarcas: " y abarcas",
};

/** Los motivos dibujados (el estilo de la cultura en los sprites): índice de MOTIVOS y su color preferido. */
export const ESTILO_COLORES = ["#b8742e", "#7a9a3a", "#3a7a9a", "#9a3a5a", "#c9a43a", "#6a5a9a"] as const;

// ------------------------------------------------------------------ Fase 9, tramo 9c: armas y armaduras
/**
 * Fase 9, tramo 9c (fichas W1, W2, W3 y W17 de "Fase 9: guerra y diplomacia" en docs/diseno.md; decisión "Fase 9,
 * tramo 9c: armas y armaduras" en docs/decisiones.md). Las armas son formas como las herramientas (material, grado,
 * autor, desgaste, ataduras): ids 14 en adelante de FORMAS. NUM_FORMAS sigue en 14 (las herramientas y lo de la
 * economía de siempre); las armas las maneja src/core/elaboracion/armas.ts. Texto propio.
 */
export const enum Arma {
  Escudo = 14,
  Casco = 15,
  LanzaGuerra = 16,
  Maza = 17,
  Honda = 18,
  HachaGuerra = 19,
  HojaDura = 20,
  CarroGuerra = 21,
}
/** La primera forma de arma (las de antes son herramientas, recipientes, ropa y muebles). */
export const ARMAS_DESDE = 14;
export const MAT_BRONCE = 26, MAT_ACERO = 27;
/** Tinte de las armas de metal (4 bits de A_GEAR; tres/modelos/colono.ts los pinta). */
export const TINTE_BRONCE = 10, TINTE_ACERO = 11;

export interface ArmaDef {
  /** Forma (índice de FORMAS). */
  f: number;
  /** Dónde se lleva: el arma en la mano derecha, el escudo en la izquierda, el casco en la cabeza; el carro, aparte. */
  hueco: "arma" | "escudo" | "casco" | "carro";
  /** Puntos de ataque y de defensa de una común nueva (ArmasHook: 0..30; formula.ts los suma a la fuerza). */
  ataque: number;
  defensa: number;
  /** Lo que dura (días de guardia o golpes recibidos) una común de material común. */
  dura: number;
  /** Lo que tiene de propio en el choque, en palabras (la causa y el "¿Por qué?"; 9b lo usa con `detalle`). */
  rinde: string;
  /** Era en que entra su mecánica (fase 10): hasta entonces es un dato sin abrir que nadie hace. */
  futura?: string;
  /** Mano del 3D (MANO_ARMA de protocol.ts), si se lleva en la mano. */
  mano: number;
}

/** Las armas y armaduras (índice = forma − ARMAS_DESDE). Agregar al final. */
export const ARMAS: readonly ArmaDef[] = [
  { f: Arma.Escudo, hueco: "escudo", ataque: 0, defensa: 8, dura: 90, rinde: "para el golpe grave", mano: 0 },
  { f: Arma.Casco, hueco: "casco", ataque: 0, defensa: 4, dura: 140, rinde: "cubre la cabeza", mano: 0 },
  { f: Arma.LanzaGuerra, hueco: "arma", ataque: 9, defensa: 0, dura: 120, rinde: "rinde en la boca angosta: golpea desde atrás del escudo", mano: 35 },
  { f: Arma.Maza, hueco: "arma", ataque: 8, defensa: 0, dura: 160, rinde: "rinde contra quien lleva casco", mano: 34 },
  { f: Arma.Honda, hueco: "arma", ataque: 5, defensa: 0, dura: 60, rinde: "tira antes de que lleguen, desde lo alto", mano: 33 },
  { f: Arma.HachaGuerra, hueco: "arma", ataque: 13, defensa: 0, dura: 180, rinde: "corta escudos", futura: "bronce", mano: 36 },
  { f: Arma.HojaDura, hueco: "arma", ataque: 18, defensa: 0, dura: 400, rinde: "corta y casi no se mella", futura: "hierro", mano: 37 },
  { f: Arma.CarroGuerra, hueco: "carro", ataque: 20, defensa: 4, dura: 200, rinde: "carga en campo abierto; en la galería no sirve", futura: "bronce", mano: 0 },
];
export const armaDe = (f: number): ArmaDef | undefined => (f >= ARMAS_DESDE ? ARMAS[f - ARMAS_DESDE] : undefined);

/** Defensa del escudo y del casco según su material (rodela de mimbre, de piel, de cuero curtido, de bronce). */
export const DEFENSA_MAT: Readonly<Record<number, number>> = { [MAT_FIBRA]: 5, [MAT_MIMBRE]: 6, [MAT_PIEL]: 7, [MAT_CUERO]: 9, [MAT_BRONCE]: 12, [MAT_QUITINA]: 10, [MAT_ESCAMA_PLACA]: 11 };
export const DEFENSA_CASCO: Readonly<Record<number, number>> = { [MAT_PIEL]: 3, [MAT_CUERO]: 4, [MAT_BRONCE]: 7, [MAT_ACERO]: 8, [MAT_QUITINA]: 5, [MAT_ESCAMA_PLACA]: 6 };
/** Lo que vale como arma la herramienta del trabajo, sin arma de verdad (forma → puntos). */
export const HERR_COMO_ARMA: Readonly<Record<number, number>> = { [Forma.Lanza]: 4, [Forma.Arpon]: 3, [Forma.Pico]: 3, [Forma.Percutor]: 2, [Forma.Hoz]: 2, [Forma.Azada]: 1 };

/** Escudo y casco en A_GEAR cuando la mano es un arma (bits 10–11 y 12–13): 0 nada, 1 mimbre o fibra, 2 piel o cuero, 3 bronce. */
export const escudoVista = (mat: number): number => (mat === MAT_BRONCE ? 3 : mat === MAT_PIEL || mat === MAT_CUERO || mat >= MAT_CRIATURA_DESDE ? 2 : 1);
/** Casco: 1 piel, 2 cuero curtido, 3 metal (C5c: la quitina y la escama, como el cuero; su color lo da `placaVista`). */
export const cascoVista = (mat: number): number => (mat === MAT_BRONCE || mat === MAT_ACERO ? 3 : mat === MAT_CUERO || mat >= MAT_CRIATURA_DESDE ? 2 : 1);

/**
 * "Armar a todos" (regla 7 y regla 15 de la elaboración): lo decide el jugador. Sube la fuerza, la tensión y los
 * accidentes. Frenos por dificultad (un juego desquiciado, 2026-12-24: más cortes en clásico y en Desquiciado): por
 * mil por día y por armado de un corte leve, y lo que pesa en el ánimo.
 */
export const ARMAR_FRENOS: Readonly<Record<"calmo" | "clasico" | "caotico", { accidentePm: number; tension: boolean }>> = {
  calmo: { accidentePm: 0, tension: true },
  clasico: { accidentePm: 6, tension: true },
  caotico: { accidentePm: 14, tension: true },
};

/** Textos de las armas (tarjeta del estante, ficha, avisos ≤ 120, momentos ≤ 60, crónica ≤ 100). */
export const ARMAS_TXT = {
  armero: "Estante de armas",
  cuenta: (hay: number, pide: number) => `Armas: ${hay} de ${pide}`,
  nadie: "Nadie las lleva hoy: esperan en el estante.",
  llevan: (n: number) => (n === 1 ? "Una persona va armada." : `${n} personas van armadas.`),
  faltan: (n: number) => `Faltan ${n}: las hacen quienes tallan y cosen, después de las herramientas.`,
  sobran: "Alcanzan para todos los que se arman.",
  sinPedido: "En paz nadie las pide: la guardia y los reclutados se arman aquí.",
  reservaPorque: [
    "Poco: un arma para cada uno que se arma, sin escudo.",
    "Lo justo: arma y rodela para cada uno, casco para la guardia y una de repuesto cada cinco.",
    "De sobra: arma, rodela y casco para todos, y la mitad más de repuesto.",
  ] as const,
  armarSi: "Armar a todos",
  armarNo: "Que solo se arme la guardia",
  armarPorque: "Cada adulto lleva un arma: más fuerza, pero se nota la tensión y hay más cortes.",
  armarOn: "Todos los adultos van armados.",
  armarDicho: (on: boolean) => (on ? "Todos los adultos se arman: buscan su arma en el estante." : "Las armas vuelven al estante: solo se arma la guardia."),
  ficha: (partes: string[]) => `⚔ Lleva: ${partes.join("; ")}.`,
  /** "lanza de guerra de basalto, buena (usada)". */
  parte: (pieza: string, grado: string, tramo: string) => `${pieza}, ${grado} (${tramo})`,
  causaHerr: (pieza: string) => `con ${pieza} del trabajo`,
  accidente: (who: string, arma: string) => `${who} se cortó con ${arma}: herida leve. Andar todos armados trae estos cortes.`,
  accidenteOrigen: (arma: string) => `un corte con ${arma}`,
  // La historia (W1): el escudo que paró un golpe de muerte tiene nombre y se hereda.
  salvoGloss: (n: string) => `el que salvó a ${n}`,
  momentoSalvo: (n: string) => `${n} para el golpe con la rodela`,
  cronicaSalvo: (n: string, pieza: string, w: string) => `La rodela de ${n} paró un golpe de muerte: ${pieza}, que desde entonces llaman ${w}.`,
  momentoPrimera: (a: string, arma: string) => `${a} termina ${arma}`,
};

// ─── Fase 8e, tramos C5c y C5d: lo de las criaturas en las piezas (decisión "C5b, C5c y C5d" del 2026-12-24) ───────

/**
 * C5c: el abrigo de piel blanca de escarchón (dos pieles, como el de piel) suma estos puntos de material a los suyos
 * (+3): en la tabla "Materiales de criatura" es "+1 grado". Se dicen como la causa del material.
 */
export const ABRIGO_BLANCO_PTS = 5;
/** C5c: pieles blancas que pide un abrigo; placas que pide una rodela o un casco de quitina o de escama. */
export const ABRIGO_BLANCO_PIELES = 2, PLACAS_PIEZA = 1;
/** C5c: la vista de una placa de criatura en la rodela o el casco (0 ninguna, 1 quitina, 2 escama en placa). */
export const placaVista = (mat: number): number => (mat === MAT_QUITINA ? 1 : mat === MAT_ESCAMA_PLACA ? 2 : 0);

/**
 * C5d: el trofeo de caza (forma al final de FORMAS: 24). Lo que se trae de una bestia y es siempre pieza con nombre
 * (`conNombre`: el cuerno espiral y la crin blanca del albadón, los restos de una Grande). Queda EXPUESTO en la repisa:
 * no se usa, no se gasta ni se da; tiene dueño (quien la cazó) y se hereda.
 */
export const FORMA_TROFEO = 24;

export const PIEZAS_CRIATURA = {
  /** La causa que se lee en la tarjeta del abrigo de piel blanca (en lugar de la de la piel ahumada). */
  abrigoBlanco: "Abriga más que ninguno: piel blanca de escarchón.",
  /** La línea de la ficha del colono cuando la rodela o el casco es de placas de criatura. */
  placas: (mat: string) => `Placas de ${mat}: paran más que el cuero.`,
  /** Primera vez (registro). */
  primerAbrigo: (quien: string) => `${quien} cosió el primer abrigo de piel blanca: es el que más abriga.`,
  primeraPlaca: (quien: string, pieza: string) => `${quien} armó ${pieza}: placas que paran más que el cuero.`,
  /** El trofeo (tarjeta, crónica ≤ 100, registro, momento ≤ 60). */
  trofeoExtra: (quien: string, de: string, año: number) => `Lo trajo ${quien} de ${de}, el año ${año}. No se usa ni se da: se mira.`,
  cronicaTrofeo: (quien: string, pieza: string, de: string, w: string) => `${quien} trajo de ${de} ${pieza}: la colonia lo llamó ${w}.`,
  cronicaRestos: (quien: string, pieza: string, w: string) => `${quien} dio el golpe y la colonia guardó ${pieza}: los llamó ${w}.`,
  registroTrofeo: (quien: string, pieza: string, w: string) => `${quien} cuelga en la repisa ${pieza}: lo llaman ${w}.`,
  momentoTrofeo: (quien: string) => `${quien} trae su trofeo`,
  deAlbadon: "la caza de un albadón",
  deGrande: (n: string) => `la caída de ${n}`,
  /** Lo que quiere decir el nombre de los restos de una Grande (y de donde la tarjeta saca a quién fueron). */
  huesosDe: (n: string) => `los huesos de ${n}`,
  HUESOS: "los huesos de ",
  /** El trofeo dicho en la crónica y el registro: "el cuerno espiral", "la crin blanca", "los restos de Zadriyi". */
  dicho: (id: string, grande?: string) =>
    id === "cuerno_espiral" ? "el cuerno espiral" : id === "crin_blanca" ? "la crin blanca" : `los restos de ${grande ?? "una Grande"}`,
};

/**
 * Fase 8e, tramo C5e: la raspadura del trofeo para la olla (criaturas/piezas.ts y magia/mezcla.ts). Cada raspadura
 * baja la vida de la pieza un paso (`RASPA_PASO`): así queda guardada en la pieza misma, sin bloque nuevo, y nunca
 * llega a "por romperse" (después de la última queda en la mitad). `raspadurasDe` las cuenta desde la vida que queda.
 */
export const RASPA_TOPE = 3;
export const raspaPaso = (max: number, n: number): number => Math.max(1, Math.floor(max / (2 * Math.max(1, n))));
export const raspadurasDe = (dur: number, max: number, n: number): number =>
  Math.max(0, Math.min(RASPA_TOPE, Math.round(Math.max(0, max - dur) / raspaPaso(max, n))));
export const TROFEO_RASPA = {
  /** La línea de la tarjeta del trofeo raspado (≤ 80). */
  tarjeta: (r: number, quedan: number) =>
    quedan > 0 ? `Raspado ${r === 1 ? "1 vez" : `${r} veces`} para la olla: le queda para ${quedan}.` : "Raspado del todo: ya no da esencia.",
  /** Lo que la olla saca del trofeo: "raspadura del cuerno espiral Xyz". */
  material: (dicho: string, w: string) => `raspadura de${dicho.startsWith("el ") ? "l " + dicho.slice(3) : " " + dicho}${w ? ` ${w}` : ""}`,
};

// ------------------------------------------------------------------ salas equipadas (parte 1, 2026-12-25)

/** Las formas nuevas de las salas (índices de FORMAS): el banco para sentarse y la lámpara. */
export const FORMA_ASIENTO = 25, FORMA_LAMPARA = 26;
/** Taller y despensa completos (2026-12-25): el tajo del taller y el anaquel de la despensa. */
export const FORMA_TAJO = 27, FORMA_ANAQUEL = 28;
/** Salas equipadas, parte 3 (2026-12-25): la cama de madera (el armazón debajo del jergón). */
export const FORMA_CAMA = 29;

/** La clase de un material de objeto (lo que dice en qué escalón está una pieza). */
export function claseDeMat(mat: number): FormaDef["clase"] {
  if (mat >= 0 && mat <= 15) return "piedra";
  if (mat === MAT_HUESO) return "hueso";
  if (mat === MAT_FIBRA || mat === MAT_MIMBRE || mat === MAT_TELA) return "fibra";
  if (mat === MAT_ARCILLA || mat === MAT_BARRO || mat === MAT_CHAMOTA) return "arcilla";
  if (mat === MAT_PIEL || mat === MAT_CUERO) return "cuero";
  if (mat === MAT_MADERA) return "madera";
  return mat >= MAT_CRIATURA_DESDE && mat < MAT_CRIATURA_HASTA ? "hueso" : "metal";
}

/** Un escalón de una pieza de sala: la clase de su material, el saber que lo abre ("" = desde el principio) y su nombre. */
export interface EscalonDef {
  clase: FormaDef["clase"];
  saber: string;
  nombre: string;
  /**
   * Parte 5 ("Del Bronce en adelante", 2026-12-26): los materiales que marcan justo este escalón (la lámpara de bronce,
   * el tajo con piezas de hierro). Sin `mats`, el escalón se reconoce por la clase del material. Dos escalones de la
   * misma clase sin `mats` (la madera y la madera torneada) solo se distinguen por el escalón que guarda la pieza.
   */
  mats?: readonly number[];
}

/**
 * Los escalones de lo que equipa las salas (docs: "Colonia Enana: salas equipadas y confort", tabla "Los escalones de
 * cada cosa"). Tres como mucho; subir depende de lo que la colonia sabe, no del nombre de la era. La parte 1 solo hacía
 * el primero (piedra); la parte 3 ("Mejorar hasta el Asentamiento", 2026-12-25) hace también la madera (con "Madera que
 * encaja") y la lámpara de barro cocido (con "Barro cocido"), y la cama de madera debajo del jergón.
 */
export const ESCALONES: Readonly<Record<number, readonly EscalonDef[]>> = {
  // Parte 5: el tercer escalón de la mesa, los bancos y la cama es la madera torneada ("Arco que gira", clave
  // `madera_torneada`, que sigue en SABER_FUTURO: nadie lo indaga todavía); el del arcón, los herrajes de hierro
  // ("Golpe que limpia", `forja`, del Hierro); la lámpara de bronce ("bronce", del Bronce) y la blanca ("Luz sin fuego",
  // clave `lampara`, del Rayo); el tajo con piezas de bronce y de hierro; la vasija vidriada (`vidriado`, en SABER_FUTURO)
  // y de vidrio ("Aliento que da forma", `soplado`, del Hierro).
  [Forma.Mesa]: [
    { clase: "piedra", saber: "", nombre: "de piedra" },
    { clase: "madera", saber: "muebles_madera", nombre: "de madera" },
    { clase: "madera", saber: "madera_torneada", nombre: "de madera torneada" },
  ],
  [Forma.Arcon]: [
    { clase: "piedra", saber: "", nombre: "de piedra" },
    { clase: "madera", saber: "muebles_madera", nombre: "de madera" },
    { clase: "madera", saber: "forja", nombre: "con herrajes de hierro" },
  ],
  [FORMA_ASIENTO]: [
    { clase: "piedra", saber: "", nombre: "de piedra" },
    { clase: "madera", saber: "muebles_madera", nombre: "de madera" },
    { clase: "madera", saber: "madera_torneada", nombre: "de madera torneada" },
  ],
  [FORMA_LAMPARA]: [
    { clase: "piedra", saber: "", nombre: "cuenco de piedra" },
    { clase: "arcilla", saber: "vasijas", nombre: "de barro cocido" },
    { clase: "metal", saber: "bronce", nombre: "de bronce", mats: [MAT_BRONCE, MAT_BRONCE_GRIS] },
    // "Luz sin fuego" abre la clave `lampara` (la de la lámpara del Rayo: su otra clave no la lee nadie).
    { clase: "metal", saber: "lampara", nombre: "blanca", mats: [MAT_COBRE] },
  ],
  [FORMA_TAJO]: [
    { clase: "piedra", saber: "", nombre: "de piedra" },
    { clase: "metal", saber: "bronce", nombre: "con piezas de bronce", mats: [MAT_BRONCE, MAT_BRONCE_GRIS] },
    { clase: "metal", saber: "forja", nombre: "con piezas de hierro", mats: [MAT_HIERRO] },
  ],
  [Forma.Vasija]: [
    { clase: "arcilla", saber: "vasijas", nombre: "de barro" },
    { clase: "arcilla", saber: "vidriado", nombre: "vidriada" },
    { clase: "arcilla", saber: "soplado", nombre: "de vidrio" },
  ],
  [FORMA_ANAQUEL]: [
    { clase: "piedra", saber: "", nombre: "de piedra" },
    { clase: "madera", saber: "muebles_madera", nombre: "de madera" },
  ],
  // El jergón solo (o el nicho) es el primero; la cama de madera, el segundo; la torneada, el tercero (parte 5).
  [FORMA_CAMA]: [
    { clase: "fibra", saber: "", nombre: "jergón en el suelo" },
    { clase: "madera", saber: "muebles_madera", nombre: "de madera" },
    { clase: "madera", saber: "madera_torneada", nombre: "torneada" },
  ],
};

/**
 * El escalón de una pieza por su forma y material (0 si la forma no tiene escalones o el material no está). Parte 5: el
 * material que marca un escalón (`mats`) manda; si no, el primero de su clase (la madera torneada, la vasija vidriada y
 * la de vidrio los guarda la pieza: no se deducen del material).
 */
export function escalonDe(f: number, mat: number): number {
  const es = ESCALONES[f];
  if (!es) return 0;
  for (let k = es.length - 1; k > 0; k--) if (es[k].mats?.includes(mat)) return k;
  const c = claseDeMat(mat);
  const k = es.findIndex((e) => e.clase === c && !e.mats);
  return k < 0 ? 0 : k;
}

/** El escalón más alto que la colonia sabe hacer de la forma `f` (`sabe(clave)` del saber). */
export function mejorEscalon(f: number, sabe: (clave: string) => boolean): number {
  const es = ESCALONES[f];
  if (!es) return 0;
  let k = 0;
  for (let j = 1; j < es.length; j++) if (es[j].saber && sabe(es[j].saber)) k = j;
  return k;
}

/**
 * El único comparador de piezas de sala: escalón primero, grado después. > 0 si `a` es mejor que `b`, 0 si iguales.
 * Lo usan la sala (¿cambiar esta por la nueva?) y el confort (¿al día con lo que saben hacer?).
 */
export function comparaPieza(a: { esc: number; g: number }, b: { esc: number; g: number }): number {
  return a.esc !== b.esc ? a.esc - b.esc : a.g - b.g;
}

/**
 * Parte 3 ("Mejorar hasta el Asentamiento"): ¿vale cambiar `vieja` por `nueva`? Con el mismo comparador: un escalón más
 * alto, o en el mismo escalón al menos `grados` mejor ("dos grados mejor, como de tosca a buena"; por una mejora chica
 * no se cambia nada). Lo usan las salas (mesas, lámparas, camas) y las herramientas de la repisa.
 */
export function valeCambiar(nueva: { esc: number; g: number }, vieja: { esc: number; g: number }, grados = 2): boolean {
  if (comparaPieza(nueva, vieja) <= 0) return false;
  return nueva.esc > vieja.esc || nueva.g - vieja.g >= grados;
}

/** El escalón de una herramienta por su material (parte 3): el metal sobre la piedra, el hueso y la fibra. */
export function escalonHerramienta(mat: number): number {
  return claseDeMat(mat) === "metal" ? 1 : 0;
}
