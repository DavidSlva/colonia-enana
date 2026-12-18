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
    return id;
  }

  remove(id: number): void {
    if (this.tier[id] === Tier.Free) return;
    if (this.activity[id] !== Activity.Dead) this.alive--; // los muertos ya se descontaron al morir
    this.tier[id] = Tier.Free;
    this.job[id] = -1;
    this.freeList.push(id);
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
