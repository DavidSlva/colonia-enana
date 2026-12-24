/**
 * Crisis de huida con efecto visible (auditoría de la fase 2, #10).
 *
 * Un enano en "Huida" (people.breakKind === Break.Huida) que está quieto y sin camino busca, con
 * PathFinder.nearest, la casilla caminable más cercana que esté al menos FLEE_DISTANCE casillas más
 * lejos (Chebyshev en el plano) del centro del grupo (los demás colonos vivos N0) que donde está, y va
 * hacia allá. Anota de dónde salió; cuando la crisis termina, si está quieto, sin trabajo y sin
 * reclutar, vuelve a ese punto. Una sola huida por crisis.
 *
 * El punto de partida va en el bloque "vivo" (src/core/vivo.ts): cargar a mitad de una huida no la cambia. En una
 * partida sin ese bloque, el enano se queda donde está y retoma su rutina al terminar la crisis.
 *
 * Recorre los colonos en orden de id; sin azar (determinista).
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { Break } from "../people/data";

/** Cuántas casillas más lejos del grupo tiene que terminar. */
export const FLEE_DISTANCE = 10;
/** Nodos máximos de la búsqueda de la huida. */
const FLEE_MAX_NODES = 4000;
/** Periodo del sistema (ticks). */
export const FLIGHT_PERIOD = 10;

export class Flight {
  /** Casilla de la que salió huyendo (-1 = no está huyendo ni volviendo). */
  home = new Int32Array(0);
  /** 1 = ya huyó en la crisis en curso (no vuelve a huir hasta que termine). */
  fled = new Uint8Array(0);
  private cx = 0;
  private cy = 0;
  private minD = 0;
  private readonly goal: (i: number) => boolean;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, private readonly pf: PathFinder) {
    const m = sim.map;
    const W = m.w;
    const plane = W * m.h;
    this.goal = (i: number): boolean => {
      const r = i % plane;
      const x = r % W;
      const y = (r - x) / W;
      return Math.max(Math.abs(x - this.cx), Math.abs(y - this.cy)) >= this.minD;
    };
  }

  private ensure(): void {
    const n = this.sim.agents.capacity;
    if (this.home.length >= n) return;
    const h = new Int32Array(n).fill(-1);
    h.set(this.home);
    this.home = h;
    const f = new Uint8Array(n);
    f.set(this.fled);
    this.fled = f;
  }

  run(): void {
    const sim = this.sim;
    const people = sim.people;
    if (!people?.breakKind) return;
    this.ensure();
    const ag = sim.agents;
    const ex = this.st.extra;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) {
        this.home[a] = -1;
        this.fled[a] = 0;
        continue;
      }
      const fleeing = people.breakKind(ag.nameId[a]) === Break.Huida;
      const still = ag.activity[a] === Activity.Idle && !ex.hasPath(a);
      if (fleeing) {
        if (!this.fled[a] && still) this.flee(a);
        continue;
      }
      this.fled[a] = 0;
      const home = this.home[a];
      if (home < 0) continue;
      // Terminó la crisis: vuelve, salvo que ya tenga otra cosa que hacer.
      if (ex.drafted[a] === 1 || ag.job[a] >= 0) {
        this.home[a] = -1;
        continue;
      }
      if (!still) continue;
      this.home[a] = -1;
      if (home === ag.pos[a] || !sim.map.walkable(home)) continue;
      const p = this.pf.sinEvitar(() => this.pf.path(ag.pos[a], home)); // Z1: huir no mira "No pasar"
      if (p) {
        ex.setPath(a, p, home);
        ag.activity[a] = Activity.Walking;
      }
    }
  }

  private flee(a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const W = m.w;
    const plane = W * m.h;
    const pos = ag.pos[a];
    const px = (pos % plane) % W;
    const py = ((pos % plane) - px) / W;
    // Centro del grupo: los demás colonos vivos N0 (si no hay, su propia posición).
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let b = 0; b < ag.count; b++) {
      if (b === a || ag.tier[b] !== Tier.Detailed || ag.activity[b] === Activity.Dead) continue;
      const r = ag.pos[b] % plane;
      const x = r % W;
      sx += x;
      sy += (r - x) / W;
      n++;
    }
    this.cx = n > 0 ? Math.floor(sx / n) : px;
    this.cy = n > 0 ? Math.floor(sy / n) : py;
    this.minD = Math.max(Math.abs(px - this.cx), Math.abs(py - this.cy)) + FLEE_DISTANCE;
    this.fled[a] = 1;
    const p = this.pf.sinEvitar(() => this.pf.nearest(pos, this.goal, FLEE_MAX_NODES));
    if (!p || p.length === 0) return; // encerrado: se queda donde está
    this.home[a] = pos;
    this.st.extra.setPath(a, p, p[p.length - 1]);
    ag.activity[a] = Activity.Walking;
  }
}
