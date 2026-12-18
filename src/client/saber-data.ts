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
import type { SaberData, Candidate, PersonMsg } from "../core/protocol";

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
    known: v.known.map((k) => ({ ...k, carrierAgents: k.carriers.map((c) => n0(sim, c.id)), learnerAgents: k.learners.map((l) => n0(sim, l.id)) })),
    lines: v.lines.map((l) => ({ ...l, assignedAgent: l.assigned ? n0(sim, l.assigned.id) : -1 })),
  };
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
    const sk = s ? `${s.version}|${sim.agents.alive}|${sim.agents.count}` : "none";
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
