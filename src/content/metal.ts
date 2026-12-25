/**
 * Fase 10, tramo 10a: el Bronce en el núcleo (metal y fuego). Datos y textos de src/core/metal/ (carbonera, fuego contra
 * la roca, fuelle, fundición de cobre, bronce y las piezas de metal). Fichas B4 a B10 de "Eras futuras: fichas listas
 * para programar" y "Fase 10: tramos paralelos y sus contratos" (fila 10a) en docs/diseno.md; decisión "Fase 10a: el
 * Bronce en el núcleo" en docs/decisiones.md.
 *
 * Los saberes van al final de DESCUBRIMIENTOS (src/content/saber.ts los suma con `...SABER_METAL`) y salieron de
 * SABER_FUTURO. Ids, orden y números se guardan: agregar al final. Textos propios.
 */
import type { DescubrimientoDef } from "../core/saber/api";

// ---------------------------------------------------------------------------------------------
// Los saberes del tramo (regla 2 de "Eras futuras": ensena, sirve, concepto, primeraVez)
// ---------------------------------------------------------------------------------------------

/** Pendiente común de lo que se ve: los modelos de la vista 3D los trae el tramo de la vista (10i). */
const MODELO = "El modelo en la vista 3D (tramo 10i, encargo de dibujos de las eras 3 a 7).";

/**
 * Bronce jugable (2026-12-25): lo que pide la prueba "fundicion" del paso al Bronce (`PASO_BRONCE` de content/eras.ts)
 * se indaga desde el Asentamiento, una era antes que el resto del tramo: la fundición es un hecho que abre la era, no
 * algo que ella trae. El resto (fuego contra la roca, cobre que huele a ajo, bronce) sigue esperando el Bronce.
 */
export const PIDE_LA_FUNDICION: readonly string[] = ["cobre_frio", "fuelle", "carbon_lena", "fundicion"];

export const SABER_METAL: readonly DescubrimientoDef[] = [
  {
    id: "carbon_lena",
    name: "Leña dormida",
    domain: "energia",
    era: "bronce_runas",
    requires: [["brasa_dormida"], ["galeria"]],
    when: "combustible>=20",
    skill: "cocina",
    minLevel: 4,
    cost: 28,
    unlocks: ["carbonera"],
    text: "La leña tapada con tierra arde sin llama y despierta el doble de caliente: la única que funde.",
    key: true,
    why: ["{n} destapó al alba una hoguera dormida y encontró la leña negra, liviana y todavía caliente."],
    seVe: {
      vista: "La carbonera junto al fuego con su humo blanco, gris o azulado en la tarjeta, el carbonero que la cuida y la leña dormida que sale al abrirla.",
      donde: ["mapa", "interfaz"],
      pendiente: `${MODELO} El montículo con humo de tres colores y los tocones del bosque talado.`,
    },
    ensena: "taller",
    concepto: "leña dormida",
    primeraVez: "{n} abre la primera carbonera: la leña salió negra",
  },
  {
    id: "fuego_roca",
    name: "Fuego contra la roca",
    domain: "construccion",
    era: "bronce_runas",
    requires: [["fuego"], ["galeria"]],
    when: "profundidad_max>=6",
    skill: "mineria",
    minLevel: 5,
    cost: 24,
    unlocks: ["fuego_roca"],
    text: "Calentar la roca dura y echarle agua para que se raje: rápido, pero llena de humo el cuarto.",
    why: ["{n} vio rajarse el granito junto a una hoguera que se apagó con agua."],
    seVe: {
      vista: "La roca marcada para el fuego se abre más rápido que a pico, gasta leña y llena de humo el cuarto (la tarjeta del humo lo dice).",
      donde: ["mapa", "interfaz"],
      pendiente: `${MODELO} La hoguera pegada a la pared, la roca roja que se raja y el vapor.`,
    },
    ensena: "taller",
    concepto: "fuego que raja",
    primeraVez: "{n} echa agua a la roca caliente y la piedra se raja",
  },
  {
    id: "cobre_frio",
    name: "Cobre a golpes",
    domain: "materiales",
    era: "bronce_runas",
    requires: [["piedra_pulida"]],
    when: "mena_cobre>=1",
    skill: "artesania",
    minLevel: 3,
    cost: 20,
    unlocks: ["cobre_frio"],
    text: "El cobre de la veta se martilla en frío: cuentas y punzones, blandos para el trabajo.",
    why: ["{n} golpeó una piedra verde con el percutor y la piedra se dobló en vez de partirse."],
    seVe: {
      vista: "Las cuentas de cobre que la colonia martilla con la mena verde y quien las lleva al cuello, en la ficha.",
      donde: ["interfaz"],
      pendiente: `${MODELO} Las cuentas rojizas al cuello y la tierra verde en la boca de la galería.`,
    },
    ensena: "oficio",
    concepto: "sangre seca de la montaña",
    primeraVez: "{n} lleva al cuello la primera cuenta de cobre",
  },
  {
    id: "fuelle",
    name: "Odre que sopla",
    domain: "energia",
    era: "bronce_runas",
    requires: [["corral"], ["horno"]],
    skill: "artesania",
    minLevel: 5,
    cost: 22,
    unlocks: ["fuelle"],
    text: "Un cuero cosido que se pisa aviva el horno hasta que funde; alguien tiene que soplar.",
    why: ["{n} pisó sin querer un odre vacío junto al horno y la brasa se puso blanca."],
    seVe: {
      vista: "El fuelle junto al horno de fundir y el soplador que lo pisa mientras funde: sin él no sale la colada (la tarjeta del horno lo dice).",
      donde: ["mapa", "interfaz"],
      pendiente: `${MODELO} El fuelle de piel sobre la olla y la pose de pisarlo.`,
    },
    ensena: "taller",
    concepto: "odre que sopla",
  },
  {
    id: "fundicion",
    name: "Piedra que sangra",
    domain: "materiales",
    era: "bronce_runas",
    requires: [["cobre_frio"], ["fuelle"], ["carbon_lena"]],
    when: "mena_cobre>=3",
    skill: "artesania",
    minLevel: 6,
    cost: 36,
    unlocks: ["fundicion", "cobre"],
    text: "La mena verde con leña dormida y fuelle se funde y corre: lingotes de cobre y herramientas que se refunden.",
    key: true,
    why: ["{n} vio salir un hilo rojo de una piedra verde que había caído al horno."],
    seVe: {
      vista: "El horno de fundir que la colonia propone con su carta, la tanda con fundidor y soplador, los lingotes, la escoria y las herramientas de cobre en la mano, con su tarjeta.",
      donde: ["mapa", "interfaz"],
      pendiente: `${MODELO} El horno con su resplandor, la colada roja, el montón de escoria y el tinte de cobre en la mano.`,
    },
    ensena: "taller",
    concepto: "piedra que sangra",
    primeraVez: "{n} ve correr el primer cobre de la colonia",
  },
  {
    id: "cobre_ajo",
    name: "Cobre que huele a ajo",
    domain: "materiales",
    era: "bronce_runas",
    requires: [["fundicion"]],
    when: "sin_estano>=1",
    skill: "artesania",
    minLevel: 6,
    cost: 28,
    unlocks: ["bronce_gris"],
    text: "Sin estaño, la mena gris da un metal más duro que el cobre, y un humo blanco que enferma a quien funde.",
    rare: true,
    why: ["{n} fundió una mena gris que olía a ajo y el metal salió duro como hueso."],
    seVe: {
      vista: "La tanda de bronce gris con la advertencia del humo blanco y el temblor de manos de quien funde en su ficha.",
      donde: ["interfaz"],
      pendiente: `${MODELO} El humo blanco sobre el horno y el tinte gris del metal.`,
    },
    ensena: "oficio",
    concepto: "cobre que huele a ajo",
  },
  {
    id: "bronce",
    name: "Cobre casado",
    domain: "materiales",
    era: "bronce_runas",
    requires: [["fundicion"]],
    skill: "artesania",
    minLevel: 8,
    cost: 40,
    unlocks: ["bronce", "colada"],
    text: "Cobre con estaño, colado en molde: el metal duro de la era, si el estaño llega.",
    why: ["{n} vio un lingote de otro clan más duro que el cobre y le encontró el estaño adentro."],
    seVe: {
      vista: "Los picos, azadas y hoces de bronce que salen del molde, más duros y con su causa en la tarjeta; sin estaño, el saber dice que no sirve todavía.",
      donde: ["interfaz"],
      pendiente: `${MODELO} El tinte de bronce en las manos, el molde que se rompe y el lingote de estaño con orejas.`,
    },
    ensena: "oficio",
    sirve: "estano>=1",
    concepto: "cobre casado",
    primeraVez: "{n} rompe el molde: sale el primer pico de bronce",
  },
];

// ---------------------------------------------------------------------------------------------
// Números (enteros; horas de juego = 50 ticks)
// ---------------------------------------------------------------------------------------------

/** Leña (haces del fuego) que lleva una tanda de carbonera, y leña dormida que da. */
export const CARBONERA_LENA = 6;
export const CARBONERA_DA = 4;
/** Leña que siempre queda para las hogueras (la carbonera no la toma). */
export const LENA_RESERVA = 6;
/** Leña dormida que la colonia quiere guardada: sin fundición, y con ella. */
export const LENA_DORMIDA_QUIERE = 4;
export const LENA_DORMIDA_QUIERE_FUNDIR = 10;
/** Horas que dura un cuidado (abrir y tapar los agujeros) y desde cuántas horas antes de que se acabe se pide otro. */
export const CUIDADO_H = 8;
export const CUIDADO_PIDE_H = 3;
/** Árboles que se marcan para talar por día cuando falta leña para la carbonera (en el bosque que se puede talar). */
export const TALA_POR_DIA = 2;
/** % del bosque talado desde el que el bosque está "raleado" (aviso y hecho). */
export const RALEADO_PCT = 40;

/** Una tanda de cobre: mena, leña dormida, y lo que sale. La de bronce, además, estaño. */
export const TANDA_MENA = 2;
export const TANDA_LENA_DORMIDA = 2;
export const TANDA_ESTANO = 1;
export const TANDA_LINGOTES = 2;
/** Horas de una tanda en el horno, desde que el fundidor y el soplador están. */
export const TANDA_H = 6;
/** Lingotes que la colonia quiere guardados antes de fundir más (el resto se cuela en herramientas). */
export const LINGOTES_QUIERE = 6;
/** Mitades de lingote que vuelven al refundir una herramienta rota (dos rotas, un lingote). */
export const REFUNDE_MITADES = 1;
/** Humo por hora del horno de fundir y de la carbonera bajo tierra (el de la hoguera es 3). */
export const HUMO_FUNDIR = 6;
export const HUMO_CARBONERA = 4;
export const HUMO_FUEGO_ROCA = 8;
/** Horas que humea la roca después de un fuego. */
export const FUEGO_ROCA_HUMEA_H = 4;
/** Distancia (Chebyshev, mismo nivel) al agua desde la que el molde puede estar mojado. */
export const MOLDE_AGUA = 2;
/** Por mil por tanda de bronce que el molde mojado salte, si está cerca del agua y no se secó. */
export const MOLDE_SALTA_PM = 250;
/** Tandas de bronce gris sin tiro (humo del cuarto ≥ molestia) desde las que tiemblan las manos. */
export const HUMO_BLANCO_TEMBLOR = 3;
/** Días de espera de la carta de la fundición si se dijo que no. */
export const FUNDICION_NO_DIAS = 20;
/** Fuego contra la roca: % del tiempo de picar en roca dura (dureza ≥ ROCA_DURA), leña por casilla. */
export const FUEGO_ROCA_PCT = 45;
export const ROCA_DURA = 130;
export const FUEGO_ROCA_LENA = 1;
/** Cuentas de cobre martillado que la colonia quiere (una cada cinco enanos, como mucho 8), y mena por cuenta. */
export const CUENTAS_CADA = 5;
export const CUENTAS_MAX = 8;

// ---------------------------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------------------------

export const HUMO_NOMBRE = ["blanco y espeso", "gris", "azulado, casi transparente", "negro"] as const;
export const HUMO_DICE = [
  "La leña todavía está verde.",
  "Va por la mitad.",
  "Está lista para abrir.",
  "Nadie la cuida: puede arder entera.",
] as const;

export const METAL = {
  carbonera: {
    titulo: "Carbonera",
    texto: (humo: number, pct: number, quien: string, sinCuidarH: number) =>
      `Humo ${HUMO_NOMBRE[humo]}. ${HUMO_DICE[humo]} Lleva el ${pct} % de la tanda.${quien ? ` La cuida ${quien}.` : ""}${sinCuidarH > 0 ? ` Lleva ${sinCuidarH} h sin que nadie abra y tape sus agujeros.` : ""}`,
    vacia: (leña: number, quiere: number) => `Apagada. Hay ${leña} de leña dormida guardada; la colonia quiere ${quiere}.`,
    olvidada: "Nadie recuerda cómo se duerme la leña: queda como una mancha negra en el suelo.",
    empieza: (quien: string) => `${quien} arma una carbonera: tapa la leña con tierra y deja agujeros para el humo.`,
    lista: (n: number) => `Se abrió la carbonera: salieron ${n} de leña dormida, negra y liviana.`,
    negro: "La carbonera echa humo negro: nadie la cuida y puede arder entera.",
    ardio: (porque: string) => `La carbonera ardió entera: se perdió la tanda. ${porque}`,
    sinCuidarPorque: (h: number, quien: string) => (quien ? `${quien} la dejó y nadie la cuidó en ${h} horas.` : `Nadie la cuidó en ${h} horas.`),
    cronicaArdio: (lugar: string) => `La carbonera de ${lugar} ardió entera porque nadie la cuidaba.`,
    cronicaPrimera: (quien: string) => `${quien} abrió la primera carbonera: la leña se había dormido bajo la tierra y despertó negra.`,
    talar: (n: number) => `Falta leña para la carbonera: se marcan ${n === 1 ? "un árbol" : `${n} árboles`} para talar.`,
    raleado: (pct: number) => `El bosque se ralea: ya se taló el ${pct} % de los árboles, y las carboneras piden más leña.`,
    cronicaRaleado: (pct: number) => `El bosque se raleó: las carboneras pedían leña y ya se había talado el ${pct} %.`,
    label: (w: boolean) => (w ? "Cuida la carbonera" : "Va a cuidar la carbonera"),
  },
  fundicion: {
    titulo: "Horno de fundir",
    carta: {
      titulo: "La fundición",
      texto: (quien: string) =>
        `${quien} quiere levantar un horno de fundir. Echa mucho humo: irá a unos pasos del fuego, lejos de donde se duerme, y el humo del cuarto se verá en su tarjeta.`,
      opciones: ["Que lo levanten", "Todavía no"],
      porque: "La colonia sabe fundir cobre, tiene mena y leña dormida, y no tiene horno.",
    },
    texto: (estado: string) => estado,
    espera: (falta: string) => `Frío: ${falta}`,
    funde: (metal: string, h: number, quien: string, sopla: string) => `Funde ${metal}: faltan ${h} h. Funde ${quien || "nadie todavía"}; sopla ${sopla || "nadie todavía"}.`,
    pide: (metal: string, falta: string) => `Listo para fundir ${metal}: ${falta}`,
    faltaFundidor: "falta quien sepa fundir.",
    deSobra: "Hay lingotes de sobra: no hace falta fundir.",
    faltaSoplador: "falta quien sople el fuelle.",
    faltaMena: (hay: number, pide: number) => `falta mena de cobre (${hay} de ${pide}).`,
    faltaLena: (hay: number, pide: number) => `falta leña dormida (${hay} de ${pide}).`,
    guardado: (cobre: number, bronce: number, gris: number, estano: number, mena: number) =>
      `Guardado: ${cobre} lingotes de cobre, ${bronce} de bronce${gris ? `, ${gris} de bronce gris` : ""}; ${estano} de estaño y ${mena} de mena de cobre.`,
    humo: (h: number) => `El humo del cuarto está en ${h} de 100.`,
    escoria: (n: number) => `${n === 1 ? "Un montón" : `${n} montones`} de escoria afuera.`,
    olvidada: "Nadie recuerda fundir: el horno queda frío y las herramientas de metal se gastan sin reponerse.",
    listo: (n: number, metal: string, quien: string) => `${quien} saca ${n} lingotes de ${metal} del horno.`,
    cronicaPrimera: (quien: string) => `La montaña sangró cobre: ${quien} vio correr el primer cobre de la colonia.`,
    cronicaBronce: (quien: string) => `Llegó el estaño y el cobre se casó: ${quien} rompió el molde de la primera pieza de bronce.`,
    humoAviso: (cuarto: string) => `El humo de la fundición llena ${cuarto}.`,
    humoBlanco: "Humo blanco en la fundición: huele a ajo.",
    temblor: (quien: string) => `A ${quien} le tiemblan las manos: fundió muchas veces con el humo blanco y sin tiro.`,
    moldeMojado: (quien: string) => `El molde estaba mojado y la colada saltó: ${quien} se quemó las manos.`,
    moldeMojadoPorque: "El horno está junto al agua y el molde no se secó.",
    label: (w: boolean) => (w ? "Funde en el horno" : "Va al horno de fundir"),
    labelSoplar: (w: boolean) => (w ? "Pisa el fuelle" : "Va a pisar el fuelle"),
  },
  fuelle: { titulo: "Fuelle", texto: (sopla: string) => (sopla ? `Lo pisa ${sopla} mientras funde el horno.` : "Quieto: el horno no funde. Cuando funda, alguien tiene que pisarlo.") },
  molde: { titulo: "Molde", texto: (mojado: boolean) => (mojado ? "Un molde de piedra para colar el bronce. Está junto al agua: si no se seca, la colada salta." : "Un molde de piedra para colar el bronce: el mismo pico sale igual muchas veces.") },
  escorial: { titulo: "Escoria", texto: (n: number) => `Lo que deja el horno al fundir: ${n} ${n === 1 ? "tanda" : "tandas"}. Queda para siempre y dice que aquí se fundió.` },
  noSirve: {
    bronce: "Saben casar el cobre, pero no hay estaño: ni veta picada en el mapa ni lingotes guardados.",
    fundicion: "Saben fundir, pero no hay mena de cobre picada.",
    cartaTitulo: (nombre: string) => `${nombre}: no sirve todavía`,
    cartaTexto: (nombre: string, causa: string) => `La colonia sabe ${nombre.toLowerCase()}, pero todavía no le sirve. ${causa}`,
    /** El nombre en pantalla de una métrica de `sirve` (la clave va sin tildes ni eñes: "estano"). Sin entrada, la clave con espacios. */
    metrica: { estano: "estaño" } as Record<string, string>,
  },
  pieza: {
    extra: (metal: string, refunde: boolean) => `De ${metal}: dura más que la piedra${refunde ? " y, rota, se refunde (nada se tira)" : ""}.`,
    refundida: (pieza: string) => `${pieza} se gastó y volvió al horno: se refunde.`,
  },
  cuentas: {
    hecha: (quien: string) => `${quien} martilla una cuenta de cobre.`,
  },
  fuegoRoca: {
    label: (w: boolean) => (w ? "Abre la roca con fuego" : "Va a abrir la roca con fuego"),
    hecho: (quien: string) => `${quien} echó agua a la roca caliente y la piedra se rajó.`,
    sinLena: "No hay leña para el fuego contra la roca: se pica a mano, como siempre.",
    noSaben: "Nadie sabe abrir la roca con fuego todavía.",
    cronica: (quien: string) => `Se abrió la galería de la roca dura con fuego: lo hizo ${quien}.`,
  },
  estano: {
    falta: "No hay estaño: el bronce no se puede colar.",
  },
  taller: {
    aprendio: (quien: string, saber: string, de: string) => `${quien} aprendió ${saber.toLowerCase()} ayudando a ${de}.`,
  },
  nombreLengua: (palabra: string, concepto: string) => `${palabra}, «${concepto}»`,
  // La prueba "fundicion" del paso al Bronce (PASO_BRONCE de content/eras.ts: "Mena de cobre vista y una fundición").
  prueba: {
    hecha: (tandas: number) => (tandas > 0 ? `El horno de fundir está levantado: ${tandas} ${tandas === 1 ? "tanda" : "tandas"} de cobre.` : "El horno de fundir está levantado y hay mena de cobre picada."),
    falta: (partes: string[]) => `Falta ${partes.join("; ")}.`,
    sinMena: "picar mena de cobre (la piedra verde de la veta)",
    noSaben: (faltan: string[]) => `que alguien sepa fundir (falta${faltan.length > 1 ? "n" : ""} ${faltan.map((n) => `«${n}»`).join(", ")})`,
    sinHorno: "levantar el horno de fundir (la colonia lo propone con su carta cuando hay quien sepa y mena picada)",
    dijeronNo: "levantar el horno de fundir (se dijo que no: lo volverán a proponer)",
    // Paso a la era del Hierro (PASOS_FUTUROS): la mide 10a, pero el hierro todavía no se juega.
    hierro: "Todavía no: el hierro en esponja llega con la era del Hierro, que esta versión no juega todavía.",
  },
} as const;
