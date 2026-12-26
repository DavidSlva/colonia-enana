/**
 * Peleas, parte 1 ("Golpes que se ven", 2026-12-26): lo que la vista 3D hace en cada cuadro con el choque. Lee el
 * choque (`Snapshot.guerra3d.choque`, o `peleaFin` mientras se dibuja el último lance y la huida), los colonos ya
 * interpolados y los enemigos de `Snapshot.defensa`, arma el guion del lance (src/tres/pelea.ts, puro) y deja para
 * colono.ts, defensa.ts y guerra.ts la pose de cada uno, por dónde va y lo que hay que esconder. No guarda nada de la
 * partida: solo lo de la vista entre cuadros (dónde estaba cada uno, para que camine al frente en vez de aparecer, y
 * dónde cayó cada uno de ellos, para que quede tendido donde cayó).
 *
 * Costo en el celular: los de ellos que pelean de cerca se dibujan con el cuerpo del enano (sus mismas piezas: ninguna
 * llamada de dibujo nueva), como mucho CUERPOS_MAX según el detalle; los demás siguen siendo la figura de hoy, que se
 * mueve entera. Las chispas del golpe son una parte de guerra.ts (una llamada, solo mientras hay una a la vista).
 *
 * `?demo=pelea` (src/client/demos.ts): una pelea de ejemplo, solo vista, en `globalThis.__peleaDemo`.
 */
import type { ColonoVista, Detalle, FotoModelos } from "./api";
import type { ArmaGolpe, ChoqueVista } from "../../core/protocol";
import { FLAG_DRAFTED, MANO_ARMA, MANO_ARMA_DESDE, MANO_ARMA_HASTA, escudoDeGear, gearArma } from "../../core/protocol";
import { ruidoCasilla } from "./comun";
import { asaltoDe } from "./asalto";
import {
  armarGuion, choqueDemo, choqueDemoMiedo, claveEnemigo, FANTASMA, guardia, grito, LANCE_TICKS, lim, mezclaPose, modoDe, momento, poseAccion, ranuraDe, RelojPelea,
  ACCION, DEMO_ARMAS, DEMO_ID, GUARDIA, type AccionId, type Guion, type Momento, type Plantel, type PoseP,
} from "../pelea";
import { settings } from "../../feel/settings";
import { ecoSi, type Eco } from "../ecos";
import { CUERPOS } from "../../core/criaturas/api";
import { poseGesto } from "../llegada";

const PI = Math.PI;
const T_ENEMIGO = 11, STRIDE = 6;
const DEAD = 5, WALK = 1;
/** Cuántos de ellos llevan cuerpo de enano (los demás, la figura de hoy). */
export const CUERPOS_MAX: Record<Detalle, number> = { alto: 10, bajo: 4, minimo: 2 };

/** Lo que hace uno que pelea en este cuadro. */
export interface Actor {
  pose: PoseP;
  /** Rumbo (como `ColonoVista.yaw`). */
  yaw: number;
  /** Corrimiento en el mundo (X, Z) y lo que se levanta. */
  ox: number;
  oz: number;
  /** 1 justo al recibir un golpe (el destello), baja a 0 en 0,16 s. */
  golpe: number;
  /** Corre (huye): el colono lleva el paso de andar. */
  anda: boolean;
  /** Sin pose de pelea (solo camina al frente o de vuelta). */
  camina: boolean;
  /** Peleas, parte 2: lo que hace (la acción del guion y su avance 0..1; "grito" el que ganó; "huye" con los segundos
   *  de huida en `k`), para las Grandes, que lo traducen a su manera. Sin acción: en guardia. `sem`: el tick del paso. */
  acc?: AccionId | "grito";
  k?: number;
  sem?: number;
  /** Peleas, parte 5: lo que lleva en la mano mientras dura (`ColonoVista.gear`; el cazador que todavía no cargó la
   *  presa, o que tiró la lanza). Sin él, lo de la foto. */
  gear?: number;
}
/** Uno de ellos con cuerpo de enano. */
export interface Cuerpo { clave: number; X: number; Y: number; Z: number; clan: number; jefe: boolean; arma: ArmaGolpe; /** Su cara: la misma de pie y caído. */ cara: number }
export interface Chispa { X: number; Y: number; Z: number; k: number; para: boolean }

export interface PeleaFrame {
  choque: (ChoqueVista & { fin?: "nosotros" | "ellos" | null }) | null;
  actores: Map<number, Actor>;
  cuerpos: Cuerpo[];
  /** Ranuras de la capa de defensa que no dibuja defensa.ts (van con cuerpo). */
  sinFigura: Set<number>;
  /** Tendidos de guerra.ts que no se dibujan (los dibuja esto, donde cayeron). */
  tendidoOculto: Set<number>;
  /** Los nuestros caídos en este lance cuyo golpe todavía no llegó (sin la marca de caído). */
  pendiente: Set<number>;
  chispas: Chispa[];
  /** Los de ellos que caen en este lance sin cuerpo de enano (la bestia, o pasado el tope): la figura de hoy, que cae. */
  figuras: { clave: number; X: number; Y: number; Z: number; clan: number; bestia: boolean }[];
  /** La demo: los nuestros de ejemplo (los dibuja colono.ts como a los demás). */
  demo: ColonoVista[];
  marcas: boolean;
  /** Peleas, parte 2: la Grande que pelea (su id, la clave de su actor y dónde está), o null. La dibuja criaturas.ts. */
  grande: { id: number; clave: number; X: number; Y: number; Z: number } | null;
  /** Peleas, parte 6: lo que suena en este cuadro (golpes, bloqueos, caídas, el rugido de la Grande que gana). */
  ecos: Eco[];
}

interface DemoPedida { x: number; y: number; z: number; vel?: number; cortas?: boolean; quieta?: boolean; t0?: number; /** Peleas, parte 2: contra una Grande (su id de demo). */ grande?: number; /** Peleas, parte 8: `?demo=miedo` (uno se hiela, otro huye). */ miedo?: boolean }
const demoDe = (): DemoPedida | null => (globalThis as { __peleaDemo?: DemoPedida }).__peleaDemo ?? null;

const vacio = (): PeleaFrame => ({ choque: null, actores: new Map(), cuerpos: [], sinFigura: new Set(), tendidoOculto: new Set(), pendiente: new Set(), chispas: [], figuras: [], demo: [], marcas: true, grande: null, ecos: [] });
let frame = vacio();
let ultFoto: unknown = null, ultAhora = -1;
const reloj = new RelojPelea();
let guion: Guion | null = null, guionClave = "";
/** Dónde estuvo cada colono en el cuadro anterior (X, Z, Y) y quiénes peleaban. */
const antes = new Map<number, [number, number, number]>();
let peleabanAntes = new Set<number>();
/** Los que caminan al frente o de vuelta: desde (X, Z), cuándo empezó y cuánto dura (ms). */
const caminatas = new Map<number, { x: number; z: number; t0: number; ms: number }>();
/** Dónde se vio por última vez cada ranura de ellos y dónde quedó tendido cada caído (por número de baja). */
const ranuraVista = new Map<number, [number, number, number]>();
let muertos: ({ X: number; Z: number; Y: number; yaw: number; clan: number } | undefined)[] = [];
let choqueDe = "";

/** Posición de un tendido de guerra.ts (j: número de baja). */
export function tendidoPos(fx: number, fy: number, j: number): [number, number, number] {
  const dx = (ruidoCasilla(fx + j, fy, 41) - 0.5) * 4, dz = (ruidoCasilla(fx, fy + j, 42) - 0.5) * 4;
  return [fx + 0.5 + dx, fy + 0.5 + dz, ruidoCasilla(j, 3, 43) * 2 * PI];
}

const ARMA: Record<number, ArmaGolpe> = { [MANO_ARMA.lanzaGuerra]: "lanza", [MANO_ARMA.maza]: "maza", [MANO_ARMA.hacha]: "hacha", [MANO_ARMA.hoja]: "espada", [MANO_ARMA.honda]: "honda" };
/** Herramientas que pegan como maza (pico, martillo, palo de cavar, azada) o como lanza (lanzas de caza, arpón). */
const GOLPEA = new Set([2, 3, 10, 13, 17]), PINCHA = new Set([4, 5, 6, 7, 8]);
/** El arma con que pega un nuestro, por lo que tiene en la mano (la 9c o su herramienta). */
export function armaDeGear(gear: number): ArmaGolpe {
  const m = gear & 63;
  if (m >= MANO_ARMA_DESDE && m <= MANO_ARMA_HASTA) return ARMA[m] ?? "punos";
  return GOLPEA.has(m) ? "maza" : PINCHA.has(m) ? "lanza" : "punos";
}

const POSE_TMP2: PoseP = { ...GUARDIA };
const mo: Momento = { paso: null, k: 0, desde: 0 }, mo2: Momento = { paso: null, k: 0, desde: 0 };

/** El cuadro de la pelea (se calcula una vez por cuadro, la primera vez que alguien lo pide). */
export function peleaDe(f: FotoModelos): PeleaFrame {
  if (f.snap === ultFoto && f.ahora === ultAhora) return frame;
  ultFoto = f.snap;
  ultAhora = f.ahora;
  frame = calcular(f);
  return frame;
}

function calcular(f: FotoModelos): PeleaFrame {
  const out = vacio();
  out.marcas = settings.get().marcasGolpe !== false;
  const cortas = settings.get().peleas === "cortas";
  const dm = demoDe();
  const g3 = f.snap.guerra3d;
  let ch: PeleaFrame["choque"] = g3?.choque ?? g3?.peleaFin ?? null;
  let T: number, tps: number;
  // Quién es quién: posiciones (X, Z, Y del piso), rumbo y mano.
  const donde = new Map<number, [number, number, number]>();
  const colonoDe = new Map<number, ColonoVista>();
  const ellosVivos: number[] = [];
  const infoEllos = new Map<number, { clan: number; jefe: boolean; bestia: boolean }>();
  let demoCortas = false;
  if (dm && !ch) {
    // La demo: su propio reloj (avanza aunque el juego esté en pausa), cinco nuestros y uno de ellos.
    tps = 10 * Math.max(0.25, Math.min(8, dm.vel ?? 1));
    dm.t0 ??= f.ahora;
    T = ((f.ahora - dm.t0) / 1000) * tps;
    ch = dm.miedo ? choqueDemoMiedo(T, dm.x, dm.y, dm.z) : choqueDemo(T, dm.x, dm.y, dm.z);
    if (dm.grande !== undefined) {
      // Contra una Grande: ellos pegan con garra o mordida (y la bestia no lleva cuerpo de enano).
      const gid = dm.grande;
      ch = { ...ch, ellos: { ...ch.ellos, nombre: "la Grande", clan: 7, bestia: true, grande: gid }, golpes: ch.golpes.map((g, k) => (g.bando === 0 ? { ...g, arma: k & 1 ? "mordida" : "garra" } : g)) };
    }
    demoCortas = !!dm.cortas;
    const Y = -dm.z;
    DEMO_ARMAS.forEach((arma, k) => {
      // En media luna frente al de ellos, a un paso y medio, del lado de atrás (de cara a la cámara de siempre).
      const ang = -PI * (0.1 + 0.2 * k);
      const x = dm.x + Math.cos(ang) * 1.7, y = dm.y + Math.sin(ang) * 1.7;
      const gear = arma === "lanza" ? gearArma(MANO_ARMA.lanzaGuerra, 10, 2, 1, false) : arma === "maza" ? gearArma(MANO_ARMA.maza, 13, 0, 2, false)
        : arma === "hacha" ? gearArma(MANO_ARMA.hacha, 10, 1, 0, false) : arma === "espada" ? gearArma(MANO_ARMA.hoja, 11, 3, 3, false) : gearArma(MANO_ARMA.soloArmadura, 0, 0, 1, false);
      const c: ColonoVista = { id: DEMO_ID + k, person: 11 + k * 13, x, y, z: dm.z, yaw: 0, act: 0, flags: FLAG_DRAFTED, gear, mood: 0, hunger: 0 };
      out.demo.push(c);
      colonoDe.set(c.id, c);
      donde.set(c.id, [x + 0.5, y + 0.5, Y]);
    });
    if (ch.ellos.n > 0) {
      ellosVivos.push(0);
      donde.set(claveEnemigo(0), [dm.x + 0.5, dm.y + 0.5, Y]);
      ranuraVista.set(0, [dm.x + 0.5, dm.y + 0.5, Y]);
      infoEllos.set(0, { clan: 2, jefe: false, bestia: dm.grande !== undefined });
    }
    if (dm.quieta) {
      // "Antes" (para medir): la misma escena sin moverse.
      for (const c of out.demo) c.yaw = Math.atan2(dm.x - c.x, dm.y - c.y); // como hoy: de pie, sin pose de pelea
      // Como hoy: el de ellos es la figura de una pieza, quieta.
      out.figuras.push({ clave: claveEnemigo(0), X: dm.x + 0.5, Y, Z: dm.y + 0.5, clan: 2, bestia: false });
      out.actores.set(claveEnemigo(0), { pose: { ...GUARDIA, inc: 0, tw: 0, dy: 0 }, yaw: PI, ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
      out.choque = ch;
      return out;
    }
  } else {
    tps = Math.max(1, f.snap.ticksPerSecond || 10);
    T = reloj.ahora(f.snap.tick, f.snap.paused, tps, f.ahora);
  }
  for (const c of f.colonos) colonoDe.set(c.id, c);
  // Caminar al frente (o de vuelta) en vez de aparecer: lo de la vista entre cuadros.
  const peleanAhora = new Set<number>(ch ? ch.nos : []);
  const hayAlgo = !!ch || peleabanAntes.size > 0 || caminatas.size > 0 || !!(f.snap.defensa && f.snap.defensa.length);
  if (hayAlgo && !dm) {
    for (const c of f.colonos) {
      const X = c.x + 0.5, Z = c.y + 0.5, Y = -c.z;
      const a = antes.get(c.id);
      const entra = peleanAhora.has(c.id) && !peleabanAntes.has(c.id), sale = !peleanAhora.has(c.id) && peleabanAntes.has(c.id);
      if (a && (entra || sale) && a[2] === Y && c.act !== DEAD) {
        const d = Math.hypot(a[0] - X, a[1] - Z);
        if (d > 1.2 && d < 40) caminatas.set(c.id, { x: a[0], z: a[1], t0: f.ahora, ms: Math.min(2600, Math.max(600, (d / 3.2) * 1000)) });
      }
    }
    peleabanAntes = peleanAhora;
  }
  // Las caminatas en curso.
  for (const [id, cm] of caminatas) {
    const c = colonoDe.get(id);
    const k = (f.ahora - cm.t0) / cm.ms;
    if (!c || k >= 1 || f.snap.paused && k > 0.98) { caminatas.delete(id); continue; }
    const X = c.x + 0.5, Z = c.y + 0.5, q = k * k * (3 - 2 * k);
    out.actores.set(id, { pose: GUARDIA as PoseP, yaw: Math.atan2(X - cm.x, Z - cm.z), ox: (cm.x - X) * (1 - q), oz: (cm.z - Z) * (1 - q), golpe: 0, anda: true, camina: true });
  }
  if (!dm) {
    antes.clear();
    if (hayAlgo) for (const c of f.colonos) {
      const a = out.actores.get(c.id);
      antes.set(c.id, [c.x + 0.5 + (a?.ox ?? 0), c.y + 0.5 + (a?.oz ?? 0), -c.z]);
    }
  }
  if (!ch) {
    guion = null;
    return out;
  }
  out.choque = ch;
  // Un choque nuevo: se olvida dónde cayeron los del anterior.
  const quien = ch.clave.split(":")[0] + (dm ? `d${Math.floor(T / ((4 + 1) * LANCE_TICKS))}` : "");
  if (quien !== choqueDe) { choqueDe = quien; muertos = []; ranuraVista.clear(); }
  // Los de ellos: la capa de defensa (superficie).
  const d = f.snap.defensa;
  // Peleas, parte 4: dónde se ve cada uno lo da el asalto (sigue su casilla sin saltos); si no, su casilla.
  const af = !dm && d && f.corte === 0 ? asaltoDe(f) : null;
  if (!dm && d && f.corte === 0) {
    for (let k = 0; k + STRIDE - 1 < d.length; k += STRIDE) {
      if (d[k] !== T_ENEMIGO) continue;
      const x = d[k + 1], y = d[k + 2], c = d[k + 5], n = c >> 5;
      const ev = af?.ellos.get(n);
      const X = ev ? ev.X : x + 0.5 + (ruidoCasilla(x + n, y, 33) - 0.5) * 0.5, Z = ev ? ev.Z : y + 0.5 + (ruidoCasilla(x, y + n, 34) - 0.5) * 0.5;
      ellosVivos.push(n);
      donde.set(claveEnemigo(n), [X, Z, -f.snap.z]);
      ranuraVista.set(n, [X, Z, -f.snap.z]);
      infoEllos.set(n, { clan: d[k + 3] & 7, jefe: d[k + 4] !== 0, bestia: (c & 1) !== 0 });
    }
  }
  const bestia = ch.ellos.bestia;
  const [fx, fy, fz] = ch.frente;
  // Los que caen en este lance: donde se vio por última vez la ranura que desapareció (si no, el lugar del tendido).
  const bajasAntes = Math.max(0, ch.ellos.bajas - ch.bajasLance);
  for (let m = 0; m < ch.bajasLance; m++) {
    const j = bajasAntes + m;
    let p = muertos[j];
    if (!p) {
      const r = ranuraVista.get(ellosVivos.length + m);
      const t = tendidoPos(fx, fy, j);
      p = muertos[j] = { X: r ? r[0] : t[0], Z: r ? r[1] : t[1], Y: r ? r[2] : -fz, yaw: t[2], clan: ch.ellos.clan };
    }
    donde.set(claveEnemigo(FANTASMA + m), [p.X, p.Z, p.Y]);
  }
  // Los nuestros: posición real (o la de la demo).
  for (const a of ch.nos) {
    const c = colonoDe.get(a);
    if (c && c.z >= f.corte && c.z <= f.hasta) donde.set(a, [c.x + 0.5, c.y + 0.5, -c.z]);
  }
  // El guion del lance (se rearma si cambia el lance, la velocidad o el ajuste).
  const modo = modoDe(tps, cortas || demoCortas);
  // Peleas, parte 8: los que se helaron (no amagan ni paran: se cubren) y los que huyen en este lance.
  const helados = new Set(ch.miedo?.helados ?? []), huyen = ch.miedo?.huyen ?? [];
  const caidosAntes = new Set(ch.caidos);
  for (const g of ch.golpes) if (g.bando === 0 && g.grado !== "leve") caidosAntes.delete(g.a);
  const clave = `${ch.clave}|${ch.inicio}|${modo}|${Math.round(tps)}`;
  if (clave !== guionClave || !guion) {
    const pl: Plantel = {
      nuestros: ch.nos.filter((a) => !caidosAntes.has(a) && donde.has(a) && !helados.has(a)).map((a) => {
        const g = colonoDe.get(a)?.gear ?? 0;
        return { a, arma: armaDeGear(g), rodela: escudoDeGear(g) > 0 };
      }),
      ellos: ellosVivos,
      armaEllos: bestia ? "garra" : "lanza",
      donde: (k) => { const p = donde.get(k); return p ? [p[0], p[1]] : null; },
    };
    guion = armarGuion(ch, pl, tps, modo);
    guionClave = clave;
  }
  const t = f.ahora / 1000;
  const fin = ch.fin ?? null, enHuida = ch.fin !== undefined && T >= ch.inicio + LANCE_TICKS;
  const huidaS = enHuida ? (T - ch.inicio - LANCE_TICKS) / tps : 0;
  // El centro de cada lado (para huir y para mirar cuando no hay nadie cerca).
  let cnx = 0, cnz = 0, cn = 0, cex = 0, cez = 0, ce = 0;
  for (const [k, p] of donde) if (k >= 0) { cnx += p[0]; cnz += p[1]; cn++; } else { cex += p[0]; cez += p[1]; ce++; }
  const cercano = (k: number, p: [number, number, number]): [number, number] | null => {
    let mejor: [number, number] | null = null, dmin = Infinity;
    for (const [o, q] of donde) {
      if ((o >= 0) === (k >= 0) || (o < 0 && ranuraDe(o) >= FANTASMA && !caeDespues(o))) continue;
      const dd = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (dd < dmin) { dmin = dd; mejor = [q[0], q[1]]; }
    }
    return mejor;
  };
  // ¿El fantasma m todavía está de pie (su caída no empezó)?
  const caeDespues = (o: number) => {
    momento(guion!, o, T, tps, mo2);
    return !mo2.paso || !ACCION[mo2.paso.acc].fin;
  };
  const poner = (k: number, p: [number, number, number], fase: number, gana: boolean, pierde: boolean) => {
    momento(guion!, k, T, tps, mo);
    const pose: PoseP = { ...GUARDIA };
    let yaw: number, golpe = 0, anda = false, ox = 0, oz = 0;
    let mira: [number, number] | null = null;
    let acc: Actor["acc"], ka: number | undefined, sem: number | undefined;
    if (mo.paso) {
      poseAccion(mo.paso.acc, mo.k, pose);
      acc = mo.paso.acc; ka = mo.k; sem = mo.paso.toca;
      const q = donde.get(mo.paso.otro);
      if (q) mira = [q[0], q[1]];
      // Al pegar, si el otro está lejos, se acerca y vuelve.
      const A = ACCION[mo.paso.acc];
      if (q && k !== mo.paso.otro && A.en > 0 && mo.paso.acc !== "bloquea" && mo.paso.acc !== "esquiva") {
        const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const env = mo.k < A.en ? (mo.k / A.en) ** 2 * (3 - 2 * (mo.k / A.en)) : 1 - lim((mo.k - A.en) / (1 - A.en));
        const acerca = Math.min(1.4, Math.max(0, dist - 0.8)) * env;
        ox += ((q[0] - p[0]) / (dist || 1)) * acerca;
        oz += ((q[1] - p[1]) / (dist || 1)) * acerca;
      }
      if (A.en === 0 && mo.paso.real && mo.paso.res !== "bloquea" && mo.paso.res !== "esquiva") {
        const s = ((T - mo.desde) / tps);
        golpe = lim(1 - s / 0.16);
      }
    } else {
      guardia(t, fase, pose);
      if (mo.k > 0 && mo.k < 1) {
        // De vuelta a la guardia en 0,2 s desde la última acción.
        const l = guion!.porActor.get(k)!;
        const ult = l[l.length - 1];
        mezclaPose(poseAccion(ult.acc, 1, POSE_TMP2), pose, mo.k, pose);
      }
    }
    if (enHuida && !(mo.paso && ACCION[mo.paso.acc].fin)) {
      if (gana) { grito(t, fase, pose); acc = "grito"; ka = huidaS; }
      else if (pierde) {
        poseAccion("huye", lim(huidaS / 0.6), pose);
        anda = true;
        const ex = k >= 0 ? (ce ? cex / ce : fx + 0.5) : (cn ? cnx / cn : fx + 0.5), ez = k >= 0 ? (ce ? cez / ce : fy + 0.5) : (cn ? cnz / cn : fy + 0.5);
        const dx = p[0] - ex, dz = p[1] - ez, dd = Math.hypot(dx, dz) || 1;
        yaw = Math.atan2(dx, dz);
        const ida = Math.min(1.3, huidaS * 1.6);
        ox += (dx / dd) * ida; oz += (dz / dd) * ida;
        return { pose, yaw, ox, oz, golpe: 0, anda, camina: false, acc: "huye" as const, k: huidaS };
      }
    }
    if (!mira) mira = cercano(k, p) ?? (k >= 0 ? (ce ? [cex / ce, cez / ce] : [fx + 0.5, fy + 0.5]) : cn ? [cnx / cn, cnz / cn] : [fx + 0.5, fy + 0.5]);
    yaw = Math.atan2(mira[0] - p[0], mira[1] - p[1]);
    return { pose, yaw, ox, oz, golpe, anda, camina: false, acc, k: ka, sem } as Actor;
  };
  // Los nuestros.
  for (const a of ch.nos) {
    const p = donde.get(a);
    const c = colonoDe.get(a);
    if (!p || !c) continue;
    const enGuion = guion.porActor.has(a);
    if (caidosAntes.has(a)) {
      // Cayó en un lance anterior: de rodillas (herido); el muerto, como lo dibuja el colono.
      if (c.act === DEAD) continue;
      out.actores.set(a, { pose: poseAccion("rodilla", 1, { ...GUARDIA }), yaw: c.yaw, ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
      continue;
    }
    if (c.act === DEAD && !enGuion) continue;
    const fase = (a * 2.399) % (2 * PI);
    const ac = poner(a, p, fase, fin === "ellos", fin === "nosotros");
    if (helados.has(a) && !ac.acc && modo !== "fija") {
      // Helado: agachado, de espaldas al enemigo, los brazos sobre la cabeza y temblando (el gesto de la parte 3).
      const w = lim((T - ch.inicio) / (0.4 * tps));
      poseGesto("cubre", w, t, fase, ac.pose);
      ac.yaw += PI * w;
    }
    out.actores.set(a, ac);
    // ¿Su caída todavía no llegó? (sin la marca naranja hasta el golpe)
    if (ch.caidos.includes(a)) {
      momento(guion, a, T, tps, mo);
      if (!mo.paso || !ACCION[mo.paso.acc].fin) out.pendiente.add(a);
    }
  }
  // Peleas, parte 8: los que huyen. En la partida el núcleo ya lo llevó junto al fuego y la caminata de vuelta lo trae
  // corriendo (aquí solo se le pone la pose de huir); en la demo, corre alejándose del enemigo y queda lejos.
  for (const a of huyen) {
    const cm = out.actores.get(a);
    if (cm?.camina) {
      poseAccion("huye", 1, cm.pose = { ...GUARDIA });
      cm.acc = "huye";
      continue;
    }
    const c = colonoDe.get(a);
    const ht = (ch as { huyoT?: number }).huyoT;
    if (!dm || !c || ht === undefined) continue;
    const X = c.x + 0.5, Z = c.y + 0.5;
    const ex = ce ? cex / ce : fx + 0.5, ez = ce ? cez / ce : fy + 0.5;
    const dx = X - ex, dz = Z - ez, dd = Math.hypot(dx, dz) || 1;
    const s = Math.max(0, (T - ht) / tps);
    const ida = Math.min(5, s * 3.2);
    const corre = ida < 5;
    const pose = corre ? poseAccion("huye", lim(s / 0.6), { ...GUARDIA }) : poseGesto("retrocede", 1, t, a, { ...GUARDIA });
    out.actores.set(a, { pose, yaw: corre ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz), ox: (dx / dd) * ida, oz: (dz / dd) * ida, golpe: 0, anda: corre, camina: false, acc: corre ? "huye" : undefined, k: s });
  }
  // Los de ellos: con cuerpo los que más se ven (los que caen ahora, los tendidos de antes, los vivos que pelean).
  const cap = dm ? 2 : CUERPOS_MAX[f.detalle];
  const cuerpos: number[] = [];
  if (!bestia) for (let m = 0; m < ch.bajasLance; m++) cuerpos.push(claveEnemigo(FANTASMA + m));
  const vivosOrden = ellosVivos.slice().sort((a, b) => (guion!.porActor.has(claveEnemigo(b)) ? 1 : 0) - (guion!.porActor.has(claveEnemigo(a)) ? 1 : 0) || a - b);
  for (const n of vivosOrden) if (!infoEllos.get(n)?.bestia) cuerpos.push(claveEnemigo(n));
  const conCuerpo = new Set(cuerpos.slice(0, Math.max(0, cap - 0)));
  // Los tendidos de antes (de este choque), donde cayeron, con lo que quede del tope.
  let libres = cap - Math.min(cap, cuerpos.length);
  for (let j = 0; j < bajasAntes && j < 12; j++) {
    const p = muertos[j];
    if (!p || libres <= 0) continue;
    libres--;
    out.tendidoOculto.add(j);
    const kk = claveEnemigo(FANTASMA + 50 + j);
    out.cuerpos.push({ clave: kk, X: p.X, Y: p.Y, Z: p.Z, clan: p.clan, jefe: false, arma: bestia ? "garra" : "lanza", cara: 300 + j });
    out.actores.set(kk, { pose: poseAccion("cae", 1, { ...GUARDIA }), yaw: p.yaw, ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
  }
  const todos = [...ellosVivos.map((n) => claveEnemigo(n)), ...Array.from({ length: ch.bajasLance }, (_, m) => claveEnemigo(FANTASMA + m))];
  for (const k of todos) {
    const p = donde.get(k);
    if (!p) continue;
    const r = ranuraDe(k), fantasma = r >= FANTASMA;
    const fase = (r * 1.7) % (2 * PI);
    const ac = poner(k, p, fase, fin === "nosotros", fin === "ellos");
    if (fantasma) {
      const j = bajasAntes + (r - FANTASMA);
      if (!conCuerpo.has(k)) {
        // Sin cuerpo de enano: la figura de hoy (o la bestia) cae donde estaba.
        out.actores.set(k, ac);
        out.figuras.push({ clave: k, X: p[0], Y: p[2], Z: p[1], clan: ch.ellos.clan, bestia });
        if (!bestia) out.tendidoOculto.add(j);
        continue;
      }
      const mt = muertos[j];
      momento(guion, k, T, tps, mo2);
      // Al caer, gira hacia donde queda tendido (así no salta al pasar a ser un tendido).
      if (mt && mo2.paso && ACCION[mo2.paso.acc].fin) ac.yaw = ac.yaw + angulo(mt.yaw - ac.yaw) * lim(mo2.k * 1.5);
      out.tendidoOculto.add(j);
    }
    out.actores.set(k, ac);
    const info = infoEllos.get(r);
    if (conCuerpo.has(k)) {
      // El que cae ahora tiene la cara de la ranura que dejó (la misma que tenía de pie).
      const cara = fantasma ? ellosVivos.length + (r - FANTASMA) : r;
      out.cuerpos.push({ clave: k, X: p[0], Y: p[2], Z: p[1], clan: info?.clan ?? ch.ellos.clan, jefe: info?.jefe ?? false, arma: info?.jefe ? "hacha" : bestia ? "garra" : "lanza", cara });
      if (!fantasma) out.sinFigura.add(r);
    }
  }
  // Peleas, parte 2: la Grande (la bestia de pie, o la que cae en este lance) y dónde está.
  if (bestia) {
    const viva = ellosVivos.find((n) => infoEllos.get(n)?.bestia);
    const kg = viva !== undefined ? claveEnemigo(viva) : ch.bajasLance > 0 ? claveEnemigo(FANTASMA) : null;
    const p = kg !== null ? donde.get(kg) : undefined;
    if (kg !== null && p) out.grande = { id: ch.ellos.grande ?? -1, clave: kg, X: p[0], Y: p[2], Z: p[1] };
  }
  // Las chispas del contacto (golpe que entra o que se para), 0,25 s.
  if (out.marcas && guion.modo !== "fija")
    for (const p of guion.pasos) {
      if (ACCION[p.acc].en !== 0 && p.acc !== "bloquea") continue;
      if (!p.real && p.acc !== "bloquea") continue;
      const s = (T - p.toca) / tps;
      if (s < 0 || s > 0.25) continue;
      const q = donde.get(p.actor);
      if (!q) continue;
      const a = out.actores.get(p.actor);
      const alto = p.sitio === "cabeza" ? 1.05 : p.sitio === "pierna" ? 0.35 : 0.72;
      const yaw = a?.yaw ?? 0;
      out.chispas.push({ X: q[0] + (a?.ox ?? 0) + Math.sin(yaw) * 0.25, Y: q[2] + alto, Z: q[1] + (a?.oz ?? 0) + Math.cos(yaw) * 0.25, k: s / 0.25, para: p.acc === "bloquea" });
    }
  // Peleas, parte 6: lo que suena (el momento del contacto de cada golpe, el bloqueo, el cuerpo que toca el suelo).
  if (guion.modo !== "fija") ecosPelea(out, guion, donde, T, tps, ch, f);
  // Peleas, parte 4: lo del asalto manda sobre el guion del lance para los de ellos que cargan el ariete, caen en la
  // zanja, tosen en el humo o huyen sin armas (el asalto ya los movió: no se suma la huida de la pelea).
  if (af) for (const [kk, ac] of af.actores) if (kk < 0 && out.actores.has(kk)) out.actores.set(kk, ac);
  return out;
}

const angulo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** El arma que suena según el movimiento del que pega. */
const ARMA_ACC: Partial<Record<AccionId, ArmaGolpe>> = { lanzazo: "lanza", mazazo: "maza", hachazo: "hacha", tajo: "espada", honda: "honda", punio: "punos", embiste: "garra" };
/** Cuándo toca el suelo el que cae (la parte de la acción: la clave "e" de su caída). */
const SUELO: Partial<Record<AccionId, number>> = { rodilla: 0.6, cae: 0.52, vuela: 0.62 };
const FUERZA = { leve: 0.55, grave: 0.8, muerte: 1 } as const;

/** Peleas, parte 6: los ecos del guion de este lance (src/tres/ecos.ts). Solo vista: lee el guion y dónde está cada uno. */
function ecosPelea(out: PeleaFrame, g: Guion, donde: Map<number, [number, number, number]>, T: number, tps: number, ch: NonNullable<PeleaFrame["choque"]>, f: FotoModelos): void {
  for (const p of g.pasos) {
    const q = donde.get(p.actor);
    if (!q) continue;
    const A = ACCION[p.acc];
    const base = `${ch.clave}|${g.inicio}|${p.actor}|${Math.round(p.toca * 10)}`;
    if (p.acc === "bloquea") ecoSi(out.ecos, T, p.toca, tps, { clave: `${base}b`, son: "bloqueo", X: q[0], Y: q[2], Z: q[1], f: 0.6 });
    else if (p.real && A.en > 0 && p.res && p.res !== "bloquea" && p.res !== "esquiva") {
      const decide = p.res !== "leve" || g.modo === "corta";
      ecoSi(out.ecos, T, p.toca, tps, { clave: `${base}g`, son: "golpe", arma: ARMA_ACC[p.acc] ?? "punos", X: q[0], Y: q[2], Z: q[1], f: FUERZA[p.res], vibra: decide ? "golpe" : undefined });
    } else if (p.real && A.fin && SUELO[p.acc] !== undefined) {
      const t0 = p.toca + (SUELO[p.acc] ?? 0) * (A.ms / 1000) * tps * p.fac;
      ecoSi(out.ecos, T, t0, tps, { clave: `${base}c`, son: "caida", X: q[0], Y: q[2], Z: q[1], f: p.acc === "rodilla" ? 0.6 : 1, vibra: p.actor >= 0 ? "caida" : undefined });
    }
  }
  // La Grande que gana (cedieron los nuestros): ruge al empezar la huida.
  if (ch.fin === "nosotros" && out.grande) {
    const gv = f.snap.criaturas?.grandes.find((x) => x.id === out.grande!.id);
    const cuerpo = gv ? CUERPOS.indexOf(gv.cuerpo) : ((out.grande.id % 8) + 8) % 8;
    const G = out.grande;
    ecoSi(out.ecos, T, ch.inicio + LANCE_TICKS, tps, { clave: `${ch.clave}|${ch.inicio}|ruge`, son: "rugido", cuerpo: Math.max(0, cuerpo), X: G.X, Y: G.Y, Z: G.Z, f: 1, vibra: "rugido", tiembla: 0.45 });
  }
}

/** Cuántas cuentas de pose cuesta (para medir): actores con pose y cuerpos de ellos. */
export const costoPelea = (p: PeleaFrame): { actores: number; cuerpos: number } => ({ actores: p.actores.size, cuerpos: p.cuerpos.length });
export { WALK as ANDA };
