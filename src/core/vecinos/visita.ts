/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"): la ciudad de un clan como `Escena` (contrato en src/core/escena). Se
 * levanta de su ficha con `levantarCiudad` (levantar.ts) cuando se entra a mirar y se tira al salir: no se guarda.
 *
 * LA GENTE (paz): hasta `max` personas a la vista (60; 40 en calidad baja), cada una con su casa y un destino del día
 * (la plaza, el pozo, un huerto, el taller u otra casa). La posición sale SOLO del tick de la partida: sale de su casa
 * entre las 6 y las 8, anda su ruta (una casilla cada `PASO` ticks, cuatro horas como mucho), se queda en su destino,
 * vuelve entre las 17 y las 19 y de noche está adentro (no se ve). Las rutas se arman una vez con un campo de
 * distancias desde la plaza (BFS en el nivel 0): de la casa baja hacia la plaza y del destino también, y se cortan
 * donde se juntan. Nadie pisa un muro.
 *
 * Costo: armar ~100 ms (el generador local de su celda); `paso` es O(gente) sin buscar caminos (< 0,05 ms).
 */
import type { Sim } from "../sim";
import { Tile, type GameMap } from "../map";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { Activity } from "../agents";
import { AGENT_STRIDE, A_X, A_Y, A_ACT, A_ID, A_PERSON, A_MOOD, A_FLAGS, MOOD_UNKNOWN, FLAG_CHILD, FLAG_ELDER, HEARTH_LIT } from "../protocol";
import type { Escena, CasaEscena, GenteEscena, FotoEscena } from "../escena";
import { worldOf } from "../world";
import { siteAt } from "../world/eval";
import { Hito, eraCiudad } from "../../content/vecinos";
import { VISITA, APRENDER, RUINAS_VISITA, oficioDe } from "../../content/visita";
import { HallazgoK, sacan } from "./ruinas";
import type { Viaje } from "../comercio/caravana";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { saberOf } from "../saber";
import { caravanasOf } from "../comercio/caravana";
import { nuestrosEn, suyosAqui, NuestroK, NUESTROS_A_LA_VISTA, type Nuestro, type SuyoAqui } from "./nuestros";
import { vecinosOf } from ".";
import { Mat } from "../materials";
import { Roto } from "./roto";
import { levantarCiudad, EstadoCasa, LADO, h, type EntradaCiudad, type PlanoCiudad } from "./levantar";

/** Ticks por casilla al andar (como un colono sin apuro). */
export const PASO = 5;
export const GENTE_MAX = 60;
export const GENTE_MAX_BAJA = 40;
/** Primer id de persona de la gente de las ciudades vecinas (no choca con la colonia: sus personas son < 20000). */
export const PERSONA_VECINA = 20000;
const HORA = TICKS_PER_DAY / 24;
/** Lo más que tarda una ruta (así a las 23 todos están adentro: vuelven de 17 a 19). */
const ANDA_MAX = 4 * HORA;

/** Lo que hace falta de la partida para levantar la ciudad del clan `c` (null sin mundo o sin ciudades vecinas). */
export function entradaDe(sim: Sim, c: number): EntradaCiudad | null {
  const w = worldOf(sim);
  const v = vecinosOf(sim);
  const f = v?.ficha(c);
  const cl = w?.world.clans[c];
  if (!w || !f || !cl) return null;
  let sube: number | undefined;
  for (const [t, k] of f.h) if (k === Hito.SubeEra) sube = t;
  return {
    mundo: w.world.seed,
    clan: c,
    sitio: siteAt(w.world, cl.x, cl.y),
    era: f.e,
    gente: [w.pop[c * 3], w.pop[c * 3 + 1], w.pop[c * 3 + 2]],
    pico: f.p,
    ...(f.m ? { muralla: [f.m[0], f.m[1]] as const } : {}),
    ...(f.q !== undefined ? { quiebra: f.q } : {}),
    ...(sube !== undefined ? { subeEra: sube } : {}),
    ruina: !!w.gone[c],
    ...(f.r?.length ? { roto: f.r.map((x) => [x[0], x[1], x[2]]) } : {}),
    belicoso: !!cl.warlike,
    fe: cl.values[5] ?? 0,
    artesania: cl.values[7] ?? 0,
    tick: sim.tick,
  };
}

/**
 * Ciudades vecinas, parte 4: lo que se ve de la gente al tocar (no cambia la ciudad ni su gente de la parte 2): los
 * oficios que no sabemos (con si los nuestros los miran o ya los miraron), los nuestros que viven allá y los parientes
 * de los suyos que viven con nosotros. Lo arma `visitaDe` de la partida; vacío, la visita es la de antes.
 */
export interface VidaCiudad {
  oficios: { id: string; nombre: string; estado: 0 | 1 | 2 }[];
  /** Quién de la caravana mira (para "lo mira de cerca"). */
  mira: string;
  nuestros: Nuestro[];
  suyos: SuyoAqui[];
  /** Cabo de las ruinas: lo que se ve en la ciudad de un clan caído (ruinas.ts). */
  ruina?: RuinaVida;
}

/** Cabo de las ruinas: lo que dicen las casas caídas al tocarlas (de la caravana que está allá; sin ella, solo el año). */
export interface RuinaVida {
  /** Año de la caída. */
  anio: number;
  /** Casa (k) donde asoma la pieza, −1 en la despensa honda, −2 si no hay. */
  pieza: number;
  /** El viaje de los nuestros allá (para saber si ya se quedaron el día de sacarla) y quién la saca. */
  viaje: Pick<Viaje, "q"> | null;
  quien: string;
  /** La casa de los forasteros (k) y los nuestros que vivían en ella, o −1. */
  forasteros: number;
  nombres: string[];
}
export const VIDA_VACIA: VidaCiudad = { oficios: [], mira: "", nuestros: [], suyos: [] };

interface Persona {
  casa: number;
  /** Ruta de la puerta de su casa a su destino (casillas del nivel 0). */
  ruta: Int32Array;
  sale: number;
  vuelve: number;
  flags: number;
  oficio: number;
}

/** Campo de distancias por casillas caminables del nivel 0 desde `desde` (−1 = no se llega). */
function campo(m: GameMap, desde: number): Int32Array {
  const L = m.w;
  const n = m.w * m.h;
  const d = new Int32Array(n).fill(-1);
  const cola = new Int32Array(n);
  let a = 0, b = 0;
  d[desde] = 0;
  cola[b++] = desde;
  while (a < b) {
    const i = cola[a++];
    const x = i % L, y = (i / L) | 0;
    for (let k = 0; k < 4; k++) {
      const X = x + (k === 0 ? 1 : k === 1 ? -1 : 0), Y = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (X < 0 || Y < 0 || X >= L || Y >= m.h) continue;
      const j = Y * L + X;
      if (d[j] >= 0 || !caminable(m.tiles[j])) continue;
      d[j] = d[i] + 1;
      cola[b++] = j;
    }
  }
  return d;
}

const caminable = (t: number) => t === Tile.Open || t === Tile.Farm || t === Tile.Hearth;

/** De `i` hacia la plaza por el campo (la vecina más baja, en orden fijo). */
function bajar(m: GameMap, d: Int32Array, i: number): number[] {
  const out = [i];
  const L = m.w;
  while (d[i] > 0) {
    const x = i % L, y = (i / L) | 0;
    let nx = -1;
    for (const j of [i + 1, i - 1, i + L, i - L]) {
      const X = j % L, Y = (j / L) | 0;
      if (j < 0 || j >= d.length || Math.abs(X - x) + Math.abs(Y - y) !== 1) continue;
      if (d[j] >= 0 && d[j] < d[i] && (nx < 0 || d[j] < d[nx])) nx = j;
    }
    if (nx < 0) break;
    out.push((i = nx));
  }
  return out;
}

export class VisitaCiudad implements Escena {
  readonly id: string;
  readonly mapa: GameMap;
  readonly muros: Uint8Array;
  readonly casas: CasaEscena[];
  readonly gente: GenteEscena;
  private readonly gentes: Persona[] = [];
  private readonly agentes: Int16Array;
  private readonly hogueras: Int16Array;
  private nombres = new Map<number, string>();
  /** Solo vista (la demo por enlace): ticks que se corre el reloj de la ciudad, para verla de día a cualquier hora. */
  desfase = 0;
  /** Parte 4: cuántos son de la ciudad (los de después son los nuestros) y la casa de los forasteros (−1 si nadie). */
  readonly base: number;
  readonly forasteros: number;

  constructor(
    readonly clan: number,
    readonly nombre: string,
    readonly plano: PlanoCiudad,
    readonly entrada: EntradaCiudad,
    /** Nombre de la persona `k` de la ciudad (en su lengua; puro). */
    private readonly nombrar: (k: number) => string,
    max = GENTE_MAX,
    readonly vida: VidaCiudad = VIDA_VACIA,
  ) {
    this.id = `ciudad:${clan}`;
    this.mapa = plano.map;
    this.muros = plano.muros;
    const m = plano.map;
    const L = m.w;
    this.casas = plano.casas.map((c) => {
      const adentro: number[] = [];
      for (let j = 1; j < 4; j++) for (let i = 1; i < 4; i++) adentro.push((c.y + j) * L + c.x + i);
      return { puerta: c.puerta, adentro, viven: c.viven };
    });
    // La gente a la vista: una de cada tres, hasta `max`; sin casas vivas, nadie.
    const vivas = plano.casas.filter((c) => c.estado === EstadoCasa.Viva);
    const total = entrada.gente[0] + entrada.gente[1] + entrada.gente[2];
    const n = vivas.length ? Math.min(max, Math.max(4, Math.ceil(total / 3))) : 0;
    const d = campo(m, plano.plaza);
    const destinos: number[] = [plano.plaza, plano.pozo];
    if (plano.taller >= 0) destinos.push(plano.taller);
    for (let k = 0; k < plano.huertos.length; k += 16) destinos.push(plano.huertos[k]);
    const sem = h(entrada.mundo, clan, 0x7151);
    const ninos = entrada.gente[0], viejos = entrada.gente[2];
    for (let k = 0; k < n; k++) {
      const casa = vivas[k % vivas.length];
      const inicio = afuera(m, casa.puerta, casa.lado);
      const r = h(sem, k, 1);
      let fin = r % 3 === 0 ? afuera(m, vivas[(k * 7 + 3) % vivas.length].puerta, vivas[(k * 7 + 3) % vivas.length].lado) : destinos[r % destinos.length];
      // Un destino que no se alcanza (o es su propia casa) pasa a la plaza.
      if (d[fin] < 0 || fin === inicio) fin = plano.plaza;
      // Junto al fuego o el pozo, no encima: una casilla al lado, fija por persona.
      if (fin === plano.plaza || fin === plano.pozo) fin = cercaDe(m, d, fin, r >>> 8);
      const ruta = d[inicio] < 0 ? Int32Array.of(inicio) : rutaEntre(m, d, inicio, fin);
      const u = (r >>> 4) % 1000;
      const flags = u * (ninos + total) < ninos * 1000 ? FLAG_CHILD : u * total > (total - viejos) * 1000 ? FLAG_ELDER : 0;
      this.gentes.push({
        casa: plano.casas.indexOf(casa),
        ruta,
        sale: 6 * HORA + (h(sem, k, 2) % (2 * HORA)),
        vuelve: 17 * HORA + (h(sem, k, 3) % (2 * HORA)),
        flags,
        oficio: h(sem, k, 4),
      });
    }
    // Parte 4: los nuestros que viven aquí salen de la casa de los forasteros (la de más afuera) y andan como los demás.
    this.base = n;
    this.forasteros = vida.nuestros.length && vivas.length ? plano.casas.indexOf(vivas[vivas.length - 1]) : -1;
    const ver = this.forasteros >= 0 ? Math.min(NUESTROS_A_LA_VISTA, vida.nuestros.length) : 0;
    for (let j = 0; j < ver; j++) {
      const casa = plano.casas[this.forasteros];
      const inicio = afuera(m, casa.puerta, casa.lado);
      const r = h(sem, 0x0f0, j);
      let fin = r % 2 ? plano.plaza : destinos[r % destinos.length];
      if (d[fin] < 0 || fin === inicio) fin = plano.plaza;
      if (fin === plano.plaza || fin === plano.pozo) fin = cercaDe(m, d, fin, r >>> 8);
      this.gentes.push({
        casa: this.forasteros,
        ruta: d[inicio] < 0 ? Int32Array.of(inicio) : rutaEntre(m, d, inicio, fin),
        sale: 6 * HORA + (h(sem, 0x0f1, j) % (2 * HORA)),
        vuelve: 17 * HORA + (h(sem, 0x0f2, j) % (2 * HORA)),
        flags: 0,
        oficio: 0,
      });
    }
    const nt = n + ver;
    this.gente = { n: nt, pos: new Int32Array(nt).fill(-1), act: new Uint8Array(nt), flags: new Uint16Array(nt) };
    for (let k = 0; k < nt; k++) this.gente.flags[k] = this.gentes[k].flags;
    this.agentes = new Int16Array(nt * AGENT_STRIDE);
    const hs: number[] = [];
    for (const i of [plano.plaza, plano.taller]) if (i >= 0 && m.tiles[i] === Tile.Hearth) hs.push(i % L, (i / L) | 0, HEARTH_LIT);
    this.hogueras = Int16Array.from(hs);
    this.paso(entrada.tick);
  }

  /** La posición de cada uno sale solo del tick (puede saltar: la colonia a 4× o una carga). */
  paso(tick: number): void {
    const t = (((tick + this.desfase) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
    const g = this.gente;
    for (let k = 0; k < g.n; k++) {
      const p = this.gentes[k];
      const largo = p.ruta.length;
      // Andar: una casilla cada PASO ticks, sin pasar de ANDA_MAX (una ruta muy larga se anda más rápido).
      const anda = Math.min((largo - 1) * PASO, ANDA_MAX);
      const en = (dt: number) => (anda > 0 ? Math.min(largo - 1, Math.floor((dt * (largo - 1)) / anda)) : largo - 1);
      let pos = -1, act = Activity.Idle;
      if (t >= p.sale && t < p.vuelve + anda) {
        if (t < p.sale + anda) {
          pos = p.ruta[en(t - p.sale)];
          act = Activity.Walking;
        } else if (t < p.vuelve) pos = p.ruta[largo - 1];
        else {
          pos = p.ruta[largo - 1 - en(t - p.vuelve)];
          act = Activity.Walking;
        }
      }
      g.pos[k] = pos;
      g.act[k] = act;
    }
  }

  foto(): FotoEscena {
    const g = this.gente;
    const L = this.mapa.w;
    let n = 0;
    const a = this.agentes;
    for (let k = 0; k < g.n; k++) {
      const pos = g.pos[k];
      if (pos < 0) continue;
      const o = n * AGENT_STRIDE;
      a[o + A_X] = pos % L;
      a[o + A_Y] = (pos / L) | 0;
      a[o + A_ACT] = g.act[k];
      a[o + 3] = 0;
      a[o + A_ID] = k;
      a[o + A_PERSON] = PERSONA_VECINA + this.clan * 64 + k;
      a[o + A_MOOD] = MOOD_UNKNOWN;
      a[o + A_FLAGS] = g.flags[k];
      a[o + 8] = 0;
      n++;
    }
    return { agentes: a.slice(0, n * AGENT_STRIDE), hogueras: this.hogueras.slice() };
  }

  /** Id de agente de la foto → persona de la ciudad (para la pantalla). */
  nombreDe(k: number): string {
    if (k >= this.base) return this.vida.nuestros[k - this.base]?.nombre ?? "";
    let s = this.nombres.get(k);
    if (s === undefined) this.nombres.set(k, (s = this.nombrar(k)));
    return s;
  }

  /**
   * Lo que dice tocar a la persona `k`: uno de los nuestros (con su causa y si se casó aquí), un pariente de alguien
   * del clan que vive con nosotros, alguien en un oficio que no sabemos (uno de cada cuatro adultos, si hay) o lo de
   * la parte 2.
   */
  dePersona(k: number): string {
    const nom = this.nombreDe(k);
    const vida = this.vida;
    if (k >= this.base) {
      const q = vida.nuestros[k - this.base];
      const t = q.k === NuestroK.Prenda ? APRENDER.prenda(nom, q.desde, q.hasta ?? q.desde) : q.k === NuestroK.Cautivo ? APRENDER.cautivo(nom, q.desde, q.hasta ?? q.desde) : q.k === NuestroK.Sequia ? APRENDER.sequia(nom, q.desde) : APRENDER.sequiaSeQuedo(nom, q.desde);
      return q.casado !== undefined ? t + APRENDER.casado(this.nombrar(1000 + q.casado)) : t;
    }
    const f = this.gente.flags[k];
    if (f & FLAG_CHILD) return VISITA.nino(nom);
    // Un pariente por cada uno de los suyos que vive con nosotros (adultos o mayores, fijos por persona).
    const j = vida.suyos.findIndex((_s, jj) => (jj * 7 + 3) % Math.max(1, this.base) === k);
    if (j >= 0) return APRENDER.pariente(nom, APRENDER.lazos[(h(this.entrada.mundo, this.clan, 0x9a1, vida.suyos[j].p) >>> 0) % APRENDER.lazos.length], vida.suyos[j].nombre);
    if (f & FLAG_ELDER) return VISITA.anciano(nom);
    if (vida.oficios.length && k % 4 === 1) {
      const o = vida.oficios[(k >> 2) % vida.oficios.length];
      return APRENDER.oficio(nom, o.nombre) + (o.estado === 1 ? APRENDER.mirando(vida.mira) : o.estado === 2 ? APRENDER.visto : "");
    }
    return VISITA.persona(nom, oficioDe(this.entrada.era, this.gentes[k].oficio));
  }

  /** Cabo de las ruinas: la pieza entre las piedras (con un día más la sacan; si ya se quedaron, la están sacando). */
  private asoma(ru: RuinaVida): string {
    return ru.viaje && sacan(ru.viaje) ? RUINAS_VISITA.sacando(ru.quien) : RUINAS_VISITA.asoma;
  }

  tocar(x: number, y: number, z = 0): string | null {
    const p = this.plano;
    const L = this.mapa.w;
    if (x < 0 || y < 0 || x >= L || y >= this.mapa.h) return null;
    const i = y * L + x;
    // Parte 3: abajo, la sala honda (sin gente: en paz están arriba).
    if (z > 0) {
      const j = z * L * this.mapa.h + i;
      const ho = p.honda;
      if (this.mapa.tiles[j] === Tile.Stair) return VISITA.escalera;
      // Cabo de las ruinas: la sala honda abandonada (y la pieza, si quedó en la despensa).
      const ru = this.vida.ruina;
      if (ru) {
        if (ho.despensa.includes(j)) return ru.pieza === -1 ? this.asoma(ru) : RUINAS_VISITA.despensa;
        if (ho.sala.includes(j)) return RUINAS_VISITA.sala;
        if (ho.refugio.includes(j) || ho.hondo.includes(j)) return RUINAS_VISITA.refugio;
      }
      if (ho.sala.includes(j)) return VISITA.sala;
      if (ho.despensa.includes(j)) return VISITA.despensa;
      if (ho.refugio.includes(j)) return VISITA.refugio;
      if (ho.hondo.includes(j)) return VISITA.hondo;
      if (ho.tunel.includes(j)) return VISITA.tunel;
      return null;
    }
    const era = eraCiudad(this.entrada.era);
    // Alguien en esa casilla o al lado (el dedo es grueso).
    let mejor = -1, md = 3;
    for (let k = 0; k < this.gente.n; k++) {
      const q = this.gente.pos[k];
      if (q < 0) continue;
      const dd = Math.abs((q % L) - x) + Math.abs(((q / L) | 0) - y);
      if (dd < md) (md = dd), (mejor = k);
    }
    if (mejor >= 0) return this.dePersona(mejor);
    if (i === p.plaza && this.mapa.tiles[i] === Tile.Hearth) return VISITA.fuego;
    if (i === p.pozo && this.mapa.tiles[i] === Tile.Water) return VISITA.pozo;
    if (i === p.rito) return VISITA.rito;
    if (i === p.taller) return this.vida.oficios.length ? APRENDER.taller(this.vida.oficios[0].nombre) : VISITA.taller;
    if (i === p.honda.escalera) return VISITA.escalera;
    if (i === p.honda.secreta) return VISITA.secreta;
    for (const en of p.entradas) {
      if (en.k === "brecha" && Math.abs((en.pos % L) - x) + Math.abs(((en.pos / L) | 0) - y) <= en.ancho) return VISITA.brecha;
      if (en.k === "puerta" && en.rota && Math.abs((en.pos % L) - x) + Math.abs(((en.pos / L) | 0) - y) <= 2) return VISITA.puertaRota;
    }
    for (const t of p.torres) for (const q of [t, t + 1, t + L, t + L + 1]) if (q === i) return VISITA.torre;
    if (p.muralla.includes(i)) return VISITA.muralla(p.murallaAnio);
    const ru = this.vida.ruina;
    for (const c of p.casas)
      if (x >= c.x && x < c.x + 5 && y >= c.y && y < c.y + 5) {
        // Cabo de las ruinas: la casa donde asoma la pieza y la de los forasteros donde vivían los nuestros.
        if (ru && c.k === ru.pieza) return this.asoma(ru);
        if (ru && c.k === ru.forasteros) return RUINAS_VISITA.forasteros(listaNombres(ru.nombres));
        if (ru && c.estado === EstadoCasa.Caida && !this.entrada.roto?.some((r) => r[0] === Roto.Casa && r[1] === c.k)) return RUINAS_VISITA.casaCaida;
        return this.forasteros >= 0 && c === p.casas[this.forasteros]
          ? APRENDER.casaNuestros(listaNombres(this.vida.nuestros.map((q) => q.nombre)))
          : c.estado === EstadoCasa.Viva
          ? VISITA.casaViva(eraCiudad(c.era), c.viven)
          : c.estado === EstadoCasa.Vacia
            ? VISITA.casaVacia
            : c.estado === EstadoCasa.Quemada
              ? VISITA.casaQuemada
              : this.entrada.roto?.some((r) => r[0] === Roto.Casa && r[1] === c.k)
                ? VISITA.casaRota
                : VISITA.casaCaida;
      }
    if (this.mapa.mats[i] === Mat.Ceniza) return VISITA.ceniza;
    if (this.mapa.tiles[i] === Tile.Farm) return VISITA.huerto;
    if (this.entrada.ruina) return ru ? RUINAS_VISITA.ruina(ru.anio) : VISITA.ruina;
    void era;
    return null;
  }
}

/** "Dora", "Dora y Kib", "Dora, Kib y Urist". */
function listaNombres(ns: readonly string[]): string {
  return ns.length <= 1 ? (ns[0] ?? "") : `${ns.slice(0, -1).join(", ")} y ${ns[ns.length - 1]}`;
}

/** La casilla de afuera de una puerta (un paso hacia la calle). */
function afuera(m: GameMap, puerta: number, lado: number): number {
  const L = m.w;
  const j = puerta + (lado === 0 ? -L : lado === 1 ? L : lado === 2 ? -1 : 1);
  return j >= 0 && j < L * m.h && caminable(m.tiles[j]) ? j : puerta;
}

/** Una casilla caminable junto a `i` (fija por `r`). */
function cercaDe(m: GameMap, d: Int32Array, i: number, r: number): number {
  const L = m.w;
  const cand = [i - L - 1, i - L, i - L + 1, i - 1, i + 1, i + L - 1, i + L, i + L + 1, i - 2 * L, i + 2 * L, i - 2, i + 2];
  for (let k = 0; k < cand.length; k++) {
    const j = cand[(r + k) % cand.length];
    if (j >= 0 && j < d.length && d[j] >= 0 && m.tiles[j] === Tile.Open) return j;
  }
  return i;
}

/** Ruta de `a` a `b`: baja de las dos hacia la plaza y se corta donde se juntan. */
function rutaEntre(m: GameMap, d: Int32Array, a: number, b: number): Int32Array {
  const ra = bajar(m, d, a);
  const rb = bajar(m, d, b);
  const enB = new Map<number, number>();
  rb.forEach((q, k) => enB.set(q, k));
  let corte = ra.length - 1;
  for (let k = 0; k < ra.length; k++)
    if (enB.has(ra[k])) {
      corte = k;
      break;
    }
  const kb = enB.get(ra[corte]) ?? rb.length - 1;
  return Int32Array.from([...ra.slice(0, corte + 1), ...rb.slice(0, kb).reverse()]);
}

/** Levanta la ciudad del clan `c` para mirarla (null sin mundo o sin ciudades vecinas). */
export function visitaDe(sim: Sim, c: number, max = GENTE_MAX): VisitaCiudad | null {
  const e = entradaDe(sim, c);
  const w = worldOf(sim);
  if (!e || !w) return null;
  const cl = w.world.clans[c];
  const lengua = sim.lengua;
  const nombrar = (k: number) => {
    const s = (h(e.mundo, c, 0x4e4d, k) % 2147483647) >>> 0;
    return lengua ? lengua.name(c + 1, "persona", s).word : `${cl.name} ${k + 1}`;
  };
  return new VisitaCiudad(c, cl.name, levantarCiudad(e), e, nombrar, max, vidaDe(sim, c));
}

/** Oficios que no sabemos que se muestran en una ciudad, como mucho. */
export const OFICIOS_A_LA_VISTA = 6;

/** Parte 4: lo que se ve de la gente de la ciudad del clan `c` hoy (solo lee la partida). */
export function vidaDe(sim: Sim, c: number): VidaCiudad {
  const v = vecinosOf(sim);
  const w = worldOf(sim);
  const sa = saberOf(sim);
  if (!v || !w) return VIDA_VACIA;
  if (w.gone[c]) return { ...VIDA_VACIA, ruina: ruinaVidaDe(sim, c) };
  const viaje = caravanasOf(sim)?.enCiudad(c) ?? null;
  const ap = v.ficha(c)?.ap ?? [];
  // Primero lo que los nuestros miran ahora, después lo ya mirado y después lo demás (lo más cercano a lo nuestro).
  const oficios = v
    .saberesDe(c)
    .filter((id) => !sa?.has(id))
    .map((id) => ({
      id,
      nombre: DESCUBRIMIENTOS.find((d) => d.id === id)?.name ?? id,
      estado: (viaje?.vi?.includes(id) ? 1 : ap.some((x) => x[0] === id) ? 2 : 0) as 0 | 1 | 2,
    }))
    .sort((a, b) => (b.estado === 1 ? 2 : b.estado) - (a.estado === 1 ? 2 : a.estado))
    .slice(0, OFICIOS_A_LA_VISTA);
  const mira = viaje ? (sim.names[viaje.guia] ?? "").split(" ")[0] : "";
  return { oficios, mira, nuestros: nuestrosEn(sim, c, w.world.seed), suyos: suyosAqui(sim, c) };
}

/** Cabo de las ruinas: lo que se ve en las ruinas del clan `c` (solo lee). */
export function ruinaVidaDe(sim: Sim, c: number): RuinaVida {
  const f = vecinosOf(sim)?.ficha(c);
  const viaje = caravanasOf(sim)?.enCiudad(c) ?? null;
  const rh = viaje?.ru ? (viaje.rh ?? []) : [];
  const p = !f?.rp ? rh.find((x) => x[0] === HallazgoK.Pieza) : undefined;
  const nos = rh.filter((x) => x[0] !== HallazgoK.Pieza);
  return {
    anio: anioDe(f?.cae ?? sim.tick),
    pieza: p ? p[1] : -2,
    viaje,
    quien: viaje ? (sim.names[viaje.guia] ?? "").split(" ")[0] : "",
    forasteros: nos.length ? nos[0][1] : -1,
    nombres: nos.map((x) => (sim.names[x[2]] ?? "Alguien").split(" ")[0]),
  };
}

/** El año de la partida de un tick (para los textos). */
export const anioDe = (t: number) => Math.floor(t / TICKS_PER_YEAR) + 1;
export { LADO };
