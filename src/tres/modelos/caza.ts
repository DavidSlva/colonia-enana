/**
 * Peleas y monstruos, parte 5 ("Caza, fieras chicas y riñas", 2026-12-26): lo que la vista 3D hace en cada cuadro con la
 * caza, las fieras chicas y las riñas. Lee `Snapshot.caza3d` (src/client/caza-vista.ts), pide los tiempos y las poses al
 * director puro (src/tres/caza.ts) y deja:
 *  - para colono.ts, lo que hace cada enano (`actores`: acechar agachado, apuntar, tirar, ir a la presa, arrodillarse y
 *    cargarla; esquivar, recibir o caer de rodillas ante la fiera; encararse, empujar, pegar; separarlos) con lo que
 *    lleva en la mano mientras dura (`Actor.gear`);
 *  - para fauna.ts, el gesto de cada animal (`gestos`: la fiera agachada y su salto, la presa que da un respingo, el
 *    ganado que se aparta, el garrón criado que ladra) y la presa que cayó (`presas`: ya no está en la partida; queda
 *    tendida de lado hasta que la cargan);
 *  - y dibuja él mismo (modelo "caza") la lanza y la piedra en vuelo y el polvo del golpe.
 * No guarda nada de la partida; la cámara no se mueve; no hay pausas. A 1× y 2× se ve entero, a 4× (o con "peleas
 * cortas") solo lo esencial, y en avance rápido nada (lo de hoy).
 *
 * Costo en el celular: nada sin caza3d. Con algo que contar, hasta 3 llamadas de dibujo (lanza, piedra, polvo), solo
 * mientras vuelan o hay polvo; los gestos son de piezas que ya se dibujan (colono y fauna).
 *
 * `?demo=caza&caso=caza|honda|fiera|ganado|rina` (src/client/demos.ts): una escena de ejemplo, solo vista, en
 * `globalThis.__cazaDemo`; `&vel=2|4` la velocidad; `&quieta=1` la misma escena como hoy (para medir).
 */
import type { AnimalVista, ColonoVista, Detalle, Emitir, FotoModelos, Modelo3D } from "./api";
import type { CazaTres, TiroTres, AtaqueTres, RinaTres, AcechoTres } from "../../client/caza-vista";
import { FA_CRIADO, FA_DANGEROUS, FA_STALK, FA_YOUNG, MANO_ARMA, gearArma } from "../../core/protocol";
import { settings } from "../../feel/settings";
import { juego } from "./comun";
import type { Forja } from "./geo";
import { RelojPelea, TPS_BASE, type PoseP } from "../pelea";
import type { Actor } from "./pelea";
import { ecoSi, type Eco } from "../ecos";
import {
  ACECHO_R, FIERA_FIN, CERCA, DEMO_CASOS, ESPANTA_R, LADRA_R, QUIETO, RINA, RINA_CORTA, SEPARA, TOCA, VUELO, CAE_T, VUELVE,
  acechaFiera, atacadoEn, cazadorEn, cortaDe, escala, espantoEn, fieraEn, hash, ladraEn, poseAcecho, poseSepara, presaEn, rinaEn,
  seVe, vueloEn, type ArmaCaza, type CasoDemo,
} from "../caza";

const PI = Math.PI;
/** Manos de art/dwarf.ts `Hand` (no se importa: es `const enum` de otro módulo). */
const H_BARE = 1, H_SPEAR = 4, H_HARPOON_CORD = 8, H_CARRY_PREY = 15;
const SP_CORZUELO = 0, SP_HOZADOR = 1, SP_GARRON = 2, SP_LANUDO = 4;
/** Polvo como mucho por cuadro, según el detalle. */
export const POLVO_MAX: Record<Detalle, number> = { alto: 24, bajo: 12, minimo: 6 };

const lanza = (k: Forja) => {
  k.cil(0.018, 0.018, 1.1, 0x6a4a2a, { rx: PI / 2, lados: k.alto ? 5 : 3 });
  k.cono(0.04, 0.14, 0x9a948a, { rx: PI / 2, z: 0.6, ao: false, lados: k.alto ? 6 : 4 });
};
const piedra = (k: Forja) => k.caja(0.07, 0.06, 0.07, 0x8d8a84, { ao: false, vari: 0.1 });
const polvo = (k: Forja) => k.caja(0.22, 0.14, 0.22, 0xffffff, { ao: false, vari: 0.1 });
const J = juego(53, 64, {
  lanza: [lanza, { sombra: false, max: 8 }],
  piedra: [piedra, { sombra: false, max: 8 }],
  polvo: [polvo, { colorPorInstancia: true, sombra: false, max: 24 }],
});
const I = J.I;

/** El gesto de un animal en este cuadro: corrimiento (casillas), lo que sube, agachado (0..1), de lado y rumbo. */
export interface Gesto { ox: number; oz: number; sube: number; agacha: number; ladea: number; yaw?: number }
export interface CazaFrame {
  /** Lo que hace cada enano (por id de colono; los de la demo, por su id). */
  actores: Map<number, Actor>;
  /** El gesto de cada animal de la partida (por id). */
  gestos: Map<number, Gesto>;
  /** Animales que se dibujan aparte: la presa que cayó (ya no está en la partida) y los de la demo. */
  presas: { a: AnimalVista; g: Gesto | null }[];
  /** Los enanos de la demo. */
  demo: ColonoVista[];
  /** De a 5: X, Y, Z, giro, inclina. */
  lanzas: number[];
  /** De a 3: X, Y, Z. */
  piedras: number[];
  /** De a 4: X, Y, Z, escala. */
  polvo: number[];
  /** Peleas, parte 6: lo que suena en este cuadro (el tiro que entra, el zarpazo de la fiera, el puñetazo de la riña). */
  ecos: Eco[];
}
const vacio = (): CazaFrame => ({ actores: new Map(), gestos: new Map(), presas: [], demo: [], lanzas: [], piedras: [], polvo: [], ecos: [] });
const EMPTY = vacio();
let frame = EMPTY;
let ultFoto: unknown = null, ultAhora = -1;
const reloj = new RelojPelea();

/** Lo que la vista recuerda de cada cosa que cuenta (la foto deja de mandarla antes de que termine de verse). */
type Ev = { k: "tiro"; d: TiroTres; arma: ArmaCaza; yaw: number } | { k: "ataque"; d: AtaqueTres } | { k: "rina"; d: RinaTres; sep: number };
const eventos = new Map<string, Ev>();
/** Cada cazador que apunta: el tick previsto del tiro y su arma (la de antes de cargar la presa). */
const apuntan = new Map<number, { Tc: number; arma: ArmaCaza }>();
let ultT = -1;
/** Peleas, parte 6: prefijo de las claves de los ecos (en la demo, la vuelta del ciclo). */
let ecoPre = "";

interface DemoPedida { x: number; y: number; z: number; caso: string; vel?: number; quieta?: boolean; t0?: number }
const demoDe = (): DemoPedida | null => (globalThis as { __cazaDemo?: DemoPedida }).__cazaDemo ?? null;
/** Ids de los enanos y animales de la demo (lejos de los de la partida y de las otras demos). */
export const DEMO_CAZA_ID = 33000;

/** El cuadro de la caza (se calcula una vez por cuadro, la primera vez que alguien lo pide). */
export function cazaDe(f: FotoModelos): CazaFrame {
  if (f.snap === ultFoto && f.ahora === ultAhora) return frame;
  ultFoto = f.snap;
  ultAhora = f.ahora;
  frame = calcular(f);
  return frame;
}

/** Con qué caza: la honda si la lleva, la lanza o el arpón, o una piedra a mano. */
export function armaDeGear(gear: number): ArmaCaza {
  const m = gear & 63;
  if (m === MANO_ARMA.honda) return "honda";
  if ((m >= H_SPEAR && m <= H_HARPOON_CORD) || m === MANO_ARMA.lanzaGuerra) return "lanza";
  return "piedra";
}

function calcular(f: FotoModelos): CazaFrame {
  const dm = demoDe();
  if (dm) return demo(f, dm);
  const c3 = f.snap.caza3d;
  if (!c3 && !eventos.size) { apuntan.clear(); ultT = -1; return EMPTY; }
  const tps = Math.max(1, f.snap.ticksPerSecond || TPS_BASE);
  const T = reloj.ahora(f.snap.tick, f.snap.paused, tps, f.ahora);
  if (!seVe(tps, !!f.snap.fastForward)) { eventos.clear(); apuntan.clear(); return EMPTY; }
  const out = vacio();
  ecoPre = "";
  procesar(f, out, c3, f.snap.tick, T, tps, cortaDe(tps, settings.get().peleas === "cortas"), f.colonos, f.animales);
  return out;
}

const porId = new Map<number, ColonoVista>();
const animalPorId = new Map<number, AnimalVista>();
const tmpPose = (): PoseP => ({ ...QUIETO });

/** Lo común a la partida y a la demo. `tick` es el de la foto (para el tiro previsto) y `T` el de la vista. */
function procesar(f: FotoModelos, out: CazaFrame, c3: CazaTres | undefined, tick: number, T: number, tps: number, corta: boolean,
  colonos: readonly ColonoVista[], animales: readonly AnimalVista[]): void {
  if (T < ultT - 200) { eventos.clear(); apuntan.clear(); } // otra partida
  ultT = T;
  const k = escala(tps);
  const t = f.ahora / 1000;
  porId.clear();
  for (const c of colonos) porId.set(c.id, c);
  animalPorId.clear();
  for (const a of animales) animalPorId.set(a.id, a);

  // Lo nuevo de la foto.
  if (c3) {
    for (const d of c3.tiros) {
      const key = `t${d.a}:${d.k}:${d.t}`;
      if (eventos.has(key)) continue;
      const c = porId.get(d.a);
      const arma = apuntan.get(d.a)?.arma ?? (c ? armaDeGear(c.gear) : "lanza");
      const yaw = c ? Math.atan2(d.x - c.x, d.y - c.y) + PI : (hash(d.k, d.t, 1) % 628) / 100;
      eventos.set(key, { k: "tiro", d, arma, yaw });
      apuntan.delete(d.a);
    }
    for (const d of c3.ataques) {
      const key = `a${d.k}:${d.t}`;
      if (!eventos.has(key)) eventos.set(key, { k: "ataque", d });
    }
    for (const d of c3.rinas) {
      const key = `r${d.a}:${d.b}:${d.t}`;
      if (eventos.has(key)) continue;
      eventos.set(key, { k: "rina", d, sep: separador(d, colonos) });
    }
    const vistos = new Set<number>();
    for (const ac of c3.acechan) {
      vistos.add(ac.a);
      if (!ac.apunta) { apuntan.delete(ac.a); continue; }
      const Tc = tick + ac.faltan;
      const ya = apuntan.get(ac.a);
      const c = porId.get(ac.a);
      if (!ya) apuntan.set(ac.a, { Tc, arma: c ? armaDeGear(c.gear) : "lanza" });
      else if (Math.abs(ya.Tc - Tc) > 2) ya.Tc = Tc;
    }
    for (const a of apuntan.keys()) if (!vistos.has(a)) apuntan.delete(a);
  }

  const ocupados = new Set<number>();
  // ------------------------------------------------------------------------- los tiros
  for (const [key, ev] of eventos) {
    if (ev.k !== "tiro") continue;
    const d = ev.d;
    const cae = d.res === "cae";
    if (T > d.t + (VUELO + CAE_T + VUELVE + 4) * k) { eventos.delete(key); continue; }
    const pr = presaEn(T, d.t, cae, tps, corta);
    const px = d.x + 0.5, pz = d.y + 0.5, pY = -d.z;
    if (d.res !== "falla") ecoSi(out.ecos, T, d.t + VUELO * k, tps, { clave: `${ecoPre}${key}`, son: "golpe", arma: ev.arma === "lanza" ? "lanza" : "honda", X: px, Y: pY, Z: pz, f: 0.6 });
    if (cae) {
      if (pr.ve) out.presas.push({ a: { id: DEMO_CAZA_ID + 500 + d.k, sp: d.sp, x: d.x, y: d.y, z: d.z, yaw: ev.yaw, flags: d.joven ? FA_YOUNG : 0 }, g: { ox: 0, oz: 0, sube: pr.respingo * 0.08, agacha: 0, ladea: pr.ladea * (PI / 2) * (hash(d.k, d.t, 3) & 1 ? 1 : -1) } });
      if (pr.ladea > 0 && pr.ladea < 1) out.polvo.push(px, pY + 0.08, pz, 0.6 + pr.ladea);
    } else if (pr.respingo > 0) {
      const g = gesto(out, d.k);
      g.sube += pr.respingo * (d.res === "herida" ? 0.06 : 0.16);
      g.agacha = Math.max(g.agacha, d.res === "herida" ? pr.respingo * 0.5 : 0);
    }
    const c = porId.get(d.a);
    if (!c) continue;
    const pose = tmpPose();
    const r = cazadorEn(T, d.t, ev.arma, cae, tps, corta, t, d.a * 1.3, pose);
    // Lo tirado en vuelo: de la mano del cazador a la presa (o más allá si falló).
    tiro(out, c, ev.arma, vueloEn(T, d.t, tps), px, pY, pz, d.res === "falla", d.k);
    if (r.fase === "fin") continue;
    ocupados.add(d.a);
    const dx = px - (c.x + 0.5), dz = pz - (c.y + 0.5);
    const dist = Math.hypot(dx, dz) || 1;
    const hacia = Math.atan2(dx, dz);
    const llegar = Math.max(0, dist - 0.7) / dist;
    // Su gear: la presa al hombro solo cuando la cargó; la lanza tirada, a mano vacía.
    let gear: number | undefined;
    if ((c.gear & 63) === H_CARRY_PREY ? r.sinPresa : r.sinArma) gear = r.sinArma ? H_BARE : ev.arma === "honda" ? gearArma(MANO_ARMA.honda, 0, 0, 0, false) : H_SPEAR;
    if (r.anda) {
      out.actores.set(d.a, { pose, yaw: r.fase === "va" ? hacia : hacia + PI, ox: dx * llegar * r.w, oz: dz * llegar * r.w, golpe: 0, anda: true, camina: true, gear });
      continue;
    }
    out.actores.set(d.a, { pose, yaw: hacia, ox: dx * llegar * r.w, oz: dz * llegar * r.w, golpe: 0, anda: false, camina: false, gear });
  }
  // ------------------------------------------------------------------------- los que acechan y apuntan
  if (c3)
    for (const ac of c3.acechan) {
      if (ocupados.has(ac.a)) continue;
      const c = porId.get(ac.a);
      if (!c) continue;
      const dx = ac.x + 0.5 - (c.x + 0.5), dz = ac.y + 0.5 - (c.y + 0.5);
      if (c.z !== ac.z || Math.max(Math.abs(dx), Math.abs(dz)) > ACECHO_R) continue;
      const pose = tmpPose();
      if (!ac.apunta) {
        // Va hacia ella agachado, con su paso.
        if (corta) continue;
        poseAcecho(false, armaDeGear(c.gear), t, ac.a, pose);
        out.actores.set(ac.a, { pose, yaw: c.yaw, ox: 0, oz: 0, golpe: 0, anda: c.act === 1, camina: false });
        continue;
      }
      const ap = apuntan.get(ac.a);
      const arma = ap?.arma ?? armaDeGear(c.gear);
      cazadorEn(T, ap ? ap.Tc : T + 99, arma, false, tps, corta, t, ac.a * 1.3, pose);
      out.actores.set(ac.a, { pose, yaw: Math.atan2(dx, dz), ox: 0, oz: 0, golpe: 0, anda: false, camina: false });
      ocupados.add(ac.a);
    }
  // ------------------------------------------------------------------------- las fieras
  for (const [key, ev] of eventos) {
    if (ev.k !== "ataque") continue;
    const d = ev.d;
    if (T > d.t + (FIERA_FIN + 2) * k) { eventos.delete(key); continue; }
    const c = porId.get(d.a);
    const an = animalPorId.get(d.k);
    const ax = an ? an.x : d.x, ay = an ? an.y : d.y;
    if (!c) continue;
    const dx = c.x - ax, dz = c.y - ay;
    const dist = Math.hypot(dx, dz) || 1;
    const fe = fieraEn(T, d.t, tps);
    if (d.res !== "esquiva") ecoSi(out.ecos, T, d.t + TOCA * k, tps, { clave: `${ecoPre}${key}`, son: "golpe", arma: "garra", X: c.x + 0.5, Y: -c.z, Z: c.y + 0.5, f: d.res === "grave" ? 0.8 : 0.55, vibra: d.res === "grave" ? "golpe" : undefined });
    if (an) {
      const g = gesto(out, d.k);
      const ir = Math.max(0, dist - 0.45) / dist;
      g.ox = dx * ir * fe.avance; g.oz = dz * ir * fe.avance; g.sube = Math.max(g.sube, fe.sube); g.agacha = Math.max(g.agacha, fe.agacha);
      g.yaw = Math.atan2(dx, dz);
    }
    const dT = (T - d.t) / k;
    if (dT >= TOCA && dT < TOCA + 3) out.polvo.push(c.x + 0.5 - dx / dist * 0.3, -c.z + 0.1, c.y + 0.5 - dz / dist * 0.3, 0.5 + (dT - TOCA) * 0.25);
    if (ocupados.has(d.a)) continue;
    const pose = tmpPose();
    const r = atacadoEn(T, d.t, d.res, tps, pose);
    if (!r) continue;
    ocupados.add(d.a);
    const hacia = Math.atan2(-dx, -dz);
    out.actores.set(d.a, { pose, yaw: c.yaw + angulo(hacia - c.yaw) * r.w, ox: 0, oz: 0, golpe: dT >= TOCA && dT < TOCA + 2 && d.res !== "esquiva" ? 1 - (dT - TOCA) / 2 : 0, anda: false, camina: false });
  }
  // La fiera que acecha pegada a alguien: agachada, gruñendo. El ganado que la ve se espanta; el garrón criado ladra.
  let hayAmenaza = false;
  for (const a of animales) if (a.flags & (FA_STALK | FA_DANGEROUS) && !(a.flags & FA_CRIADO)) { hayAmenaza = true; break; }
  if (hayAmenaza)
    for (const a of animales) {
      if (a.flags & FA_CRIADO) {
        let mejor = 1e9, fx = 0, fy = 0;
        for (const b of animales) {
          if (b.z !== a.z || b.flags & FA_CRIADO || !(b.flags & (FA_STALK | FA_DANGEROUS))) continue;
          const dd = Math.hypot(b.x - a.x, b.y - a.y);
          if (dd < mejor) (mejor = dd), (fx = b.x), (fy = b.y);
        }
        const R = a.sp === SP_GARRON ? LADRA_R : ESPANTA_R;
        if (mejor > R) continue;
        const g = gesto(out, a.id);
        const vx = (fx - a.x) / (mejor || 1), vy = (fy - a.y) / (mejor || 1);
        if (a.sp === SP_GARRON) {
          const l = ladraEn(t, a.id);
          g.yaw = Math.atan2(vx, vy); g.ox += vx * l; g.oz += vy * l; g.sube += l * 0.4;
        } else {
          const e = espantoEn(mejor, t, a.id);
          g.yaw = Math.atan2(-vx, -vy); g.ox -= vx * e.aparta; g.oz -= vy * e.aparta; g.sube += e.salto;
        }
        continue;
      }
      if (!(a.flags & FA_STALK) || out.gestos.get(a.id)?.ox) continue;
      for (const c of colonos) {
        if (c.z !== a.z || Math.max(Math.abs(c.x - a.x), Math.abs(c.y - a.y)) > 2) continue;
        const g = gesto(out, a.id);
        g.agacha = Math.max(g.agacha, acechaFiera(t, a.id));
        g.yaw = Math.atan2(c.x - a.x, c.y - a.y);
        break;
      }
    }
  // ------------------------------------------------------------------------- las riñas
  for (const [key, ev] of eventos) {
    if (ev.k !== "rina") continue;
    const d = ev.d;
    const R = corta ? RINA_CORTA : RINA;
    if (T > d.t + (R.fin + 1) * k) { eventos.delete(key); continue; }
    const ca = porId.get(d.a), cb = porId.get(d.b);
    if (!ca || !cb || ca.z !== cb.z || ocupados.has(d.a) || ocupados.has(d.b)) continue;
    const dx = cb.x - ca.x, dz = cb.y - ca.y;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > 3) continue;
    const ux = dx / dist, uz = dz / dist;
    const yawA = Math.atan2(ux, uz), yawB = yawA + PI;
    const pa = tmpPose(), pb = tmpPose();
    const ra = rinaEn(T, d.t, d.res, tps, corta, 0, t, d.a, pa);
    ecoSi(out.ecos, T, d.t + R.golpe * k, tps, { clave: `${ecoPre}${key}`, son: "golpe", arma: "punos", X: (ca.x + cb.x) / 2 + 0.5, Y: -ca.z, Z: (ca.y + cb.y) / 2 + 0.5, f: d.res === "leve" ? 0.5 : 0.75, vibra: d.res === "muerte" ? "golpe" : undefined });
    rinaEn(T, d.t, d.res, tps, corta, 1, t, d.b, pb);
    if (ra.fin) continue;
    const junta = Math.max(0, dist - CERCA) / 2 * ra.junta, aparta = SEPARA * ra.aparta;
    out.actores.set(d.a, { pose: pa, yaw: yawA, ox: ux * (junta - aparta), oz: uz * (junta - aparta), golpe: 0, anda: false, camina: false });
    out.actores.set(d.b, { pose: pb, yaw: yawB, ox: -ux * (junta - aparta), oz: -uz * (junta - aparta), golpe: golpeRina(T, d, tps, corta), anda: false, camina: false });
    ocupados.add(d.a); ocupados.add(d.b);
    const cs = ev.sep >= 0 ? porId.get(ev.sep) : undefined;
    if (cs && ra.separa >= 0 && !ocupados.has(ev.sep)) {
      // Llega entre los dos (al costado de la línea que los une) y abre los brazos.
      const mx = (ca.x + cb.x) / 2 - uz * 0.45 * Math.sign(cs.x - ca.x || 1), mz = (ca.y + cb.y) / 2 + ux * 0.45 * Math.sign(cs.x - ca.x || 1);
      const ox = (mx - cs.x) * ra.separa, oz = (mz - cs.y) * ra.separa;
      const ps = tmpPose();
      if (ra.separa < 1) {
        const ida = T < d.t + RINA.llega * k;
        out.actores.set(ev.sep, { pose: ps, yaw: Math.atan2(mx - cs.x, mz - cs.y) + (ida ? 0 : PI), ox, oz, golpe: 0, anda: true, camina: true });
      } else out.actores.set(ev.sep, { pose: poseSepara(1, t, ev.sep, ps), yaw: Math.atan2(-uz, ux) + (Math.sign(cs.x - ca.x || 1) > 0 ? PI : 0), ox, oz, golpe: 0, anda: false, camina: false });
      ocupados.add(ev.sep);
    }
  }
}

/** El destello de quien recibe el golpe de verdad de la riña. */
function golpeRina(T: number, d: RinaTres, tps: number, corta: boolean): number {
  const toca = d.t + (corta ? RINA_CORTA.golpe : RINA.golpe) * escala(tps);
  const q = (T - toca) / (0.16 * tps);
  return q >= 0 && q < 1 ? 1 - q : 0;
}
/** Quien los separa: el más cercano despierto, no metido, a 5 casillas o menos (−1 si nadie). */
function separador(d: RinaTres, colonos: readonly ColonoVista[]): number {
  const a = colonos.find((c) => c.id === d.a);
  if (!a) return -1;
  let mejor = 5.01, id = -1;
  for (const c of colonos) {
    if (c.id === d.a || c.id === d.b || c.z !== a.z || c.act === 4 || c.act === 5) continue;
    const dd = Math.hypot(c.x - a.x, c.y - a.y);
    if (dd < mejor) (mejor = dd), (id = c.id);
  }
  return id;
}
const angulo = (x: number): number => Math.atan2(Math.sin(x), Math.cos(x));
function gesto(out: CazaFrame, id: number): Gesto {
  let g = out.gestos.get(id);
  if (!g) out.gestos.set(id, (g = { ox: 0, oz: 0, sube: 0, agacha: 0, ladea: 0 }));
  return g;
}
/** Lo tirado en vuelo (q 0..1; fuera de rango no se dibuja): sale de la mano y cae en la presa con un arco. */
function tiro(out: CazaFrame, c: ColonoVista, arma: ArmaCaza, q: number, px: number, pY: number, pz: number, falla: boolean, k: number): void {
  if (q < 0) return;
  const x0 = c.x + 0.5, y0 = -c.z + 1.05, z0 = c.y + 0.5;
  let x1 = px, z1 = pz;
  if (falla) {
    // Pasa de largo, a un costado.
    const s = hash(k, 7, 7) & 1 ? 1 : -1;
    x1 = px + (px - x0) * 0.5 + (pz - z0) * 0.25 * s; z1 = pz + (pz - z0) * 0.5 - (px - x0) * 0.25 * s;
  }
  const y1 = pY + (falla ? 0.05 : 0.3);
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const arco = Math.min(0.9, 0.15 + dist * 0.12);
  const X = x0 + (x1 - x0) * q, Z = z0 + (z1 - z0) * q, Y = y0 + (y1 - y0) * q + Math.sin(q * PI) * arco;
  // La lanza apunta por donde va: sube al salir y baja la punta al caer (inclina + = la punta abajo).
  if (arma === "lanza") out.lanzas.push(X, Y, Z, Math.atan2(x1 - x0, z1 - z0), -Math.atan2(y1 - y0 + arco * PI * Math.cos(q * PI), dist || 1));
  else out.piedras.push(X, Y, Z);
}

// ------------------------------------------------------------------------------------------------ la demo

/** La escena del caso en el tick q del ciclo: los enanos, los animales y lo que mandaría el worker. */
export function escenaDemo(caso: CasoDemo, x: number, y: number, z: number, q: number): { colonos: ColonoVista[]; animales: AnimalVista[]; c3: CazaTres } {
  const colonos: ColonoVista[] = [], animales: AnimalVista[] = [];
  const c3: CazaTres = { acechan: [], tiros: [], ataques: [], rinas: [] };
  const id = DEMO_CAZA_ID;
  const enano = (n: number, ex: number, ey: number, yaw: number, gear: number, act = 0) =>
    colonos.push({ id: id + n, person: 7 + n * 23, x: ex, y: ey, z, yaw, act, flags: 0, gear, mood: 0, hunger: 0 });
  const bicho = (n: number, sp: number, ex: number, ey: number, yaw: number, flags: number) => animales.push({ id: id + 100 + n, sp, x: ex, y: ey, z, yaw, flags });
  if (caso === "caza" || caso === "honda") {
    const honda = caso === "honda";
    const gear = honda ? gearArma(MANO_ARMA.honda, 0, 0, 0, false) : H_SPEAR;
    const TIRO = 40;
    const hy = q < 15 ? y - 6 + (q / 15) * 4 : y - 2;
    const px = x + 1, py = y + 1;
    const res = honda ? "herida" : "cae";
    const carga = !honda && q >= TIRO;
    enano(0, x, hy, 0, carga ? H_CARRY_PREY : gear, q < 15 ? 1 : 2);
    const sp = honda ? SP_HOZADOR : SP_CORZUELO;
    if (q < TIRO || honda) {
      // La herida huye (eso lo hace la partida: aquí, la demo la corre).
      const huye = honda && q > TIRO + 4 ? Math.min(6, (q - TIRO - 4) * 0.25) : 0;
      bicho(0, sp, px + huye * 0.6, py + huye, honda && q > TIRO + 4 ? 0.5 : PI * 0.8, 0);
    }
    if (q < TIRO) c3.acechan.push({ a: id, k: id + 100, apunta: q >= 15, faltan: q >= 15 ? TIRO - Math.floor(q) : -1, x: px, y: py, z } satisfies AcechoTres);
    if (q >= TIRO) c3.tiros.push({ a: id, k: id + 100, sp, joven: false, t: TIRO, res, x: px, y: py, z, lleva: !honda });
  } else if (caso === "fiera") {
    enano(0, x, y, PI * 0.25, H_SPEAR, 2);
    const cerca = q < 12 ? 1 - q / 12 : 0;
    bicho(0, SP_GARRON, x + 1 + cerca * 2, y - 1 - cerca * 2, -PI * 0.75, FA_DANGEROUS | FA_STALK);
    if (q >= 20) c3.ataques.push({ k: id + 100, sp: SP_GARRON, a: id, t: 20, res: "leve", x: x + 1, y: y - 1, z });
    if (q >= 46) c3.ataques.push({ k: id + 100, sp: SP_GARRON, a: id, t: 46, res: "esquiva", x: x + 1, y: y - 1, z });
  } else if (caso === "ganado") {
    bicho(0, SP_LANUDO, x - 1, y, 0.3, FA_CRIADO);
    bicho(1, SP_LANUDO, x, y + 1, -0.4, FA_CRIADO);
    bicho(2, SP_GARRON, x + 1, y + 1, 0, FA_CRIADO);
    const v = Math.sin((q / DEMO_CASOS.ganado) * PI);
    bicho(3, SP_GARRON, x + 6 - v * 4, y - 4 + v * 3, -PI * 0.7, FA_DANGEROUS | FA_STALK);
    enano(0, x - 2, y + 2, PI, H_BARE, 0);
  } else {
    enano(0, x, y, PI / 2, H_BARE, 0);
    enano(1, x + 1.3, y, -PI / 2, H_BARE, 0);
    enano(2, x - 2, y + 2.5, PI, H_BARE, 0);
    if (q >= 10) c3.rinas.push({ a: id, b: id + 1, t: 10, res: "grave", furia: false });
  }
  return { colonos, animales, c3 };
}

let demoQ = 0;
function demo(f: FotoModelos, dm: DemoPedida): CazaFrame {
  dm.t0 ??= f.ahora;
  const caso: CasoDemo = dm.caso in DEMO_CASOS ? (dm.caso as CasoDemo) : "caza";
  const vel = Math.max(1, Math.min(4, dm.vel ?? 1));
  const tps = TPS_BASE * vel;
  const ciclo = DEMO_CASOS[caso] * vel;
  const T = ((f.ahora - dm.t0) / 1000) * tps, q = T % ciclo;
  if (q < demoQ) { eventos.clear(); apuntan.clear(); ultT = -1; }
  demoQ = q;
  ecoPre = `d${Math.floor(T / ciclo)}:`;
  // La escena se arma en ticks a 1× (lo que dura cada cosa a vel 1) y el director la estira con la velocidad.
  const e = escenaDemo(caso, dm.x, dm.y, dm.z, q / vel);
  const c3 = escalarDemo(e.c3, vel);
  const out = vacio();
  out.demo = e.colonos;
  if (dm.quieta) {
    for (const a of e.animales) out.presas.push({ a, g: null });
    return out;
  }
  procesar(f, out, c3, q, q, tps, cortaDe(tps, settings.get().peleas === "cortas"), e.colonos, e.animales);
  // Los animales de la demo se dibujan aparte, con su gesto (fauna.ts los toma de `presas`).
  for (const a of e.animales) out.presas.push({ a, g: out.gestos.get(a.id) ?? null });
  return out;
}
/** Los ticks de lo que manda la demo, a la velocidad pedida. */
function escalarDemo(c3: CazaTres, vel: number): CazaTres {
  if (vel === 1) return c3;
  return {
    acechan: c3.acechan.map((a) => ({ ...a, faltan: a.faltan < 0 ? -1 : a.faltan * vel })),
    tiros: c3.tiros.map((x) => ({ ...x, t: x.t * vel })),
    ataques: c3.ataques.map((x) => ({ ...x, t: x.t * vel })),
    rinas: c3.rinas.map((x) => ({ ...x, t: x.t * vel })),
  };
}

// ------------------------------------------------------------------------------------------------ el modelo

export const caza: Modelo3D = {
  clave: "caza",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    const cf = cazaDe(f);
    const L = cf.lanzas;
    for (let j = 0; j + 4 < L.length; j += 5) emitir(I.lanza, L[j], L[j + 1], L[j + 2], L[j + 3], 1, undefined, undefined, L[j + 4]);
    const P = cf.piedras;
    for (let j = 0; j + 2 < P.length; j += 3) emitir(I.piedra, P[j], P[j + 1], P[j + 2], f.ahora * 0.01);
    const D = cf.polvo, max = POLVO_MAX[f.detalle];
    for (let j = 0, n = 0; j + 3 < D.length && n < max; j += 4, n++) emitir(I.polvo, D[j], D[j + 1], D[j + 2], j * 0.7, [D[j + 3], D[j + 3] * 0.6, D[j + 3]], 0xb8a888);
  },
};
