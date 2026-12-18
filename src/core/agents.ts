/**
 * Colonos en estructura de arreglos (SoA). Un colono es un índice.
 * No se crean objetos por colono en los bucles calientes.
 */
export const enum Tier {
  Free = 0, // ranura libre
  Detailed = 1, // N0: simulación completa
  Simple = 2, // N1: simulación gruesa
}

export const enum Activity {
  Idle = 0,
  Walking = 1,
  Working = 2,
  Eating = 3,
  Sleeping = 4,
  Dead = 5,
}

export class Agents {
  capacity: number;
  count = 0; // ranuras usadas (incluye libres intermedias)
  alive = 0;
  tier: Uint8Array;
  activity: Uint8Array;
  pos: Int32Array; // índice de casilla en el mapa
  hunger: Uint8Array; // 0 = saciado, 255 = muriendo
  fatigue: Uint8Array; // 0 = descansado, 255 = agotado
  job: Int32Array; // id de trabajo, -1 = ninguno
  progress: Uint16Array; // progreso del trabajo actual
  nameId: Int32Array; // índice en el registro de nombres
  /** Sube cada vez que cambia el nivel de detalle de una ranura (add, remove, setTier). */
  tierVersion = 0;
  /**
   * Ranuras N0 y N1 (vivas o muertas; sin las libres) en orden de id, para que los sistemas de un nivel no
   * recorran a todos (con 500 N0 y 10 000 N1, recorrer a todos en cada tick costaba más que simularlos).
   * Válidas después de tierLists(); se reconstruyen solo si algo cambió.
   */
  n0 = new Int32Array(0);
  n0Count = 0;
  n1 = new Int32Array(0);
  n1Count = 0;
  private listVersion = -1;
  private listTier: Uint8Array | null = null;
  private listCount = -1;
  private freeList: number[] = [];

  constructor(capacity = 1024) {
    this.capacity = capacity;
    this.tier = new Uint8Array(capacity);
    this.activity = new Uint8Array(capacity);
    this.pos = new Int32Array(capacity);
    this.hunger = new Uint8Array(capacity);
    this.fatigue = new Uint8Array(capacity);
    this.job = new Int32Array(capacity).fill(-1);
    this.progress = new Uint16Array(capacity);
    this.nameId = new Int32Array(capacity);
  }

  /** Rehace la lista de ranuras libres desde `tier` (al cargar una partida sin bloque "vivo"; con él, vivo.ts restaura la lista en su orden). */
  rebuildFreeList(): void {
    this.freeList.length = 0;
    for (let i = this.count - 1; i >= 0; i--) if (this.tier[i] === Tier.Free) this.freeList.push(i);
    this.tierVersion++;
  }

  /** Colonos N0 vivos. La única copia de esta cuenta para sistemas e interfaz (AUD3-10). */
  livingDetailed(): number {
    let n = 0;
    for (let a = 0; a < this.count; a++) if (this.tier[a] === Tier.Detailed && this.activity[a] !== Activity.Dead) n++;
    return n;
  }

  add(pos: number, nameId: number, tier: Tier = Tier.Detailed): number {
    let id = this.freeList.pop();
    if (id === undefined) {
      if (this.count === this.capacity) this.grow();
      id = this.count++;
    }
    this.tier[id] = tier;
    this.activity[id] = Activity.Idle;
    this.pos[id] = pos;
    this.hunger[id] = 0;
    this.fatigue[id] = 0;
    this.job[id] = -1;
    this.progress[id] = 0;
    this.nameId[id] = nameId;
    this.alive++;
    this.tierVersion++;
    return id;
  }

  /** Cambia el nivel de detalle de un colono (subir o bajar entre N0 y N1). */
  setTier(id: number, tier: Tier): void {
    if (this.tier[id] === tier) return;
    this.tier[id] = tier;
    this.tierVersion++;
  }

  /** Pone al día n0/n1 (O(count) solo si cambió algún nivel, la cantidad o los arreglos tras cargar). */
  tierLists(): void {
    if (this.listVersion === this.tierVersion && this.listTier === this.tier && this.listCount === this.count) return;
    this.listVersion = this.tierVersion;
    this.listTier = this.tier;
    this.listCount = this.count;
    if (this.n0.length < this.count) {
      this.n0 = new Int32Array(this.capacity);
      this.n1 = new Int32Array(this.capacity);
    }
    let k0 = 0;
    let k1 = 0;
    const tier = this.tier;
    for (let a = 0; a < this.count; a++) {
      const t = tier[a];
      if (t === Tier.Detailed) this.n0[k0++] = a;
      else if (t === Tier.Simple) this.n1[k1++] = a;
    }
    this.n0Count = k0;
    this.n1Count = k1;
  }

  remove(id: number): void {
    if (this.tier[id] === Tier.Free) return;
    if (this.activity[id] !== Activity.Dead) this.alive--; // los muertos ya se descontaron al morir
    this.tier[id] = Tier.Free;
    this.job[id] = -1;
    this.freeList.push(id);
    this.tierVersion++;
  }

  private grow(): void {
    const n = this.capacity * 2;
    const g = <T extends Uint8Array | Int32Array | Uint16Array>(a: T, fill = 0): T => {
      const b = new (a.constructor as new (n: number) => T)(n);
      b.set(a);
      if (fill) b.fill(fill, a.length);
      return b;
    };
    this.tier = g(this.tier);
    this.activity = g(this.activity);
    this.pos = g(this.pos);
    this.hunger = g(this.hunger);
    this.fatigue = g(this.fatigue);
    this.job = g(this.job, -1);
    this.progress = g(this.progress);
    this.nameId = g(this.nameId);
    this.capacity = n;
  }
}
