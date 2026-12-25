/**
 * Salas equipadas y confort, parte 1: el comedor con mesa (diseño "Colonia Enana: salas equipadas y confort", aprobado
 * por David el 2026-12-25 con "Sí, las cinco"; decisión "Salas equipadas, parte 1" en docs/decisiones.md). Datos y
 * textos propios; el módulo es src/core/systems/salas.ts.
 *
 * Límites: línea de la tarjeta ≤ 80 letras; aviso de la barra ≤ 120; etiqueta de la ficha ≤ 40.
 */
import { SalaTipo } from "./cava";
import { Forma, FORMA_ASIENTO, FORMA_LAMPARA } from "./formas";

/** Una cosa del equipo de una sala: la forma, cuántas, la piedra que lleva cada una y los ticks de tallarla (al 100 %). */
export interface EquipoDef {
  f: number;
  n: number;
  piedra: number;
  ticks: number;
}

/**
 * El equipo corto de cada sala (tabla "Qué hace cómoda a cada sala"), en el orden en que se hace. Parte 1: solo el
 * comedor (mesa, una lámpara y dos bancos: cuatro piezas, el tope por sala; 5 piedras). Las otras cuatro salas llegan
 * en la parte 2.
 */
export const EQUIPO: Readonly<Partial<Record<number, readonly EquipoDef[]>>> = {
  [SalaTipo.Comedor]: [
    { f: Forma.Mesa, n: 1, piedra: 2, ticks: 360 },
    { f: FORMA_LAMPARA, n: 1, piedra: 1, ticks: 180 },
    { f: FORMA_ASIENTO, n: 2, piedra: 1, ticks: 180 },
  ],
};

/** Las clases de material que este módulo talla hoy (parte 1: la piedra; madera y barro cocido, en la parte 3). */
export const CLASES_QUE_SE_HACEN: readonly string[] = ["piedra"];
/** Tope de piezas por sala (freno del diseño). */
export const PIEZAS_POR_SALA = 4;
/** Adultos por cada pieza que se hace a la vez ("una pieza a la vez por cada cuatro adultos"). */
export const ADULTOS_POR_PIEZA = 4;
/** Ticks de dejar la pieza en su lugar, parado sobre la casilla. */
export const PONER_TICKS = 40;
/** Medio día esperando al mejor artesano: después talla el mejor de los que están libres. */
export const ESPERA_MEJOR = 600;
/** Cuánto espera la carta de "Preguntan todo" si se dice que no (una estación). */
export const NO_TICKS = 1200 * 15;
/** Grados de diferencia que hacen falta para cambiar una pieza por otra del mismo escalón ("dos grados mejor"). */
export const GRADOS_PARA_CAMBIAR = 2;

/** Textos de las salas equipadas. */
export const SALAS = {
  tramo: ["pelado", "sencillo", "cuidado", "digno"] as const,
  /** Lo que da cada tramo del comedor (la línea "Da"). */
  da: {
    comedor: ["Nada todavía: comen de pie.", "Nada todavía: le falta su equipo.", "Comen más contentos (+1).", "Comen mucho más contentos (+3)."] as const,
  },
  tiene: "Tiene",
  faltaDigno: "Le falta para digno",
  faltaCuidado: "Le falta",
  daK: "Da",
  nada: "nada de su equipo",
  todo: "nada: está completo y es digno",
  /** "una mesa, dos bancos y una lámpara" */
  cuantos: (n: number, uno: string, varios: string, art: "el" | "la") => (n === 1 ? `${art === "la" ? "una" : "un"} ${uno}` : `${n === 2 ? "dos" : n === 3 ? "tres" : String(n)} ${varios}`),
  /** "mesa de granito, buena, de Hilda" */
  pieza: (nombre: string, mat: string, grado: string, autor: string) => `${nombre} de ${mat}${grado ? `, ${grado}` : ""}${autor ? `, de ${autor}` : ""}`,
  alDia: (que: string) => `cambiar ${que} por lo que ya saben hacer`,
  bello: "losas, paredes pulidas, un grabado o una pieza fina",
  molestia: {
    humo: "sacar el humo",
    agua: "secar la pared que rezuma",
    apretados: "otro comedor: comen muy apretados",
    tumba: "sacar la tumba",
    sucio: "barrerlo",
  },
  molestiaCausa: {
    humo: "humo",
    agua: "agua en la pared",
    apretados: "muy apretados",
    tumba: "una tumba adentro",
    sucio: "sucio",
  },
  /** La causa del tramo en la tarjeta del cuarto ("−1 humo"). */
  causaEquipo: (tiene: number, total: number) => `equipo: ${tiene} de ${total}`,
  causaAlDia: "al día con lo que saben hacer",
  causaViejo: "con cosas de antes",
  causaBello: (que: string) => `bello: ${que}`,
  // La barra y la ficha.
  tallando: (quien: string, que: string, sala: string) => `${quien} talla ${que} para ${sala}.`,
  lleva: (quien: string, que: string, sala: string) => `${quien} lleva ${que} a ${sala}.`,
  puesta: (que: string, sala: string, tramo: string) => `${que} ya está en ${sala}: queda ${tramo}.`,
  cambiada: (nueva: string, vieja: string) => `Cambian ${vieja} por ${nueva}; la vieja se desarma y vuelve la mitad de la piedra.`,
  noMejor: (que: string) => `${que} no salió mejor que la que hay: la desarman y vuelve la mitad de la piedra.`,
  sinPiedra: (que: string) => `No alcanzó la piedra para ${que}: lo dejan para cuando sobre.`,
  labelTallar: (w: boolean) => (w ? "Talla una pieza para una sala" : "Va a tallar una pieza para una sala"),
  labelLlevar: (w: boolean) => (w ? "Deja la pieza en su sala" : "Lleva una pieza a su sala"),
  momento: (quien: string) => `${quien} deja la primera mesa en el comedor`,
  momentoNombre: "Primera mesa del comedor",
  // "Preguntan todo": una carta por sala, no por pieza.
  carta: {
    titulo: (sala: string) => `¿Equipan ${sala}?`,
    texto: (que: string, piedra: number) => `Quieren tallar ${que} en piedra, con lo que sobra de la reserva (${piedra} piedras). Lo harán de a una pieza.`,
    opciones: ["Sí, que lo equipen", "Todavía no"] as const,
    causa: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} está vacío: comen de pie y a oscuras.`,
    si: (sala: string) => `Van a equipar ${sala}.`,
    no: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} queda como está; lo vuelven a pedir en una estación.`,
  },
  /** La sala por su tipo, con artículo ("el comedor"). */
  el: { [SalaTipo.Comedor]: "el comedor" } as Readonly<Partial<Record<number, string>>>,
  nombre: { [SalaTipo.Comedor]: "Comedor" } as Readonly<Partial<Record<number, string>>>,
};

/** La fila "Equipar" de la hoja "Lo que falta". */
export const FALTA_EQUIPO = {
  causa: (sala: string, que: string) => `${sala[0].toUpperCase()}${sala.slice(1)} no tiene ${que}`,
  hacen: (que: string, n: number, total: number) => `Tallan ${que} (${n} de ${total})`,
  llevan: (que: string) => `Llevan ${que} a su sala`,
  espera: "Esperan piedra que sobre de la reserva",
  pide: "Esperan tu sí (la carta de la sala)",
  nota: "«Lo básico solos» equipa el comedor; «Preguntan todo» te pide el sí.",
};

/** El cuarto del comedor cavado (la tarjeta del cuarto: `Obras.cuarto`). */
export const CUARTO_COMEDOR = {
  nombre: "Comedor",
  porque: "La sala que cavaron para comer juntos.",
  efecto: "Comer aquí alegra; con su mesa y su luz, más.",
};
