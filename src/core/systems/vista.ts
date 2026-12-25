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
 *  - OBJETOS DEL SABER (tajada 3): cosas en el mapa que salen de lo que la colonia sabe y de las que depende su efecto
 *    (el multiplicador es consecuencia de algo que se ve, regla 2 de "Descubrimientos que se ven"):
 *      ahumadero (Humo que guarda): humea si hay una hoguera encendida cerca; solo entonces lo crudo se pudre menos.
 *      vasijas (Barro cocido): una pila que el alfarero llena de a una por día hasta cubrir lo crudo guardado; cada
 *        vasija cubre VASIJA_CAP de comida, se rompen (de a una, con aviso) y si se olvida el barro quedan hasta romperse.
 *      horno (Horno de barro): la tanda cocinada junto a la hoguera del horno da una ración más.
 *      estantes (Despensa de roca): lejos del calor, contra la roca; mientras estén, lo crudo se pudre menos.
 *      círculo (Ronda de los mayores): sin círculo, una discusión deja todo su rencor.
 *      piedra de rito (Rito de la última piedra): la tumba de quien se entierra con el rito lleva su piedra.
 *    Si se olvida el saber, la cosa queda (no se rehace si se pierde); el ahumadero y el horno piden a alguien que sepa.
 *  - NOVEDADES: las primeras veces, las que ya salieron y las que esperan su día (panel Saber).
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
import { aPreterito } from "../../content/voz";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { obrasOf } from "./obras";
import { saberOf } from "../saber";
import { SKILLS } from "../people/api";
import { ponerVistaGanchos } from "./vista-ganchos";
import { FALTA_VERSE, OBJETO, TABLA, MUDAR_NO, LEJOS_DEL_FUEGO } from "../../content/vista";
import { SITIO2 } from "../../content/sitio";
import { SKILL_LABEL } from "../people/api";

export const VISTA_BLOB = "vista";
const VISTA_FORMAT = 1;
/** Cada cuántos ticks se suelta un momento de la cola y se revisa la tabla (una vez por día). */
const VISTA_PERIOD = 50;
/** Radio (Chebyshev) donde se busca lugar para la tabla alrededor de la hoguera. */
const TABLA_R = 4;

/** Objetos del saber en el mapa (tipo de `nivel`): 1 es la tabla de muescas (campos propios, tajada 2). */
export const OBJ_TABLA = 1, OBJ_AHUMADERO = 2, OBJ_VASIJAS = 3, OBJ_HORNO = 4, OBJ_ESTANTES = 5, OBJ_CIRCULO = 6, OBJ_PIEDRA = 7;
/** REV6C-03: el objeto que muestra cada llave del saber (las que solo se ven junto a una hoguera encendida). */
const OBJ_DE_LLAVE: Record<string, number> = { conteo: OBJ_TABLA, conserva: OBJ_AHUMADERO, vasijas: OBJ_VASIJAS, horno: OBJ_HORNO, almacen: OBJ_ESTANTES, consejo: OBJ_CIRCULO };
/**
 * Fase 6g, tramo 1 (src/core/elaboracion los pone y les da su número): la fosa de cocción (n = 1 si humea), la repisa
 * de herramientas (n = nivel de 0 a 4 contra la reserva) y el montón de tiestos (n = cuántos).
 */
export const OBJ_FOSA = 8, OBJ_REPISA = 9, OBJ_TIESTOS = 10;
/** Fase 6g, tramo 2: el banco de trabajo de piedra pulida (n = su grado) y las lascas del rincón (n = cuántas, 1..9). */
export const OBJ_BANCO = 11, OBJ_LASCAS = 12;
/**
 * Fase 6g, tramo 3: la tina de curtir (n = pieles en la tina), el telar de pesas (n = 1 si teje), un mueble de madera
 * (n = forma × 8 + grado) y el nicho con la pieza de prueba (n = su forma). Los muebles los cuenta la calidad del
 * cuarto por su gancho (`mueblesHook` de obras.ts), no como "cosas del saber".
 */
export const OBJ_TINA = 13, OBJ_TELAR = 14, OBJ_MUEBLE = 15, OBJ_NICHO = 16;
/**
 * Cabos de la fase 8 (2026-12-23, sitio.ts): el montón de leña (n = combustible guardado, hasta 99) y la tumba sin
 * piedra (montículo; p = el difunto). 17 y 18 no se usan aquí: son la manta y las tablas de `Snapshot.oficios`.
 */
export const OBJ_LENA = 19, OBJ_TUMBA = 20;
/** Cada cuántos días se pudre 1 de la leña mojada. */
export const LENA_PUDRE_DIAS = 10;
/** El último objeto de número bajo que se carga (enfermería E1: el rincón del curandero, `OBJ_CURA` 21). */
const OBJ_ULTIMO = 21;
/** Una marca de Demoler o Pulir no muda el objeto: lo lleva (o lo deja) un colono (systems/construir.ts). */
const espera = (mk: number): boolean => mk === Mark.Quitar || mk === Mark.Pulir || mk === Mark.Grabar;
/** Menú 🔨, Demoler: dónde busca otro lugar cada objeto (entre rmin y rmax casillas del fuego; contra la roca). */
const MUDAR: Readonly<Record<number, [number, number, boolean]>> = {
  [OBJ_ESTANTES]: [3, 6, true],
  [OBJ_HORNO]: [2, TABLA_R, false],
  [OBJ_CIRCULO]: [2, TABLA_R, false],
  [OBJ_FOSA]: [2, 6, false],
  [OBJ_REPISA]: [1, 3, true],
  [OBJ_TIESTOS]: [1, 3, true],
  [OBJ_BANCO]: [1, 2, true],
  [OBJ_LASCAS]: [1, 2, false],
  [OBJ_TINA]: [6, 10, false],
  [OBJ_TELAR]: [2, 5, true],
  [OBJ_MUEBLE]: [1, 3, true],
  /** Salas equipadas: la pieza de una sala (si no hay gancho, como un mueble). */
  46: [1, 3, true],
  [OBJ_NICHO]: [1, 3, true],
  [OBJ_LENA]: [2, 3, true],
  /** Enfermería (E1): el rincón del curandero, contra la roca (OBJ_CURA, abajo). */
  21: [2, 6, true],
};
/** Lo que arde y la colonia pone sola: no queda pegado a una hoguera si hay otro sitio (caos-b2). Cuánto resta. */
const ARDE_JUNTO: ReadonlySet<number> = new Set([OBJ_REPISA, OBJ_MUEBLE]);
const PEGADA_FUEGO = 1000;
/** Ficha 15: qué tipo de obra es cada objeto para el plano de la colonia (`planoHook` de plano.ts). */
const PLANO_TIPO: Readonly<Record<number, string>> = {
  [OBJ_TABLA]: "tabla",
  [OBJ_AHUMADERO]: "ahumadero",
  [OBJ_VASIJAS]: "vasijas",
  [OBJ_HORNO]: "horno",
  [OBJ_ESTANTES]: "estantes",
  [OBJ_CIRCULO]: "circulo",
  [OBJ_FOSA]: "fosa",
  [OBJ_REPISA]: "repisa",
  [OBJ_TIESTOS]: "tiestos",
  [OBJ_BANCO]: "banco",
  [OBJ_LASCAS]: "lascas",
  [OBJ_TINA]: "tina",
  [OBJ_TELAR]: "telar",
  [OBJ_LENA]: "lena",
  21: "rincon_cura",
};
/** Comida cruda que guarda cada vasija; cuántas se hacen como mucho; una de cada VASIJA_ROMPE se rompe por día. */
export const VASIJA_CAP = 25;
export const VASIJAS_MAX = 12;
export const VASIJA_ROMPE = 240;
/** Hasta dónde (Chebyshev, mismo nivel) el horno y el ahumadero toman el fuego de una hoguera encendida. */
export const FUEGO_CERCA = 4;
/** Piedras de rito que se recuerdan (las más viejas se borran del mapa si hay más). */
const PIEDRAS_MAX = 240;
/** Lo que baja (%) cada objeto lo que se pudre (como antes daba el saber solo; nunca menos del 25 % en total). */
export const CONSERVA_VASIJAS = 40, CONSERVA_HUMO = 25, CONSERVA_DESPENSA = 20;

/** Un objeto del saber: tipo, casilla, número (vasijas, oficio de la piedra), persona (la de la piedra) y tick. */
export interface Objeto {
  t: number;
  pos: number;
  n: number;
  p: number;
  d: number;
}

/** Una novedad del panel Saber: un momento de primera vez (que salió o espera su día). */
export interface NovedadView {
  id: string;
  name: string;
  text: string;
  tick: number;
  pos: number;
  agent: number;
  espera: boolean;
}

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
interface PrimeraVez {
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
  /** Tajada 3: objetos del saber [tipo, casilla, n, persona, tick] y el último día revisado. */
  objs?: number[][];
  objDia?: number;
}

/** La tarjeta de un objeto con su línea del sitio ideal (lo que le falta o lo que cumple), si la hay. */
const conSitio = (texto: string, sitio: string | null | undefined): string => (sitio ? `${texto} ${sitio}` : texto);

const modules = new WeakMap<Sim, Vista>();

/** El módulo de la fase 6e de una Sim (undefined sin registerSystems). */
export function vistaOf(sim: Sim): Vista | undefined {
  return modules.get(sim);
}

export class Vista {
  /** Ficha 15 (plano.ts): puntos del plano de la colonia para poner un objeto de tipo `tipo` en `i` (lo pone el plano). */
  planoHook: ((tipo: string, i: number) => number) | null = null;
  /** Z1 (src/core/zonas): ¿la casilla está en una zona del jugador donde no se pone nada solo? null sin zonas. */
  zonaHook: ((i: number) => boolean) | null = null;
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
  /** Objetos del saber (tajada 3), en el orden en que aparecieron; `objDia` es el último día revisado. */
  objs: Objeto[] = [];
  objDia = -1;
  private ocupadas = new Set<number>();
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
  /**
   * Fase 6g (src/core/elaboracion): las vasijas las hace alguien en la fosa (ya no aparecen solas); la rotura de cada
   * día rompe una de su pila; la tarjeta de sus objetos la arma la elaboración.
   */
  vasijasHook: (() => number) | null = null;
  romperVasijaHook: (() => boolean) | null = null;
  elabTarjeta: ((o: Objeto) => { titulo: string; lineas: string[]; aviso: string; mejor?: string } | null) | null = null;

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
    if (day !== this.objDia) {
      this.objDia = day;
      this.objetosDelDia();
    }
    if (day === this.tablaDia) return;
    const cuenta = sim.saber?.unlocked("conteo") === true;
    if (this.velar.length) this.syncVelar(); // hogueras quitadas o tapadas
    if (this.tabla >= 0 && !this.libre(this.tabla) && !espera(sim.map.marks[this.tabla])) {
      this.tabla = -1;
      this.version++;
    }
    if (!cuenta) return; // la tabla queda donde está, sin muescas nuevas
    this.tablaDia = day;
    if (this.tabla < 0) {
      const hp = this.hogueraVieja();
      if (hp < 0) return;
      this.tabla = this.lugar(hp, 2, TABLA_R, true, OBJ_TABLA);
      if (this.tabla < 0) return;
      this.version++;
    }
    this.tablaN++;
    this.version++;
    if (this.tablaN === 1) this.usar("muescas", -1, this.tabla);
  }

  /**
   * REV6C-03: qué le falta al objeto de un saber sabido para verse (por las llaves que abre el saber), o null si ya se
   * ve o no tiene objeto. Hoy, una hoguera encendida: sin ella no nace ninguno (`objetosDelDia`, `dia`).
   */
  faltaVerse(unlocks: readonly string[]): string | null {
    for (const key of unlocks) {
      const t = OBJ_DE_LLAVE[key];
      if (t === undefined || this.sim.saber?.unlocked(key) !== true) continue;
      const hay = t === OBJ_TABLA ? this.tabla >= 0 : !!this.objeto(t);
      if (!hay && this.hogueraVieja() < 0) return FALTA_VERSE.hoguera;
    }
    return null;
  }

  /** ¿Hay alguna hoguera encendida? (para que el panel Saber se rearme cuando se enciende o se apaga la última). */
  hayFuego(): boolean {
    return this.hogueraVieja() >= 0;
  }

  /** Casilla de la hoguera encendida más vieja (-1 si no hay ninguna encendida). */
  hogueraVieja(): number {
    const st = stoneAgeOf(this.sim);
    const h = st ? st.hearthPos.findIndex((_, k) => st.hearthFuel[k] > 0) : -1;
    return h >= 0 ? st!.hearthPos[h] : -1;
  }

  // ---------------------------------------------------------------- objetos del saber (tajada 3)

  /** ¿Hay un objeto del saber (o la tabla) en la casilla? Las obras solas no se ponen encima. */
  ocupa(i: number): boolean {
    return i === this.tabla || this.ocupadas.has(i);
  }

  private rehacerOcupadas(): void {
    this.ocupadas = new Set(this.objs.map((o) => o.pos));
  }

  /** El objeto de tipo `t` (los de uno por colonia), o undefined. */
  objeto(t: number): Objeto | undefined {
    return this.objs.find((o) => o.t === t);
  }

  /** El objeto de la casilla (la tabla no: tiene campos propios), o undefined. */
  objetoEn(i: number): Objeto | undefined {
    if (!this.ocupadas.has(i)) return undefined;
    return this.objs.find((o) => o.pos === i);
  }

  /** ¿Hay una hoguera encendida a FUEGO_CERCA casillas o menos de la casilla (mismo nivel)? */
  fuegoCerca(i: number): boolean {
    const st = stoneAgeOf(this.sim);
    if (!st) return false;
    const m = this.sim.map;
    for (let h = 0; h < st.hearthPos.length; h++) {
      const p = st.hearthPos[h];
      if (st.hearthFuel[h] <= 0 || m.zOf(p) !== m.zOf(i)) continue;
      if (Math.max(Math.abs(m.xOf(p) - m.xOf(i)), Math.abs(m.yOf(p) - m.yOf(i))) <= FUEGO_CERCA) return true;
    }
    return false;
  }

  /** ¿El ahumadero humea ahora? (existe, alguien sabe ahumar y tiene una hoguera encendida cerca). */
  humea(): boolean {
    const o = this.objeto(OBJ_AHUMADERO);
    return !!o && this.sim.saber?.unlocked("conserva") === true && this.fuegoCerca(o.pos);
  }

  /** ¿La casilla (donde se cocina) está a 3 casillas o menos del horno, y el horno tiene fuego? */
  hornoCerca(i: number): boolean {
    const o = this.objeto(OBJ_HORNO);
    if (!o) return false;
    const m = this.sim.map;
    if (m.zOf(o.pos) !== m.zOf(i) || Math.max(Math.abs(m.xOf(o.pos) - m.xOf(i)), Math.abs(m.yOf(o.pos) - m.yOf(i))) > 3) return false;
    return this.fuegoCerca(o.pos);
  }

  /** Cuánto (%) se deja de pudrir lo crudo por lo que hay en el mapa (ver VistaGanchos.conserva). */
  conserva(raw: number): number {
    let red = 0;
    const v = this.objeto(OBJ_VASIJAS);
    const nv = v ? this.cuantas(v) : 0;
    if (nv > 0) red += raw <= 0 ? CONSERVA_VASIJAS : Math.floor((CONSERVA_VASIJAS * Math.min(raw, nv * VASIJA_CAP)) / raw);
    if (this.humea()) red += CONSERVA_HUMO;
    if (this.estantesSirven()) {
      const e = this.objeto(OBJ_ESTANTES)!;
      red += this.sitioMaloHook?.(OBJ_ESTANTES, e.pos) ? Math.floor(CONSERVA_DESPENSA / 2) : CONSERVA_DESPENSA;
    }
    // 8e (C5, criaturas/oficios.ts): las vasijas selladas con cera de tambor guardan el doble.
    if (this.conservaExtraHook && nv > 0) red += this.conservaExtraHook(raw, nv);
    // Taller y despensa completos (systems/salas.ts): la despensa cuidada, con sus anaqueles.
    if (this.conservaSalaHook) red += this.conservaSalaHook();
    return red;
  }

  /**
   * VIS6-02: los estantes conservan solo mientras alguien sabe ordenar la despensa ("almacen"); olvidado el saber,
   * quedan en el mapa sin efecto y su tarjeta lo dice (como el ahumadero sin quien sepa ahumar).
   */
  private estantesSirven(): boolean {
    return !!this.objeto(OBJ_ESTANTES) && this.sim.saber?.unlocked("almacen") === true;
  }

  /** Enfermería (E1): la tarjeta del rincón del curandero (la arma src/core/enfermeria). */
  curaTarjetaHook: ((o: Objeto) => { titulo: string; texto: string } | null) | null = null;
  /** 8e (C5, criaturas/oficios.ts): lo que suman las vasijas selladas a la conserva (%), la línea de su tarjeta y la
   * tarjeta de los objetos que pone otro módulo (foso, campana). Sin el módulo, null: nada cambia. */
  conservaExtraHook: ((raw: number, vasijas: number) => number) | null = null;
  /** Taller y despensa completos (systems/salas.ts): lo que suma la despensa cuidada (%). Sin el módulo, null. */
  conservaSalaHook: (() => number) | null = null;
  vasijasTarjetaHook: ((vasijas: number) => string | null) | null = null;
  tarjetaExtraHook: ((o: Objeto) => { titulo: string; texto: string } | null) | null = null;

  /**
   * Salas equipadas (systems/salas.ts): a dónde se muda un objeto que quedó tapado (la pieza de una sala se corre
   * dentro de su sala, no junto al fuego), −1 para lo de siempre; y el aviso de que un objeto cambió de casilla (la
   * sala y la elaboración siguen a su pieza). Sin el módulo, null: nada cambia.
   */
  mudarHook: ((o: Objeto) => number) | null = null;
  movidoHook: ((o: Objeto, desde: number) => void) | null = null;

  /** Salas equipadas: pone un objeto en la casilla `pos` si está libre (la pieza que se deja en su sala). */
  ponerEn(t: number, pos: number, n: number, p = -1): Objeto | null {
    if (pos < 0 || pos >= this.sim.map.size || !this.libreObj(pos)) return null;
    return this.poner(t, pos, n, p);
  }

  /** Salas equipadas: quita el objeto (la pieza vieja que se desarma). */
  quitarObjeto(o: Objeto): void {
    this.quitar(o);
  }

  /** El sitio ideal (sitio.ts): lo que suma o resta a un objeto de tipo `t` en la casilla `i` (olor de la tina, plano). */
  sitioHook: ((t: number, i: number) => number) | null = null;
  /** El sitio ideal: la línea de la tarjeta (lo que le falta o lo que cumple) de la despensa, la leña y las tumbas. */
  sitioTarjetaHook: ((t: number, i: number) => string | null) | null = null;
  /** El sitio ideal: ¿el sitio lo daña? (la despensa húmeda o pegada al fuego conserva la mitad; la leña mojada se pudre) */
  sitioMaloHook: ((t: number, i: number) => boolean) | null = null;
  /** CAVA-03 (cava.ts): ¿la casilla es de un cementerio cavado? Ahí la tumba es cavada (n = 1), no un montículo. */
  tumbaCavadaHook: ((i: number) => boolean) | null = null;

  /** El sitio ideal: el mejor lugar para el objeto de tipo `t` (su radio de siempre junto al fuego más viejo), o -1. */
  buscarLugar(t: number): number {
    const c = this.hogueraVieja();
    if (c < 0) return -1;
    const [rmin, rmax, wall] = MUDAR[t] ?? [2, TABLA_R, true];
    return this.lugar(c, rmin, rmax, wall, t);
  }

  /** El sitio ideal: lleva el objeto a `to` si está libre. ¿Se movió? */
  moverObjeto(o: Objeto, to: number): boolean {
    if (to < 0 || to >= this.sim.map.size || !this.libreObj(to) || !this.objs.includes(o)) return false;
    const desde = o.pos;
    o.pos = to;
    this.rehacerOcupadas();
    this.version++;
    this.movidoHook?.(o, desde);
    return true;
  }

  /**
   * Fase 6g: pone un objeto de tipo `t` cerca de `near` (o de la hoguera encendida más vieja), entre `rmin` y `rmax`
   * casillas, contra la roca si `wall`. null si no hay fuego o lugar.
   */
  ponerCerca(t: number, rmin: number, rmax: number, wall: boolean, near?: number): Objeto | null {
    const c = near ?? this.hogueraVieja();
    if (c < 0) return null;
    return this.poner(t, this.lugar(c, rmin, rmax, wall, t));
  }

  /** Cuántas vasijas hay (con la 6g, la pila de la elaboración; el número del objeto lleva además el brillo). */
  cuantas(v: Objeto): number {
    return this.vasijasHook ? this.vasijasHook() : v.n;
  }

  /** Fase 6g: cambia el número de un objeto (nivel de la repisa, humo de la fosa, tiestos). */
  ponerN(o: Objeto, n: number): void {
    if (o.n === n) return;
    o.n = n;
    this.version++;
  }

  /** Pone un objeto (y lo cuenta); -1 si no hubo lugar. */
  private poner(t: number, pos: number, n = 0, p = -1): Objeto | null {
    if (pos < 0) return null;
    const o = { t, pos, n, p, d: this.sim.tick };
    this.objs.push(o);
    this.ocupadas.add(pos);
    this.version++;
    return o;
  }

  /**
   * Menú 🔨, Demoler: el objeto del saber de la casilla (o la tabla) se lleva a otro lugar junto al fuego más viejo
   * (la colonia lo pone sola, así que quitarlo es decir "aquí no"). `probar`: solo dice si se puede, sin mover.
   * Devuelve null si se movió (o se puede), o la causa si no. La piedra de una tumba no se toca.
   */
  mudarObjeto(i: number, probar: boolean): string | null {
    const o = i === this.tabla ? null : this.objetoEn(i);
    if (i !== this.tabla && !o) return MUDAR_NO.nada;
    if (o && (o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA)) return MUDAR_NO.piedra;
    const hp = this.hogueraVieja();
    const near = hp >= 0 ? hp : i;
    const [rmin, rmax, wall] = o ? (MUDAR[o.t] ?? [2, TABLA_R, true]) : [2, TABLA_R, true];
    // La casilla de hoy sigue ocupada mientras se busca: el lugar nuevo es otro. La pieza de una sala, en su sala.
    const propio = o && this.mudarHook ? this.mudarHook(o) : -1;
    const to = propio >= 0 ? propio : this.lugar(near, rmin, rmax, wall, o ? o.t : OBJ_TABLA);
    if (to < 0) return MUDAR_NO.sinLugar;
    if (probar) return null;
    if (o) {
      const desde = o.pos;
      o.pos = to;
      this.rehacerOcupadas();
      this.movidoHook?.(o, desde);
    } else this.tabla = to;
    this.version++;
    return null;
  }

  /** Fase 6g: quita el objeto de tipo `t` de la casilla (el banco que se rompió). */
  quitarEn(i: number, t: number): void {
    const o = this.objetoEn(i);
    if (o && o.t === t) this.quitar(o);
  }

  private quitar(o: Objeto): void {
    const k = this.objs.indexOf(o);
    if (k < 0) return;
    this.objs.splice(k, 1);
    this.rehacerOcupadas();
    this.version++;
  }

  /**
   * Una vez por día: los objetos pisados se mudan (o se pierden si la roca cayó encima), aparecen los que la colonia
   * sabe hacer y no tiene, el alfarero hace una vasija si faltan y alguna vasija se rompe.
   */
  private objetosDelDia(): void {
    const sim = this.sim;
    const m = sim.map;
    const sab = sim.saber;
    const hp = this.hogueraVieja();
    // Lo pisado: si ya no es suelo (derrumbe, agua, una escalera) se pierde; si lo tapó una marca u obra, se muda.
    for (const o of this.objs.slice()) {
      if (m.tiles[o.pos] !== Tile.Open) {
        if (o.t === OBJ_VASIJAS && this.cuantas(o) > 0) {
          sim.say(OBJETO.vasijas.rotasTodas(this.cuantas(o)));
          // Fase 6g: se rompen todas las de la pila (quedan tiestos).
          for (let g = 0; g < 64 && this.romperVasijaHook?.(); g++);
        }
        this.quitar(o);
        continue;
      }
      if (o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA || this.libre(o.pos) || espera(m.marks[o.pos])) continue;
      const near = hp >= 0 ? hp : o.pos;
      this.ocupadas.delete(o.pos);
      const propio = this.mudarHook ? this.mudarHook(o) : -1;
      const to = propio >= 0 ? propio : o.t === OBJ_ESTANTES ? this.lugar(near, 3, 6, true, o.t) : this.lugar(near, 2, TABLA_R, o.t !== OBJ_HORNO, o.t);
      if (to < 0) {
        this.ocupadas.add(o.pos);
        continue;
      }
      const desde = o.pos;
      o.pos = to;
      this.rehacerOcupadas();
      this.version++;
      this.movidoHook?.(o, desde);
    }
    // La repisa que quedó pegada a una hoguera (puesta antes de esta regla, o la hoguera llegó después) se aparta si hay
    // otro sitio. Los muebles no se mudan (la elaboración guarda su casilla): solo nacen lejos.
    const hs = stoneAgeOf(sim)?.hearthPos ?? [];
    if (hs.length)
      for (const o of this.objs) {
        if (o.t !== OBJ_REPISA || !this.pegadaAHoguera(o.pos, hs)) continue;
        this.ocupadas.delete(o.pos);
        const [rmin, rmax, wall] = MUDAR[o.t];
        const to = this.lugar(hp >= 0 ? hp : o.pos, rmin, rmax, wall, o.t);
        if (to < 0 || this.pegadaAHoguera(to, hs)) {
          this.ocupadas.add(o.pos);
          continue;
        }
        o.pos = to;
        this.rehacerOcupadas();
        this.version++;
        sim.say(LEJOS_DEL_FUEGO.repisa);
      }
    if (hp < 0) return; // sin fuego encendido no se arma nada nuevo (todo nace junto a la hoguera más vieja)
    const nuevo = (t: number, key: string, id: string, rmin: number, rmax: number, wall: boolean) => {
      if (this.objeto(t) || sab?.unlocked(key) !== true) return;
      const o = this.poner(t, this.lugar(hp, rmin, rmax, wall, t));
      if (o && id) this.usar(id, -1, o.pos);
    };
    nuevo(OBJ_AHUMADERO, "conserva", "ahumado", 2, TABLA_R, true);
    nuevo(OBJ_HORNO, "horno", "", 2, 3, false); // su primera vez es la primera tanda (stoneage.ts)
    nuevo(OBJ_ESTANTES, "almacen", "despensa", 3, 6, true);
    nuevo(OBJ_CIRCULO, "consejo", "", 2, TABLA_R, false); // su primera vez es la primera discusión que zanja
    this.lenaDelDia(hp);
    // Vasijas: el alfarero (quien sabe barro cocido) cuece una por día hasta cubrir lo crudo guardado.
    let v = this.objeto(OBJ_VASIJAS);
    if (this.vasijasHook) {
      // Fase 6g: la pila la lleva la elaboración; aquí solo se rompen (la más débil primero) y se dice.
      if (v && v.n > 0 && this.rng().int(VASIJA_ROMPE) < this.vasijasHook() && this.romperVasijaHook?.()) {
        const n = this.vasijasHook();
        this.version++;
        sim.say(OBJETO.vasijas.rota(n, sab?.unlocked("vasijas") === true));
        if (n === 0) this.quitar(v);
      }
      return;
    }
    if (sab?.unlocked("vasijas") === true) {
      const st = stoneAgeOf(sim);
      const raw = Math.max(0, Math.floor(sim.stock.food - (st?.cooked ?? 0)));
      const want = Math.min(VASIJAS_MAX, Math.ceil(raw / VASIJA_CAP));
      if ((v?.n ?? 0) < want) {
        if (!v) v = this.poner(OBJ_VASIJAS, this.lugar(hp, 2, TABLA_R, true, OBJ_VASIJAS)) ?? undefined;
        if (v) {
          v.n++;
          this.version++;
          this.usar("barro", -1, v.pos);
        }
      }
    }
    // Se rompen de a una (un golpe, un niño, el frío): más vasijas, más roturas. Se dice.
    if (v && v.n > 0 && this.rng().int(VASIJA_ROMPE) < v.n) {
      v.n--;
      this.version++;
      sim.say(OBJETO.vasijas.rota(v.n, sab?.unlocked("vasijas") === true));
      if (v.n === 0) this.quitar(v);
    }
  }

  /**
   * El montón de leña (sitio.ts): con una hoguera encendida y combustible guardado aparece junto a la hoguera más vieja,
   * seco y a cubierto si se puede; su número es lo guardado (se ve crecer y bajar). Mojado (agua a 2 casillas, o al
   * descubierto donde llueve mucho), se pudre 1 de combustible cada LENA_PUDRE_DIAS días, y se dice.
   */
  private lenaDelDia(hp: number): void {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return;
    let o = this.objeto(OBJ_LENA);
    if (!o) {
      if (sa.fuel <= 0) return;
      o = this.poner(OBJ_LENA, this.lugar(hp, 2, 3, true, OBJ_LENA)) ?? undefined;
      if (!o) return;
    }
    const dia = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (dia % LENA_PUDRE_DIAS === 0 && sa.fuel > 0 && this.sitioMaloHook?.(OBJ_LENA, o.pos)) {
      sa.fuel--;
      this.sim.say(SITIO2.lenaPudre(1));
    }
    this.ponerN(o, Math.min(99, Math.max(0, sa.fuel)));
  }

  private rngV: ReturnType<Sim["stream"]> | null = null;
  private rng(): ReturnType<Sim["stream"]> {
    return (this.rngV ??= this.sim.stream("vista"));
  }

  /**
   * Un entierro en `pos`: si la colonia sabe el rito, la tumba lleva su piedra (con el oficio del muerto). ¿Llevó?
   */
  tumba(pos: number, person: number, digger: number): boolean {
    const sim = this.sim;
    const i = sim.map.tiles[pos] === Tile.Open && !this.ocupa(pos) ? pos : this.lugar(pos, 1, 2, false);
    if (sim.saber?.unlocked("ritos") !== true) {
      // Cabos de la fase 8: sin el rito, la tumba es un montículo de tierra (se ve dónde quedó; sitio.ts lo aparta).
      if (i >= 0) {
        this.poner(OBJ_TUMBA, i, this.tumbaCavadaHook?.(i) ? 1 : 0, person);
        this.podarTumbas();
      }
      return false;
    }
    if (i < 0) return false;
    let oficio = 0, best = -1;
    const pp = sim.people;
    if (pp && person >= 0)
      for (let k = 0; k < SKILLS.length; k++) {
        const l = pp.skillLevel(person, k);
        if (l > best) {
          best = l;
          oficio = k;
        }
      }
    this.poner(OBJ_PIEDRA, i, oficio, person);
    this.podarTumbas();
    this.usar("rito", digger, i);
    return true;
  }

  /** Las más viejas se borran si hay demasiadas tumbas (piedras y montículos: el mapa no se llena). */
  private podarTumbas(): void {
    let n = 0;
    for (const o of this.objs) if (o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA) n++;
    if (n > PIEDRAS_MAX) this.quitar(this.objs.find((o) => o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA)!);
  }

  /** La tarjeta del objeto de la casilla (tabla incluida), o null. */
  tarjetaEn(i: number): { titulo: string; texto: string } | null {
    const sim = this.sim;
    if (i === this.tabla)
      return { titulo: TABLA.titulo, texto: sim.saber?.unlocked("conteo") === true ? TABLA.texto(this.tablaN) : TABLA.olvidada };
    const o = this.objetoEn(i);
    if (!o) return null;
    switch (o.t) {
      case OBJ_AHUMADERO:
        return { titulo: OBJETO.ahumadero.titulo, texto: OBJETO.ahumadero.texto(this.humea()) };
      case OBJ_VASIJAS: {
        const st = stoneAgeOf(sim);
        const raw = Math.max(0, Math.floor(sim.stock.food - (st?.cooked ?? 0)));
        const nv = this.cuantas(o);
        const cubre = raw <= 0 ? 100 : Math.min(100, Math.floor((100 * nv * VASIJA_CAP) / raw));
        const t0 = OBJETO.vasijas.texto(nv, VASIJA_CAP, cubre);
        const sello = this.vasijasTarjetaHook?.(nv); // 8e (C5): cuántas van selladas con cera
        const t = sello ? `${t0} ${sello}` : t0;
        return { titulo: OBJETO.vasijas.titulo, texto: sim.saber?.unlocked("vasijas") === true ? t : `${t} ${OBJETO.vasijas.olvidado}` };
      }
      // VIS6-02: la tarjeta dice lo que el objeto hace hoy; olvidado el saber, lo dice ("nadie recuerda usarlo").
      case OBJ_HORNO:
        return { titulo: OBJETO.horno.titulo, texto: sim.saber?.unlocked("horno") === true ? OBJETO.horno.texto(this.fuegoCerca(o.pos)) : OBJETO.horno.olvidado };
      case OBJ_ESTANTES:
        return { titulo: OBJETO.estantes.titulo, texto: conSitio(this.estantesSirven() ? OBJETO.estantes.texto : OBJETO.estantes.olvidado, this.sitioTarjetaHook?.(o.t, o.pos)) };
      case OBJ_LENA:
        return { titulo: OBJETO.lena.titulo, texto: conSitio(OBJETO.lena.texto(o.n), this.sitioTarjetaHook?.(o.t, o.pos)) };
      case OBJ_TUMBA:
        if (o.n === 1) return { titulo: OBJETO.tumbaCavada.titulo, texto: OBJETO.tumbaCavada.texto(o.p >= 0 ? (sim.names[o.p] ?? ALGUIEN) : ALGUIEN) };
        return { titulo: OBJETO.tumba.titulo, texto: conSitio(OBJETO.tumba.texto(o.p >= 0 ? (sim.names[o.p] ?? ALGUIEN) : ALGUIEN), this.sitioTarjetaHook?.(o.t, o.pos)) };
      case OBJ_CURA:
        return this.curaTarjetaHook?.(o) ?? null;
      case OBJ_CIRCULO:
        return { titulo: OBJETO.circulo.titulo, texto: sim.saber?.unlocked("consejo") === true ? OBJETO.circulo.texto : OBJETO.circulo.olvidado };
      case OBJ_PIEDRA:
        return {
          titulo: OBJETO.piedra.titulo,
          texto: conSitio(OBJETO.piedra.texto(o.p >= 0 ? (sim.names[o.p] ?? ALGUIEN) : ALGUIEN, SKILL_LABEL[SKILLS[o.n] ?? "mineria"].toLowerCase()), this.sitioTarjetaHook?.(o.t, o.pos)),
        };
    }
    // 8e (C5): los objetos de otros módulos (el foso, la campana de hueso) dicen su tarjeta por su gancho.
    return this.tarjetaExtraHook?.(o) ?? null;
  }

  /** Novedades del panel Saber: las primeras veces (las que salieron y las que esperan), de la más nueva a la más vieja. */
  novedades(max = 6): NovedadView[] {
    const sim = this.sim;
    const out: NovedadView[] = [];
    const espera = new Set(this.cola);
    for (let d = 0; d < D; d++) {
      if (this.usoT[d] < 0) continue;
      const def = DESCUBRIMIENTOS[d];
      const p = this.usoP[d];
      const first = p >= 0 ? (sim.names[p] ?? ALGUIEN).split(" ")[0] : ALGUIEN;
      const agent = p >= 0 ? (saberOf(sim)?.agentOf(p) ?? -1) : -1;
      out.push({ id: def.id, name: def.name, text: PRIMERA_VEZ[def.id]?.tira(first) ?? def.name, tick: this.usoT[d], pos: this.usoPos[d], agent, espera: espera.has(d) });
    }
    const people = sim.people as (Sim["people"] & { agentOf?: Int32Array }) | null;
    this.otros.forEach((o, k) => {
      const agent = o.p >= 0 ? (people?.agentOf?.[o.p] ?? -1) : -1;
      out.push({ id: o.id, name: o.name, text: o.text, tick: o.t, pos: o.pos, agent, espera: espera.has(-k - 2) });
    });
    // Las que ya salieron primero (la más nueva arriba); las que esperan su día, después.
    return out.sort((a, b) => +a.espera - +b.espera || b.tick - a.tick || a.id.localeCompare(b.id)).slice(0, max);
  }

  /** ¿La tabla puede estar en la casilla? Suelo libre, sin marca, sin obra, sin hoguera ni escalera. */
  private libre(i: number): boolean {
    const m = this.sim.map;
    return m.tiles[i] === Tile.Open && m.marks[i] === Mark.None && !obrasOf(this.sim)?.obraAt(i) && (this.zonaHook === null || !this.zonaHook(i));
  }

  /** ¿Libre y sin otro objeto del saber (ni la tabla)? */
  private libreObj(i: number): boolean {
    return this.libre(i) && !this.ocupa(i);
  }

  /**
   * Casilla para un objeto cerca de `hp` (una hoguera, o la tumba): libre, sin otro objeto, entre `rmin` y `rmax`
   * casillas y, si `wall`, mejor contra la roca (si no, mejor lejos de ella). -1 si no hay. `t`: el tipo de objeto,
   * para el sitio ideal (`sitioHook`: la tina lejos de las camas, el plano).
   */
  private lugar(hp: number, rmin: number, rmax: number, wall: boolean, t = 0): number {
    const arde = ARDE_JUNTO.has(t) ? (stoneAgeOf(this.sim)?.hearthPos ?? []) : null;
    const tipo = PLANO_TIPO[t];
    const plano = tipo ? this.planoHook : null;
    const m = this.sim.map;
    const plane = m.w * m.h;
    const hx = hp % m.w, hy = Math.floor((hp % plane) / m.w), z = Math.floor(hp / plane);
    let best = -1, bestScore = -(1 << 30);
    for (let dy = -rmax; dy <= rmax; dy++)
      for (let dx = -rmax; dx <= rmax; dx++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy));
        if (r < rmin) continue;
        const x = hx + dx, y = hy + dy;
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (!this.libreObj(i)) continue;
        let walls = 0;
        for (const [ex, ey] of [[0, -1], [-1, 0], [1, 0], [0, 1]])
          if (m.inBounds(x + ex, y + ey, z) && !m.walkable(m.idx(x + ex, y + ey, z)) && m.tiles[m.idx(x + ex, y + ey, z)] !== Tile.Water) walls++;
        // La tabla, el ahumadero y los estantes se apoyan contra la roca; el horno y el círculo quedan al aire (sin
        // tapar el paso: lejos de la roca). Luego lo más cerca del fuego; empates por índice.
        // Ficha 15: el plano de la colonia lleva la despensa a su zona, la cocina al núcleo y los oficios al taller.
        let score = (wall ? (walls > 0 ? 100 : 0) + Math.min(walls, 3) : walls === 0 ? 100 : 0) + (rmax - r) * 10 + (plano ? Math.trunc(plano(tipo, i) / 2) : 0);
        // El sitio ideal (sitio.ts): lo que el objeto necesita del sitio (la tina lejos de las camas); el plano va arriba, una vez.
        if (this.sitioHook) score += this.sitioHook(t, i);
        // Lo que arde (la repisa, los muebles) no queda pegado a una hoguera si hay otro sitio: la chispa lo prende.
        if (arde && this.pegadaAHoguera(i, arde)) score -= PEGADA_FUEGO;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    return best;
  }

  /** ¿La casilla está pegada (a 1, mismo nivel) a alguna de las hogueras `hs`? */
  private pegadaAHoguera(i: number, hs: readonly number[]): boolean {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const x = i % m.w, y = Math.floor((i % plane) / m.w), z = Math.floor(i / plane);
    for (const h of hs) {
      if (Math.floor(h / plane) !== z) continue;
      if (Math.max(Math.abs((h % m.w) - x), Math.abs(Math.floor((h % plane) / m.w) - y)) <= 1) return true;
    }
    return false;
  }

  /**
   * Objetos del nivel z para la foto: de a cuatro (tipo, x, y, n). Tipo 1 = tabla de muescas (n = muescas), 2 =
   * ahumadero (n = 1 si humea), 3 = vasijas (n = cuántas), 4 = horno (n = 1 con fuego), 5 = estantes, 6 = círculo,
   * 7 = piedra de rito (n = oficio del muerto).
   */
  nivel(z: number): Int16Array {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const out: number[] = [];
    if (this.tabla >= 0 && Math.floor(this.tabla / plane) === z) out.push(OBJ_TABLA, this.tabla % m.w, Math.floor((this.tabla % plane) / m.w), Math.min(this.tablaN, 32767));
    for (const o of this.objs) {
      if (Math.floor(o.pos / plane) !== z) continue;
      const n = o.t === OBJ_AHUMADERO ? +this.humea() : o.t === OBJ_HORNO ? +this.fuegoCerca(o.pos) : o.n;
      out.push(o.t, o.pos % m.w, Math.floor((o.pos % plane) / m.w), Math.min(n, 32767));
    }
    return Int16Array.from(out);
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
      objs: this.objs.map((o) => [o.t, o.pos, o.n, o.p, o.d]),
      objDia: this.objDia,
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
    this.objs = (o.objs ?? [])
      .filter((r) => Array.isArray(r) && r.length >= 5 && ((r[0] >= OBJ_AHUMADERO && r[0] <= OBJ_ULTIMO) || OBJ_FUERA.includes(r[0])) && ok(r[1]))
      .map((r) => ({ t: r[0] | 0, pos: r[1], n: Math.max(0, r[2] | 0), p: r[3] | 0, d: r[4] | 0 }));
    this.rehacerOcupadas();
    // Partida vieja sin objetos: se revisan el día siguiente (como la tabla).
    this.objDia = o.objDia ?? Math.floor(this.sim.tick / TICKS_PER_DAY);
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
    objs: Array.isArray(o.objs) ? (o.objs as number[][]).filter((r) => Array.isArray(r) && r.every((x) => typeof x === "number")) : [],
    objDia: typeof o.objDia === "number" ? o.objDia : undefined,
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
    sys.hornoCerca = (pos) => v.hornoCerca(pos);
  }
  ponerVistaGanchos(sim, {
    conserva: (raw) => v.conserva(raw),
    circulo: () => v.objeto(OBJ_CIRCULO)?.pos ?? -1,
    tumba: (pos, person, digger) => v.tumba(pos, person, digger),
    usar: (id, a, pos) => v.usar(id, a, pos),
    hayObjeto: (i) => v.objetoEn(i) !== undefined,
  });
  sim.onCommand("brasa", (_s, c: Command) => {
    if (c.type !== "brasa" || !Number.isInteger(c.pos) || c.pos < 0 || c.pos >= sim.map.size) return;
    v.setVelar(c.pos, !!c.luz, !!c.todas);
  });
  sim.addSystem({ name: "vista", period: VISTA_PERIOD, offset: 29, run: () => v.run() });
  sim.saveHooks.set(VISTA_BLOB, () => v.serialize());
  return v;
}

/**
 * Enfermería (contrato EZ0, docs/diseno.md "Enfermería y zonas", E3 y ficha E-V1): el rincón del curandero (banco bajo
 * con manojos de musgo y un cubo). Lo pone la enfermería (E1, src/core/enfermeria) cuando lo arman; `OBJ_ULTIMO` lo
 * incluye para que se cargue y está en MUDAR y PLANO_TIPO. La cama de curar es de la enfermería, no un objeto.
 */
export const OBJ_CURA = 21;

/**
 * Fase 9, tramo 9c (src/core/elaboracion/armas.ts lo pone y le da su número): el estante de armas (n = lo que cuelga:
 * lanzas, mazas, rodelas, cascos y honda, con el material de la mejor rodela y del mejor casco). Lleva un número alto
 * para no chocar con los OBJ_* que agregan otros tramos después de OBJ_ULTIMO.
 */
export const OBJ_ARMERO = 40;
/** Objetos válidos al cargar fuera de OBJ_AHUMADERO..OBJ_ULTIMO (agregar aquí los de número alto). */
export const OBJ_FUERA: number[] = [OBJ_ARMERO];

/**
 * Fase 8e, tramo C5 (src/core/criaturas/oficios.ts los pone): el foso tapado junto a la boca (n = cuántos cayeron
 * en él, hasta 9) y la campana de hueso colgada de su poste (n = 1 si sonó hoy). Números altos, como el estante de armas.
 */
export const OBJ_FOSO = 41, OBJ_CAMPANA = 42;
OBJ_FUERA.push(OBJ_FOSO, OBJ_CAMPANA);

/**
 * Fase 10, tramo 10a (src/core/metal los pone; números de OBJ_EDADES en edades/api.ts): la carbonera (n = humo: 0
 * blanco, 1 gris, 2 azul, 3 negro; 4 apagada), el horno de fundir (n = 1 si funde), el molde, el fuelle (n = 1 si
 * soplan) y el montón de escoria (n = tandas).
 */
export const OBJ_CARBONERA = 61, OBJ_HORNO_FUNDIR = 62, OBJ_MOLDE = 63, OBJ_FUELLE = 64, OBJ_ESCORIAL = 86;
OBJ_FUERA.push(OBJ_CARBONERA, OBJ_HORNO_FUNDIR, OBJ_MOLDE, OBJ_FUELLE, OBJ_ESCORIAL);

/**
 * Fase 10, tramo 10a: el campo `primeraVez` de los saberes de las eras 3 a 6 ("{n}" = quien lo usa) llena su tira de
 * primera vez sin escribirla en content/vista.ts (que va en el bundle de la pantalla y no debe cargar los saberes); la
 * crónica es la misma frase con el nombre completo.
 */
for (const d of DESCUBRIMIENTOS) {
  const t = d.primeraVez;
  if (!t || PRIMERA_VEZ[d.id]) continue;
  (PRIMERA_VEZ as Record<string, { tira: (a: string) => string; cronica: (a: string) => string }>)[d.id] = {
    tira: (a) => t.replace("{n}", a),
    cronica: (a) => `${aPreterito(t).replace("{n}", a)}.`, // en la crónica, en pasado (Una sola voz)
  };
}
/**
 * Fase 10, tramo 10c (src/core/escrito los pone): la piedra con runas (65; p = quien la talló, n = 0 la primera, o
 * 1 + el muerto de su tumba) y el archivo (66; n = tablillas). Números de `OBJ_EDADES` (edades/api.ts).
 */
OBJ_FUERA.push(65, 66);

/** Fase 10, tramo 10b (src/core/carros los pone): el torno junto a la fosa y la rueda rajada junto a la cochera (OBJ_EDADES 60 y 85). */
export const OBJ_TORNO = 60, OBJ_RUEDA_ROTA = 85;
OBJ_FUERA.push(OBJ_TORNO, OBJ_RUEDA_ROTA);

/**
 * Fase 10, tramo 10g (src/core/gremios los pone; `OBJ_EDADES` 68, 69 y 77): el yunque de la herrería (n = 1 si
 * martillan), el horno bajo (n: 0 frío, 1 ardiendo, 2 boca rota) y la torre del horno que no duerme (n: 0 en obra,
 * 1 fría, 2 encendida, 3 arruinada).
 */
export const OBJ_YUNQUE = 68, OBJ_HORNO_BAJO = 69, OBJ_HORNO_ALTO = 77;
OBJ_FUERA.push(OBJ_YUNQUE, OBJ_HORNO_BAJO, OBJ_HORNO_ALTO);
/** Fase 11, tramo 11a (src/core/vapor los pone): caldera, balancín, horno de coque, torno de cable, gran rueda, boca de vapor y máquina de vapor (OBJ_INDUSTRIA 90 a 96; n = 0 quieta, 1 trabaja, 2 silba o tiembla, 3 rota). */
OBJ_FUERA.push(90, 91, 92, 93, 94, 95, 96);
/** Fase 11, tramo 11g (src/core/sellado los pone): tanque de agua (n = nivel 0..10), tanque de cultivo (n = cultivo, +4 enfermo), planta de aire (0 quieta, 1 trabaja, 2 cansada, 3 parada), puerta sellada (0 verde, 1 roja, 2 abierta), pozo de calor y sol de abajo (OBJ_INDUSTRIA 112 a 117). */
OBJ_FUERA.push(112, 113, 114, 115, 116, 117);
/** Fase 11, tramo 11c (src/core/rayo los pone; `OBJ_INDUSTRIA` 100 a 104): dinamo (n = 1 si da), jarras, caseta, lámpara y ventilador (n = 1 encendidos). */
OBJ_FUERA.push(100, 101, 102, 103, 104);

/**
 * Salas equipadas, parte 1 (2026-12-25, src/core/systems/salas.ts la pone): una pieza de sala (mesa, banco, lámpara;
 * n = tinte × 256 + forma × 8 + grado; p = su autor). Se muda dentro de su sala (`mudarHook`) y la sala la sigue
 * (`movidoHook`). Número alto, como el estante de armas.
 */
export const OBJ_SALA = 46;
OBJ_FUERA.push(OBJ_SALA);
