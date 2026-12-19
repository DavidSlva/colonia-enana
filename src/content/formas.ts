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
}
export const NUM_FORMAS = 8;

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
  clase: "piedra" | "hueso" | "fibra" | "arcilla";
  /** Saber (clave de `unlocks`) que hace falta para hacerla; "" = sin saber propio (la abre "tallar"). */
  clave: string;
  /** Qué hace: la palabra de "Lo que hace su uso". */
  uso: string;
}

export const FORMAS: readonly FormaDef[] = [
  { id: "pico", nombre: "pico", plural: "picos", art: "el", clase: "piedra", clave: "tallar", uso: "cava" },
  { id: "lanza", nombre: "lanza", plural: "lanzas", art: "la", clase: "piedra", clave: "tallar", uso: "caza" },
  { id: "azada", nombre: "azada", plural: "azadas", art: "la", clase: "piedra", clave: "tallar", uso: "siembra y escarda" },
  { id: "hoz", nombre: "hoz", plural: "hoces", art: "la", clase: "piedra", clave: "tallar", uso: "cosecha" },
  { id: "percutor", nombre: "percutor", plural: "percutores", art: "el", clase: "piedra", clave: "tallar", uso: "talla" },
  { id: "arpon", nombre: "arpón", plural: "arpones", art: "el", clase: "hueso", clave: "tallar", uso: "pesca" },
  { id: "cesto", nombre: "cesto", plural: "cestos", art: "el", clase: "fibra", clave: "tallar", uso: "junta" },
  { id: "vasija", nombre: "vasija", plural: "vasijas", art: "la", clase: "arcilla", clave: "vasijas", uso: "guarda" },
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
];
export const MAT_PIEDRA = 0, MAT_HUESO = 16, MAT_FIBRA = 17, MAT_ARCILLA = 18, MAT_BARRO = 19, MAT_CHAMOTA = 20;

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
export const PTS_NIVEL = 0, PTS_HERR = 1, PTS_LUGAR = 2, PTS_MAT = 3, PTS_ANIMO = 4, PTS_SUERTE = 5;
export const NUM_PTS = 6;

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
  cronicaPrimera: (a: string, forma: string, nombre: string, trad: string) => `${a} hizo ${forma}: la llamaron ${nombre} («${trad}»).`,
  cronicaFalta: (estacion: string, que: string) => `El ${estacion} sin ${que}: la repisa estuvo vacía diez días.`,
  cronicaRotaMaestro: (a: string, pieza: string) => `Se rompió ${pieza} de ${a}, una pieza de maestro.`,
};
