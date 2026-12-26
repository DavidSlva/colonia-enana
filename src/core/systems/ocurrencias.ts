/**
 * Enanos que trabajan solos, tramo 8: "Ocurrencias y modos" (docs/diseno.md, "Enanos que trabajan solos (autonomía)",
 * tabla "Modos y eras"; decisión "Autonomía, tramo 8 …" en docs/decisiones.md; cimientos 12, 13 (h), 16 y 18).
 *
 * Alguien con carácter empieza algo sin preguntar. Como mucho una por estación, desde "Hacen mucho":
 *  - CALMO la propone (carta "Que lo haga" / "Mejor no"; sola, "Mejor no") y, con tu sí, la hace sin daño.
 *  - CLÁSICO la hace sin daño (carta informativa con su "¿Por qué?").
 *  - DESQUICIADO (id "caotico") le puede salir mal; todo desenlace malo dice su causa (carta, barra y crónica) y queda
 *    en `danos`.
 * Las cinco de la Piedra Viva (src/content/ocurrencias.ts) usan lo que ya existe: marcas de excavar del sistema (el
 * mirador), losas y columna de construir.ts, pensamientos y opiniones de people/, `injure` y la crónica. Las que
 * levantan una obra grande (la torre, el monumento) van por `motorObras`, que conecta el tramo 7 al instalar: el motor
 * (`systems/obras-grandes.ts`) las abre con `pedirObra` y solo en "Máxima libertad" (`motorPuede` dice si hoy las
 * tomaría; por debajo, ni se ofrecen y la partida es la de antes). Con el motor se convive así: una ocurrencia nunca elige ni quita una
 * casilla marcada por una obra larga (`ajenas`).
 *
 * LA CAVERNA QUE ABRIÓ EL MIRADOR (solo Desquiciado; decisión "Autonomía, tramo 8: la caverna que abre el mirador tiene
 * consecuencias", 2026-12-25): al abrirse, se tira qué hay detrás (PCT_CAV_AGUA: el agua de una charca de la caverna;
 * PCT_CAV_BICHOS: lo que vive ahí; el resto, nada más). La carta de la caverna y la barra dicen la señal (se oye agua,
 * algo rasca) y AVISO_CAVERNA_DIAS días después pasa, salvo que la boca ya no comunique la caverna con la colonia (un
 * muro): el agua entra por `AguaObras.abrirFiltracion` (la misma filtración de siempre, con "Tapar la grieta") y las
 * criaturas son la fauna de caverna de siempre (`stoneage`, según `faunaPlan`: el tragaluz si el lugar lo tiene, si no
 * trotahongos), que después se mueven y atacan como siempre. Se guarda en `cv` (solo mientras espera).
 *
 * PELEAS POR UN LUGAR: si otro adulto con otra ocurrencia quiere el mismo lugar, `decidirDisputa` (pura) dice qué
 * pasa en cada modo; `Ocurrencias.disputa` es también el gancho para las obras grandes del tramo 7 en Desquiciado.
 *
 * Azar solo del flujo propio "ocurrencias", pedido solo al tirar (sin tirada no existe y no mueve la huella). Bloque
 * propio "ocurrencias" (JSON, FORMAT 1) solo desde la primera ocurrencia. Nada del tamaño del mapa: las salas hechas de
 * la cava y una ventana chica alrededor de cada una. `registerSystems(sim, { ocurrencias: false })` no lo instala.
 */
import { salasOf } from "./salas";
import { Activity, Tier } from "../agents";
import { Tile, Mark, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import type { PathFinder } from "../path";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { People } from "../people";
import { F, NUM_FACETS } from "../people/data";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { obrasOf } from "./obras";
import { cavaOf, cavaFoodDays } from "./cava";
import { construirOf } from "./construir";
import { stoneAgeOf } from "./stoneage";
import { vistaOf } from "./vista";
import { planoOf } from "./plano";
import { zonasOf } from "../zonas";
import { obrasGrandesOf } from "./obras-grandes";
import { defensaOf } from "../defensa";
import { dificultadDeSim } from "../enfermeria/muerte";
import { Autonomia } from "../../content/obras";
import { SalaTipo } from "../../content/cava";
import { COMIDA_DIAS } from "./autonomia";
import { aguaOf } from "./agua";
import { SPECIES, SP_TRAGALUZ, SP_TROTAHONGO, faunaPlan } from "./fauna";
import { FAUNA_ARRIVE_PCT, FAUNA_GROWN_TICKS } from "./tuning";
import { OCURRENCIAS, OCURRENCIAS_OBRA_GRANDE, OCU, POR_RASGO, type OcurrenciaId, type OcurrenciaDef } from "../../content/ocurrencias";
import type { DificultadId } from "../../content/dificultad";
import { conCita } from "../people/citas";

export const OCURRENCIAS_BLOB = "ocurrencias";
const FORMAT = 1;
const FLUJO = "ocurrencias";
/** % por día de que alguien tenga una ocurrencia (si no hubo otra en la estación): ~80 % de las estaciones. */
export const PCT_DIA = 10;
/** % de que salga mal en Desquiciado (más si es impulsivo, menos si es paciente). */
export const PCT_MAL = 40;
/** Rasgo que pide la ocurrencia. */
export const RASGO_MIN = 75;
/** Largo del mirador; días que espera antes de dejarla; distancia de "el mismo lugar". */
const LARGO_MIRADOR = 5;
const DIAS_MAX = 6;
const MISMO_LUGAR = 6;
/** Piedra que se guarda para lo demás (la de la autonomía, tramo 3). */
const RESERVA = 10;
const LOSAS_MAX = 4;
const DIA_OFFSET = 733;
/** La caverna que abre el mirador en Desquiciado: % de que entre el agua, % de que salgan criaturas (el resto, nada). */
export const PCT_CAV_AGUA = 40;
export const PCT_CAV_BICHOS = 35;
/** Días entre la señal (la carta de la caverna) y lo que pasa. */
export const AVISO_CAVERNA_DIAS = 2;
/** Casillas de la caverna que se miran buscando su charca (desde el hueco, caminando). */
const CHARCA_BUSCA = 800;

/** Lo que espera detrás de la caverna abierta (se guarda en `cv`). */
export interface CavPend {
  /** Tick desde el que pasa. */
  t: number;
  k: "agua" | "bichos";
  p: number;
  /** El hueco de la caverna, la boca (punta de la galería) y la charca (agua) o −1. */
  cav: number;
  boca: number;
  src: number;
  /** Especie que sale (bichos) o −1. */
  sp: number;
}

/** Una ocurrencia lista para hacerse (o en curso). */
export interface Prop {
  k: OcurrenciaId;
  /** Persona. */
  p: number;
  /** Lugar (casilla) o -1. */
  l: number;
  /** Casillas que marca (mirador, losas) o la de la columna. */
  c: number[];
  /** Mirador hacia un hueco que nadie alcanza (solo en Desquiciado): la casilla del hueco, o -1. */
  cav: number;
}

/** La ocurrencia en curso (lo que se guarda). */
export interface Act extends Prop {
  /** Tick en que empezó. */
  t: number;
  /** 1: le va a salir mal (Desquiciado). 1: quedó a medias por una pelea. */
  mal: number;
  ru: number;
  /** El "¿Por qué?" de la carta del comienzo. */
  por: string[];
}

/** Un daño, siempre con su causa. */
export interface Dano {
  t: number;
  p: number;
  k: string;
  /** Qué pasó y por qué (no vacíos). */
  q: string;
  c: string;
}

/** Resultado de una disputa por un lugar. */
export interface Disputa {
  /** 0: gana el primero; 1: el segundo; -1: decide el jugador (calmo). */
  gana: -1 | 0 | 1;
  /** ¿Discuten? (Desquiciado) ¿Se pelean y la obra queda a medias? */
  discuten: boolean;
  pelea: boolean;
}

/** Lo que pesa en una disputa, por persona. */
export interface LadoDisputa {
  /** Cuántos lo quieren (opinión de 20 o más). */
  apoyo: number;
  terco: number;
  colera: number;
  id: number;
}

/**
 * La regla de las peleas por un lugar (pura). Calmo: decide el jugador. Clásico: gana el de más apoyo (después el más
 * terco, después el de menor id) y el otro cede sin daño. Desquiciado: discuten; si alguno es terco o colérico, con
 * `tirada` < 50 se pelean y la obra queda a medias. Gancho para las obras grandes del tramo 7.
 */
export function decidirDisputa(dif: DificultadId, a: LadoDisputa, b: LadoDisputa, tirada: number): Disputa {
  if (dif === "calmo") return { gana: -1, discuten: false, pelea: false };
  const gana: 0 | 1 = a.apoyo !== b.apoyo ? (a.apoyo > b.apoyo ? 0 : 1) : a.terco !== b.terco ? (a.terco > b.terco ? 0 : 1) : a.id <= b.id ? 0 : 1;
  if (dif !== "caotico") return { gana, discuten: false, pelea: false };
  const fuerte = (s: LadoDisputa) => s.terco >= RASGO_MIN || s.colera >= RASGO_MIN;
  return { gana, discuten: true, pelea: (fuerte(a) || fuerte(b)) && tirada < 50 };
}

interface Pend {
  card: number;
  ops: Prop[];
}

interface Blob {
  v: number;
  est: number;
  act: Act | null;
  pend: Pend | null;
  mem: number[];
  dn: Dano[];
  n: number;
  /** Solo mientras espera lo de la caverna (sin él, el bloque es el de antes). */
  cv?: CavPend;
}

const modules = new WeakMap<Sim, Ocurrencias>();

export function ocurrenciasOf(sim: Sim): Ocurrencias | undefined {
  return modules.get(sim);
}

export function parseOcurrenciasBlob(buf: ArrayBuffer): Blob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Blob;
  if (!d || typeof d !== "object" || d.v !== FORMAT) throw new Error(`Bloque "${OCURRENCIAS_BLOB}" con formato desconocido.`);
  return d;
}

const D4: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class Ocurrencias {
  /** Estación (absoluta) de la última ocurrencia; -1: ninguna. */
  est = -1;
  act: Act | null = null;
  pend: Pend | null = null;
  /** De a dos: [persona, tick] de quien protagonizó (nadie dos en un año). */
  mem: number[] = [];
  /** Los daños, cada uno con su causa. */
  danos: Dano[] = [];
  /** Cuántas hubo. */
  n = 0;
  /** Lo que espera detrás de la caverna que abrió un mirador (Desquiciado), o null. */
  cv: CavPend | null = null;
  /**
   * Gancho hacia el motor de obras (tramo 6, `obrasGrandesOf`): recibe una ocurrencia de obra grande
   * (OCURRENCIAS_OBRA_GRANDE) y dice si la tomó. Lo conecta el tramo 7 al instalar (`ObrasGrandes.pedirObra`, la
   * torre y el monumento del catálogo, solo en Máxima libertad); sin motor, esas ocurrencias no salen.
   */
  motorObras: ((pedido: { id: string; p: number; motivo: string }) => boolean) | null = null;
  /** Tramo 7: ¿el motor tomaría hoy la obra `id`? (barato, sin sitio: `ObrasGrandes.puedePedir`). */
  motorPuede: ((id: string) => boolean) | null = null;
  /** Solo pruebas: % por día en lugar de PCT_DIA (no cambia nada más). */
  pctDia = PCT_DIA;
  /** Solo pruebas: [% agua, % criaturas] de la caverna abierta en lugar de PCT_CAV_AGUA y PCT_CAV_BICHOS. */
  pctCav: [number, number] = [PCT_CAV_AGUA, PCT_CAV_BICHOS];
  /** Lo marcado por las obras largas, leído al proponer (sin guardar: se rearma cada vez). */
  private obraLarga: Set<number> = new Set();
  private activa = false;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly pf: PathFinder,
  ) {}

  // ------------------------------------------------------------------ lecturas

  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  dif(): DificultadId {
    return dificultadDeSim(this.sim).id as DificultadId;
  }

  /** ¿Corren? Desde "Hacen mucho". */
  /**
   * Piedra que las obras grandes dejan sin tocar para la ocurrencia de la estación (decisión "Ocurrencias: la piedra de
   * la estación", docs/decisiones.md): mientras la estación no tuvo la suya, lo que piden las losas o la piedra con su
   * nombre por encima de la reserva. Sin esto, desde que lo que embellece (caminos, plaza, casas) entra en "Hacen
   * mucho", las obras dejan la piedra justo en la reserva y ninguna ocurrencia que pide piedra se puede proponer.
   */
  piedraGuardada(): number {
    if (!this.enMarcha() || this.act || this.pend) return 0;
    return this.est === Math.floor(this.sim.tick / TICKS_PER_SEASON) ? 0 : LOSAS_MAX;
  }

  enMarcha(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  private rasgo(p: number, f: number): number {
    const pp = this.people;
    return pp ? pp.facet[p * NUM_FACETS + f] : 50;
  }

  private nombre(p: number): string {
    return (this.sim.names[p] ?? "Alguien").split(" ")[0];
  }

  /** Adultos N0 vivos que pueden tener una ocurrencia hoy: [agente, persona]. */
  private adultos(): number[][] {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = this.people;
    const out: number[][] = [];
    if (!pp) return out;
    const ctx = eventsOf(sim)?.ctx;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (pp.lifeStage(p) === 0 || pp.inBreak(p) || pp.resting(p)) continue;
      if (a < this.st.extra.capacity && this.st.extra.drafted[a] === 1) continue;
      const h = ctx?.st.injuries.get(p);
      if (h && h.u > sim.tick) continue;
      out.push([a, p]);
    }
    return out;
  }

  /** ¿Protagonizó otra hace menos de un año? */
  private reciente(p: number): boolean {
    for (let k = 0; k < this.mem.length; k += 2) if (this.mem[k] === p && this.sim.tick - this.mem[k + 1] < TICKS_PER_YEAR) return true;
    return false;
  }

  /** El rasgo más alto de los que piden la ocurrencia (o -1 si ninguno llega). */
  private rasgoDe(p: number, d: OcurrenciaDef): number {
    let best = -1, v = RASGO_MIN - 1;
    for (const f of d.rasgos) {
      const x = this.rasgo(p, f);
      if (x > v) {
        v = x;
        best = f;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ geometría y reglas

  private xyz(i: number): [number, number, number] {
    const m = this.sim.map;
    return [m.xOf(i), m.yOf(i), m.zOf(i)];
  }

  /** ¿Hay agua a 2 casillas en su nivel o encima (a 1)? (la regla de la cava: nunca hacia el agua) */
  private mojada(i: number): boolean {
    const m = this.sim.map;
    const [x, y, z] = this.xyz(i);
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return true;
    if (z > 0)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (m.inBounds(x + dx, y + dy, z - 1) && m.tiles[m.idx(x + dx, y + dy, z - 1)] === Tile.Water) return true;
    return false;
  }

  /** ¿Se puede cavar la casilla para el mirador? (roca, tierra o mena; sin marca, trabajo, veto, sala, obra ni agua) */
  /**
   * Las casillas de las obras largas abiertas (tramo 6, `systems/obras-grandes.ts`): una ocurrencia nunca las elige ni
   * quita sus marcas. Se pide una vez por día (una lista corta: lo marcado de cada obra).
   */
  private ajenas(): Set<number> {
    return new Set(obrasGrandesOf(this.sim)?.casillas() ?? []);
  }

  private cavable(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    const [x, y] = this.xyz(i);
    if (x < 1 || y < 1 || x >= m.w - 1 || y >= m.h - 1) return false;
    const t = m.tiles[i];
    if (t !== Tile.Rock && t !== Tile.Soil && t !== Tile.Ore) return false;
    if (m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0) return false;
    if (cavaOf(sim)?.salaEn(i)) return false;
    if (this.obraLarga.has(i)) return false;
    const ob = obrasOf(sim);
    if (ob && (ob.zonaProhibida(i) !== null || ob.obraAt(i))) return false;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar" || zk === "huerto" || zk === "cantera") return false;
    const co = construirOf(sim);
    if (co && (co.pulida(i) || co.esMuro(i) || co.losa(i))) return false;
    if (vistaOf(sim)?.ocupa(i)) return false;
    return !this.mojada(i);
  }

  /** Un hueco que nadie alcanza junto a `i` (8 vecinas, mismo nivel), o -1. */
  private huecoJunto(i: number, desde: number, menos: ReadonlySet<number>): number {
    const m = this.sim.map;
    const [x, y, z] = this.xyz(i);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || !m.inBounds(x + dx, y + dy, z)) continue;
        const j = m.idx(x + dx, y + dy, z);
        if (menos.has(j)) continue;
        if (m.walkable(j) && !this.pf.reachable(desde, j)) return j;
      }
    return -1;
  }

  /** Las salas hechas de la cava, la principal primero (comedor, dormitorio, taller, despensa, las demás). */
  private salas(): { celdas: number[]; z: number }[] {
    const cv = cavaOf(this.sim);
    if (!cv) return [];
    const orden = [SalaTipo.Comedor, SalaTipo.Dormir, SalaTipo.Taller, SalaTipo.Despensa, SalaTipo.Curar, SalaTipo.Huerto, SalaTipo.Cantera];
    const out: { celdas: number[]; z: number }[] = [];
    for (const t of orden) for (const s of cv.hechas(t)) out.push({ celdas: s.celdas, z: s.z });
    return out;
  }

  /** Un colono vivo cualquiera (el ancla de "nadie alcanza"). */
  private ancla(): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) return ag.pos[a];
    return -1;
  }

  /**
   * El mirador: una galería angosta desde una sala hacia la roca. `haciaHueco` (solo si en Desquiciado le va a salir
   * mal): busca la que termina en un hueco que nadie alcanza. Sin eso, ninguna casilla queda junto a un hueco así.
   */
  private mirador(p: number, haciaHueco: boolean): Prop | null {
    const m = this.sim.map;
    const desde = this.ancla();
    if (desde < 0) return null;
    const nuc = planoOf(this.sim)?.nucleo ?? -1;
    let best: Prop | null = null;
    let bestScore = -1e9;
    for (const s of this.salas()) {
      if (s.z < 1) continue;
      for (const o of s.celdas) {
        if (!m.walkable(o)) continue;
        const [ox, oy, oz] = this.xyz(o);
        for (const [dx, dy] of D4) {
          const c: number[] = [];
          let cav = -1;
          let ok = true;
          const lado = new Set<number>([o]);
          const largo = haciaHueco ? LARGO_MIRADOR + 3 : LARGO_MIRADOR;
          for (let j = 1; j <= largo; j++) {
            const x = ox + dx * j, y = oy + dy * j;
            if (!m.inBounds(x, y, oz)) {
              ok = false;
              break;
            }
            const i = m.idx(x, y, oz);
            if (haciaHueco && m.walkable(i) && !this.pf.reachable(desde, i)) {
              cav = i;
              break;
            }
            if (!this.cavable(i)) {
              ok = false;
              break;
            }
            // Los costados de la galería, roca (no corre junto a otro hueco: queda angosta).
            if (j >= 2) {
              const a = m.idx(x + dy, y + dx, oz), b = m.idx(x - dy, y - dx, oz);
              if (!TILE_INFO[m.tiles[a]].solid || !TILE_INFO[m.tiles[b]].solid) {
                if (!haciaHueco) {
                  ok = false;
                  break;
                }
              }
            }
            c.push(i);
            lado.add(i);
            const h = this.huecoJunto(i, desde, lado);
            if (h >= 0) {
              if (!haciaHueco) {
                ok = false;
                break;
              }
              cav = h;
              break;
            }
          }
          if (!ok || c.length === 0) continue;
          if (haciaHueco) {
            if (cav < 0) continue;
          } else {
            if (c.length < LARGO_MIRADOR) continue;
            // Más allá de la punta, tampoco un hueco sin camino.
            const fin = c[c.length - 1];
            const [fx, fy] = this.xyz(fin);
            if (m.inBounds(fx + dx, fy + dy, oz) && this.huecoJunto(m.idx(fx + dx, fy + dy, oz), desde, lado) >= 0) continue;
          }
          // Hacia afuera del núcleo; empates, el primero en orden.
          let score = haciaHueco ? -c.length : 0;
          if (!haciaHueco && nuc >= 0) {
            const [nx, ny] = this.xyz(nuc);
            score = (ox - nx) * dx + (oy - ny) * dy;
          }
          if (score > bestScore) {
            bestScore = score;
            best = { k: "mirador", p, l: c[0], c, cav };
          }
        }
      }
    }
    return best;
  }

  /** Las losas: hasta LOSAS_MAX casillas libres de la sala principal, con la piedra que sobra. */
  private losas(p: number): Prop | null {
    const co = construirOf(this.sim);
    if (!co) return null;
    const m = this.sim.map;
    for (const s of this.salas()) {
      const c: number[] = [];
      for (const i of s.celdas) {
        if (c.length >= LOSAS_MAX) break;
        if (m.marks[i] === Mark.None && !co.queSuelo(i) && !this.obraLarga.has(i)) c.push(i);
      }
      if (c.length >= 2 && this.sim.stock.stone >= RESERVA + c.length) return { k: "losas", p, l: c[0], c, cav: -1 };
    }
    return null;
  }

  /** La piedra con su nombre: una columna suelta en la sala principal o junto al núcleo. */
  private piedra(p: number): Prop | null {
    const co = construirOf(this.sim);
    if (!co || this.sim.stock.stone < RESERVA + 2 || co.piedraParaColumnas() <= 0) return null;
    const m = this.sim.map;
    const cand: number[] = [];
    for (const s of this.salas()) cand.push(...s.celdas);
    const nuc = planoOf(this.sim)?.nucleo ?? -1;
    if (nuc >= 0) {
      const [nx, ny, nz] = this.xyz(nuc);
      for (let r = 2; r <= 4; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++)
            if ((Math.abs(dx) === r || Math.abs(dy) === r) && m.inBounds(nx + dx, ny + dy, nz)) cand.push(m.idx(nx + dx, ny + dy, nz));
    }
    for (const i of cand) if (m.marks[i] === Mark.None && !co.queColumna(i) && !this.obraLarga.has(i)) return { k: "piedra", p, l: i, c: [i], cav: -1 };
    return null;
  }

  /** Una hoguera encendida (la fogata), o -1. */
  private hoguera(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return -1;
    for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return sa.hearthPos[h];
    return -1;
  }

  /** Los despiertos que se juntan (la fogata) o los devotos (la vigilia), sin `p`: personas. */
  private juntos(k: OcurrenciaId, p: number): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (const [a, q] of this.adultos()) {
      if (q === p || out.length >= 8) continue;
      if (k === "vigilia" ? this.rasgo(q, F.piedad) >= 60 : ag.activity[a] !== Activity.Sleeping) out.push(q);
    }
    return out;
  }

  /** La ocurrencia `k` de `p`, lista para hacerse (o null si hoy no se puede). */
  proponer(k: OcurrenciaId, p: number, haciaHueco = false): Prop | null {
    this.obraLarga = this.ajenas();
    switch (k) {
      case "mirador":
        return this.mirador(p, haciaHueco);
      case "losas":
        return this.losas(p);
      case "piedra":
        return this.piedra(p);
      case "fogata": {
        const h = this.hoguera();
        return h >= 0 && this.juntos(k, p).length >= 1 ? { k, p, l: h, c: [], cav: -1 } : null;
      }
      case "vigilia":
        return this.juntos(k, p).length >= 1 ? { k, p, l: -1, c: [], cav: -1 } : null;
    }
  }

  // ------------------------------------------------------------------ el día

  /** Desde aquí hay bloque. */
  private activar(): void {
    if (this.activa) return;
    this.activa = true;
    this.sim.saveHooks.set(OCURRENCIAS_BLOB, () => this.serialize());
  }

  private def(k: OcurrenciaId): OcurrenciaDef {
    return OCURRENCIAS.find((d) => d.id === k)!;
  }

  /** ¿Algo frena las ocurrencias hoy? (hambre o sed: el freno de la cava; una amenaza) */
  private frenada(): boolean {
    const sim = this.sim;
    const vivos = sim.agents.livingDetailed();
    if (vivos <= 0 || sim.stock.food < vivos * cavaFoodDays(sim)) return true;
    return !!defensaOf(sim)?.amenaza();
  }

  dia(): void {
    if (this.cv && this.sim.tick >= this.cv.t) {
      const c = this.cv;
      this.cv = null;
      this.soltarCaverna(c);
    }
    if (this.pend && !this.sim.cards.some((c) => c.id === this.pend!.card)) this.pend = null;
    if (this.act) {
      this.seguir(this.act);
      return;
    }
    if (this.pend || !this.enMarcha()) return;
    const est = Math.floor(this.sim.tick / TICKS_PER_SEASON);
    if (est === this.est || this.frenada()) return;
    // Quiénes podrían: el carácter primero (sin azar); solo si hay alguien se tira el dado.
    const cand: [number, OcurrenciaId, number][] = [];
    for (const [, p] of this.adultos()) {
      if (this.reciente(p)) continue;
      for (const d of OCURRENCIAS) {
        if (d.obraGrande && !this.motorObras) continue;
        const f = this.rasgoDe(p, d);
        if (f >= 0) cand.push([p, d.id, this.rasgo(p, f) - RASGO_MIN + 1]);
      }
    }
    // Tramo 7: las obras grandes del carácter (la torre, el monumento), solo si el motor las tomaría hoy (Máxima libertad).
    const grandes: { p: number; id: string; motivo: string; w: number }[] = [];
    if (this.motorObras && this.motorPuede)
      for (const g of OCURRENCIAS_OBRA_GRANDE) {
        if (!this.motorPuede(g.id)) continue;
        for (const [, p] of this.adultos()) {
          if (this.reciente(p)) continue;
          let v = -1;
          for (const f of g.rasgos) v = Math.max(v, this.rasgo(p, f));
          if (v >= RASGO_MIN) grandes.push({ p, id: g.id, motivo: g.motivo, w: v - RASGO_MIN + 1 });
        }
      }
    if (!cand.length && !grandes.length) return;
    const rng = this.sim.stream(FLUJO);
    if (rng.int(100) >= this.pctDia) return;
    // Cada una que hoy se puede hacer, con su lugar; se sortea por cuánto se sale el rasgo.
    const props: { pr: Prop; w: number }[] = [];
    for (const [p, k, w] of cand) {
      const pr = this.proponer(k, p);
      if (pr) props.push({ pr, w });
    }
    if (!props.length && !grandes.length) return;
    let tot = 0;
    for (const x of props) tot += x.w;
    for (const g of grandes) tot += g.w;
    let r = rng.int(tot);
    let elegida = props[0];
    let grande: (typeof grandes)[number] | null = null;
    for (const x of props) {
      if (r < x.w) {
        elegida = x;
        r = -1;
        break;
      }
      r -= x.w;
    }
    if (r >= 0)
      for (const g of grandes) {
        if (r < g.w) {
          grande = g;
          break;
        }
        r -= g.w;
      }
    if (grande || !elegida) {
      // La obra la abre y la anuncia el motor (con quién la quiere y por qué); aquí solo cuenta como la de la estación.
      if (!grande || !this.motorObras!({ id: grande.id, p: grande.p, motivo: grande.motivo })) return;
      this.activar();
      this.est = est;
      this.n++;
      this.mem.push(grande.p, this.sim.tick);
      this.podarMem();
      return;
    }
    this.activar();
    this.est = est;
    this.n++;
    const pr = elegida.pr;
    this.mem.push(pr.p, this.sim.tick);
    this.podarMem();
    // ¿Otro quiere el mismo lugar? (otra persona, otra ocurrencia, a MISMO_LUGAR casillas en el mismo nivel)
    let rival: Prop | null = null;
    if (pr.l >= 0)
      for (const x of props) {
        const q = x.pr;
        if (q.p === pr.p || q.k === pr.k || q.l < 0) continue;
        if (this.cerca(q.l, pr.l)) {
          rival = q;
          break;
        }
      }
    const dif = this.dif();
    if (dif === "calmo") {
      this.proponerCarta(rival ? [pr, rival] : [pr]);
      return;
    }
    if (rival) this.resolverDisputa(pr, rival, dif);
    else this.empezar(pr, dif, []);
  }

  private podarMem(): void {
    const out: number[] = [];
    for (let k = 0; k < this.mem.length; k += 2) if (this.sim.tick - this.mem[k + 1] < TICKS_PER_YEAR) out.push(this.mem[k], this.mem[k + 1]);
    this.mem = out;
  }

  private cerca(i: number, j: number): boolean {
    const [ax, ay, az] = this.xyz(i);
    const [bx, by, bz] = this.xyz(j);
    return az === bz && Math.max(Math.abs(ax - bx), Math.abs(ay - by)) <= MISMO_LUGAR;
  }

  private por(pr: Prop, dif: DificultadId): string[] {
    const f = this.rasgoDe(pr.p, this.def(pr.k));
    const out: string[] = [];
    if (f >= 0 && POR_RASGO[f]) out.push(POR_RASGO[f](this.nombre(pr.p)));
    out.push(OCU.modo[dif] ?? OCU.modo.clasico);
    return out;
  }

  private donde(pr: Prop): string {
    const z = pr.l >= 0 ? this.sim.map.zOf(pr.l) : 0;
    return OCU.donde[pr.k](z);
  }

  /** Calmo: la carta que propone (una, o las dos de una disputa). */
  private proponerCarta(ops: Prop[]): void {
    const a = ops[0];
    const na = this.nombre(a.p);
    const qa = this.def(a.k).quiere;
    if (ops.length === 1) {
      const card = this.sim.addCard({
        title: OCU.propone.titulo(na, qa),
        text: OCU.propone.texto(na, qa, this.donde(a)),
        options: [...OCU.opciones],
        auto: 1,
        gravity: "neutra",
        personId: a.p,
        ...(a.l >= 0 ? { lugar: a.l } : {}),
        cause: this.por(a, "calmo").join(" "),
        porque: this.por(a, "calmo"),
        source: `ocurrencia:${a.k}`,
      });
      this.pend = { card, ops };
      return;
    }
    const b = ops[1];
    const nb = this.nombre(b.p);
    const qb = this.def(b.k).quiere;
    const porque = [OCU.disputa.causa(na, qa, nb, qb), ...this.por(a, "calmo")];
    const card = this.sim.addCard({
      title: OCU.disputa.titulo(na, nb),
      text: OCU.disputa.texto(na, qa, nb, qb),
      options: [OCU.deOtro(na), OCU.deOtro(nb), OCU.ninguno],
      auto: 2,
      gravity: "neutra",
      personId: a.p,
      lugar: a.l,
      cause: porque.join(" "),
      porque,
      ...conCita(this.sim, a.p, b.p, porque.join(" "), porque, true),
      source: "ocurrencia:disputa",
    });
    this.pend = { card, ops };
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: a.p, b: b.p, s: "ocurrencia:disputa", x: OCU.disputa.causa(na, qa, nb, qb) });
  }

  /** La respuesta a la carta de calmo. */
  elegir(card: number, option: number): void {
    const pd = this.pend;
    if (!pd || pd.card !== card) return;
    this.pend = null;
    const pr = pd.ops[option];
    if (!pr) {
      this.sim.say(OCU.deja.no(this.nombre(pd.ops[0].p)));
      return;
    }
    // Lo que se aceptó vuelve a mirarse (puede haber cambiado el lugar): si ya no cabe, se queda con las ganas.
    const otra = this.proponer(pr.k, pr.p);
    if (!otra) {
      this.sim.say(OCU.deja.nadie(this.nombre(pr.p)));
      return;
    }
    this.empezar(otra, "calmo", [], true);
  }

  /** La disputa (clásico y Desquiciado). */
  private resolverDisputa(a: Prop, b: Prop, dif: DificultadId): void {
    const d = this.disputa(a.p, b.p, a.k, b.k, a.l);
    const [gana, pierde] = d.gana === 1 ? [b, a] : [a, b];
    const extra = [OCU.disputa.causa(this.nombre(a.p), this.def(a.k).quiere, this.nombre(b.p), this.def(b.k).quiere)];
    this.empezar(gana, dif, extra, false, d.pelea ? pierde.p : -1);
  }

  /**
   * Una disputa por un lugar entre `a` y `b` (personas) con lo que quiere cada uno: decide y aplica lo que no depende de
   * la obra (quién cede, la discusión, el golpe con su causa). Devuelve la decisión; si `pelea`, la obra del que gana
   * debe quedar a medias. Gancho para las obras grandes del tramo 7 (Desquiciado).
   */
  disputa(a: number, b: number, qa: string, qb: string, lugar: number): Disputa {
    const sim = this.sim;
    const pp = this.people;
    const lado = (p: number, o: number): LadoDisputa => {
      let apoyo = 0;
      if (pp) for (const [, q] of this.adultos()) if (q !== p && q !== o && pp.opinion(q, p) >= 20) apoyo++;
      return { apoyo, terco: this.rasgo(p, F.terquedad), colera: this.rasgo(p, F.colera), id: p };
    };
    const dif = this.dif();
    const tirada = dif === "caotico" ? sim.stream(FLUJO).int(100) : 100;
    const d = decidirDisputa(dif, lado(a, b), lado(b, a), tirada);
    if (d.gana < 0) return d;
    const [g, c] = d.gana === 0 ? [a, b] : [b, a];
    const ng = this.nombre(g), nc = this.nombre(c);
    const def = (k: string) => OCURRENCIAS.find((x) => x.id === k)?.quiere ?? k;
    const causa = OCU.disputa.causa(this.nombre(a), def(qa), this.nombre(b), def(qb));
    if (!d.discuten) {
      sim.say(OCU.disputa.cede(ng, nc));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: g, b: c, s: "ocurrencia:disputa", x: `${causa} ${OCU.disputa.cede(ng, nc)}` });
      return d;
    }
    if (pp) {
      pp.addThought(a, "discusion", b);
      pp.addThought(b, "discusion", a);
      pp.adjustOpinion(a, b, -15);
      pp.adjustOpinion(b, a, -15);
    }
    this.dano(a, "disputa", OCU.disputa.discuten(this.nombre(a), this.nombre(b)), causa);
    if (!d.pelea) {
      sim.say(OCU.disputa.discuten(this.nombre(a), this.nombre(b)));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a, b, s: "ocurrencia:disputa", x: `${causa} ${OCU.disputa.discuten(this.nombre(a), this.nombre(b))}` });
      return d;
    }
    const ctx = eventsOf(sim)?.ctx;
    if (ctx) injure(ctx, c, false, OCU.disputa.pelea.origen(ng), "golpe");
    // Salas equipadas, parte 4 (Desquiciado): quien gana le rompe el arcón al otro.
    salasOf(sim)?.pelea(g, c);
    const porque = [causa, OCU.disputa.pelea.causa(this.nombre(a), this.nombre(b)), OCU.modo.caotico];
    sim.addCard({
      title: OCU.disputa.pelea.titulo(this.nombre(a), this.nombre(b)),
      text: OCU.disputa.pelea.texto(ng, nc),
      options: [],
      gravity: "mala",
      personId: c,
      ...(lugar >= 0 ? { lugar } : {}),
      cause: porque.join(" "),
      porque,
      ...conCita(sim, a, b, porque.join(" "), porque, true),
      source: "ocurrencia:pelea",
    });
    sim.say(OCU.disputa.pelea.titulo(this.nombre(a), this.nombre(b)));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: g, b: c, s: "ocurrencia:pelea", x: `${causa} ${OCU.disputa.pelea.texto(ng, nc)}` });
    this.dano(c, "pelea", OCU.disputa.pelea.texto(ng, nc), porque.slice(0, 2).join(" "));
    return d;
  }

  private dano(p: number, k: string, q: string, c: string): void {
    this.activar();
    this.danos.push({ t: this.sim.tick, p, k, q, c });
    if (this.danos.length > 32) this.danos.splice(0, this.danos.length - 32);
  }

  /** Empieza la ocurrencia: decide si sale mal (Desquiciado), pone sus marcas o la hace de una vez. */
  private empezar(pr0: Prop, dif: DificultadId, porqueExtra: string[], aceptada = false, peleaCon = -1): void {
    const sim = this.sim;
    let pr = pr0;
    let mal = 0;
    if (dif === "caotico") {
      let pct = PCT_MAL;
      if (this.rasgo(pr.p, F.templanza) <= 25) pct += 15;
      if (this.rasgo(pr.p, F.paciencia) >= RASGO_MIN) pct -= 15;
      mal = sim.stream(FLUJO).int(100) < pct ? 1 : 0;
      if (mal && pr.k === "mirador") pr = this.mirador(pr.p, true) ?? pr;
    }
    const n = this.nombre(pr.p);
    const d = this.def(pr.k);
    const por = [...porqueExtra, ...this.por(pr, dif)];
    const act: Act = { ...pr, c: pr.c.slice(), t: sim.tick, mal, ru: peleaCon >= 0 ? 1 : 0, por };
    // Las marcas (del sistema: no son tuyas). Losas y columna con la piedra que sobra.
    const m = sim.map;
    const co = construirOf(sim);
    if (pr.k === "mirador") for (const i of act.c) m.setMark(i, Mark.Dig);
    else if (pr.k === "losas" && co) {
      act.c = act.c.filter((i) => co.orden("suelo", m.xOf(i), m.yOf(i), m.xOf(i), m.yOf(i), m.zOf(i), undefined, true).n > 0);
    } else if (pr.k === "piedra" && co) {
      if (!co.ponerColumna(pr.l)) act.c = [];
    }
    if ((pr.k === "mirador" || pr.k === "losas" || pr.k === "piedra") && act.c.length === 0) {
      sim.say(OCU.deja.nadie(n));
      return;
    }
    // La pelea deja la obra a medias: la otra mitad de las marcas se quita.
    if (act.ru && act.c.length > 1) {
      const keep = Math.ceil(act.c.length / 2);
      const ajenas = this.ajenas();
      for (const i of act.c.slice(keep)) if (m.marks[i] !== Mark.None && m.deSistema.has(i) && !ajenas.has(i)) m.clearMark(i);
      act.c = act.c.slice(0, keep);
    }
    if (!aceptada) {
      sim.addCard({
        title: OCU.empieza.titulo(n, d.quiere),
        text: OCU.empieza.texto(n, d.quiere, this.donde(pr)),
        options: [],
        gravity: "neutra",
        personId: pr.p,
        ...(pr.l >= 0 ? { lugar: pr.l } : {}),
        cause: por.join(" "),
        porque: por,
        source: `ocurrencia:${pr.k}`,
      });
    }
    sim.say(OCU.empieza.barra(n, d.quiere));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: pr.p, s: `ocurrencia:${pr.k}`, x: OCU.cronica.empieza(n, d.quiere) });
    if (pr.k === "fogata" || pr.k === "vigilia") this.terminar(act);
    else this.act = act;
  }

  /** ¿Está hecha la casilla de la ocurrencia? */
  private hecha(k: OcurrenciaId, i: number): boolean {
    const m = this.sim.map;
    const co = construirOf(this.sim);
    if (k === "mirador") return !TILE_INFO[m.tiles[i]].solid;
    if (k === "losas") return !!co?.losa(i);
    if (k === "piedra") return !!co?.esColumna(i);
    return true;
  }

  /** Cada día: ¿terminó? ¿la quitaste? ¿pasaron los días? */
  private seguir(a: Act): void {
    const sim = this.sim;
    const m = sim.map;
    let hechas = 0, vivas = 0;
    for (const i of a.c) {
      if (this.hecha(a.k, i)) hechas++;
      else if (m.marks[i] !== Mark.None) vivas++;
    }
    if (hechas === a.c.length) {
      this.act = null;
      this.terminar(a);
      return;
    }
    const n = this.nombre(a.p);
    if (vivas === 0) {
      this.act = null;
      sim.say(OCU.deja.quitada(n));
      return;
    }
    if (sim.tick - a.t >= DIAS_MAX * TICKS_PER_DAY) {
      this.act = null;
      const ajenas = this.ajenas();
      for (const i of a.c) if (!this.hecha(a.k, i) && m.marks[i] !== Mark.None && m.deSistema.has(i) && !ajenas.has(i)) m.clearMark(i);
      sim.say(OCU.deja.nadie(n));
    }
  }

  /** El desenlace: bien (sin daño) o, en Desquiciado y si se dan las condiciones, mal con su causa. */
  private terminar(a: Act): void {
    const sim = this.sim;
    const pp = this.people;
    const n = this.nombre(a.p);
    const z = a.l >= 0 ? sim.map.zOf(a.l) : 0;
    const malo = (titulo: string, texto: string, causa: string, otro = -1) => {
      const porque = [...a.por.filter((s) => s !== OCU.modo.caotico), causa, OCU.modo.caotico];
      sim.addCard({ title: titulo, text: texto, options: [], gravity: "mala", personId: a.p, ...(a.l >= 0 ? { lugar: a.l } : {}), cause: porque.join(" "), porque, source: `ocurrencia:${a.k}:mal` });
      sim.say(`${titulo}: ${causa}`);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: a.p, ...(otro >= 0 ? { b: otro } : {}), s: `ocurrencia:${a.k}:mal`, x: `${texto} ${causa}` });
      this.dano(a.p, a.k, texto, causa);
    };
    const bien = (k: number) => {
      const linea = a.ru ? OCU.bien.medias(n, 0) : OCU.bien[a.k](n, a.k === "mirador" ? z : k);
      sim.say(`💡 ${linea}`);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: a.p, s: `ocurrencia:${a.k}:hecha`, x: linea });
      if (!a.ru) pp?.addThought(a.p, a.k === "fogata" || a.k === "vigilia" ? "desahogo" : "obra_terminada");
    };
    switch (a.k) {
      case "mirador": {
        if (a.mal && a.cav >= 0) {
          const cv = this.planCaverna(a);
          const senal = cv ? OCU.mal.caverna.senal[cv.k] : "";
          malo(OCU.mal.caverna.titulo(n), senal ? `${OCU.mal.caverna.texto(n, z)} ${senal}` : OCU.mal.caverna.texto(n, z), OCU.mal.caverna.causa(n));
          if (cv) {
            this.cv = cv;
            sim.say(senal);
          }
          return;
        }
        if (a.mal) {
          const ctx = eventsOf(sim)?.ctx;
          if (ctx) injure(ctx, a.p, false, OCU.mal.roca.origen(n), "golpe");
          malo(OCU.mal.roca.titulo(n), OCU.mal.roca.texto(n), OCU.mal.roca.causa(n));
          return;
        }
        bien(0);
        return;
      }
      case "losas": {
        if (a.mal && pp) {
          const o = this.alguien(a.p, (q) => this.rasgo(q, F.orden) >= RASGO_MIN);
          if (o >= 0) {
            pp.addThought(o, "discusion", a.p);
            pp.addThought(a.p, "discusion", o);
            pp.adjustOpinion(o, a.p, -10);
            const no = this.nombre(o);
            malo(OCU.mal.losas.titulo(n, no), OCU.mal.losas.texto(n, no), OCU.mal.losas.causa(n, no), o);
            return;
          }
        }
        bien(a.c.length);
        return;
      }
      case "piedra": {
        if (a.mal && pp) {
          const o = this.alguien(a.p, (q) => pp.opinion(q, a.p) < 10);
          if (o >= 0) {
            pp.addThought(a.p, "insultado", o);
            pp.adjustOpinion(a.p, o, -10);
            const no = this.nombre(o);
            malo(OCU.mal.piedra.titulo(n, no), OCU.mal.piedra.texto(n, no), OCU.mal.piedra.causa(n, no), o);
            return;
          }
        }
        bien(0);
        return;
      }
      case "fogata": {
        const js = this.juntos("fogata", a.p);
        if (pp)
          for (const q of js) {
            pp.addThought(q, "charla_amigo", a.p);
            pp.adjustOpinion(q, a.p, 5);
            pp.adjustOpinion(a.p, q, 5);
          }
        if (a.mal) {
          const vivos = sim.agents.livingDetailed();
          const meta = COMIDA_DIAS[this.dif()] ?? COMIDA_DIAS.clasico;
          const come = Math.min(js.length + 1, Math.floor(sim.stock.food - vivos * meta));
          if (come >= 1) {
            sim.stock.food -= come;
            malo(OCU.mal.fogata.titulo(n), OCU.mal.fogata.texto(n, come), OCU.mal.fogata.causa(n));
            return;
          }
        }
        bien(js.length);
        return;
      }
      case "vigilia": {
        const js = this.juntos("vigilia", a.p);
        if (pp) for (const q of [a.p, ...js]) pp.addThought(q, "rezo");
        if (a.mal) {
          const ag = sim.agents;
          for (let x = 0; x < ag.count; x++) {
            if (ag.tier[x] !== Tier.Detailed || ag.activity[x] === Activity.Dead) continue;
            const q = ag.nameId[x];
            if (q === a.p || js.includes(q)) ag.fatigue[x] = Math.min(180, ag.fatigue[x] + 60);
          }
          malo(OCU.mal.vigilia.titulo(n), OCU.mal.vigilia.texto(n, js.length), OCU.mal.vigilia.causa(n));
          return;
        }
        bien(js.length);
        return;
      }
    }
  }

  // ------------------------------------------------------------------ la caverna que abrió el mirador (Desquiciado)

  /** La primera charca (agua con agua) a la que se llega caminando desde el hueco de la caverna, en su nivel; o −1. */
  private charcaDe(cav: number): number {
    const sim = this.sim;
    const m = sim.map;
    const aq = aguaOf(sim);
    if (!aq || !m.walkable(cav)) return -1;
    const seen = new Set<number>([cav]);
    const q = [cav];
    for (let h = 0; h < q.length && h < CHARCA_BUSCA; h++) {
      const [x, y, z] = this.xyz(q[h]);
      for (const [dx, dy] of D4) {
        if (!m.inBounds(x + dx, y + dy, z)) continue;
        const j = m.idx(x + dx, y + dy, z);
        if (seen.has(j)) continue;
        seen.add(j);
        if (m.tiles[j] === Tile.Water) {
          if (aq.liveWater(j)) return j;
        } else if (m.walkable(j)) q.push(j);
      }
    }
    return -1;
  }

  /** La criatura de caverna del lugar (la fauna de siempre según `faunaPlan`): el tragaluz si vive aquí, si no trotahongos. */
  private bichoDe(): number {
    if (!stoneAgeOf(this.sim)) return -1;
    const caps = faunaPlan(this.sim.site, FAUNA_ARRIVE_PCT, this.sim.map.d).caps;
    return caps[SP_TRAGALUZ] > 0 ? SP_TRAGALUZ : SP_TROTAHONGO;
  }

  /** Qué hay detrás de la caverna abierta (una tirada del flujo propio): agua, criaturas o nada más. */
  private planCaverna(a: Act): CavPend | null {
    if (a.c.length === 0) return null;
    const r = this.sim.stream(FLUJO).int(100);
    const [pa, pb] = this.pctCav;
    if (r >= pa + pb) return null;
    const src = r < pa ? this.charcaDe(a.cav) : -1;
    const sp = src >= 0 ? -1 : this.bichoDe();
    if (src < 0 && sp < 0) return null;
    return { t: this.sim.tick + AVISO_CAVERNA_DIAS * TICKS_PER_DAY, k: src >= 0 ? "agua" : "bichos", p: a.p, cav: a.cav, boca: a.c[a.c.length - 1], src, sp };
  }

  /** Pasaron los días de la señal: si la boca sigue abierta, entra el agua o salen las criaturas. */
  private soltarCaverna(c: CavPend): void {
    const sim = this.sim;
    const m = sim.map;
    const n = this.nombre(c.p);
    const z = m.zOf(c.boca);
    const desde = this.ancla();
    const abierta = desde >= 0 && m.walkable(c.boca) && m.walkable(c.cav) && this.pf.reachable(desde, c.cav);
    if (!abierta) {
      const linea = OCU.mal.caverna.cerrada(n, c.k);
      sim.say(linea);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: c.p, s: "ocurrencia:caverna:cerrada", x: linea });
      return;
    }
    const porque = (causa: string) => [OCU.mal.caverna.causa(n), causa, OCU.modo.caotico];
    if (c.k === "agua") {
      const T = OCU.mal.caverna.agua;
      const titulo = T.titulo(n), texto = T.texto(n, z), causa = T.causa(n);
      const pq = porque(causa);
      const card = aguaOf(sim)?.obras.abrirFiltracion(c.boca, c.src, { title: titulo, text: texto, cause: pq.join(" "), porque: pq, source: "ocurrencia:caverna:agua", personId: c.p }) ?? -1;
      if (card < 0) return;
      this.contarCaverna(c, titulo, texto, causa);
      return;
    }
    const sa = stoneAgeOf(sim);
    if (!sa || c.sp < 0) return;
    const def = SPECIES[c.sp];
    const cuantos = c.sp === SP_TRAGALUZ ? 1 : 2;
    let k = 0, pos = c.cav;
    for (let v = 0; v < cuantos; v++) {
      if (sa.fauna.add(c.sp, pos, sim.tick - FAUNA_GROWN_TICKS) < 0) break;
      k++;
      // La siguiente, en una vecina pisable (en orden).
      const [x, y, zz] = this.xyz(pos);
      for (const [dx, dy] of D4) {
        if (!m.inBounds(x + dx, y + dy, zz)) continue;
        const j = m.idx(x + dx, y + dy, zz);
        if (m.walkable(j) && m.tiles[j] === Tile.Open) {
          pos = j;
          break;
        }
      }
    }
    if (k === 0) return;
    const T = OCU.mal.caverna.bichos;
    const titulo = T.titulo(n, def.plural), texto = T.texto(n, z, k, def.name, def.plural, def.desc), causa = T.causa(n);
    const pq = porque(causa);
    sim.addCard({ title: titulo, text: texto, options: [], gravity: "mala", personId: c.p, lugar: c.cav, cause: pq.join(" "), porque: pq, source: "ocurrencia:caverna:bichos" });
    this.contarCaverna(c, titulo, texto, causa);
  }

  /** Barra, crónica y daño de lo que pasó en la caverna (siempre con su causa). */
  private contarCaverna(c: CavPend, titulo: string, texto: string, causa: string): void {
    const sim = this.sim;
    sim.say(`${titulo}: ${causa}`);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: c.p, s: `ocurrencia:caverna:${c.k}`, x: `${texto} ${causa}` });
    this.dano(c.p, `caverna:${c.k}`, texto, causa);
  }

  /** El primer adulto (no `p`) que cumple `f`, o -1. */
  private alguien(p: number, f: (q: number) => boolean): number {
    for (const [, q] of this.adultos()) if (q !== p && f(q)) return q;
    return -1;
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const b: Blob = { v: FORMAT, est: this.est, act: this.act, pend: this.pend, mem: this.mem, dn: this.danos, n: this.n, ...(this.cv ? { cv: this.cv } : {}) };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(d: Blob): void {
    this.est = d.est;
    this.act = d.act;
    this.pend = d.pend;
    this.mem = d.mem.slice();
    this.danos = d.dn.slice();
    this.n = d.n;
    this.cv = d.cv ?? null;
    this.activar();
  }
}

/** Instala las ocurrencias (al final de `registerSystems`; `{ ocurrencias: false }` no las instala). */
export function installOcurrencias(sim: Sim, st: SystemsState, pf: PathFinder): Ocurrencias {
  const o = new Ocurrencias(sim, st, pf);
  modules.set(sim, o);
  const blob = sim.restoreBlobs?.[OCURRENCIAS_BLOB];
  if (blob) {
    o.restore(parseOcurrenciasBlob(blob));
    delete sim.restoreBlobs![OCURRENCIAS_BLOB];
  }
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") o.elegir(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "ocurrencias", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => o.dia() });
  // Tramo 7: el motor de obras toma la torre y el monumento (solo en Máxima libertad).
  const og = obrasGrandesOf(sim);
  if (og) {
    o.motorObras = (pd) => og.pedirObra(pd.id, pd.p, pd.motivo);
    o.motorPuede = (id) => og.puedePedir(id);
  }
  return o;
}
