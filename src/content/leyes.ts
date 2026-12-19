/**
 * Fase 7, tramo 3, "Sociedad": los textos de las leyes, las clases y el gobierno (reglas y fichas S12 a S15 en
 * docs/diseno.md, "Las reglas del tramo 3"). Texto propio. El motor está en src/core/sociedad/leyes.ts.
 *
 * Toda frase dice solo lo que la simulación hizo o midió. Límites (LIMITES): título 32, texto 230, opción 40,
 * crónica 100, ánimo 40.
 *
 * Los valores van por número (índice de VALUES en src/core/people/data.ts): 0 tradición, 1 trabajo, 2 ley,
 * 3 familia, 4 saber, 5 fe, 6 riqueza, 7 artesanía, 8 naturaleza, 9 paz. `[valor, signo]`: signo +1 es el polo
 * positivo ("Respeta la ley"), −1 el negativo ("Desprecia las normas").
 */

/** Las leyes posibles. El orden y los ids se guardan (bloque "leyes"): agregar al final. */
export type LeyId = "ronda" | "herencia" | "tabu" | "rito" | "fino";
export const LEY_IDS: readonly LeyId[] = ["ronda", "herencia", "tabu", "rito", "fino"];

export interface VarianteDef {
  /** La opción de la carta (≤ 40). */
  opcion: string;
  /** Lo que dice la ley, en una frase (panel, piedra, crónica). */
  dice: string;
  /** Quién la aprueba y quién no, por sus valores. */
  gusta: readonly (readonly [number, 1 | -1])[];
  disgusta: readonly (readonly [number, 1 | -1])[];
}

export interface LeyDef {
  id: LeyId;
  /** "la ley de la ronda". */
  nombre: string;
  /** Título de la carta (≤ 32). */
  titulo: string;
  variantes: readonly [VarianteDef, VarianteDef];
  /** Quién la rompe y cómo (panel, "¿Por qué?"). */
  rompe: string;
}

export const LEYES: Readonly<Record<LeyId, LeyDef>> = {
  ronda: {
    id: "ronda",
    nombre: "la ley de la ronda",
    titulo: "Una ley para la ronda",
    variantes: [
      { opcion: "Quien no espera, pierde su turno", dice: "Quien no espera su turno del agua, pierde el próximo.", gusta: [[2, 1], [1, 1]], disgusta: [[2, -1], [9, 1]] },
      { opcion: "Quien no espera, lo dice el corro", dice: "Quien no espera su turno del agua, queda avergonzado ante el corro.", gusta: [[9, 1], [3, 1]], disgusta: [[2, -1]] },
    ],
    rompe: "La rompe quien no espera su turno del agua.",
  },
  herencia: {
    id: "herencia",
    nombre: "la ley de herencias",
    titulo: "Una ley para las herencias",
    variantes: [
      { opcion: "Lo del muerto, para la sangre", dice: "Lo de un muerto va a su pareja o a su hijo mayor, aunque otro lo trabaje.", gusta: [[3, 1], [0, 1]], disgusta: [[1, 1]] },
      { opcion: "Lo del muerto, para quien lo trabaja", dice: "Lo de un muerto va a quien lo trabajaba, antes que a la sangre.", gusta: [[1, 1]], disgusta: [[3, 1], [0, 1]] },
    ],
    rompe: "La rompe quien dice que el muerto le prometió algo.",
  },
  tabu: {
    id: "tabu",
    nombre: "la ley de los vecinos",
    titulo: "Una ley para el trato",
    variantes: [
      { opcion: "No se toca, y quien lo toque paga", dice: "Lo que ofende a los vecinos no se les da; quien lo dé a escondidas, paga.", gusta: [[0, 1], [9, 1], [2, 1]], disgusta: [[6, 1]] },
      { opcion: "No se toca, sin castigo", dice: "Lo que ofende a los vecinos no se les da; cada cual responde por sí.", gusta: [[9, 1]], disgusta: [[6, 1], [2, 1]] },
    ],
    rompe: "La rompe quien trata a escondidas con lo que ofende a los vecinos.",
  },
  rito: {
    id: "rito",
    nombre: "la ley del rito",
    titulo: "Una ley para el rito",
    variantes: [
      { opcion: "Todos al rito de la doctrina", dice: "Una vez por estación, todos van al rito de la doctrina.", gusta: [[5, 1], [0, 1]], disgusta: [[5, -1], [9, 1]] },
      { opcion: "Cada credo, a su rito", dice: "Una vez por estación, cada credo va a su rito y nadie se burla del otro.", gusta: [[9, 1]], disgusta: [[0, 1]] },
    ],
    rompe: "La rompe quien no va al rito que la ley le manda.",
  },
  fino: {
    id: "fino",
    nombre: "la ley de lo fino",
    titulo: "Una ley para lo fino",
    variantes: [
      { opcion: "Lo fino es de todos", dice: "Las herramientas finas van a la repisa: las usa quien las necesita.", gusta: [[6, -1], [9, 1]], disgusta: [[7, 1], [6, 1]] },
      { opcion: "Lo fino es de quien lo tiene", dice: "Quien tiene lo fino lo guarda, y elige antes en el reparto.", gusta: [[7, 1], [6, 1]], disgusta: [[6, -1]] },
    ],
    rompe: "La rompe quien se guarda una herramienta fina que la ley manda a la repisa.",
  },
};

/** Por qué se pide cada ley: la causa que vio quien la pide (≤ 90 para que la carta quepa). */
export const LEY_CAUSA = {
  ronda: (n: number) => `rompieron la ronda del agua ${n} veces en un mes`,
  herencia: (a: string, b: string, cosa: string) => `${a} y ${b} pleitearon por ${cosa}`,
  tabu: (clan: string) => `los ${clan} se fueron ofendidos por un tabú`,
  ritoCisma: (e: string) => `se apartaron los de la palabra de ${e}`,
  ritoLejos: (n: number) => `${n} se alejan de la doctrina`,
  fino: (n: number, o: string) => `${n} trabajan a mano y miran lo fino de ${o}`,
} as const;

export const LEY = {
  sinLey: "Sin ley por ahora",
  cartaTexto: (quien: string, causa: string, ley: string, decide: string) =>
    `${quien} pide ${ley} porque ${causa}. La aprueban unos y otros no: cada opción dice cómo sería. Si no eliges, ${decide}.`.slice(0, 230),
  decideSola: (n: string, op: string) => `${n} elige «${op}»`,
  cartaCausa: (causa: string) => `Se pide porque ${causa}.`,
  quienConsejo: "El consejo",
  barra: (ley: string) => `Desde hoy rige ${ley}.`,
  cronicaNace: (ley: string, dice: string) => `Nació ${ley}: ${dice}`.slice(0, 100),
  cronicaRechaza: (quien: string, ley: string) => `${quien} pidió ${ley}; quedó sin ley.`.slice(0, 100),
  cronicaRompe: (n: string, ley: string) => `${n} rompió ${ley}.`.slice(0, 100),
  cronicaCastigo: (n: string, ley: string, juez: string) => `${n} rompió ${ley}; lo juzgó ${juez}.`.slice(0, 100),
  cronicaQuita: (ley: string, quienes: string) => `Se quitó ${ley}: la pedían quitar ${quienes}.`.slice(0, 100),
  cronicaMantiene: (ley: string, quienes: string) => `${quienes} pidieron quitar ${ley}; sigue.`.slice(0, 100),
  cronicaOlvida: (ley: string) => `Nadie hacía cumplir ${ley}: se olvidó.`.slice(0, 100),
  cronicaPorLey: (g: string, cosa: string, N: string, p: string) => `Por la ley, ${g} se quedó con ${cosa} de ${N}; ${p} lo pedía.`.slice(0, 100),
  quitarTitulo: (ley: string) => `Piden quitar ${ley}`.slice(0, 32),
  quitarTexto: (quienes: string, ley: string, porque: string, decide: string) =>
    `${quienes} no aceptan ${ley}: ${porque}. Si no eliges, ${decide}.`,
  quitarCausa: "Sus valores chocan con lo que la ley manda, o la rompieron y les pesó.",
  porqueRota: "la rompieron y les pesó lo que vino después",
  quitarOpciones: ["Mantenerla", "Quitarla"] as const,
  decideMantener: (n: string) => `${n} la mantiene`,
  decideQuitar: (n: string) => `${n} la quita`,
  porqueQuitar: (valores: string) => `${valores}`,
  // ánimo (≤ 40)
  justa: (ley: string) => `Le parece justa ${ley}`.slice(0, 40),
  injusta: (ley: string) => `Le parece injusta ${ley}`.slice(0, 40),
  castigado: "Lo castigaron por romper una ley",
  sinTurno: "Perdió su turno del agua por la ley",
  verguenza: "Lo avergonzaron ante el corro",
  ritoAjeno: "La ley lo manda a un rito ajeno",
  quitada: "Le quitaron una ley que quería",
  mantenida: "La ley que no quiere sigue",
  // respaldo
  aprueban: (b: string, ley: string) => `${b} aprueban ${ley}`,
  rechazan: (b: string, ley: string) => `${b} rechazan ${ley}`,
  seCumplen: "Hace cumplir las leyes",
  sinCastigo: "Las leyes se rompen sin castigo",
  // panel
  titulo: "Leyes",
  ninguna: "No hay leyes: nadie pidió una todavía. Las leyes nacen de un problema (la ronda rota, un pleito, un tabú, el rito, la envidia).",
  desde: (fecha: string, quien: string, causa: string) => `Rige desde ${fecha}. La pidió ${quien} porque ${causa}.`,
  opinan: (si: number, no: number) => `La aprueban ${si}; la rechazan ${no}.`,
  rotas: (n: number, c: number) => (n ? `Rota ${n} ${n === 1 ? "vez" : "veces"}; ${c} con castigo.` : "Nadie la rompió."),
  espera: (titulo: string) => `La carta «${titulo}» espera tu elección.`,
  cupo: (n: number, max: number) => `${n} de ${max} leyes: ${max === 2 ? "lo que no se escribe se recuerda de a poco" : max === 4 ? "el consejo recuerda algunas más" : "lo escrito no se olvida"}.`,
  rompio: (ley: string, fecha: string) => `Rompió ${ley} ${fecha}`,
  pueblo: (n: number) => (n ? `Difieren de las de la principal en ${n}.` : "Son las mismas de la principal."),
  noCumple: (g: string, c: string, ley: string) => `${g}, que gobierna ${c}, no hará cumplir ${ley}.`,
  llega: "llegó de la principal",
  piedra: "La piedra de las leyes",
  piedraEscrita: "La piedra de las leyes, grabada",
  piedraTexto: (n: number, dichos: string) => `${n === 1 ? "Una muesca, una ley" : `${n} muescas, ${n} leyes`}: ${dichos}`.slice(0, 230),
  castigoAgravio: "lo castigó por romper una ley",
  sinJuez: "nadie",
} as const;

/** Lo que mide cada ley (el efecto de la ficha S12): antes de la ley y desde que rige. */
export const EFECTO = {
  ronda: (antes: number, desde: number) => `Turnos rotos antes de la ley: ${antes}; desde que rige: ${desde}.`,
  herencia: (n: number) => (n ? `Pleitos que la ley evitó: ${n}.` : "Todavía no evitó ningún pleito."),
  tabu: (n: number) => `Confianza ganada con los vecinos: +${n}.`,
  rito: (antes: number, hoy: number) => `Se alejaban de la doctrina ${antes}; hoy, ${hoy}.`,
  fino: (antes: number, hoy: number) => `Envidiaban lo fino ${antes}; hoy, ${hoy}.`,
} as const;

// ------------------------------------------------------------------ gobierno por era y por ciudad

export type GobiernoId = "voz" | "consejo" | "escrita" | "gobernador";

export const GOBIERNO: Readonly<Record<GobiernoId, { nombre: string; texto: string; max: number }>> = {
  voz: {
    nombre: "La palabra de quien habla",
    texto: "Quien habla por todos pide las leyes y juzga a quien las rompe; el castigo deja rencor contra él. Sin escritura se recuerdan dos leyes.",
    max: 2,
  },
  consejo: {
    nombre: "La Voz y el consejo",
    texto: "El consejo de los mayores pide las leyes y decide por mayoría; juzga entre tres y deja menos rencor. Recuerda cuatro leyes.",
    max: 4,
  },
  escrita: {
    nombre: "La ley escrita",
    texto: "Las leyes se graban en la piedra y las guarda quien más respeta la ley; el castigo es el escrito, sin rencor. Seis leyes.",
    max: 6,
  },
  gobernador: {
    nombre: "El gobernador",
    texto: "Gobierna en nombre de la principal: hace cumplir las leyes del pueblo que le parecen bien y juzga a quien las rompe.",
    max: 4,
  },
};

export const GOB = {
  juez: (n: string) => `Juzga: ${n}.`,
  nadieJuzga: "Nadie juzga: sin quien habla, las leyes se rompen sin castigo.",
  consejo: (n: string) => `el consejo (${n})`,
  guardian: (n: string) => `${n}, que guarda las leyes`,
  gobernador: (n: string, c: string) => `${n}, en nombre de ${c}`,
  cambio: (de: string, a: string) => `El gobierno cambió: de «${de}» a «${a}».`.slice(0, 100),
  barra: (a: string) => `Ahora gobierna así: ${a}.`,
  sigue: "Las eras siguientes traerán otras formas.",
} as const;

// ------------------------------------------------------------------ clases

/** Clases por lo que cada adulto tiene en la mano (6g): índice 0 a mano, 1 con herramienta, 2 con lo fino. */
export const CLASE = [
  { nombre: "Los de a mano", ficha: "Trabaja a mano: no tiene herramienta" },
  { nombre: "Los de herramienta", ficha: "Tiene herramienta" },
  { nombre: "Los de lo fino", ficha: "Tiene lo fino" },
] as const;

export const CLASES = {
  titulo: "Quién tiene qué",
  vacio: "Nadie tiene herramientas todavía: todos trabajan a mano.",
  ficha: (clase: string, pieza: string) => (pieza ? `${clase}: ${pieza}` : clase),
  envidia: (o: string) => `Trabaja a mano; ${o} tiene lo fino`.slice(0, 40),
  deTodos: "Lo fino que tenía es de todos",
  envidian: (n: number) => (n ? `${n} envidian lo fino: trabajan a mano y quieren lo que otros tienen.` : "Nadie envidia lo fino."),
  rango: "Elige antes en el reparto: tiene lo fino",
  bando: "Los de manos desnudas",
  bandoPorque: "Trabajan a mano y otros tienen lo fino",
} as const;

/** Apego de una ciudad hija (src/core/ciudades/apego.ts): sus leyes no son las de la principal. */
export const APEGO_LEYES = (n: number) => `Sus leyes no son las de la principal (${n})`;
