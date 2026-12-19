/**
 * Fase 6b-3: textos del aire (humo, chimenea, viento). El núcleo está en src/core/systems/aire.ts. Fichas en
 * docs/diseno.md ("Fichas de la 6b-3"); decisión en docs/decisiones.md ("Fase 6b-3").
 */

/** Grosor del humo de un cuarto: 0 limpio, 1 ligero, 2 humo, 3 cargado. */
export const HUMO_PALABRA: readonly string[] = ["limpio", "ligero", "con humo", "cargado"];

/** El viento de hoy, en palabras (0..3). */
export const VIENTO_HOY: readonly string[] = ["sin viento", "brisa", "viento", "vendaval"];

const pl = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

export const AIRE = {
  /** Línea del humo en la tarjeta del suelo de un cuarto cerrado. */
  humo: (palabra: string, n: number, salidas: string, viento: string) => `Humo: ${palabra} (${n} de 100) · ${salidas} · ${viento} hoy.`,
  salidas: (chim: number, esc: number) =>
    chim + esc === 0 ? "sin salida: solo la roca lo deja pasar" : [chim ? `sale por ${pl(chim, "chimenea", "chimeneas")}` : "", esc ? `${chim ? "y " : "sale "}por ${pl(esc, "escalera", "escaleras")}` : ""].filter(Boolean).join(" "),
  humoEfecto: (nivel: number) =>
    nivel >= 3 ? "Quien está aquí tose y duerme mal; el cuarto pierde calidad." : nivel >= 2 ? "Molesta: quien está aquí respira humo; el cuarto pierde calidad." : "Todavía no molesta.",
  abierto: "Galería grande y abierta: el humo se reparte y no se junta.",
  /** La chimenea en la tarjeta. */
  chimeneaObra: (hechos: number, total: number) => `Chimenea en obra: ${hechos} de ${total} ${total === 1 ? "nivel" : "niveles"} hasta la superficie.`,
  chimeneaHecha: (total: number, tira: number, viento: string) => `Chimenea de ${total} ${total === 1 ? "nivel" : "niveles"}: saca ${tira} de humo por hora (${viento} hoy; con más viento, tira más).`,
  chimeneaPor: (porque: string) => `La cavaron solos: ${porque}`,
  chimeneaPuede: (z: number) => `Aquí se puede abrir una chimenea: ${pl(z, "nivel", "niveles")} de roca hasta el cielo.`,
  /** Por qué no se puede abrir una chimenea en una casilla. */
  no: {
    superficie: "En la superficie el humo ya sale al cielo.",
    suelo: "Va sobre el suelo libre o sobre una hoguera, bajo tierra.",
    hondo: (max: number) => `Muy hondo: una chimenea sube ${max} niveles como mucho.`,
    agua: "Arriba hay agua: el tiro la traería abajo.",
    duro: "Arriba hay algo que no se cava.",
    hay: "Ya hay una chimenea aquí.",
    tope: (max: number) => `Ya hay ${max} chimeneas.`,
  },
  /** Mensajes. */
  dicho: {
    puesta: (z: number) => `Van a abrir una chimenea: ${pl(z, "nivel", "niveles")} hasta la superficie.`,
    sola: (cuarto: string) => `${cuarto} junta humo: van a abrir una chimenea (🗑 Demoler la quita).`,
    hecha: (quien: string) => `${quien} terminó la chimenea: el humo sale al cielo.`,
    quitada: "Se quitó la chimenea.",
    primerHumo: (cuarto: string) => `${cuarto} se está llenando de humo: no tiene por dónde salir.`,
  },
  /** La carta de "Preguntan": el cuarto con humo. */
  carta: {
    titulo: "Un cuarto junta humo",
    texto: (cuarto: string, n: number) =>
      `${cuarto} lleva dos días con humo (${n} de 100): quien está ahí respira humo y tose. Una chimenea, un tiro angosto hasta la superficie, lo saca; con viento, tira más.`,
    opciones: ["⛏ Abrir una chimenea", "Dejarlo así"],
    causa: "El fuego bajo tierra echa humo, y un cuarto cerrado no tiene por dónde sacarlo.",
  },
  porque: (cuarto: string) => `${cuarto} llevaba dos días con humo.`,
  cuartoDe: (z: number) => `El cuarto del nivel −${z}`,
  cronica: {
    primerHumo: (z: number) => `Por primera vez un cuarto del nivel −${z} se llenó de humo y la gente tosió.`,
    chimenea: (quien: string) => `${quien} abrió la primera chimenea y el humo salió al cielo.`,
  },
} as const;

/** La calidad de un cuarto con humo (obras.ts, `humoHook`). */
export const AIRE_CALIDAD = {
  humo: "humo: no tiene tiro",
  cargado: "humo cargado: se tose",
  sube: "abrir una chimenea (🔨 Hogar)",
} as const;
