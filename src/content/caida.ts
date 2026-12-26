/**
 * Textos de la colonia que cae (historia/caida.ts; ficha "La caída y la ruina que queda" en docs/diseno.md, cimiento 19).
 * Regla: nada de culpas inventadas. Cada línea dice lo que la crónica o los muertos dicen (qué pasó, cuándo y cuántos), en
 * orden; "llevó a" solo cuando el dato lo une (murieron de hambre durante la hambruna). Nombres y textos propios.
 */
import type { CausaCaida } from "../core/historia/api";

/** Familias de lo que pasó el último año (eslabones de la cadena), en el orden en que se cuentan si empatan. */
export type EslabonK =
  | "hambre"
  | "sequia"
  | "sed"
  | "fuego"
  | "hueste"
  | "guerra"
  | "bestia"
  | "fieras"
  | "peste"
  | "plaga"
  | "frio"
  | "agua"
  | "derrumbe"
  | "cisma"
  | "crisis"
  | "heridas"
  | "accidente"
  | "vejez"
  | "otra";

/** Qué es cada eslabón, en una palabra para la lista (con icono propio). */
export const ESLABON: Readonly<Record<EslabonK, { ico: string; nombre: string }>> = {
  hambre: { ico: "🍂", nombre: "Hambre" },
  sequia: { ico: "☀", nombre: "Sequía" },
  sed: { ico: "💧", nombre: "Sed" },
  fuego: { ico: "🔥", nombre: "Fuego" },
  hueste: { ico: "⚔", nombre: "Hueste" },
  guerra: { ico: "⚔", nombre: "Guerra" },
  bestia: { ico: "🐾", nombre: "Una Grande" },
  fieras: { ico: "🐺", nombre: "Fieras" },
  peste: { ico: "🤒", nombre: "Enfermedad" },
  plaga: { ico: "🐛", nombre: "Plaga del huerto" },
  frio: { ico: "❄", nombre: "Frío" },
  agua: { ico: "🌊", nombre: "Agua" },
  derrumbe: { ico: "🪨", nombre: "Derrumbe" },
  cisma: { ico: "⚡", nombre: "Cisma" },
  crisis: { ico: "😡", nombre: "Crisis" },
  heridas: { ico: "🩸", nombre: "Heridas" },
  accidente: { ico: "⚠", nombre: "Accidentes" },
  vejez: { ico: "🕯", nombre: "Vejez" },
  otra: { ico: "·", nombre: "Otras muertes" },
};

const veces = (n: number) => (n === 1 ? "una vez" : `${n} veces`);
const murieron = (m: number) => (m <= 0 ? "" : m === 1 ? "; murió uno" : `; murieron ${m}`);

/** Una línea de la cadena: "Verano del año 12: hambre (empezó y duró 9 días); murieron 4." Solo lo que se sabe. */
export function lineaEslabon(k: EslabonK, cuando: string, hechos: number, muertos: number): string {
  const n = ESLABON[k].nombre.toLowerCase();
  switch (k) {
    case "hambre":
      return `${cuando}: hubo hambre${hechos > 1 ? ` (${veces(hechos)})` : ""}${murieron(muertos)}.`;
    case "sed":
      return `${cuando}: faltó el agua${murieron(muertos)}.`;
    case "sequia":
      return `${cuando}: no llovió${murieron(muertos)}.`;
    case "fuego":
      return `${cuando}: hubo fuego${hechos > 1 ? ` (${veces(hechos)})` : ""}${murieron(muertos)}.`;
    case "hueste":
      return `${cuando}: llegó una hueste${murieron(muertos)}.`;
    case "cisma":
      return `${cuando}: la colonia se partió en un cisma.`;
    case "crisis":
      return `${cuando}: alguien perdió la cabeza${hechos > 1 ? ` (${veces(hechos)})` : ""}.`;
    case "vejez":
      return `${cuando}: ${muertos === 1 ? "murió uno de viejo" : `murieron ${muertos} de viejos`}.`;
    case "heridas":
      return `${cuando}: ${muertos === 1 ? "uno murió de sus heridas" : `${muertos} murieron de sus heridas`}.`;
    case "accidente":
      return `${cuando}: ${muertos === 1 ? "uno murió en un accidente" : `${muertos} murieron en accidentes`}.`;
    case "otra":
      return `${cuando}: ${muertos === 1 ? "uno murió de causas que nadie supo" : `${muertos} murieron de causas que nadie supo`}.`;
    default:
      return `${cuando}: ${n}${hechos > 1 ? ` (${veces(hechos)})` : ""}${murieron(muertos)}.`;
  }
}

/** La frase de la ruina: cómo cayó, con lo que de verdad pasó (reemplaza a la genérica de `caidaFrase`). */
export function fraseCaida(causa: CausaCaida, como: "murieron" | "se_fueron", principal: string | null): string {
  if (como === "se_fueron") return principal ? `la dejaron después de ${principal}` : "la dejaron los que quedaban";
  return principal ? `se apagó con ${principal}` : "se apagó";
}

/** Cómo se nombra lo que más pesó, para la frase ("el hambre", "el fuego y el hambre"). */
export const PESO: Readonly<Record<EslabonK, string>> = {
  hambre: "el hambre",
  sequia: "la sequía",
  sed: "la sed",
  fuego: "el fuego",
  hueste: "la hueste",
  guerra: "la guerra",
  bestia: "una Grande",
  fieras: "las fieras",
  peste: "la enfermedad",
  plaga: "la plaga de los huertos",
  frio: "el frío",
  agua: "el agua",
  derrumbe: "un derrumbe",
  cisma: "el cisma",
  crisis: "las crisis",
  heridas: "las heridas",
  accidente: "los accidentes",
  vejez: "la vejez",
  otra: "lo que nadie supo",
};

export const CAIDA = {
  titulo: (nombre: string) => `Cayó ${nombre}`,
  tituloIda: (nombre: string) => `Dejaron ${nombre}`,
  nadie: (nombre: string) => `No queda nadie en ${nombre}.`,
  seFueron: (nombre: string, n: number) => `${n === 1 ? "La última se fue" : `Los ${n} que quedaban se fueron`} de ${nombre}.`,
  ultimo: (quien: string, causa: string) => `${quien} fue el último: murió de ${causa}.`,
  cadenaTitulo: "El último año, en orden",
  sinCadena: "La crónica no guarda nada grande del último año: se fueron apagando.",
  pesoTitulo: "Lo que más pesó",
  peso: (que: string, muertos: number, total: number) => (muertos > 0 ? `${que}: ${muertos} de los ${total} muertos del último año.` : `${que}.`),
  quedaTitulo: "Lo que queda",
  queda: (tipo: string, causa: string) => `Una ruina en el mundo: ${tipo} que ${causa}.`,
  piezas: (n: number) => `${n === 1 ? "Una pieza con nombre quedó" : `${n} piezas con nombre quedaron`} entre los restos.`,
  tumbas: (n: number) => (n === 1 ? "Una tumba." : `${n} tumbas.`),
  altar: (n: number) => (n === 1 ? "El altar de su dios." : `${n} altares.`),
  otraPartida: "Otra colonia en este mundo la encontrará: lo que quedó se puede hallar y estudiar.",
  otraHint: "La ruina queda guardada en este teléfono para la próxima partida en este mundo.",
  // La crónica de la partida (el último hecho) y la carta cuando cae una ciudad con otras vivas.
  cronica: (nombre: string, frase: string, anio: number) => `En el año ${anio}, ${nombre} ${frase}. Quedó la ruina.`,
  cartaCiudad: (nombre: string, frase: string) => `${nombre} ${frase}. Queda su ruina en el mundo; el pueblo sigue en las demás ciudades.`,
  causaCiudad: (lineas: string) => `Lo que pasó allá: ${lineas}`,
  // Dejar la colonia (los vivos se van).
  dejarBoton: "🚶 Dejar la colonia",
  dejarPregunta: (n: number) => `¿Se van los ${n} que quedan? La colonia queda como ruina en el mundo y la partida termina.`,
  dejarSi: "Sí, que se vayan",
  dejarNo: "No",
  dejarNoCiudades: "Con otras ciudades, la gente se muda desde 🏘 Pueblo.",
  // La otra partida: lo que se halla en la ruina de una colonia que cayó.
  hallaCaida: (quien: string, nombre: string, frase: string, anios: number, fuego: boolean) =>
    `${quien} llegó a lo que fue ${nombre}. Hace ${anios} años ${frase}. Quedan muros${fuego ? ", ceniza" : ""} y lo que no se llevaron.`,
  entreCeniza: (pieza: string, glosa: string, que: string, autor: string, colonia: string, anios: number) =>
    `Entre la ceniza de ${colonia} apareció ${pieza} («${glosa}»), ${que} que hizo ${autor} hace ${anios} años.`,
  entreRestos: (pieza: string, glosa: string, que: string, autor: string, colonia: string, anios: number) =>
    `Entre los restos de ${colonia} apareció ${pieza} («${glosa}»), ${que} que hizo ${autor} hace ${anios} años.`,
  cuentan: "Se cuenta que cayó así:",
} as const;
