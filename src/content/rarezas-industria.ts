/**
 * Fase 11, tramo 11i: SUCESOS RAROS Y CADENAS DE LAS ERAS 7 A 9 (Vapor, Rayo y Estrellas Profundas; docs/diseno.md,
 * "Fase 11: tramos paralelos y sus contratos": "Sucesos raros de la era" de cada ficha, "Cadenas con causa de las eras 7
 * a 9 (11i)" y "La dificultad"; decisión "Fase 11, tramo 11i" en docs/decisiones.md). Lo lee src/core/industria/rarezas.ts,
 * que solo se entera de lo que pasa por `oirIndustria` (los hechos que publican 11a a 11g).
 *
 * Reglas (cimientos 12, 15, 16 y 18, igual que 10h):
 *  - Sin su hecho (la señal que se ve en el mundo) un suceso no puede pasar; cada cláusula se vuelve a evaluar.
 *  - Un hecho que ya hizo su daño en su tramo (la caldera que revienta, la mina que se anega) no vuelve a herir aquí:
 *    el suceso cuenta lo que vino detrás (`peligro: "ninguno"`).
 *  - Lo que el suceso afirma y no se puede medir desde aquí (la puerta abierta, el pan que bajó, el grano bajo la luz)
 *    tiene que estar en las palabras de quien publicó el hecho (`dice`): sin eso el suceso no sale.
 *  - Lo que hace daño y nace de algo a la vista pasa sin carta previa en clásico y desquiciado; en calmo trae carta de
 *    aviso antes. Lo invisible (`invisible`) avisa en todos los niveles. Calmo nunca mata; clásico hiere grave (la muerte
 *    va por la fiebre); desquiciado puede matar y la cadena se cuenta después.
 *  - Los ids se guardan (partidas y crónica): no se renombran. Textos propios. Topes: título 32, texto 230, cláusula
 *    120, opción 40, crónica 100.
 *
 * Variables de los textos: {p} quien lo vive, {q} otra persona, {c} un clan, {x} la causa que dijo quien publicó el hecho.
 */
import type { EraIndustria, HechoIndustria } from "../core/industria/api";
import type { Grado } from "./rarezas";
import type { Tono } from "./types";
import { INDUSTRIA_POR_DIFICULTAD } from "./industria";

/** Lo que hace el suceso a las personas: nada, quema, golpe o estallido (los dos últimos, peligros con aviso en calmo). */
export type PeligroIndustria = "ninguno" | "quema" | "golpe";
/** Condiciones del núcleo que el motor sabe medir (todas se vuelven a evaluar en la carta). */
export type CondIndustria = "invierno" | "clan" | "tres_silbidos" | "telegrafo" | "fabrica" | "sellados" | "dos_veces";

export interface SucesoIndustriaDef {
  id: string;
  /** Nombre (≤ 32). */
  nombre: string;
  era: EraIndustria;
  grado: Exclude<Grado, "prodigio">;
  /** Hechos que lo detonan (cualquiera). Con `tras`, basta uno de los dos caminos. */
  hecho: readonly HechoIndustria[];
  /** Hechos que tienen que haber pasado también dentro de la ventana. */
  con?: readonly HechoIndustria[];
  /** Hechos que, si pasaron en la ventana, cambian el desenlace (no son necesarios). */
  quizas?: readonly HechoIndustria[];
  /** Nace de otro suceso de este catálogo (cualquiera de estos), al menos `trasDias` después. */
  tras?: readonly string[];
  trasDias?: number;
  /** El hecho detonante solo sirve si su causa en palabras dice alguna de estas (minúsculas). */
  dice?: readonly string[];
  ventanaDias: number;
  cond?: CondIndustria;
  peligro: PeligroIndustria;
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

export const SUCESOS_INDUSTRIA: readonly SucesoIndustriaDef[] = [
  // ---------------------------------------------------------------- Era 7 · Vapor
  {
    id: "veta_no_se_apaga", nombre: "La veta que no se apaga", era: "vapor", grado: "rarisimo",
    hecho: ["veta:arde"], ventanaDias: 30, peligro: "ninguno", anios: 30, peso: 400,
    linea: "Pasa una vez en muchas vidas: una veta de hulla que prende bajo tierra y no hay agua que la alcance.", tono: "miedo",
    mito: "debajo del barrio arde una piedra que no se acaba, y el suelo está tibio en invierno",
  },
  {
    id: "canario_callo", nombre: "El canario calló", era: "vapor", grado: "raro",
    hecho: ["pajaro:callo", "gas:galeria"], ventanaDias: 4, peligro: "ninguno", anios: 3, peso: 300, regla: "pajaro",
    linea: "Pasa en galerías de hulla donde se junta el gas que no se ve ni se huele.", tono: "miedo",
    mito: "el pájaro calló y la galería quedó vacía; donde no había pájaro, el aire se llevó a uno",
  },
  {
    id: "bestia_sola", nombre: "La bestia sola", era: "vapor", grado: "raro",
    hecho: ["bomba_fuego:para"], con: ["caldera:oxido"], ventanaDias: 30, peligro: "quema", anios: 4, peso: 120, regla: "valvula_vieja",
    linea: "Pasa cuando alguien vuelve a encender una máquina vieja y oxidada sin mirar su válvula.", tono: "miedo",
    mito: "la bestia de hierro despertó sola y nadie supo hacerla dormir",
  },
  {
    id: "caldera_tres_veces", nombre: "La caldera que silbó tres veces", era: "vapor", grado: "raro",
    hecho: ["caldera:revento"], ventanaDias: 3, cond: "tres_silbidos", peligro: "ninguno", anios: 3, peso: 600, regla: "fogonero",
    linea: "Pasa cuando la caldera avisa una y otra vez y nadie que sepa está para bajar el fuego.", tono: "pena",
    mito: "la caldera silbó tres veces, como quien llama, y a la tercera nadie contestó",
  },
  {
    id: "rio_colores", nombre: "El río de colores", era: "vapor", grado: "raro",
    hecho: ["peces:mueren"], dice: ["fábrica", "fabrica"], con: ["cuenca:sucia"], ventanaDias: 120, cond: "clan", peligro: "ninguno", anios: 5, peso: 300,
    linea: "Pasa cuando los tintes de una fábrica bajan por el río hasta otro pueblo.", tono: "pena",
    mito: "el río bajó rojo un día y azul al otro, y los peces dejaron de subir",
  },
  {
    id: "tren_sin_frenos", nombre: "El tren sin frenos", era: "vapor", grado: "raro",
    hecho: ["tren:atraso"], ventanaDias: 4, cond: "invierno", peligro: "golpe", anios: 3, peso: 200, regla: "arena",
    linea: "Pasa en la cuesta del túnel cuando la vía está mojada y hiela.", tono: "miedo",
    mito: "el tren bajó la cuesta helada sin que nadie pudiera pararlo",
  },
  {
    id: "silbato_no_sono", nombre: "El silbato que no sonó", era: "vapor", grado: "raro",
    hecho: ["fabrica:patron"], dice: ["pan", "jornal", "paga"], tras: ["noche_sin_luz"], trasDias: 1, ventanaDias: 20, cond: "fabrica",
    peligro: "ninguno", anios: 4, peso: 300,
    linea: "Pasa el día en que los de la fábrica deciden que no entran.", tono: "orgullo",
    mito: "un día el silbato llamó y nadie vino, y la máquina se quedó callada con él",
  },
  {
    id: "mina_ahogada", nombre: "La mina que se ahogó despacio", era: "vapor", grado: "poco_comun",
    hecho: ["mina:anegada"], con: ["bomba_fuego:para"], ventanaDias: 20, peligro: "ninguno", anios: 3, peso: 400,
    linea: "Pasa cuando la bestia que sacaba el agua para y el agua vuelve a su lugar.", tono: "pena",
    mito: "la montaña volvió a beberse la mina que le habían secado",
  },
  // ---------------------------------------------------------------- Era 8 · Rayo
  {
    id: "noche_sin_luz", nombre: "La noche sin luz", era: "rayo", grado: "poco_comun",
    hecho: ["rayo:corte"], quizas: ["tormenta:viene"], ventanaDias: 3, peligro: "ninguno", anios: 1, peso: 400,
    linea: "Pasa con los cortes que caen de noche sobre los barrios de menor prioridad.", tono: "pena",
    mito: "hubo una noche en que la ciudad volvió a ser una cueva",
  },
  {
    id: "hilo_equivoco", nombre: "El hilo que se equivocó", era: "rayo", grado: "raro",
    hecho: ["telegrafo:noticia"], ventanaDias: 4, peligro: "ninguno", anios: 8, peso: 80,
    linea: "Pasa pocas veces: un golpe de más en la llave y un precio que no era.", tono: "asombro",
    mito: "por un golpe de más una ciudad vendió su grano al precio de la paja",
  },
  {
    id: "grano_oscuras", nombre: "El grano a oscuras", era: "rayo", grado: "raro",
    hecho: ["rayo:corte"], dice: ["grano", "cultivo"], ventanaDias: 20, peligro: "ninguno", anios: 3, peso: 300,
    linea: "Pasa cuando el corte llega a la galería del grano que crece bajo las lámparas.", tono: "pena",
    mito: "el grano que nunca vio el sol se murió el día que le faltó el suyo",
  },
  {
    id: "jarra_seca", nombre: "La jarra seca", era: "rayo", grado: "raro",
    hecho: ["acumulador:vacio"], con: ["rayo:corte"], ventanaDias: 10, peligro: "ninguno", anios: 3, peso: 250,
    linea: "Pasa cuando las jarras de rayo se vacían y la fuerza no alcanza a llenarlas.", tono: "pena",
    mito: "las jarras se secaron como pozos en verano",
  },
  {
    id: "luz_no_se_apago", nombre: "La luz que no se apagó", era: "rayo", grado: "raro",
    hecho: ["rayo:corte"], ventanaDias: 5, peligro: "quema", anios: 4, peso: 100, regla: "faroles",
    linea: "Pasa cuando un barrio a oscuras vuelve a encender sus hogueras viejas.", tono: "miedo",
    mito: "la ciudad sin luz pidió prestado el fuego de los abuelos y el fuego se cobró",
  },
  // ---------------------------------------------------------------- Era 9 · Estrellas Profundas
  {
    id: "puerta_fiesta", nombre: "La puerta de la fiesta", era: "estrellas_profundas", grado: "raro",
    hecho: ["aire:bajo"], dice: ["puerta"], ventanaDias: 3, peligro: "ninguno", anios: 3, peso: 400, regla: "puerta",
    linea: "Pasa cuando la puerta sellada queda abierta y el aire hecho a mano se va.", tono: "pena",
    mito: "por una puerta abierta se fue el aire que habían hecho con las manos",
  },
  {
    id: "subir_ninos", nombre: "Los niños a la superficie", era: "estrellas_profundas", grado: "raro",
    hecho: [], tras: ["puerta_fiesta"], trasDias: 1, con: ["aire:falta"], ventanaDias: 20, peligro: "ninguno", anios: 5, peso: 500,
    linea: "Sigue a veces a un aire que falta: arriba sí se respira.", tono: "asombro",
    mito: "los niños de abajo subieron y miraron el cielo como si fuera un techo muy alto",
  },
  {
    id: "tanque_verde", nombre: "El tanque verde", era: "estrellas_profundas", grado: "raro",
    hecho: ["tanque:enfermo"], quizas: ["cuenca:sucia"], ventanaDias: 6, peligro: "ninguno", anios: 3, peso: 250,
    linea: "Pasa cuando las algas del tanque enferman y dejan de dar su aire.", tono: "pena",
    mito: "el tanque se puso de un verde que no era el de la vida",
  },
  {
    id: "calor_subio", nombre: "El calor que subió", era: "estrellas_profundas", grado: "raro",
    hecho: ["pozo_calor:sube"], ventanaDias: 10, peligro: "quema", invisible: true, anios: 4, peso: 200,
    linea: "Pasa cuando el pozo de calor se cava más hondo de lo que la roca aguanta.", tono: "miedo",
    mito: "el corazón de la montaña respiró más fuerte y el cuarto se volvió horno",
  },
  {
    id: "nunca_cielo", nombre: "Los que nunca vieron el cielo", era: "estrellas_profundas", grado: "rarisimo",
    hecho: ["aire:bajo", "agua_cerrada:baja", "tanque:enfermo"], ventanaDias: 60, cond: "sellados", peligro: "ninguno", anios: 20, peso: 150,
    linea: "Pasa cuando crece una generación entera detrás de las puertas selladas.", tono: "asombro",
    mito: "los nacidos adentro preguntaron qué había arriba del techo del mundo",
  },
  {
    id: "agua_no_volvio", nombre: "El agua que no volvió", era: "estrellas_profundas", grado: "raro",
    hecho: ["agua_cerrada:baja"], ventanaDias: 30, cond: "dos_veces", peligro: "ninguno", anios: 3, peso: 300,
    linea: "Pasa cuando el tanque baja y sigue bajando: algo pierde por donde no se mira.", tono: "pena",
    mito: "el agua que siempre volvía se fue por un caño que nadie miraba",
  },
  // ---------------------------------------------------------------- La ciudad ocupada (con el tren y el telégrafo)
  {
    id: "telegrafo_calla", nombre: "El telégrafo que calló", era: "rayo", grado: "raro",
    hecho: ["ciudad:murmura"], ventanaDias: 10, cond: "telegrafo", peligro: "ninguno", anios: 5, peso: 400,
    linea: "Pasa cuando la ciudad tomada deja de contestar por el hilo.", tono: "miedo",
    mito: "el hilo siguió tendido pero del otro lado ya nadie golpeaba",
  },
  {
    id: "comida_no_llega", nombre: "La comida que no llegó", era: "vapor", grado: "raro",
    hecho: ["tren:atraso"], con: ["ciudad:alzada"], ventanaDias: 30, peligro: "ninguno", anios: 4, peso: 400,
    linea: "Pasa cuando el tren que trae la comida queda parado por una ciudad alzada.", tono: "pena",
    mito: "el tren del grano se quedó en el túnel y la capital miró sus despensas",
  },
];

export const SUCESO_INDUSTRIA_DE: ReadonlyMap<string, SucesoIndustriaDef> = new Map(SUCESOS_INDUSTRIA.map((d) => [d.id, d]));

/** Lo que se dice de un hecho publicado sin causa en palabras (la causa del tramo gana siempre). */
export const HECHO_TEXTO_INDUSTRIA: Readonly<Record<HechoIndustria, string>> = {
  "caldera:silba": "la caldera silbó",
  "caldera:revento": "la caldera reventó",
  "caldera:oxido": "la caldera está oxidada",
  "bomba_fuego:para": "la bestia que saca el agua paró",
  "mina:anegada": "la mina se anegó",
  "coque:humo": "los hornos de coque echan humo",
  "boca_vapor:abierta": "la boca de vapor quedó destapada",
  "cable:cortado": "se cortó el cable del torno",
  "barrio:cielo_negro": "el cielo del barrio se puso negro",
  "cuenca:sucia": "el agua de la cuenca se ensució",
  "peces:mueren": "los peces mueren en el río",
  "pajaro:callo": "el pájaro de la mina calló",
  "gas:galeria": "hay gas en la galería",
  "veta:arde": "la veta de hulla arde",
  "rayo:sobrecarga": "la red está al borde",
  "rayo:corte": "se cortó la luz",
  "tormenta:viene": "viene una tormenta",
  "acumulador:vacio": "las jarras de rayo se vaciaron",
  "fabrica:patron": "el patrón de la fábrica pide",
  "barrio:sin_servicio": "un barrio quedó sin servicio",
  "tren:atraso": "el tren llegó tarde",
  "tunel:abierto": "se abrió el túnel",
  "telegrafo:noticia": "llegó una noticia por el hilo",
  "ciudad:ocupada": "una ciudad quedó ocupada",
  "ciudad:murmura": "la ciudad ocupada murmura",
  "ciudad:alzada": "la ciudad ocupada se alzó",
  "ciudad:tomada": "la ciudad pasó a ser nuestra",
  "aire:bajo": "el aire del cuarto sellado bajó",
  "aire:falta": "falta el aire en el cuarto sellado",
  "agua_cerrada:baja": "el tanque de agua cerrada baja",
  "tanque:enfermo": "el tanque de cultivo enfermó",
  "pozo_calor:sube": "el calor del pozo sube",
};

/** Un paso de una cadena: un hecho publicado (`h`) o un suceso de este catálogo (`s`, y si importa, su desenlace `des`). */
export interface PasoCadenaIndustria {
  h?: readonly HechoIndustria[];
  s?: string;
  des?: string;
}
export interface CadenaIndustriaDef {
  id: string;
  /** Título del capítulo (≤ 40). */
  titulo: string;
  pasos: readonly PasoCadenaIndustria[];
  /** Días como mucho entre dos eslabones (si no, la cadena se cierra con lo que tiene o se olvida). */
  dias: number;
  /** La cadena cruza ciudades (la ocupada y la capital): sus eslabones no tienen que ser de la misma. */
  entreCiudades?: boolean;
  /** La línea de la crónica al cerrarse (≤ 100). */
  cierre: string;
}

/** Las seis cadenas de "Cadenas con causa de las eras 7 a 9 (11i)". */
export const CADENAS_INDUSTRIA: readonly CadenaIndustriaDef[] = [
  {
    id: "cielo_mina", titulo: "El cielo que apagó la mina", dias: 60,
    pasos: [{ h: ["barrio:cielo_negro"] }, { h: ["caldera:revento"] }, { h: ["bomba_fuego:para"] }, { s: "mina_ahogada" }],
    cierre: "El cielo que apagó la mina: del humo del barrio a la caldera rota y la mina anegada.",
  },
  {
    id: "rio_luz", titulo: "El río que se llevó la luz", dias: 90,
    pasos: [{ h: ["peces:mueren"] }, { s: "rio_colores" }, { h: ["rayo:corte"] }, { s: "noche_sin_luz" }, { s: "grano_oscuras" }],
    cierre: "El río que se llevó la luz: de los tintes en el río a la noche sin luz y el grano perdido.",
  },
  {
    id: "tormenta_huelga", titulo: "La tormenta y la huelga", dias: 30,
    pasos: [{ h: ["tormenta:viene"] }, { h: ["rayo:corte"] }, { s: "noche_sin_luz" }, { s: "silbato_no_sono" }],
    cierre: "La tormenta y la huelga: la red sin proteger, el barrio a oscuras y la fábrica parada.",
  },
  {
    id: "ciudad_no_se_dejo", titulo: "La ciudad que no se dejó", dias: 60, entreCiudades: true,
    pasos: [{ h: ["ciudad:murmura"] }, { s: "telegrafo_calla" }, { h: ["ciudad:alzada"] }, { h: ["tren:atraso"] }, { s: "comida_no_llega" }],
    cierre: "La ciudad que no se dejó: murmuró, calló el hilo, se alzó y el tren de la comida no llegó.",
  },
  {
    id: "puerta", titulo: "La puerta de la fiesta", dias: 30,
    pasos: [{ h: ["aire:bajo"] }, { s: "puerta_fiesta" }, { h: ["aire:falta"] }, { s: "subir_ninos" }],
    cierre: "La puerta de la fiesta: una puerta abierta, el aire que bajó y los niños subidos a respirar.",
  },
  {
    id: "veta", titulo: "La veta que no se apaga", dias: 120,
    pasos: [{ h: ["veta:arde"] }, { s: "veta_no_se_apaga" }, { h: ["barrio:cielo_negro"] }],
    cierre: "La veta que no se apaga: la hulla ardió bajo tierra y el humo se quedó en el cielo del barrio.",
  },
];

/** Daño de un peligro: "leve" solo quema o golpea; "grave" va por la fiebre (con su aviso); "muerte" puede matar. */
export type DanoIndustria = "leve" | "grave" | "muerte";

/**
 * EL RITMO POR DIFICULTAD. Los números de la tabla de la fase (por mil por día, días entre dos, largo de cadena, daño de
 * la caldera como daño de todo peligro y aviso de la tormenta como aviso de lo invisible) salen de
 * `INDUSTRIA_POR_DIFICULTAD` (src/content/industria.ts, una sola fuente); lo demás es de 11i y sigue a 10h:
 *  - calmo: el refugio. Pocos sucesos, cadenas de 2, carta de aviso 3 días antes de cada peligro a la vista, nadie muere.
 *  - clásico: tres veces el calmo; la señal es la del mundo y el daño grave va por la fiebre.
 *  - caótico (y desquiciado): sin respiros, dado de 50 a 150 %, cadenas más pesadas y un peligro puede matar.
 */
export interface RitmoRarezasIndustria {
  porMil: number;
  separacionDias: number;
  cadenaMax: number;
  /** Días de la carta de aviso antes de un peligro que nace de algo a la vista (0: la señal es la del mundo). */
  avisoDias: number;
  /** Días de aviso de lo invisible (siempre ≥ 1). */
  avisoInvisibleDias: number;
  /** % de la tirada de un suceso que es el paso siguiente de una cadena viva. */
  cadenaPct: number;
  dano: DanoIndustria;
  /** % de que un "muerte" mate en el acto (si no, herida grave). */
  mataPct: number;
  dado: readonly [number, number] | null;
}

const I = INDUSTRIA_POR_DIFICULTAD;
export const RITMO_RAREZAS_INDUSTRIA: Readonly<Record<"calmo" | "clasico" | "caotico", RitmoRarezasIndustria>> = {
  calmo: {
    porMil: I.calmo.rarezasPorMil, separacionDias: I.calmo.rarezasSeparacion, cadenaMax: I.calmo.cadenaMax,
    avisoDias: 3, avisoInvisibleDias: I.calmo.tormentaAvisoDias, cadenaPct: 200, dano: I.calmo.calderaDano, mataPct: 0, dado: null,
  },
  clasico: {
    porMil: I.clasico.rarezasPorMil, separacionDias: I.clasico.rarezasSeparacion, cadenaMax: I.clasico.cadenaMax,
    avisoDias: 0, avisoInvisibleDias: I.clasico.tormentaAvisoDias, cadenaPct: 300, dano: I.clasico.calderaDano, mataPct: 0, dado: null,
  },
  caotico: {
    porMil: I.caotico.rarezasPorMil, separacionDias: I.caotico.rarezasSeparacion, cadenaMax: I.caotico.cadenaMax,
    avisoDias: 0, avisoInvisibleDias: I.caotico.tormentaAvisoDias, cadenaPct: 400, dano: I.caotico.calderaDano, mataPct: 35, dado: [50, 150],
  },
};

/** La columna de un nivel por su id ("desquiciado" lee la de "caotico"; lo desconocido, la de "clasico"). */
export function ritmoRarezasIndustria(id: string | undefined): RitmoRarezasIndustria {
  if (id === "calmo") return RITMO_RAREZAS_INDUSTRIA.calmo;
  if (id === "caotico" || id === "desquiciado") return RITMO_RAREZAS_INDUSTRIA.caotico;
  return RITMO_RAREZAS_INDUSTRIA.clasico;
}

/** Lo que la colonia aprende (la crónica lo dice; el mismo peligro sale a la mitad después). */
export const REGLAS_INDUSTRIA: Readonly<Record<string, string>> = {
  pajaro: "desde el canario que calló, nadie baja a la galería de hulla sin el pájaro",
  valvula_vieja: "desde la bestia sola, nadie enciende una máquina vieja sin mirar su válvula",
  fogonero: "desde la caldera que silbó tres veces, el fogonero no deja su caldera a quien no sabe",
  arena: "desde el tren sin frenos, con escarcha se echa arena en la vía de la cuesta",
  faroles: "desde la luz que no se apagó, en los cortes se prenden faroles y no hogueras viejas",
  puerta: "desde la puerta de la fiesta, en cada fiesta alguien cuida la puerta sellada",
};

/** Una carta: título (≤ 32), texto (≤ 230) y la línea de la crónica (≤ 100). */
export interface TextoIndustria {
  titulo: string;
  texto: string;
  cronica: string;
}

/** Los desenlaces de cada suceso, con sus textos (el primero es el de siempre). */
export const TX_INDUSTRIA: Readonly<Record<string, Readonly<Record<string, TextoIndustria>>>> = {
  veta_no_se_apaga: {
    arde: {
      titulo: "La veta que no se apaga",
      texto: "La hulla prendió bajo tierra y no hay agua que llegue: {x}. Sale humo por las grietas y el suelo está tibio. {p} dice que va a arder más que todos nosotros.",
      cronica: "La veta de hulla empezó a arder bajo tierra y no se apaga; lo vio {p}.",
    },
  },
  canario_callo: {
    salieron: {
      titulo: "El canario calló",
      texto: "El pájaro de la galería dejó de cantar y {p} sacó a todos antes de que el gas llegara a las lámparas. Abajo no quedó nadie.",
      cronica: "El pájaro calló en la galería y {p} sacó a los mineros a tiempo.",
    },
    cayo: {
      titulo: "Sin pájaro en la galería",
      texto: "El gas de la galería llegó sin que nadie lo viera: {x} Abajo no había pájaro que callara antes. {p} lo cuenta a los que no bajaron.",
      cronica: "El gas llegó sin pájaro que avisara; {p} lo contó.",
    },
  },
  bestia_sola: {
    quemado: {
      titulo: "La bestia sola",
      texto: "{p} volvió a encender la máquina vieja, oxidada, sin mirar la válvula. Arrancó sola, más rápido de lo que nadie sabía parar, y escupió vapor.",
      cronica: "La máquina vieja arrancó sola y el vapor quemó a {p}.",
    },
    nadie: {
      titulo: "La bestia sola",
      texto: "Alguien volvió a encender la máquina vieja, oxidada, sin mirar la válvula. Arrancó sola y escupió vapor contra la pared. No había nadie al lado.",
      cronica: "La máquina vieja arrancó sola y escupió vapor; no había nadie al lado.",
    },
  },
  caldera_tres_veces: {
    tres: {
      titulo: "La caldera silbó tres veces",
      texto: "La caldera silbó una vez, y otra, y otra. Nadie bajó el fuego. A la última reventó: {x}.",
      cronica: "La caldera silbó tres veces y nadie bajó el fuego; reventó.",
    },
  },
  rio_colores: {
    colores: {
      titulo: "El río de colores",
      texto: "Los tintes de la fábrica bajaron por el río y los peces mueren hasta {c}. Allá lo cuentan como una ofensa. ¿Qué les decimos?",
      cronica: "Los tintes de la fábrica bajaron por el río hasta {c}.",
    },
  },
  tren_sin_frenos: {
    golpe: {
      titulo: "El tren sin frenos",
      texto: "La vía de la cuesta estaba mojada y heló. El tren bajó sin poder frenar y llegó tarde y golpeado. {p} iba arriba.",
      cronica: "El tren bajó la cuesta helada sin frenos con {p} arriba.",
    },
    carga: {
      titulo: "El tren sin frenos",
      texto: "La vía de la cuesta estaba mojada y heló. El tren bajó sin poder frenar y llegó tarde y golpeado, solo con su carga.",
      cronica: "El tren bajó la cuesta helada sin frenos; solo llevaba carga.",
    },
  },
  silbato_no_sono: {
    pan: {
      titulo: "El silbato que no sonó",
      texto: "El silbato del turno llamó y nadie entró a la fábrica: {x}. {p} habla por los que se quedaron afuera.",
      cronica: "El silbato llamó y nadie entró a la fábrica; habló por ellos {p}.",
    },
    oscuro: {
      titulo: "El silbato que no sonó",
      texto: "Después de la noche a oscuras, el silbato del turno llamó y nadie entró a la fábrica. {p} habla por los que se quedaron afuera.",
      cronica: "Después de la noche a oscuras nadie entró a la fábrica; habló {p}.",
    },
  },
  mina_ahogada: {
    ahogada: {
      titulo: "La mina que se ahogó",
      texto: "Sin la bestia que sacaba el agua, la mina se fue llenando de a poco hasta que no se pudo bajar. {p} sacó las últimas herramientas.",
      cronica: "Sin la bomba de fuego la mina se anegó; {p} sacó las últimas herramientas.",
    },
  },
  noche_sin_luz: {
    tormenta: {
      titulo: "La noche sin luz",
      texto: "Vino la tormenta que se avisó y nadie protegió la red: se apagaron los barrios de menor prioridad. Fue una noche larga y fría.",
      cronica: "Vino la tormenta avisada, nadie protegió la red y los barrios quedaron a oscuras.",
    },
    corte: {
      titulo: "La noche sin luz",
      texto: "Se cortó la luz: {x}. Los barrios de menor prioridad pasaron la noche a oscuras, como en las cuevas de los abuelos.",
      cronica: "Se cortó la luz y los barrios de menor prioridad pasaron la noche a oscuras.",
    },
  },
  hilo_equivoco: {
    cero: {
      titulo: "El hilo que se equivocó",
      texto: "{p} golpeó un cero de más en la llave del telégrafo y una ciudad vendió barato lo que valía mucho. La hoja con el error se guarda como recuerdo.",
      cronica: "{p} mandó por el hilo un precio con un cero de más; la hoja se guarda.",
    },
  },
  grano_oscuras: {
    perdido: {
      titulo: "El grano a oscuras",
      texto: "La luz no volvió a tiempo a la galería del grano: {x}. Lo que crecía bajo las lámparas se perdió. {p} lo cuidaba.",
      cronica: "Sin luz, se perdió el grano de la galería que cuidaba {p}.",
    },
  },
  jarra_seca: {
    seca: {
      titulo: "La jarra seca",
      texto: "Las jarras de rayo se vaciaron y la fuerza no alcanzó a llenarlas: {x}. Esa noche no hubo con qué alumbrar.",
      cronica: "Las jarras de rayo se secaron y la luz se cortó.",
    },
  },
  luz_no_se_apago: {
    quemado: {
      titulo: "La luz que no se apagó",
      texto: "En el barrio a oscuras sacaron las hogueras viejas para alumbrarse. Una prendió más de lo que debía y {p} se quemó apagándola.",
      cronica: "En el barrio sin luz prendieron hogueras viejas y {p} se quemó.",
    },
    apagada: {
      titulo: "La luz que no se apagó",
      texto: "En el barrio a oscuras sacaron las hogueras viejas para alumbrarse. Una prendió más de lo que debía; la apagaron entre todos.",
      cronica: "En el barrio sin luz prendieron hogueras viejas; una se escapó y la apagaron.",
    },
  },
  puerta_fiesta: {
    fiesta: {
      titulo: "La puerta de la fiesta",
      texto: "En la fiesta quedó abierta la puerta sellada y el aire hecho a mano se fue: {x}. {p} fue quien la dejó así.",
      cronica: "En la fiesta quedó abierta la puerta sellada; la dejó {p}.",
    },
    abierta: {
      titulo: "La puerta abierta",
      texto: "La puerta sellada quedó abierta y el aire hecho a mano se fue: {x}. {p} fue quien la dejó así.",
      cronica: "Quedó abierta la puerta sellada y bajó el aire; la dejó {p}.",
    },
  },
  subir_ninos: {
    arriba: {
      titulo: "Los niños a la superficie",
      texto: "Con el aire que falta abajo, subieron a los niños a respirar a la superficie. {p} los llevó. Algunos nunca habían visto el cielo.",
      cronica: "Faltó el aire abajo y {p} subió a los niños a respirar arriba.",
    },
  },
  tanque_verde: {
    sucia: {
      titulo: "El tanque verde",
      texto: "Las algas del tanque enfermaron con el agua sucia y el cuarto respira peor: {x}. {p} lo notó primero.",
      cronica: "Las algas del tanque enfermaron con el agua sucia; lo notó {p}.",
    },
    quieta: {
      titulo: "El tanque verde",
      texto: "Las algas del tanque enfermaron y el cuarto respira peor: {x}. {p} lo notó primero.",
      cronica: "Las algas del tanque enfermaron y bajó el aire; lo notó {p}.",
    },
  },
  calor_subio: {
    sofocado: {
      titulo: "El calor que subió",
      texto: "El pozo de calor se cavó más hondo de lo que la roca aguanta y el cuarto se volvió un horno. {p} salió sofocado.",
      cronica: "Subió el calor del pozo hondo y {p} salió sofocado.",
    },
    vacio: {
      titulo: "El calor que subió",
      texto: "El pozo de calor se cavó más hondo de lo que la roca aguanta y el cuarto se volvió un horno. Ya no quedaba nadie adentro.",
      cronica: "Subió el calor del pozo hondo; el cuarto estaba vacío.",
    },
  },
  nunca_cielo: {
    piden: {
      titulo: "Los que nunca vieron el cielo",
      texto: "{p} creció con el barrio ya sellado y pide, con otros de su edad, subir a ver qué hay arriba del techo del mundo. ¿Los dejamos?",
      cronica: "{p} y los nacidos adentro pidieron subir a ver el cielo.",
    },
  },
  agua_no_volvio: {
    cano: {
      titulo: "El agua que no volvió",
      texto: "El tanque ya había bajado días antes y siguió bajando: {x}. Era un caño roto por donde nadie miraba. {p} lo encontró.",
      cronica: "El agua cerrada siguió bajando por un caño roto; lo encontró {p}.",
    },
  },
  telegrafo_calla: {
    calla: {
      titulo: "El telégrafo que calló",
      texto: "La ciudad ocupada murmura y su telégrafo dejó de contestar. {p} golpea la llave y del otro lado no viene nada.",
      cronica: "El telégrafo de la ciudad ocupada dejó de contestar; lo notó {p}.",
    },
  },
  comida_no_llega: {
    falta: {
      titulo: "La comida que no llegó",
      texto: "Con la ciudad alzada, el tren que traía la comida quedó parado: {x}. En la capital se miran las despensas.",
      cronica: "Con la ciudad alzada, el tren de la comida no llegó a la capital.",
    },
  },
};

/** Las cartas de aviso (señal o aviso antes): título y texto. */
export const AVISO_INDUSTRIA: Readonly<Record<string, { titulo: string; texto: string }>> = {
  bestia_sola: { titulo: "La máquina vieja", texto: "La bestia que sacaba el agua paró y la caldera vieja está oxidada. Si alguien la enciende sin mirar la válvula, puede arrancar sola." },
  tren_sin_frenos: { titulo: "La vía mojada", texto: "La vía de la cuesta del túnel está mojada y viene la helada. Un tren cargado puede no frenar." },
  luz_no_se_apago: { titulo: "Hogueras viejas", texto: "En el barrio sin luz están sacando las hogueras viejas para alumbrarse." },
  calor_subio: { titulo: "La roca se calienta", texto: "El pozo de calor se está cavando más hondo de lo que la roca aguanta. Abajo se siente el calor subir." },
};

/** Las opciones de las cartas que piden decidir (≤ 40) y la línea de la crónica de cada una (≤ 100). */
export const OPCIONES_INDUSTRIA: Readonly<Record<string, { op: readonly string[]; cronica: readonly string[] }>> = {
  rio_colores: {
    op: ["Pedir perdón y mandar pescado", "El río es de todos"],
    cronica: ["Pedimos perdón a {c} por los tintes y les mandamos pescado.", "Le dijimos a {c} que el río es de todos."],
  },
  silbato_no_sono: {
    op: ["Escuchar lo que piden", "Esperar a que vuelvan"],
    cronica: ["Se escuchó a los de la fábrica; {p} habló por ellos.", "Se esperó a que volvieran a la fábrica."],
  },
  nunca_cielo: {
    op: ["Que suban un día", "Abajo se vive"],
    cronica: ["Los nacidos adentro subieron un día a ver el cielo.", "Se les dijo a los nacidos adentro que abajo se vive."],
  },
};

/** El sello de las cartas que vienen de una cadena y la carta que cierra una cadena. */
export const CADENA_TX_INDUSTRIA = {
  sello: "Viene de antes",
  titulo: "Una cadena",
  texto: "Una cosa llevó a la otra. El «¿Por qué?» la cuenta entera, eslabón por eslabón.",
};
