/**
 * Las zonas del jugador ("Enfermería y zonas", tramo Z1; docs/diseno.md, "Zonas en general: las reglas"; decisión
 * "Zonas del jugador, tramo Z1" en docs/decisiones.md; contrato en `zonas/api.ts`). Cimientos 7, 13, 16 y 17.
 *
 *  - ZONAS DE SUELO: Huerto, Aquí no, No pasar y Adentro, cada una hasta RECTS_MAX rectángulos en un nivel. Nunca casilla
 *    por casilla. Huerto planta los bancales del rectángulo (como el 🌱 de siempre) y deja la zona; Aquí no es EL "Aquí
 *    no" (el ⊘ del plano y el "No aquí" de una obra escriben aquí: un solo concepto); No pasar se rodea (el buscador de
 *    caminos le suma COSTO_NOPASAR por casilla y la búsqueda de trabajos no entra desde afuera) salvo al huir; Adentro
 *    es el refugio (`refugio`), para la postura "Cerrar la boca" de la 9b; Cantera es de donde sale la piedra que la
 *    colonia saca sola (zonas/cantera.ts y la cava), y ahí no se pone nada solo.
 *  - DESTINOS DE CUARTO: "Este cuarto es para…" (dormir, curar, guardar, trabajar, comer, aislar) sobre un cuarto
 *    cerrado (la `geometria` de obras.ts); manda sobre lo deducido (`obras.funcion`). Si el cuarto deja de estar
 *    cerrado, el destino se quita solo con una línea (regla 5), en `sim.settleHooks`.
 *  - LO RESPETAN: el plano (no pone zonas en Aquí no ni No pasar; el Huerto del jugador es parcela de huerto), las obras
 *    solas (no se ponen en Aquí no, No pasar ni Huerto; en un cuarto con destino solo lo que el destino pide), los
 *    objetos de la vista (se mudan) y el gancho de puntos `st.planoHook` (el destino suma lo que pide y resta lo ajeno).
 *
 * COSTO (cimiento 7): `zonaEn(i)` es O(1) por un índice por páginas de ZONAS_PAGINA casillas (`PagedI32`, solo las
 * páginas con zona ocupan memoria; sin zonas, null y nada que leer); `destinoDe(i)` es un mapa de a lo sumo
 * ZONAS_MAX × 64 casillas. Los índices se rehacen solo al cambiar una zona (orden del jugador) o un cuarto con destino.
 *
 * GUARDADO: bloque ZONAS_BLOB (JSON, FORMAT 1) que se registra recién con la primera zona o destino: una partida sin
 * zonas guarda y huele (stateHash) exactamente igual que antes de este módulo. Los índices se rehacen al cargar.
 * Sin azar (no hay flujo).
 */
import type { Sim, Command } from "../sim";
import type { GameMap } from "../map";
import type { PathFinder } from "../path";
import { PagedI32, PAGE } from "../path/paged";
import type { SystemsState } from "../systems/state";
import { TICKS_PER_DAY } from "../calendar";
import { HEARTH_RADIUS } from "../systems/tuning";
import { obrasOf, type ZonasObras } from "../systems/obras";
import { planoOf, PLANO_BONO, PLANO_CHOQUE, type ZonasPlano } from "../systems/plano";
import { vistaOf } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { eventsOf } from "../events";
import { Tile } from "../map";
import {
  ZONAS_BLOB,
  ZONAS_K,
  DESTINOS,
  ZONAS_MAX,
  RECTS_MAX,
  ZONAS_PAGINA,
  type ZonaK,
  type Destino,
  type Rect,
  type ZonaJugador,
  type DestinoCuarto,
  type ZonasApi,
  type ZonasView,
  type ZonaVista,
  type OrdenZona,
  ZONAS_NULA,
} from "./api";
import { ZONA_DEF, DESTINO_DEF, ZONAS_UI, ZONAS_LINEA, ZONAS_FALTA, ZONAS_Z1 } from "../../content/zonas";

export const ZONAS_FORMAT = 1;
// El índice va por las páginas de `PagedI32` (256 casillas seguidas), las del contrato.
if (PAGE !== ZONAS_PAGINA) throw new Error("zonas: la página del índice no es la del contrato");
/** Pasos de más que cuesta pisar una casilla de No pasar (los enanos rodean hasta tantos pasos por casilla). */
export const COSTO_NOPASAR = 16;
/** Puntos del gancho del plano en una zona donde no se pone nada solo (Aquí no, No pasar, o el Huerto para lo demás). */
export const VEDA_PUNTOS = -200;
/** Agua a esta distancia (Chebyshev, en el nivel) cuenta como "agua cerca" del cuarto de curar (regla E2). */
const AGUA_CERCA = 6;
/** Nodos de la búsqueda del refugio (Adentro). */
const REFUGIO_NODOS = 6000;

/** Qué destino pide cada tipo de obra u objeto que pregunta al plano (`planoHook(tipo, i)`). */
const TIPO_DESTINO: Readonly<Record<string, Destino>> = {
  jergon: "dormir",
  nicho: "dormir",
  cama: "dormir",
  dormir: "dormir",
  tallado: "trabajar",
  taller: "trabajar",
  banco: "trabajar",
  repisa: "trabajar",
  lascas: "trabajar",
  telar: "trabajar",
  tina: "trabajar",
  estantes: "guardar",
  vasijas: "guardar",
  despensa: "guardar",
  tiestos: "guardar",
  lena: "guardar",
  hoguera: "comer",
  comedor: "comer",
  horno: "comer",
  ahumadero: "comer",
};

const ACTS = ["poner", "recortar", "mover", "agrandar", "quitar", "destino", "abajo"] as const;

const modules = new WeakMap<Sim, Zonas>();

/** El módulo de zonas de una Sim (undefined sin registerSystems). */
export function zonasOf(sim: Sim): Zonas | undefined {
  return modules.get(sim);
}

/** La API de zonas (ZONAS_NULA sin el módulo), para quien solo lee. */
export function zonasApi(sim: Sim): ZonasApi {
  return modules.get(sim) ?? ZONAS_NULA;
}

const esInt = (v: unknown): v is number => Number.isInteger(v);
const esRect = (r: unknown): r is Rect => !!r && typeof r === "object" && [(r as Rect).x0, (r as Rect).y0, (r as Rect).x1, (r as Rect).y1].every(esInt);

/** ¿La orden tiene la forma del contrato? (el worker la mira antes de mandarla; el manejador vuelve a mirar). */
export function ordenZonaValida(c: unknown, map: GameMap): c is OrdenZona {
  if (!c || typeof c !== "object") return false;
  const o = c as Record<string, unknown>;
  if (o.type !== "zona" || !ACTS.includes(o.act as (typeof ACTS)[number])) return false;
  switch (o.act) {
    case "poner":
      return ZONAS_K.includes(o.k as ZonaK) && esInt(o.z) && o.z >= 0 && o.z < map.d && esRect(o.rect) && (o.id === undefined || esInt(o.id));
    case "recortar":
      return esInt(o.id) && esRect(o.rect);
    case "mover":
      return esInt(o.id) && esInt(o.dx) && esInt(o.dy);
    case "agrandar":
      return esInt(o.id) && esInt(o.rect) && esRect(o.a);
    case "quitar":
    case "abajo":
      return esInt(o.id);
    case "destino":
      return esInt(o.llave) && o.llave >= 0 && o.llave < map.size && (o.d === null || DESTINOS.includes(o.d as Destino));
  }
  return false;
}

interface SavedZonas {
  v: number;
  /** Próximo id. */
  n: number;
  /** Zonas: [id, clase (índice de ZONAS_K), z, día, x0, y0, x1, y1, …]. */
  z: number[][];
  /** Destinos: [id, llave, destino (índice de DESTINOS), día]. */
  d: number[][];
}

export class Zonas implements ZonasApi, ZonasObras, ZonasPlano {
  zonas: ZonaJugador[] = [];
  destinos: DestinoCuarto[] = [];
  private sig = 1;
  private ver = 0;
  /** Casilla → posición + 1 de su zona en `zonas` (0 = ninguna); null sin zonas. */
  private idx: PagedI32 | null = null;
  /** Costo de más por casilla de No pasar (lo lee el buscador de caminos); null sin No pasar. */
  private pen: PagedI32 | null = null;
  /** Casilla de suelo de un cuarto con destino → posición en `destinos`. */
  private dIdx = new Map<number, number>();
  /** Las casillas del cuarto de cada destino (por id), para ver si el cuarto cambió. Derivado del mapa. */
  private dTiles = new Map<number, Int32Array>();
  private registrado = false;
  /** Zona de cantera (zonas/cantera.ts): el aviso de hoy de las zonas de cantera, para su tarjeta (sin guardar). */
  faltaCantera: (() => string | null) | null = null;

  constructor(
    private readonly sim: Sim,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- lectura (no cambia nada)

  zonaEn(i: number): ZonaK | null {
    const ix = this.idx;
    if (ix === null || i < 0 || i >= this.sim.map.size) return null;
    const v = ix.get(i);
    return v === 0 ? null : this.zonas[v - 1].k;
  }

  destinoDe(i: number): Destino | null {
    if (this.destinos.length === 0) return null;
    const s = this.dIdx.get(i);
    return s === undefined ? null : this.destinos[s].d;
  }

  version(): number {
    return this.ver;
  }

  /** ¿Hay alguna zona de suelo? */
  hay(): boolean {
    return this.zonas.length > 0;
  }

  /** Algo que la tarjeta muestra cambió (el aviso de la zona de cantera): la pantalla rearma. */
  tocar(): void {
    this.ver++;
  }

  /** Las zonas de cantera, en orden de id (zonas/cantera.ts y la cava las leen). */
  canteras(): ZonaJugador[] {
    return this.zonas.filter((z) => z.k === "cantera").sort((a, b) => a.id - b.id);
  }

  /** La zona (o el destino) con ese id. */
  zona(id: number): ZonaJugador | undefined {
    return this.zonas.find((z) => z.id === id);
  }

  // ZonasObras
  veda(i: number): boolean {
    const k = this.zonaEn(i);
    return k !== null && k !== "adentro";
  }
  noAquiEn(i: number): boolean {
    return this.zonaEn(i) === "noaqui";
  }
  destino(i: number): Destino | null {
    return this.destinoDe(i);
  }

  /**
   * Puntos que las zonas suman al gancho del plano (`st.planoHook`): VEDA_PUNTOS donde no se pone nada solo, +PLANO_BONO
   * en el Huerto para el huerto y en el cuarto cuyo destino pide ese tipo, PLANO_CHOQUE si el destino pide otra cosa.
   */
  puntos(tipo: string, i: number): number {
    if (this.zonas.length === 0 && this.destinos.length === 0) return 0;
    let p = 0;
    const zk = this.zonaEn(i);
    if (zk === "huerto") p += tipo === "huerto" ? PLANO_BONO : VEDA_PUNTOS;
    else if (zk === "noaqui" || zk === "nopasar" || zk === "cantera") p += VEDA_PUNTOS;
    const d = this.destinoDe(i);
    if (d !== null) {
      const w = TIPO_DESTINO[tipo];
      if (w !== undefined) p += w === d ? PLANO_BONO : PLANO_CHOQUE;
    }
    return p;
  }

  /** La causa de una obra que siguió un destino ("Lo marcaste tú: cuarto para dormir"), o null. */
  causa(tipo: string, i: number): string | null {
    const d = this.destinoDe(i);
    return d !== null && TIPO_DESTINO[tipo] === d ? ZONAS_Z1.causa(DESTINO_DEF[d].nombre.toLowerCase()) : null;
  }

  /**
   * El refugio de quien está en `desde`: el camino a la casilla de Adentro más cercana (sin el costo de No pasar: es
   * huir), o null si no hay zona Adentro o no se llega. Lo usa la postura "Cerrar la boca" (9b).
   */
  refugio(desde: number, nodos = REFUGIO_NODOS): Int32Array | null {
    if (!this.zonas.some((z) => z.k === "adentro")) return null;
    return this.pf.sinEvitar(() => this.pf.nearest(desde, (i) => this.zonaEn(i) === "adentro", nodos));
  }

  /** Lo que ve la pantalla (Snapshot.zonas): cada zona y cada destino con su poste, lo deducido y lo que falta. */
  vista(): ZonasView {
    const m = this.sim.map;
    const ob = obrasOf(this.sim);
    const out: ZonaVista[] = [];
    const fc = this.faltaCantera?.() ?? null;
    for (const z of this.zonas)
      out.push({ id: z.id, k: z.k, cuarto: false, z: z.z, rects: z.rects.map((r) => ({ ...r })), poste: m.idx(z.rects[0].x0, z.rects[0].y0, z.z), deducido: "", falta: z.k === "cantera" && fc ? [fc] : [] });
    for (const d of this.destinos) {
      const t = this.dTiles.get(d.id) ?? new Int32Array(0);
      const ded = ob?.cuartoDeducido(d.llave);
      out.push({
        id: d.id,
        k: d.d,
        cuarto: true,
        z: m.zOf(d.llave),
        rects: tiras(m, t),
        poste: this.boca(t) ?? d.llave,
        deducido: ded?.nombre ?? ZONAS_Z1.nada,
        falta: this.falta(d),
      });
    }
    return { version: this.ver, zonas: out };
  }

  /** Lo que le falta al cuarto con destino `d` (regla 2: "falta: agua cerca"). */
  falta(d: DestinoCuarto): string[] {
    const c = obrasOf(this.sim)?.contenidoCuarto(d.llave);
    if (!c) return [];
    const f: string[] = [];
    switch (d.d) {
      case "dormir":
        if (!c.camas) f.push(ZONAS_FALTA.camas);
        break;
      case "curar":
        if (!c.camas) f.push(ZONAS_FALTA.camas);
        if (!this.aguaCerca(d.llave)) f.push(ZONAS_FALTA.agua);
        if (!this.luz(d.llave)) f.push(ZONAS_FALTA.luz);
        break;
      case "guardar":
        if (!c.guarda) f.push(ZONAS_FALTA.guarda);
        break;
      case "trabajar":
        if (!c.oficio) f.push(ZONAS_FALTA.oficio);
        break;
      case "comer":
        if (!c.fuego) f.push(ZONAS_FALTA.fuego);
        break;
      case "aislar":
        if (!c.camas) f.push(ZONAS_FALTA.cama);
        break;
    }
    return f;
  }

  private aguaCerca(i: number): boolean {
    const m = this.sim.map;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    for (let yy = Math.max(0, y - AGUA_CERCA); yy <= Math.min(m.h - 1, y + AGUA_CERCA); yy++)
      for (let xx = Math.max(0, x - AGUA_CERCA); xx <= Math.min(m.w - 1, x + AGUA_CERCA); xx++) if (m.tiles[m.idx(xx, yy, z)] === Tile.Water) return true;
    return false;
  }

  private luz(i: number): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return false;
    const m = this.sim.map;
    for (let h = 0; h < sa.hearthPos.length; h++) {
      const p = sa.hearthPos[h];
      if (sa.hearthFuel[h] > 0 && m.zOf(p) === m.zOf(i) && Math.max(Math.abs(m.xOf(p) - m.xOf(i)), Math.abs(m.yOf(p) - m.yOf(i))) <= HEARTH_RADIUS) return true;
    }
    return false;
  }

  /** Una boca del cuarto (casilla caminable vecina que no es del cuarto), para el poste. */
  private boca(t: Int32Array): number | null {
    const m = this.sim.map;
    const dentro = new Set(t);
    for (let k = 0; k < t.length; k++) {
      const i = t[k];
      const x = m.xOf(i),
        y = m.yOf(i),
        z = m.zOf(i);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        if (!m.inBounds(x + dx, y + dy, z)) continue;
        const j = m.idx(x + dx, y + dy, z);
        if (!dentro.has(j) && m.walkable(j)) return j;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- órdenes

  /** El manejador de la orden `{type: "zona"}` (OrdenZona del contrato). */
  orden(c: OrdenZona): void {
    if (!ordenZonaValida(c, this.sim.map)) return;
    const sim = this.sim;
    switch (c.act) {
      case "poner": {
        const r = this.norm(c.rect);
        if (!r) return void sim.say(ZONAS_Z1.fuera);
        const ok = this.poner(c.k, c.z, r, c.id, true);
        if (ok) this.despues(c.k, c.z, r);
        return;
      }
      case "recortar": {
        const zo = this.zona(c.id);
        const r = this.norm(c.rect);
        if (!zo || !r) return;
        if (this.recortar(zo, r)) this.cambio();
        return;
      }
      case "mover": {
        const zo = this.zona(c.id);
        if (!zo || (c.dx === 0 && c.dy === 0)) return;
        const rs = zo.rects.map((r) => this.norm({ x0: r.x0 + c.dx, y0: r.y0 + c.dy, x1: r.x1 + c.dx, y1: r.y1 + c.dy })).filter((r): r is Rect => r !== null);
        if (!rs.length || this.choca(zo.k, zo.z, rs, zo.id)) return void sim.say(rs.length ? ZONAS_LINEA.pisada : ZONAS_Z1.fuera);
        zo.rects = rs;
        this.cambio();
        this.despues(zo.k, zo.z, null);
        return;
      }
      case "agrandar": {
        const zo = this.zona(c.id);
        const a = this.norm(c.a);
        if (!zo || !a || c.rect < 0 || c.rect >= zo.rects.length) return;
        const rs = zo.rects.slice();
        rs[c.rect] = a;
        if (this.choca(zo.k, zo.z, rs, zo.id)) return void sim.say(ZONAS_LINEA.pisada);
        zo.rects = rs;
        this.cambio();
        this.despues(zo.k, zo.z, a);
        return;
      }
      case "quitar": {
        const k = this.zonas.findIndex((z) => z.id === c.id);
        if (k >= 0) {
          sim.say(ZONAS_Z1.quitadaZona(`la zona ${ZONA_DEF[this.zonas[k].k].nombre}`));
          this.zonas.splice(k, 1);
          this.cambio();
          return;
        }
        const d = this.destinos.findIndex((x) => x.id === c.id);
        if (d >= 0) {
          this.quitarDestino(d);
          sim.say(ZONAS_Z1.sinDestino);
        }
        return;
      }
      case "destino":
        return this.ponerDestino(c.llave, c.d);
      case "abajo": {
        const zo = this.zona(c.id);
        const m = sim.map;
        if (!zo || (zo.k !== "adentro" && zo.k !== "nopasar") || zo.z + 1 >= m.d) return;
        // El mismo rectángulo, recortado a lo caminable del nivel de abajo (su caja); lo que no tiene suelo no baja.
        const rs: Rect[] = [];
        for (const r of zo.rects) {
          let x0 = m.w,
            y0 = m.h,
            x1 = -1,
            y1 = -1;
          for (let y = r.y0; y <= r.y1; y++)
            for (let x = r.x0; x <= r.x1; x++)
              if (m.walkable(m.idx(x, y, zo.z + 1))) {
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
              }
          if (x1 >= 0) rs.push({ x0, y0, x1, y1 });
        }
        if (!rs.length) return void sim.say(ZONAS_Z1.fuera);
        if (this.choca(zo.k, zo.z + 1, rs, -1)) return void sim.say(ZONAS_LINEA.pisada);
        if (this.lleno()) return void sim.say(ZONAS_LINEA.tope);
        this.zonas.push({ id: this.sig++, k: zo.k, z: zo.z + 1, rects: rs, dia: this.dia() });
        this.cambio();
        sim.say(ZONAS_Z1.puesta(`la zona ${ZONA_DEF[zo.k].nombre}`));
        this.despues(zo.k, zo.z + 1, null);
        return;
      }
    }
  }

  /** ZonasObras y ZonasPlano: ⊘ Aquí no / Permitir de una obra o de una parcela del plano (sin líneas: las dicen ellos). */
  noAqui(z: number, x0: number, y0: number, x1: number, y1: number, on: boolean): boolean {
    const r = this.norm({ x0, y0, x1, y1 });
    if (!r || z < 0 || z >= this.sim.map.d) return false;
    if (on) return this.poner("noaqui", z, r, undefined, false);
    let hecho = false;
    for (const zo of this.zonas.slice()) if (zo.k === "noaqui" && zo.z === z && this.recortar(zo, r)) hecho = true;
    if (hecho) this.cambio();
    return hecho;
  }

  /**
   * Pone el rectángulo `r` en una zona de clase `k` del nivel `z`: la zona `id` si viene (de esa clase y nivel), la de
   * la misma clase que pisa si hay una, o una zona nueva. No se pisa otra clase de zona tuya ("Ahí ya hay una zona
   * tuya") ni se pasa el tope. Devuelve si se puso.
   */
  private poner(k: ZonaK, z: number, r: Rect, id: number | undefined, decir: boolean): boolean {
    const sim = this.sim;
    let zo = id !== undefined ? this.zona(id) : undefined;
    if (id !== undefined && (!zo || zo.k !== k || zo.z !== z)) return false;
    if (this.choca(k, z, [r], zo ? zo.id : -1)) {
      if (decir) sim.say(ZONAS_LINEA.pisada);
      return false;
    }
    if (!zo) zo = this.misma(k, z, r);
    if (zo && zo.rects.some((q) => q.x0 <= r.x0 && q.y0 <= r.y0 && q.x1 >= r.x1 && q.y1 >= r.y1)) return true; // ya estaba
    if (zo && zo.rects.length >= RECTS_MAX) zo = undefined;
    if (!zo) {
      if (this.lleno()) {
        if (decir) sim.say(ZONAS_LINEA.tope);
        return false;
      }
      zo = { id: this.sig++, k, z, rects: [], dia: this.dia() };
      this.zonas.push(zo);
    }
    zo.rects.push(r);
    this.cambio();
    if (decir) sim.say(ZONAS_Z1.puesta(`la zona ${ZONA_DEF[k].nombre}`));
    return true;
  }

  /** Lo que sigue a poner o mover una zona: el Huerto planta lo suyo; lo que veda desarma las obras solas y avisa al plano. */
  private despues(k: ZonaK, z: number, r: Rect | null): void {
    const sim = this.sim;
    if (k === "huerto" && r) {
      // Como el 🌱 de siempre (Sim.buildFarm): cada casilla de suelo libre, mientras alcance la piedra.
      let n = 0;
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (sim.buildFarm(x, y, z)) n++;
      if (n) eventsOf(sim)?.ctx.metrics.markDirty(z);
    }
    if (k === "adentro") return;
    obrasOf(sim)?.desarmarPisadas();
    planoOf(sim)?.generar();
  }

  /** ¿Algún rectángulo pisa una zona tuya de otra clase (o, con `propia` ≥ 0, cualquier otra zona)? */
  private choca(k: ZonaK, z: number, rs: Rect[], propia: number): boolean {
    const ix = this.idx;
    if (ix === null) return false;
    const m = this.sim.map;
    for (const r of rs)
      for (let y = r.y0; y <= r.y1; y++)
        for (let x = r.x0; x <= r.x1; x++) {
          const v = ix.get(m.idx(x, y, z));
          if (v === 0) continue;
          const o = this.zonas[v - 1];
          if (o.id !== propia && (o.k !== k || propia >= 0)) return true;
        }
    return false;
  }

  /** La zona de clase `k` del nivel `z` que el rectángulo pisa (la primera), o undefined. */
  private misma(k: ZonaK, z: number, r: Rect): ZonaJugador | undefined {
    const ix = this.idx;
    if (ix === null) return undefined;
    const m = this.sim.map;
    for (let y = r.y0; y <= r.y1; y++)
      for (let x = r.x0; x <= r.x1; x++) {
        const v = ix.get(m.idx(x, y, z));
        if (v !== 0 && this.zonas[v - 1].k === k) return this.zonas[v - 1];
      }
    return undefined;
  }

  /** Resta `r` de la zona (cada rectángulo se parte en hasta cuatro). Si no queda nada, la zona se va. */
  private recortar(zo: ZonaJugador, r: Rect): boolean {
    const out: Rect[] = [];
    let toca = false;
    for (const q of zo.rects) {
      if (q.x1 < r.x0 || q.x0 > r.x1 || q.y1 < r.y0 || q.y0 > r.y1) {
        out.push(q);
        continue;
      }
      toca = true;
      if (q.y0 < r.y0) out.push({ x0: q.x0, y0: q.y0, x1: q.x1, y1: r.y0 - 1 });
      if (q.y1 > r.y1) out.push({ x0: q.x0, y0: r.y1 + 1, x1: q.x1, y1: q.y1 });
      const ya = Math.max(q.y0, r.y0),
        yb = Math.min(q.y1, r.y1);
      if (q.x0 < r.x0) out.push({ x0: q.x0, y0: ya, x1: r.x0 - 1, y1: yb });
      if (q.x1 > r.x1) out.push({ x0: r.x1 + 1, y0: ya, x1: q.x1, y1: yb });
    }
    if (!toca) return false;
    if (out.length > RECTS_MAX) {
      this.sim.say(ZONAS_LINEA.tope);
      return false;
    }
    if (out.length) zo.rects = out;
    else this.zonas.splice(this.zonas.indexOf(zo), 1);
    return true;
  }

  private ponerDestino(llave: number, d: Destino | null): void {
    const sim = this.sim;
    const ob = obrasOf(sim);
    if (!ob) return;
    let k = this.dIdx.get(llave) ?? this.destinos.findIndex((x) => x.llave === llave);
    if (k < 0) k = -1;
    if (d === null) {
      if (k >= 0) {
        this.quitarDestino(k);
        sim.say(ZONAS_Z1.sinDestino);
      }
      return;
    }
    const g = ob.geoCuarto(llave);
    if (!g.cerrado) return void sim.say(ZONAS_UI.abierto);
    if (k >= 0) {
      if (this.destinos[k].d === d) return;
      this.destinos[k].d = d;
    } else {
      if (this.lleno()) return void sim.say(ZONAS_LINEA.tope);
      const nuevo: DestinoCuarto = { id: this.sig++, llave, d, dia: this.dia() };
      this.destinos.push(nuevo);
      this.dTiles.set(nuevo.id, Int32Array.from(g.tiles));
    }
    this.cambioDestinos();
    sim.say(ZONAS_Z1.destino(DESTINO_DEF[d].nombre.toLowerCase()));
    ob.desarmarPisadas();
  }

  private quitarDestino(k: number): void {
    this.dTiles.delete(this.destinos[k].id);
    this.destinos.splice(k, 1);
    this.cambioDestinos();
  }

  // ---------------------------------------------------------------- el cuarto que cambia (regla 5)

  /**
   * `sim.settleHooks`: si el cuarto de un destino dejó de estar cerrado (se abrió una pared, se cavó de más), el
   * destino se quita con una línea; si cambió de forma (se agrandó), su índice se rehace. Leer no cambia nada: esto
   * corre al final de cada tick y tras cada orden, nunca al leer.
   */
  settle(): void {
    if (this.destinos.length === 0) return;
    const ob = obrasOf(this.sim);
    if (!ob) return;
    let cambio = false;
    const vistos = new Set<number>();
    for (let k = 0; k < this.destinos.length; k++) {
      const d = this.destinos[k];
      const g = ob.geoCuarto(d.llave);
      // Dos destinos en el mismo cuarto (se juntaron dos cuartos): queda el más viejo.
      if (!g.cerrado || vistos.has(g.tiles[0])) {
        if (!g.cerrado) this.sim.say(ZONAS_LINEA.quitada.replace("{d}", `cuarto para ${DESTINO_DEF[d.d].nombre.toLowerCase()}`));
        this.dTiles.delete(d.id);
        this.destinos.splice(k--, 1);
        cambio = true;
        continue;
      }
      vistos.add(g.tiles[0]);
      const t = this.dTiles.get(d.id);
      if (!t || !iguales(t, g.tiles)) {
        this.dTiles.set(d.id, Int32Array.from(g.tiles));
        cambio = true;
      }
    }
    if (cambio) this.cambioDestinos();
  }

  // ---------------------------------------------------------------- índices

  private cambio(): void {
    this.reindex();
    this.registrar();
    this.ver++;
  }

  private cambioDestinos(): void {
    this.dIdx.clear();
    for (let s = 0; s < this.destinos.length; s++) {
      const t = this.dTiles.get(this.destinos[s].id);
      if (t) for (let k = 0; k < t.length; k++) if (!this.dIdx.has(t[k])) this.dIdx.set(t[k], s);
    }
    this.registrar();
    this.ver++;
  }

  /** Rehace el índice por páginas de las zonas de suelo y el costo de No pasar del buscador de caminos. */
  private reindex(): void {
    const m = this.sim.map;
    if (this.zonas.length === 0) {
      this.idx = null;
      this.pen = null;
      this.pf.evitar = null;
      return;
    }
    const ix = this.idx ?? new PagedI32(m.size, 0);
    ix.reset();
    const hayPen = this.zonas.some((z) => z.k === "nopasar");
    const pen = hayPen ? (this.pen ?? new PagedI32(m.size, 0)) : null;
    pen?.reset();
    for (let s = 0; s < this.zonas.length; s++) {
      const zo = this.zonas[s];
      const p = zo.k === "nopasar" ? pen : null;
      for (const r of zo.rects)
        for (let y = r.y0; y <= r.y1; y++)
          for (let x = r.x0; x <= r.x1; x++) {
            const i = m.idx(x, y, zo.z);
            ix.set(i, s + 1);
            if (p !== null) p.set(i, COSTO_NOPASAR);
          }
    }
    this.idx = ix;
    this.pen = pen;
    this.pf.evitar = pen;
  }

  /** El bloque se registra con la primera zona: sin zonas, el archivo y la huella son los de antes. */
  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(ZONAS_BLOB, () => this.serialize());
  }

  private lleno(): boolean {
    return this.zonas.length + this.destinos.length >= ZONAS_MAX;
  }

  private dia(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }

  /** El rectángulo con sus bordes en orden y recortado al mapa (null si queda fuera). */
  private norm(r: Rect): Rect | null {
    const m = this.sim.map;
    const x0 = Math.max(0, Math.min(r.x0, r.x1)),
      x1 = Math.min(m.w - 1, Math.max(r.x0, r.x1)),
      y0 = Math.max(0, Math.min(r.y0, r.y1)),
      y1 = Math.min(m.h - 1, Math.max(r.y0, r.y1));
    return x0 > x1 || y0 > y1 ? null : { x0, y0, x1, y1 };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedZonas = {
      v: ZONAS_FORMAT,
      n: this.sig,
      z: this.zonas.map((z) => [z.id, ZONAS_K.indexOf(z.k), z.z, z.dia, ...z.rects.flatMap((r) => [r.x0, r.y0, r.x1, r.y1])]),
      d: this.destinos.map((d) => [d.id, d.llave, DESTINOS.indexOf(d.d), d.dia]),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseZonasBlob(buf);
    const m = this.sim.map;
    this.sig = Math.max(1, o.n);
    this.zonas = [];
    for (const r of o.z) {
      const k = ZONAS_K[r[1]];
      if (!k || !(r[2] >= 0 && r[2] < m.d) || r.length < 8) continue;
      const rects: Rect[] = [];
      for (let j = 4; j + 3 < r.length && rects.length < RECTS_MAX; j += 4) {
        const q = this.norm({ x0: r[j], y0: r[j + 1], x1: r[j + 2], y1: r[j + 3] });
        if (q) rects.push(q);
      }
      if (rects.length) this.zonas.push({ id: r[0], k, z: r[2], dia: r[3], rects });
    }
    this.destinos = [];
    this.dTiles.clear();
    const ob = obrasOf(this.sim);
    for (const r of o.d) {
      const d = DESTINOS[r[2]];
      if (!d || !(r[1] >= 0 && r[1] < m.size)) continue;
      this.destinos.push({ id: r[0], llave: r[1], d, dia: r[3] });
      this.dTiles.set(r[0], ob ? Int32Array.from(ob.geoCuarto(r[1]).tiles) : new Int32Array(0));
    }
    this.reindex();
    this.cambioDestinos(); // registra el bloque y sube la versión
  }
}

/** Valida un bloque "zonas" (lanza si está dañado). */
export function parseZonasBlob(buf: ArrayBuffer): SavedZonas {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedZonas>;
  if (!o || typeof o !== "object" || o.v !== ZONAS_FORMAT) throw new Error("bloque de zonas inválido");
  const filas = (v: unknown): number[][] => (Array.isArray(v) ? v.filter((r): r is number[] => Array.isArray(r) && r.every(esInt)) : []);
  return { v: ZONAS_FORMAT, n: esInt(o.n) ? o.n : 1, z: filas(o.z), d: filas(o.d).filter((r) => r.length >= 4) };
}

function iguales(a: Int32Array, b: Int32Array): boolean {
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
  return true;
}

/** Las casillas de un cuarto como tiras horizontales (rectángulos de una fila), para dibujarlo. */
function tiras(m: GameMap, t: Int32Array): Rect[] {
  const s = Array.from(t).sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let k = 0; k < s.length; ) {
    let j = k;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1 && m.yOf(s[j + 1]) === m.yOf(s[k])) j++;
    out.push({ x0: m.xOf(s[k]), y0: m.yOf(s[k]), x1: m.xOf(s[j]), y1: m.yOf(s[k]) });
    k = j + 1;
  }
  return out;
}

/**
 * Instala las zonas (después del plano): la orden "zona", los ganchos que leen el plano, las obras, la vista, el
 * gancho de puntos y el buscador de caminos, el destino que se quita solo y el bloque (si la partida lo trae).
 */
export function installZonas(sim: Sim, st: SystemsState, pf: PathFinder): Zonas {
  const zs = new Zonas(sim, pf);
  modules.set(sim, zs);
  const ob = obrasOf(sim);
  if (ob) ob.zonasHook = zs;
  const pl = planoOf(sim);
  if (pl) pl.zonasHook = zs;
  const blob = sim.restoreBlobs?.[ZONAS_BLOB];
  if (blob) {
    zs.restore(blob);
    delete sim.restoreBlobs![ZONAS_BLOB];
  }
  // El gancho de puntos (obras, sitio ideal) y el de los objetos: el plano sigue igual; las zonas suman lo suyo.
  const base = st.planoHook;
  st.planoHook = (tipo, i) => (base ? base(tipo, i) : 0) + zs.puntos(tipo, i);
  const baseCausa = st.planoCausaHook;
  st.planoCausaHook = (tipo, i) => zs.causa(tipo, i) ?? (baseCausa ? baseCausa(tipo, i) : "");
  const vi = vistaOf(sim);
  if (vi) {
    const vBase = vi.planoHook;
    vi.planoHook = (tipo, i) => (vBase ? vBase(tipo, i) : 0) + zs.puntos(tipo, i);
    vi.zonaHook = (i) => zs.veda(i);
  }
  sim.onCommand("zona", (_s, c: Command) => {
    if (c.type === "zona") zs.orden(c);
  });
  sim.settleHooks.push(() => zs.settle());
  return zs;
}
