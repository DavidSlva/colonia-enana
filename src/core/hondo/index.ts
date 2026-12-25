/**
 * Fase 10, tramo 10f, "Lo hondo" (docs/diseno.md, fila 10f de "Fase 10: tramos paralelos y sus contratos" y la regla 8
 * de "Varias ciudades y mapas grandes"; decisión "Fase 10, tramo 10f" en docs/decisiones.md). Cimientos 11 (mapas
 * grandes), 16 (lo invisible avisa) y 19 (lo nuevo se ve).
 *
 * Lo que se puede hacer ANTES de la 6c-3 (el mapa real sigue en 128 × 128 × 10): todo esto corre solo en un mapa con
 * niveles hondos (más de NIVELES_HOY), que hoy solo arman las pruebas con `generarMapaHondo` (worldgen-hondo.ts). En la
 * partida real `installHondo` devuelve null: ni bloque, ni flujo, ni sistemas, ni ganchos (el `stateHash` no cambia).
 *
 *  - LAS CAPAS (`HondoHook.capa`, `capas.ts`): `capaDe` del contrato con el Mar de Brasa del lugar (`marDe`, 44 a 52).
 *  - LO ABIERTO (`HondoHook.abiertoHasta`): el nivel más hondo que la colonia cavó. La primera galería de cada capa
 *    honda es un momento (`momentoOtro` de vista.ts), un hecho de la crónica `edad:hondo:<capa>` y `hondo:abierto`.
 *  - LAS CRIATURAS HONDAS (oyelejos y ascuana de "Criaturas", si sus defs existen): al abrir la caverna honda llega un
 *    oyelejos a sus galerías; al llegar a la roca tibia, ascuanas junto al calor. Flujo "hondo" pedido la primera vez.
 *  - LA ROCA TIBIA (`brasa:cerca`, lo invisible avisa): la roca a RADIO_TIBIA del Mar de Brasa (en su nivel, o con la
 *    brasa uno o dos niveles abajo) no se pica sin preguntar. La orden de excavar la deja sin marcar y abre la carta
 *    "La roca está tibia" ("Dejar la roca" / "Picar igual"); las marcas que la colonia pone sola en esa roca se quitan
 *    cada hora y esperan la misma carta. Solo lo confirmado se pica.
 *  - LA BOCA: picar (confirmado) la roca que toca la brasa abre una boca. La carta "La brasa sube por la boca" da los
 *    días de `brasaAvisoDias` (src/content/edades.ts) para "Tapar la boca" (piedra); si no, la brasa llena lo cavado a
 *    BOCA_R de la boca (nunca una casilla con alguien encima: salen a tiempo).
 *  - LA MINA QUE CRUJE (`mina:cruje`, se ve): desde NIVEL_CRUJE, un vano de VANO × VANO casillas abiertas sin una de
 *    roca cruje (la señal, siempre); en calmo y clásico, la carta "La montaña cruje" con `minaCrujeDias` y "Apuntalar"
 *    (un pilar en el medio por PILAR_PIEDRA). Si nada lo sostiene al vencer, el techo cae en el centro (roca suelta,
 *    sin tocar a nadie). Sin azar: todo sale de la forma de lo cavado.
 *
 * Bloque "hondo" (JSON, FORMAT 1) desde lo primero que guarda. Lo que no hace todavía (espera la 6c-3 y a 10i) está en
 * docs/diseno.md, "Lo que queda de 10f para la 6c-3".
 */
import type { Sim, Command } from "../sim";
import { Mark, Tile, TILE_INFO, TILE_PAGE_SHIFT } from "../map";
import { Mat } from "../materials";
import { Activity } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import type { SystemsState } from "../systems/state";
import { vistaOf } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { SPECIES, SP_OYELEJOS, SP_ASCUANA } from "../systems/fauna";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { CRIATURA } from "../../content/criaturas";
import { edadesDe, EDADES_POR_DIFICULTAD, type EdadesDificultad } from "../../content/edades";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import {
  HONDO_BLOB, HONDO_STREAM, EDADES_FORMAT, ganchosEdades, publicarEdad, type HondoHook, type Capa, type HechoEdad,
} from "../edades/api";
import { capaDe, capaDeCriatura, marDe, nivelesDe, TIBIA_NIVELES } from "./capas";
import {
  NIVELES_HOY, RADIO_TIBIA, NIVEL_CRUJE, VANO, DERRUMBE_R, PILAR_PIEDRA, BOCA_R, HONDO_TOPE, ASCUANAS_LLEGAN,
  NOMBRE_CAPA, CAPAS_MOMENTO, HONDO_TXT as T, ladoDe,
} from "../../content/hondo";
import { CAPAS } from "../edades/api";

/** Ticks por hora (la pasada de las marcas tibias, las bocas y los crujidos). */
const HORA = TICKS_PER_DAY / 24;
const HORA_OFFSET = 29;
/** Lo hondo se cuenta desde la roca media (nivel 9): cavar más arriba es lo de siempre y no despierta el módulo. */
const NIVEL_ROCA_MEDIA = 9;
export const TIBIA_CARD_SOURCE = "hondo:tibia";
export const BOCA_CARD_SOURCE = "hondo:boca";
export const CRUJE_CARD_SOURCE = "hondo:cruje";
/** Prefijo de sus hechos en la crónica (familia `edad:` del contrato). */
export const HECHO_HONDO = "edad:hondo:";

/** Una boca abierta en el Mar de Brasa: casilla, tick en que sube, carta, si la están tapando. */
export interface Boca { p: number; vence: number; card: number; tapar: boolean }
/** Un vano que cruje: casilla del centro, tick en que cae, carta (−1 si solo la señal). */
export interface Crujido { c: number; vence: number; card: number }

interface Bloque {
  v: number;
  ab: number;
  cap: number;
  tib: number;
  cr: number;
  ok: number[];
  ask: [number, number][];
  askCard: number;
  bocas: [number, number, number, number][];
  cruj: [number, number, number][];
}

export class Hondo implements HondoHook {
  readonly sim: Sim;
  readonly mar: number;
  readonly dif: EdadesDificultad;
  /** Calmo: las heridas de lo hondo son leves (6c-3, tajada 3). */
  private readonly calmo: boolean;
  /** Nivel más hondo cavado por la colonia desde la roca media (−1 si todavía nada: lo de arriba es el mapa de hoy). */
  abierto = -1;
  /** Capas ya abiertas (bit por índice de CAPAS). */
  capas = 0;
  /** Si ya llegó a la roca tibia (0/1). */
  tibiaVista = 0;
  /** Criaturas hondas ya traídas (bit 0 oyelejos, bit 1 ascuana). */
  criaturas = 0;
  /** Casillas de roca tibia que el jugador confirmó picar. */
  readonly ok = new Set<number>();
  /** Casillas que esperan la carta "La roca está tibia": [casilla, marca]. */
  ask: [number, number][] = [];
  askCard = -1;
  bocas: Boca[] = [];
  crujidos: Crujido[] = [];
  version = 0;
  private activo = false;

  constructor(sim: Sim, dificultad?: string) {
    this.sim = sim;
    this.mar = marDe(sim.site);
    this.dif = edadesDe(dificultad);
    this.calmo = this.dif === EDADES_POR_DIFICULTAD.calmo;
  }

  private activar(): void {
    if (this.activo) return;
    this.activo = true;
    this.sim.saveHooks.set(HONDO_BLOB, () => this.serialize());
  }

  // ---------------------------------------------------------------- el gancho del contrato

  capa(z: number): Capa {
    return capaDe(z, this.mar);
  }
  abiertoHasta(): number {
    return this.abierto;
  }

  // ---------------------------------------------------------------- la brasa y la roca tibia

  /** ¿Es roca tibia? Sólida y cavable, con brasa a RADIO_TIBIA en su nivel o a uno o dos niveles abajo (radio 1). */
  tibia(i: number): boolean {
    const m = this.sim.map;
    if (!TILE_INFO[m.tiles[i]].solid || m.digTimeAt(i) <= 0) return false;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    for (let dy = -RADIO_TIBIA; dy <= RADIO_TIBIA; dy++)
      for (let dx = -RADIO_TIBIA; dx <= RADIO_TIBIA; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Brasa) return true;
    for (let dz = 1; dz <= TIBIA_NIVELES; dz++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (m.inBounds(x + dx, y + dy, z + dz) && m.tiles[m.idx(x + dx, y + dy, z + dz)] === Tile.Brasa) return true;
    return false;
  }

  /** ¿Toca la brasa? (al lado en su nivel o justo debajo): picarla abre una boca. */
  toca(i: number): boolean {
    const m = this.sim.map;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    const nb: [number, number, number][] = [[x - 1, y, z], [x + 1, y, z], [x, y - 1, z], [x, y + 1, z], [x, y, z + 1]];
    return nb.some(([a, b, c]) => m.inBounds(a, b, c) && m.tiles[m.idx(a, b, c)] === Tile.Brasa);
  }

  /** Después de una orden "designate": lo tibio sin confirmar se desmarca y espera la carta (con `wet`, se confirma). */
  onDesignate(c: Extract<Command, { type: "designate" }>): void {
    const m = this.sim.map;
    const z = c.z;
    if (!Number.isInteger(z) || z < 0 || z >= m.d) return;
    const plane = m.w * m.h;
    const y0 = Math.max(0, Math.min(c.y0, c.y1)), y1 = Math.min(m.h - 1, Math.max(c.y0, c.y1));
    const x0 = Math.max(0, Math.min(c.x0, c.x1)), x1 = Math.min(m.w - 1, Math.max(c.x0, c.x1));
    const dentro = (i: number) => m.zOf(i) === z && m.xOf(i) >= x0 && m.xOf(i) <= x1 && m.yOf(i) >= y0 && m.yOf(i) <= y1;
    if (c.mark === Mark.None) {
      const antes = this.ask.length;
      this.ask = this.ask.filter(([i]) => !dentro(i));
      for (const i of [...this.ok]) if (dentro(i)) this.ok.delete(i);
      if (antes !== this.ask.length) {
        this.version++;
        if (!this.ask.length) this.cerrarAsk();
      }
      return;
    }
    const nuevas: [number, number][] = [];
    const mirar = (i: number) => {
      const mk = m.marks[i];
      if ((mk !== Mark.Dig && mk !== Mark.Stair) || this.ok.has(i) || !this.tibia(i)) return;
      if (c.wet) {
        this.activar();
        this.ok.add(i);
        return;
      }
      m.clearMark(i);
      if (!this.ask.some(([k]) => k === i)) nuevas.push([i, mk]);
    };
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = m.idx(x, y, z);
        mirar(i);
        if (c.mark === Mark.Stair && i + plane < m.size) mirar(i + plane);
      }
    if (nuevas.length) this.preguntar(nuevas);
  }

  /** Cada hora: las marcas de excavar que alguien (la colonia sola) puso en roca tibia sin confirmar esperan la carta. */
  barrerTibias(): void {
    const m = this.sim.map;
    if (this.abierto < this.mar - TIBIA_NIVELES - RADIO_TIBIA - 1) return; // nadie llegó cerca del mar todavía
    const plane = m.w * m.h;
    const z0 = Math.max(NIVELES_HOY, this.mar - TIBIA_NIVELES), z1 = Math.min(m.d - 1, this.mar);
    if (z0 > z1) return;
    const nuevas: [number, number][] = [];
    const ini = z0 * plane, fin = (z1 + 1) * plane;
    for (let p = ini >>> TILE_PAGE_SHIFT; p <= (fin - 1) >>> TILE_PAGE_SHIFT; p++) {
      if (m.markHint[p] === 0) continue;
      const a = Math.max(ini, p << TILE_PAGE_SHIFT), b = Math.min(fin, (p + 1) << TILE_PAGE_SHIFT);
      for (let i = a; i < b; i++) {
        const mk = m.marks[i];
        if ((mk !== Mark.Dig && mk !== Mark.Stair) || this.ok.has(i) || !this.tibia(i)) continue;
        m.clearMark(i);
        if (!this.ask.some(([k]) => k === i)) nuevas.push([i, mk]);
      }
    }
    if (nuevas.length) this.preguntar(nuevas);
  }

  private preguntar(nuevas: [number, number][]): void {
    this.activar();
    const sim = this.sim;
    const m = sim.map;
    const primera = this.ask.length === 0 && this.askCard < 0;
    this.ask.push(...nuevas);
    this.version++;
    const i = this.ask[0][0];
    const z = m.zOf(i);
    const texto = T.tibiaTexto(this.ask.length, z, ladoDe(m.xOf(i), m.yOf(i), m.w, m.h));
    const card = this.askCard >= 0 ? sim.cards.find((c) => c.id === this.askCard) : undefined;
    if (card) card.text = texto;
    else this.askCard = sim.addCard({ title: T.tibiaTitulo, text: texto, options: [...T.tibiaOpciones], auto: 0, gravity: "amenaza", cause: T.tibiaCausa, source: TIBIA_CARD_SOURCE, lugar: i });
    if (primera) {
      this.publicar("brasa:cerca", nuevas[0][0], -1, T.tibiaCausa);
      if (!(this.tibiaVista & 2)) {
        this.tibiaVista |= 2;
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `${HECHO_HONDO}tibia`, x: T.tibiaCronica(z) });
      }
    }
  }

  private cerrarAsk(): void {
    if (this.askCard < 0) return;
    const id = this.askCard;
    this.askCard = -1;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  /** Confirma picar la casilla tibia i (y la vuelve a marcar). */
  confirmar(i: number, mark: number = Mark.Dig): void {
    const m = this.sim.map;
    if (i < 0 || i >= m.size) return;
    this.activar();
    this.ok.add(i);
    this.ask = this.ask.filter(([k]) => k !== i);
    if (m.marks[i] === Mark.None && m.digTimeAt(i) > 0) m.setMark(i, mark === Mark.Stair ? Mark.Stair : Mark.Dig);
    this.version++;
  }

  onChoose(card: number, option: number): void {
    const sim = this.sim;
    if (card === this.askCard) {
      this.askCard = -1;
      const lista = this.ask;
      this.ask = [];
      if (option === 1) {
        for (const [i, mk] of lista) this.confirmar(i, mk);
        sim.say(T.tibiaSi(lista.length));
      } else sim.say(T.tibiaNo);
      this.version++;
      return;
    }
    const b = this.bocas.find((x) => x.card === card);
    if (b) {
      b.card = -1;
      if (option === 0) {
        if (sim.stock.stone >= 1) b.tapar = true;
        else sim.say(T.bocaSinPiedra);
      }
      this.version++;
      this.hora();
      return;
    }
    const cj = this.crujidos.find((x) => x.card === card);
    if (cj) {
      cj.card = -1;
      if (option === 0) this.apuntalar(cj);
      this.version++;
    }
  }

  // ---------------------------------------------------------------- lo cavado

  /** Se cavó la casilla i (digHook) por el agente a. */
  dug(i: number, a: number): void {
    const m = this.sim.map;
    const z = m.zOf(i);
    if (z > this.abierto && z >= NIVEL_ROCA_MEDIA) this.abrir(z, i, a);
    if (this.ok.delete(i)) {
      this.activar();
      if (this.toca(i)) this.abrirBoca(i);
    }
    if (z >= NIVEL_CRUJE) this.mirarVano(i);
  }

  private abrir(z: number, i: number, a: number): void {
    const sim = this.sim;
    this.abierto = z;
    this.activar();
    this.version++;
    const p = a >= 0 && a < sim.agents.count ? sim.agents.nameId[a] : -1;
    // Las capas que esta galería alcanzó por primera vez (si se saltó alguna, se cuenta solo la más honda).
    let honda: Capa | null = null;
    for (const capa of CAPAS_MOMENTO) {
      const k = CAPAS.indexOf(capa);
      if (this.capas & (1 << k) || nivelesDe(capa, this.mar, sim.map.d)[0] > z) continue;
      this.capas |= 1 << k;
      honda = capa;
    }
    if (honda) {
      const capa = honda;
      const nombre = NOMBRE_CAPA[capa];
      sim.say(T.abierto(nombre, z));
      vistaOf(sim)?.momentoOtro(`${HECHO_HONDO}${capa}`, nombre.slice(0, 32), T.abierto(nombre, z).slice(0, 120), p, i);
      const quien = p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien";
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: capa === "caverna_honda" || capa === "mar_de_brasa" ? 3 : 2, a: p >= 0 ? p : undefined, s: `${HECHO_HONDO}${capa}`, x: T.abiertoCronica(nombre, z, quien) });
      this.publicar("hondo:abierto", i, p, T.abiertoCausa(nombre, z));
    }
    if (this.capas & (1 << CAPAS.indexOf("caverna_honda"))) this.traer(SP_OYELEJOS, 1);
    if (!(this.tibiaVista & 1) && z >= this.mar - TIBIA_NIVELES) {
      this.tibiaVista |= 1;
      sim.say(T.abiertoBrasa(z));
      this.publicar("brasa:cerca", i, p, T.tibiaCausa);
      this.traer(SP_ASCUANA, ASCUANAS_LLEGAN);
    }
  }

  // ---------------------------------------------------------------- la boca

  private abrirBoca(i: number): void {
    const sim = this.sim;
    if (this.bocas.length >= HONDO_TOPE || this.bocas.some((b) => b.p === i)) return;
    const dias = Math.max(1, this.dif.brasaAvisoDias);
    const z = sim.map.zOf(i);
    const card = sim.addCard({ title: T.bocaTitulo, text: T.bocaTexto(z, dias), options: [...T.bocaOpciones], auto: 0, gravity: "amenaza", cause: T.bocaCausa, source: BOCA_CARD_SOURCE, lugar: i });
    this.bocas.push({ p: i, vence: sim.tick + dias * TICKS_PER_DAY, card, tapar: false });
    this.publicar("brasa:cerca", i, -1, T.bocaCausa);
    this.version++;
  }

  /** Casillas con alguien vivo encima. */
  private ocupadas(): Set<number> {
    const ag = this.sim.agents;
    const s = new Set<number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== 0 && ag.activity[a] !== Activity.Dead) s.add(ag.pos[a]);
    return s;
  }

  private subir(b: Boca): void {
    const sim = this.sim;
    const m = sim.map;
    const occ = this.ocupadas();
    const x0 = m.xOf(b.p), y0 = m.yOf(b.p), z = m.zOf(b.p);
    let n = 0;
    let salvados = 0;
    for (let dy = -BOCA_R; dy <= BOCA_R; dy++)
      for (let dx = -BOCA_R; dx <= BOCA_R; dx++) {
        if (!m.inBounds(x0 + dx, y0 + dy, z)) continue;
        const j = m.idx(x0 + dx, y0 + dy, z);
        if (!m.walkable(j) || m.tiles[j] === Tile.Stair) continue;
        if (occ.has(j)) {
          salvados++;
          continue;
        }
        m.setTile(j, Tile.Brasa);
        m.setMat(j, Mat.RocaBrasa);
        m.clearMark(j);
        n++;
      }
    const heridos = this.herir(b.p, BOCA_R, "quemadura", T.bocaOrigen(z), [T.cadenaAviso(Math.max(1, this.dif.brasaAvisoDias)), T.cadenaBoca], "brasa:cerca");
    sim.say(T.bocaSube(z, n) + (heridos ? T.bocaQuemados(heridos) : salvados ? T.bocaSalvados(salvados) : ""));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `${HECHO_HONDO}boca`, n, x: T.bocaCronica(z, n) });
  }

  /**
   * Las heridas de lo hondo (6c-3, tajada 3; punto 4 de "Lo que queda de 10f"): quien quedó en el cuadrado de radio `r`
   * alrededor de `c` (en su nivel) cuando la brasa sube o el techo cae se lleva su herida, con su clase (la enfermería
   * la lee); grave salvo en calmo (la red de seguridad la baja como siempre). Con `hondoMata` (desquiciado), quien está
   * en la casilla misma muere, sin azar, y el hecho publicado lleva la cadena. Devuelve los nombres ("" si nadie).
   */
  private herir(c: number, r: number, clase: "quemadura" | "hueso", origen: string, cadena: string[], hecho: HechoEdad): string {
    const sim = this.sim;
    const m = sim.map;
    const ctx = eventsOf(sim)?.ctx;
    const ag = sim.agents;
    const x0 = m.xOf(c), y0 = m.yOf(c), z = m.zOf(c);
    const nombres: string[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === 0 || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      if (m.zOf(p) !== z || Math.abs(m.xOf(p) - x0) > r || Math.abs(m.yOf(p) - y0) > r) continue;
      const persona = ag.nameId[a];
      const nombre = sim.names[persona] ?? "alguien";
      nombres.push(nombre);
      if (!ctx) continue;
      if (this.dif.hondoMata && !ctx.safetyNet && p === c && ctx.hooks.kill) {
        ctx.hooks.kill(a, "un accidente", origen);
        publicarEdad(sim, { k: hecho, tick: sim.tick, persona, casilla: c, ciudad: 0, causa: origen, cadena: [...cadena, T.cadenaMuere(nombre)].map((x) => ({ hecho: -1, causa: x })) });
        continue;
      }
      injure(ctx, persona, !this.calmo, origen, clase);
    }
    if (!nombres.length) return "";
    return nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
  }

  // ---------------------------------------------------------------- la mina que cruje

  /** El primer vano de VANO × VANO abierto que contiene i (su centro), o −1. */
  vanoEn(i: number): number {
    const m = this.sim.map;
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    for (let oy = y - VANO + 1; oy <= y; oy++)
      for (let ox = x - VANO + 1; ox <= x; ox++) {
        if (ox < 0 || oy < 0 || ox + VANO > m.w || oy + VANO > m.h) continue;
        if (this.abiertoVano(ox, oy, z)) return m.idx(ox + (VANO >> 1), oy + (VANO >> 1), z);
      }
    return -1;
  }

  private abiertoVano(ox: number, oy: number, z: number): boolean {
    const m = this.sim.map;
    for (let yy = oy; yy < oy + VANO; yy++) for (let xx = ox; xx < ox + VANO; xx++) if (!m.walkable(m.idx(xx, yy, z))) return false;
    return true;
  }

  /** Si el vano centrado en c sigue abierto (nadie lo sostiene). */
  sigueAbierto(c: number): boolean {
    const m = this.sim.map;
    const h = VANO >> 1;
    const ox = m.xOf(c) - h, oy = m.yOf(c) - h;
    return ox >= 0 && oy >= 0 && ox + VANO <= m.w && oy + VANO <= m.h && this.abiertoVano(ox, oy, m.zOf(c));
  }

  private mirarVano(i: number): void {
    const sim = this.sim;
    const m = sim.map;
    const c = this.vanoEn(i);
    if (c < 0 || this.crujidos.length >= HONDO_TOPE) return;
    const z = m.zOf(c);
    if (this.crujidos.some((k) => m.zOf(k.c) === z && Math.max(Math.abs(m.xOf(k.c) - m.xOf(c)), Math.abs(m.yOf(k.c) - m.yOf(c))) < VANO)) return;
    this.activar();
    const dias = this.dif.minaCrujeDias;
    const card = dias > 0
      ? sim.addCard({ title: T.crujeTitulo, text: T.crujeTexto(z, dias), options: [...T.crujeOpciones], auto: 0, gravity: "amenaza", cause: T.crujeCausa(VANO), source: CRUJE_CARD_SOURCE, lugar: c })
      : -1;
    sim.say(T.crujeSenal(z));
    this.crujidos.push({ c, vence: sim.tick + Math.max(1, dias) * TICKS_PER_DAY, card });
    this.publicar("mina:cruje", c, -1, T.crujeCausa(VANO));
    this.version++;
  }

  private apuntalar(cj: Crujido): void {
    const sim = this.sim;
    const m = sim.map;
    if (sim.stock.stone < PILAR_PIEDRA) {
      sim.say(T.crujeSinPiedra);
      return;
    }
    const occ = this.ocupadas();
    const x = m.xOf(cj.c), y = m.yOf(cj.c), z = m.zOf(cj.c);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const j = m.idx(x + dx, y + dy, z);
      if (occ.has(j) || m.tiles[j] === Tile.Stair || !m.walkable(j)) continue;
      sim.stock.stone -= PILAR_PIEDRA;
      m.setTile(j, Tile.Rock);
      m.clearMark(j);
      this.crujidos = this.crujidos.filter((k) => k !== cj);
      sim.say(T.crujePilar(z));
      this.version++;
      return;
    }
  }

  private caer(cj: Crujido): void {
    const sim = this.sim;
    const m = sim.map;
    const occ = this.ocupadas();
    const x = m.xOf(cj.c), y = m.yOf(cj.c), z = m.zOf(cj.c);
    let n = 0;
    let salvados = 0;
    for (let dy = -DERRUMBE_R; dy <= DERRUMBE_R; dy++)
      for (let dx = -DERRUMBE_R; dx <= DERRUMBE_R; dx++) {
        const j = m.idx(x + dx, y + dy, z);
        if (!m.walkable(j) || m.tiles[j] === Tile.Stair) continue;
        if (occ.has(j)) {
          salvados++;
          continue;
        }
        m.setTile(j, Tile.Rock);
        m.clearMark(j);
        n++;
      }
    const heridos = this.herir(cj.c, DERRUMBE_R, "hueso", T.derrumbeOrigen(z), [T.cadenaAviso(Math.max(1, this.dif.minaCrujeDias)), T.cadenaCruje], "mina:cruje");
    sim.say(T.derrumbe(z, n) + (heridos ? T.derrumbeHeridos(heridos) : salvados ? T.derrumbeSalvados(salvados) : ""));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `${HECHO_HONDO}derrumbe`, n, x: T.derrumbeCronica(z) });
  }

  // ---------------------------------------------------------------- cada hora

  hora(): void {
    const sim = this.sim;
    this.barrerTibias();
    if (this.bocas.length) {
      const occ = this.ocupadas();
      const quedan: Boca[] = [];
      for (const b of this.bocas) {
        const m = sim.map;
        if (m.tiles[b.p] === Tile.Brasa || !m.walkable(b.p)) continue; // ya cerrada o ya subió
        if (b.tapar && !occ.has(b.p) && sim.stock.stone >= 1) {
          sim.stock.stone -= 1;
          m.setTile(b.p, Tile.Rock);
          m.setMat(b.p, Mat.RocaBrasa);
          m.clearMark(b.p);
          sim.say(T.bocaTapada(m.zOf(b.p)));
          this.cerrarCarta(b.card);
          continue;
        }
        if (sim.tick >= b.vence) {
          this.cerrarCarta(b.card);
          this.subir(b);
          continue;
        }
        quedan.push(b);
      }
      if (quedan.length !== this.bocas.length) this.version++;
      this.bocas = quedan;
    }
    if (this.crujidos.length) {
      const quedan: Crujido[] = [];
      for (const cj of this.crujidos) {
        if (!this.sigueAbierto(cj.c)) {
          this.cerrarCarta(cj.card);
          sim.say(T.crujeAguanta(sim.map.zOf(cj.c)));
          continue;
        }
        if (sim.tick >= cj.vence) {
          this.cerrarCarta(cj.card);
          this.caer(cj);
          continue;
        }
        quedan.push(cj);
      }
      if (quedan.length !== this.crujidos.length) this.version++;
      this.crujidos = quedan;
    }
  }

  private cerrarCarta(id: number): void {
    if (id < 0) return;
    this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }

  // ---------------------------------------------------------------- las criaturas hondas

  /** Trae `n` de la especie a su capa (si su def existe y no hay ninguna), lejos de los colonos. */
  private traer(sp: number, n: number): void {
    const sim = this.sim;
    const bit = sp === SP_OYELEJOS ? 1 : 2;
    if (this.criaturas & bit) return;
    this.criaturas |= bit;
    const sa = stoneAgeOf(sim);
    if (!sa || !CRIATURA[sp] || !SPECIES[sp]) return;
    const f = sa.fauna;
    if (f.countOf(sp) > 0) return;
    const r = capaDeCriatura(sp, this.mar, sim.map.d);
    if (!r || r[0] > r[1]) return;
    const m = sim.map;
    const rng = sim.stream(HONDO_STREAM);
    const occ = this.ocupadas();
    const lejos = (i: number) => {
      for (const o of occ) if (m.zOf(o) === m.zOf(i) && Math.max(Math.abs(m.xOf(o) - m.xOf(i)), Math.abs(m.yOf(o) - m.yOf(i))) <= 8) return false;
      return true;
    };
    let puestos = 0;
    // La ascuana busca primero la roca tibia (el calor de la brasa); si no hay hueco ahí, la caverna honda.
    const tibia0 = Math.max(r[0], this.mar - TIBIA_NIVELES);
    for (let t = 0; t < 256 && puestos < n; t++) {
      const z0 = sp === SP_ASCUANA && t < 128 ? tibia0 : r[0];
      const z = z0 + rng.int(r[1] - z0 + 1);
      const i = m.idx(1 + rng.int(m.w - 2), 1 + rng.int(m.h - 2), z);
      if (m.tiles[i] !== Tile.Open || !lejos(i)) continue;
      if (f.add(sp, i, sim.tick - FAUNA_GROWN_TICKS) < 0) break;
      if (puestos === 0) sim.say(sp === SP_OYELEJOS ? T.llegaOyelejos(z) : T.llegaAscuana(z));
      puestos++;
    }
  }

  // ---------------------------------------------------------------- lo que se cuenta

  private publicar(k: HechoEdad, casilla: number, persona: number, causa: string): void {
    publicarEdad(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: EDADES_FORMAT,
      ab: this.abierto,
      cap: this.capas,
      tib: this.tibiaVista,
      cr: this.criaturas,
      ok: [...this.ok].sort((x, y) => x - y),
      ask: this.ask.map(([i, mk]) => [i, mk]),
      askCard: this.askCard,
      bocas: this.bocas.map((x) => [x.p, x.vence, x.card, x.tapar ? 1 : 0]),
      cruj: this.crujidos.map((x) => [x.c, x.vence, x.card]),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(b));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Bloque>;
    if (!o || o.v !== EDADES_FORMAT) throw new Error("hondo: bloque dañado");
    const size = this.sim.map.size;
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const okI = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    const filas = (x: unknown, n: number) => (Array.isArray(x) ? (x as number[][]).filter((r) => Array.isArray(r) && r.length >= n && r.every((v) => typeof v === "number") && okI(r[0])) : []);
    this.abierto = num(o.ab, -1);
    this.capas = num(o.cap, 0);
    this.tibiaVista = num(o.tib, 0);
    this.criaturas = num(o.cr, 0);
    this.ok.clear();
    for (const i of Array.isArray(o.ok) ? o.ok : []) if (okI(i)) this.ok.add(i);
    this.ask = filas(o.ask, 2).map((r) => [r[0], r[1]] as [number, number]);
    this.askCard = num(o.askCard, -1);
    this.bocas = filas(o.bocas, 4).map((r) => ({ p: r[0], vence: r[1], card: r[2], tapar: r[3] === 1 }));
    this.crujidos = filas(o.cruj, 3).map((r) => ({ c: r[0], vence: r[1], card: r[2] }));
    this.activar();
  }
}

const modulos = new WeakMap<Sim, Hondo>();

export function hondoOf(sim: Sim): Hondo | undefined {
  return modulos.get(sim);
}

/** Si el mapa tiene niveles hondos (debajo de los NIVELES_HOY del mapa de hoy). */
export function hayHondo(sim: Sim): boolean {
  return sim.map.d > NIVELES_HOY;
}

/**
 * Instala lo hondo (al final de registerSystems, en el orden de la fase 10: metal, carros, escrito, fuerza, mercado,
 * hondo, gremios, rarezas). Perezoso: sin niveles hondos en el mapa (la partida de hoy, 128 × 128 × 10) queda dormido
 * (6c-3) y no toca nada hasta que se abre el fondo; en un mapa de menos niveles devuelve null. Con ellos: encadena `st.digHook`, oye "designate" y "choose", pone `HondoHook` en `ganchosEdades(sim)`
 * y una pasada por hora (marcas tibias, bocas, crujidos). El bloque nace con lo primero que guarda.
 */
export function installHondo(sim: Sim, st: SystemsState, dificultad?: string): Hondo | null {
  const blob = sim.restoreBlobs?.[HONDO_BLOB];
  if (blob) delete sim.restoreBlobs![HONDO_BLOB];
  // Fase 6c-3: el mapa de hoy (10 niveles) puede crecer hacia abajo ("el fondo se abre al bajar", src/core/marco). Ahí
  // se instala dormido, en su lugar de siempre (el mismo orden de sistemas que al cargar el mapa ya crecido): no hace
  // nada, no guarda ni pone su gancho hasta que el marco lo despierta (`despertar`) al abrir el fondo.
  if (!hayHondo(sim) && sim.map.d !== NIVELES_HOY) return null;
  const h = new Hondo(sim, dificultad);
  if (blob) h.restore(blob);
  if (hayHondo(sim)) {
    modulos.set(sim, h);
    ganchosEdades(sim).hondo = h;
  } else dormidos.set(sim, h);
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    if (hayHondo(sim)) h.dug(i, a);
  };
  sim.onCommand("designate", (_s, c: Command) => {
    if (c.type === "designate" && hayHondo(sim)) h.onDesignate(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose" && hayHondo(sim)) h.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "hondo", period: HORA, offset: HORA_OFFSET, run: () => (hayHondo(sim) ? h.hora() : undefined) });
  return h;
}

/** Fase 6c-3: el fondo se abrió debajo del nivel 10 (src/core/marco): lo hondo dormido se despierta y pone su gancho. */
export function despertarHondo(sim: Sim): void {
  const h = dormidos.get(sim);
  if (!h || !hayHondo(sim)) return;
  dormidos.delete(sim);
  modulos.set(sim, h);
  ganchosEdades(sim).hondo = h;
}

/** Lo hondo instalado dormido en un mapa de NIVELES_HOY niveles (6c-3): `hondoOf` no lo da hasta despertar. */
const dormidos = new WeakMap<Sim, Hondo>();
