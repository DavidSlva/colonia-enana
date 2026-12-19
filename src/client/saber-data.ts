/**
 * El saber y la era tal como viajan a la pantalla (fase 5), armados en el worker con imports directos del núcleo
 * (AUD5-04: reemplaza al puente saber-bridge.ts). Sin DOM: se prueba en Node.
 *
 *  - `SaberEraFeed` arma `SaberData` y `EraView` solo cuando cambian (AUD5-01): las versiones del saber y de las eras
 *    suben con la pasada diaria y con las órdenes; la del saber se combina con los vivos y los nacidos, para que una
 *    muerte o un nacimiento a mitad del día también se vea.
 *  - `candidatesOf` responde la consulta "candidates" con la lista del núcleo (AUD5-05: la única fuente).
 *  - `personSaberesOf` arma los saberes de la ficha con la última vista y lo que porta y aprende la persona.
 */
import type { Sim } from "../core/sim";
import { Tier } from "../core/agents";
import { saberOf } from "../core/saber";
import { erasOf } from "../core/eras";
import type { EraView } from "../core/saber/api";
import type { SaberData, Candidate, PersonMsg, LibroPagina, NovedadMsg } from "../core/protocol";
import { cronicaOf } from "../core/cronica";
import { HechoTipo } from "../core/cronica/api";
import { lenguaOf } from "../core/idioma";
import { hashString } from "../core/rng";
import { dateOf, formatDate } from "../core/calendar";
import { vistaOf } from "../core/systems";
import { elaboracionOf } from "../core/elaboracion";
import { DESCUBRIMIENTOS } from "../content/saber";
import { ALGUIEN, PRIMERA_VEZ } from "../content/vista";

/** Colono con detalle (N0) del id de una vista, o −1: solo esos tienen ficha y reciben órdenes. */
function n0(sim: Sim, a: number): number {
  return a >= 0 && a < sim.agents.count && sim.agents.tier[a] === Tier.Detailed ? a : -1;
}

/** Datos del saber para la pantalla (null sin módulo). Recalcula todo: usar `SaberEraFeed` para la foto. */
export function saberDataOf(sim: Sim): SaberData | null {
  const s = saberOf(sim);
  if (!s) return null;
  const v = s.views();
  return {
    known: v.known.map((k) => {
      const f = faltaOf(sim, k);
      return { ...k, carrierAgents: k.carriers.map((c) => n0(sim, c.id)), learnerAgents: k.learners.map((l) => n0(sim, l.id)), ...(f ? { falta: f } : {}) };
    }),
    lines: v.lines.map((l) => ({ ...l, assignedAgent: l.assigned ? n0(sim, l.assigned.id) : -1 })),
    libro: libroOf(sim, v.known),
    novedades: novedadesOf(sim),
  };
}

/** Fase 6e, tajada 3: las Novedades del panel Saber (las primeras veces con su lugar, para "Ver"). */
export function novedadesOf(sim: Sim): NovedadMsg[] {
  const vi = vistaOf(sim);
  if (!vi) return [];
  const m = sim.map;
  return vi
    .novedades()
    .filter((n) => n.pos >= 0)
    .map((n) => ({ id: n.id, name: n.name, text: n.text, tick: n.tick, x: m.xOf(n.pos), y: m.yOf(n.pos), z: m.zOf(n.pos), espera: n.espera }));
}

const DEF = new Map(DESCUBRIMIENTOS.map((d) => [d.id, d]));

/** REV6C-03: lo que le falta a un saber sabido para verse (systems/vista.ts), o undefined. */
function faltaOf(sim: Sim, k: { id: string; state: number }): string | undefined {
  if (k.state !== 2) return undefined;
  const u = DEF.get(k.id)?.unlocks;
  return (u?.length && vistaOf(sim)?.faltaVerse(u)) || undefined;
}

/**
 * Fase 6e: el Libro de inventos (docs/diseno.md, "Descubrimientos que se ven", regla 9). Una página por saber sabido u
 * olvidado: su nombre en la lengua de la colonia, quién tuvo la idea y quién la terminó (hecho Descubrimiento de la
 * crónica), la primera vez que se usó (systems/vista.ts) y lo que se ve de él. Recorre los hechos importantes una vez
 * por cambio del saber (los menores no cuentan: se compactan y aquí no se leen).
 */
export function libroOf(sim: Sim, known: readonly { id: string; name: string; state: number; carrierCount?: number; carriers: unknown[] }[]): LibroPagina[] {
  const cr = cronicaOf(sim);
  const st = cr?.store;
  const found = new Map<string, number>();
  const lost = new Map<string, number>();
  if (st)
    for (let r = 0; r < st.len; r++) {
      const k = st.k[r];
      if (k !== HechoTipo.Descubrimiento && k !== HechoTipo.SaberPerdido) continue;
      const id = st.getStr(st.s[r]);
      if (!id) continue;
      if (k === HechoTipo.Descubrimiento) {
        if (!found.has(id)) found.set(id, r); // la primera vez que se supo (no un recuerdo)
      } else lost.set(id, r);
    }
  const L = lenguaOf(sim);
  const vi = vistaOf(sim);
  const nm = (p: number) => (p >= 0 ? sim.names[p] ?? "alguien" : undefined);
  return known.map((k) => {
    const pg: LibroPagina = { id: k.id, name: k.name, state: k.state, carriers: k.carrierCount ?? k.carriers.length };
    if (L) {
      try {
        const g = L.name(0, "obra", hashString(`invento:${k.id}`));
        if (g?.word) {
          pg.word = g.word;
          pg.gloss = g.spanish ?? g.gloss;
        }
      } catch {
        /* sin nombre en la lengua */
      }
    }
    const r = found.get(k.id);
    if (st && r !== undefined) {
      const a = st.a[r], b = st.b[r];
      pg.hecho = nm(a);
      pg.idea = nm(b >= 0 ? b : a);
      pg.year = dateOf(st.t[r]).year;
      pg.why = st.getStr(st.s2[r]);
    }
    const pv = vi?.primera(k.id);
    if (pv) {
      const who = pv.person >= 0 ? sim.names[pv.person] : undefined;
      const txt = PRIMERA_VEZ[k.id]?.cronica(who ?? ALGUIEN);
      if (txt) pg.primera = `${formatDate(pv.tick)}. ${txt}`;
    }
    const lr = lost.get(k.id);
    if (st && k.state === 3 && lr !== undefined) pg.lostYear = dateOf(st.t[lr]).year;
    const ve = DEF.get(k.id)?.seVe?.vista;
    if (ve) pg.vista = ve;
    // Fase 6g, tramo 3: el primer objeto de lo que abre este saber, cuántos hay hoy y el mejor (ficha §7).
    const ob = elaboracionOf(sim)?.libroDe(DEF.get(k.id)?.unlocks ?? []);
    if (ob) pg.objeto = ob;
    const f = faltaOf(sim, k);
    if (f) pg.falta = f;
    return pg;
  });
}

export class SaberEraFeed {
  private saberKey = "";
  private eraKey = -1;
  /** Última vista armada (también la usa la ficha). */
  data: SaberData | null = null;

  /** Olvida lo enviado (partida nueva o cargada): la próxima foto lleva todo. */
  reset(): void {
    this.saberKey = "";
    this.eraKey = -1;
    this.data = null;
  }

  /** Lo que cambió desde la última llamada: `saber` y `era` (undefined = igual que antes; null = sin módulo). */
  next(sim: Sim): { saber?: SaberData | null; era?: EraView | null } {
    const out: { saber?: SaberData | null; era?: EraView | null } = {};
    const s = saberOf(sim);
    const sk = s ? `${s.version}|${sim.agents.alive}|${sim.agents.count}|${vistaOf(sim)?.version ?? 0}|${vistaOf(sim)?.hayFuego() ? 1 : 0}` : "none";
    if (sk !== this.saberKey) {
      this.saberKey = sk;
      this.data = saberDataOf(sim);
      out.saber = this.data;
    }
    const e = erasOf(sim);
    const ek = e ? e.version : -2;
    if (ek !== this.eraKey) {
      this.eraKey = ek;
      out.era = e ? e.view() : null;
    }
    return out;
  }
}

/** Quién podría indagar una línea, de más a menos rápido (la lista del núcleo, con su colono). */
export function candidatesOf(sim: Sim, lineId: string): Candidate[] {
  const s = saberOf(sim);
  if (!s) return [];
  return s.candidates(lineId).map((c) => {
    const out: Candidate = { agent: c.id, name: c.name, note: c.note, etaDays: c.etaDays };
    if (c.busy) out.busy = c.busy;
    return out;
  });
}

/** Saberes de una persona para su ficha: lo que porta y lo que aprende, con el riesgo de la última vista. */
export function personSaberesOf(sim: Sim, person: number, data: SaberData | null): PersonMsg["saberes"] {
  const s = saberOf(sim);
  if (!s) return undefined;
  const byId = new Map((data?.known ?? []).map((k) => [k.id, k]));
  const out: NonNullable<PersonMsg["saberes"]> = [];
  for (const id of s.personKnows(person)) {
    const k = byId.get(id);
    if (!k || k.state !== 2) continue;
    out.push({ id, name: k.name, role: "porta", only: (k.carrierCount ?? k.carriers.length) === 1, risk: k.risk });
  }
  const l = s.learningOf(person);
  const k = l && byId.get(l.id);
  if (l && k) out.push({ id: l.id, name: k.name, role: "aprende", pct: l.pct, only: false, risk: k.risk });
  return out.sort((a, b) => Number(b.only) - Number(a.only) || b.risk - a.risk || a.name.localeCompare(b.name));
}
