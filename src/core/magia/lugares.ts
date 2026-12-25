/**
 * MD2 · los lugares de poder (ficha M3 de docs/diseno.md, "La Vigilia"). De 0 a 3 por mapa local, sacados de la
 * semilla del lugar con un azar local (no es un flujo de la partida: no entra en la huella ni mueve nada) y SIN mirar
 * el mapa: así salen iguales al empezar y al cargar a mitad, sin guardarse hasta que la magia tenga bloque. Más en la
 * montaña y con cavernas, menos en el llano. Un lugar bajo tierra está escondido hasta que se cava a su lado (`hallado`,
 * puro sobre el mapa de hoy); el de la superficie (la piedra del rayo) se ve desde el primer día.
 *
 * El tamaño que se mide es el de nacimiento (`naceDe`, marco/afuera.ts) y a lo sumo NIVELES_HOY niveles: si el mapa
 * toma tierra o abre el fondo (6c-3), los lugares no se mueven (la casilla sale con el ancho de hoy).
 */
import type { Sim } from "../sim";
import { Rng } from "../rng";
import { LUGARES_TOPE, type LugarPoderK } from "./api";
import { naceDe } from "../marco/afuera";
import { NIVELES_HOY } from "../../content/hondo";

export interface LugarSemilla {
  k: LugarPoderK;
  i: number;
}

/** La lista de la semilla. Pura: mismo tamaño de nacimiento y misma semilla, misma lista. */
export function lugaresDeSemilla(sim: Sim): LugarSemilla[] {
  const m = sim.map;
  const site = sim.site;
  const r = new Rng((site?.seed ?? sim.seed) ^ 0x4d414749, "magia:lugares");
  const alto = site?.elevation ?? 50;
  const cav = site?.cavernDepths ?? [];
  let n = (alto >= 60 ? 2 : alto >= 30 ? 1 : 0) + (cav.length ? 1 : 0) + r.int(2) - (alto < 20 ? 1 : 0);
  n = Math.max(0, Math.min(LUGARES_TOPE, n));
  const out: LugarSemilla[] = [];
  const margen = 4;
  const [w0, h0] = naceDe(sim);
  const d0 = Math.min(m.d, NIVELES_HOY);
  const xy = () => [margen + r.int(Math.max(1, w0 - 2 * margen)), margen + r.int(Math.max(1, h0 - 2 * margen))];
  const hondo = Math.max(1, d0 - 1);
  const clases: LugarPoderK[] = ["veta_canta", "grieta_respira", "agua_honda", "piedra_rayo"];
  // La primera clase sale del lugar (con agua o cavernas: el agua honda; si no, la veta); las demás, del azar.
  const primera: LugarPoderK = site?.surfaceWater || cav.length ? "agua_honda" : "veta_canta";
  for (let k = 0; k < n; k++) {
    const kind = k === 0 ? primera : clases[r.int(clases.length)];
    const [x, y] = xy();
    const z = kind === "piedra_rayo" ? 0 : kind === "grieta_respira" ? hondo : kind === "agua_honda" && cav.length ? Math.min(hondo, cav[0]) : 1 + r.int(hondo);
    const i = m.idx(x, y, Math.max(0, Math.min(d0 - 1, z)));
    if (out.some((o) => o.i === i)) continue;
    out.push({ k: kind, i });
  }
  return out;
}

/** ¿Ya se halló? (hay suelo que se pisa a 2 casillas o menos, en su nivel). Puro sobre el mapa de hoy. */
export function hallado(sim: Sim, i: number): boolean {
  const m = sim.map;
  const x0 = m.xOf(i);
  const y0 = m.yOf(i);
  const z = m.zOf(i);
  if (z === 0) return true;
  for (let y = Math.max(0, y0 - 2); y <= Math.min(m.h - 1, y0 + 2); y++)
    for (let x = Math.max(0, x0 - 2); x <= Math.min(m.w - 1, x0 + 2); x++) if (m.walkable(m.idx(x, y, z))) return true;
  return false;
}

/** Distancia de casillas en el mismo nivel (infinito si no). */
export function distancia(sim: Sim, a: number, b: number): number {
  const m = sim.map;
  if (a < 0 || b < 0 || m.zOf(a) !== m.zOf(b)) return 1 << 20;
  return Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b)));
}
