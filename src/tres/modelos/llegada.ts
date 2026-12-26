/**
 * Peleas y monstruos, parte 3 ("La llegada", 2026-12-26): lo que la vista 3D hace en cada cuadro con la llegada de una
 * Grande. Lee `Snapshot.llegada3d` (src/client/llegada-vista.ts), la Grande del mapa (`Snapshot.criaturas`) y los
 * colonos ya interpolados, pide los tiempos al director puro (src/tres/llegada.ts) y deja:
 *  - para colono.ts, el gesto de cada enano (`LlegadaFrame.actores`, como los de la pelea) y los de la demo;
 *  - para criaturas.ts, cuánto asoma la Grande y su rugido (`sube`, `ruge`), y la Grande de la demo;
 *  - y dibuja él mismo (modelo "llegada") el polvo, las piedritas, los pájaros que se van y la onda del rugido.
 * No guarda nada de la partida; la cámara no se mueve.
 *
 * Costo en el celular: nada si no hay una Grande rondando o llegando. Con un temblor, como mucho POLVO_MAX[detalle]
 * granos (8 triángulos cada uno en bajo), unos pájaros (4 triángulos) y una onda: hasta 3 llamadas de dibujo, solo
 * mientras se ven.
 *
 * `?demo=llegada&cual=0..7` (src/client/demos.ts): la llegada de ejemplo, solo vista, en `globalThis.__llegadaDemo`.
 */
import * as THREE from "three";
import type { ColonoVista, Detalle, Emitir, FotoModelos, Modelo3D } from "./api";
import type { Arma, Piel } from "../../core/criaturas/api";
import { CUERPOS, TAMANO_LADO } from "../../core/criaturas/api";
import { ecoSi, type Eco } from "../ecos";
import { FLAG_DRAFTED, MANO_ARMA, gearArma } from "../../core/protocol";
import type { LlegadaTres } from "../../client/llegada-vista";
import { juego } from "./comun";
import type { Forja } from "./geo";
import { RelojPelea, type PoseP } from "../pelea";
import type { Actor } from "./pelea";
import {
  DEMO_CICLO, DEMO_LLEGA, DEMO_VALOR, FIN, MIRA_DESDE, QUIETO, RADIO, RETROCEDE, RUGE_DESDE, TIEMBLA, VUELAN,
  gestoDe, giro, hash, miraEn, poseGesto, pulsoDemo, pulsoEn, reaccionEn, salidaEn, seVe, type Pulso,
} from "../llegada";

const PI = Math.PI;
const WALK = 1, SLEEP = 4, DEAD = 5;
/** Granos de polvo y piedritas como mucho por cuadro, según el detalle. */
export const POLVO_MAX: Record<Detalle, number> = { alto: 120, bajo: 40, minimo: 16 };
const PAJAROS_MAX: Record<Detalle, number> = { alto: 12, bajo: 7, minimo: 4 };
/** De cuántos enanos sale el polvo de un temblor (los demás, nada: el polvo se ve igual donde se mira). */
const ANCLAS: Record<Detalle, number> = { alto: 10, bajo: 5, minimo: 2 };
const COLOR_POLVO = 0xc8b890, COLOR_POLVO_HONDO = 0xa49a90, COLOR_PIEDRA = 0x5e5040, COLOR_PAJARO = 0x2e2a26, COLOR_ONDA = 0xcab890;

const polvo = (k: Forja) => (k.alto ? k.bola(0.12, 0xffffff, { det: 0, ao: false, vari: 0.15 }) : k.geo(new THREE.OctahedronGeometry(0.12), 0xffffff, { ao: false, vari: 0.15 }));
const pajaro = (k: Forja) => {
  // Una V acostada: dos alas que se doblan con la escala en Y (aletea).
  k.placa(0.22, 0.07, 0xffffff, { x: 0.1, rx: -PI / 2, rz: 0.35, ao: false, vari: 0 });
  k.placa(0.22, 0.07, 0xffffff, { x: -0.1, rx: -PI / 2, rz: -0.35, ao: false, vari: 0 });
};
const onda = (k: Forja) => k.aro(1, 0.03, 0xffffff, { lados: k.alto ? 18 : 10, ao: false, vari: 0 });

const J = juego(41, 120, {
  polvo: [polvo, { colorPorInstancia: true, sombra: false, max: 120 }],
  pajaro: [pajaro, { colorPorInstancia: true, sombra: false, max: 12 }],
  onda: [onda, { colorPorInstancia: true, sombra: false, max: 2 }],
});
const I = J.I;

/** La Grande de la demo (la dibuja criaturas.ts con su cuerpo). */
export interface GrandeDemoLlegada { cual: number; piel?: Piel; arma?: Arma; X: number; Y: number; Z: number; yaw: number; sube: number; ruge: number; t: number }

export interface LlegadaFrame {
  /** El gesto de cada enano (id del colono → actor), como los de la pelea. */
  actores: Map<number, Actor>;
  /** Los enanos de la demo (los dibuja colono.ts). */
  demo: ColonoVista[];
  /** La Grande que llega: su id, cuánto asoma (0..1) y su rugido (0..1). */
  grande: { id: number; sube: number; ruge: number } | null;
  grandeDemo: GrandeDemoLlegada | null;
  /** De a 5: X, Y, Z, escala, color. */
  polvo: number[];
  /** De a 5: X, Y, Z, rumbo, aleteo. */
  pajaros: number[];
  /** De a 5: X, Y, Z, radio, avance 0..1. */
  ondas: number[];
  /** Peleas, parte 6: lo que suena en este cuadro (los temblores, la salida y el rugido). */
  ecos: Eco[];
}

interface DemoPedida { x: number; y: number; z: number; cual: number; piel?: Piel; arma?: Arma; quieta?: boolean; t0?: number }
const demoDe = (): DemoPedida | null => (globalThis as { __llegadaDemo?: DemoPedida }).__llegadaDemo ?? null;
/** Ids de los enanos de la demo (lejos de los de la partida y de los de la demo de la pelea). */
export const DEMO_LLEGADA_ID = 31000;

const vacio = (): LlegadaFrame => ({ actores: new Map(), demo: [], grande: null, grandeDemo: null, polvo: [], pajaros: [], ondas: [], ecos: [] });
let frame = vacio();
let ultFoto: unknown = null, ultAhora = -1;
const reloj = new RelojPelea();
const poses: PoseP[] = [];

/** El cuadro de la llegada (se calcula una vez por cuadro, la primera vez que alguien lo pide). */
export function llegadaDe(f: FotoModelos): LlegadaFrame {
  if (f.snap === ultFoto && f.ahora === ultAhora) return frame;
  ultFoto = f.snap;
  ultAhora = f.ahora;
  frame = calcular(f);
  return frame;
}

function calcular(f: FotoModelos): LlegadaFrame {
  const ll = (f.snap as { llegada3d?: LlegadaTres }).llegada3d;
  const dm = demoDe();
  if (!ll && !dm) return EMPTY;
  const out = vacio();
  let npose = 0;
  const nuevaPose = (): PoseP => { const p = poses[npose] ?? (poses[npose] = { ...QUIETO }); npose++; return p; };
  const t = f.ahora / 1000;
  if (dm) {
    demo(f, dm, out, nuevaPose, t);
    return out;
  }
  const tps = Math.max(1, f.snap.ticksPerSecond || 10);
  if (!seVe(tps, !!f.snap.fastForward)) return out;
  const T = reloj.ahora(f.snap.tick, f.snap.paused, tps, f.ahora);
  const [bx, by] = ll!.borde;
  if (ll!.fase === "ronda") {
    const p = pulsoEn(ll!.grande, ll!.puede, T);
    if (p) {
      ecoSi(out.ecos, T, p.inicio, tps, { clave: `ll${ll!.grande}:${p.inicio}`, son: "temblor", X: bx + 0.5, Y: 0, Z: by + 0.5, f: p.fuerza });
      senales(f, p, T, bx + 0.5, by + 0.5, f.colonos, out, nuevaPose, t);
    }
    return out;
  }
  // La llegada: dónde está la Grande (su esquina, su lado).
  const gv = f.snap.criaturas?.grandes.find((g) => g.id === ll!.grande);
  const L = gv?.local;
  const dt = T - ll!.desde;
  if (!gv || !L || dt > FIN) return out;
  const s = salidaEn(dt);
  out.grande = { id: gv.id, sube: s.sube, ruge: s.ruge };
  {
    const lado0 = TAMANO_LADO[gv.tamano], X = L.x + lado0 / 2, Z = L.y + lado0 / 2;
    salidaEcos(out, T, ll!.desde, tps, `ll${gv.id}:${ll!.desde}`, X, -L.z, Z, Math.max(0, CUERPOS.indexOf(gv.cuerpo)));
  }
  if (L.z < f.corte || L.z > f.hasta) return out;
  const lado = TAMANO_LADO[gv.tamano];
  const gx = L.x + lado / 2, gz = L.y + lado / 2, Y = -L.z;
  salidaEfectos(f, s, gx, Y, gz, lado / 2, gv.id, out);
  // Cada enano cerca, según su valentía.
  const valor = new Map<number, number>();
  for (let k = 0; k + 1 < ll!.valor.length; k += 2) valor.set(ll!.valor[k], ll!.valor[k + 1]);
  for (const c of f.colonos) {
    if (c.z !== L.z || c.act === DEAD || c.act === SLEEP) continue;
    const dx = gx - (c.x + 0.5), dz = gz - (c.y + 0.5), d = Math.hypot(dx, dz);
    if (d > RADIO + lado / 2) continue;
    const r = reaccionEn(dt, c.id);
    if (r.w <= 0) continue;
    out.actores.set(c.id, gestoActor(gestoDe(valor.get(c.id) ?? 50), r.w, r.paso, c, dx, dz, d, t, nuevaPose()));
  }
  return out;
}
const EMPTY = vacio();

/** Peleas, parte 6: el retumbo de la tierra que se abre y el rugido de la Grande, con su vibración y su temblor. */
function salidaEcos(out: LlegadaFrame, T: number, desde: number, tps: number, clave: string, X: number, Y: number, Z: number, cuerpo: number): void {
  ecoSi(out.ecos, T, desde, tps, { clave: `${clave}s`, son: "temblor", X, Y, Z, f: 1 });
  ecoSi(out.ecos, T, desde + RUGE_DESDE, tps, { clave: `${clave}r`, son: "rugido", cuerpo, X, Y, Z, f: 1, vibra: "rugido", tiembla: 0.5 });
}

/** El actor de un gesto: de cara a la Grande (el que se cubre, de espaldas), quien retrocede se aleja. */
function gestoActor(g: ReturnType<typeof gestoDe>, w: number, paso: number, c: ColonoVista, dx: number, dz: number, d: number, t: number, p: PoseP): Actor {
  poseGesto(g, w, t, c.id * 0.7, p);
  const hacia = Math.atan2(dx, dz);
  const yaw = giro(c.yaw, g === "cubre" ? hacia + PI * 0.85 : hacia, Math.min(1, w * 1.6));
  const ux = d > 0.01 ? dx / d : 0, uz = d > 0.01 ? dz / d : 0;
  const atras = g === "retrocede" ? RETROCEDE * paso : 0;
  return { pose: p, yaw, ox: -ux * atras, oz: -uz * atras, golpe: 0, anda: g === "retrocede" && paso > 0.05 && paso < 0.95 ? true : c.act === WALK, camina: false };
}

/** El polvo al salir y la onda del rugido, alrededor de la Grande. */
function salidaEfectos(f: FotoModelos, s: ReturnType<typeof salidaEn>, gx: number, Y: number, gz: number, r: number, semilla: number, out: LlegadaFrame): void {
  if (s.polvo >= 0) {
    const n = Math.min(POLVO_MAX[f.detalle], f.detalle === "alto" ? 36 : 16);
    for (let j = 0; j < n; j++) {
      const h = hash(semilla, j, 21), a = ((h & 1023) / 1023) * 2 * PI, rr = r * (0.7 + ((h >>> 10) & 255) / 255 * 0.8);
      const k = s.polvo, sube = k * (0.6 + ((h >>> 18) & 63) / 63);
      out.polvo.push(gx + Math.cos(a) * rr * (1 + k * 0.6), Y + 0.1 + sube, gz + Math.sin(a) * rr * (1 + k * 0.6), (0.8 + ((h >>> 24) & 15) / 25) * Math.sin(Math.min(1, k * 1.3) * PI), Y < -0.5 ? COLOR_POLVO_HONDO : COLOR_POLVO);
    }
  }
  if (s.onda >= 0) out.ondas.push(gx, Y + 0.06, gz, r + 0.5 + s.onda * 3.5, s.onda);
}

/**
 * Un temblor de la ronda: polvo que sube del suelo (arriba) o cae del techo (abajo) junto a unos enanos, piedritas que
 * saltan, pájaros que se van (arriba, en los fuertes) y los enanos que se paran a mirar hacia el borde (en los fuertes).
 */
function senales(f: FotoModelos, p: Pulso, T: number, bx: number, bz: number, colonos: readonly ColonoVista[], out: LlegadaFrame, nuevaPose: () => PoseP, t: number): void {
  const dt = T - p.inicio;
  const vis: ColonoVista[] = [];
  for (const c of colonos) if (c.z >= f.corte && c.z <= f.hasta && c.act !== DEAD) vis.push(c);
  const nA = Math.min(ANCLAS[f.detalle], vis.length);
  const paso = vis.length / Math.max(1, nA);
  const max = POLVO_MAX[f.detalle];
  if (dt < TIEMBLA && nA > 0) {
    const k = dt / TIEMBLA, porAncla = Math.max(2, Math.floor((max * p.fuerza) / nA));
    for (let a = 0; a < nA; a++) {
      const c = vis[Math.floor(a * paso)];
      const X = c.x + 0.5, Z = c.y + 0.5, Y = -c.z, hondo = c.z > 0;
      for (let j = 0; j < porAncla && out.polvo.length < max * 5; j++) {
        const h = hash(p.semilla, c.id, j), ang = ((h & 1023) / 1023) * 2 * PI, rr = 0.6 + (((h >>> 10) & 255) / 255) * 2.6;
        const x = X + Math.cos(ang) * rr, z = Z + Math.sin(ang) * rr;
        const kk = Math.max(0, k - ((h >>> 20) & 7) / 30);
        if (j % 4 === 3) {
          // Una piedrita que salta dos veces.
          out.polvo.push(x, Y + 0.04 + 0.16 * p.fuerza * Math.abs(Math.sin(kk * PI * 2)) * (1 - kk), z, 0.35, COLOR_PIEDRA);
        } else if (hondo) {
          // Cae del techo (Y + 1) y se abre.
          out.polvo.push(x, Y + 1.05 - kk * kk * 1.0, z, (0.45 + kk * 0.7) * (1 - kk * kk * 0.6), COLOR_POLVO_HONDO);
        } else {
          out.polvo.push(x, Y + 0.05 + kk * 0.5, z, (0.5 + kk * 0.8) * Math.sin(Math.min(1, kk * 1.15) * PI), COLOR_POLVO);
        }
      }
    }
  }
  if (p.fuerza < MIRA_DESDE || vis.length === 0) return;
  // Se paran a mirar hacia el borde (quien no camina ni duerme).
  for (const c of vis) {
    if (c.act === WALK || c.act === SLEEP) continue;
    const dx = bx - (c.x + 0.5), dz = bz - (c.y + 0.5);
    const w = miraEn(dt, c.id);
    if (w <= 0) continue;
    out.actores.set(c.id, gestoActor("mira", w, 0, c, dx, dz, Math.hypot(dx, dz), t, nuevaPose()));
  }
  // Los pájaros se van, del lado del borde hacia el otro (solo arriba).
  if (f.corte !== 0 || dt >= VUELAN) return;
  let cx = 0, cz = 0;
  for (let a = 0; a < nA; a++) { const c = vis[Math.floor(a * paso)]; cx += c.x + 0.5; cz += c.y + 0.5; }
  cx /= Math.max(1, nA); cz /= Math.max(1, nA);
  let ux = cx - bx, uz = cz - bz;
  const L = Math.hypot(ux, uz) || 1;
  ux /= L; uz /= L;
  const n = Math.round(PAJAROS_MAX[f.detalle] * (0.5 + 0.5 * p.fuerza)), k = dt / VUELAN;
  const yaw = Math.atan2(ux, uz);
  for (let j = 0; j < n; j++) {
    const h = hash(p.semilla, j, 33), lat = (((h & 255) / 255) - 0.5) * 6, atras = ((h >>> 8) & 255) / 255 * 3;
    const ox = cx - ux * (5 + atras) - uz * lat, oz = cz - uz * (5 + atras) + ux * lat;
    const lejos = k * (9 + ((h >>> 16) & 7));
    out.pajaros.push(ox + ux * lejos, 1.2 + k * 4 + ((h >>> 20) & 3) * 0.3, oz + uz * lejos, yaw, Math.sin(t * 22 + j * 1.7));
  }
}

// ------------------------------------------------------------------------------------------------ la demo

function demo(f: FotoModelos, dm: DemoPedida, out: LlegadaFrame, nuevaPose: () => PoseP, t: number): void {
  dm.t0 ??= f.ahora;
  const T = ((f.ahora - dm.t0) / 1000) * 10, q = T % DEMO_CICLO;
  const Y = -dm.z;
  // La Grande sale tres casillas detrás (lejos de la cámara de siempre), mirando a la cámara.
  const gx = dm.x + 0.5, gz = dm.y - 2.5;
  // Cuatro enanos en media luna delante, de espaldas a la cámara, cada uno con su valentía.
  for (let k = 0; k < 4; k++) {
    const x = dm.x - 2.2 + k * 1.45, y = dm.y + 1.6 + (k === 1 || k === 2 ? -0.4 : 0);
    const gear = k === 0 ? gearArma(MANO_ARMA.lanzaGuerra, 10, 2, 1, false) : k === 1 ? gearArma(MANO_ARMA.hacha, 10, 1, 0, false) : 0;
    out.demo.push({ id: DEMO_LLEGADA_ID + k, person: 7 + k * 17, x, y, z: dm.z, yaw: PI + (k - 1.5) * 0.25, act: 0, flags: k < 2 ? FLAG_DRAFTED : 0, gear, mood: 0, hunger: 0 });
  }
  if (dm.quieta) {
    // "Antes" (para medir): la Grande de pie, los cuatro quietos, sin señales.
    out.grandeDemo = { cual: dm.cual, piel: dm.piel, arma: dm.arma, X: gx, Y, Z: gz, yaw: 0, sube: 1, ruge: 0, t };
    return;
  }
  if (q < DEMO_LLEGA) {
    const p = pulsoDemo(T);
    if (p) {
      ecoSi(out.ecos, T, p.inicio, 10, { clave: `lld:${Math.round(p.inicio)}`, son: "temblor", X: gx, Y, Z: gz - 8, f: p.fuerza });
      senales(f, p, T, gx, gz - 8, out.demo, out, nuevaPose, t);
    }
    return;
  }
  const dt = q - DEMO_LLEGA;
  salidaEcos(out, T, T - dt, 10, `lld${Math.floor(T / DEMO_CICLO)}`, gx, Y, gz, dm.cual);
  const s = salidaEn(dt);
  // Al final del ciclo se hunde (para volver a empezar).
  const hunde = q > DEMO_CICLO - 20 ? (q - (DEMO_CICLO - 20)) / 20 : 0;
  out.grandeDemo = { cual: dm.cual, piel: dm.piel, arma: dm.arma, X: gx, Y, Z: gz, yaw: 0, sube: s.sube * (1 - hunde), ruge: s.ruge, t };
  salidaEfectos(f, s, gx, Y, gz, 1, 900000 + dm.cual, out);
  out.demo.forEach((c, k) => {
    const r = reaccionEn(dt, c.id);
    if (r.w <= 0) return;
    const dx = gx - (c.x + 0.5), dz = gz - (c.y + 0.5);
    out.actores.set(c.id, gestoActor(gestoDe(DEMO_VALOR[k]), r.w, r.paso, c, dx, dz, Math.hypot(dx, dz), t, nuevaPose()));
  });
}

// ------------------------------------------------------------------------------------------------ el modelo

export const llegada: Modelo3D = {
  clave: "llegada",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const lf = llegadaDe(f);
    const P = lf.polvo, max = POLVO_MAX[f.detalle];
    for (let k = 0, n = 0; k + 4 < P.length && n < max; k += 5, n++) if (P[k + 3] > 0.01) emitir(I.polvo, P[k], P[k + 1], P[k + 2], k * 0.37, [P[k + 3], P[k + 3] * 0.7, P[k + 3]], P[k + 4]);
    const B = lf.pajaros;
    for (let k = 0; k + 4 < B.length; k += 5) emitir(I.pajaro, B[k], B[k + 1], B[k + 2], B[k + 3], [1, 0.4 + 1.6 * Math.abs(B[k + 4]), 1], COLOR_PAJARO);
    const O = lf.ondas;
    for (let k = 0; k + 4 < O.length; k += 5) emitir(I.onda, O[k], O[k + 1], O[k + 2], 0, [O[k + 3], Math.max(0.05, 1 - O[k + 4]), O[k + 3]], COLOR_ONDA);
  },
};
