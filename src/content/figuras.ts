/**
 * Textos del tramo 8d (figuras y legado; src/core/historia/figuras.ts, antepasados.ts y legado.ts). Propios.
 * Reciben nombres ya escritos y devuelven frases.
 */
import type { CausaCaida, Largo, PapelFigura } from "../core/historia/api";

/** Parentesco con la figura según las generaciones (1 = hija, 2 = nieta…). */
export function parentesco(gen: number, mujer: boolean): string {
  if (gen <= 1) return mujer ? "Hija" : "Hijo";
  if (gen === 2) return mujer ? "Nieta" : "Nieto";
  if (gen === 3) return mujer ? "Bisnieta" : "Bisnieto";
  if (gen === 4) return mujer ? "Tataranieta" : "Tataranieto";
  return "Descendiente";
}

/** El papel de una figura, para "jefe de los X". */
export const PAPEL_FIGURA: Readonly<Record<PapelFigura, string>> = {
  jefe: "jefe",
  heroe: "guerrera",
  sabio: "sabia",
  artesano: "artesana",
  fundador: "quien guio",
};

export const FIGURAS = {
  /** "Nieta de Kóded, jefe de los Rirubes, que fundó Kud («piedra») hace 140 años." */
  linaje: (rel: string, gen: number, nombre: string, quien: string, hecho: string | null) =>
    `${rel} de ${nombre}, ${quien}${hecho ? `, que ${hecho}` : ""}${gen > 4 ? ` (${gen} generaciones atrás)` : ""}.`,
  quienDe: (papel: string, pueblo: string) => `${papel} de los ${pueblo}`,
  porVia: (madre: boolean, nombre: string) => `por ${madre ? "su madre" : "su padre"}, ${nombre}`,
  padreDe: (nombre: string, padre: string, hecho: string) => `${nombre} venía de la sangre de ${padre}, que ${hecho}.`,
  // Hechos ("que …").
  fundo: (lugar: string, hace: number) => `fundó ${lugar} hace ${hace} años`,
  trajo: (saber: string, hace: number) => `trajo «${saber}» hace ${hace} años`,
  vencio: (pueblo: string, hace: number) => `venció a los ${pueblo} hace ${hace} años`,
  hizo: (obra: string, forma: string) => `hizo ${obra}, ${forma}`,
  mando: (anios: number) => `mandó ${anios} años`,
  guio: (de: string, hace: number) => `nos sacó de entre los ${de} hace ${hace} años`,
  vivio: (hace: number) => `murió hace ${hace} años`,
  // Lo que recuerdan los clanes.
  recuerdanFundador: (nombre: string, de: string | null, hace: number) =>
    `${nombre}, que los fundó hace ${hace} años${de ? ` al dejar a los ${de}` : ""}`,
  recuerdan: (nombre: string, epiteto: string, hace: number) => `${nombre}, ${epiteto}, hace ${hace} años`,
  recuerdanNada: "Todavía no nos contaron de los suyos",
};

/** El relato de los antepasados (tradición oral). */
export const RELATO_ANTEPASADOS = {
  texto: (pueblo: string, figura: string | null, hace: number, causa: string, lugar: string | null) =>
    `Fuimos los ${pueblo}.${figura ? ` ${figura}.` : ""} Hace ${hace} años se nos acabó todo por ${causa}${lugar ? `, y ${lugar} quedó vacío` : ""}; los que quedaron caminaron hasta aquí.`,
};

/** Tono del relato según cómo se acabaron: en guerra, orgullo; si no, pena. */
export const TONO_ANTEPASADOS = (causa: CausaCaida | undefined): "orgullo" | "pena" => (causa === "guerra" ? "orgullo" : "pena");

/** El largo del pasado en la pantalla de elegir lugar. */
export const LARGO_TEXTO: Readonly<Record<Largo, { nombre: string; linea: string }>> = {
  corta: { nombre: "Corto", linea: "200 a 300 años de historia antes de llegar: pocos pueblos caídos, rencores frescos." },
  media: { nombre: "Medio", linea: "400 a 700 años de historia antes de llegar." },
  larga: { nombre: "Largo", linea: "800 a 1000 años de historia: más ruinas, más saber perdido, rencores gastados." },
};

/** Resumen del pasado en la tarjeta del lugar. */
export const ANTES_DE_LLEGAR = {
  titulo: "📜 Antes de llegar",
  cargando: "Leyendo el pasado…",
  resumen: (anios: number, pueblos: number, caidos: number) =>
    `${anios} años de historia: ${pueblos} pueblos, ${caidos} ya no están.`,
  propio: (p: string, hace: number, causa: string) => `Tus antepasados, los ${p}, se acabaron hace ${hace} años por ${causa}.`,
  ruinas: (n: number) => (n === 0 ? "Ninguna ruina a 5 días de aquí." : `${n} ${n === 1 ? "ruina" : "ruinas"} a 5 días o menos:`),
  ruina: (nombre: string, tipo: string, pueblo: string, hace: number) => `${nombre}, ${tipo} de los ${pueblo}, cayó hace ${hace} años`,
  rencor: (clan: string, lo: string, hace: number) => `El clan ${clan} no olvida ${lo} (hace ${hace} años).`,
};
