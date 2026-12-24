/**
 * La calidad de una atención (tramo E1; regla E5 de "Enfermería y zonas" en docs/diseno.md). Puro: recibe lo que ya se
 * miró del mapa y de las personas (`Lugar`, `Mano`) y devuelve las partes en puntos, la suma con sus topes
 * (`sumarAtencion` del contrato), el grado, las dos causas que más pesaron y la que faltó (cimiento 21).
 *
 * La costura con E2 (tratamientos y saberes) es `Tratar`: E1 trae el tratamiento de siempre (lavar y apretar; con la
 * Hierba de la herida, musgo); E2 lo reemplaza con el que pide la clase de la herida (`PIDE`) y sus saberes.
 */
import { PUNTOS, sumarAtencion, gradoDe, type Atencion, type PartesAtencion, type Tratamiento, type ClaseHerida } from "./api";
import { CAUSA_ATENCION, FALTO, GRADO_NOMBRE, HECHO, LINEA_ATENCION, LINEA_ATENCION_NADA } from "../../content/enfermeria";

/** Lo que tiene el lugar donde se atiende (regla E2). */
export interface Lugar {
  /** Está en una cama de curar. */
  cama: boolean;
  /** La cama de curar está limpia (sin cama, da igual). */
  limpia: boolean;
  agua: boolean;
  luz: boolean;
  limpio: boolean;
}

/** Quien atiende: su nivel de medicina y cómo está. */
export interface Mano {
  nombre: string;
  medicina: number;
  /** Cansancio, hambre o mal ánimo, en puntos (0 a −10). */
  animo: number;
}

/** Lo que se hace y con qué (E1 por defecto; E2 lo reemplaza). */
export interface Tratamiento0 {
  /** Puntos de saber (0..15): 15 si sabe lo que la herida pide, 5 si solo lava y aprieta. */
  saber: number;
  /** Puntos de remedio (0..20). */
  remedio: number;
  trat: Tratamiento[];
  /** Lo que pedía y no se supo (para "faltó alguien que supiera …"), o "". */
  noSupo: string;
}

/** La costura de E2: qué tratamiento hace `quien` (persona) sobre la herida de clase `clase` (null sin clase) en `lugar`. */
export type Tratar = (quien: number, clase: ClaseHerida | null, conHierba: boolean, lugar?: Lugar) => Tratamiento0;

/** E1: sin clases de herida, lavar y apretar; con la Hierba de la herida, saber entero y musgo como remedio. */
export const TRATAR_E1: Tratar = (_q, _clase, conHierba) =>
  conHierba ? { saber: PUNTOS.saber, remedio: PUNTOS.musgo, trat: ["lavar", "apretar", "musgo"], noSupo: "" } : { saber: PUNTOS.saberSolo, remedio: 0, trat: ["lavar", "apretar"], noSupo: "" };

export function partesDe(mano: Mano, lugar: Lugar, t: Tratamiento0, suerte: number): PartesAtencion {
  const lug = (lugar.cama && lugar.limpia ? PUNTOS.cama : 0) + (lugar.agua ? PUNTOS.agua : 0) + (lugar.luz ? PUNTOS.luz : 0) + (lugar.limpio ? PUNTOS.limpio : 0);
  return {
    mano: Math.min(PUNTOS.mano, mano.medicina * PUNTOS.manoPorNivel),
    saber: t.saber,
    lugar: lug,
    remedio: t.remedio,
    animo: Math.max(PUNTOS.animo, mano.animo),
    suerte: Math.max(-PUNTOS.suerte, Math.min(PUNTOS.suerte, suerte)),
  };
}

const conC = (s: string, c: string) => s.replace("{c}", c);

/**
 * La atención entera: puntos, grado, dos causas y lo que faltó. `quien` es la persona que atiende y `dia` el día de
 * juego. Las causas se eligen por lo que más sumó; la suerte se dice solo si movió el grado.
 */
export function atender(quien: number, dia: number, mano: Mano, lugar: Lugar, t: Tratamiento0, suerte: number): Atencion {
  const p = partesDe(mano, lugar, t, suerte);
  const puntos = sumarAtencion(p);
  const sinSuerte = sumarAtencion({ ...p, suerte: 0 });
  const grado = gradoDe(puntos);
  const c = mano.nombre;
  // Lo que sumó, de más a menos (empates en este orden fijo).
  const suma: [number, string][] = [
    [p.mano, p.mano >= 16 ? conC(CAUSA_ATENCION.mano, c) : ""],
    [p.saber, p.saber >= PUNTOS.saber ? conC(CAUSA_ATENCION.saber, c) : conC(CAUSA_ATENCION.soloLava, c)],
    [lugar.cama && lugar.limpia ? PUNTOS.cama : 0, CAUSA_ATENCION.cama],
    [p.remedio, CAUSA_ATENCION.remedio],
    [lugar.agua ? PUNTOS.agua : 0, CAUSA_ATENCION.agua],
    [lugar.luz ? PUNTOS.luz : 0, CAUSA_ATENCION.luz],
    [lugar.limpio ? PUNTOS.limpio : 0, CAUSA_ATENCION.limpio],
  ];
  const causas: string[] = [];
  const orden = suma.map((x, k) => ({ v: x[0], s: x[1], k })).filter((x) => x.v > 0 && x.s).sort((a, b) => b.v - a.v || a.k - b.k);
  for (const x of orden) if (causas.length < 2) causas.push(x.s);
  if (causas.length < 2 && p.mano < 16) causas.push(conC(CAUSA_ATENCION.manoPoca, c));
  if (p.animo < 0) causas[causas.length >= 2 ? 1 : causas.length] = conC(CAUSA_ATENCION.cansado, c);
  if (gradoDe(sinSuerte) !== grado) causas[causas.length >= 2 ? 1 : causas.length] = puntos > sinSuerte ? CAUSA_ATENCION.suerteMas : CAUSA_ATENCION.suerteMenos;
  // Lo que faltó: lo que más puntos habría dado (en este orden).
  const falta: [number, string][] = [
    [!lugar.cama ? PUNTOS.cama : !lugar.limpia ? PUNTOS.cama : 0, !lugar.cama ? FALTO.cama : FALTO.sucia],
    [PUNTOS.saber - p.saber, t.noSupo ? FALTO.saber.replace("{x}", t.noSupo) : ""],
    [p.remedio === 0 ? PUNTOS.musgo : 0, FALTO.remedio],
    [lugar.agua ? 0 : PUNTOS.agua, FALTO.agua],
    [lugar.luz ? 0 : PUNTOS.luz, FALTO.luz],
    [lugar.limpio ? 0 : PUNTOS.limpio, FALTO.limpio],
  ];
  let falto = "",
    fv = 0;
  for (const [v, s] of falta) if (s && v > fv) (fv = v), (falto = s);
  return { quien, dia, puntos, grado, causas: causas.slice(0, 2), falto, hecho: t.trat.map((x) => HECHO[x]), trat: t.trat.slice() };
}

/** La línea de la tarjeta: "Atención buena: Ovo sabe coser y la cama estaba limpia; faltó agua cerca". */
export function lineaAtencion(a: Atencion): string {
  const g = GRADO_NOMBRE[a.grado];
  const x = a.causas[0] ?? "";
  let y = a.causas[1] ?? "";
  // "Ovo tiene buena mano y solo supo lavar" (sin repetir el nombre).
  const n = x.split(" ")[0];
  if (n && y.startsWith(`${n} `) && x.startsWith(`${n} `)) y = y.slice(n.length + 1);
  const base = (a.falto ? LINEA_ATENCION : LINEA_ATENCION_NADA).replace("{g}", g).replace("{a}", x).replace("{x}", a.falto);
  return y ? base.replace("{b}", y) : base.replace(" y {b}", "");
}
