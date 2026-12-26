/**
 * Peleas, parte 8: "Miedo de verdad" (2026-12-26; docs/decisiones.md). PURO: decide, para un lance, quién de los
 * nuestros se hiela (no pega ni esquiva ese lance) y quién huye (sale del choque), y con qué causa en palabras. Lo
 * aplica `index.ts` (`Defensa.miedo`), solo en Clásico y Desquiciado (`MIEDO_DIF`; Calmo no tiene entrada).
 *
 * Qué pesa: la valentía de cada uno (la faceta que el juego ya guarda), lo que ve (compañeros que cayeron o huyeron en
 * el lance anterior, una bestia o una Grande enfrente y más cuando ruge, que ya esté herido, que los suyos flaqueen) y
 * quién tiene cerca (un compañero valiente de pie o un amigo, pareja o pariente en el frente lo sostienen). Solo pueden
 * tener miedo los que están bajo el umbral: los valientes nunca se hielan. Huir pide algo a la vista.
 *
 * El azar es una tirada por luchador de un `Azar` propio sembrado por la partida, el choque y el lance (nunca el flujo
 * "choque"): un lance sin miedo no gasta nada y las demás tiradas no se corren.
 */
import type { Azar } from "../guerra/formula";
import type { Luchador } from "../guerra/api";
import { MIEDO, MIEDO_TX, type MiedoDif } from "../../content/defensa";

export interface MiedoEntrada {
  cfg: MiedoDif;
  /** Los nuestros de pie en este lance (en el orden del frente). */
  nos: readonly Luchador[];
  valentia(p: number): number;
  nombre(p: number): string;
  /** Es mujer (para que el texto concuerde); sin él, todos en masculino. */
  mujer?(p: number): boolean;
  /** ¿Son amigos, pareja o parientes? */
  cercanos(p: number, q: number): boolean;
  /** Personas que cayeron (grave o muerte) y que huyeron en el lance anterior. */
  cayeron: readonly number[];
  huyeron: readonly number[];
  /** Personas que ya recibieron un golpe en este choque. */
  heridos: ReadonlySet<number>;
  /** La bestia o Grande enfrente (su nombre) o null; `ruge`: es su primer lance. */
  bestia: string | null;
  ruge: boolean;
  /** Aguante de los nuestros al empezar el lance. */
  aguante: number;
}

export interface MiedoTexto {
  k: "helado" | "huyo" | "sostuvo";
  p: number;
  t: string;
}
export interface MiedoSalida {
  /** Agentes. */
  helados: number[];
  huyen: number[];
  textos: MiedoTexto[];
}

/** Lo que ve una persona (puntos de presión) y las causas en palabras, de la que más pesa a la que menos. */
export function presion(e: MiedoEntrada, p: number): { puntos: number; causas: string[] } {
  const causas: [number, string][] = [];
  const cay = e.cayeron.filter((q) => q !== p);
  if (cay.length) causas.push([Math.min(MIEDO.cayoTope, cay.length * MIEDO.cayo), cay.length === 1 ? MIEDO_TX.vioCaer(e.nombre(cay[0])) : MIEDO_TX.vioCaerVarios(e.nombre(cay[0]), cay.length - 1)]);
  const huy = e.huyeron.filter((q) => q !== p);
  if (huy.length) causas.push([Math.min(MIEDO.huyoTope, huy.length * MIEDO.huyo), MIEDO_TX.vioHuir(e.nombre(huy[0]))]);
  if (e.bestia) causas.push(e.ruge ? [MIEDO.bestia + MIEDO.ruge, MIEDO_TX.ruge(e.bestia)] : [MIEDO.bestia, MIEDO_TX.bestia(e.bestia)]);
  if (e.heridos.has(p)) causas.push([MIEDO.herido, MIEDO_TX.herido(!!e.mujer?.(p))]);
  if (e.aguante < MIEDO.flaqueanBajo) causas.push([MIEDO.flaquean, MIEDO_TX.flaquean]);
  causas.sort((a, b) => b[0] - a[0]);
  let puntos = 0;
  for (const [x] of causas) puntos += x;
  return { puntos, causas: causas.map(([, t]) => t) };
}

/** Quién lo sostiene (persona) y cuánto quita: el compañero valiente de pie primero, si no un cercano en el frente. */
export function sosten(e: MiedoEntrada, p: number, fuera: ReadonlySet<number>): { quien: number; puntos: number } {
  let quien = -1, puntos = 0;
  for (const l of e.nos) {
    const q = l.persona;
    if (q < 0 || q === p || fuera.has(q)) continue;
    if (e.valentia(q) >= MIEDO.valiente) {
      if (quien < 0) quien = q;
      puntos += MIEDO.sostieneValiente;
      break;
    }
  }
  for (const l of e.nos) {
    const q = l.persona;
    if (q < 0 || q === p || fuera.has(q) || !e.cercanos(p, q)) continue;
    if (quien < 0) quien = q;
    puntos += MIEDO.sostieneAmigo;
    break;
  }
  return { quien, puntos };
}

/**
 * El miedo del lance. Una tirada por cada uno bajo el umbral (en el orden del frente). Quien huye ya no sostiene a
 * nadie en este mismo lance (los de después lo ven irse sin su apoyo).
 */
export function decidirMiedo(e: MiedoEntrada, rng: Azar): MiedoSalida {
  const out: MiedoSalida = { helados: [], huyen: [], textos: [] };
  const fuera = new Set<number>();
  const c = e.cfg;
  for (const l of e.nos) {
    const p = l.persona;
    if (p < 0) continue;
    const v = e.valentia(p);
    if (v >= c.umbral) continue;
    const pr = presion(e, p);
    const so = sosten(e, p, fuera);
    const sin = (c.umbral - v) * c.porPunto + Math.floor((pr.puntos * c.presionPct) / 100);
    const miedo = sin - so.puntos;
    const tiro = rng.int(100);
    const n = e.nombre(p);
    const f = !!e.mujer?.(p);
    const por = pr.causas.length ? pr.causas.slice(0, 2).join(" y ") : MIEDO_TX.solo(f);
    if (tiro < Math.min(c.tope, Math.max(0, miedo))) {
      // Huir pide algo que se vea (un compañero que cae o huye, la bestia, la herida, los suyos que flaquean): el miedo
      // solo, sin nada a la vista, lo deja helado.
      if (miedo >= c.huyeDesde && pr.puntos > 0) {
        out.huyen.push(l.agente);
        fuera.add(p);
        out.textos.push({ k: "huyo", p, t: MIEDO_TX.huyo(n, v, por, f) });
      } else {
        out.helados.push(l.agente);
        out.textos.push({ k: "helado", p, t: MIEDO_TX.helado(n, v, por, f) });
      }
    } else if (so.quien >= 0 && tiro < Math.min(c.tope, Math.max(0, sin))) out.textos.push({ k: "sostuvo", p, t: MIEDO_TX.sostuvo(n, e.nombre(so.quien), f) });
  }
  return out;
}
