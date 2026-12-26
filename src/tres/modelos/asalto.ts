/**
 * Peleas y monstruos, parte 4 ("Asaltos y trampas", 2026-12-26): lo que la vista 3D hace en cada cuadro con el asalto a
 * una boca, las trampas y la huida. Lee `Snapshot.asalto3d` (src/client/asalto-vista.ts) y los enemigos de
 * `Snapshot.defensa`, pide los tiempos al director puro (src/tres/asalto.ts) y deja:
 *  - para defensa.ts y pelea.ts, dónde se ve cada uno de ellos (`ellos`: sigue su casilla sin saltos, corre si huye o va
 *    al choque), lo que hace (`actores`: cargar el ariete, caer en la zanja, toser en el humo, huir) y la puerta que
 *    tiembla y cae (`puerta`), los puntales del techo que se quiebran y los que salen corriendo de la galería;
 *  - y dibuja él mismo (modelo "asalto") el ariete, las astillas, piedras y terrones, el humo y el polvo, y la lanza y la
 *    rodela que suelta quien huye (quedan TIRADA_DURA ticks).
 * No guarda nada de la partida; la cámara no se mueve.
 *
 * Costo en el celular: nada sin hueste en el mapa. Con un asalto, hasta 4 llamadas de dibujo (ariete, trozos, nubes,
 * tiradas), solo mientras se ven; los trozos y las nubes con tope por detalle (TROZOS_MAX, NUBES_MAX).
 *
 * `?demo=asalto3d&caso=puerta|barricada|zanja|humo|techo|huida` (src/client/demos.ts): un asalto de ejemplo, solo vista,
 * en `globalThis.__asaltoDemo`; `&quieta=1` la misma escena como hoy (para medir).
 */
import * as THREE from "three";
import type { ColonoVista, Detalle, Emitir, FotoModelos, Modelo3D } from "./api";
import type { AsaltoTres, AsaltoPuerta, TrampaTres } from "../../client/asalto-vista";
import { FLAG_DRAFTED, MANO_ARMA, gearArma } from "../../core/protocol";
import { juego, ruidoCasilla } from "./comun";
import type { Forja } from "./geo";
import { GUARDIA, RelojPelea, claveEnemigo, grito, guardia, poseAccion, type PoseP } from "../pelea";
import type { Actor } from "./pelea";
import { ecoSi, type Eco } from "../ecos";
import {
  ANDA, CORRE, TIRADA_DURA, CAEN0, arieteEn, golpesAriete, hash, tiemposAriete, miraAtras, poseCarga, poseTrampa, reaccionTrampa,
  seguir, seVe, trampaEn, type Ariete,
} from "../asalto";

const PI = Math.PI;
const T_PUERTA = 1, T_ZANJA = 3, T_HUMO = 4, T_TECHO = 5, T_ENEMIGO = 11, STRIDE = 6;
const F_CHOCAN = 3, F_RETIRAN = 4;
/** Trozos (astillas, piedras, terrones) y nubes (polvo, humo) como mucho por cuadro, según el detalle. */
export const TROZOS_MAX: Record<Detalle, number> = { alto: 60, bajo: 28, minimo: 12 };
export const NUBES_MAX: Record<Detalle, number> = { alto: 36, bajo: 20, minimo: 10 };
const TIRADAS_MAX = 24;
const MADERA = [0x9a6a3a, 0x6e4a26, 0xb08050], PIEDRA = [0x8d8a84, 0x6f6c66, 0xa9a59c], TIERRA = [0x5a4a32, 0x6f8a4a, 0x4a3a26];
const POLVO = 0xb8a888, POLVO_HONDO = 0xa49a90, HUMO = 0x8f9480;

const ariete = (k: Forja) => {
  k.cil(0.09, 0.1, 1.5, 0x6a4a2a, { rx: PI / 2, z: -0.75, lados: k.alto ? 8 : 5 });
  k.cil(0.11, 0.11, 0.12, 0x3a2a1a, { rx: PI / 2, z: 0.62, lados: k.alto ? 8 : 5 }); // la cabeza (contra la puerta)
  k.cil(0.105, 0.105, 0.05, 0xa08a5a, { rx: PI / 2, z: 0.2, lados: 8, soloAlto: true }); // las sogas
  k.cil(0.105, 0.105, 0.05, 0xa08a5a, { rx: PI / 2, z: -0.35, lados: 8, soloAlto: true });
};
const trozo = (k: Forja) => k.caja(0.1, 0.06, 0.16, 0xffffff, { ao: false, vari: 0.12 });
const nube = (k: Forja) => (k.alto ? k.bola(0.2, 0xffffff, { det: 1, ao: false, vari: 0.1 }) : k.geo(new THREE.IcosahedronGeometry(0.2, 0), 0xffffff, { ao: false, vari: 0.1 }));
const tirada = (k: Forja) => {
  k.cil(0.015, 0.015, 1.0, 0x5e3d1c, { rz: PI / 2, x: 0.5, y: 0.02, lados: k.alto ? 5 : 3 }); // la lanza en el suelo
  k.cono(0.035, 0.12, 0x9aa0a8, { rz: -PI / 2, x: 0.56, y: 0.02, ao: false, lados: k.alto ? 6 : 4 });
  k.cil(0.17, 0.17, 0.035, 0xa0703a, { x: 0.1, z: 0.28, lados: k.alto ? 10 : 6 }); // la rodela, de plano
  k.bola(0.04, 0x9aa0a8, { x: 0.1, y: 0.04, z: 0.28, det: 0, ao: false, soloAlto: true });
};
const J = juego(43, 64, {
  ariete: [ariete, { max: 4 }],
  trozo: [trozo, { colorPorInstancia: true, sombra: false, max: 60 }],
  nube: [nube, { colorPorInstancia: true, sombra: false, max: 36 }],
  tirada: [tirada, { sombra: false, max: TIRADAS_MAX }],
});
const I = J.I;

/** Dónde se ve uno de ellos (por su ranura de la capa). */
export interface EllosVista { X: number; Y: number; Z: number; yaw: number; huye: boolean; sinArma: boolean; mov: number }
/** La puerta del asalto para defensa.ts: dónde, el aguante que se ve, el temblor, la caída y de qué lado le pegan. */
export interface PuertaVista { x: number; y: number; z: number; hp: number; golpe: number; cae: number; lado: number; barricada: boolean }

export interface AsaltoFrame {
  ellos: Map<number, EllosVista>;
  /** Lo que hace cada uno de ellos (clave de enemigo de la pelea: −1 − ranura; los de la galería, más abajo). */
  actores: Map<number, Actor>;
  puerta: PuertaVista | null;
  /** De a 5: X, Y, Z, rumbo, cuánto atrás. */
  arietes: number[];
  /** De a 6: X, Y, Z, giro, escala, color. */
  trozos: number[];
  /** De a 5: X, Y, Z, escala, color. */
  nubes: number[];
  /** De a 4: X, Y, Z, giro. */
  tiradas: number[];
  /** Los puntales que se quiebran, de a 5: X, Y, Z, giro, inclina. */
  puntales: number[];
  /** La zanja que se abre (casilla x + 4096·y → 0..1): las estacas suben. */
  zanjas: Map<number, number>;
  /** Los de la galería del techo (sin ranura en la capa), con su actor en `actores`. */
  figuras: { clave: number; X: number; Y: number; Z: number; clan: number }[];
  /** La demo: su capa (de a 6, como `Snapshot.defensa`) y los nuestros de ejemplo (con su actor en `demoActores`). */
  capaDemo: number[] | null;
  demo: ColonoVista[];
  demoActores: Map<number, Actor>;
  /** Peleas, parte 6: lo que suena en este cuadro (el ariete, la puerta que cede, la zanja, el techo). */
  ecos: Eco[];
}

const vacio = (): AsaltoFrame => ({ ellos: new Map(), actores: new Map(), puerta: null, arietes: [], trozos: [], nubes: [], tiradas: [], puntales: [], zanjas: new Map(), figuras: [], capaDemo: null, demo: [], demoActores: new Map(), ecos: [] });
const EMPTY = vacio();
let frame = EMPTY;
let ultFoto: unknown = null, ultAhora = -1;
const reloj = new RelojPelea();

/** Lo que recuerda la vista de cada uno de ellos (por ranura): dónde se dibujó, su rumbo y si ya soltó las armas. */
interface Seg { x: number; z: number; yaw: number; solto: boolean; visto: number }
const seg = new Map<number, Seg>();
const tiradas: { X: number; Y: number; Z: number; giro: number; t0: number }[] = [];
/** De qué lado cayó cada puerta (casilla x + 4096·y → 1 o −1), para dejarla tendida igual. */
export const puertaCaida = new Map<number, number>();
let ultT = -1;
/** Peleas, parte 6: los ticks por segundo y el prefijo de las claves de los ecos (en la demo, la vuelta del ciclo). */
let ecoTps = 10, ecoPre = "";

interface DemoPedida { x: number; y: number; z: number; caso: string; quieta?: boolean; t0?: number }
const demoDe = (): DemoPedida | null => (globalThis as { __asaltoDemo?: DemoPedida }).__asaltoDemo ?? null;
/** Ids de los nuestros de la demo (lejos de los de la partida y de las otras demos). */
export const DEMO_ASALTO_ID = 32000;
/** Clave de los de la galería del techo (lejos de las ranuras de la capa y de la pelea). */
export const CLAVE_GALERIA = -5000;

/** El cuadro del asalto (se calcula una vez por cuadro, la primera vez que alguien lo pide). */
export function asaltoDe(f: FotoModelos): AsaltoFrame {
  if (f.snap === ultFoto && f.ahora === ultAhora) return frame;
  ultFoto = f.snap;
  ultAhora = f.ahora;
  frame = calcular(f);
  return frame;
}

function calcular(f: FotoModelos): AsaltoFrame {
  const dm = demoDe();
  if (dm) return demo(f, dm);
  const a3 = (f.snap as { asalto3d?: AsaltoTres }).asalto3d;
  const capa = f.corte === 0 ? f.snap.defensa : undefined;
  let hay = !!a3 || tiradas.length > 0;
  if (!hay && capa) for (let k = 0; k + STRIDE - 1 < capa.length && !hay; k += STRIDE) if (capa[k] === T_ENEMIGO) hay = true;
  if (!hay) { seg.clear(); ultT = -1; return EMPTY; }
  const tps = Math.max(1, f.snap.ticksPerSecond || 10);
  const anim = seVe(tps, !!f.snap.fastForward);
  const T = reloj.ahora(f.snap.tick, f.snap.paused, tps, f.ahora);
  const out = vacio();
  ecoTps = tps; ecoPre = "";
  procesar(f, out, capa, a3, T, anim, -f.snap.z);
  return out;
}

/** Lo común a la partida y a la demo: los de ellos, la puerta, las trampas y lo que queda en el suelo. */
function procesar(f: FotoModelos, out: AsaltoFrame, capa: ArrayLike<number> | undefined, a3: AsaltoTres | undefined, T: number, anim: boolean, Ycapa: number): void {
  const dT = ultT < 0 || T < ultT ? 0 : T - ultT;
  ultT = T;
  const t = f.ahora / 1000;
  const det = f.detalle;
  const P: PoseP[] = [];
  const pose = (): PoseP => { const p = { ...GUARDIA }; P.push(p); return p; };
  // 1. Quiénes son y adónde van (la casilla de la partida, con su lugar dentro como en defensa.ts).
  const quien: { n: number; qx: number; qz: number; clan: number; jefe: boolean; bestia: boolean; fase: number }[] = [];
  if (capa)
    for (let k = 0; k + STRIDE - 1 < capa.length; k += STRIDE) {
      if (capa[k] !== T_ENEMIGO) continue;
      const x = capa[k + 1], y = capa[k + 2], c = capa[k + 5], n = c >> 5;
      quien.push({ n, qx: x + 0.5 + (ruidoCasilla(x + n, y, 33) - 0.5) * 0.5, qz: y + 0.5 + (ruidoCasilla(x, y + n, 34) - 0.5) * 0.5, clan: capa[k + 3] & 7, jefe: capa[k + 4] !== 0, bestia: (c & 1) !== 0, fase: (c >> 1) & 15 });
    }
  // 2. La puerta y quiénes cargan el ariete (los cuatro más cercanos, que van a su lugar en el tronco).
  const pu = a3?.puerta && a3.puerta.z >= f.corte && a3.puerta.z <= f.hasta ? a3.puerta : null;
  let ar: Ariete | null = null;
  const cargan = new Map<number, [number, number, number]>();
  let lado = 1, pcx = 0, pcz = 0, Yp = 0;
  if (pu) {
    lado = pu.afuera[1] < 0 ? -1 : 1;
    pcx = pu.x + 0.5; pcz = pu.y + 0.5; Yp = -pu.z;
    ar = anim ? arieteEn(T, pu) : { atras: 0, golpe: 0, dados: golpesAriete(pu), ultimo: -1, hp: pu.ahora, cae: pu.rota ? 1 : 0 };
    const k0 = pu.x + 4096 * pu.y;
    if (ar.cae > 0) puertaCaida.set(k0, lado);
    if (anim && ar.cae < 1) {
      const cand = quien.filter((q) => !q.bestia).map((q) => { const s = seg.get(q.n); const X = s ? s.x : q.qx, Z = s ? s.z : q.qz; return { q, d: (X - pcx) ** 2 + (Z - pcz) ** 2 }; }).filter((c) => c.d < 64).sort((a, b) => a.d - b.d || a.q.n - b.q.n).slice(0, 4);
      const cz = pcz + lado * (0.95 + 0.7 * Math.max(0, ar.atras));
      cand.forEach((c, j) => {
        const lat = j & 1 ? 0.36 : -0.36, al = j < 2 ? -0.1 : 0.5;
        cargan.set(c.q.n, [pcx + lat, cz + lado * al, j]);
      });
    }
    // El tronco a la altura de las manos; si la puerta cedió, cae al suelo junto a ella.
    if (anim) out.arietes.push(pcx, Yp + 0.12 + 0.33 * (1 - ar.cae), pcz + lado * (0.95 + 0.7 * Math.max(0, ar.atras) - 0.3 * ar.cae), lado > 0 ? PI : 0, ar.atras);
    out.puerta = { x: pu.x, y: pu.y, z: pu.z, hp: ar.hp, golpe: ar.golpe, cae: ar.cae, lado, barricada: pu.barricada };
    if (anim) trozosPuerta(out, pu, T, pcx, Yp, pcz, lado, det);
    // Peleas, parte 6: cada golpe del ariete suena; el último, si cedió, es la puerta que se rompe (y la pantalla tiembla).
    if (anim) tiemposAriete(pu).forEach((t0, j, ts) => {
      const rompe = pu.rota && j === ts.length - 1;
      ecoSi(out.ecos, T, t0, ecoTps, rompe
        ? { clave: `${ecoPre}p${k0}:${t0}`, son: "puerta", X: pcx, Y: Yp, Z: pcz, f: 1, vibra: "golpe", tiembla: 0.4 }
        : { clave: `${ecoPre}a${k0}:${t0}`, son: "ariete", X: pcx, Y: Yp, Z: pcz, f: pu.barricada ? 0.6 : 0.8 });
    });
  }
  // 3. Seguir a cada uno: andando, o corriendo al choque y al huir; quien huye tras ceder suelta las armas.
  const vistos = new Set<number>();
  for (const q of quien) {
    vistos.add(q.n);
    let s = seg.get(q.n);
    const huida = q.fase === F_RETIRAN ? a3?.huyen.find((h) => h.clan === q.clan && h.bestia === q.bestia) : undefined;
    const perd = !!huida?.perdieron;
    const c = cargan.get(q.n);
    const tx = c ? c[0] : q.qx, tz = c ? c[1] : q.qz;
    if (!s) { s = { x: tx, z: tz, yaw: ruidoCasilla(q.n, 7, 35) * 2 * PI, solto: false, visto: T }; seg.set(q.n, s); }
    let mov = 0;
    if (!anim) { s.x = q.qx; s.z = q.qz; }
    else {
      const vel = (huida && perd) || q.fase === F_CHOCAN || c ? CORRE : ANDA;
      const px = s.x, pz = s.z;
      mov = seguir(s, tx, tz, dT, vel);
      if (mov > 1e-3) s.yaw = Math.atan2(s.x - px, s.z - pz);
    }
    if (huida && perd && !q.bestia && !s.solto && anim && T - huida.desde < 120) {
      s.solto = true;
      tiradas.push({ X: s.x, Y: Ycapa, Z: s.z, giro: (hash(q.n, huida.desde, 3) % 628) / 100, t0: T });
      if (tiradas.length > TIRADAS_MAX) tiradas.shift();
    }
    if (q.fase !== F_RETIRAN) s.solto = false;
    s.visto = T;
    out.ellos.set(q.n, { X: s.x, Y: Ycapa, Z: s.z, yaw: s.yaw, huye: !!(huida && perd), sinArma: s.solto, mov: dT > 0 ? mov / dT : 0 });
    if (!anim) continue;
    if (c && ar) {
      out.actores.set(claveEnemigo(q.n), { pose: poseCarga(ar, q.n * 1.3, t, pose()), yaw: lado > 0 ? PI : 0, ox: 0, oz: 0, golpe: ar.golpe > 0.6 ? ar.golpe : 0, anda: false, camina: false });
    } else if (huida && perd) {
      const p = poseAccion("huye", 1, pose());
      p.cab = -0.9 * miraAtras(T, q.n);
      out.actores.set(claveEnemigo(q.n), { pose: p, yaw: s.yaw, ox: 0, oz: 0, golpe: 0, anda: true, camina: false });
    }
  }
  for (const k of [...seg.keys()]) if (!vistos.has(k)) seg.delete(k);
  // 4. Las trampas.
  if (a3 && anim)
    for (const tr of a3.trampas) {
      if (tr.z < f.corte || tr.z > f.hasta) continue;
      const st = trampaEn(T, tr);
      if (!st) continue;
      trampa(f, out, tr, st, T, t, quien.length ? quien[0].clan : 2, pose);
    }
  // 5. Lo que soltaron los que huyeron.
  for (let j = tiradas.length - 1; j >= 0; j--) if (T - tiradas[j].t0 > TIRADA_DURA || T < tiradas[j].t0 - 1) tiradas.splice(j, 1);
  for (const d of tiradas) if (-d.Y >= f.corte && -d.Y <= f.hasta) out.tiradas.push(d.X, d.Y, d.Z, d.giro);
}

/** Astillas (o piedras, en la barricada) que saltan con cada golpe; si cedió, las tablas y el polvo de la caída. */
function trozosPuerta(out: AsaltoFrame, pu: AsaltoPuerta, T: number, X: number, Y: number, Z: number, lado: number, det: Detalle): void {
  const col = pu.barricada ? PIEDRA : MADERA;
  const maxT = TROZOS_MAX[det] * 6, maxN = NUBES_MAX[det] * 5;
  const ts = tiemposAriete(pu);
  const VIDA = 12;
  ts.forEach((t0, j) => {
    const ultimo = j === ts.length - 1 && pu.rota;
    const vida = ultimo ? VIDA * 1.6 : VIDA;
    const k = (T - t0) / vida;
    if (k < 0 || k > 1) return;
    const cuantos = (det === "alto" ? 8 : det === "bajo" ? 4 : 2) * (ultimo ? 2 : 1), fuerza = ultimo ? 1.6 : 1;
    for (let i = 0; i < cuantos && out.trozos.length < maxT; i++) {
      const h = hash(t0, j, i), a = ((h & 1023) / 1023 - 0.5) * PI * 1.4, v = 0.5 + ((h >>> 10) & 255) / 255;
      // Saltan hacia afuera (del lado del golpe) y caen.
      const r = v * fuerza * (k < 0.6 ? k / 0.6 : 1);
      const alto = 0.55 + 2.2 * k * (1 - k) * v * fuerza - 0.55 * k;
      out.trozos.push(X + Math.sin(a) * r, Y + Math.max(0.03, alto), Z + lado * (0.25 + Math.cos(a) * r * 0.7), i * 1.7 + k * 9 * v, (ultimo && i % 3 === 0 ? 1.8 : 0.8) + ((h >>> 18) & 7) / 14, col[i % col.length]);
    }
    if (k < 0.85) for (let i = 0; i < (ultimo ? 4 : 2) && out.nubes.length < maxN; i++)
      out.nubes.push(X + (i - (ultimo ? 1.5 : 0.5)) * 0.45 * (1 + k), Y + 0.2 + k * 0.4, Z + lado * 0.35 - (ultimo ? lado * k * 0.6 : 0), (0.6 + k * (ultimo ? 1.4 : 0.8)) * Math.sin(Math.min(1, k * 1.2) * PI), POLVO);
  });
}

/** Lo de una trampa en este cuadro. */
function trampa(f: FotoModelos, out: AsaltoFrame, tr: TrampaTres, st: NonNullable<ReturnType<typeof trampaEn>>, T: number, t: number, clan: number, pose: () => PoseP): void {
  const det = f.detalle;
  const X = tr.x + 0.5, Z = tr.y + 0.5, Y = -tr.z;
  const hondo = tr.z > 0;
  const maxT = TROZOS_MAX[det] * 6, maxN = NUBES_MAX[det] * 5;
  const cerca = (cx: number, cz: number) => [...out.ellos.entries()].map(([n, e]) => ({ n, e, d: Math.hypot(e.X - cx, e.Z - cz) })).sort((a, b) => a.d - b.d || a.n - b.n);
  if (tr.k === "zanja") ecoSi(out.ecos, T, tr.inicio + 1, ecoTps, { clave: `${ecoPre}z${tr.x},${tr.y}:${tr.inicio}`, son: "zanja", X, Y, Z, f: 1 });
  if (tr.k === "techo") ecoSi(out.ecos, T, tr.inicio + CAEN0, ecoTps, { clave: `${ecoPre}t${tr.x},${tr.y}:${tr.inicio}`, son: "techo", X, Y, Z, f: 1 });
  if (tr.k === "zanja") {
    out.zanjas.set(tr.x + 4096 * tr.y, st.abre);
    // La tapa de ramas y tierra se hunde en terrones.
    if (st.dt < 10) {
      const n = det === "alto" ? 12 : det === "bajo" ? 6 : 3;
      for (let j = 0; j < n && out.trozos.length < maxT; j++) {
        const h = hash(tr.x * 31 + tr.y, j, 11), k = Math.min(1, st.dt / 8);
        out.trozos.push(X + ((h & 255) / 255 - 0.5) * 0.9, Y + 0.02 - k * k * 0.3, Z + (((h >>> 8) & 255) / 255 - 0.5) * 0.5, j, 1.1 * (1 - k * 0.6), TIERRA[j % 3]);
      }
    }
    if (st.polvo >= 0) for (let j = 0; j < 3 && out.nubes.length < maxN; j++) out.nubes.push(X + (j - 1) * 0.35, Y + 0.15 + st.polvo * 0.4, Z, (0.7 + st.polvo) * Math.sin(Math.min(1, st.polvo * 1.3) * PI), POLVO);
    cerca(X, Z).forEach((c, orden) => {
      const r = reaccionTrampa(tr, T, orden, c.d);
      if (!r) return;
      const p = poseTrampa(r, t, c.n * 1.1, pose());
      const ox = (X - c.e.X) * r.hacia * 0.9, oz = (Z - c.e.Z) * r.hacia * 0.9;
      out.actores.set(claveEnemigo(c.n), { pose: p, yaw: Math.atan2(X - c.e.X, Z - c.e.Z), ox, oz, golpe: 0, anda: false, camina: false });
    });
    return;
  }
  if (tr.k === "humo") {
    // Bocanadas que suben de la boca y van hacia afuera, verdosas.
    const n = det === "alto" ? 18 : det === "bajo" ? 11 : 6;
    for (let j = 0; j < n && out.nubes.length < maxN; j++) {
      const h = hash(tr.x, tr.y * 7 + j, 13), vida = 34, edad = ((T + (h % vida)) % vida) / vida;
      const lat = ((h >>> 8) & 255) / 255 - 0.5;
      const ax = tr.afuera[0], az = tr.afuera[1];
      out.nubes.push(X + ax * edad * 2.2 + az * lat * (0.4 + edad), Y + 0.25 + edad * 1.6, Z + az * edad * 2.2 - ax * lat * (0.4 + edad), (1.4 + edad * 3.2) * st.humo * Math.sin(Math.min(1, edad * 1.3 + 0.2) * PI), HUMO);
    }
    if (st.humo > 0.3) cerca(X, Z).forEach((c, orden) => {
      const r = reaccionTrampa(tr, T, orden, c.d);
      if (!r || out.actores.has(claveEnemigo(c.n))) return;
      out.actores.set(claveEnemigo(c.n), { pose: poseTrampa(r, t, c.n * 1.1, pose()), yaw: Math.atan2(c.e.X - X, c.e.Z - Z), ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
    });
    return;
  }
  // El techo suelto: la casilla ya es roca; lo que se ve sale por el lado de la boca.
  const bx = X + tr.afuera[0] * 0.9, bz = Z + tr.afuera[1] * 0.9;
  const giro = Math.atan2(tr.afuera[0], tr.afuera[1]);
  if (st.abre < 1 || st.dt < 20) for (const s of [-1, 1]) out.puntales.push(bx + Math.cos(giro) * s * 0.3, Y, bz - Math.sin(giro) * s * 0.3, giro + s * 0.4 * st.abre, -st.abre * 1.3 * s);
  const n = det === "alto" ? 14 : det === "bajo" ? 7 : 4;
  for (let j = 0; j < n && out.trozos.length < maxT; j++) {
    const h = hash(tr.x * 17 + tr.y, j, 19), k = Math.max(0, Math.min(1, (st.dt - CAEN0 - (j % 5) * 0.7) / 4));
    if (st.dt < CAEN0 + (j % 5) * 0.7) continue;
    const ox = ((h & 255) / 255 - 0.5) * 1.1, oz = (((h >>> 8) & 255) / 255 - 0.3) * 1.2;
    out.trozos.push(bx + ox, Y + 1.0 - k * k * (0.92 - (j % 3) * 0.08), bz + oz, j * 2.1, 1.6 + ((h >>> 16) & 7) / 8, PIEDRA[j % 3]);
  }
  if (st.polvo >= 0) for (let j = 0; j < 5 && out.nubes.length < maxN; j++) {
    const a = j * 1.26;
    out.nubes.push(bx + Math.cos(a) * (0.3 + st.polvo * 1.6), Y + 0.3 + st.polvo * 0.5, bz + Math.sin(a) * (0.3 + st.polvo * 1.6), (1 + st.polvo * 1.5) * Math.sin(Math.min(1, st.polvo * 1.2 + 0.1) * PI), hondo ? POLVO_HONDO : POLVO);
  }
  // Los que entraron: el techo les cae cerca y salen corriendo hacia la boca.
  const cuantos = Math.min(3, Math.max(1, tr.n));
  for (let j = 0; j < cuantos; j++) {
    const r = reaccionTrampa(tr, T, j, 0);
    if (!r) continue;
    const clave = CLAVE_GALERIA - j;
    const lat = (j - (cuantos - 1) / 2) * 0.45;
    const sx = bx + Math.cos(giro) * lat - tr.afuera[0] * 0.2, sz = bz - Math.sin(giro) * lat - tr.afuera[1] * 0.2;
    const ida = r.acc === "huye" ? Math.min(2.6, (T - tr.inicio - 3) * 0.12) : 0;
    out.figuras.push({ clave, X: sx, Y, Z: sz, clan });
    const p = poseTrampa(r, t, j, pose());
    out.actores.set(clave, { pose: p, yaw: r.acc === "huye" ? giro : giro + PI, ox: tr.afuera[0] * ida, oz: tr.afuera[1] * ida, golpe: 0, anda: r.acc === "huye", camina: false });
  }
}

// ------------------------------------------------------------------------------------------------ la demo

/** Lo que dura cada caso de la demo (ticks a 1×). */
export const DEMO_CICLO: Record<string, number> = { puerta: 130, barricada: 130, zanja: 100, humo: 120, techo: 80, huida: 110 };
export const DEMO_CASOS = Object.keys(DEMO_CICLO);

/** La escena del caso en el tick q del ciclo: la capa (como la manda el núcleo) y lo del asalto (como el worker). */
export function escenaDemo(caso: string, x: number, y: number, z: number, q: number): { capa: number[]; a3: AsaltoTres; vivas: boolean } {
  const capa: number[] = [];
  const a3: AsaltoTres = { puerta: null, trampas: [], huyen: [] };
  const en = (n: number, ex: number, ey: number, fase: number) => capa.push(T_ENEMIGO, Math.round(ex), Math.round(ey), 2, n === 0 ? 1 : 0, (n << 5) | (fase << 1));
  const af: [number, number] = [0, -1];
  let vivas = false;
  if (caso === "puerta" || caso === "barricada") {
    const barr = caso === "barricada";
    const hp = q < 10 ? 100 : q < 60 ? 60 : 0;
    if (!barr) capa.push(T_PUERTA, x, y, 2, 1, hp);
    else if (hp > 0) capa.push(T_PUERTA, x, y, 3, 1, hp);
    if (q >= 10) a3.puerta = q < 60 ? { x, y, z, afuera: af, barricada: barr, antes: 100, ahora: 60, rota: false, inicio: 10 } : { x, y, z, afuera: af, barricada: barr, antes: 60, ahora: 0, rota: true, inicio: 60 };
    for (let n = 0; n < 6; n++) q < 8 ? en(n, x + (n % 3) - 1, y - 6 - (n >> 1) % 2, 2) : en(n, x + (n % 3) - 1, y - 2 - Math.floor(n / 3), F_CHOCAN);
  } else if (caso === "zanja") {
    capa.push(T_PUERTA, x, y, 2, 1, 100, T_ZANJA, x, y - 3, 2, q >= 40 ? 1 : 0, 0);
    for (let n = 0; n < 6; n++) {
      const fila = n >> 1, col = n & 1;
      en(n, x - 1 + col * 2 - (fila === 1 ? 0.6 : 0), Math.min(y - 4 - fila, y - 11 - fila * 2 + Math.floor(q / 5)), q < 40 ? 0 : F_CHOCAN);
    }
    if (q >= 39) a3.trampas.push({ k: "zanja", x, y: y - 3, z, inicio: 40, recordada: false, n: 6, afuera: af });
  } else if (caso === "humo") {
    capa.push(T_PUERTA, x, y, 2, 1, 100, T_HUMO, x + 1, y, 2, 0, 0);
    for (let n = 0; n < 6; n++) en(n, x - 1 + (n % 3), y - 2 - Math.floor(n / 3), F_CHOCAN);
    a3.trampas.push({ k: "humo", x: x + 1, y, z, inicio: 10, recordada: false, n: 6, afuera: af });
  } else if (caso === "techo") {
    if (q < 20) capa.push(T_TECHO, x, y - 2, 2, 0, 0);
    if (q >= 19) a3.trampas.push({ k: "techo", x, y: y - 1, z, inicio: 20, recordada: false, n: 4, afuera: af });
  } else {
    for (let n = 0; n < 6; n++) q < 20 ? en(n, x - 1 + (n % 3), y - 2 - Math.floor(n / 3), F_CHOCAN) : en(n, x - 1 + (n % 3), y - 9 - Math.floor((q - 20) / 12) + (n >> 1), F_RETIRAN);
    if (q >= 20) a3.huyen.push({ clan: 2, bestia: false, desde: 20, perdieron: true });
    vivas = q >= 22;
  }
  if (caso === "zanja" && q >= 44 && q < 75) vivas = true;
  return { capa, a3, vivas };
}

let demoQ = 0;
function demo(f: FotoModelos, dm: DemoPedida): AsaltoFrame {
  dm.t0 ??= f.ahora;
  const caso = DEMO_CICLO[dm.caso] ? dm.caso : "puerta";
  const T = ((f.ahora - dm.t0) / 1000) * 10, q = T % DEMO_CICLO[caso];
  // Vuelta del ciclo: cada uno a su lugar de partida, sin verlos caminar hacia atrás.
  if (q < demoQ) { seg.clear(); tiradas.length = 0; ultT = -1; }
  demoQ = q;
  const out = vacio();
  const e = escenaDemo(caso, dm.x, dm.y, dm.z, q);
  out.capaDemo = e.capa;
  const t = f.ahora / 1000;
  // Tres de los nuestros detrás de la boca, de espaldas a la cámara de siempre.
  for (let k = 0; k < 3; k++) {
    const gear = k === 0 ? gearArma(MANO_ARMA.lanzaGuerra, 10, 2, 1, false) : k === 1 ? gearArma(MANO_ARMA.hacha, 10, 1, 0, false) : gearArma(MANO_ARMA.maza, 13, 0, 2, false);
    const c: ColonoVista = { id: DEMO_ASALTO_ID + k, person: 5 + k * 19, x: dm.x - 1 + k, y: dm.y + (k === 1 ? 2 : 1.6), z: dm.z, yaw: PI, act: 0, flags: FLAG_DRAFTED, gear, mood: 0, hunger: 0 };
    out.demo.push(c);
    if (dm.quieta) continue;
    const p = { ...GUARDIA };
    if (e.vivas) grito(t, k * 1.7, p);
    else guardia(t, k * 1.7, p);
    out.demoActores.set(c.id, { pose: p, yaw: PI, ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
  }
  ecoTps = 10; ecoPre = `d${Math.floor(T / DEMO_CICLO[caso])}:`;
  if (!dm.quieta) procesar(f, out, e.capa, e.a3, q, true, -dm.z);
  return out;
}

// ------------------------------------------------------------------------------------------------ el modelo

export const asalto: Modelo3D = {
  clave: "asalto",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const af = asaltoDe(f);
    const A = af.arietes;
    for (let k = 0; k + 4 < A.length; k += 5) emitir(I.ariete, A[k], A[k + 1], A[k + 2], A[k + 3]);
    const R = af.trozos, maxT = TROZOS_MAX[f.detalle];
    for (let k = 0, n = 0; k + 5 < R.length && n < maxT; k += 6, n++) emitir(I.trozo, R[k], R[k + 1], R[k + 2], R[k + 3], R[k + 4], R[k + 5]);
    const N = af.nubes, maxN = NUBES_MAX[f.detalle];
    for (let k = 0, n = 0; k + 4 < N.length && n < maxN; k += 5, n++) if (N[k + 3] > 0.01) emitir(I.nube, N[k], N[k + 1], N[k + 2], k * 0.41, [N[k + 3], N[k + 3] * 0.8, N[k + 3]], N[k + 4]);
    const D = af.tiradas;
    for (let k = 0; k + 3 < D.length; k += 4) emitir(I.tirada, D[k], D[k + 1], D[k + 2], D[k + 3]);
  },
};
