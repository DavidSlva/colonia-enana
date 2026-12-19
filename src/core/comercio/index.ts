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
  type PideClausula,
} from "../../content/comercio";
import { lineaDamos, lineaRecibimos, pideDe, meta, tiene, type Linea } from "./valor";

export { type Linea } from "./valor";
export const COMERCIO_BLOB = "comercio";
const FORMAT = 1;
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
}

/** El almacén de hoy como fuente de bienes. */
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
    const out: Existencia[] = [
      { cat: Cat.Comida, tiene: Math.floor(sim.stock.food), ...res(Cat.Comida, bocas * RESERVA_COMIDA_DIAS + winter) },
      { cat: Cat.Piedra, tiene: Math.floor(sim.stock.stone), ...res(Cat.Piedra, FARM_COST + HEARTH_COST + 2 * TOOL_STONE) },
      { cat: Cat.Mena, tiene: Math.floor(sim.stock.ore), ...res(Cat.Mena, 3) },
    ];
    if (sa) {
      out.push(
        { cat: Cat.Cuero, tiene: sa.hide, ...res(Cat.Cuero, bocas) },
        { cat: Cat.Hueso, tiene: sa.bone, ...res(Cat.Hueso, 2) },
        { cat: Cat.Combustible, tiene: sa.fuel, ...res(Cat.Combustible, 2 * hogueras * FUEL_TARGET_DAYS * Math.ceil(TICKS_PER_DAY / FUEL_TICKS)) },
        // Las que están en uso cuentan para la reserva: se guardan las que faltan para llegar.
        { cat: Cat.Herramienta, tiene: hh ? hh.guardadas() : sa.tools, ...res(Cat.Herramienta, Math.max(0, herr - enUso)) },
      );
    }
    return out;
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

  constructor(
    readonly sim: Sim,
    readonly world: WorldModule,
    readonly fuente: FuenteBienes,
  ) {
    const n = world.world.clans.length;
    this.fav = new Int32Array(n);
    this.hz = new Uint8Array(n * NUM_CATS);
    this.reg = new Uint8Array(n);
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

  /** Las tres propuestas para el clan `c` con `cargas` lotes que traen (null donde no se puede armar nada). */
  armar(c: number, cargas: number, voz: Voz): (Propuesta | null)[] {
    const ex = this.fuente.existencias();
    return VARIANTES.map((_, t) => this.armarUna(c, cargas, voz, t, ex));
  }

  armarUna(c: number, cargas: number, voz: Voz, t: number, ex: Existencia[]): Propuesta | null {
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
    const crowd = Math.floor((this.world.total(c) * 100) / Math.max(1, clan.capacity));
    const comidaOk = (season === 1 || season === 2 || crowd < 70) && this.comidaQuePuedeEntrar() >= CATS[Cat.Comida].lote;
    const PREF0 = [Cat.Herramienta, Cat.Cuero, Cat.Mena, Cat.Comida, Cat.Hueso, Cat.Combustible, Cat.Piedra];
    const PREF1 = [Cat.Herramienta, Cat.Piedra, Cat.Mena, Cat.Cuero, Cat.Hueso, Cat.Combustible];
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
    // Lo que podemos dar: lo apartado, sin lo que recibimos.
    const pide = pideDe(this.world.relation[c], this.fav[c], voz.nivel, t === 2);
    const objetivo = meta(pide);
    for (;;) {
      const recibimos: Linea[] = orden.filter((cat) => (recv.get(cat) ?? 0) > 0).map((cat) => lineaRecibimos(cat, (recv.get(cat) ?? 0) * CATS[cat].lote, dias));
      if (!recibimos.length) return null;
      const R = recibimos.reduce((s, l) => s + l.v, 0);
      const quiere = Math.ceil((R * objetivo) / 100);
      const libres = new Map<Cat, number>();
      for (const e of ex) {
        if (recv.has(e.cat)) continue;
        let n = this.apartado(e);
        if (e.cat === Cat.Comida) n = Math.min(n, COMIDA_LOTES_DAMOS);
        if (n > 0) libres.set(e.cat, n);
      }
      const damos: Linea[] = [];
      const usados = new Map<Cat, number>();
      let D = 0;
      while (D < quiere && damos.length < MAX_LINEAS) {
        let mejor: Linea | null = null;
        let alcanza: Linea | null = null;
        for (const [cat, n] of libres) {
          const u = usados.get(cat) ?? 0;
          if (u >= n) continue;
          const l = lineaDamos(cat, CATS[cat].lote, bioma, clan.values, this.hz[c * NUM_CATS + cat], u);
          if (!mejor || l.v > mejor.v || (l.v === mejor.v && l.cat < mejor.cat)) mejor = l;
          if (D + l.v >= quiere && (!alcanza || l.v < alcanza.v || (l.v === alcanza.v && l.cat < alcanza.cat))) alcanza = l;
        }
        const l = alcanza ?? mejor;
        if (!l) break;
        damos.push(l);
        usados.set(l.cat, (usados.get(l.cat) ?? 0) + 1);
        D += l.v;
      }
      if (D >= quiere) return { t, damos, recibimos, D, R, pide };
      // No alcanza: reciben una carga menos (de la última categoría) y se vuelve a probar.
      const last = [...orden].reverse().find((cat) => (recv.get(cat) ?? 0) > 0);
      if (last === undefined) return null;
      recv.set(last, recv.get(last)! - 1);
    }
  }

  // --- visitas (lo llama world/index.ts)

  /** Llegan comerciantes: levantan la piedra, el regalo de bienvenida y la carta de trato. Devuelve el id de la carta. */
  llegan(v: Visitor, clan: ClanDef, stay: number, region: string): number {
    const sim = this.sim;
    const voz = this.voz();
    this.cargas.set(`${v.c}:${v.a}`, v.n);
    if (!this.piedra || this.piedra.estado === 0) this.levantar(voz, clan);
    if (voz && !this.reg[v.c] && (obrasOf(sim)?.autonomia ?? 1) >= 1) this.bienvenida(v.c, voz);
    return this.abrir(v, voz, TRATO.texto(v.n, clan.name, region, stay));
  }

  /** Abre la carta de trato de una visita (o una informativa si no hay nada que les sirva). */
  private abrir(v: Visitor, voz: Voz | null, texto: string): number {
    const sim = this.sim;
    const clan = this.world.world.clans[v.c];
    const cargas = this.cargas.get(`${v.c}:${v.a}`) ?? 0;
    const props = voz && cargas > 0 ? this.armar(v.c, cargas, voz) : [null, null, null];
    const k = props.findIndex((p) => p !== null);
    const cause = TRATO.causa(clan.name, this.world.distance(clan), relacionLabel(this.world.relation[v.c]));
    if (!voz || k < 0) {
      return sim.addCard({ title: TRATO.titulo(clan.name), text: `${texto} ${voz ? TRATO.sinNada(clan.name) : TRATO.sinVoz}`, options: [], gravity: "neutra", cause, source: "mundo:comerciantes" });
    }
    const card = sim.addCard({
      title: TRATO.titulo(clan.name),
      text: texto,
      options: [...TRATO.opciones],
      gravity: "buena",
      cause,
      source: "mundo:comerciantes",
      personId: voz.person,
      // "¿Cuánto hacen solos?" en "mucho": el trato de rutina se hace solo (nunca baja una reserva: solo da lo apartado).
      auto: (obrasOf(sim)?.autonomia ?? 1) >= 2 ? 1 : 0,
    });
    this.tratos.push({ card, c: v.c, a: v.a, k, voz: voz.person, nivel: voz.nivel, props });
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
    if (!this.aceptar(tr, p) && v) {
      this.sim.say(TRATO.yaNo(this.nombre(tr.voz)));
      v.card = this.abrir(v, this.voz(), TRATO.textoOtra(clan.name));
    }
    return true;
  }

  private aceptar(tr: Trato, p: Propuesta): boolean {
    const sim = this.sim;
    // Lo que se da tiene que estar todavía (y fuera de Nunca y de la reserva).
    const ex = this.fuente.existencias();
    const pide = new Map<Cat, number>();
    for (const l of p.damos) pide.set(l.cat, (pide.get(l.cat) ?? 0) + 1);
    for (const [cat, lotes] of pide) {
      const e = ex.find((q) => q.cat === cat);
      if (!e || this.apartado(e) < lotes) return false;
    }
    for (const l of p.damos) {
      if (!this.fuente.sacar(l.cat, l.n)) return false;
      const h = tr.c * NUM_CATS + l.cat;
      this.hz[h] = Math.min(255, this.hz[h] + 1);
      this.stats.dados[l.cat]++;
    }
    for (const l of p.recibimos) this.fuente.poner(l.cat, l.n);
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
    sim.say(TRATO.hecho(this.nombre(tr.voz), clan, damos, recibimos));
    if (primero) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: tr.voz, s: "trato:primero", x: TRATO.cronicaPrimero(sim.names[tr.voz] ?? "Alguien", clan, damos, recibimos) });
    this.version++;
    return true;
  }

  /** El regalo de bienvenida: un lote chico de lo apartado que menos vale (nunca comida, nunca de Nunca). */
  private bienvenida(c: number, voz: Voz): void {
    const ex = this.fuente.existencias();
    let elegido: Existencia | null = null;
    for (const e of ex)
      if (e.cat !== Cat.Comida && this.apartado(e) > 0 && (!elegido || CATS[e.cat].lote * CATS[e.cat].valor < CATS[elegido.cat].lote * CATS[elegido.cat].valor)) elegido = e;
    if (!elegido) return;
    const cat = elegido.cat;
    const n = CATS[cat].lote;
    if (!this.fuente.sacar(cat, n)) return;
    const clan = this.world.world.clans[c];
    const l = lineaDamos(cat, n, this.bioma(c), clan.values, this.hz[c * NUM_CATS + cat]);
    this.reg[c] = 1;
    this.fav[c] += l.v;
    this.world.relate(c, 2);
    const que = cantidad(cat, n);
    this.sim.say(TRATO.bienvenida(this.nombre(voz.person), clan.name, que));
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: voz.person, s: "trato:bienvenida", x: TRATO.cronicaBienvenida(this.sim.names[voz.person] ?? "Alguien", clan.name, que) });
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
    if (sim.tick % TICKS_PER_SEASON < TICKS_PER_DAY)
      for (let c = 0; c < this.fav.length; c++) {
        if (this.world.relation[c] < 15 || this.fav[c] === 0) continue;
        this.fav[c] -= Math.trunc(this.fav[c] / 5);
        if (Math.abs(this.fav[c]) < 3) this.fav[c] = 0;
      }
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
      const porque = l.cl.map((c) => clausulaTexto(c, l.cat, clan.name));
      porque.push(`= ${l.v}`);
      return { cat: l.cat, icono: CATS[l.cat].icono, texto: cantidad(l.cat, l.n), valor: l.v, porque };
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
      voz: { nombre: sim.names[tr.voz] ?? voz, nivel: tr.nivel, mandato: "lo justo", person: tr.voz },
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
      acampan: this.world.visitors.filter((v) => v.k === 0).map((v) => ({ clan: v.c, nombre: this.world.world.clans[v.c].name, puedeTratar: v.card === -1 && (this.cargas.get(`${v.c}:${v.a}`) ?? 0) > 0, card: v.card })),
    };
  }

  /** Lo que traen en sus mantas (categorías de su tierra), para el dibujo del campamento. */
  mantas(c: number): number[] {
    return [...(TIENE_DE(this.bioma(c)))];
  }

  /** La cuenta de favores de un clan, en palabras (para su ficha). */
  cuentaDe(c: number): string {
    const cuenta = this.sim.saber?.unlocked("conteo") ?? true;
    return cuentaTexto(this.fav[c]) + (cuenta && this.fav[c] ? ` (${this.fav[c] > 0 ? "+" : ""}${this.fav[c]})` : "");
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
    };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.f !== FORMAT) return; // otro formato: empieza de cero
    const n = this.fav.length;
    if (d.fav?.length !== n || d.hz?.length !== n * NUM_CATS || d.reg?.length !== n) return;
    this.fav.set(d.fav);
    this.hz.set(d.hz);
    this.reg.set(d.reg);
    this.nunca = d.nunca | 0;
    this.piedra = Array.isArray(d.piedra) ? { pos: d.piedra[0], estado: d.piedra[1], t: d.piedra[2], word: String(d.piedra[3] ?? ""), gloss: String(d.piedra[4] ?? "") } : null;
    this.noaqui = Array.isArray(d.noaqui) ? d.noaqui.filter(Number.isInteger) : [];
    this.tratos = Array.isArray(d.tratos) ? d.tratos : [];
    this.cargas = new Map(Array.isArray(d.cargas) ? d.cargas : []);
    this.primera = d.primera === 1;
    this.primeraCarta = Number.isInteger(d.pc) ? d.pc : -1;
    if (d.st && Array.isArray(d.st.dados)) this.stats = d.st;
  }
}

const TIENE_DE = (bioma: number): readonly Cat[] => TIENE[bioma] ?? [];

/** "10 de piedra y 1 herramienta de piedra". */
function lista(ls: readonly Linea[]): string {
  const por = new Map<Cat, number>();
  for (const l of ls) por.set(l.cat, (por.get(l.cat) ?? 0) + l.n);
  const t = [...por].map(([cat, n]) => cantidad(cat, n));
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
}

export interface TratoSlow {
  piedra: { x: number; y: number; z: number; estado: number; nombre: string; gloss: string } | null;
  reservas: { cat: number; icono: string; titulo: string; tiene: number; reserva: number; apartado: number; porque: string; nunca: boolean }[];
  acampan: { clan: number; nombre: string; puedeTratar: boolean; card: number }[];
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
  };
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
