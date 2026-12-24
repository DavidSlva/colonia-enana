/**
 * Fase 10, tramo 10h: SUCESOS RAROS Y CADENAS DE LAS ERAS 3 A 6 (docs/diseno.md, "Fase 10: tramos paralelos y sus
 * contratos", "Sucesos raros y cadenas de la fase 10" y las tablas "Sucesos raros propios" de cada era en "Eras
 * futuras"; decisión "Fase 10, tramo 10h" en docs/decisiones.md). Lo lee src/core/edades/rarezas.ts, que solo se entera
 * de lo que pasa por `oirEdades` (los hechos que publican 10a a 10g) y arma con eso sucesos con su "¿Por qué?" eslabón
 * por eslabón y las CADENAS: el desenlace de uno sube la exposición del que sigue.
 *
 * Reglas (cimientos 12, 15, 16 y 18 en su redacción del juego desquiciado):
 *  - Sin su hecho (la señal que se ve en el mundo) un suceso no puede pasar; cada cláusula se vuelve a evaluar.
 *  - Lo que hace daño y nace de algo a la vista pasa sin carta previa en clásico y desquiciado; en calmo trae carta de
 *    aviso `avisoDias` antes. Lo invisible (`invisible`) avisa en todos los niveles.
 *  - Calmo nunca mata; clásico hiere grave (la muerte va por la fiebre, con su aviso); desquiciado puede matar y la
 *    cadena se cuenta después.
 *  - Los ids se guardan en las partidas y en la crónica: no se renombran. Textos propios. Topes: título 32, texto
 *    230, cláusula 120, opción 40, crónica 100.
 *
 * Variables de los textos: {p} quien lo vive, {q} otra persona, {c} un clan, {x} la causa que dijo quien publicó el hecho.
 */
import type { HechoEdad } from "../core/edades/api";
import type { Grado } from "./rarezas";
import type { Tono } from "./types";
import { EDADES_POR_DIFICULTAD } from "./edades";

export type EraEdad = "bronce" | "hierro" | "gremios" | "polvora";
/** Lo que hace el suceso a las personas: nada, quema, golpe o derrumbe (los tres últimos son peligros con aviso en calmo). */
export type PeligroEdad = "ninguno" | "quema" | "golpe" | "derrumbe";
/** Condiciones del núcleo que el motor sabe medir (todas se vuelven a evaluar en la carta). */
export type CondEdad = "invierno" | "clan" | "iman" | "desaparecido" | "herrero_visita" | "gente";

export interface SucesoEdadDef {
  id: string;
  /** Nombre (≤ 32). */
  nombre: string;
  era: EraEdad;
  grado: Exclude<Grado, "prodigio">;
  /** Hechos que lo detonan (cualquiera; vacío si nace de otro suceso: `tras`). */
  hecho: readonly HechoEdad[];
  /** Hechos que tienen que haber pasado también dentro de la ventana. */
  con?: readonly HechoEdad[];
  /** Hechos que, si pasaron en la ventana, cambian el desenlace (no son necesarios). */
  quizas?: readonly HechoEdad[];
  /** Nace de otro suceso de este catálogo, al menos `trasDias` después. */
  tras?: string;
  trasDias?: number;
  /** Solo dentro de esta cadena viva (el eslabón anterior es su causa). */
  soloCadena?: string;
  ventanaDias: number;
  cond?: CondEdad;
  peligro: PeligroEdad;
  /** Lo que no se ve: avisa siempre, en todos los niveles. */
  invisible?: boolean;
  /** Años en que no vuelve. */
  anios: number;
  /** % sobre el ritmo por mil por día de la dificultad. */
  peso: number;
  /** Regla que la colonia aprende con el desenlace (el mismo peligro baja a la mitad después). */
  regla?: string;
  linea: string;
  tono: Tono;
  mito: string;
}

export const SUCESOS_EDADES: readonly SucesoEdadDef[] = [
  // ---------------------------------------------------------------- Bronce y Runas
  {
    id: "carbonera_abierta", nombre: "La carbonera que se abrió", era: "bronce", grado: "poco_comun",
    hecho: ["carbonera:ardio"], quizas: ["bosque:raleado"], ventanaDias: 6, peligro: "ninguno", anios: 2, peso: 400,
    linea: "Pasa con una de cada pocas carboneras que se queda sin quien la cuide.", tono: "miedo",
    mito: "una carbonera se abrió como una boca y el bosque se fue por ella",
  },
  {
    id: "horno_frio", nombre: "El horno que se quedó frío", era: "bronce", grado: "raro",
    hecho: ["bosque:raleado"], soloCadena: "bosque_humo", ventanaDias: 60, cond: "invierno", peligro: "ninguno", anios: 3, peso: 300,
    linea: "Pasa cuando el bosque que da la leña dormida se acaba antes del invierno.", tono: "pena",
    mito: "hubo un invierno en que el fuego de fundir no quiso volver",
  },
  {
    id: "carro_solo", nombre: "El carro que bajó solo", era: "bronce", grado: "raro",
    hecho: ["carro:sin_cuna"], ventanaDias: 4, peligro: "golpe", anios: 2, peso: 100, regla: "cuna",
    linea: "Pasa con uno de cada varios carros cargados que quedan en la rampa sin cuña.", tono: "miedo",
    mito: "un carro bajó la cuesta sin animal y sin nadie, como si lo llamaran",
  },
  {
    id: "colada_salto", nombre: "La colada que saltó", era: "bronce", grado: "raro",
    hecho: ["colada:molde_mojado"], ventanaDias: 3, peligro: "quema", anios: 2, peso: 150, regla: "molde_seco",
    linea: "Pasa cuando se cuela en un molde que todavía guarda agua.", tono: "miedo",
    mito: "el metal escupió al que lo vertía porque el molde lloraba",
  },
  {
    id: "humo_blanco", nombre: "El humo blanco", era: "bronce", grado: "raro",
    hecho: ["fundicion:humo"], con: ["veta_gris:abierta"], ventanaDias: 60, peligro: "ninguno", anios: 2, peso: 150, regla: "tiro",
    linea: "Le pasa a quien funde la veta gris sin buen tiro.", tono: "pena",
    mito: "el cobre que huele a ajo se cobra a quien lo funde",
  },
  {
    id: "fuego_guardo", nombre: "El fuego que guardó", era: "bronce", grado: "rarisimo",
    hecho: ["archivo:humo"], ventanaDias: 4, peligro: "ninguno", anios: 10, peso: 200,
    linea: "Pasa muy pocas veces: un fuego cerca de tablillas crudas que no las rompe sino que las cuece.", tono: "asombro",
    mito: "el fuego entró al archivo y en vez de comerse la memoria la hizo de piedra",
  },
  {
    id: "lingote_rio", nombre: "El lingote del río", era: "bronce", grado: "raro",
    hecho: ["rueda:crecida", "martinete:crecida"], ventanaDias: 5, cond: "clan", peligro: "ninguno", anios: 8, peso: 60,
    linea: "Pasa en pocas crecidas: el río devuelve lo que llevó otro pueblo.", tono: "asombro",
    mito: "los que venían por el agua dejaron metal en la vega para quien supiera verlo",
  },
  {
    id: "agua_verde", nombre: "El agua verde", era: "bronce", grado: "raro",
    hecho: ["veta_gris:abierta"], con: ["mina:acuifero"], ventanaDias: 90, peligro: "ninguno", anios: 5, peso: 100,
    linea: "Pasa cuando una galería de cobre queda sobre el agua que se bebe.", tono: "miedo",
    mito: "el pozo se puso verde porque la montaña sangraba cobre",
  },
  // ---------------------------------------------------------------- Hierro y Reinos
  {
    id: "rueda_rio", nombre: "La rueda que se llevó el río", era: "hierro", grado: "raro",
    hecho: ["rueda:crecida"], ventanaDias: 5, cond: "clan", peligro: "ninguno", anios: 3, peso: 300,
    linea: "Pasa con la rueda que sigue en el río cuando llega la crecida.", tono: "pena",
    mito: "el río se llevó la rueda para que girara para otros",
  },
  {
    id: "esponja_canto", nombre: "La esponja que cantó", era: "hierro", grado: "poco_comun",
    hecho: ["fundicion:humo"], ventanaDias: 6, cond: "iman", peligro: "ninguno", anios: 10, peso: 60,
    linea: "Pasa solo donde la roca tiene piedra imán: su hierro llama a las agujas.", tono: "asombro",
    mito: "hubo un hierro que sabía dónde quedaba el frío",
  },
  {
    id: "polvo_blanco", nombre: "La nube de harina", era: "hierro", grado: "raro",
    hecho: ["molino:polvo"], ventanaDias: 4, peligro: "quema", anios: 2, peso: 120, regla: "barrer",
    linea: "Pasa en molinos con harina seca en el aire y una llama cerca.", tono: "miedo",
    mito: "la harina se volvió fuego en el aire, sin leña y sin brasa",
  },
  {
    id: "herradura_forastero", nombre: "La herradura del forastero", era: "hierro", grado: "raro",
    hecho: ["fundicion:humo"], ventanaDias: 10, cond: "herrero_visita", peligro: "ninguno", anios: 6, peso: 60,
    linea: "Pasa cuando un forastero de un pueblo que no forja ve trabajar a un herrero hábil.", tono: "orgullo",
    mito: "el hierro salió de aquí hacia los otros pueblos en las manos de un forastero",
  },
  {
    id: "martillo_no_paraba", nombre: "El martillo que no paraba", era: "hierro", grado: "raro",
    hecho: ["martinete:crecida"], ventanaDias: 4, peligro: "golpe", anios: 3, peso: 150, regla: "freno",
    linea: "Pasa con el martinete sin freno cuando el río crece.", tono: "miedo",
    mito: "el río enloqueció al martillo y el martillo partió la piedra del yunque",
  },
  // ---------------------------------------------------------------- Gremios
  {
    id: "molino_corrio", nombre: "El molino que corrió solo", era: "gremios", grado: "raro",
    hecho: ["molino:tormenta"], ventanaDias: 3, peligro: "quema", anios: 3, peso: 150, regla: "velas",
    linea: "Pasa con el molino de aspas que tiene las velas puestas en la tormenta.", tono: "miedo",
    mito: "la tormenta hizo correr al molino hasta que se prendió de cansancio",
  },
  {
    id: "molino_estallo", nombre: "El molino que estalló sin fuego", era: "gremios", grado: "raro",
    hecho: ["molino:polvo"], con: ["gremio:secreto"], ventanaDias: 120, peligro: "derrumbe", anios: 6, peso: 100,
    linea: "Pasa en el molino grande donde se ahorró en el aire que corre.", tono: "pena",
    mito: "el molino se abrió como una flor de fuego y no había fuego",
  },
  {
    id: "montana_rugio", nombre: "La montaña que rugió", era: "gremios", grado: "rarisimo",
    hecho: ["mina:cruje"], ventanaDias: 8, peligro: "derrumbe", anios: 6, peso: 500,
    linea: "Pasa en minas hondas con muchas galerías sin apuntalar.", tono: "miedo",
    mito: "la montaña avisó con su voz y después cerró la boca",
  },
  {
    id: "minero_agua_verde", nombre: "El minero del agua verde", era: "gremios", grado: "rarisimo",
    hecho: ["mina:acuifero", "veta_gris:abierta"], ventanaDias: 30, cond: "desaparecido", peligro: "ninguno", anios: 30, peso: 80,
    linea: "Pasa una vez en muchas vidas: el agua de cobre guarda a un muerto como si durmiera.", tono: "asombro",
    mito: "volvió de la mina tan joven como se fue, y solo lo reconoció quien lo amaba",
  },
  {
    id: "campana_rajada", nombre: "La campana rajada", era: "gremios", grado: "raro",
    hecho: ["fundicion:humo"], ventanaDias: 6, cond: "invierno", peligro: "ninguno", anios: 8, peso: 60,
    linea: "Pasa con el bronce colado en frío cuando llega una helada.", tono: "pena",
    mito: "la campana se rajó la noche en que iba a sonar",
  },
  // ---------------------------------------------------------------- Pólvora e Imprenta
  {
    id: "errata", nombre: "La errata", era: "polvora", grado: "raro",
    hecho: ["prensa:apurada"], ventanaDias: 6, peligro: "ninguno", anios: 6, peso: 200,
    linea: "Pasa cuando la prensa va apurada con muchos encargos y un texto de ley.", tono: "asombro",
    mito: "a la ley le faltó una palabra y por un tiempo se cumplió al revés",
  },
  {
    id: "pleito_errata", nombre: "El pleito de la hoja", era: "polvora", grado: "poco_comun",
    hecho: [], tras: "errata", trasDias: 3, soloCadena: "errata", ventanaDias: 40, cond: "gente", peligro: "ninguno", anios: 6, peso: 500,
    linea: "Sigue casi siempre a una ley impresa mal: unos la cumplen como dice.", tono: "orgullo",
    mito: "el consejo juzgó a una hoja de papel",
  },
  {
    id: "reliquia_errata", nombre: "La hoja que se volvió reliquia", era: "polvora", grado: "poco_comun",
    hecho: [], tras: "pleito_errata", trasDias: 10, soloCadena: "errata", ventanaDias: 120, peligro: "ninguno", anios: 10, peso: 400,
    linea: "Pasa con las hojas que tuvieron su pleito: todos quieren la que vino mal.", tono: "asombro",
    mito: "la hoja equivocada vale más que todas las buenas",
  },
  // ---------------------------------------------------------------- Lo hondo (Gremios en adelante)
  {
    id: "ruido_hondo", nombre: "Algo contesta desde abajo", era: "gremios", grado: "rarisimo",
    hecho: ["via:cruce", "martinete:crecida"], con: ["hondo:abierto"], ventanaDias: 60, peligro: "ninguno", invisible: true, anios: 8, peso: 150,
    linea: "Pasa cuando el ruido de las máquinas baja por una mina abierta a lo hondo.", tono: "miedo",
    mito: "los martillos de arriba despertaron a los que duermen abajo",
  },
  {
    id: "lo_que_sube", nombre: "Lo que subió por la mina", era: "gremios", grado: "rarisimo",
    hecho: [], tras: "ruido_hondo", trasDias: 2, soloCadena: "ruido", con: ["hondo:abierto"], ventanaDias: 60, peligro: "ninguno", anios: 10, peso: 400,
    linea: "Sigue a veces al ruido que contesta desde abajo.", tono: "miedo",
    mito: "algo grande subió a mirar quién hacía tanto ruido",
  },
];

export const SUCESO_EDAD_DE: ReadonlyMap<string, SucesoEdadDef> = new Map(SUCESOS_EDADES.map((d) => [d.id, d]));

/** Lo que se dice de un hecho publicado sin causa en palabras (la causa del tramo gana siempre). */
export const HECHO_TEXTO: Readonly<Record<HechoEdad, string>> = {
  "carbonera:sin_cuidar": "la carbonera quedó sin cuidar y su humo se puso negro",
  "carbonera:ardio": "ardió la tanda de la carbonera",
  "bosque:raleado": "el bosque de la leña dormida quedó raleado",
  "fundicion:humo": "la fundición echó su humo",
  "colada:molde_mojado": "se coló en un molde mojado",
  "veta_gris:abierta": "se abrió la galería de la veta gris",
  "estano:llego": "llegó el estaño",
  "estano:falta": "el estaño no llegó",
  "carro:sin_cuna": "un carro cargado quedó en la rampa sin cuña",
  "carro:atasco": "los carros se trabaron en el camino",
  "via:cruce": "las vagonetas se cruzan en la vía",
  "tablilla:mojada": "una tablilla cruda se mojó",
  "archivo:humo": "hubo humo en la sala del archivo",
  "rueda:crecida": "la crecida alcanzó la rueda puesta en el río",
  "rueda:quieta": "la muela quedó sin rueda que la mueva",
  "molino:polvo": "el polvo de harina cuelga en el aire del molino",
  "molino:tormenta": "la tormenta encontró el molino con las velas puestas",
  "martinete:crecida": "el río crecido aceleró el martinete",
  "mina:cruje": "la mina cruje",
  "mina:acuifero": "la mina cortó agua",
  "moneda:liviana": "la moneda salió liviana",
  "mercader:robado": "robaron a un mercader",
  "liga:pide": "la ciudad libre pidió",
  "hondo:abierto": "la mina se abrió a lo hondo",
  "brasa:cerca": "la roca está tibia cerca del Mar de Brasa",
  "gremio:secreto": "el gremio guardó su secreto",
  "horno_alto:apagado": "el horno alto se apagó",
  "prensa:apurada": "la prensa va apurada con muchos encargos",
};

/** Un paso de una cadena: un hecho publicado (`h`) o un suceso de este catálogo (`s`, y si importa, su desenlace `des`). */
export interface PasoCadena {
  h?: readonly HechoEdad[];
  s?: string;
  des?: string;
}
export interface CadenaEdadDef {
  id: string;
  /** Título del capítulo (≤ 40). */
  titulo: string;
  pasos: readonly PasoCadena[];
  /** Días como mucho entre dos eslabones (si no, la cadena se cierra con lo que tiene o se olvida). */
  dias: number;
  /** La línea de la crónica al cerrarse (≤ 100). */
  cierre: string;
}

/** Las siete cadenas con causa de "Sucesos raros y cadenas de la fase 10". */
export const CADENAS_EDADES: readonly CadenaEdadDef[] = [
  {
    id: "bosque_humo", titulo: "El bosque que se volvió humo", dias: 90,
    pasos: [{ h: ["carbonera:sin_cuidar"] }, { h: ["carbonera:ardio"] }, { s: "carbonera_abierta", des: "bosque" }, { s: "horno_frio" }],
    cierre: "El bosque que se volvió humo: de una carbonera sin cuidar a un invierno sin metal nuevo.",
  },
  {
    id: "estano", titulo: "El estaño que no llegó", dias: 120,
    pasos: [{ h: ["estano:falta"] }, { h: ["veta_gris:abierta"] }, { s: "humo_blanco" }, { s: "colada_salto" }],
    cierre: "El estaño que no llegó: de la ruta cortada a la veta gris, el humo y la colada.",
  },
  {
    id: "rueda", titulo: "La rueda que se llevó el río", dias: 60,
    pasos: [{ h: ["rueda:crecida"] }, { s: "rueda_rio" }, { h: ["rueda:quieta"] }],
    cierre: "La rueda que se llevó el río: la crecida, otro pueblo y la muela de mano en las casas.",
  },
  {
    id: "montana", titulo: "La montaña que rugió", dias: 30,
    pasos: [{ h: ["mina:cruje"] }, { s: "montana_rugio" }],
    cierre: "La montaña que rugió: la roca avisó y después se cerró sobre la galería.",
  },
  {
    id: "memoria", titulo: "La desgracia que salvó la memoria", dias: 30,
    pasos: [{ h: ["archivo:humo"] }, { s: "fuego_guardo" }],
    cierre: "La desgracia que salvó la memoria: el fuego coció lo que el agua iba a borrar.",
  },
  {
    id: "errata", titulo: "La errata", dias: 120,
    pasos: [{ h: ["prensa:apurada"] }, { s: "errata" }, { s: "pleito_errata" }, { s: "reliquia_errata" }],
    cierre: "La errata: una prensa apurada, una ley al revés, un pleito y una reliquia.",
  },
  {
    id: "ruido", titulo: "Lo que despierta el ruido", dias: 60,
    pasos: [{ h: ["hondo:abierto"] }, { s: "ruido_hondo" }, { s: "lo_que_sube" }],
    cierre: "Lo que despierta el ruido: las máquinas sonaron hacia lo hondo y algo subió a mirar.",
  },
];

/** Daño de un peligro: "leve" solo quema o golpea; "grave" va por la fiebre (con su aviso); "muerte" puede matar en el acto. */
export type DanoEdad = "leve" | "grave" | "muerte";

/**
 * EL RITMO POR DIFICULTAD (coherente con el juego desquiciado). Los tres primeros números son los de
 * `EDADES_POR_DIFICULTAD` (src/content/edades.ts, una sola fuente); lo demás es de 10h:
 *  - calmo: el refugio. Pocos sucesos, 20 días entre dos, cadenas de 2, cada peligro trae carta de aviso 3 días antes
 *    y nadie muere.
 *  - clásico: más seguido (tres veces el calmo), 6 días entre dos; la señal es la del mundo (el humo, la roca que
 *    cruje) y el daño grave va por la fiebre.
 *  - caótico (y desquiciado, que lee esta columna): sin respiros (0 días: pueden llegar juntos), la tirada de cada día
 *    lleva un dado de 50 a 150 % como el narrador al azar, las cadenas pesan más y un peligro puede matar en el acto,
 *    con la cadena contada después.
 */
export interface RitmoRarezasEdades {
  porMil: number;
  separacionDias: number;
  cadenaMax: number;
  /** Días de la carta de aviso antes de un peligro que nace de algo a la vista (0: la señal es la del mundo). */
  avisoDias: number;
  /** Días de aviso de lo invisible (siempre ≥ 1). */
  avisoInvisibleDias: number;
  /** % de la tirada de un suceso que es el paso siguiente de una cadena viva. */
  cadenaPct: number;
  /** Daño de los peligros que no tienen el suyo en `EDADES_POR_DIFICULTAD`. */
  dano: DanoEdad;
  /** % de que un "muerte" mate en el acto (si no, herida grave). */
  mataPct: number;
  /** Dado de la tirada (%), o null. */
  dado: readonly [number, number] | null;
}

const E = EDADES_POR_DIFICULTAD;
export const RITMO_RAREZAS_EDADES: Readonly<Record<"calmo" | "clasico" | "caotico", RitmoRarezasEdades>> = {
  calmo: {
    porMil: E.calmo.rarezasPorMil, separacionDias: E.calmo.rarezasSeparacion, cadenaMax: E.calmo.cadenaMax,
    avisoDias: 3, avisoInvisibleDias: E.calmo.brasaAvisoDias, cadenaPct: 200, dano: "leve", mataPct: 0, dado: null,
  },
  clasico: {
    porMil: E.clasico.rarezasPorMil, separacionDias: E.clasico.rarezasSeparacion, cadenaMax: E.clasico.cadenaMax,
    avisoDias: 0, avisoInvisibleDias: E.clasico.brasaAvisoDias, cadenaPct: 300, dano: "grave", mataPct: 0, dado: null,
  },
  caotico: {
    porMil: E.caotico.rarezasPorMil, separacionDias: E.caotico.rarezasSeparacion, cadenaMax: E.caotico.cadenaMax,
    avisoDias: 0, avisoInvisibleDias: E.caotico.brasaAvisoDias, cadenaPct: 400, dano: "muerte", mataPct: 35, dado: [50, 150],
  },
};

/** La columna de un nivel por su id ("desquiciado" lee la de "caotico"; lo desconocido, la de "clasico"). */
export function ritmoRarezasEdades(id: string | undefined): RitmoRarezasEdades {
  if (id === "calmo") return RITMO_RAREZAS_EDADES.calmo;
  if (id === "caotico" || id === "desquiciado") return RITMO_RAREZAS_EDADES.caotico;
  return RITMO_RAREZAS_EDADES.clasico;
}

/** Lo que la colonia aprende (la crónica lo dice y la carta siguiente lo cita). */
export const REGLAS_EDADES: Readonly<Record<string, string>> = {
  cuna: "desde entonces, el carro que para en la rampa lleva cuña",
  molde_seco: "desde entonces, el molde se seca junto al fuego antes de colar",
  tiro: "desde entonces, la veta gris se funde con buen tiro",
  barrer: "desde entonces, el molino se barre antes de encender la lámpara",
  freno: "desde entonces, el martinete lleva freno",
  velas: "desde entonces, con aviso de tormenta se recogen las velas",
};

/** Una carta: título (≤ 32), texto (≤ 230) y la línea de la crónica (≤ 100). */
export interface TextoEdad {
  titulo: string;
  texto: string;
  cronica: string;
}

/** Los desenlaces de cada suceso, con sus textos. */
export const TX_EDADES: Readonly<Record<string, Readonly<Record<string, TextoEdad>>>> = {
  carbonera_abierta: {
    bosque: {
      titulo: "La carbonera que se abrió",
      texto: "La carbonera se abrió y la brasa saltó al borde del bosque raleado. Ardió lo seco. Habrá menos leña dormida y antes de lo pensado.",
      cronica: "La carbonera de {p} se abrió y prendió el borde del bosque raleado.",
    },
    tapada: {
      titulo: "La carbonera que se abrió",
      texto: "La carbonera se abrió, pero {p} volvió a tiempo, la tapó con tierra y salvó la mitad de la tanda. Desde ese día la llaman la que tapa el fuego.",
      cronica: "{p} volvió a tiempo y tapó la carbonera abierta.",
    },
    ardio: {
      titulo: "La carbonera que se abrió",
      texto: "La carbonera se abrió y ardió la tanda entera. No quedó leña dormida de esa pila, solo ceniza.",
      cronica: "Se abrió la carbonera y ardió la tanda entera.",
    },
  },
  horno_frio: {
    frio: {
      titulo: "El horno que se quedó frío",
      texto: "Llegó el invierno y no hay leña dormida: el bosque se acabó antes. El horno de fundir quedó frío y las herramientas de bronce que se gasten no se repondrán hasta que vuelva el bosque.",
      cronica: "Sin leña dormida en invierno, el horno de fundir se quedó frío.",
    },
  },
  carro_solo: {
    herido: {
      titulo: "El carro que bajó solo",
      texto: "El carro cargado se soltó en la rampa y bajó solo. Alcanzó a {p}. Ahora todos ponen cuña.",
      cronica: "El carro sin cuña bajó solo por la rampa y alcanzó a {p}.",
    },
    muro: {
      titulo: "El carro que bajó solo",
      texto: "El carro cargado se soltó en la rampa, bajó solo y se paró contra el muro. Se partió una rueda; nadie estaba abajo. Ahora todos ponen cuña.",
      cronica: "El carro sin cuña bajó solo y se partió contra el muro.",
    },
  },
  colada_salto: {
    quema: {
      titulo: "La colada que saltó",
      texto: "El molde guardaba agua: al verter, el metal saltó y quemó a {p}. Desde ahora el molde se seca junto al fuego antes de colar.",
      cronica: "La colada saltó en el molde mojado y quemó a {p}.",
    },
  },
  humo_blanco: {
    tos: {
      titulo: "El humo blanco",
      texto: "{p} funde la veta gris sin buen tiro y el humo blanco se le quedó en el pecho: tose y le tiemblan las manos. El cobre que huele a ajo cobra lo suyo.",
      cronica: "El humo blanco de la veta gris enfermó a {p}.",
    },
  },
  fuego_guardo: {
    cocidas: {
      titulo: "El fuego que guardó",
      texto: "El humo del archivo era fuego. Rompió lo cocido, pero lo crudo quedó cocido: las tablillas que el agua iba a borrar ahora duran. La desgracia salvó la memoria.",
      cronica: "El fuego del archivo coció las tablillas crudas: la memoria quedó en piedra.",
    },
  },
  lingote_rio: {
    lingote: {
      titulo: "El lingote del río",
      texto: "Bajó la crecida y en la vega apareció un lingote de forma extraña, con la marca de {c}. {p} lo trajo. Dicen que lo perdieron los que venían por el agua.",
      cronica: "La crecida dejó en la vega un lingote de {c}; lo encontró {p}.",
    },
  },
  agua_verde: {
    pozo: {
      titulo: "El agua verde",
      texto: "El agua del pozo se puso verdosa y a los que la beben les duele el vientre. {p} vio la causa: la galería de cobre está encima del agua. ¿Qué hacemos?",
      cronica: "El agua del pozo se puso verde bajo la galería de cobre.",
    },
  },
  rueda_rio: {
    otro_clan: {
      titulo: "La rueda que se llevó el río",
      texto: "La crecida se llevó la rueda que estaba en el río. Apareció rota río abajo, en tierra de {c}. ¿La pedimos de vuelta?",
      cronica: "La crecida se llevó la rueda; apareció en tierra de {c}.",
    },
  },
  esponja_canto: {
    agujas: {
      titulo: "La esponja que cantó",
      texto: "La esponja de hierro de esa veta llama a las agujas: {p} la puso junto a una y la aguja se dio vuelta sola, siempre hacia el mismo lado.",
      cronica: "El hierro de la piedra imán llamó a las agujas de {p}.",
    },
  },
  polvo_blanco: {
    llamarada: {
      titulo: "La nube de harina",
      texto: "La harina seca colgaba en el aire del molino y tocó la llama de la lámpara: una llamarada sin leña quemó a {p}. Desde ahora el molino se barre antes de encender.",
      cronica: "La nube de harina se prendió en el molino y quemó a {p}.",
    },
    nadie: {
      titulo: "La nube de harina",
      texto: "La harina seca colgaba en el aire del molino y tocó la llama de la lámpara: una llamarada sin leña chamuscó las vigas. No había nadie. Desde ahora el molino se barre antes de encender.",
      cronica: "La nube de harina se prendió en el molino vacío.",
    },
  },
  herradura_forastero: {
    pide: {
      titulo: "La herradura del forastero",
      texto: "Un forastero de {c}, donde no forjan, se quedó mirando cómo trabaja {p} el hierro. Pide aprender. Si le enseñamos, el saber se va con él.",
      cronica: "Un forastero de {c} pidió aprender a forjar con {p}.",
    },
  },
  martillo_no_paraba: {
    herido: {
      titulo: "El martillo que no paraba",
      texto: "El río crecido hizo correr al martinete sin freno: el golpe se oía cada vez más rápido hasta que el martillo alcanzó a {p}. Desde ahora el martinete lleva freno.",
      cronica: "El martinete desbocado por la crecida alcanzó a {p}.",
    },
    yunque: {
      titulo: "El martillo que no paraba",
      texto: "El río crecido hizo correr al martinete sin freno: el golpe se oía cada vez más rápido hasta que rajó el yunque. Desde ahora el martinete lleva freno.",
      cronica: "El martinete desbocado por la crecida rajó el yunque.",
    },
  },
  molino_corrio: {
    quemado: {
      titulo: "El molino que corrió solo",
      texto: "La tormenta encontró el molino con las velas puestas: corrió solo, el freno rozó hasta prenderse y el fuego alcanzó a {p}. Desde ahora, con aviso de tormenta se recogen las velas.",
      cronica: "El molino corrió solo en la tormenta y el fuego del freno alcanzó a {p}.",
    },
    salvado: {
      titulo: "El molino que corrió solo",
      texto: "La tormenta encontró el molino con las velas puestas: corrió solo y el freno se prendió, pero {p} y los demás lo apagaron con baldes. Desde ahora, con aviso de tormenta se recogen las velas.",
      cronica: "El molino corrió solo en la tormenta; {p} y los suyos lo apagaron con baldes.",
    },
    velas: {
      titulo: "El molino que corrió solo",
      texto: "Con el aviso de tormenta, {p} recogió las velas a tiempo. El molino giró loco un rato y paró. No pasó nada.",
      cronica: "{p} recogió las velas con el aviso y el molino no corrió.",
    },
  },
  molino_estallo: {
    estallo: {
      titulo: "El molino que estalló sin fuego",
      texto: "El polvo de harina llenaba el molino grande: el gremio había ahorrado en el aire que corre. Estalló sin fuego. {p} y los que estaban dentro quedaron heridos.",
      cronica: "El molino grande estalló sin fuego por el polvo; el gremio había ahorrado en el aire.",
    },
    vacio: {
      titulo: "El molino que estalló sin fuego",
      texto: "El polvo de harina llenaba el molino grande: el gremio había ahorrado en el aire que corre. Estalló sin fuego, con el molino vacío. Las muelas quedaron en el patio.",
      cronica: "El molino grande estalló sin fuego, vacío; el gremio había ahorrado en el aire.",
    },
  },
  montana_rugio: {
    abajo: {
      titulo: "La montaña que rugió",
      texto: "La montaña rugió y se cerró sobre la galería. {p} estaba abajo picando. La roca avisó antes con su voz.",
      cronica: "La montaña se cerró sobre la galería con {p} abajo.",
    },
    vacia: {
      titulo: "La montaña que rugió",
      texto: "La montaña rugió y se cerró sobre la galería. No había nadie abajo: la roca avisó y la escucharon.",
      cronica: "La montaña se cerró sobre la galería vacía: se escuchó su aviso.",
    },
  },
  minero_agua_verde: {
    reconocido: {
      titulo: "El minero del agua verde",
      texto: "En el agua de cobre de la mina vieja apareció {p}, intacto, como si durmiera. Murió hace años. {q} lo reconoció enseguida.",
      cronica: "El agua de cobre devolvió a {p}, intacto; {q} lo reconoció.",
    },
    nadie: {
      titulo: "El minero del agua verde",
      texto: "En el agua de cobre de la mina vieja apareció {p}, intacto, como si durmiera. Murió hace años y ya nadie vivo lo recuerda; lo enterraron con su nombre.",
      cronica: "El agua de cobre devolvió a {p}, intacto, sin nadie que lo recordara.",
    },
  },
  campana_rajada: {
    presagio: {
      titulo: "La campana rajada",
      texto: "El bronce colado en frío no aguantó la helada: la campana se rajó. {p} dice que es un presagio y muchos le creen.",
      cronica: "La campana se rajó con la helada; {p} la leyó como presagio.",
    },
    arreglo: {
      titulo: "La campana rajada",
      texto: "El bronce colado en frío no aguantó la helada: la campana se rajó. {p} dice que es el frío y nada más, y la volverá a colar en verano.",
      cronica: "La campana se rajó con la helada; {p} dijo que era el frío y la refundirá.",
    },
  },
  errata: {
    al_pie: {
      titulo: "La errata",
      texto: "Con la prensa apurada, la ley salió impresa sin su «no»: donde se prohibía, ahora se permite. Algunos la cumplen al pie de la letra. {p} la imprimió.",
      cronica: "La ley salió impresa sin su «no»; la imprimió {p}.",
    },
  },
  pleito_errata: {
    pleito: {
      titulo: "El pleito de la hoja",
      texto: "Los que cumplieron la ley impresa al revés y los que no se pelean en el consejo. Todos miran a {p}, que la imprimió. ¿Qué se hace con el impresor?",
      cronica: "La hoja de la errata llegó al consejo; el impresor era {p}.",
    },
  },
  reliquia_errata: {
    reliquia: {
      titulo: "La hoja que se volvió reliquia",
      texto: "Las hojas buenas se perdieron; la de la errata se guarda en una caja. Todos quieren verla y {p} la cuida como algo sagrado.",
      cronica: "La hoja de la errata se volvió reliquia; la guarda {p}.",
    },
  },
  ruido_hondo: {
    eco: {
      titulo: "Algo contesta desde abajo",
      texto: "El ruido de las máquinas baja por la mina abierta a lo hondo y algo contesta. {p} lo oyó primero: golpes lentos, muy abajo. No se ve nada todavía.",
      cronica: "Desde lo hondo contestaron al ruido de las máquinas; lo oyó {p}.",
    },
  },
  lo_que_sube: {
    subio: {
      titulo: "Lo que subió por la mina",
      texto: "Algo grande subió por la mina abierta a mirar quién hacía tanto ruido. {p} vio su sombra en la galería. Dejó surcos en la roca y volvió a bajar.",
      cronica: "Algo grande subió por la mina a mirar el ruido; {p} vio su sombra.",
    },
  },
};

/** Las cartas de aviso (señal o aviso antes): título y texto. */
export const AVISO_EDADES: Readonly<Record<string, { titulo: string; texto: string }>> = {
  carro_solo: { titulo: "Rampa sin cuña", texto: "Un carro cargado está en la rampa sin cuña. Si se suelta, baja solo." },
  colada_salto: { titulo: "Molde mojado", texto: "El molde del taller todavía guarda agua. Si se cuela así, el metal salta." },
  polvo_blanco: { titulo: "El polvo cuelga en el molino", texto: "La harina seca está en el aire del molino y hay una lámpara encendida." },
  martillo_no_paraba: { titulo: "El golpe se oye más rápido", texto: "El río crece y el martinete sin freno golpea cada vez más rápido." },
  molino_corrio: { titulo: "Tormenta con las velas puestas", texto: "Viene tormenta y el molino de aspas tiene las velas puestas." },
  molino_estallo: { titulo: "El polvo llena el molino grande", texto: "El polvo de harina llena el molino grande y el aire no corre." },
  montana_rugio: { titulo: "La montaña cruje", texto: "La mina cruje: hay galerías sin apuntalar. Se oye a la montaña. ¿Sacamos a los mineros hasta que calle?" },
  ruido_hondo: { titulo: "Golpes muy abajo", texto: "El ruido de las máquinas baja por la mina abierta. Desde lo hondo llegan golpes lentos que no son nuestros." },
};

/** Las opciones de las cartas que piden decidir (≤ 40) y la línea de la crónica de cada una (≤ 100). */
export const OPCIONES_EDADES: Readonly<Record<string, { op: readonly string[]; cronica: readonly string[] }>> = {
  agua_verde: {
    op: ["Cerrar el pozo", "Desviar la galería"],
    cronica: ["Se cerró el pozo del agua verde.", "Se desvió la galería de cobre para salvar el pozo."],
  },
  rueda_rio: {
    op: ["Pedirla de vuelta", "Que se la queden"],
    cronica: ["Pedimos a {c} la rueda que se llevó el río.", "Dejamos a {c} la rueda que les llevó el río."],
  },
  herradura_forastero: {
    op: ["Enseñarle", "Que se vaya sin aprender"],
    cronica: ["{p} le enseñó a forjar al forastero de {c}: el saber se fue con él.", "El forastero de {c} se fue sin aprender a forjar."],
  },
  pleito_errata: {
    op: ["Multa al impresor", "Perdonarlo: fue la prisa"],
    cronica: ["El consejo multó a {p} por la errata.", "El consejo perdonó a {p}: fue la prisa. Su nombre quedó en la leyenda."],
  },
  montana_rugio: {
    op: ["Sacar a los mineros", "Seguir picando"],
    cronica: ["Se sacó a los mineros mientras la montaña crujía.", "Se siguió picando mientras la montaña crujía."],
  },
};

/** Lo que pasa después de decidir en la rueda (≤ 120). */
export const RUEDA_DESPUES = {
  devuelta: "{c} nos devolvió la rueda, rota pero entera: quedó un favor.",
  negada: "{c} no quiso devolverla: dicen que el río se la dio a ellos.",
  regalo: "{c} se quedó con la rueda y lo tiene en cuenta: quedó un favor.",
};

/** El sello de las cartas que vienen de una cadena y la carta que cierra una cadena. */
export const CADENA_TX = {
  sello: "Viene de antes",
  titulo: "Una cadena",
  texto: "Una cosa llevó a la otra. El «¿Por qué?» la cuenta entera, eslabón por eslabón.",
  regla: "La colonia aprendió: {r}.",
};
