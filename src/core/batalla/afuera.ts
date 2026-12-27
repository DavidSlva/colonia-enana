/**
 * La guerra, parte 5 ("Batalla en su tierra") y Ciudades vecinas, parte 5 ("La sala honda y la batalla"), 2026-12-27.
 *
 * El ASALTO a la ciudad de un clan: los que marcharon llegan y pelean en la ciudad del vecino de verdad, la misma que se
 * visita (`levantarCiudad` con la entrada de la ficha del día en que llegan). Puro y determinista: el estado es JSON
 * (va en la marcha, `MarchaP.as`, dentro del bloque "campana") y el mapa se rearma de la entrada guardada más lo roto
 * (`mapaAsalto`), así que guardar y seguir es igual a no guardar, y mirar la batalla no la cambia.
 *
 *  - El mapa: la ciudad entera (128 × 128) con la superficie y la sala honda (nivel 1). Sus puertas sanas están
 *    trancadas (los pasos de la muralla vuelven a ser muro: las rompen los nuestros); la brecha de otra guerra queda
 *    abierta; su salida secreta no la sabemos (su escalera no lleva a ningún lado para nadie).
 *  - Los nuestros (lado 0) acampan afuera, del lado por donde llegan, en escuadras que empujan. Sin camino, rompen el
 *    muro o la puerta que más los acerca (`Batalla.romL` = 0 del motor).
 *  - Ellos (lado 1, hasta `ASALTO.ellosMax`) esperan adentro de cada entrada en fila cerrada; una parte espera abajo, en
 *    la sala honda, y sube cuando llegamos a la plaza. Los que se rompen corren al refugio de la sala honda.
 *  - Se gana sosteniendo el corazón (la plaza) o si ya no pelea nadie de ellos: se rinden y a los rendidos no se los
 *    toca (la batalla termina en ese tick: no hay más golpes). Se pierde si no queda nadie nuestro peleando. El tope y
 *    la calma la cierran pareja.
 *
 * El golpe, la herida (y su plazo por modo) y el ánimo son los del motor de siempre (`motor.ts`, fórmula de 9b): en
 * Calmo nadie muere, en Clásico la herida de muerte da 24 horas, solo en Desquiciado se muere en el acto. Lo que la
 * campaña hace con el resultado (heridos, carta, botín, huella, conquista) está en `campana/index.ts`.
 */
import { GameMap, Tile } from "../map";
import { Mat } from "../materials";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, Modo, Tiro } from "../../content/batalla";
import { ASALTO, ASALTO_TX } from "../../content/asalto";
import { levantarCiudad, muralla, trazado, semillaCiudad, LADO, type EntradaCiudad, type PlanoCiudad } from "../vecinos/levantar";
import { HP_MURO, HP_PUERTA } from "../vecinos/huella";
import { fuerzaLuchador, aguanteInicial } from "../guerra/formula";
import type { Golpe, GrupoResumido, Luchador } from "../guerra/api";
import { Est, Plan, nuevaBatalla, agregar, tamEscuadra, pasos, pulso, esPulso, asegurar, type Batalla } from "./motor";
import { planCabos } from "./escuadras";
import { conEra, tiradoresDe } from "./eras";

/** Estado de un asalto (JSON; va en `MarchaP.as`). */
export interface Asalto {
  v: 1;
  /** Clan de la ciudad. */
  c: number;
  t0: number;
  /** La entrada de la ciudad el día que llegaron (con ella se rearma el mapa). */
  ent: EntradaCiudad;
  /** Borde por donde llegan (0 N, 1 S, 2 O, 3 E: el de `plazaDeGuerra`). */
  bo: number;
  b: Batalla;
  /** Casillas que rompimos (índices del mapa entero). */
  rot: number[];
  /** Persona de cada unidad nuestra y la causa de su golpe; causa del golpe de ellos. */
  causaE: string;
  /** Tick desde que sostienen el corazón (−1 nadie). */
  tc: number;
  /** 1: los de la sala honda ya subieron; 1: ya llegamos a la plaza (se dijo). */
  hon: 0 | 1;
  pl: 0 | 1;
  /** Escuadras de ellos que esperan en la sala honda. */
  eH: number[];
  /** Golpes de la batalla (los dos lados), para el resultado. */
  golpes: Golpe[];
  causas: string[];
  /** Cuántos de ellos no pelean (niños, viejos y los adultos que no salen): esperan en el refugio. */
  ref: number;
  /** Último tick en que alguno de los nuestros estaba pegado a uno de ellos (trabados también es pelear). */
  tt: number;
  /** Tick en que cayó lo primero (puerta o muro): el tope de la batalla cuenta desde ahí (romper es parte del asalto). */
  tr?: number;
}

/** El mapa del asalto y lo que se necesita de él (no se guarda: sale de `ent` y `rot`). */
export interface MapaAsalto {
  plano: PlanoCiudad;
  map: GameMap;
  muros: Uint8Array;
  /** Puertas trancadas (casillas) y la muralla (casillas). */
  cerradas: number[];
  /** Corazón (la plaza), refugio y sala de la sala honda (nivel 1). */
  cor: number;
  /** Dónde se para quien sostiene la plaza (al lado del fuego) y lo que se alcanza a pie desde ahí (niveles 0 y 1). */
  pie: number;
  alcance: Uint8Array;
  refugio: number[];
  sala: number[];
}

export type FinAsalto = "tomada" | "rinden" | "perdimos" | "parejo";

const CASAS_TOPE = 48;

/** Rearma el mapa del asalto: la ciudad del día que llegaron, sus puertas trancadas, la secreta callada y lo roto. */
export function mapaAsalto(ent: EntradaCiudad, rot: readonly number[]): MapaAsalto {
  const plano = levantarCiudad(ent);
  const m = plano.map;
  const L = LADO, P = L * L;
  const muros = plano.muros;
  const cerradas: number[] = [];
  const nMur = ent.muralla ? Math.max(1, Math.min(CASAS_TOPE, ent.muralla[1])) : 0;
  if (nMur) {
    const mur = muralla(trazado(semillaCiudad(ent.mundo, ent.clan)), nMur);
    for (const en of plano.entradas) {
      if (en.k !== "puerta" || en.rota) continue;
      for (const q of mur.pasos) if (q.calle === en.calle && m.tiles[q.pos] !== Tile.Rock) cerradas.push(q.pos);
    }
    cerradas.sort((a, b) => a - b);
  }
  for (const q of cerradas) {
    m.tiles[q] = Tile.Rock;
    muros[q] = 1 + ent.era;
  }
  // La salida secreta no la sabemos (contrato de ciudades: `sabida` = false): su escalera de arriba no lleva abajo.
  const s = plano.honda.secreta;
  if (s >= 0 && s < P && m.tiles[s] === Tile.Stair) m.tiles[s] = Tile.Open;
  for (const q of rot) {
    if (q < 0 || q >= m.size) continue;
    m.tiles[q] = Tile.Open;
    m.mats[q] = Mat.Grava;
    if (q < P) muros[q] = 0;
  }
  const pie = libresCerca(m, plano.plaza, 1, new Set())[0] ?? plano.plaza;
  return { plano, map: m, muros, cerradas, cor: plano.plaza, pie, alcance: alcanzable(m, pie), refugio: plano.honda.refugio, sala: plano.honda.sala };
}

/** Lo caminable que se alcanza desde `p` (niveles 0 y 1, por las escaleras de los dos niveles). */
function alcanzable(m: GameMap, p: number): Uint8Array {
  const P = m.w * m.h, D = Math.min(2, m.d);
  const v = new Uint8Array(P * D);
  if (p < 0 || p >= P * D) return v;
  const cola = [p];
  v[p] = 1;
  for (let i = 0; i < cola.length; i++) {
    const q = cola[i];
    const x = m.xOf(q), y = m.yOf(q), z = m.zOf(q);
    const ns = [x > 0 ? q - 1 : -1, x < m.w - 1 ? q + 1 : -1, y > 0 ? q - m.w : -1, y < m.h - 1 ? q + m.w : -1];
    if (m.tiles[q] === Tile.Stair) {
      if (z > 0 && m.tiles[q - P] === Tile.Stair) ns.push(q - P);
      if (z < D - 1 && m.tiles[q + P] === Tile.Stair) ns.push(q + P);
    }
    for (const r of ns) if (r >= 0 && !v[r] && m.walkable(r)) (v[r] = 1), cola.push(r);
  }
  return v;
}

/** Las `n` casillas caminables más cercanas a `p` (BFS en el nivel de `p`, orden fijo), sin las de `usadas`. */
function libresCerca(m: GameMap, p: number, n: number, usadas: Set<number>, vale?: Uint8Array): number[] {
  const out: number[] = [];
  if (p < 0 || p >= m.size) return out;
  const z = m.zOf(p);
  const vistos = new Set<number>([p]);
  const cola = [p];
  for (let i = 0; i < cola.length && out.length < n && i < 4096; i++) {
    const q = cola[i];
    if (m.walkable(q) && m.tiles[q] !== Tile.Stair && !usadas.has(q) && (!vale || vale[q])) out.push(q);
    const x = m.xOf(q), y = m.yOf(q);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue;
      const r = m.idx(X, Y, z);
      if (vistos.has(r)) continue;
      vistos.add(r);
      // Se busca por lo caminable (no se cruza la muralla para acampar); el primer anillo, aunque no se pise.
      if (m.walkable(r) || i === 0) cola.push(r);
    }
  }
  return out;
}

/** El punto del campamento: afuera de lo construido, sobre la línea del centro al medio del borde por donde llegan. */
export function campamento(ma: MapaAsalto, borde: number): number {
  const L = LADO, C = L >> 1;
  const m = ma.map;
  let r = 6;
  const dist = (i: number) => Math.max(Math.abs((i % L) - C), Math.abs(Math.floor(i / L) - C));
  for (const i of ma.plano.muralla) r = Math.max(r, dist(i));
  for (const q of ma.cerradas) r = Math.max(r, dist(q));
  for (const k of ma.plano.casas) r = Math.max(r, dist(k.y * L + k.x), dist((k.y + 4) * L + k.x + 4));
  const R = Math.min(C - 3, r + ASALTO.campAfuera);
  const dx = borde === 2 ? -1 : borde === 3 ? 1 : 0, dy = borde === 0 ? -1 : borde === 1 ? 1 : 0;
  const p = m.idx(C + dx * R, C + dy * R, 0);
  const l = libresCerca(m, p, 1, new Set());
  return l.length ? l[0] : p;
}

export interface AsaltoEntrada {
  id: number;
  t0: number;
  ent: EntradaCiudad;
  borde: number;
  nos: Luchador[];
  ellos: GrupoResumido;
  arma: number;
  armadura: number;
  dif: DificultadId;
  /**
   * La guerra, parte 8: las eras [nuestra, de ellos] (sin el campo, sin eras: el asalto de antes). El metal de ellos ya
   * viene por su era en `arma` (`CAMPANA.clanArmaPorEra`); la era suma lo demás: el tiro, la fila, el asedio y el metal
   * contra la armadura del motor, y a los nuestros lo que su era pone en la mano.
   */
  er?: number[];
}

/** Arma el asalto: el mapa, el campamento, los nuestros en escuadras y los de ellos en sus puestos. */
export function iniciarAsalto(e: AsaltoEntrada, ma: MapaAsalto): Asalto {
  const m = ma.map;
  const camp = campamento(ma, e.borde);
  const b = nuevaBatalla(e.id, e.t0, Plan.Campo, m, ma.cor, ma.cor, ma.refugio[0] ?? ma.cor, -1);
  // La caja es la ciudad entera: la superficie y la sala honda.
  b.x0 = 0;
  b.y0 = 0;
  b.z0 = 0;
  b.bw = m.w;
  b.bh = m.h;
  b.bd = Math.min(2, m.d);
  const bp = asegurar(b);
  bp.p3 = 1;
  bp.romL = 0;
  bp.casa = camp;
  b.ref0 = camp;
  if (e.er) bp.er = e.er.slice();
  const usadas = new Set<number>();
  // Los nuestros: alrededor del campamento, por escuadras (de mano: los que marchan no llevan el detalle de su arma).
  const nos = e.nos.slice(0, BATALLA.maxLado);
  const spots = libresCerca(m, camp, nos.length, usadas);
  const tam0 = tamEscuadra(nos.length, true);
  const mo0 = aguanteInicial(0, 0, false, []);
  let es = -1, enE = 0;
  nos.forEach((l0, k) => {
    const l = e.er ? conEra(l0, e.er[0]) : l0;
    const pos = spots[k] ?? camp;
    usadas.add(pos);
    if (enE >= tam0) (es = -1), (enE = 0);
    const u = agregar(b, { lado: 0, pos, ag: -1, la: l.agente, lp: l.persona, fz: Math.max(1, fuerzaLuchador(l)), arma: l.arma, arm: l.armadura, st: Est.Pelea }, es, mo0);
    es = b.es[u];
    enE++;
  });
  // Ellos: hasta `ellosMax`; una parte abajo, en la sala honda; el resto adentro de cada entrada.
  const n = Math.max(0, Math.min(ASALTO.ellosMax, e.ellos.n | 0));
  const fz = n ? Math.max(1, Math.floor(e.ellos.fuerza / Math.max(1, e.ellos.n))) : 1;
  const mo1 = aguanteInicial(1, e.ellos.aguante, true, []);
  const abajo = ma.sala.length ? Math.floor((n * ASALTO.hondaPct) / 100) : 0;
  const arriba = n - abajo;
  const L = LADO, C = L >> 1;
  const ents = ma.plano.entradas.filter((x) => x.k !== "secreta");
  const puestos = ents.map((x) => {
    const X = x.pos % L, Y = Math.floor(x.pos / L);
    const sx = Math.sign(C - X), sy = Math.sign(C - Y);
    return m.idx(X + sx * 3, Y + sy * 3, 0);
  });
  if (!puestos.length) puestos.push(ma.cor);
  const porPuesto = puestos.map(() => 0);
  for (let k = 0; k < arriba; k++) porPuesto[k % puestos.length]++;
  const eH: number[] = [];
  // Parte 8: los de su era que tiran (desde la ballesta) esperan en los puestos de arriba.
  let tirE = e.er ? Math.min(arriba, tiradoresDe(e.er[1], n)) : 0;
  const meter = (lista: number[], esHonda: boolean) => {
    let enS = 0, se = -1;
    for (const pos of lista) {
      if (enS >= BATALLA.escuadraMax) (se = -1), (enS = 0);
      const ti = !esHonda && tirE > 0 ? (tirE--, Tiro.Honda) : Tiro.Mano;
      const u = agregar(b, { lado: 1, pos, ag: -1, la: -1, lp: -1, fz, arma: e.arma, arm: e.armadura, st: Est.Pelea, ti }, se, mo1);
      if (se < 0) {
        bp.eModo[b.es[u]] = bp.eModoC[b.es[u]] = Modo.Aguantar;
        bp.eFo[b.es[u]] = 1;
        if (esHonda) eH.push(b.es[u]);
      }
      se = b.es[u];
      enS++;
    }
  };
  puestos.forEach((p, i) => {
    if (!porPuesto[i]) return;
    const cerca = libresCerca(m, p, porPuesto[i], usadas, ma.alcance);
    for (const q of cerca) usadas.add(q);
    meter(cerca, false);
  });
  if (abajo) {
    const cerca = libresCerca(m, ma.sala[ma.sala.length >> 1], abajo, usadas, ma.alcance);
    for (const q of cerca) usadas.add(q);
    meter(cerca, true);
  }
  // Las puertas trancadas y la muralla: lo que los nuestros pueden romper.
  const era = Math.max(0, e.ent.era);
  const hpP = HP_PUERTA[Math.min(HP_PUERTA.length - 1, era)] * ASALTO.hpPorGolpe;
  const hpM = HP_MURO[Math.min(HP_MURO.length - 1, era)] * ASALTO.hpPorGolpe;
  bp.rom = [...ma.cerradas, ...ma.plano.muralla];
  bp.romHp = [...ma.cerradas.map(() => hpP), ...ma.plano.muralla.map(() => hpM)];
  bp.romAcu = bp.rom.map(() => 0);
  planCabos(b, m, e.dif, camp);
  const causas: string[] = [];
  const brechas = ma.plano.entradas.filter((x) => x.k === "brecha").length;
  if (brechas) causas.push(ASALTO_TX.causas.brecha);
  if (abajo) causas.push(ASALTO_TX.causas.honda);
  const [ni, ad, vi] = e.ent.gente;
  return {
    v: 1, c: e.ent.clan, t0: e.t0, ent: e.ent, bo: e.borde, b, rot: [], causaE: e.ellos.causa ?? ASALTO_TX.deEllos("?"), tc: -1, hon: 0, pl: 0, eH,
    golpes: [], causas, ref: Math.max(0, ni + vi + ad - n), tt: e.t0,
  };
}

/** Lo que pasó en un tick del asalto. */
export interface PasoAsalto {
  /** Golpes nuevos (ya anotados en `a.golpes`). */
  golpes: Golpe[];
  /** Líneas para la barra. */
  dice: string[];
  /** Casillas que cayeron en este tick (ya en el mapa y en `a.rot`). */
  cayeron: number[];
  fin: FinAsalto | null;
}

const cheb = (m: GameMap, a: number, b: number) => Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b)));

/**
 * Un tick del asalto (lo llama la campaña cada tick mientras dura). `nombreDe(u)`: la causa del golpe de la unidad
 * nuestra `u` (su arma en palabras). Determinista: solo usa `seed`, el tick y el estado.
 */
export function pasoAsalto(a: Asalto, ma: MapaAsalto, tick: number, seed: number, dif: DificultadId, ciudad: string, causaNuestra: (u: number) => string): PasoAsalto {
  const out: PasoAsalto = { golpes: [], dice: [], cayeron: [], fin: null };
  const b = asegurar(a.b);
  const m = ma.map;
  pasos(b, m, tick);
  // Lo que cayó: suelo con piedras sueltas, en el mapa de la batalla y en lo roto (la huella).
  if (b.romCae?.length) {
    const P = m.w * m.h;
    for (const q of b.romCae) {
      if (m.tiles[q] === Tile.Open) continue;
      m.setTile(q, Tile.Open);
      m.mats[q] = Mat.Grava;
      if (q < P) ma.muros[q] = 0;
      a.rot.push(q);
      a.tr ??= tick;
      out.cayeron.push(q);
      out.dice.push(ASALTO_TX.rompen(ma.cerradas.includes(q) ? ASALTO_TX.puerta : ASALTO_TX.muro));
      const cz = ma.cerradas.includes(q) ? ASALTO_TX.causas.puerta : ASALTO_TX.causas.muro;
      if (!a.causas.includes(cz)) a.causas.push(cz);
    }
    b.romCae.length = 0;
  }
  if (!esPulso(b, tick)) return out;
  const r = pulso(b, m, tick, seed, dif);
  for (const g of r.golpes) {
    const u = g.u, v = g.v;
    const gl: Golpe = {
      lance: 1 + Math.floor((tick - a.t0) / 50), bando: b.lado[v] as 0 | 1, a: b.lado[v] === 0 ? b.la[v] : -1, persona: b.lp[v], grado: g.grado,
      de: b.lado[u] === 0 ? causaNuestra(u) : a.causaE, avisoHoras: g.avisoHoras, enElActo: g.enElActo, secuela: g.secuela, t: tick,
    };
    a.golpes.push(gl);
    out.golpes.push(gl);
  }
  haciaPlaza(b, m, ma);
  presion(b, m, ma, tick - a.t0);
  // ¿Siguen trabados? (los golpes son pocos por pulso: estar pegados no es calma).
  if (trabados(b, m)) a.tt = tick;
  // Los nuestros en la plaza: lo dicen una vez, y los de la sala honda suben.
  let enPlaza = false, libre = true;
  for (let u = 0; u < b.lado.length; u++) {
    if (b.st[u] !== Est.Pelea) continue;
    const z = m.zOf(b.pos[u]);
    if (b.lado[u] === 0 && z === 0 && cheb(m, b.pos[u], ma.cor) <= ASALTO.corazonDist) enPlaza = true;
    if (b.lado[u] === 1 && cheb(m, b.pos[u], ma.cor) <= ASALTO.corazonLibre) libre = false;
  }
  let cerca = enPlaza;
  if (!cerca) for (let u = 0; u < b.lado.length && !cerca; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea && m.zOf(b.pos[u]) === 0 && cheb(m, b.pos[u], ma.cor) <= ASALTO.corazonLibre * 2) cerca = true;
  if (cerca && !a.hon) {
    a.hon = 1;
    let sube = false;
    // Todos vienen a defender su corazón: los de la sala honda suben y los de las entradas dejan su puesto.
    for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && !b.eRota[e]) {
      b.eModo[e] = b.eModoC[e] = Modo.Empujar;
      if (a.eH.includes(e)) sube = true;
    }
    if (sube) out.dice.push(ASALTO_TX.suben);
  }
  if (enPlaza && !a.pl) {
    a.pl = 1;
    out.dice.push(ASALTO_TX.plaza(ciudad));
  }
  if (enPlaza && libre) {
    if (a.tc < 0) a.tc = tick;
    if (tick - a.tc >= ASALTO.corazonTicks) out.fin = "tomada";
  } else a.tc = -1;
  if (!out.fin) {
    // Asalto tomada (2026-12-27): si se rinden con los nuestros pisando su plaza, la ciudad está tomada (botín y prenda
    // de la plaza); si se rinden antes de que lleguemos, se rinden (términos mejores para ellos).
    if (r.cede === 1) out.fin = enPlaza ? "tomada" : "rinden";
    else if (r.cede === 0 || r.cede === 2) out.fin = "perdimos";
    else {
      const ult = Math.max(b.ult, b.rU ?? b.t0, a.tt);
      if (tick - (a.tr ?? a.t0) >= ASALTO.topeTicks) out.fin = "parejo";
      else if (b.contacto && tick - ult >= ASALTO.calmaTicks) out.fin = "parejo";
      else if (!b.contacto && tick - ult >= ASALTO.sinContactoTicks) out.fin = "parejo";
    }
  }
  if (out.fin === "tomada" && !a.causas.includes(ASALTO_TX.causas.plaza)) a.causas.push(ASALTO_TX.causas.plaza);
  return out;
}

/**
 * Las escuadras nuestras que empujan sin nadie de ellos a `buscaDist` van a la plaza (una ruta de un punto: el pie del
 * fuego). Al llegar aguantan: sostienen el corazón y pelean con quien se acerque (no salen a buscar al último).
 */
function haciaPlaza(b0: Batalla, m: GameMap, ma: MapaAsalto): void {
  const b = asegurar(b0);
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eLado[e] !== 0 || b.eRota[e] || b.eModo[e] !== Modo.Empujar || b.eRi[e] < b.eRuta[e].length) continue;
    // Llegaron: sostienen (aguantan en sus puestos al lado del fuego y pelean con quien se acerque).
    if (b.eDest[e] === ma.pie) {
      b.eModo[e] = b.eModoC[e] = Modo.Aguantar;
      continue;
    }
    let cerca = false, alguno = false;
    for (let u = 0; u < b.lado.length && !cerca; u++) {
      if (b.es[u] !== e || b.st[u] !== Est.Pelea) continue;
      alguno = true;
      for (let v = 0; v < b.lado.length && !cerca; v++) if (b.lado[v] === 1 && b.st[v] === Est.Pelea && cheb(m, b.pos[u], b.pos[v]) <= ASALTO.buscaDist) cerca = true;
    }
    if (!alguno || cerca) continue;
    b.eRuta[e] = [ma.pie];
    b.eRi[e] = 0;
    b.eDest[e] = ma.pie;
  }
}

/**
 * Asalto a cabos (2026-12-27): lo que inclina una batalla trabada (ver docs/decisiones.md, "menos parejo"). Corre en
 * cada pulso, después del ánimo del motor, y no guarda nada (sale de las posiciones y del tick):
 *  - Su corazón: mientras alguno de los nuestros pisa la plaza (a `corazonDist`), cada escuadra de ellos que todavía
 *    pelea pierde `presionCorazon` por pulso (abajo esperan sus familias); en sus calles (a `callesDist`),
 *    `presionCalles`. Con la muralla en pie no llegamos: no pesa.
 *  - Lejos de casa: desde `cansaDesde` ticks de llegar, cada escuadra nuestra pierde `cansancio` cada `cansaCada`
 *    pulsos (duermen al raso, la comida contada). El que espera frente a la muralla también se cansa.
 */
function presion(b: Batalla, m: GameMap, ma: MapaAsalto, dt: number): void {
  let d = 99;
  for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea && m.zOf(b.pos[u]) === 0) d = Math.min(d, cheb(m, b.pos[u], ma.cor));
  const pr = d <= ASALTO.corazonDist ? ASALTO.presionCorazon : d <= ASALTO.callesDist ? ASALTO.presionCalles : 0;
  const cansa = dt >= ASALTO.cansaDesde && Math.floor(dt / BATALLA.pulso) % ASALTO.cansaCada === 0;
  if (!pr && !cansa) return;
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eRota[e]) continue;
    const q = b.eLado[e] === 1 ? pr : cansa ? ASALTO.cansancio : 0;
    if (q) b.eMo[e] = Math.max(0, b.eMo[e] - q);
  }
}

/** ¿Alguno de los nuestros que pelea está pegado (en las 8 de al lado, mismo nivel) a uno de ellos que pelea? */
function trabados(b: Batalla, m: GameMap): boolean {
  for (let u = 0; u < b.lado.length; u++) {
    if (b.lado[u] !== 0 || b.st[u] !== Est.Pelea) continue;
    const z = m.zOf(b.pos[u]);
    for (let v = 0; v < b.lado.length; v++)
      if (b.lado[v] === 1 && b.st[v] === Est.Pelea && m.zOf(b.pos[v]) === z && cheb(m, b.pos[u], b.pos[v]) <= 1) return true;
  }
  return false;
}

/** Cuántos de ellos y de los nuestros siguen en pie (peleando o corriendo). */
export function enPie(a: Asalto): [number, number] {
  const b = a.b;
  const n: [number, number] = [0, 0];
  for (let u = 0; u < b.lado.length; u++) if (b.st[u] === Est.Pelea || b.st[u] === Est.Huye) n[b.lado[u]]++;
  return n;
}

/** De ellos que cayeron con herida de muerte: los muertos de la huella (los golpes de muerte, nunca más que sus caídos). */
export function muertosDeEllos(a: Asalto): number {
  const b = a.b;
  let n = 0, caidos = 0;
  for (const g of a.golpes) if (g.bando === 1 && g.grado === "muerte") n++;
  for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 1 && b.st[u] === Est.Caido) caidos++;
  return Math.min(n, caidos);
}
