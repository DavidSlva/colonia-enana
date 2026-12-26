/**
 * Fase 9a: las ganas de guerra de un clan (regla 1 de "Fase 9: guerra y diplomacia" en docs/diseno.md). Funciones
 * PURAS sobre un `EntornoClan` que arma `guerra/index.ts` desde el estado (comercio, exterior, mundo, personas, fe,
 * defensa): cada parte de la meta tiene su frase, y el "¿Por qué 62?" es la lista de partes tal cual (nunca miente: las
 * pruebas vuelven a armar el entorno del día y comparan). Todo en enteros.
 */
import { tramoDeGanas, type CausaVista, type Razon, type TramoGanas } from "./api";
import type { GuerraDificultad } from "../../content/dificultad";
import { GANAS, PARTE } from "../../content/guerra";
import { ASALTO } from "../../content/sequia";

/** De dónde sale cada parte (las razones posibles de una guerra son agravio, sangre, rencor, codicia y fe). */
export type ParteK =
  | "agravio"
  | "sangre"
  | "rencor"
  | "codicia"
  | "caracter"
  | "ocasion"
  | "fe"
  | "confianza"
  | "dependencia"
  | "parientes"
  | "prendas"
  | "tregua"
  | "fuerza"
  | "peso"
  | "ajena"
  | "compra"
  | "hambre";

export interface Parte {
  k: ParteK;
  p: number;
  frase: string;
  /** Tick del hecho que la causa (para la razón; −1 si es un estado). */
  t: number;
}

/** Lo que el sistema sabe de un clan el día de hoy (lo arma `guerra/index.ts`; las pruebas lo vuelven a armar). */
export interface EntornoClan {
  nombre: string;
  /** Agravios vivos del comercio (7c): peso sumado, la frase del mayor y su año. */
  agravio: { p: number; x: string; y: number; t: number } | null;
  /** Agravios de guerra (enviado dañado, tregua rota, prenda dañada, escarmiento): peso, frase y tick. */
  agravioGuerra: { p: number; x: string; t: number }[];
  /** Sangre: sus muertos en una guerra con nosotros (peso que se gasta lento). */
  sangre: { p: number; x: string; t: number } | null;
  /** Rencor que nos guardan (8c y 8a, `Exterior.rencor(c, −1)`). */
  rencor: { p: number; cx: string } | null;
  /** ¿Nos vieron? (tratos, visitas o migrantes): sin contacto no hay codicia de lo nuestro. */
  contacto: boolean;
  /** La riqueza que vieron (la métrica de la colonia; nunca lo escondido, que no la cuenta). */
  riqueza: number;
  /** Lo que les falta en su tierra y nosotros tenemos de sobra (frase corta) o null. */
  leFalta: string | null;
  apinado: boolean;
  belicoso: boolean;
  /** Valor "paz" de su cultura (−50..50) y "riqueza" (−50..50). */
  paz: number;
  ansiaRiqueza: number;
  /** Ocasión: nos vieron débiles. */
  hambre: boolean;
  otraGuerra: string | null;
  marchan: boolean;
  fe: CausaVista[];
  /** Relación con la colonia (−100..100). */
  confianza: number;
  /** Lotes que les dimos que todavía usan (hartazgo de la 7c) y el bien que más. */
  dependencia: { n: number; que: string };
  parientes: number;
  prendas: number;
  /** Año en que termina la tregua viva (0 sin tregua). */
  tregua: number;
  fuerzaVista: CausaVista | null;
  /** Peso de la guerra que ya cargan con nosotros (0..100). */
  peso: number;
  /** Otra guerra suya con un clan (8c), o null. */
  ajena: string | null;
  /** Lo que resta todavía la paz que se compró (0..). */
  compra: number;
  /**
   * Sequías, parte 4: el clan pasa hambre por la sequía (su hambruna tiene menos de un año) y cuánto pesa (0..100) que
   * le negamos comida; null o sin el campo: no pasa hambre.
   */
  hambreSuya?: { negada: number } | null;
  /** Agregado 9g: partes que dejan los sucesos raros de guerra (espía, batalla de los dos, nieve…). */
  raras?: { k: ParteK; p: number; frase: string; t: number }[];
}

const idiv = (a: number, b: number) => Math.trunc(a / b);
const tope = (v: number, max: number) => Math.max(0, Math.min(max, v));

/** Las partes de la meta, cada una con su frase (las que valen 0 no salen). */
export function partesDe(e: EntornoClan, dif: GuerraDificultad): Parte[] {
  const out: Parte[] = [];
  const add = (k: ParteK, p: number, frase: string, t = -1) => {
    if (p !== 0) out.push({ k, p, frase, t });
  };
  // Suman.
  if (e.agravio && e.agravio.p > 0) add("agravio", tope(e.agravio.p, GANAS.agravioMax), PARTE.agravio(e.agravio.x, e.agravio.y), e.agravio.t);
  let ag = 0;
  let mayor: EntornoClan["agravioGuerra"][number] | null = null;
  for (const a of e.agravioGuerra) {
    ag += a.p;
    if (!mayor || a.p > mayor.p) mayor = a;
  }
  if (mayor && ag > 0) add("agravio", tope(ag, GANAS.agravioGuerraMax), mayor.x, mayor.t);
  if (e.sangre && e.sangre.p > 0) add("sangre", tope(e.sangre.p, GANAS.sangreMax), e.sangre.x, e.sangre.t);
  if (e.rencor && e.rencor.p > 0) add("rencor", tope(e.rencor.p >> 1, GANAS.rencorMax), PARTE.rencor(e.rencor.cx));
  const cod = (v: number) => idiv(v * dif.codiciaPct, 100);
  if (e.contacto && e.riqueza > 0) add("codicia", cod(tope(idiv(e.riqueza, GANAS.riquezaPorPunto), dif.riquezaMax ?? GANAS.riquezaMax)), PARTE.vieron(e.riqueza));
  if (e.contacto && e.leFalta) add("codicia", cod(GANAS.leFalta), PARTE.leFalta(e.leFalta));
  if (e.apinado) add("codicia", cod(GANAS.apinado), PARTE.apinado);
  if (e.belicoso) add("caracter", GANAS.belicoso + tope(idiv(-e.paz - 15, 5), 8), PARTE.belicoso);
  else if (e.paz >= 15) add("caracter", -idiv(e.paz, 5), PARTE.pacifico);
  if (e.ansiaRiqueza >= 30) add("caracter", GANAS.ansia, PARTE.ansia);
  const oca = (v: number) => idiv(v * dif.ocasionPct, 100);
  if (e.hambre) add("ocasion", oca(GANAS.hambre), PARTE.hambre);
  if (e.otraGuerra) add("ocasion", oca(GANAS.otraGuerra), PARTE.otraGuerra(e.otraGuerra));
  if (e.marchan) add("ocasion", oca(GANAS.marchan), PARTE.marchan);
  for (const f of e.fe) add("fe", f.p, f.frase);
  // Sequías, parte 4: el hambre de ellos enciende el pleito que ya tenían (agravio, sangre o rencor; negarles comida es
  // un agravio); en Desquiciado también basta que sean belicosos. Sola no suma: el hambre del vecino no basta.
  const hs = e.hambreSuya;
  if (hs && dif.hambreVecino > 0) {
    const pleito = (e.agravio?.p ?? 0) > 0 || e.agravioGuerra.some((a) => a.p > 0) || (e.sangre?.p ?? 0) > 0 || (e.rencor?.p ?? 0) > 0 || hs.negada > 0;
    if (pleito || (dif.hambreVecino >= 2 && e.belicoso))
      add("hambre", GANAS.hambreSuya + idiv(GANAS.hambreNegada * tope(hs.negada, 100), 100), hs.negada > 0 ? ASALTO.parteNegada : ASALTO.parteHambre);
  }
  // Restan.
  if (e.confianza >= 15) add("confianza", -tope(idiv(e.confianza, 3), GANAS.confianzaMax), PARTE.confianza);
  else if (e.confianza <= -15) add("confianza", tope(idiv(-e.confianza, 5), GANAS.desconfianzaMax), PARTE.desconfianza);
  if (e.dependencia.n > 0) add("dependencia", -tope(e.dependencia.n * GANAS.porLote, GANAS.dependenciaMax), PARTE.dependen(e.dependencia.que));
  if (e.parientes > 0) add("parientes", -tope(e.parientes * GANAS.porPariente, GANAS.parientesMax), PARTE.parientes(e.parientes));
  if (e.prendas > 0) add("prendas", -tope(e.prendas * GANAS.porPrenda, GANAS.prendasMax), PARTE.prenda);
  if (e.tregua > 0) add("tregua", -GANAS.tregua, PARTE.tregua(e.tregua));
  if (e.fuerzaVista && e.fuerzaVista.p > 0) add("fuerza", -e.fuerzaVista.p, e.fuerzaVista.frase);
  if (e.peso > 0) add("peso", -idiv(e.peso, 2), PARTE.peso);
  if (e.ajena) add("ajena", -GANAS.ajena, PARTE.ajena(e.ajena));
  if (e.compra > 0) add("compra", -e.compra, PARTE.compra);
  // Agregado 9g: lo que dejaron los sucesos raros de guerra, cada uno con su frase.
  for (const r of e.raras ?? []) add(r.k, r.p, r.frase, r.t);
  return out;
}

/** La meta: la suma de las partes, de 0 a 100. */
export function metaDe(partes: readonly Parte[]): number {
  let s = 0;
  for (const p of partes) s += p.p;
  return tope(s, 100);
}

/**
 * Un día: las ganas van de a poco hacia la meta (como el apego de la 7b). Suben como mucho `GANAS.subeMax` por día (en
 * calmo, solo un día de cada dos) y bajan más rápido (`GANAS.bajaMax`).
 */
export function paso(actual: number, meta: number, dif: GuerraDificultad, dia: number): number {
  if (meta > actual) {
    if (dif.subePct < 100 && dia % Math.max(1, Math.round(100 / Math.max(1, dif.subePct))) !== 0) return actual;
    return Math.min(meta, actual + Math.max(1, Math.min(GANAS.subeMax, (meta - actual) >> 3)));
  }
  if (meta < actual) return Math.max(meta, actual - Math.max(1, Math.min(GANAS.bajaMax, (actual - meta) >> 2)));
  return actual;
}

/** El tramo que se anuncia, con histéresis: para bajar de tramo hay que quedar `GANAS.histeresis` por debajo. */
export function tramoAnunciado(antes: TramoGanas, ganas: number): TramoGanas {
  const ahora = tramoDeGanas(ganas);
  const orden: TramoGanas[] = ["calma", "recelo", "afilan", "puerta"];
  if (orden.indexOf(ahora) >= orden.indexOf(antes)) return ahora;
  return tramoDeGanas(ganas + GANAS.histeresis) === antes ? antes : ahora;
}

/** Las tres partes que más suman (para la carta y la ficha). */
export function tresMayores(partes: readonly Parte[]): Parte[] {
  return partes
    .filter((p) => p.p > 0)
    .slice()
    .sort((a, b) => b.p - a.p)
    .slice(0, 3);
}

/** Las partes que pueden ser la razón de una guerra (cimiento 22: un agravio o una codicia que se lea). */
const RAZONABLE: ReadonlySet<ParteK> = new Set(["agravio", "sangre", "rencor", "codicia", "fe", "hambre"]);

/** Sequías, parte 4: ¿la razón de la guerra es el hambre de ellos? (va como codicia de lo nuestro, con su frase) */
export const razonDeHambre = (r: { frase: string }): boolean => r.frase === ASALTO.parteNegada || r.frase === ASALTO.parteHambre;

/**
 * La razón (casus belli): la parte razonable que más pesa, con su frase, o null si ninguna llega a `GANAS.razonMin`
 * (entonces no hay enviado: sin agravio ni codicia que se lea, no hay guerra).
 */
export function razonDe(partes: readonly Parte[], tick: number): Razon | null {
  let best: Parte | null = null;
  for (const p of partes) if (RAZONABLE.has(p.k) && p.p >= GANAS.razonMin && (!best || p.p > best.p)) best = p;
  if (!best) return null;
  const k: Razon["k"] = best.k === "sangre" ? "venganza" : best.k === "hambre" ? "codicia" : (best.k as Razon["k"]);
  return { k, frase: best.frase, t: best.t >= 0 ? best.t : tick, peso: best.p };
}

/** Lo que la bajaría: la frase de lo que más se puede hacer (regalo, pagar la deuda, tratar). */
export function bajaria(partes: readonly Parte[]): string {
  const top = tresMayores(partes)[0];
  if (!top) return GANAS.bajariaNada;
  switch (top.k) {
    case "agravio":
      return GANAS.bajariaAgravio;
    case "sangre":
      return GANAS.bajariaSangre;
    case "codicia":
      return GANAS.bajariaCodicia;
    case "rencor":
      return GANAS.bajariaRencor;
    case "hambre":
      return ASALTO.bajaria;
    default:
      return GANAS.bajariaRegalo;
  }
}

/** Las partes para la pantalla (CausaVista). */
export const vistaDe = (partes: readonly Parte[]): CausaVista[] => partes.map((p) => ({ frase: p.frase, p: p.p }));
