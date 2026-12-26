/**
 * Fase 7c, tramo 0, "Tratos" (cimiento 22; "Comercio: lo que se da, se cambia y se vende" en docs/diseno.md).
 *
 *  - LA CARTA DE TRATO reemplaza a la oferta fija de los comerciantes (world/index.ts la deja en este módulo con
 *    `WorldModule.trato`). La colonia arma tres propuestas de antemano ("lo que más nos falta", "herramientas y
 *    materiales", "hacer amigos"); el jugador acepta, pide otra o dice "No por ahora". Nunca hay regateo de toques.
 *  - LA VOZ DEL TRATO es quien tenga más Trato social entre los adultos N0 que no están en crisis (empate: el de menor
 *    id, los primeros de la colonia). Su nivel baja lo que piden por encima de parejo y cada trato le enseña.
 *  - EL VALOR se explica en cláusulas (valor.ts) que dicen la verdad: las pruebas las vuelven a calcular.
 *  - RESERVA MÍNIMA: la colonia calcula sola, por categoría, lo que no se toca (comida: 10 días por boca y lo que pide
 *    el invierno; cuero: uno por enano; herramientas: una cada dos y una de repuesto…) y solo aparta lo que sobra. Lo
 *    que el jugador pone en la lista NUNCA no entra en ninguna propuesta.
 *  - CONFIANZA (la `relation` del mundo) y CUENTA DE FAVORES por clan (lo dado menos lo recibido; con confianza alta
 *    la cuenta se acerca a cero cada estación: entre amigos no se lleva la cuenta).
 *  - HARTAZGO: −15 % por lote de la misma categoría dado al mismo clan, piso 25 %; se recupera un lote cada 10 días.
 *  - LA PIEDRA DEL TRATO: la colonia la pone sola (fantasma) cuando se acerca una visita, la levanta cuando llegan y
 *    los forasteros acampan a su lado (la pantalla dibuja la piedra, las tiendas, las mantas y a la gente que llega).
 *    Se mueve o se manda a otro lado con un toque ("Mover", "No aquí").
 *  - COMIDA (cimiento 20, ECON-01): como mucho 2 lotes dados y 1 recibido por propuesta, y lo que entra por año no pasa
 *    de 3 días por boca. Lo que entra y sale queda anotado en `stats`.
 *
 *
 * TRAMO 1 (con la 6g): las herramientas de la repisa y las vasijas entran al trato como PIEZAS (forma, material, grado,
 * desgaste, autor), con su precio por partes (valor.ts: trabajo, material, grado, desgaste, renombre del autor, estilo y
 * lo que aprecia cada clan); lo que traen de afuera entra como pieza ajena con su origen (la tarjeta de la pieza lo
 * dice). Cada clan tiene dos cosas que APRECIA y de 0 a 2 TABÚES (de su cultura y su familia de lengua, fijados en el
 * bloque): un tabú conocido nunca entra en una propuesta; uno desconocido se rompe una vez (se van ofendidos y queda un
 * AGRAVIO). Los agravios (hasta 4 por clan, con causa, año y peso que baja un cuarto por año) suben lo que piden y, si
 * pesan mucho, cierran el trato. Con un clan de otra lengua que nadie habla, el trato es un DEPÓSITO MUDO. Si les
 * debemos mucho, al empezar la estación PIDEN LO SUYO (negarse es un agravio).
 *
 * COSTO: un sistema por día (hartazgo, cuenta, piedra) y las propuestas una vez por visita (unas decenas de cuentas).
 * Azar: ninguno (todo es determinista por el estado). Estado en el bloque "comercio" (JSON), que entra en stateHash;
 * una partida vieja sin bloque empieza sin cuenta ni piedra. Lo que la elaboración (6g) traiga entra por `FuenteBienes`.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile, Mark } from "../map";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type WorldModule, type Visitor, type ClanDef } from "../world";
import { relacionLabel } from "../../content/mundo";
import { elaboracionOf, FL_AJENA, FL_PULIDA } from "../elaboracion";
import { Forma, Grado, NUM_FORMAS, MAT_HUESO, MAT_FIBRA, MAT_ARCILLA, MAT_PIEDRA, GRADOS, MATERIALES, nombrePieza, gradoDe } from "../../content/formas";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { obrasOf } from "../systems/obras";
import { vistaOf } from "../systems/vista";
import { FUEL_TARGET_DAYS, FUEL_TICKS, TOOLS_PER, HEARTH_COST, TOOL_STONE } from "../systems/tuning";
import { FARM_COST } from "../sim";
import {
  Cat,
  CATS,
  NUM_CATS,
  HARTAZGO_DIAS,
  COMIDA_LOTES_DAMOS,
  COMIDA_LOTES_RECIBIMOS,
  COMIDA_AÑO_DIAS,
  RESERVA_COMIDA_DIAS,
  VARIANTES,
  TRATO,
  PIEDRA,
  EFECTO,
  RESERVA_TEXTO,
  TIENE,
  cantidad,
  clausulaTexto,
  pideTexto,
  cuentaTexto,
  caraDe,
  balanzaTexto,
  APRECIAN,
  TABUES,
  APRECIAN_VIEJOS,
  TABUES_VIEJOS,
  TABU_OJO,
  cuantosTabues,
  AGRAVIO_PESO,
  AGRAVIO_CONFIANZA,
  AGRAVIOS_MAX,
  AGRAVIO_OLVIDO,
  AGRAVIO_CIERRA,
  agravioFrase,
  MUDO_TRATOS,
  DEUDA_TOLERA,
  TRATO1,
  MAT_OBSIDIANA,
  MAT_CUARCITA,
  RAREZA,
  rarezaDe,
  MATERIA_LOTE,
  type AgravioK,
  type PideClausula,
  type PiezaTexto,
} from "../../content/comercio";
import {
  lineaDamos,
  lineaRecibimos,
  conSequia,
  lineaPieza,
  lineaPiezaRecibimos,
  pideDe,
  pideMudo,
  meta,
  tiene,
  bienDe,
  bienDeLinea,
  gustoBestia,
  lineaMateria,
  type Linea,
  type PiezaBien,
  type Cultura,
  type AgravioPide,
} from "./valor";

export { type Linea, type PiezaBien } from "./valor";
export const COMERCIO_BLOB = "comercio";
/** 2: tramo 1 (vasijas como categoría, cultura, tabúes sabidos, agravios, depósito mudo, origen de lo ajeno, pedidos). */
const FORMAT = 2;
/** Habilidad Trato social (índice en SKILLS de people/api). */
export const SOCIAL = 6;
const XP_TRATO = 150;
const PERIOD = TICKS_PER_DAY;
const OFFSET = TICKS_PER_DAY - 617;
/** Líneas por lado de la carta. */
const MAX_LINEAS = 4;
/** Lo que ya sobra de largo no se pide (lotes por encima de la reserva). */
const YA_SOBRA_LOTES = 5;
/** Lugares "No aquí" de la piedra que se recuerdan (y a cuántas casillas no se pone). */
const NOAQUI_MAX = 8;
const NOAQUI_R = 2;

// ------------------------------------------------------------------ lo que hay para dar (la interfaz de la 6g)

/** Lo que hay de una categoría, cuánto no se toca y por qué. */
export interface Existencia {
  cat: Cat;
  tiene: number;
  reserva: number;
  porque: string;
}

/**
 * De dónde salen y adónde van los bienes. El tramo 0 lo arma con el almacén de hoy (comida, piedra, mineral, cuero,
 * hueso, leña y herramientas de piedra); la elaboración (6g) pondrá aquí sus pilas con material, calidad y autor.
 */
export interface FuenteBienes {
  existencias(): Existencia[];
  sacar(cat: Cat, n: number): boolean;
  poner(cat: Cat, n: number): void;
  /**
   * Tramo 1: las piezas que se pueden dar de esa categoría (null: la categoría va por lotes). `cuantas[i]` es cuántas
   * iguales hay de `pz[i]` y `max[grupo[i]]` cuántas se pueden dar como mucho de su grupo (la forma, o todas las vasijas).
   */
  piezas?(cat: Cat): PiezasDe | null;
  sacarPieza?(pz: PiezaBien): boolean;
  /** Pone `n` piezas iguales de afuera (se hacen ajenas en la repisa o en la pila). */
  ponerPiezas?(pz: PiezaBien, n: number): boolean;
  /**
   * Fase 8e, tramo C5b: la materia de criatura que se puede dar (índice de MATERIALES y unidades sobre lo que guardan
   * los oficios). Vacío sin las criaturas.
   */
  materia?(): { mt: number; n: number }[];
  sacarMateria?(mt: number, n: number): boolean;
  /** Fase 8e, tramo C5e: devuelve materia de criatura (la que la caravana trae de vuelta sin darla). */
  ponerMateria?(mt: number, n: number): void;
}

export interface PiezasDe {
  pz: PiezaBien[];
  cuantas: number[];
  grupo: number[];
  max: number[];
}

/** El almacén de hoy como fuente de bienes. */
/**
 * La materia de criatura que se da (rareza con `daSe`), en orden de material, con su id y lo que se guarda: es dato
 * fijo, así que se arma una vez y `materia()` no recorre todos los materiales en cada consulta.
 */
let materiaDaSe: { mt: number; id: string; guarda: number }[] | null = null;
function materiaQueSeDa(): { mt: number; id: string; guarda: number }[] {
  if (materiaDaSe) return materiaDaSe;
  const out: { mt: number; id: string; guarda: number }[] = [];
  for (let mt = 0; mt < MATERIALES.length; mt++) {
    const r = rarezaDe(mt);
    if (r && r.daSe) out.push({ mt, id: MATERIALES[mt].id, guarda: r.guarda });
  }
  return (materiaDaSe = out);
}

export class AlmacenHoy implements FuenteBienes {
  constructor(
    private readonly sim: Sim,
    private readonly invierno: () => number,
  ) {}

  existencias(): Existencia[] {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const bocas = Math.max(1, sim.agents.alive);
    const hogueras = sa?.hearthPos.length ?? 0;
    const winter = Math.max(0, Math.floor(this.invierno()));
    const extra = { bocas, invierno: winter, hogueras };
    const res = (cat: Cat, n: number) => ({ reserva: n, porque: RESERVA_TEXTO[cat](n, extra) });
    // Fase 6g: las herramientas son piezas (src/core/elaboracion); la reserva es la de la repisa.
    const hh = stoneAgeSystemOf(sim)?.herr ?? null;
    const enUso = hh ? hh.enUso() : sa ? sa.toolsInUse(sim) : 0;
    const herr = hh ? hh.reserva() : Math.ceil(bocas / TOOLS_PER) + 1;
    const el = elaboracionOf(sim);
    const piso = el ? el.pielPiso() : 0;
    const out: Existencia[] = [
      { cat: Cat.Comida, tiene: Math.floor(sim.stock.food), ...res(Cat.Comida, bocas * RESERVA_COMIDA_DIAS + winter) },
      { cat: Cat.Piedra, tiene: Math.floor(sim.stock.stone), ...res(Cat.Piedra, FARM_COST + HEARTH_COST + 2 * TOOL_STONE) },
      { cat: Cat.Mena, tiene: Math.floor(sim.stock.ore), ...res(Cat.Mena, 3) },
    ];
    if (sa) {
      out.push(
        // Las pieles que la elaboración guarda para los mayores donde hiela (`pielPiso`) no son excedente: van sobre la reserva.
        { cat: Cat.Cuero, tiene: sa.hide, reserva: bocas + piso, porque: RESERVA_TEXTO[Cat.Cuero](bocas + piso, { ...extra, mayores: piso }) },
        { cat: Cat.Hueso, tiene: sa.bone, ...res(Cat.Hueso, 2) },
        { cat: Cat.Combustible, tiene: sa.fuel, ...res(Cat.Combustible, 2 * hogueras * FUEL_TARGET_DAYS * Math.ceil(TICKS_PER_DAY / FUEL_TICKS)) },
        // Las que están en uso cuentan para la reserva: se guardan las que faltan para llegar.
        el
          ? this.herramientasPiezas(el)
          : { cat: Cat.Herramienta, tiene: hh ? hh.guardadas() : sa.tools, ...res(Cat.Herramienta, Math.max(0, herr - enUso)) },
      );
      if (el) {
        // Tramo 1: las vasijas (pilas por grado); la reserva es lo que pide la despensa.
        const v = el.vasijasTotal();
        const r = Math.min(v, el.vasijasPide(true));
        out.push({ cat: Cat.Vasija, tiene: v, reserva: r, porque: RESERVA_TEXTO[Cat.Vasija](el.vasijasPide(true), extra) });
      }
    }
    return out;
  }

  /**
   * Tramo 1: las herramientas como piezas. Se pueden dar las de la repisa de cada forma que pasen la reserva de esa
   * forma (contando las que están en uso), nunca una obra ni una por romperse.
   */
  private herramientasPiezas(el: NonNullable<ReturnType<typeof elaboracionOf>>): Existencia {
    const p = this.piezas(Cat.Herramienta)!;
    let libres = 0;
    for (let f = 0; f < NUM_FORMAS; f++) {
      let enRepisa = 0;
      for (let i = 0; i < p.pz.length; i++) if (p.grupo[i] === f) enRepisa++;
      libres += Math.min(enRepisa, p.max[f]);
    }
    const tiene = el.herramientasGuardadas();
    const reserva = tiene - libres;
    return { cat: Cat.Herramienta, tiene, reserva, porque: `una por cada uno que la usa en su oficio y una de repuesto, de cada forma: ${reserva} en la repisa` };
  }

  piezas(cat: Cat): PiezasDe | null {
    const el = elaboracionOf(this.sim);
    if (!el) return null;
    if (cat === Cat.Herramienta) {
      const total = el.cuenta(new Int32Array(NUM_FORMAS));
      const res = el.reserva(new Int32Array(NUM_FORMAS));
      const max = new Array<number>(NUM_FORMAS).fill(0);
      for (let f = 0; f < Forma.Vasija; f++) max[f] = Math.max(0, total[f] - res[f]);
      const out: PiezasDe = { pz: [], cuantas: [], grupo: [], max };
      for (let k = 0; k < el.n; k++) {
        if (el.flags[k] & 128 /* libre */ || el.holder[k] >= 0) continue;
        const f = el.forma[k];
        if (f >= Forma.Vasija || el.grado[k] >= Grado.Obra || el.tramo(k) >= 3) continue;
        out.pz.push(piezaDe(el, k));
        out.cuantas.push(1);
        out.grupo.push(f);
      }
      return out;
    }
    if (cat === Cat.Vasija) {
      const libres = Math.max(0, el.vasijasTotal() - el.vasijasPide(true));
      const out: PiezasDe = { pz: [], cuantas: [], grupo: [], max: [libres] };
      for (let g = 0; g < Grado.Obra; g++) {
        if (!(el.vasijas[g] > 0)) continue;
        const lote = el.lotes[g];
        // El lote guarda puntos, autor, tick y material de la última de ese grado (elaboracion/index.ts).
        const L = lote.length;
        const autor = L >= 3 ? lote[L - 3] : -1;
        const mat = L >= 1 ? lote[L - 1] : MAT_ARCILLA;
        out.pz.push({ cat: Cat.Vasija, f: Forma.Vasija, m: mat, g, w: 0, a: autor, t: g, p: 0, aj: 0 });
        out.cuantas.push(el.vasijas[g]);
        out.grupo.push(0);
      }
      return out;
    }
    return null;
  }

  sacarPieza(pz: PiezaBien): boolean {
    const el = elaboracionOf(this.sim);
    if (!el) return false;
    if (pz.cat === Cat.Vasija) return el.sacarVasija(pz.g);
    for (let k = 0; k < el.n; k++) {
      if (el.flags[k] & 128 || el.holder[k] >= 0) continue;
      if (mismaPieza(el, k, pz)) return el.sacarPieza(k);
    }
    return false;
  }

  ponerPiezas(pz: PiezaBien, n: number): boolean {
    const el = elaboracionOf(this.sim);
    if (!el) return false;
    if (pz.cat === Cat.Vasija) el.ponerVasijas(pz.g, n);
    else for (let j = 0; j < n; j++) el.ponerAjena(pz.f, pz.m, pz.g);
    return true;
  }

  /** C5b (lo pone criaturas/piezas.ts): la materia de criatura de la crianza, por id. Nulo sin las criaturas. */
  materiaCriatura: { hay(id: string): number; tomar(id: string, n: number): number; poner?(id: string, n: number): void } | null = null;

  materia(): { mt: number; n: number }[] {
    const mc = this.materiaCriatura;
    if (!mc) return [];
    const out: { mt: number; n: number }[] = [];
    const ds = materiaQueSeDa();
    for (let j = 0; j < ds.length; j++) {
      const d = ds[j];
      const n = mc.hay(d.id) - d.guarda;
      if (n > 0) out.push({ mt: d.mt, n });
    }
    return out;
  }

  sacarMateria(mt: number, n: number): boolean {
    const mc = this.materiaCriatura;
    const id = MATERIALES[mt]?.id;
    if (!mc || !id || mc.hay(id) < n) return false;
    return mc.tomar(id, n) === n;
  }

  /** C5e: lo que vuelve en la caravana sin darse (devuelto por un tabú, o que no llegó a darse). */
  ponerMateria(mt: number, n: number): void {
    const id = MATERIALES[mt]?.id;
    if (id && n > 0) this.materiaCriatura?.poner?.(id, n);
  }

  sacar(cat: Cat, n: number): boolean {
    const st = this.sim.stock;
    const sa = stoneAgeOf(this.sim);
    const take = (have: number) => have >= n;
    switch (cat) {
      case Cat.Comida:
        if (!take(st.food)) return false;
        st.food -= n;
        return true;
      case Cat.Piedra:
        if (!take(st.stone)) return false;
        st.stone -= n;
        return true;
      case Cat.Mena:
        if (!take(st.ore)) return false;
        st.ore -= n;
        return true;
    }
    if (!sa) return false;
    const hh = stoneAgeSystemOf(this.sim)?.herr;
    if (cat === Cat.Herramienta && hh) return hh.sacar(n);
    const k = cat === Cat.Cuero ? "hide" : cat === Cat.Hueso ? "bone" : cat === Cat.Combustible ? "fuel" : "tools";
    if (sa[k] < n) return false;
    sa[k] -= n;
    return true;
  }

  poner(cat: Cat, n: number): void {
    const st = this.sim.stock;
    if (cat === Cat.Comida) st.food += n;
    else if (cat === Cat.Piedra) st.stone += n;
    else if (cat === Cat.Mena) st.ore += n;
    else {
      const sa = stoneAgeOf(this.sim);
      if (!sa) return;
      const hh = stoneAgeSystemOf(this.sim)?.herr;
      if (cat === Cat.Herramienta && hh) return hh.poner(n);
      const k = cat === Cat.Cuero ? "hide" : cat === Cat.Hueso ? "bone" : cat === Cat.Combustible ? "fuel" : "tools";
      sa[k] += n;
    }
  }
}

/** La pieza `k` de la elaboración como la mira el comercio. */
function piezaDe(el: NonNullable<ReturnType<typeof elaboracionOf>>, k: number): PiezaBien {
  return {
    cat: Cat.Herramienta,
    f: el.forma[k],
    m: el.mat[k],
    g: el.grado[k],
    w: el.tramo(k),
    a: el.autor[k],
    t: el.tick[k],
    p: el.flags[k] & FL_PULIDA ? 1 : 0,
    aj: el.flags[k] & FL_AJENA ? 1 : 0,
  };
}

/** ¿La pieza `k` es la de la línea? (firma: día, forma, material, grado, autor, desgaste, pulida y de afuera). */
export function mismaPieza(el: NonNullable<ReturnType<typeof elaboracionOf>>, k: number, z: PiezaBien): boolean {
  return (
    el.tick[k] === z.t &&
    el.forma[k] === z.f &&
    el.mat[k] === z.m &&
    el.grado[k] === z.g &&
    el.autor[k] === z.a &&
    el.tramo(k) === z.w &&
    (el.flags[k] & FL_PULIDA ? 1 : 0) === z.p &&
    (el.flags[k] & FL_AJENA ? 1 : 0) === z.aj
  );
}

/** Mezcla de enteros (fmix32 de murmur): la cultura de cada clan sale fija de la semilla del mundo. */
function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Un agravio vivo: causa, día, peso (baja un cuarto por año) y el detalle (la frase del tabú). */
export interface Agravio {
  k: AgravioK;
  t: number;
  p: number;
  x: string;
}

/** Lo ajeno que entró en un trato: firma de la pieza (día, forma, material), clan, año (desde 1) y si ya se usó. */
interface Ajena {
  t: number;
  f: number;
  m: number;
  c: number;
  y: number;
  u: number;
}

/** Un clan pide lo que se le debe: la carta y lo que se le daría. */
interface Pedido {
  card: number;
  c: number;
  damos: Linea[];
  D: number;
}

// ------------------------------------------------------------------ propuestas

export interface Propuesta {
  /** Variante (índice en VARIANTES). */
  t: number;
  damos: Linea[];
  recibimos: Linea[];
  /** Lo que vale lo que damos y lo que recibimos, para el clan. */
  D: number;
  R: number;
  pide: PideClausula[];
}

/** Un trato abierto (una carta). */
interface Trato {
  card: number;
  /** Clan y llegada de la visita. */
  c: number;
  a: number;
  /** Propuesta a la vista. */
  k: number;
  voz: number;
  nivel: number;
  props: (Propuesta | null)[];
  /** Tramo 1: depósito mudo (1) y lo que la voz o un migrante notó de sus tabúes. */
  mu?: number;
  av?: string;
}

export interface Stats {
  /** Año (desde 0) de las cuentas anuales. */
  año: number;
  comidaInAño: number;
  comidaOutAño: number;
  comidaIn: number;
  comidaOut: number;
  tratos: number;
  /** Lotes dados por categoría en toda la partida. */
  dados: number[];
  /** Tramo 1: ya se contó la primera vez que alguien usó algo de afuera. */
  ajenaUsada?: number;
}

export interface Piedra {
  pos: number;
  /** 0 fantasma (la ponen cuando llegue la visita), 1 levantada. */
  estado: number;
  t: number;
  word: string;
  gloss: string;
}

/** Voz del trato: persona, agente y nivel de Trato social. */
export interface Voz {
  person: number;
  agent: number;
  nivel: number;
}

export class Comercio {
  readonly fav: Int32Array;
  /** Lotes dados por clan y categoría que todavía cansan (hartazgo). */
  readonly hz: Uint8Array;
  /** Clanes que ya recibieron el regalo de bienvenida. */
  readonly reg: Uint8Array;
  /** Categorías en la lista Nunca (bits). */
  nunca = 0;
  piedra: Piedra | null = null;
  noaqui: number[] = [];
  tratos: Trato[] = [];
  /** Cargas que le quedan a cada visita ("clan:llegada" → lotes). */
  cargas = new Map<string, number>();
  /** Ya salió la primera carta de trato (la de "cómo leer la barra"). */
  primera = false;
  stats: Stats = { año: 0, comidaInAño: 0, comidaOutAño: 0, comidaIn: 0, comidaOut: 0, tratos: 0, dados: new Array(NUM_CATS).fill(0) };
  /** Sube cuando cambia algo que la pantalla muestra. */
  version = 0;
  /** Tramo 1: por clan, lo que aprecian (2) y sus tabúes (2), índices en APRECIAN y TABUES o −1. */
  readonly cul: Int8Array;
  /** Tabúes que la colonia ya sabe (bits por casilla de `cul`). */
  readonly tab: Uint8Array;
  /** Tratos mudos hechos con cada clan. */
  readonly mudos: Uint8Array;
  agr: Agravio[][];
  ajenas: Ajena[] = [];
  pedidos: Pedido[] = [];
  /**
   * Tramo 2 (comercio/caravana.ts): de quién es la palabra de lo que se le debe a un clan (la deuda que se hereda). Dice
   * algo más en la cuenta de la ficha del clan y en la carta "piden lo suyo" ("" si nada).
   */
  deudaHook: { cuenta(c: number): string; pide(c: number): string } | null = null;

  constructor(
    readonly sim: Sim,
    readonly world: WorldModule,
    readonly fuente: FuenteBienes,
  ) {
    const n = world.world.clans.length;
    this.fav = new Int32Array(n);
    this.hz = new Uint8Array(n * NUM_CATS);
    this.reg = new Uint8Array(n);
    this.cul = new Int8Array(n * 4).fill(-1);
    this.tab = new Uint8Array(n);
    this.mudos = new Uint8Array(n);
    this.agr = Array.from({ length: n }, () => []);
    this.generarCultura();
  }

  // --- tramo 1: cultura, tabúes, agravios, lengua

  /**
   * Lo que cada clan aprecia y sus tabúes, de sus valores y una suerte fija: los tabúes llevan la de su familia de
   * lengua (los de una misma lengua suelen compartirlos), lo que aprecian la del clan. Se guarda en el bloque, así que
   * cambiar las tablas no cambia las partidas viejas.
   */
  private generarCultura(): void {
    const w = this.world.world;
    for (const cl of w.clans) {
      const hc = mix((w.seed ^ Math.imul(cl.id + 1, 0x9e3779b1)) >>> 0);
      const hf = mix((w.seed ^ Math.imul(cl.lang + 1, 0x27d4eb2f) ^ 0x7c1) >>> 0);
      const tabs = TABUES.slice(0, TABUES_VIEJOS).map((t, i) => ({ i, p: t.peso(cl.values), w: t.peso(cl.values) * 4 + ((hf >>> (i * 5)) & 31) }))
        .filter((x) => x.p > 0)
        .sort((a, b) => b.w - a.w || a.i - b.i)
        .slice(0, cuantosTabues(cl.values, hc));
      const ids = new Set(tabs.map((x) => TABUES[x.i].id));
      const aps = APRECIAN.slice(0, APRECIAN_VIEJOS).map((t, i) => ({ i, p: t.peso(cl.values), w: t.peso(cl.values) * 4 + ((hc >>> (i * 4)) & 15) }))
        .filter((x) => x.p > 0 && !ids.has(APRECIAN[x.i].id))
        .sort((a, b) => b.w - a.w || a.i - b.i)
        .slice(0, 2);
      aps.forEach((x, j) => (this.cul[cl.id * 4 + j] = x.i));
      tabs.forEach((x, j) => (this.cul[cl.id * 4 + 2 + j] = x.i));
    }
  }

  cultura(c: number): Cultura {
    const a = this.cul.subarray(c * 4, c * 4 + 4);
    return { aprecian: [a[0], a[1]].filter((x) => x >= 0), tabues: [a[2], a[3]].filter((x) => x >= 0) };
  }

  /**
   * Fase 8e, tramo C5b: lo que el clan aprecia de las bestias y su tabú de bestias (la tercera casilla). Sale de sus
   * valores y una suerte fija; no se guarda. Solo pesa con materia de criatura en el trato.
   */
  bestia(c: number): { aprecia: number; tabu: number } {
    const w = this.world.world;
    const cl = w.clans[c];
    if (!cl) return { aprecia: -1, tabu: -1 };
    return gustoBestia(cl.values, mix((w.seed ^ Math.imul(cl.id + 1, 0x85ebca6b) ^ 0xb35) >>> 0));
  }

  /** ¿La colonia tiene materia de criatura que dar? (sin ella, la tercera casilla de tabúes ni se mira). */
  private hayBestia(): boolean {
    return (this.fuente.materia?.().length ?? 0) > 0;
  }

  /** Índice del tabú de la casilla `j` (0 o 1; 2 el de las bestias, C5b) del clan, o −1. */
  tabuDe(c: number, j: number): number {
    if (j === 2) return this.bestia(c).tabu;
    return this.cul[c * 4 + 2 + j];
  }

  /** ¿El bien toca un tabú que la colonia ya sabe? (entonces nunca entra en una propuesta). */
  tabuConocido(c: number, cat: Cat, pz?: PiezaBien, mt?: number): boolean {
    const b = bienDe(cat, pz, mt);
    for (let j = 0; j < 3; j++) {
      const t = this.tabuDe(c, j);
      if (t >= 0 && this.tab[c] & (1 << j) && TABUES[t].toca(b)) return true;
    }
    return false;
  }

  /** La casilla del primer tabú no sabido que toca algo de lo que damos, o −1. */
  tabuRoto(c: number, damos: readonly Linea[]): number {
    for (let j = 0; j < 3; j++) {
      const t = this.tabuDe(c, j);
      if (t < 0 || this.tab[c] & (1 << j)) continue;
      if (damos.some((l) => TABUES[t].toca(bienDeLinea(l)))) return j;
    }
    return -1;
  }

  /** Alguien de la colonia que vino de ese clan (lleva su apellido: habla su lengua y sabe sus costumbres), o −1. */
  deEseClan(c: number): number {
    const a = this.sim.agents;
    const name = this.world.world.clans[c]?.name;
    if (!name) return -1;
    for (let i = 0; i < a.count; i++) {
      if (a.activity[i] === Activity.Dead || a.tier[i] !== Tier.Detailed) continue;
      const p = a.nameId[i];
      const full = this.sim.names[p] ?? "";
      if (full.endsWith(` ${name}`)) return p;
    }
    return -1;
  }

  /** Depósito mudo: otra familia de lengua, nadie que la hable y todavía pocos tratos en silencio. */
  esMudo(c: number): boolean {
    const clan = this.world.world.clans[c];
    return !!clan && clan.lang !== 0 && this.mudos[c] < MUDO_TRATOS && this.deEseClan(c) < 0;
  }

  /** Los agravios vivos de un clan como pesan en lo que piden (null sin agravios). */
  agravioPide(c: number): AgravioPide | null {
    const l = this.agr[c];
    if (!l?.length) return null;
    let p = 0;
    let top = l[0];
    for (const a of l) {
      p += a.p;
      if (a.p > top.p) top = a;
    }
    return { p, n: l.length, x: agravioFrase(top.k, top.x), y: Math.floor(top.t / TICKS_PER_YEAR) + 1 };
  }

  /** Suma un agravio (como mucho 4: se olvida el más liviano), baja la confianza y lo anota en la crónica. */
  /** D6 (caos/sorpresas.ts): una pieza nuestra salió en un trato hacia el clan `c` (para que pueda volver). Null: nadie la recuerda. */
  piezaDadaHook: ((c: number, pz: PiezaBien) => void) | null = null;
  /** Sequías, parte 3: ¿el clan está seco? (la comida la cambia cara). Sin guardar; lo pone `enlazarSequia`. */
  secoHook: ((c: number) => boolean) | null = null;

  /** Sequías, parte 3: la línea de comida con la cláusula de la sequía si el clan está seco (si no, igual). */
  comidaSeca(c: number, l: Linea, damos: boolean): Linea {
    return l.cat === Cat.Comida && !l.pz && this.secoHook?.(c) ? conSequia(l, damos) : l;
  }

  agraviar(c: number, k: AgravioK, x = ""): void {
    const l = this.agr[c];
    l.push({ k, t: this.sim.tick, p: AGRAVIO_PESO[k], x });
    if (l.length > AGRAVIOS_MAX) {
      let low = 0;
      for (let i = 1; i < l.length; i++) if (l[i].p < l[low].p) low = i;
      l.splice(low, 1);
    }
    this.world.relate(c, AGRAVIO_CONFIANZA[k]);
    const clan = this.world.world.clans[c].name;
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "trato:agravio", x: TRATO1.cronicaAgravio(clan, agravioFrase(k, x)) });
    this.version++;
  }

  /** Lo que vale de renombre el autor: los hechos de la crónica (importancia 2 o más) que lo nombran. */
  fama(person: number): number {
    if (person < 0) return 0;
    return this.sim.cronica?.count({ person, minImportance: 2 }) ?? 0;
  }

  /** Lo que nos trae un clan de una categoría de piezas: de su tierra y su mano (null si va por lotes). */
  piezaDeAfuera(c: number, cat: Cat): PiezaBien | null {
    const el = elaboracionOf(this.sim);
    if (!el || (cat !== Cat.Herramienta && cat !== Cat.Vasija)) return null;
    const clan = this.world.world.clans[c];
    const art = clan.values[7] ?? 0;
    const g = art >= 15 ? Grado.Bueno : art <= -15 ? Grado.Tosco : Grado.Comun;
    if (cat === Cat.Vasija) return { cat, f: Forma.Vasija, m: MAT_ARCILLA, g, w: 0, a: -1, t: -1, p: 0, aj: 1 };
    // La forma que más le falta a la colonia (la piedra de su tierra; el arpón es de hueso y el cesto de fibra).
    const r = el.reserva(new Int32Array(NUM_FORMAS));
    const n = el.cuenta(new Int32Array(NUM_FORMAS));
    let f: number = Forma.Pico;
    let falta = 0;
    for (let q = 0; q < Forma.Vasija; q++) if (r[q] - n[q] > falta) (f = q), (falta = r[q] - n[q]);
    const b = this.bioma(c);
    const m = f === Forma.Arpon ? MAT_HUESO : f === Forma.Cesto ? MAT_FIBRA : b === 5 /* montaña */ ? MAT_CUARCITA : b === 3 /* desierto */ ? MAT_OBSIDIANA : MAT_PIEDRA;
    return { cat, f, m, g, w: 0, a: -1, t: -1, p: 0, aj: 1 };
  }

  /** Tramo 2: la estación de hoy (0 primavera … 3 invierno), para el precio de la estación. */
  estacion(): number {
    return Math.floor((this.sim.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
  }

  // --- quién habla

  /** Quien más sabe tratar entre los adultos N0 que no están en crisis; null si no hay nadie. */
  voz(): Voz | null {
    const sim = this.sim;
    const a = sim.agents;
    const pp = sim.people;
    let best: Voz | null = null;
    for (let i = 0; i < a.count; i++) {
      if (a.tier[i] !== Tier.Detailed || a.activity[i] === Activity.Dead) continue;
      const p = a.nameId[i];
      if (pp?.lifeStage && pp.lifeStage(p) !== 1) continue;
      if (pp?.inBreak(p)) continue;
      const nivel = pp ? pp.skillLevel(p, SOCIAL) : 0;
      if (!best || nivel > best.nivel || (nivel === best.nivel && p < best.person)) best = { person: p, agent: i, nivel };
    }
    return best;
  }

  nombre(person: number): string {
    return (this.sim.names[person] ?? "Alguien").split(" ")[0];
  }

  // --- lo que hay

  bioma(c: number): number {
    const w = this.world.world;
    const cl = w.clans[c];
    return w.biome[cl.y * w.w + cl.x];
  }

  /** Lotes apartados para tratar por categoría (lo que sobra sobre la reserva; 0 si está en Nunca). */
  apartado(e: Existencia): number {
    if (this.nunca & (1 << e.cat)) return 0;
    return Math.max(0, Math.floor((e.tiene - e.reserva) / CATS[e.cat].lote));
  }

  /** Cuánta comida puede entrar todavía este año por tratos (cimiento 20). */
  comidaQuePuedeEntrar(): number {
    this.rodarAño();
    const tope = Math.max(1, this.sim.agents.alive) * COMIDA_AÑO_DIAS;
    return Math.max(0, tope - this.stats.comidaInAño);
  }

  private rodarAño(): void {
    const y = Math.floor(this.sim.tick / TICKS_PER_YEAR);
    if (y !== this.stats.año) {
      this.stats.año = y;
      this.stats.comidaInAño = 0;
      this.stats.comidaOutAño = 0;
    }
  }

  // --- armar propuestas

  /**
   * Las tres propuestas para el clan `c` con `cargas` lotes que traen (null donde no se puede armar nada). En el
   * depósito mudo, una sola (no hay "Otra propuesta": nadie la puede pedir).
   */
  armar(c: number, cargas: number, voz: Voz, mudo = false): (Propuesta | null)[] {
    const ex = this.fuente.existencias();
    if (mudo) return [this.armarUna(c, cargas, voz, 0, ex, true), null, null];
    return VARIANTES.map((_, t) => this.armarUna(c, cargas, voz, t, ex));
  }

  armarUna(c: number, cargas: number, voz: Voz, t: number, ex: Existencia[], mudo = false): Propuesta | null {
    const clan = this.world.world.clans[c];
    const bioma = this.bioma(c);
    const dias = this.world.distance(clan);
    const de = (cat: Cat) => ex.find((e) => e.cat === cat);
    // Lo que traen: lo que su tierra da, por lo que más nos falta (o lo que pide la variante).
    const falta = (cat: Cat) => {
      const e = de(cat);
      return e ? Math.max(0, Math.ceil((e.reserva - e.tiene) / CATS[cat].lote)) : 0;
    };
    const yaSobra = (cat: Cat) => {
      const e = de(cat);
      return !e || e.tiene >= e.reserva + YA_SOBRA_LOTES * CATS[cat].lote;
    };
    const season = Math.floor((this.sim.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
    const crowd = Math.floor((this.world.total(c) * 100) / Math.max(1, this.world.capacidad(c)));
    const comidaOk = (season === 1 || season === 2 || crowd < 70) && this.comidaQuePuedeEntrar() >= CATS[Cat.Comida].lote;
    const PREF0 = [Cat.Herramienta, Cat.Cuero, Cat.Mena, Cat.Comida, Cat.Hueso, Cat.Vasija, Cat.Combustible, Cat.Piedra];
    const PREF1 = [Cat.Herramienta, Cat.Piedra, Cat.Mena, Cat.Cuero, Cat.Hueso, Cat.Vasija, Cat.Combustible];
    const pref = t === 1 ? PREF1 : PREF0;
    const suyas = pref
      .filter((cat) => tiene(bioma, cat) && !yaSobra(cat) && (cat !== Cat.Comida || comidaOk))
      .sort((x, y) => (t === 1 ? 0 : falta(y) - falta(x)) || pref.indexOf(x) - pref.indexOf(y));
    if (!suyas.length) return null;
    let lotes = Math.min(MAX_LINEAS, cargas);
    if (t === 2) lotes = Math.max(1, lotes - 1);
    // Reparto de las cargas: una por categoría y el resto a la primera (la comida, una sola).
    const recv = new Map<Cat, number>();
    for (const cat of suyas) if (recv.size < lotes) recv.set(cat, 1);
    let usadas = recv.size;
    for (const cat of suyas) {
      while (usadas < lotes && (cat !== Cat.Comida || (recv.get(cat) ?? 0) < COMIDA_LOTES_RECIBIMOS)) {
        recv.set(cat, (recv.get(cat) ?? 0) + 1);
        usadas++;
      }
    }
    const orden = suyas.filter((cat) => recv.has(cat));
    // Tramo 1: las herramientas y vasijas que traen son piezas de su tierra y su mano.
    const piezasR = new Map<Cat, PiezaBien>();
    for (const cat of orden) {
      const pz = this.piezaDeAfuera(c, cat);
      if (pz) piezasR.set(cat, pz);
    }
    // Lo que piden (en el depósito mudo no se sabe: se deja lo parejo y un poco más).
    const pide = mudo ? pideMudo() : pideDe(this.world.relation[c], this.fav[c], voz.nivel, t === 2, this.agravioPide(c));
    const objetivo = meta(pide);
    for (;;) {
      const recibimos: Linea[] = orden
        .filter((cat) => (recv.get(cat) ?? 0) > 0)
        .map((cat) => {
          const n = (recv.get(cat) ?? 0) * CATS[cat].lote;
          const pz = piezasR.get(cat);
          return pz ? lineaPiezaRecibimos(pz, n, dias) : this.comidaSeca(c, lineaRecibimos(cat, n, dias, season), false);
        });
      if (!recibimos.length) return null;
      const R = recibimos.reduce((s, l) => s + l.v, 0);
      const quiere = Math.ceil((R * objetivo) / 100);
      const { damos, D } = this.damosPara(c, quiere, ex, (cat) => recv.has(cat));
      if (D >= quiere) return { t, damos, recibimos, D, R, pide };
      // No alcanza: reciben una carga menos (de la última categoría) y se vuelve a probar.
      const last = [...orden].reverse().find((cat) => (recv.get(cat) ?? 0) > 0);
      if (last === undefined) return null;
      recv.set(last, recv.get(last)! - 1);
    }
  }

  /**
   * Lo que damos para llegar a `quiere` (para el clan): de lo apartado, de a una línea, la más chica que alcanza o si no
   * la que más vale; nunca lo de la lista Nunca ni lo que toca un tabú que ya sabemos. Las herramientas y las vasijas
   * son piezas, con su valor por partes (tramo 1).
   */
  damosPara(c: number, quiere: number, ex: Existencia[], excluir: (cat: Cat) => boolean, conMateria = true): { damos: Linea[]; D: number } {
    const clan = this.world.world.clans[c];
    const bioma = this.bioma(c);
    const cul = this.cultura(c);
    const libres = new Map<Cat, number>();
    const piezas: { cat: Cat; pd: PiezasDe }[] = [];
    for (const e of ex) {
      if (excluir(e.cat) || this.nunca & (1 << e.cat)) continue;
      const pd = this.fuente.piezas?.(e.cat) ?? null;
      if (pd) {
        piezas.push({ cat: e.cat, pd });
        continue;
      }
      if (this.tabuConocido(c, e.cat)) continue;
      let n = this.apartado(e);
      if (e.cat === Cat.Comida) n = Math.min(n, COMIDA_LOTES_DAMOS);
      if (n > 0) libres.set(e.cat, n);
    }
    const fama = new Map<number, number>();
    const famaDe = (a: number) => {
      let f = fama.get(a);
      if (f === undefined) fama.set(a, (f = this.fama(a)));
      return f;
    };
    const est = this.estacion();
    // C5b: la materia de criatura que sobra de lo que guardan los oficios, de a una línea (respeta Nunca y los tabúes sabidos).
    const materia = (conMateria ? (this.fuente.materia?.() ?? []) : []).filter((x) => {
      const cat = RAREZA[MATERIALES[x.mt].id].cat;
      return !excluir(cat) && !(this.nunca & (1 << cat)) && !this.tabuConocido(c, cat, undefined, x.mt);
    });
    const usoMt = new Map<number, number>();
    const bB = this.bestia(c);
    const culB: Cultura = { aprecian: bB.aprecia >= 0 ? [bB.aprecia] : [], tabues: [] };
    const usoPz = piezas.map((q) => new Array<number>(q.pd.pz.length).fill(0));
    const usoGr = piezas.map((q) => new Array<number>(q.pd.max.length).fill(0));
    const damos: Linea[] = [];
    const usados = new Map<Cat, number>();
    let D = 0;
    while (D < quiere && damos.length < MAX_LINEAS) {
      let mejor: { l: Linea; o: number; q: number; i: number } | null = null;
      let alcanza: { l: Linea; o: number; q: number; i: number } | null = null;
      const mira = (l: Linea, o: number, q: number, i: number) => {
        if (!mejor || l.v > mejor.l.v || (l.v === mejor.l.v && o < mejor.o)) mejor = { l, o, q, i };
        if (D + l.v >= quiere && (!alcanza || l.v < alcanza.l.v || (l.v === alcanza.l.v && o < alcanza.o))) alcanza = { l, o, q, i };
      };
      for (const [cat, n] of libres) {
        const u = usados.get(cat) ?? 0;
        if (u >= n) continue;
        mira(this.comidaSeca(c, lineaDamos(cat, CATS[cat].lote, bioma, clan.values, this.hz[c * NUM_CATS + cat], u, cul, est), true), cat * 1000, -1, -1);
      }
      piezas.forEach(({ cat, pd }, q) => {
        const u = usados.get(cat) ?? 0;
        for (let i = 0; i < pd.pz.length; i++) {
          if (usoPz[q][i] >= pd.cuantas[i] || usoGr[q][pd.grupo[i]] >= pd.max[pd.grupo[i]]) continue;
          const pz = pd.pz[i];
          if (this.tabuConocido(c, cat, pz)) continue;
          mira(lineaPieza(pz, clan, bioma, cul, famaDe(pz.a), this.hz[c * NUM_CATS + cat], u), cat * 1000 + i + 1, q, i);
        }
      });
      for (const x of materia) {
        if ((usoMt.get(x.mt) ?? 0) + MATERIA_LOTE > x.n) continue;
        const cat = RAREZA[MATERIALES[x.mt].id].cat;
        mira(lineaMateria(x.mt, cat, clan.values, this.hz[c * NUM_CATS + cat], usados.get(cat) ?? 0, culB), 9000 + x.mt, -2, x.mt);
      }
      const pick = (alcanza ?? mejor) as { l: Linea; o: number; q: number; i: number } | null;
      if (!pick) break;
      damos.push(pick.l);
      usados.set(pick.l.cat, (usados.get(pick.l.cat) ?? 0) + 1);
      if (pick.q === -2) usoMt.set(pick.i, (usoMt.get(pick.i) ?? 0) + pick.l.n);
      if (pick.q >= 0) {
        usoPz[pick.q][pick.i]++;
        usoGr[pick.q][piezas[pick.q].pd.grupo[pick.i]]++;
      }
      D += pick.l.v;
    }
    return { damos, D };
  }

  /** ¿Sigue estando todo lo que se iba a dar (fuera de Nunca y de la reserva, y cada pieza en su lugar)? */
  disponible(damos: readonly Linea[]): boolean {
    const ex = this.fuente.existencias();
    const pide = new Map<Cat, number>();
    const pideMt = new Map<number, number>();
    for (const l of damos) {
      if (l.mt !== undefined) pideMt.set(l.mt, (pideMt.get(l.mt) ?? 0) + l.n);
      else pide.set(l.cat, (pide.get(l.cat) ?? 0) + 1);
    }
    for (const [cat, lotes] of pide) {
      const e = ex.find((q) => q.cat === cat);
      if (!e || this.apartado(e) < lotes) return false;
    }
    // C5b: la materia de criatura, sobre lo que guardan los oficios.
    if (pideMt.size) {
      const hay = this.fuente.materia?.() ?? [];
      for (const [mt, n] of pideMt) if ((hay.find((x) => x.mt === mt)?.n ?? 0) < n) return false;
    }
    // Las piezas, por su firma y sin pasar el tope de su grupo.
    const por = new Map<Cat, PiezasDe | null>();
    const uso = new Map<string, number>();
    for (const l of damos) {
      if (!l.pz) continue;
      if (!por.has(l.cat)) por.set(l.cat, this.fuente.piezas?.(l.cat) ?? null);
      const pd = por.get(l.cat);
      if (!pd) return false;
      const z = l.pz;
      const i = pd.pz.findIndex((q, j) => q.t === z.t && q.f === z.f && q.m === z.m && q.g === z.g && q.a === z.a && q.w === z.w && q.p === z.p && q.aj === z.aj && (uso.get(`${l.cat}:${j}`) ?? 0) < pd.cuantas[j]);
      if (i < 0) return false;
      const gk = `${l.cat}:g${pd.grupo[i]}`;
      if ((uso.get(gk) ?? 0) >= pd.max[pd.grupo[i]]) return false;
      uso.set(`${l.cat}:${i}`, (uso.get(`${l.cat}:${i}`) ?? 0) + 1);
      uso.set(gk, (uso.get(gk) ?? 0) + 1);
    }
    return true;
  }

  // --- visitas (lo llama world/index.ts)

  /** Llegan comerciantes: levantan la piedra, el regalo de bienvenida y la carta de trato. Devuelve el id de la carta. */
  llegan(v: Visitor, clan: ClanDef, stay: number, region: string): number {
    const sim = this.sim;
    const voz = this.voz();
    this.cargas.set(`${v.c}:${v.a}`, v.n);
    if (!this.piedra || this.piedra.estado === 0) this.levantar(voz, clan);
    // En el depósito mudo no hay a quién dar la bienvenida: dejan y se van.
    if (voz && !this.reg[v.c] && (obrasOf(sim)?.autonomia ?? 1) >= 1 && !this.esMudo(v.c)) this.bienvenida(v.c, voz);
    return this.abrir(v, voz, TRATO.texto(v.n, clan.name, region, stay));
  }

  /**
   * Tramo 1: lo que la colonia llega a saber de sus tabúes antes de romperlos: lo dice alguien que vino de ese clan o
   * lo nota una voz hábil (Trato social 5 o más). Devuelve lo que se dijo ("" si nada nuevo).
   */
  notarTabues(c: number, voz: Voz): string {
    const clan = this.world.world.clans[c].name;
    const quien = this.deEseClan(c);
    const out: string[] = [];
    const frases: string[] = [];
    const nj = this.hayBestia() ? 3 : 2; // C5b: el de las bestias, solo con materia de criatura que dar
    for (let j = 0; j < nj; j++) {
      const t = this.tabuDe(c, j);
      if (t < 0 || this.tab[c] & (1 << j)) continue;
      if (quien < 0 && voz.nivel < TABU_OJO) continue;
      frases.push(TABUES[t].frase);
      this.tab[c] |= 1 << j;
    }
    // Los dos tabúes nuevos en una sola frase (no "X cree que… X cree que…").
    if (frases.length) {
      const frase = frases.join("; y ");
      out.push(quien >= 0 ? TRATO1.migrante(this.nombre(quien), clan, frase) : TRATO1.ojo(this.nombre(voz.person), clan, frase));
    }
    for (const t of out) this.sim.say(t);
    if (out.length) this.version++;
    return out.join(" ");
  }

  /** Abre la carta de trato de una visita (o una informativa si no hay nada que les sirva). */
  private abrir(v: Visitor, voz: Voz | null, texto: string): number {
    const sim = this.sim;
    const clan = this.world.world.clans[v.c];
    const cargas = this.cargas.get(`${v.c}:${v.a}`) ?? 0;
    const mudo = this.esMudo(v.c);
    // Tramo 1: con agravios que pesan mucho no quieren tratar (hasta que el tiempo los baje).
    const agr = this.agravioPide(v.c);
    const cerrado = !!agr && agr.p >= AGRAVIO_CIERRA;
    const av = voz && !cerrado ? this.notarTabues(v.c, voz) : "";
    const props = voz && cargas > 0 && !cerrado ? this.armar(v.c, cargas, voz, mudo) : [null, null, null];
    const k = props.findIndex((p) => p !== null);
    const cause = mudo ? TRATO1.mudoCausa(clan.name) : TRATO.causa(clan.name, this.world.distance(clan), relacionLabel(this.world.relation[v.c]));
    if (!voz || k < 0) {
      const por = cerrado ? TRATO1.cerrado(clan.name, agr!.x) : voz ? TRATO.sinNada(clan.name) : TRATO.sinVoz;
      return sim.addCard({ title: TRATO.titulo(clan.name), text: `${texto} ${por}`, options: [], gravity: "neutra", cause, source: "mundo:comerciantes" });
    }
    const card = sim.addCard({
      title: TRATO.titulo(clan.name),
      text: mudo ? TRATO1.mudoTexto(clan.name, lista(props[k]!.recibimos)) : texto,
      options: mudo ? [...TRATO1.mudoOpciones] : [...TRATO.opciones],
      gravity: "buena",
      cause,
      source: "mundo:comerciantes",
      personId: voz.person,
      // "¿Cuánto hacen solos?" en "mucho": el trato de rutina se hace solo (nunca baja una reserva: solo da lo apartado).
      auto: (obrasOf(sim)?.autonomia ?? 1) >= 2 ? 1 : 0,
    });
    const tr: Trato = { card, c: v.c, a: v.a, k, voz: voz.person, nivel: voz.nivel, props };
    if (mudo) tr.mu = 1;
    if (av) tr.av = av;
    this.tratos.push(tr);
    if (!this.primera) {
      this.primera = true;
      this.primeraCarta = card;
    }
    this.version++;
    return card;
  }

  /** "Tratar otra vez" desde la piedra, mientras siguen acampados y les quedan cargas. */
  nueva(c: number): boolean {
    const v = this.world.visitors.find((q) => q.c === c && q.k === 0 && q.card === -1 && (this.cargas.get(`${q.c}:${q.a}`) ?? 0) > 0);
    if (!v) return false;
    const id = this.abrir(v, this.voz(), TRATO.textoOtra(this.world.world.clans[c].name));
    v.card = id;
    return true;
  }

  /** Respuesta a una carta de trato (0 No por ahora, 1 Aceptar). False si la carta no es de este módulo. */
  choose(card: number, option: number): boolean {
    const pi = this.pedidos.findIndex((q) => q.card === card);
    if (pi >= 0) {
      this.responderPedido(this.pedidos.splice(pi, 1)[0], option);
      return true;
    }
    const i = this.tratos.findIndex((t) => t.card === card);
    if (i < 0) return false;
    const tr = this.tratos[i];
    this.tratos.splice(i, 1);
    const v = this.world.visitors.find((q) => q.card === card);
    if (v) v.card = -1;
    this.version++;
    const clan = this.world.world.clans[tr.c];
    if (option !== 1) {
      this.sim.say(TRATO.noPorAhora(clan.name));
      return true;
    }
    const p = tr.props[tr.k];
    if (!p) return true;
    // Tramo 1: un tabú que no sabíamos se rompe una vez: se van ofendidos, queda un agravio y desde ahí se sabe.
    const j = this.tabuRoto(tr.c, p.damos);
    if (j >= 0 && this.disponible(p.damos)) {
      this.ofendidos(tr, j, p);
      return true;
    }
    // El depósito mudo: si lo que dejamos no llega a lo que de verdad piden, no se llevan nada.
    if (tr.mu && this.disponible(p.damos)) {
      const real = meta(pideDe(this.world.relation[tr.c], this.fav[tr.c], 0, false, this.agravioPide(tr.c)));
      if (p.D * 100 < p.R * real) {
        this.sim.say(TRATO1.mudoPoco(clan.name));
        this.agraviar(tr.c, "poco");
        this.seVanYa(tr.c);
        return true;
      }
    }
    if (!this.aceptar(tr, p) && v) {
      this.sim.say(TRATO.yaNo(this.nombre(tr.voz)));
      v.card = this.abrir(v, this.voz(), TRATO.textoOtra(clan.name));
    }
    return true;
  }

  /** Se van ya los comerciantes de ese clan (ofendidos): sin cargas para tratar. */
  private seVanYa(c: number): void {
    for (const v of this.world.visitors) {
      if (v.c !== c || v.k !== 0) continue;
      v.l = Math.min(v.l, this.sim.tick + 1);
      this.cargas.set(`${v.c}:${v.a}`, 0);
    }
  }

  /** Rompimos un tabú que no sabíamos: carta, agravio, crónica y se van. */
  private ofendidos(tr: Trato, j: number, p: Propuesta): void {
    const sim = this.sim;
    const t = this.tabuDe(tr.c, j);
    const frase = TABUES[t].frase;
    const clan = this.world.world.clans[tr.c].name;
    this.tab[tr.c] |= 1 << j;
    const que = lista(p.damos.filter((l) => TABUES[t].toca(bienDeLinea(l))));
    sim.addCard({ title: TRATO1.ofendidosTitulo(clan), text: TRATO1.ofendidos(clan, frase), options: [], gravity: "mala", cause: TRATO1.ofendidosCausa(que), source: "mundo:comerciantes" });
    sim.say(TRATO1.ofendidos(clan, frase));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: tr.voz, s: "trato:tabu", x: TRATO1.cronicaTabu(clan, frase, que) });
    this.agraviar(tr.c, "tabu", frase);
    this.seVanYa(tr.c);
  }

  private aceptar(tr: Trato, p: Propuesta): boolean {
    const sim = this.sim;
    // Lo que se da tiene que estar todavía (y fuera de Nunca y de la reserva; cada pieza en su lugar).
    if (!this.disponible(p.damos)) return false;
    for (const l of p.damos) {
      if (!(l.mt !== undefined ? !!this.fuente.sacarMateria?.(l.mt, l.n) : l.pz && this.fuente.sacarPieza ? this.fuente.sacarPieza(l.pz) : this.fuente.sacar(l.cat, l.n))) return false;
      if (l.pz) this.piezaDadaHook?.(tr.c, l.pz);
      const h = tr.c * NUM_CATS + l.cat;
      this.hz[h] = Math.min(255, this.hz[h] + 1);
      this.stats.dados[l.cat] = (this.stats.dados[l.cat] ?? 0) + 1;
    }
    const año = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    for (const l of p.recibimos) {
      if (l.pz && this.fuente.ponerPiezas) {
        this.fuente.ponerPiezas(l.pz, l.n);
        // Lo ajeno guarda de dónde vino (la tarjeta de la pieza lo dice).
        if (l.cat === Cat.Herramienta) this.ajenas.push({ t: sim.tick, f: l.pz.f, m: l.pz.m, c: tr.c, y: año, u: 0 });
      } else this.fuente.poner(l.cat, l.n);
    }
    this.rodarAño();
    const cin = p.recibimos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const cout = p.damos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    this.stats.comidaIn += cin;
    this.stats.comidaInAño += cin;
    this.stats.comidaOut += cout;
    this.stats.comidaOutAño += cout;
    this.stats.tratos++;
    this.fav[tr.c] += p.D - p.R;
    this.world.relate(tr.c, p.t === 2 ? 6 : 3);
    const primero = this.world.trades[tr.c] === 0;
    this.world.trades[tr.c]++;
    const key = `${tr.c}:${tr.a}`;
    this.cargas.set(key, Math.max(0, (this.cargas.get(key) ?? 0) - p.recibimos.reduce((s, l) => s + Math.round(l.n / CATS[l.cat].lote), 0)));
    sim.people?.addXp(tr.voz, SOCIAL, XP_TRATO);
    const clan = this.world.world.clans[tr.c].name;
    const damos = lista(p.damos);
    const recibimos = lista(p.recibimos);
    if (tr.mu) {
      sim.say(TRATO1.mudoHecho(clan, damos, recibimos));
      this.mudos[tr.c] = Math.min(255, this.mudos[tr.c] + 1);
      if (this.mudos[tr.c] === MUDO_TRATOS) sim.say(TRATO1.mudoEntiende(this.nombre(tr.voz), clan));
      if (primero) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: tr.voz, s: "trato:mudo", x: TRATO1.cronicaMudo(clan, damos, recibimos) });
    } else {
      sim.say(TRATO.hecho(this.nombre(tr.voz), clan, damos, recibimos));
      if (primero) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: tr.voz, s: "trato:primero", x: TRATO.cronicaPrimero(sim.names[tr.voz] ?? "Alguien", clan, damos, recibimos) });
    }
    this.version++;
    return true;
  }

  /** El regalo de bienvenida: un lote chico de lo apartado que menos vale (nunca comida, piezas, Nunca ni un tabú suyo). */
  private bienvenida(c: number, voz: Voz): void {
    const ex = this.fuente.existencias();
    const cul = this.cultura(c);
    const tabu = (cat: Cat) => cul.tabues.some((t) => TABUES[t].toca(bienDe(cat)));
    let elegido: Existencia | null = null;
    for (const e of ex) {
      if (e.cat === Cat.Comida || this.apartado(e) <= 0 || tabu(e.cat) || this.fuente.piezas?.(e.cat)) continue;
      if (!elegido || CATS[e.cat].lote * CATS[e.cat].valor < CATS[elegido.cat].lote * CATS[elegido.cat].valor) elegido = e;
    }
    if (!elegido) return;
    const cat = elegido.cat;
    const n = CATS[cat].lote;
    if (!this.fuente.sacar(cat, n)) return;
    const clan = this.world.world.clans[c];
    const l = lineaDamos(cat, n, this.bioma(c), clan.values, this.hz[c * NUM_CATS + cat], 0, cul, this.estacion());
    this.reg[c] = 1;
    this.fav[c] += l.v;
    this.world.relate(c, 2);
    const que = cantidad(cat, n);
    this.sim.say(TRATO.bienvenida(this.nombre(voz.person), clan.name, que));
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: voz.person, s: "trato:bienvenida", x: TRATO.cronicaBienvenida(this.sim.names[voz.person] ?? "Alguien", clan.name, que) });
  }

  // --- tramo 1: lo que se debe

  /** Al empezar la estación: si les debemos más de lo que su confianza aguanta, piden lo suyo (una carta). */
  private pedirDeudas(): void {
    const sim = this.sim;
    for (let c = 0; c < this.fav.length; c++) {
      if (this.world.gone[c] || this.pedidos.some((q) => q.c === c)) continue;
      const tol = DEUDA_TOLERA + (Math.max(0, this.world.relation[c]) >> 1);
      if (this.fav[c] >= -tol) continue;
      const { damos, D } = this.damosPara(c, -this.fav[c], this.fuente.existencias(), () => false);
      if (!damos.length) continue;
      const clan = this.world.world.clans[c].name;
      const card = sim.addCard({
        title: TRATO1.deudaTitulo(clan),
        text: conPide(TRATO1.deudaTexto(clan, cuentaTexto(this.fav[c]), lista(damos)), this.deudaHook?.pide(c) ?? ""),
        options: [...TRATO1.deudaOpciones],
        gravity: "neutra",
        cause: TRATO1.deudaCausa,
        source: "mundo:comerciantes",
        // Devolver lo que se debe cuando sobra lo hace la colonia sola si nadie decide (regla 8): solo da lo apartado.
        auto: 1,
      });
      this.pedidos.push({ card, c, damos, D });
      this.version++;
    }
  }

  private responderPedido(q: Pedido, option: number): void {
    const clan = this.world.world.clans[q.c].name;
    this.version++;
    if (option !== 1) {
      this.sim.say(TRATO1.deudaNo(clan));
      this.agraviar(q.c, "deuda");
      return;
    }
    // Si ya no está lo que se iba a dar, el pedido queda para la próxima estación (sin agravio).
    if (!this.disponible(q.damos)) return;
    for (const l of q.damos) {
      if (!(l.mt !== undefined ? !!this.fuente.sacarMateria?.(l.mt, l.n) : l.pz && this.fuente.sacarPieza ? this.fuente.sacarPieza(l.pz) : this.fuente.sacar(l.cat, l.n))) break;
      const h = q.c * NUM_CATS + l.cat;
      this.hz[h] = Math.min(255, this.hz[h] + 1);
    }
    this.fav[q.c] += q.D;
    this.world.relate(q.c, 2);
    this.sim.say(TRATO1.deudaHecho(clan, lista(q.damos)));
  }

  /** Visitas que se van: se olvidan sus cargas. */
  seVan(v: Visitor): void {
    this.cargas.delete(`${v.c}:${v.a}`);
    const i = this.tratos.findIndex((t) => t.c === v.c && t.a === v.a);
    if (i >= 0) this.tratos.splice(i, 1);
    this.version++;
  }

  // --- órdenes del jugador

  /** "Otra propuesta": la próxima de las tres que se pudo armar. */
  otra(card: number): void {
    const tr = this.tratos.find((t) => t.card === card);
    if (!tr) return;
    for (let s = 1; s <= tr.props.length; s++) {
      const k = (tr.k + s) % tr.props.length;
      if (tr.props[k]) {
        tr.k = k;
        break;
      }
    }
    this.version++;
  }

  setNunca(cat: number, on: boolean): void {
    if (!Number.isInteger(cat) || cat < 0 || cat >= NUM_CATS) return;
    const was = (this.nunca & (1 << cat)) !== 0;
    if (was === on) return;
    this.nunca = on ? this.nunca | (1 << cat) : this.nunca & ~(1 << cat);
    // Las cartas abiertas se rearman: lo que está en Nunca no aparece en ninguna propuesta.
    for (const tr of this.tratos) {
      const voz: Voz = { person: tr.voz, agent: -1, nivel: tr.nivel };
      const cargas = this.cargas.get(`${tr.c}:${tr.a}`) ?? 0;
      tr.props = this.armar(tr.c, cargas, voz);
      const k = tr.props.findIndex((p) => p !== null);
      tr.k = Math.max(0, k);
    }
    this.version++;
  }

  // --- la piedra del trato

  /** ¿Sirve la casilla para la piedra? Suelo libre en la superficie, sin marca, lejos del fuego, con lugar alrededor. */
  sirve(pos: number): boolean {
    const m = this.sim.map;
    if (pos < 0 || pos >= m.size || m.zOf(pos) !== 0) return false;
    const x = m.xOf(pos), y = m.yOf(pos);
    if (x < 2 || y < 2 || x >= m.w - 2 || y >= m.h - 2) return false;
    let libres = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = m.idx(x + dx, y + dy, 0);
        const t = m.tiles[i];
        if (t === Tile.Hearth || t === Tile.Farm || t === Tile.Water) return false;
        if (t === Tile.Open && m.marks[i] === Mark.None) libres++;
      }
    if (m.tiles[pos] !== Tile.Open || m.marks[pos] !== Mark.None || libres < 7) return false;
    for (const q of this.noaqui) if (Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y)) <= NOAQUI_R) return false;
    return true;
  }

  /** Busca dónde poner la piedra: a 6 casillas del centro del campamento, del lado del clan más cercano. */
  buscarSitio(): number {
    const m = this.sim.map;
    let dx = 1, dy = 0, bestD = Infinity;
    for (const c of this.world.world.clans) {
      if (this.world.gone[c.id]) continue;
      const d = this.world.distance(c);
      if (d < bestD) {
        bestD = d;
        dx = Math.sign(c.x - this.world.x);
        dy = Math.sign(c.y - this.world.y);
      }
    }
    if (!dx && !dy) dx = 1;
    const cx = (m.w >> 1) + dx * 6, cy = (m.h >> 1) + dy * 6;
    for (let r = 0; r <= 12; r++)
      for (let y = cy - r; y <= cy + r; y++)
        for (let x = cx - r; x <= cx + r; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || !m.inBounds(x, y, 0)) continue;
          const i = m.idx(x, y, 0);
          if (this.sirve(i)) return i;
        }
    return -1;
  }

  /** Pone la piedra como fantasma (se ve antes: cimiento 13c). */
  ponerFantasma(): void {
    const pos = this.buscarSitio();
    if (pos < 0) return;
    this.piedra = { pos, estado: 0, t: this.sim.tick, word: this.piedra?.word ?? "", gloss: this.piedra?.gloss ?? "" };
    this.version++;
  }

  /** La levanta la voz cuando llegan los primeros: se nombra en la lengua y queda en la crónica; el momento de la primera vez. */
  private levantar(voz: Voz | null, clan: ClanDef): void {
    const sim = this.sim;
    if (!this.piedra) this.ponerFantasma();
    const p = this.piedra;
    if (!p) return;
    p.estado = 1;
    p.t = sim.tick;
    if (!p.word) {
      const n = sim.lengua?.fresh(0, "lugar", (sim.seed ^ 0x7c7c) >>> 0);
      p.word = n?.word ?? "la Piedra de las Manos";
      p.gloss = n?.gloss ?? "piedra de las manos";
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Lugar, i: 2, a: voz?.person, s: "piedra_trato", x: PIEDRA.cronica(p.word, p.gloss) });
    }
    if (voz) sim.say(PIEDRA.levantada(this.nombre(voz.person)));
    vistaOf(sim)?.momentoOtro("piedra_trato", PIEDRA.momento.nombre, PIEDRA.momento.tira(clan.name), voz?.person ?? -1, p.pos);
    this.version++;
  }

  mover(to: number): void {
    if (!this.piedra || !Number.isInteger(to)) return;
    if (!this.sirve(to)) {
      this.sim.say(PIEDRA.noSirve);
      return;
    }
    this.piedra.pos = to;
    this.sim.say(PIEDRA.movida);
    this.version++;
  }

  noAqui(): void {
    const p = this.piedra;
    if (!p) return;
    this.noaqui.push(p.pos);
    if (this.noaqui.length > NOAQUI_MAX) this.noaqui.shift();
    const pos = this.buscarSitio();
    if (pos >= 0) p.pos = pos;
    else this.piedra = p.estado ? p : null;
    this.sim.say(PIEDRA.noaqui);
    this.version++;
  }

  // --- el día

  run(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    // Hartazgo: un lote se recupera cada HARTAZGO_DIAS días.
    if (day % HARTAZGO_DIAS === 0) for (let i = 0; i < this.hz.length; i++) if (this.hz[i] > 0) this.hz[i]--;
    // Entre amigos no se lleva la cuenta: al empezar la estación, la cuenta se acerca a cero.
    if (sim.tick % TICKS_PER_SEASON < TICKS_PER_DAY) {
      for (let c = 0; c < this.fav.length; c++) {
        if (this.world.relation[c] < 15 || this.fav[c] === 0) continue;
        this.fav[c] -= Math.trunc(this.fav[c] / 5);
        if (Math.abs(this.fav[c]) < 3) this.fav[c] = 0;
      }
      // Tramo 1: con extraños la cuenta no se perdona: si les debemos mucho, piden lo suyo.
      this.pedirDeudas();
    }
    // Tramo 1: los agravios pesan un cuarto menos cada año y se olvidan bajo 3.
    if (sim.tick % TICKS_PER_YEAR < TICKS_PER_DAY)
      for (const l of this.agr) {
        for (const a of l) a.p = Math.floor((a.p * 3) / 4);
        for (let i = l.length - 1; i >= 0; i--) if (l[i].p < AGRAVIO_OLVIDO) l.splice(i, 1);
      }
    this.mirarAjenas();
    // La piedra: fantasma cuando se acerca una visita; si algo la tapó, a otro lado.
    if (!this.piedra && (this.world.nextVisit >= 0 || this.world.visitors.length)) this.ponerFantasma();
    else if (this.piedra && !this.sirveOcupada(this.piedra.pos)) {
      const pos = this.buscarSitio();
      if (pos >= 0) {
        this.piedra.pos = pos;
        sim.say(PIEDRA.reubicada);
      }
    }
    this.rodarAño();
    this.version++;
  }

  /**
   * Lo ajeno: se olvida el origen de lo que ya no está y, la primera vez que alguien usa algo de afuera, se cuenta
   * ("Brann recibió un pico de cuarcita de los Peñahonda").
   */
  private mirarAjenas(): void {
    if (!this.ajenas.length) return;
    const el = elaboracionOf(this.sim);
    if (!el) return;
    const sim = this.sim;
    const quedan: Ajena[] = [];
    for (const r of this.ajenas) {
      let vive = false;
      for (let k = 0; k < el.n; k++) {
        if (el.flags[k] & 128 || !(el.flags[k] & FL_AJENA) || el.tick[k] !== r.t || el.forma[k] !== r.f || el.mat[k] !== r.m) continue;
        vive = true;
        const a = el.holder[k];
        if (!r.u && a >= 0) {
          r.u = 1;
          if (!this.ajenas.some((q) => q !== r && q.u === 1) && !this.stats.ajenaUsada) {
            this.stats.ajenaUsada = 1;
            const p = sim.agents.nameId[a];
            const que = nombrePieza(r.f, r.m, false);
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "trato:ajena", x: TRATO1.cronicaAjena(sim.names[p] ?? "Alguien", `un ${que}`, this.world.world.clans[r.c].name) });
          }
        }
      }
      if (vive) quedan.push(r);
    }
    if (quedan.length !== this.ajenas.length) this.ajenas = quedan;
  }

  /** De dónde vino la pieza `k` de la elaboración (la tarjeta de la pieza), o null. */
  origenDe(k: number): string | null {
    const el = elaboracionOf(this.sim);
    if (!el) return null;
    const r = this.ajenas.find((q) => q.t === el.tick[k] && q.f === el.forma[k] && q.m === el.mat[k]);
    return r ? TRATO1.origen(this.world.world.clans[r.c].name, r.y) : null;
  }

  /** La casilla de la piedra sigue sirviendo (sin mirar "No aquí", que solo cuenta al elegir). */
  private sirveOcupada(pos: number): boolean {
    const m = this.sim.map;
    return m.tiles[pos] === Tile.Open && m.marks[pos] === Mark.None;
  }

  // --- vistas

  /** La carta de trato para la pantalla (null si la carta no es de este módulo). */
  vista(card: number): TratoView | null {
    const tr = this.tratos.find((t) => t.card === card);
    if (!tr) return null;
    const p = tr.props[tr.k];
    if (!p) return null;
    const sim = this.sim;
    const clan = this.world.world.clans[tr.c];
    const rel = this.world.relation[tr.c];
    const cara = caraDe(rel);
    const cuenta = sim.saber?.unlocked("conteo") ?? true;
    const voz = this.nombre(tr.voz);
    const linea = (l: Linea): TratoLineaView => {
      const z = l.pz;
      const autor = z && !z.aj && z.a >= 0 ? this.nombre(z.a) : "";
      const pt: PiezaTexto | undefined = z ? { forma: z.f, nombre: nombrePieza(z.f, z.m, z.p === 1), autor } : l.mt !== undefined ? { forma: -1, nombre: MATERIALES[l.mt]?.nombre ?? "", autor: "" } : undefined;
      const porque = l.cl.map((c) => clausulaTexto(c, l.cat, clan.name, pt));
      porque.push(`= ${l.v}`);
      const texto = textoLinea(l) + (autor ? `, de ${autor}` : z?.aj ? `, de los ${clan.name}` : "");
      return { cat: l.cat, icono: CATS[l.cat].icono, texto, valor: l.v, porque, ...(z ? { marca: GRADOS[z.g]?.marca ?? "" } : {}) };
    };
    const ratio = Math.floor((p.D * 100) / Math.max(1, p.R));
    const ex = this.fuente.existencias();
    const comida = ex.find((e) => e.cat === Cat.Comida)?.tiene ?? 0;
    const dc = p.damos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const rc = p.recibimos.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const bocas = Math.max(1, sim.agents.alive);
    const dias = Math.floor((comida - dc + rc) / bocas);
    const favDespues = this.fav[tr.c] + p.D - p.R;
    return {
      card,
      clanId: tr.c,
      clan: clan.name,
      cara: cara.cara,
      caraIcono: cara.icono,
      confianza: relacionLabel(rel),
      cuenta: cuentaTexto(this.fav[tr.c]) + (cuenta ? ` (${this.fav[tr.c] > 0 ? "+" : ""}${this.fav[tr.c]})` : ""),
      voz: { nombre: sim.names[tr.voz] ?? voz, nivel: tr.nivel, mandato: tr.mu ? "en silencio" : "lo justo", person: tr.voz },
      mudo: tr.mu === 1,
      ...(tr.av ? { aviso: tr.av } : {}),
      k: tr.k,
      opciones: tr.props.filter((q) => q !== null).length,
      variante: VARIANTES[p.t],
      damos: p.damos.map(linea),
      recibimos: p.recibimos.map(linea),
      D: p.D,
      R: p.R,
      ratio,
      balanza: balanzaTexto(ratio),
      pide: p.pide.map((c) => pideTexto(c, voz, clan.name)),
      meta: meta(p.pide),
      efecto: `${EFECTO.confianza(p.t === 2)} · ${cuentaTexto(favDespues)} · ${EFECTO.comida(dias, cuenta)}`,
      primera: card === this.primeraCarta ? TRATO.primera : undefined,
    };
  }

  /** La primera carta de trato de la partida lleva la línea de "cómo leer la barra". */
  private primeraCarta = -1;

  /** Reservas, lo apartado y la lista Nunca (para el almacén) y la piedra (para el mapa). */
  slow(): TratoSlow {
    const m = this.sim.map;
    const p = this.piedra;
    return {
      piedra: p ? { x: m.xOf(p.pos), y: m.yOf(p.pos), z: m.zOf(p.pos), estado: p.estado, nombre: p.word, gloss: p.gloss } : null,
      reservas: this.fuente.existencias().map((e) => ({
        cat: e.cat,
        icono: CATS[e.cat].icono,
        titulo: CATS[e.cat].titulo,
        tiene: e.tiene,
        reserva: e.reserva,
        apartado: this.apartado(e) * CATS[e.cat].lote,
        porque: e.porque,
        nunca: (this.nunca & (1 << e.cat)) !== 0,
      })),
      acampan: this.world.visitors
        .filter((v) => v.k === 0)
        .map((v) => ({ clan: v.c, nombre: this.world.world.clans[v.c].name, puedeTratar: v.card === -1 && (this.cargas.get(`${v.c}:${v.a}`) ?? 0) > 0, card: v.card, mudo: this.esMudo(v.c) })),
    };
  }

  /** Lo que traen en sus mantas (categorías de su tierra), para el dibujo del campamento. */
  mantas(c: number): number[] {
    return [...(TIENE_DE(this.bioma(c)))];
  }

  /** Tramo 1, ficha del clan: lo que aprecian (tras el primer trato), los tabúes sabidos y los agravios con su año. */
  fichaDe(c: number): { aprecian: string[]; tabues: string[]; agravios: string[]; mudo: boolean } {
    const cul = this.cultura(c);
    const tabues: string[] = [];
    for (let j = 0; j < 3; j++) {
      const t = this.tabuDe(c, j);
      if (t >= 0 && this.tab[c] & (1 << j)) tabues.push(TABUES[t].frase);
    }
    // C5b: lo que aprecian de las bestias se dice solo si la colonia tiene materia de criatura que dar.
    const bA = this.bestia(c).aprecia;
    const ap = this.hayBestia() && bA >= 0 ? [...cul.aprecian, bA] : cul.aprecian;
    return {
      aprecian: this.world.trades[c] > 0 ? ap.map((i) => APRECIAN[i].frase) : [],
      tabues,
      agravios: this.agr[c].map((a) => `${agravioFrase(a.k, a.x)} (año ${Math.floor(a.t / TICKS_PER_YEAR) + 1})`),
      mudo: this.esMudo(c),
    };
  }

  /** La cuenta de favores de un clan, en palabras (para su ficha). */
  cuentaDe(c: number): string {
    const cuenta = this.sim.saber?.unlocked("conteo") ?? true;
    return cuentaTexto(this.fav[c]) + (cuenta && this.fav[c] ? ` (${this.fav[c] > 0 ? "+" : ""}${this.fav[c]})` : "") + (this.deudaHook?.cuenta(c) ?? "");
  }

  // --- guardado

  serialize(): ArrayBuffer {
    const p = this.piedra;
    const data = {
      f: FORMAT,
      fav: Array.from(this.fav),
      hz: Array.from(this.hz),
      reg: Array.from(this.reg),
      nunca: this.nunca,
      piedra: p ? [p.pos, p.estado, p.t, p.word, p.gloss] : null,
      noaqui: this.noaqui,
      tratos: this.tratos,
      cargas: [...this.cargas],
      primera: this.primera ? 1 : 0,
      pc: this.primeraCarta,
      st: this.stats,
      cul: Array.from(this.cul),
      tab: Array.from(this.tab),
      mu: Array.from(this.mudos),
      agr: this.agr,
      aj: this.ajenas,
      ped: this.pedidos,
    };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.f !== FORMAT && d.f !== 1) return; // otro formato: empieza de cero
    const n = this.fav.length;
    // El formato 1 (tramo 0) tenía 7 categorías: el hartazgo se pasa con la de vasijas en cero.
    const cats = d.f === 1 ? 7 : NUM_CATS;
    // Fase 9e: un bloque de antes de que se sumara un clan (una ciudad que dormía): lo de los clanes nuevos, en cero.
    if (Array.isArray(d.fav) && d.fav.length > 0 && d.fav.length < n) rellenarClanes(d, d.fav.length, n, cats, this.cul);
    if (d.fav?.length !== n || d.hz?.length !== n * cats || d.reg?.length !== n) return;
    this.fav.set(d.fav);
    for (let c = 0; c < n; c++) for (let k = 0; k < cats; k++) this.hz[c * NUM_CATS + k] = d.hz[c * cats + k];
    this.reg.set(d.reg);
    this.nunca = d.nunca | 0;
    this.piedra = Array.isArray(d.piedra) ? { pos: d.piedra[0], estado: d.piedra[1], t: d.piedra[2], word: String(d.piedra[3] ?? ""), gloss: String(d.piedra[4] ?? "") } : null;
    this.noaqui = Array.isArray(d.noaqui) ? d.noaqui.filter(Number.isInteger) : [];
    this.tratos = Array.isArray(d.tratos) ? d.tratos : [];
    this.cargas = new Map(Array.isArray(d.cargas) ? d.cargas : []);
    this.primera = d.primera === 1;
    this.primeraCarta = Number.isInteger(d.pc) ? d.pc : -1;
    if (d.st && Array.isArray(d.st.dados)) {
      this.stats = d.st;
      while (this.stats.dados.length < NUM_CATS) this.stats.dados.push(0);
    }
    if (d.f === 1) return; // del tramo 0: la cultura queda la generada y lo demás empieza de cero
    if (d.cul?.length === n * 4) this.cul.set(d.cul);
    if (d.tab?.length === n) this.tab.set(d.tab);
    if (d.mu?.length === n) this.mudos.set(d.mu);
    if (Array.isArray(d.agr) && d.agr.length === n) this.agr = d.agr.map((l: unknown) => (Array.isArray(l) ? (l as Agravio[]) : []));
    this.ajenas = Array.isArray(d.aj) ? d.aj : [];
    this.pedidos = Array.isArray(d.ped) ? d.ped : [];
  }
}

const TIENE_DE = (bioma: number): readonly Cat[] => TIENE[bioma] ?? [];

/** Lo que es una línea en palabras: "10 de piedra", "pico de cuarcita bueno", "2 × vasija de arcilla". */
function textoLinea(l: Linea): string {
  if (l.mt !== undefined) return `${l.n} de ${MATERIALES[l.mt]?.nombre ?? "materia de bestia"}`;
  const z = l.pz;
  if (!z) return cantidad(l.cat, l.n);
  const nombre = nombrePieza(z.f, z.m, z.p === 1);
  const g = z.g === Grado.Comun ? "" : ` ${gradoDe(z.f, z.g)}`;
  return l.n > 1 ? `${l.n} × ${nombre}${g}` : `${nombre}${g}`;
}

/** "10 de piedra y un pico de cuarcita bueno". */
export function lista(ls: readonly Linea[]): string {
  const por = new Map<Cat, number>();
  const pzs: string[] = [];
  // C5e: la materia de bestia va de a una línea por unidad; se dice junta ("4 de cera de tambor").
  const mts = new Map<number, number>();
  for (const l of ls) {
    if (l.mt !== undefined) mts.set(l.mt, (mts.get(l.mt) ?? 0) + l.n);
    else if (l.pz) pzs.push(textoLinea(l));
    else por.set(l.cat, (por.get(l.cat) ?? 0) + l.n);
  }
  const t = [...[...por].map(([cat, n]) => cantidad(cat, n)), ...pzs, ...[...mts].map(([mt, n]) => textoLinea({ cat: Cat.Hueso, n, v: 0, cl: [], mt }))];
  return t.length <= 1 ? (t[0] ?? "nada") : `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}`;
}

// ------------------------------------------------------------------ vistas (datos simples para postMessage)

export interface TratoLineaView {
  cat: number;
  icono: string;
  texto: string;
  valor: number;
  /** "¿Por qué este precio?": una línea por cláusula y el total. */
  porque: string[];
  /** Tramo 1: marca de calidad de la pieza (•, ••…). */
  marca?: string;
}

export interface TratoView {
  card: number;
  clanId: number;
  clan: string;
  cara: "contenta" | "seria" | "enojada";
  caraIcono: string;
  confianza: string;
  cuenta: string;
  voz: { nombre: string; nivel: number; mandato: string; person: number };
  /** Propuesta a la vista (índice entre las tres) y cuántas se pudieron armar. */
  k: number;
  opciones: number;
  variante: string;
  damos: TratoLineaView[];
  recibimos: TratoLineaView[];
  D: number;
  R: number;
  /** D / R en porcentaje (100 = parejo). */
  ratio: number;
  balanza: string;
  /** Por qué piden lo que piden (cláusulas) y el porcentaje que tiene que alcanzar lo que damos. */
  pide: string[];
  meta: number;
  efecto: string;
  primera?: string;
  /** Tramo 1: depósito mudo (otra lengua: se deja en la piedra) y lo que se notó de sus tabúes. */
  mudo: boolean;
  aviso?: string;
}

export interface TratoSlow {
  piedra: { x: number; y: number; z: number; estado: number; nombre: string; gloss: string } | null;
  reservas: { cat: number; icono: string; titulo: string; tiene: number; reserva: number; apartado: number; porque: string; nunca: boolean }[];
  acampan: { clan: number; nombre: string; puedeTratar: boolean; card: number; mudo?: boolean }[];
}

// ------------------------------------------------------------------ instalación

const modules = new WeakMap<Sim, Comercio>();

export function comercioOf(sim: Sim): Comercio | undefined {
  return modules.get(sim);
}

/**
 * Instala el comercio sobre el mundo (sin mundo no hace nada). `invierno` = la comida que pide el invierno por encima
 * de lo que dan los huertos (la cuenta de seasons.ts), para la reserva mínima.
 */
export function installComercio(sim: Sim, invierno: () => number, fuente?: FuenteBienes): Comercio | null {
  const world = worldOf(sim);
  if (!world) return null;
  const mod = new Comercio(sim, world, fuente ?? new AlmacenHoy(sim, invierno));
  const blob = sim.restoreBlobs?.[COMERCIO_BLOB];
  if (blob) {
    try {
      mod.restore(blob);
    } catch {
      /* bloque dañado: el comercio empieza de cero (la partida carga igual) */
    }
    delete sim.restoreBlobs![COMERCIO_BLOB];
  }
  modules.set(sim, mod);
  world.trato = {
    llegan: (v, clan, stay, region) => mod.llegan(v, clan, stay, region),
    choose: (card, option) => mod.choose(card, option),
    seVan: (v) => mod.seVan(v),
    cuentaDe: (c) => mod.cuentaDe(c),
    fichaDe: (c) => mod.fichaDe(c),
  };
  // Tramo 1: la tarjeta de una pieza de afuera dice de dónde vino (systems/index.ts instala la elaboración antes).
  const el = elaboracionOf(sim);
  if (el) el.origenHook = (k) => mod.origenDe(k);
  sim.onCommand("trato", (_s, c: Command) => {
    if (c.type !== "trato") return;
    if (c.act === "otra" && typeof c.card === "number") mod.otra(c.card);
    else if (c.act === "nueva" && typeof c.clan === "number") mod.nueva(c.clan);
    else if (c.act === "nunca" && typeof c.cat === "number") mod.setNunca(c.cat, c.on === true);
    else if (c.act === "mover" && typeof c.to === "number") mod.mover(c.to);
    else if (c.act === "noaqui") mod.noAqui();
  });
  sim.addSystem({ name: "comercio", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  sim.saveHooks.set(COMERCIO_BLOB, () => mod.serialize());
  return mod;
}

/** Tramo 2: la carta de lo que se debe dice a quién se lo piden (deuda heredada), si cabe en la carta. */
function conPide(texto: string, pide: string): string {
  return texto.length + pide.length <= 230 ? texto + pide : texto;
}

// ─── Fase 9, tramo 9e: clanes que se suman a mitad de partida (una hija que se fue, `world.sumarClan`) ─────────────

/**
 * Hace crecer lo que el comercio guarda por clan hasta el largo de `world.clans` (después de `sumarClan`): cuentas y
 * hartazgo en cero, sin regalo de bienvenida, y la cultura del clan nuevo generada como la de los demás (la de los
 * viejos queda la guardada).
 */
export function crecerClanesComercio(co: Comercio): void {
  const n = co.world.world.clans.length;
  const m = co.fav.length;
  if (n <= m) return;
  const viejaCul = co.cul.slice();
  const x = co as unknown as { fav: Int32Array; hz: Uint8Array; reg: Uint8Array; cul: Int8Array; tab: Uint8Array; mudos: Uint8Array; generarCultura(): void };
  const crece = <T extends Int32Array | Uint8Array | Int8Array>(a: T, len: number, relleno = 0): T => {
    const b = new (a.constructor as { new (n: number): T })(len);
    if (relleno) b.fill(relleno);
    b.set(a);
    return b;
  };
  x.fav = crece(co.fav, n);
  x.hz = crece(co.hz, n * NUM_CATS);
  x.reg = crece(co.reg, n);
  x.cul = crece(co.cul, n * 4, -1);
  x.tab = crece(co.tab, n);
  x.mudos = crece(co.mudos, n);
  while (co.agr.length < n) co.agr.push([]);
  x.generarCultura();
  co.cul.set(viejaCul);
  co.version++;
}

/** Rellena un bloque guardado con `m` clanes hasta `n` (la cultura nueva, la generada en `cul`). */
function rellenarClanes(d: Record<string, unknown>, m: number, n: number, cats: number, cul: Int8Array): void {
  const pad = (k: string, por: number, v: number | ((i: number) => number)) => {
    const a = d[k];
    if (!Array.isArray(a) || a.length !== m * por) return;
    for (let i = m * por; i < n * por; i++) a.push(typeof v === "number" ? v : v(i));
  };
  pad("fav", 1, 0);
  pad("hz", cats, 0);
  pad("reg", 1, 0);
  pad("cul", 4, (i) => cul[i]);
  pad("tab", 1, 0);
  pad("mu", 1, 0);
  if (Array.isArray(d.agr) && d.agr.length === m) for (let i = m; i < n; i++) (d.agr as unknown[]).push([]);
}
