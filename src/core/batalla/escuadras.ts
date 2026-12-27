/**
 * La guerra, parte 2: "Escuadras con el dedo" (decisión "Guerra, parte 2" en `docs/decisiones.md`). Puro, como el
 * motor: el plan que proponen los cabos al empezar (papel de cada escuadra por las armas que llevan, su modo y adónde
 * van), las órdenes del jugador (ruta, modo, esperar la señal, ¡Ahora!, ¡Atrás!, papel, cuándo vuelven, quién va con
 * quién y devolverla al cabo) con la razón a la vista cuando no se cumplen, y lo que ve la pantalla de nuestras
 * escuadras. Todo queda en la `Batalla` (se guarda con ella): guardar y seguir es igual a no guardar.
 */
import type { GameMap } from "../map";
import { BATALLA, BATALLA_DIF, BATALLA_TX, CABOS_FINGE, Modo, Papel, Tiro } from "../../content/batalla";
import { MILICIA } from "../../content/milicia";
import type { DificultadId } from "../../content/dificultad";
import { asegurar, gradoDe4, local, puestosDe, Est, Plan, type Batalla, type BatallaP2 } from "./motor";
import { Rng } from "../rng";
import { vistaLibreMapa } from "./pensar";

const R = BATALLA;
const enPie = (s: number) => s === Est.Pelea || s === Est.Llega;

/** Una orden del jugador a la batalla `b` (el id: una orden vieja no cae en otra batalla). `pts`: x, y, z seguidos. */
export type OrdenBatalla =
  | { act: "ruta"; b: number; q: number; pts: number[] }
  | { act: "modo"; b: number; q: number; m: number }
  | { act: "espera"; b: number; q: number; on: boolean }
  | { act: "papel"; b: number; q: number; p: number }
  | { act: "vuelve"; b: number; q: number; pct: number }
  | { act: "suelta"; b: number; q: number }
  | { act: "pasa"; b: number; u: number; q: number }
  | { act: "senal"; b: number }
  | { act: "atras"; b: number };

/** Cabezas en pie de la escuadra `e`. */
export function enPieDe(b: Batalla, e: number): number {
  let n = 0;
  for (let u = 0; u < b.lado.length; u++) if (b.es[u] === e && enPie(b.st[u])) n++;
  return n;
}

/** Rumbo (0 N, 1 E, 2 S, 3 O) de `a` hacia `c` en el plano. */
function rumbo(dx: number, dy: number): number {
  if (!dx && !dy) return 2;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
}

/** Centro de los vivos de un lado (o de una escuadra con `e`), en casillas; null si no hay nadie. */
function centro(b: Batalla, m: GameMap, lado: number, e = -1): { x: number; y: number; z: number } | null {
  let x = 0, y = 0, n = 0, z = -1;
  for (let u = 0; u < b.lado.length; u++) {
    if (b.lado[u] !== lado || (e >= 0 && b.es[u] !== e) || !(enPie(b.st[u]) || b.st[u] === Est.Huye)) continue;
    x += m.xOf(b.pos[u]);
    y += m.yOf(b.pos[u]);
    if (z < 0) z = m.zOf(b.pos[u]);
    n++;
  }
  return n ? { x: Math.round(x / n), y: Math.round(y / n), z } : null;
}

/**
 * El plan de los cabos (al armar la batalla): cada escuadra nuestra toma el papel de lo que lleva la mayoría (hondas,
 * honderos; lanzas, lanzas; si no, escudos), la forma de su papel y el modo de la postura (en el campo cargan; en la boca
 * aguantan; los honderos tiran desde atrás). Cuándo vuelven: lo del modo (`BATALLA_DIF.vuelveCabo`). Devuelve cuántas
 * escuadras y cuántas de honderos armó (para la línea del registro).
 */
export function planCabos(b0: Batalla, m: GameMap, dif: DificultadId, ancla = -1): { n: number; honderos: number } {
  const b = asegurar(b0);
  let n = 0, honderos = 0;
  const enemigo = centro(b, m, 1);
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eLado[e] !== 0) continue;
    let tot = 0, hon = 0, lan = 0;
    for (let u = 0; u < b.lado.length; u++) if (b.es[u] === e) {
      tot++;
      if (b.ti[u] === Tiro.Honda) hon++;
      else if (b.ti[u] === Tiro.Lanza) lan++;
    }
    if (!tot) continue;
    n++;
    const pa = hon * 2 >= tot ? Papel.Honderos : lan * 2 >= tot ? Papel.Lanzas : Papel.Escudos;
    if (pa === Papel.Honderos) honderos++;
    b.ePa[e] = pa;
    b.eFo[e] = pa === Papel.Escudos || pa === Papel.Lanzas ? 1 : 0;
    const md = pa === Papel.Honderos ? (b.plan === Plan.Campo ? Modo.Hostigar : Modo.Aguantar) : b.plan === Plan.Campo ? Modo.Empujar : Modo.Aguantar;
    b.eModo[e] = b.eModoC[e] = md;
    b.eVu[e] = BATALLA_DIF[dif].vuelveCabo;
    b.eMa[e] = 0;
    // Los honderos del campo se paran unas casillas detrás del frente (el puesto de los nuestros, `ancla`), de cara a ellos.
    if (pa === Papel.Honderos && b.plan === Plan.Campo && enemigo) {
      const yo = ancla >= 0 ? { x: m.xOf(ancla), y: m.yOf(ancla), z: m.zOf(ancla) } : centro(b, m, 0, e);
      if (yo) {
        const dx = enemigo.x - yo.x, dy = enemigo.y - yo.y;
        const fr = rumbo(dx, dy);
        const atras = ancla >= 0 ? R.hondaAtras : 0;
        const bx = fr === 1 ? -1 : fr === 3 ? 1 : 0, by = fr === 0 ? 1 : fr === 2 ? -1 : 0;
        const dest = cercaPisable(b, m, yo.x + bx * atras, yo.y + by * atras, yo.z);
        if (dest >= 0) {
          b.eFr[e] = fr;
          b.eDest[e] = dest;
          b.eRuta[e] = [dest];
          b.eRi[e] = 0;
        }
      }
    }
  }
  return { n, honderos };
}

/** Lo que la milicia organizada en paz pone a una escuadra de la batalla (−1 en cada campo: lo del cabo). */
export interface AjusteMil {
  pa: number;
  fo: number;
  mo: number;
  vu: number;
  /** Persiguen al que huye (1) o no (0, −1). */
  si: number;
  /** Grado de cada práctica (cerrar, tirar, relevo, callados), 0..3. */
  g: readonly number[];
}

/**
 * "Organizar en paz": después del plan de los cabos, lo que el jugador dejó puesto en paz para cada escuadra (por su
 * índice en la batalla). Lo que no se puede cumplir (honderos sin hondas, hostigar sin ser honderos) queda como lo puso
 * el cabo. Los grados de la práctica y el perseguir van a `eGr`/`ePe` (solo existen si hay milicia).
 */
export function aplicarMilicia(b0: Batalla, aj: readonly (AjusteMil | null)[], lazos: readonly number[] = []): void {
  const b = asegurar(b0);
  const E = b.eLado.length;
  // Quién va con quién: cada lazo dentro de una escuadra la sostiene al empezar (hasta un tope); al caer uno, duele.
  const lz: number[] = [];
  const sosten = new Array<number>(E).fill(0);
  for (let i = 0; i + 1 < lazos.length; i += 2) {
    const u = lazos[i], v = lazos[i + 1];
    if (u < 0 || v < 0 || u >= b.lado.length || v >= b.lado.length || b.es[u] !== b.es[v] || b.lado[u] !== 0) continue;
    lz.push(u, v);
    sosten[b.es[u]] += MILICIA.lazoSosten;
  }
  if (lz.length) {
    b.lzP = lz;
    for (let e = 0; e < E; e++) if (sosten[e]) {
      const s = Math.min(MILICIA.lazoSostenMax, sosten[e]);
      b.eMo[e] += s;
      b.eMo0[e] += s;
    }
  }
  b.eGr = new Array(E * 4).fill(0);
  b.ePe = new Array(E).fill(0);
  for (let e = 0; e < E && e < aj.length; e++) {
    const a = aj[e];
    if (!a || b.eLado[e] !== 0) continue;
    for (let k = 0; k < 4; k++) b.eGr[e * 4 + k] = Math.max(0, Math.min(3, a.g[k] | 0));
    b.ePe[e] = a.si === 1 ? 1 : 0;
    if (a.pa >= 0 && a.pa <= Papel.Cuidadores && a.pa !== b.ePa[e]) {
      let ok = true;
      if (a.pa === Papel.Honderos) {
        let tot = 0, hon = 0;
        for (let u = 0; u < b.lado.length; u++) if (b.es[u] === e) {
          tot++;
          if (b.ti[u] === Tiro.Honda) hon++;
        }
        ok = hon * 2 >= tot;
      }
      if (ok) {
        b.ePa[e] = a.pa;
        b.eFo[e] = a.pa === Papel.Escudos || a.pa === Papel.Lanzas ? 1 : 0;
        if (a.pa !== Papel.Honderos) {
          if (b.eModo[e] === Modo.Hostigar) b.eModo[e] = b.eModoC[e] = b.plan === Plan.Campo ? Modo.Empujar : Modo.Aguantar;
          b.eRuta[e] = [];
          b.eDest[e] = -1;
        }
      }
    }
    if (a.fo === 0 || a.fo === 1) b.eFo[e] = a.fo;
    if (a.mo >= 0 && a.mo <= Modo.Hostigar && (a.mo !== Modo.Hostigar || b.ePa[e] === Papel.Honderos)) b.eModo[e] = b.eModoC[e] = a.mo;
    if (b.ePa[e] === Papel.Cuidadores) b.eModo[e] = b.eModoC[e] = Modo.Aguantar;
    if (a.vu >= 10 && a.vu <= 100) b.eVu[e] = a.vu;
  }
}

/** Lo que sabe el cabo de una escuadra nuestra cuando los de ellos fingen huir (lo arma quien usa el motor). */
export interface CaboAnte {
  /** Él mismo vio el ardid en otra batalla. */
  vio: boolean;
  /** Lo vio uno de su escuadra. */
  suyo: boolean;
  /** Se contaba en la colonia (alguien lo vio alguna vez). */
  oyo: boolean;
  /** Nivel de Combate del cabo (0..20). */
  oficio: number;
  /** La orden de perseguir de la milicia: 1 sí, 0 no, −1 lo del cabo (o sin milicia). */
  per: number;
}

/** Lo que hace cada escuadra nuestra ante la huida fingida (`Batalla.fgC`). */
export const enum DecCabo {
  Sigue = 0,
  Cuidado = 1,
  Frena = 2,
}

/** La causa que se dice (índice de `CABOS_FINGE_TX.causa`). */
export const enum CausaCabo {
  Vio = 0,
  Suyo = 1,
  Orden = 2,
  Practica = 3,
  Oficio = 4,
  Oyo = 5,
}

/**
 * Cabo suelto de la parte 7: cuando los de ellos empiezan a retroceder fingiendo, cada escuadra nuestra que empuja
 * decide (una vez) si los sigue. Suma lo que sabe su cabo, su oficio, lo que practicó y la orden de perseguir
 * (`CABOS_FINGE`); una tirada propia por escuadra (`Rng(seed, "cabos-finge:batalla:tick:e")`, sin tocar otro flujo)
 * por debajo de esa suma la reconoce: frena, o con orden de perseguir la sigue sin romper la fila. Deja la decisión en
 * `b.fgC` y devuelve las que no siguieron sin más, con su causa (la que más pesó). Puro.
 */
export function cabosAnteFingir(b0: Batalla, info: readonly (CaboAnte | null)[], seed: number): { e: number; d: DecCabo; c: CausaCabo }[] {
  const b = asegurar(b0);
  const C = CABOS_FINGE;
  const E = b.eLado.length;
  const out: { e: number; d: DecCabo; c: CausaCabo }[] = [];
  b.fgC = new Array<number>(E).fill(DecCabo.Sigue);
  for (let e = 0; e < E; e++) {
    const a = info[e];
    if (!a || b.eLado[e] !== 0 || b.eRota[e] || b.eModo[e] !== Modo.Empujar) continue;
    let gr = 0;
    for (let k = 0; k < 4; k++) gr += gradoDe4(b, e, k);
    // Lo que suma cada causa (en el orden de `CausaCabo`); lo que sabe no se suma dos veces.
    const pesa = [
      a.vio ? C.vio : 0,
      !a.vio && a.suyo ? C.suyo : 0,
      a.per === 0 ? C.ordenNo : 0,
      Math.min(C.practicaTope, gr * C.practica),
      Math.floor(Math.max(0, Math.min(20, a.oficio)) * C.oficio),
      !a.vio && !a.suyo && a.oyo ? C.oyo : 0,
    ];
    let suma = a.per === 1 ? C.ordenSi : 0;
    let c = -1;
    for (let k = 0; k < pesa.length; k++) {
      suma += pesa[k];
      if (pesa[k] > 0 && (c < 0 || pesa[k] > pesa[c])) c = k;
    }
    suma = Math.max(0, Math.min(C.tope, suma));
    if (c < 0 || new Rng(seed, `cabos-finge:${b.id}:${b.fg ? b.fg.t : 0}:${e}`).int(100) >= suma) continue;
    const d = a.per === 1 ? DecCabo.Cuidado : DecCabo.Frena;
    b.fgC[e] = d;
    out.push({ e, d, c: c as CausaCabo });
  }
  return out;
}

/** La casilla caminable de la caja más cercana a x, y, z (hasta 2 casillas), o −1. */
export function cercaPisable(b: Batalla, m: GameMap, x: number, y: number, z: number): number {
  for (let r = 0; r <= 2; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const xx = x + dx, yy = y + dy;
        if (!m.inBounds(xx, yy, z)) continue;
        const p = m.idx(xx, yy, z);
        if (local(b, m, p) >= 0 && m.walkable(p)) return p;
      }
  return -1;
}

/**
 * Aplica una orden del jugador. Devuelve null si se cumple, o la razón (en palabras, para la pantalla y el registro)
 * si no: rotos, roca, lejos, sin hondas, llena. Toda orden la deja en manos del jugador menos `suelta`, que la devuelve
 * al cabo con su plan.
 */
export function ordenar(b0: Batalla, m: GameMap, o: OrdenBatalla): string | null {
  const b = asegurar(b0);
  if (o.b !== b.id) return BATALLA_TX.noBatalla;
  if (o.act === "senal") {
    let alguno = false;
    for (let e = 0; e < b.eLado.length; e++) {
      if (b.eLado[e] !== 0 || !b.eEsp[e] || b.eRota[e]) continue;
      b.eEsp[e] = 0;
      b.eModo[e] = Modo.Empujar;
      b.eMa[e] = 1;
      alguno = true;
    }
    return alguno ? null : BATALLA_TX.nadieEspera;
  }
  if (o.act === "atras") {
    for (let e = 0; e < b.eLado.length; e++) {
      if (b.eLado[e] !== 0 || b.eRota[e] || !enPieDe(b, e)) continue;
      volver(b, e);
    }
    return null;
  }
  const q = o.q;
  if (!Number.isInteger(q) || q < 0 || q >= b.eLado.length || b.eLado[q] !== 0) return BATALLA_TX.noEscuadra;
  if (b.eRota[q]) return BATALLA_TX.rotos;
  if (o.act === "pasa") {
    const u = o.u;
    if (!Number.isInteger(u) || u < 0 || u >= b.lado.length || b.lado[u] !== 0 || !enPie(b.st[u])) return BATALLA_TX.nadie;
    const de = b.es[u];
    if (de === q) return null;
    if (b.eRota[de]) return BATALLA_TX.rotos;
    if (enPieDe(b, q) >= R.escuadraMax) return BATALLA_TX.llena;
    const vacia = enPieDe(b, q) === 0;
    b.es[u] = q;
    b.eN[de] = Math.max(1, b.eN[de] - 1);
    b.eN[q]++;
    if (vacia) b.eCabo[q] = u;
    if (b.eCabo[de] === u) for (let w = 0; w < b.lado.length; w++) if (b.es[w] === de && enPie(b.st[w])) {
      b.eCabo[de] = w;
      break;
    }
    return null;
  }
  if (!enPieDe(b, q)) return BATALLA_TX.nadie;
  switch (o.act) {
    case "ruta": {
      const pts = Array.isArray(o.pts) ? o.pts : [];
      const ruta: number[] = [];
      for (let k = 0; k + 2 < pts.length && k / 3 < 64; k += 3) {
        const x = pts[k], y = pts[k + 1], z = pts[k + 2];
        if (![x, y, z].every(Number.isInteger) || !m.inBounds(x, y, z)) return BATALLA_TX.lejos;
        if (local(b, m, m.idx(x, y, z)) < 0) return BATALLA_TX.lejos;
        // El núcleo la ajusta a lo pisable (a una o dos casillas); si no hay, dice por qué.
        const p = cercaPisable(b, m, x, y, z);
        if (p < 0) return BATALLA_TX.roca;
        if (ruta[ruta.length - 1] !== p) ruta.push(p);
      }
      if (!ruta.length) return BATALLA_TX.roca;
      // Hasta `rutaMax` puntos: se guardan el primero, el último y los del medio repartidos.
      let r = ruta;
      if (r.length > R.rutaMax) {
        const out: number[] = [];
        for (let k = 0; k < R.rutaMax; k++) out.push(r[Math.round((k * (r.length - 1)) / (R.rutaMax - 1))]);
        r = out;
      }
      const dest = r[r.length - 1];
      // La fila al llegar mira hacia ellos (o hacia donde iba, si no hay nadie a la vista).
      const en = centro(b, m, 1), yo = centro(b, m, 0, q);
      const dx = en ? en.x - m.xOf(dest) : yo ? m.xOf(dest) - yo.x : 0, dy = en ? en.y - m.yOf(dest) : yo ? m.yOf(dest) - yo.y : 0;
      b.eFr[q] = rumbo(dx, dy);
      b.eRuta[q] = r;
      b.eRi[q] = 0;
      b.eDest[q] = dest;
      if (b.eModo[q] === Modo.Volver) b.eModo[q] = b.eModoC[q] === Modo.Volver ? Modo.Aguantar : b.eModoC[q];
      b.eMa[q] = 1;
      return null;
    }
    case "modo": {
      const md = o.m;
      if (!Number.isInteger(md) || md < 0 || md > 3) return BATALLA_TX.noEscuadra;
      if (md === Modo.Hostigar && b.ePa[q] !== Papel.Honderos) return BATALLA_TX.soloHonda;
      if (md === Modo.Volver) volver(b, q);
      else {
        b.eModo[q] = md;
        b.eEsp[q] = 0;
      }
      b.eMa[q] = 1;
      return null;
    }
    case "espera":
      b.eEsp[q] = o.on ? 1 : 0;
      b.eOc[q] = o.on ? 1 : 0; // escondidos: si salen pegando, sorprenden (si no los vieron antes)
      if (o.on && b.eModo[q] === Modo.Volver) b.eModo[q] = Modo.Aguantar;
      b.eMa[q] = 1;
      return null;
    case "papel": {
      const p = o.p;
      if (!Number.isInteger(p) || p < 0 || p > Papel.Cuidadores) return BATALLA_TX.noEscuadra;
      if (p === Papel.Honderos) {
        let tot = 0, hon = 0;
        for (let u = 0; u < b.lado.length; u++) if (b.es[u] === q && enPie(b.st[u])) {
          tot++;
          if (b.ti[u] === Tiro.Honda) hon++;
        }
        if (hon * 2 < tot) return BATALLA_TX.sinHondas;
      }
      b.ePa[q] = p;
      b.eFo[q] = p === Papel.Escudos || p === Papel.Lanzas ? 1 : 0;
      if (p !== Papel.Honderos && b.eModo[q] === Modo.Hostigar) b.eModo[q] = Modo.Aguantar;
      if (p === Papel.Cuidadores) b.eModo[q] = Modo.Aguantar;
      b.eMa[q] = 1;
      return null;
    }
    case "vuelve": {
      const pct = o.pct;
      if (!Number.isInteger(pct) || pct < 10 || pct > 100) return BATALLA_TX.noEscuadra;
      b.eVu[q] = pct;
      b.eMa[q] = 1;
      return null;
    }
    case "suelta":
      b.eMa[q] = 0;
      b.eModo[q] = b.eModoC[q];
      b.eEsp[q] = 0;
      b.eOc[q] = 0;
      b.eRuta[q] = [];
      b.eRi[q] = 0;
      b.eDest[q] = -1;
      return null;
  }
  return BATALLA_TX.noEscuadra;
}

function volver(b: BatallaP2, e: number): void {
  b.eModo[e] = Modo.Volver;
  b.eEsp[e] = 0;
  b.eOc[e] = 0;
  b.eRuta[e] = [];
  b.eRi[e] = 0;
  b.eDest[e] = -1;
  b.eMa[e] = 1;
}

/** Lo que la pantalla sabe de una escuadra nuestra (lo de ellos llega con la parte 3, por lo que vimos). */
export interface EscuadraVista {
  /** Índice de la escuadra en la batalla (lo que llevan las órdenes) y su color (orden entre las nuestras, 0..4). */
  i: number;
  color: number;
  cabo: string;
  pa: number;
  fo: number;
  mo: number;
  esp: boolean;
  /** true: la manda el jugador; false: sigue el plan de su cabo. */
  ma: boolean;
  rota: boolean;
  vu: number;
  /** Centro de los que siguen en pie (casillas). */
  x: number;
  y: number;
  z: number;
  n: number;
  n0: number;
  animo: number;
  animo0: number;
  ruta: [number, number, number][];
  puestos: [number, number, number][];
  prop: string;
  honda: number;
  gente: { u: number; nombre: string; ti: number }[];
}

/** Nuestras escuadras para la pantalla (`nombre(u)`: el nombre de la unidad; las sin nadie en pie no van). */
export function vistaEscuadras(b0: Batalla, m: GameMap, nombre: (u: number) => string): EscuadraVista[] {
  const b = asegurar(b0);
  const out: EscuadraVista[] = [];
  let color = 0;
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eLado[e] !== 0) continue;
    const c = color++;
    const gente: EscuadraVista["gente"] = [];
    let x = 0, y = 0, z = -1, honda = 0;
    for (let u = 0; u < b.lado.length; u++) {
      if (b.es[u] !== e || !enPie(b.st[u])) continue;
      gente.push({ u, nombre: nombre(u), ti: b.ti[u] });
      if (b.ti[u] === Tiro.Honda) honda++;
      x += m.xOf(b.pos[u]);
      y += m.yOf(b.pos[u]);
      if (z < 0 || b.st[u] === Est.Pelea) z = m.zOf(b.pos[u]);
    }
    if (!gente.length) continue;
    const xyz = (p: number): [number, number, number] => [m.xOf(p), m.yOf(p), m.zOf(p)];
    const ruta = b.eRi[e] < b.eRuta[e].length ? b.eRuta[e].slice(b.eRi[e]).map(xyz) : [];
    const pu = b.eDest[e] >= 0 && ruta.length ? puestosDe(b, m, e, gente.length) : [];
    const W = b.bw;
    const puestos = pu.map((l): [number, number, number] => {
      const lx = l % W, r = (l - lx) / W, ly = r % b.bh, lz = (r - ly) / b.bh;
      return [lx + b.x0, ly + b.y0, lz + b.z0];
    });
    const cabo = b.eCabo[e] >= 0 && enPie(b.st[b.eCabo[e]]) ? nombre(b.eCabo[e]) : gente[0].nombre;
    out.push({
      i: e, color: c, cabo, pa: b.ePa[e], fo: b.eFo[e], mo: b.eModo[e], esp: !!b.eEsp[e], ma: !!b.eMa[e], rota: !!b.eRota[e], vu: b.eVu[e],
      x: Math.round(x / gente.length), y: Math.round(y / gente.length), z, n: gente.length, n0: b.eN[e], animo: b.eMo[e], animo0: b.eMo0[e],
      ruta, puestos, prop: BATALLA_TX.proposito(b.ePa[e], b.eModo[e], b.plan, ruta.length > 0, !!b.eEsp[e]), honda, gente,
    });
  }
  return out;
}

/** Parte 3: una escuadra de ellos en pantalla (solo lo que los nuestros ven: sin tocar, sin órdenes). */
export interface EscuadraEllos {
  i: number;
  x: number;
  y: number;
  z: number;
  /** En pie, vistos. */
  n: number;
  /** 1 fila cerrada. */
  fo: number;
  mo: number;
  /** Se rompió y huye. */
  huye: boolean;
}

/**
 * Las escuadras de ellos que algún vivo de los nuestros ve (mismo nivel, a `r` casillas, la vista libre): la que rodea
 * sin que nadie la vea no sale (cimiento: se ve lo que se sabe). Sin pedir campos: lee posiciones.
 */
export function vistaEllos(b0: Batalla, m: GameMap, r: number): EscuadraEllos[] {
  const b = asegurar(b0);
  const nos: number[] = [];
  for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea) nos.push(b.pos[u]);
  const out: EscuadraEllos[] = [];
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eLado[e] !== 1) continue;
    let x = 0, y = 0, z = -1, n = 0;
    for (let u = 0; u < b.lado.length; u++) {
      if (b.es[u] !== e || (b.st[u] !== Est.Pelea && b.st[u] !== Est.Huye)) continue;
      const p = b.pos[u];
      let visto = false;
      for (const q of nos) {
        if (m.zOf(q) !== m.zOf(p) || Math.max(Math.abs(m.xOf(q) - m.xOf(p)), Math.abs(m.yOf(q) - m.yOf(p))) > r) continue;
        if (vistaLibreMapa(m, q, p)) {
          visto = true;
          break;
        }
      }
      if (!visto) continue;
      x += m.xOf(p);
      y += m.yOf(p);
      if (z < 0) z = m.zOf(p);
      n++;
    }
    if (n) out.push({ i: e, x: Math.round(x / n), y: Math.round(y / n), z, n, fo: b.eFo[e], mo: b.eModo[e], huye: !!b.eRota[e] });
  }
  return out;
}

/** Limpia una orden que llega de la pantalla (el worker la pasa por aquí antes de `sim.apply`); null si no es una orden. */
export function ordenLimpia(o: unknown): OrdenBatalla | null {
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  const ent = (v: unknown): v is number => Number.isInteger(v);
  if (!ent(r.b)) return null;
  const b = r.b;
  switch (r.act) {
    case "senal":
    case "atras":
      return { act: r.act, b };
    case "suelta":
      return ent(r.q) ? { act: "suelta", b, q: r.q } : null;
    case "modo":
      return ent(r.q) && ent(r.m) ? { act: "modo", b, q: r.q, m: r.m } : null;
    case "papel":
      return ent(r.q) && ent(r.p) ? { act: "papel", b, q: r.q, p: r.p } : null;
    case "vuelve":
      return ent(r.q) && ent(r.pct) ? { act: "vuelve", b, q: r.q, pct: r.pct } : null;
    case "espera":
      return ent(r.q) ? { act: "espera", b, q: r.q, on: r.on === true } : null;
    case "pasa":
      return ent(r.q) && ent(r.u) ? { act: "pasa", b, q: r.q, u: r.u } : null;
    case "ruta": {
      if (!ent(r.q) || !Array.isArray(r.pts) || r.pts.length < 3 || r.pts.length > 192 || !r.pts.every(ent)) return null;
      return { act: "ruta", b, q: r.q, pts: (r.pts as number[]).slice(0, r.pts.length - (r.pts.length % 3)) };
    }
  }
  return null;
}
