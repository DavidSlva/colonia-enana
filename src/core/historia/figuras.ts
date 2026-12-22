/**
 * Fase 8d: figuras históricas visibles y linajes (decisión "Fase 8d" en docs/decisiones.md; fichas V8D-1 y V8D-2).
 *
 *   antepasadosDeFundadores(h, seed, fundadores)  qué figura del propio pueblo es antepasada de cada fundador.
 *   linajeDe(sim, persona)                          la línea "Nieta de …, que fundó …" para la ficha (o null).
 *   recuerdanDe(h, clan)                            las figuras que un clan vivo recuerda de su pasado.
 *   hechoDe(h, figura)                              lo más notable que hizo una figura ("fundó …", "trajo …").
 *
 * Sin estado ni azar del juego: la elección sale de un hash de la semilla del mundo y de la persona, así que no se
 * guarda nada y mirar la ficha no cambia la partida. Puro: solo lee la HistoriaPrevia y los arreglos de People.
 */
import type { Sim } from "../sim";
import { People } from "../people/people";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { FIGURAS, PAPEL_FIGURA, parentesco } from "../../content/figuras";
import { puebloPropio, type FiguraPrevia, type HistoriaPrevia } from "./api";
import { historiaOf } from ".";

/** Años de una generación (para contar cuántas hay entre la figura y el fundador). */
export const ANIOS_GENERACION = 28;
/** Una figura puede ser antepasada si nació al menos esto antes que el fundador. */
const MIN_DIFERENCIA = 18;

const saberNombre = (id: string) => DESCUBRIMIENTOS.find((d) => d.id === id)?.name ?? id;

function hash(a: number, b: number): number {
  let x = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d) >>> 0;
  x ^= x >>> 12;
  return x >>> 0;
}

/** Lo más notable que hizo una figura, como "que …" (null si nada se cuenta de ella). */
export function hechoDe(h: HistoriaPrevia, f: FiguraPrevia): string | null {
  const ep = f.epiteto ?? "";
  const suyos = h.sucesos.filter((s) => s.f === f.id);
  // Si mandó: los lugares que su pueblo fundó mientras mandaba (el último).
  if (f.papel === "jefe") {
    const desde = suyos.find((s) => s.k === "jefe")?.anio ?? f.nace + 20;
    const fundo = h.sucesos.filter((s) => s.k === "funda" && s.a === f.pueblo && s.anio >= desde && s.anio <= f.muere && s.s >= 0);
    const s = fundo[fundo.length - 1];
    if (s) return FIGURAS.fundo(`${h.sitios[s.s].nombre} («${h.sitios[s.s].glosa}»)`, -s.anio);
  }
  for (const s of suyos) {
    if (s.k === "descubre" && s.saber && !ep.startsWith("quien trajo")) return FIGURAS.trajo(saberNombre(s.saber), -s.anio);
    if (s.k === "batalla" && s.b >= 0 && !ep.startsWith("quien venció")) return FIGURAS.vencio(h.pueblos[s.b].nombre, -s.anio);
    if (s.k === "obra" && s.art >= 0) {
      const a = h.artefactos[s.art];
      return FIGURAS.hizo(`${a.nombre} («${a.glosa}»)`, `${a.forma} de ${a.material}`);
    }
    if (s.k === "separa" && s.b >= 0) return FIGURAS.guio(h.pueblos[s.b].nombre, -s.anio);
  }
  if (f.papel === "jefe") return FIGURAS.mando(Math.max(1, f.muere - (suyos.find((s) => s.k === "jefe")?.anio ?? f.nace + 20)));
  return ep ? null : FIGURAS.vivio(-f.muere);
}

/** Quién era ("jefe de los Rirubes" o su epíteto). */
function quienEra(h: HistoriaPrevia, f: FiguraPrevia): string {
  return f.epiteto ? `${f.epiteto}, de los ${h.pueblos[f.pueblo].nombre}` : FIGURAS.quienDe(PAPEL_FIGURA[f.papel], h.pueblos[f.pueblo].nombre);
}

/** Figuras del propio pueblo, de la más notable a la menos (epíteto, luego jefes; a igualdad, la más nueva). */
function candidatas(h: HistoriaPrevia): FiguraPrevia[] {
  const propio = puebloPropio(h);
  if (!propio) return [];
  const peso = (f: FiguraPrevia) => (f.epiteto ? 3 : 0) + (f.papel === "jefe" ? 2 : f.papel === "fundador" ? 2 : 0);
  return h.figuras.filter((f) => f.pueblo === propio.id).sort((a, b) => peso(b) - peso(a) || b.nace - a.nace || a.id - b.id);
}

/**
 * Antepasado de cada fundador (`nacio`: año en que nació, negativo). Los fundadores no repiten figura mientras haya.
 * Devuelve, por fundador, la figura y las generaciones que los separan.
 */
export function antepasadosDeFundadores(h: HistoriaPrevia, seed: number, fundadores: readonly { persona: number; nacio: number }[]): Map<number, { fig: FiguraPrevia; gen: number }> {
  const out = new Map<number, { fig: FiguraPrevia; gen: number }>();
  const cand = candidatas(h);
  if (!cand.length) return out;
  const usadas = new Set<number>();
  for (const fu of [...fundadores].sort((a, b) => a.persona - b.persona)) {
    // Primero las cercanas (hasta tataranieta), y entre ellas las más notables: "nieta de…" se lee mejor que 20 generaciones.
    const gen = (f: FiguraPrevia) => Math.max(1, Math.round((fu.nacio - f.nace) / ANIOS_GENERACION));
    const ok = cand.filter((f) => f.nace <= fu.nacio - MIN_DIFERENCIA).sort((a, b) => Number(gen(a) > 4) - Number(gen(b) > 4));
    if (!ok.length) continue;
    // Entre las más notables que quedan libres (las primeras 6), una por hash.
    const libres = ok.filter((f) => !usadas.has(f.id));
    const lista = (libres.length ? libres : ok).slice(0, 6);
    const fig = lista[hash(seed, fu.persona) % lista.length];
    usadas.add(fig.id);
    out.set(fu.persona, { fig, gen: gen(fig) });
  }
  return out;
}

/** Fundadores de la colonia: personas que llegaron el día 0 sin padres. Año en que nacieron = −edad al llegar. */
function fundadores(p: People): { persona: number; nacio: number }[] {
  const out: { persona: number; nacio: number }[] = [];
  for (let q = 0; q < p.count; q++) if (p.born[q] === 0 && p.mother[q] === 0 && p.father[q] === 0) out.push({ persona: q, nacio: -p.age0[q] });
  return out;
}

/** La línea del linaje para la ficha (V8D-1), o null si no desciende de nadie del propio pueblo. */
export function linajeDe(sim: Sim, persona: number): string | null {
  const mod = historiaOf(sim);
  const p = sim.people;
  if (!mod || !(p instanceof People) || persona < 0 || persona >= p.count) return null;
  const h = mod.h;
  // Sube por la madre (o el padre) hasta un fundador; cuenta las generaciones.
  let q = persona;
  let pasos = 0;
  let via: { madre: boolean; nombre: string } | null = null;
  for (let guard = 0; guard < 64 && (p.mother[q] > 0 || p.father[q] > 0); guard++) {
    const m = p.mother[q] - 1;
    const f = p.father[q] - 1;
    const sig = m >= 0 && esDeLinaje(p, m) ? m : f >= 0 && esDeLinaje(p, f) ? f : -1;
    if (sig < 0) return null;
    if (pasos === 0) via = { madre: sig === m, nombre: sim.names[sig] ?? "?" };
    q = sig;
    pasos++;
  }
  if (p.born[q] !== 0) return null; // llegó de afuera
  const a = antepasadosDeFundadores(h, h.seed, fundadores(p)).get(q);
  if (!a) return null;
  const gen = a.gen + pasos;
  const mujer = p.sex[persona] === 0;
  let t = FIGURAS.linaje(parentesco(gen, mujer), gen, a.fig.nombre, quienEra(h, a.fig), hechoDe(h, a.fig));
  if (via) t = t.replace(/\.$/, `; ${FIGURAS.porVia(via.madre, via.nombre)}.`);
  const padre = a.fig.padre >= 0 ? h.figuras[a.fig.padre] : undefined;
  const hp = padre ? hechoDe(h, padre) : null;
  if (padre && hp) t += ` ${FIGURAS.padreDe(a.fig.nombre, padre.nombre, hp)}`;
  return t;
}

/** ¿Llega esta persona a un fundador por sus padres (y no a alguien de afuera)? */
function esDeLinaje(p: People, q: number): boolean {
  for (let guard = 0; guard < 64; guard++) {
    if (p.mother[q] === 0 && p.father[q] === 0) return p.born[q] === 0;
    q = p.mother[q] > 0 ? p.mother[q] - 1 : p.father[q] - 1;
  }
  return false;
}

/**
 * Lo que un clan vivo recuerda de los suyos (V8D-2): quien lo fundó al separarse y hasta dos figuras con epíteto de
 * su pueblo o de sus antepasados (las más nuevas).
 */
export function recuerdanDe(h: HistoriaPrevia, clan: number): string[] {
  const pu = h.pueblos.find((x) => x.clan === clan);
  if (!pu) return [];
  const linea = new Set<number>([pu.id]);
  for (let q = pu.padre; q >= 0 && !linea.has(q); q = h.pueblos[q].padre) linea.add(q);
  const out: string[] = [];
  const fundador = h.figuras.find((f) => f.pueblo === pu.id && f.papel === "fundador");
  if (fundador) out.push(FIGURAS.recuerdanFundador(fundador.nombre, pu.padre >= 0 ? h.pueblos[pu.padre].nombre : null, -pu.nace));
  const con = h.figuras.filter((f) => linea.has(f.pueblo) && f.epiteto && f !== fundador).sort((a, b) => b.muere - a.muere || a.id - b.id);
  for (const f of con.slice(0, 2)) out.push(FIGURAS.recuerdan(f.nombre, f.epiteto!, -f.muere));
  return out;
}
