/**
 * Fase 6e, "Lo que se sabe se ve" (cimiento 19; "Descubrimientos que se ven" en docs/diseno.md), tajada 2.
 *
 *  - BRASA DORMIDA (la mecánica vive en stoneage.ts: `dozing`, `lit`): aquí se guarda la decisión del jugador, por
 *    hoguera o para todas: "luz toda la noche" (`velar`). Sin vela, de noche la hoguera duerme si la colonia sabe.
 *  - LA PRIMERA VEZ que se usa un saber (`usar`): queda la fecha, quién y dónde, un hecho en la crónica y un MOMENTO
 *    en pantalla. Como mucho un momento por día: los demás esperan en la cola y salen en los días siguientes (el
 *    núcleo decide, así es igual con o sin guardar). La pantalla muestra la tira, el brillo y el sonido.
 *    También los momentos de la fase 6a que no son de un saber (`momentoOtro`: la primera obra sola y la primera noche
 *    en un lugar propio), con la misma cola, la misma tira, el mismo brillo y el mismo tope de uno por día.
 *  - LA TABLA DE MUESCAS ("Muescas de cuenta", clave conteo): un objeto en el mapa junto a la hoguera más vieja (hasta
 *    que la colonia tenga despensa, fase 6a), con una muesca por día contado. Mientras alguien sepa contar, el almacén
 *    da números exactos; si se olvida, la tabla queda y el almacén vuelve a las palabras.
 *
 * Costo: una pasada cada VISTA_PERIOD ticks que mira la cola y, una vez por día, la tabla (≤ 81 casillas). `usar` es
 * O(1) cuando ya se usó (lo normal); la primera vez busca a quien lo hizo (O(colonos), una vez por saber).
 *
 * Estado en el bloque "vista" (JSON, VISTA_FORMAT), que entra en stateHash. Una partida vieja sin bloque empieza
 * sin primeras veces, sin velas y sin tabla: la tabla aparece al día siguiente si la colonia ya sabe contar.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim, Command } from "../sim";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ALGUIEN, PRIMERA_VEZ } from "../../content/vista";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { obrasOf } from "./obras";
import { saberOf } from "../saber";

export const VISTA_BLOB = "vista";
const VISTA_FORMAT = 1;
/** Cada cuántos ticks se suelta un momento de la cola y se revisa la tabla (una vez por día). */
export const VISTA_PERIOD = 50;
/** Radio (Chebyshev) donde se busca lugar para la tabla alrededor de la hoguera. */
const TABLA_R = 4;

const D = DESCUBRIMIENTOS.length;
const IDX: ReadonlyMap<string, number> = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));

/** El momento de primera vez a la vista (el último que salió). */
export interface MomentoView {
  /** Sube con cada momento nuevo (la pantalla muestra la tira cuando cambia). */
  seq: number;
  id: string;
  name: string;
  /** La tira: "Hilda tapa la brasa con ceniza: la hoguera duerme". */
  text: string;
  tick: number;
  /** Casilla (índice 3D) y colono (o -1) para "Ver". */
  pos: number;
  agent: number;
}

/** Primera vez de cada descubrimiento (para el Libro de inventos): tick, persona y casilla; -1 si todavía no. */
export interface PrimeraVez {
  tick: number;
  person: number;
  pos: number;
}

/**
 * Un momento que no es de un saber (fase 6a): la primera obra sola, la primera noche en un lugar propio. Queda con su
 * texto ya armado (el nombre de pila de ese día). En la cola y en `momento` se escribe como -(k + 2), k su índice.
 */
interface Otro {
  id: string;
  name: string;
  text: string;
  t: number;
  p: number;
  pos: number;
}

interface SavedBlock {
  v: number;
  /** Momentos que no son de un saber: [id, nombre, texto, tick, persona, casilla]. */
  otros?: unknown[][];
  velar: number[];
  /** Por descubrimiento usado: [índice, tick, persona, casilla]. */
  usos: number[][];
  cola: number[];
  momento: number;
  momentoDia: number;
  seq: number;
  tabla: number;
  tablaN: number;
  tablaDia: number;
}

const modules = new WeakMap<Sim, Vista>();

/** El módulo de la fase 6e de una Sim (undefined sin registerSystems). */
export function vistaOf(sim: Sim): Vista | undefined {
  return modules.get(sim);
}

export class Vista {
  /** Hogueras (casillas) con luz toda la noche, ordenadas. */
  velar: number[] = [];
  private velarSet = new Set<number>();
  /** Primera vez de cada descubrimiento (índice de DESCUBRIMIENTOS): tick (-1 = todavía no), persona y casilla. */
  usoT = new Int32Array(D).fill(-1);
  usoP = new Int32Array(D).fill(-1);
  usoPos = new Int32Array(D).fill(-1);
  /** Momentos que esperan su día: índice del saber, o -(k + 2) para el momento `otros[k]`. */
  cola: number[] = [];
  /** Momentos que no son de un saber (fase 6a), en el orden en que pasaron. */
  otros: Otro[] = [];
  /** Último momento que salió (índice o -1), el día en que salió y cuántos salieron. */
  momento = -1;
  momentoDia = -1;
  seq = 0;
  /** Tabla de muescas: casilla (-1 = no hay), muescas marcadas y el último día que se marcó. */
  tabla = -1;
  tablaN = 0;
  tablaDia = -1;
  /** Sube cuando cambia algo que la pantalla muestra. */
  version = 0;

  constructor(private readonly sim: Sim) {}

  // ---------------------------------------------------------------- brasa dormida

  velando(pos: number): boolean {
    return this.velarSet.has(pos);
  }

  /** Luz toda la noche (`luz`) o dormir, en una hoguera o en todas. */
  setVelar(pos: number, luz: boolean, todas: boolean): void {
    const st = stoneAgeOf(this.sim);
    const hs = st ? st.hearthPos : [];
    const targets = todas ? hs : hs.includes(pos) ? [pos] : [];
    for (const p of targets) {
      if (luz) this.velarSet.add(p);
      else this.velarSet.delete(p);
    }
    this.syncVelar();
  }

  private syncVelar(): void {
    // Solo hogueras que existen (una quitada o tapada por un derrumbe se olvida).
    const hs = new Set(stoneAgeOf(this.sim)?.hearthPos ?? []);
    const next = [...this.velarSet].filter((p) => hs.has(p)).sort((a, b) => a - b);
    const same = next.length === this.velar.length && next.every((p, k) => p === this.velar[k]);
    this.velar = next;
    this.velarSet = new Set(next);
    if (!same) this.version++;
  }

  // ---------------------------------------------------------------- primera vez

  /** ¿Ya se usó el descubrimiento `id`? */
  usado(id: string): boolean {
    const d = IDX.get(id);
    return d !== undefined && this.usoT[d] >= 0;
  }

  primera(id: string): PrimeraVez | null {
    const d = IDX.get(id);
    if (d === undefined || this.usoT[d] < 0) return null;
    return { tick: this.usoT[d], person: this.usoP[d], pos: this.usoPos[d] };
  }

  /**
   * La primera vez que se usa el saber `id`: `a` es el colono que lo usa (si no lo sabe él, no cuenta) o -1 (se busca
   * a quien lo sabe, el más cerca de `pos`). Anota la fecha, un hecho en la crónica y un momento en la cola.
   */
  usar(id: string, a: number, pos: number): void {
    const d = IDX.get(id);
    if (d === undefined || this.usoT[d] >= 0 || !PRIMERA_VEZ[id]) return;
    const sim = this.sim;
    const ag = sim.agents;
    const sab = saberOf(sim);
    let person = -1;
    if (a >= 0) {
      person = ag.nameId[a];
      if (sab && !sab.knows(person, d)) return; // lo usa quien lo sabe
    } else {
      // Quien lo sabe, el más cerca de la casilla (empates: el de ranura menor).
      const plane = sim.map.w * sim.map.h;
      const px = pos % sim.map.w, py = Math.floor((pos % plane) / sim.map.w), pz = Math.floor(pos / plane);
      let best = Infinity;
      for (let k = 0; k < ag.count; k++) {
        if (ag.tier[k] !== Tier.Detailed || ag.activity[k] === Activity.Dead) continue;
        const p = ag.nameId[k];
        if (sab && !sab.knows(p, d)) continue;
        const q = ag.pos[k];
        const dist = Math.max(Math.abs((q % sim.map.w) - px), Math.abs(Math.floor((q % plane) / sim.map.w) - py)) + 64 * Math.abs(Math.floor(q / plane) - pz);
        if (dist < best) {
          best = dist;
          person = p;
        }
      }
    }
    this.usoT[d] = sim.tick;
    this.usoP[d] = person;
    this.usoPos[d] = pos;
    const full = person >= 0 ? sim.names[person] ?? ALGUIEN : ALGUIEN;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: person >= 0 ? person : undefined, s: `uso:${id}`, x: PRIMERA_VEZ[id].cronica(full) });
    this.cola.push(d);
    this.version++;
    this.soltar();
  }

  /** ¿Ya pasó el momento `id` que no es de un saber? */
  paso(id: string): boolean {
    return this.otros.some((o) => o.id === id);
  }

  /**
   * Un momento que no es de un saber (fase 6a: la primera obra sola, la primera noche en un lugar propio): una sola vez
   * por partida, a la cola como los demás (uno por día). La crónica la escribe quien llama.
   */
  momentoOtro(id: string, name: string, text: string, person: number, pos: number): void {
    if (this.paso(id)) return;
    this.otros.push({ id, name, text, t: this.sim.tick, p: person, pos });
    this.cola.push(-(this.otros.length - 1) - 2);
    this.version++;
    this.soltar();
  }

  /** Suelta el próximo momento de la cola si hoy todavía no salió ninguno. */
  private soltar(): void {
    if (!this.cola.length) return;
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (day <= this.momentoDia) return;
    this.momento = this.cola.shift()!;
    this.momentoDia = day;
    this.seq++;
    this.version++;
  }

  /** El momento a la vista (null si todavía no hubo ninguno). */
  momentoView(): MomentoView | null {
    const d = this.momento;
    const sim = this.sim;
    if (d <= -2) {
      const o = this.otros[-d - 2];
      if (!o) return null;
      const people = sim.people as (Sim["people"] & { agentOf?: Int32Array }) | null;
      const agent = o.p >= 0 ? (people?.agentOf?.[o.p] ?? -1) : -1;
      return { seq: this.seq, id: o.id, name: o.name, text: o.text, tick: o.t, pos: o.pos, agent };
    }
    if (d < 0) return null;
    const def = DESCUBRIMIENTOS[d];
    const p = this.usoP[d];
    const first = p >= 0 ? (sim.names[p] ?? ALGUIEN).split(" ")[0] : ALGUIEN;
    const agent = p >= 0 ? (saberOf(sim)?.agentOf(p) ?? -1) : -1;
    return { seq: this.seq, id: def.id, name: def.name, text: PRIMERA_VEZ[def.id]?.tira(first) ?? def.name, tick: this.usoT[d], pos: this.usoPos[d], agent };
  }

  // ---------------------------------------------------------------- tabla de muescas

  /** Una vez por día: la tabla aparece (o se muda) junto a la hoguera más vieja y suma una muesca si se cuenta. */
  private dia(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day === this.tablaDia) return;
    const cuenta = sim.saber?.unlocked("conteo") === true;
    if (this.velar.length) this.syncVelar(); // hogueras quitadas o tapadas
    if (this.tabla >= 0 && !this.libre(this.tabla)) {
      this.tabla = -1;
      this.version++;
    }
    if (!cuenta) return; // la tabla queda donde está, sin muescas nuevas
    this.tablaDia = day;
    if (this.tabla < 0) {
      const st = stoneAgeOf(sim);
      const h = st ? st.hearthPos.findIndex((_, k) => st.hearthFuel[k] > 0) : -1;
      if (!st || h < 0) return;
      this.tabla = this.lugar(st.hearthPos[h]);
      if (this.tabla < 0) return;
      this.version++;
    }
    this.tablaN++;
    this.version++;
    if (this.tablaN === 1) this.usar("muescas", -1, this.tabla);
  }

  /** ¿La tabla puede estar en la casilla? Suelo libre, sin marca, sin obra, sin hoguera ni escalera. */
  private libre(i: number): boolean {
    const m = this.sim.map;
    return m.tiles[i] === Tile.Open && m.marks[i] === Mark.None && !obrasOf(this.sim)?.obraAt(i);
  }

  /** Casilla para la tabla cerca de la hoguera `hp`: libre, a 2 casillas o más y, mejor, contra la roca. -1 si no hay. */
  private lugar(hp: number): number {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const hx = hp % m.w, hy = Math.floor((hp % plane) / m.w), z = Math.floor(hp / plane);
    let best = -1, bestScore = -1;
    for (let dy = -TABLA_R; dy <= TABLA_R; dy++)
      for (let dx = -TABLA_R; dx <= TABLA_R; dx++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        if (r < 2) continue;
        const x = hx + dx, y = hy + dy;
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (!this.libre(i)) continue;
        let wall = 0;
        for (const [ex, ey] of [[0, -1], [-1, 0], [1, 0], [0, 1]])
          if (m.inBounds(x + ex, y + ey, z) && !m.walkable(m.idx(x + ex, y + ey, z)) && m.tiles[m.idx(x + ex, y + ey, z)] !== Tile.Water) wall++;
        // Contra la roca primero (la tabla se apoya), luego lo más cerca del fuego; empates por índice.
        const score = (wall > 0 ? 100 : 0) + (TABLA_R - r) * 10 + Math.min(wall, 3);
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    return best;
  }

  /** Objetos del nivel z para la foto: de a cuatro (tipo, x, y, n). Tipo 1 = tabla de muescas (n = muescas). */
  nivel(z: number): Int16Array {
    const m = this.sim.map;
    const plane = m.w * m.h;
    if (this.tabla < 0 || Math.floor(this.tabla / plane) !== z) return new Int16Array(0);
    return Int16Array.from([1, this.tabla % m.w, Math.floor((this.tabla % plane) / m.w), Math.min(this.tablaN, 32767)]);
  }

  run(): void {
    this.soltar();
    this.dia();
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const usos: number[][] = [];
    for (let d = 0; d < D; d++) if (this.usoT[d] >= 0) usos.push([d, this.usoT[d], this.usoP[d], this.usoPos[d]]);
    const block: SavedBlock = {
      v: VISTA_FORMAT,
      otros: this.otros.map((o) => [o.id, o.name, o.text, o.t, o.p, o.pos]),
      velar: this.velar.slice(),
      usos,
      cola: this.cola.slice(),
      momento: this.momento,
      momentoDia: this.momentoDia,
      seq: this.seq,
      tabla: this.tabla,
      tablaN: this.tablaN,
      tablaDia: this.tablaDia,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(block));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseVistaBlob(buf);
    const size = this.sim.map.size;
    const ok = (p: number) => Number.isInteger(p) && p >= 0 && p < size;
    this.velarSet = new Set(o.velar.filter(ok));
    this.velar = [...this.velarSet].sort((a, b) => a - b);
    for (const u of o.usos) {
      const d = u[0] | 0;
      if (d < 0 || d >= D) continue;
      this.usoT[d] = u[1] | 0;
      this.usoP[d] = u[2] | 0;
      this.usoPos[d] = ok(u[3]) ? u[3] : -1;
    }
    const str = (x: unknown) => (typeof x === "string" ? x : "");
    this.otros = (o.otros ?? [])
      .filter((r) => Array.isArray(r) && r.length >= 6 && typeof r[0] === "string")
      .map((r) => ({ id: str(r[0]), name: str(r[1]), text: str(r[2]), t: Number(r[3]) | 0, p: Number(r[4]) | 0, pos: ok(r[5] as number) ? (r[5] as number) : -1 }));
    const valid = (d: number) => Number.isInteger(d) && ((d >= 0 && d < D) || (d <= -2 && -d - 2 < this.otros.length));
    this.cola = o.cola.filter(valid);
    this.momento = valid(o.momento) ? o.momento | 0 : -1;
    this.momentoDia = o.momentoDia | 0;
    this.seq = Math.max(0, o.seq | 0);
    this.tabla = ok(o.tabla) ? o.tabla : -1;
    this.tablaN = Math.max(0, o.tablaN | 0);
    this.tablaDia = o.tablaDia | 0;
    this.version++;
  }
}

/** Valida un bloque "vista" (lanza si está dañado). */
export function parseVistaBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== VISTA_FORMAT) throw new Error("bloque de vista inválido");
  const arr = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    v: VISTA_FORMAT,
    velar: arr(o.velar),
    usos: Array.isArray(o.usos) ? (o.usos as number[][]).filter((r) => Array.isArray(r) && r.length >= 4) : [],
    otros: Array.isArray(o.otros) ? (o.otros as unknown[][]).filter((r) => Array.isArray(r)) : [],
    cola: arr(o.cola),
    momento: num(o.momento, -1),
    momentoDia: num(o.momentoDia, -1),
    seq: num(o.seq, 0),
    tabla: num(o.tabla, -1),
    tablaN: num(o.tablaN, 0),
    tablaDia: num(o.tablaDia, -1),
  };
}

/** Instala la fase 6e: la vela de las hogueras, las primeras veces y la tabla de muescas. Después de stoneage. */
export function installVista(sim: Sim): Vista {
  const v = new Vista(sim);
  modules.set(sim, v);
  const blob = sim.restoreBlobs?.[VISTA_BLOB];
  if (blob) {
    v.restore(blob);
    delete sim.restoreBlobs![VISTA_BLOB];
  }
  const sys = stoneAgeSystemOf(sim);
  if (sys) {
    sys.velando = (pos) => v.velando(pos);
    sys.usoHook = (id, a, pos) => v.usar(id, a, pos);
  }
  sim.onCommand("brasa", (_s, c: Command) => {
    if (c.type !== "brasa" || !Number.isInteger(c.pos) || c.pos < 0 || c.pos >= sim.map.size) return;
    v.setVelar(c.pos, !!c.luz, !!c.todas);
  });
  sim.addSystem({ name: "vista", period: VISTA_PERIOD, offset: 29, run: () => v.run() });
  sim.saveHooks.set(VISTA_BLOB, () => v.serialize());
  return v;
}
