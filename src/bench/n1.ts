/**
 * Agentes N1 sintéticos (simplificados) en estructura de arreglos:
 * necesidades gruesas + movimiento por campos de flujo sobre una grilla 2D.
 * Cada tick se actualiza solo 1/4 de los agentes (escalonado), como en el diseño.
 */

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const FIELDS = 8; // campo 0 = comida, el resto = lugares de trabajo
const STAGGER = 4;

export class N1World {
  readonly w: number;
  readonly h: number;
  readonly blocked: Uint8Array;
  /** Por campo: siguiente casilla hacia el objetivo (índice), -1 si no hay camino. */
  readonly next: Int32Array[] = [];
  readonly targets = new Int32Array(FIELDS);
  readonly n: number;
  pos: Int32Array;
  hunger: Uint8Array;
  fatigue: Uint8Array;
  goal: Uint8Array;
  work: Uint16Array;
  tick = 0;
  private seed = 12345;
  private queue: Int32Array;
  private dist: Int32Array;

  constructor(n: number, w = 128, h = 128) {
    this.n = n;
    this.w = w;
    this.h = h;
    const size = w * h;
    this.blocked = new Uint8Array(size);
    for (let i = 0; i < size; i++) this.blocked[i] = this.rand() < 0.08 ? 1 : 0;
    this.queue = new Int32Array(size);
    this.dist = new Int32Array(size);
    for (let f = 0; f < FIELDS; f++) {
      let t: number;
      do t = Math.floor(this.rand() * size);
      while (this.blocked[t]);
      this.targets[f] = t;
      this.next.push(new Int32Array(size));
      this.buildField(f);
    }
    this.pos = new Int32Array(n);
    this.hunger = new Uint8Array(n);
    this.fatigue = new Uint8Array(n);
    this.goal = new Uint8Array(n);
    this.work = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      let p: number;
      do p = Math.floor(this.rand() * size);
      while (this.blocked[p]);
      this.pos[i] = p;
      this.hunger[i] = Math.floor(this.rand() * 200);
      this.fatigue[i] = Math.floor(this.rand() * 200);
      this.goal[i] = 1 + Math.floor(this.rand() * (FIELDS - 1));
    }
  }

  private rand(): number {
    // xorshift32
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return (x >>> 0) / 4294967296;
  }

  /** BFS desde el objetivo del campo f (8 vecinos). */
  buildField(f: number): void {
    const { w, h, blocked, queue, dist } = this;
    const next = this.next[f];
    next.fill(-1);
    dist.fill(-1);
    const t = this.targets[f];
    let head = 0;
    let tail = 0;
    queue[tail++] = t;
    dist[t] = 0;
    next[t] = t;
    while (head < tail) {
      const c = queue[head++];
      const cx = c % w;
      const cy = (c - cx) / w;
      for (let k = 0; k < 8; k++) {
        const x = cx + DX[k];
        const y = cy + DY[k];
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = y * w + x;
        if (blocked[i] || dist[i] >= 0) continue;
        dist[i] = dist[c] + 1;
        next[i] = c;
        queue[tail++] = i;
      }
    }
  }

  step(): void {
    const t = ++this.tick;
    // Cada 5 ticks cambia un objetivo de trabajo y se recalcula su campo (costo incluido).
    if (t % 5 === 0) {
      const f = 1 + ((t / 5) % (FIELDS - 1));
      let p: number;
      do p = Math.floor(this.rand() * this.blocked.length);
      while (this.blocked[p]);
      this.targets[f] = p;
      this.buildField(f);
    }
    const { pos, hunger, fatigue, goal, work, next, targets, n } = this;
    for (let i = t % STAGGER; i < n; i += STAGGER) {
      // Necesidades gruesas (cada actualización equivale a 4 ticks).
      let hu = hunger[i] + 1;
      if (hu > 255) hu = 255;
      hunger[i] = hu;
      let fa = fatigue[i];
      if ((i + t) & 1) fatigue[i] = fa = fa < 255 ? fa + 1 : 255;
      let g = goal[i];
      if (hu > 200 && g !== 0) goal[i] = g = 0;
      const p = pos[i];
      if (p === targets[g]) {
        if (g === 0) {
          hunger[i] = 0;
          goal[i] = 1 + (i % (FIELDS - 1));
        } else if (fa > 230) {
          fatigue[i] = 0; // descanso abstracto en el lugar
        } else {
          const wk = work[i] + 1;
          if (wk > 40) {
            work[i] = 0;
            goal[i] = 1 + ((g + i) % (FIELDS - 1));
          } else work[i] = wk;
        }
      } else {
        const q = next[g][p];
        if (q >= 0) pos[i] = q;
        else goal[i] = 1 + ((g + 1) % (FIELDS - 1)); // sin camino: elige otro objetivo
      }
    }
  }
}
