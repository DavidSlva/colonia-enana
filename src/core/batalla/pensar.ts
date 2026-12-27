/**
 * La guerra, parte 3: "El enemigo piensa" (decisión en `docs/decisiones.md`; diseño "La guerra", sección "El enemigo
 * piensa" y anexo técnico §4). Puro, como el motor: no sabe de la Sim.
 *
 *  - LO QUE SABEN (`Creencia`): las bocas que vieron (dónde, cerrada o abierta, qué tan floja se veía, cuántos de los
 *    nuestros había al lado, cuántos de los suyos cayeron ahí y si les saltó una trampa), qué lados de la colonia
 *    miraron y cuándo, a cuántos de los nuestros vieron a la vez, y lo que saben de nuestras costumbres (cerramos la
 *    boca, salimos al paso). Solo entra lo que alguien de ellos vio (`ver`: con la vista libre, a 12 casillas de día y a
 *    6 de noche) o lo que el pueblo recuerda de otra guerra (`batalla/memoria.ts`).
 *  - EL JEFE (`decidir`): puntúa sus planes con números enteros SOLO con la creencia (no recibe el estado real: prueba
 *    P4), vuelve a pensar cada `PENSAR_DIF.reaccion` ticks (o tras un golpe grave) y el plan de ahora vale un poco más (inercia). Los planes de cada
 *    modo están en `PENSAR_DIF` (Calmo: mirar, ir todos juntos e irse; cambia la calidad, no la fuerza).
 *  - EN LA BATALLA DEL CAMPO (`planCampo`, `escuadrasEllos`): todos juntos en fila cerrada, o una escuadra que sujeta de
 *    frente y las demás que rodean sueltas por el costado, se juntan y entran a la vez; y se retiran a las tiendas en
 *    orden si la cuenta no les da. Todo queda en la `Batalla` (se guarda con ella).
 *  - LO QUE SE DICE: un grito al cambiar de plan (solo si es verdad: `verdad` lo vuelve a evaluar) y, al irse, lo que
 *    hicieron y por qué, y lo que no sabían (`explicar`).
 *
 * Sin azar: los empates se resuelven por el orden de los planes. Determinista y sin cachés: guardar y seguir es igual a
 * no guardar.
 */
import { BAJO_TX } from "../../content/bajo-tierra";
import type { GameMap } from "../map";
import type { DificultadId } from "../../content/dificultad";
import { JEFES, JEFES_TX, Modo, PENSAR, PENSAR_DIF, PENSAR_TX, PlanE } from "../../content/batalla";
import { pesoPlan } from "./jefes";
import { Rng } from "../rng";
import { asegurar, local, Est, type Batalla } from "./motor";
import { cercaPisable } from "./escuadras";

const R = PENSAR;

/** Una boca que vieron. `cer` 1 cerrada; `hp`/`max` el aguante que se veía (−1 si no se sabe). */
export interface EntradaVista {
  p: number;
  t: number;
  cer: number;
  hp: number;
  max: number;
  /** De los nuestros vistos al lado la última vez; de los suyos caídos ahí; trampas que les saltaron ahí. */
  def: number;
  caen: number;
  trampa: number;
  /** Parte 4: la vieron tapiada (la escalera rodeada de muros; solo se pone si es así). */
  tap?: 1;
  /** Parte 6: probaron quemarla y es de piedra (no prende; solo se pone si es así). */
  pd?: 1;
}

/** Lo que sabe una hueste (enteros: se guarda en el bloque "defensa" con el grupo). */
export interface Creencia {
  /** Casilla de la boca que buscaban (el centro de la colonia para ellos). */
  c: number;
  ent: EntradaVista[];
  /** Por lado (8, alrededor de `c`): tick de la última mirada (−1 nunca). Distingue "no hay nada" de "no miré". */
  mir: number[];
  /** Cuántos de los nuestros vieron a la vez (lo último que saben) y cuándo. */
  nos: number;
  nosT: number;
  /** Costumbres nuestras que conocen, 0..100: [cerramos la boca, salimos al paso]. */
  hab: [number, number];
  /** Exploradores que se vieron vistos y escaparon sin mirar (huecos). */
  hue: number;
  /** Parte 4 (Desquiciado): huertos de afuera que vieron (casillas), los primeros `PENSAR.quemaMax`. Solo si vieron alguno. */
  q?: number[];
}

/** El carácter del jefe (0..100), de la semilla y su pueblo: no sube por vencer a nadie (no son jefes que asciendan). */
export interface Jefe {
  audacia: number;
  paciencia: number;
  astucia: number;
  cuidado: number;
  orgullo: number;
  /**
   * Parte 7 (jefes con carácter): el carácter (`Caracter`) y lo que le falló contra nosotros (por plan). Sin ellos (una
   * hueste de antes de la parte 7) decide como en la parte 3.
   */
  car?: number;
  f?: readonly number[];
}

/** Lo que el jefe sabe de los suyos (lo propio sí lo sabe). */
export interface Propias {
  n: number;
  n0: number;
  comidaH: number;
  /** ¿Pueden romper lo nuestro? (en Calmo no). */
  rompe: boolean;
  /** ¿Les cerramos la boca? (para cercar). */
  cerrado: boolean;
  /** Parte 4: ¿saben cavar y tienen con qué (no en Calmo ni en Clásico), y las bocas donde ya probaron y no se pudo? */
  cava?: boolean;
  noCava?: number[];
  /** Parte 4: ¿pueden quemar hoy? (Desquiciado, una vez por día). */
  quema?: boolean;
  /** Parte 6 (Desquiciado): ¿pueden prenderle fuego a una puerta cerrada hoy? (no hay fuego en esa puerta ya). */
  quemaPuerta?: boolean;
}

export interface Decision {
  t: number;
  plan: PlanE;
  /** La boca del plan (−1 ninguna). */
  obj: number;
  /** Dos razones con su puntaje real (clave de `PENSAR_TX.razon` y sus números, y el puntaje del plan). */
  r: Razon[];
  v: number;
  /** El plan que quedó segundo y su puntaje. */
  alt: number;
  altV: number;
}
/** Una razón: [clave, número, número] (los números para el texto). */
export type Razon = [string, number, number];

export function jefeDe(seed: number, clave: string): Jefe {
  const r = new Rng(seed, `jefe:${clave}`);
  return { audacia: r.int(101), paciencia: r.int(101), astucia: r.int(101), cuidado: r.int(101), orgullo: r.int(101) };
}

export function creenciaNueva(c: number): Creencia {
  return { c, ent: [], mir: new Array<number>(8).fill(-1), nos: 0, nosT: -1, hab: [0, 0], hue: 0 };
}

/** Lado (0 N … 7 NO) de `p` mirado desde `c` (en el plano). −1 si es la misma columna. */
export function lado(m: GameMap, c: number, p: number): number {
  const dx = m.xOf(p) - m.xOf(c), dy = m.yOf(p) - m.yOf(c);
  if (!dx && !dy) return -1;
  // Ocho sectores de 45°, el 0 centrado en el norte (y hacia arriba es −y), en el sentido del reloj.
  const a = Math.atan2(dx, -dy); // 0 norte, π/2 este
  return ((Math.round((a * 4) / Math.PI) % 8) + 8) % 8;
}

/** ¿La línea entre dos casillas del mismo nivel cruza solo lo caminable? (la vista de ellos: la roca tapa). */
export function vistaLibreMapa(m: GameMap, a: number, c: number): boolean {
  const z = m.zOf(a);
  if (m.zOf(c) !== z) return false;
  const xa = m.xOf(a), ya = m.yOf(a), xc = m.xOf(c), yc = m.yOf(c);
  const dx = xc - xa, dy = yc - ya, n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let k = 1; k < n; k++) {
    const p = m.idx(xa + Math.round((dx * k) / n), ya + Math.round((dy * k) / n), z);
    if (!m.walkable(p)) return false;
  }
  return true;
}

const cheb = (m: GameMap, a: number, c: number) => Math.max(Math.abs(m.xOf(a) - m.xOf(c)), Math.abs(m.yOf(a) - m.yOf(c)));

/** Lo que hay de verdad cerca de un ojo (lo pone quien llama; `ver` deja pasar a la creencia solo lo que se ve). */
export interface Mundo {
  /** Las bocas (casilla de la superficie), cerrada y aguante; `tap` 1 si la escalera está rodeada de muros. */
  bocas: { p: number; cer: number; hp: number; max: number; tap?: 1 }[];
  /** Parte 4 (solo Desquiciado): huertos de la superficie cerca de los ojos (lo que puede arder afuera). */
  arden?: number[];
  /** Posiciones de los nuestros a la vista posible (vivos, en la superficie). */
  nuestros: number[];
}

/**
 * Un ojo mira (un explorador, el campamento, la cabeza de la columna): entra en la creencia lo que está a `r` casillas
 * con la vista libre. Devuelve cuántos de los nuestros vio. El lado del ojo queda mirado.
 */
export function ver(cr: Creencia, m: GameMap, ojo: number, r: number, w: Mundo, tick: number): number {
  const s = lado(m, cr.c, ojo);
  if (s >= 0 && cheb(m, cr.c, ojo) >= 4) cr.mir[s] = tick;
  for (const b of w.bocas) {
    if (cheb(m, ojo, b.p) > r || !vistaLibreMapa(m, ojo, b.p)) continue;
    let def = 0;
    for (const q of w.nuestros) if (cheb(m, q, b.p) <= 3) def++;
    const e = cr.ent.find((x) => x.p === b.p);
    if (e) Object.assign(e, { t: tick, cer: b.cer, hp: b.hp, max: b.max, def });
    else cr.ent.push({ p: b.p, t: tick, cer: b.cer, hp: b.hp, max: b.max, def, caen: 0, trampa: 0 });
    const en = e ?? cr.ent[cr.ent.length - 1];
    if (b.tap) en.tap = 1;
    else delete en.tap;
    // La boca tiene su lado mirado aunque el ojo esté en otro (se ve desde lejos).
    const sb = lado(m, cr.c, b.p);
    if (sb >= 0) cr.mir[sb] = tick;
  }
  // Parte 4: los huertos que ven (para quemar), los primeros que vieron.
  if (w.arden) for (const q of w.arden) {
    if ((cr.q?.length ?? 0) >= R.quemaMax) break;
    if (cr.q?.includes(q) || cheb(m, ojo, q) > r || !vistaLibreMapa(m, ojo, q)) continue;
    (cr.q ??= []).push(q);
  }
  let n = 0;
  for (const q of w.nuestros) if (cheb(m, ojo, q) <= r && vistaLibreMapa(m, ojo, q)) n++;
  return n;
}

/** Al terminar una pasada de ojos: lo último que saben de cuántos somos (lo más alto que vieron, o lo nuevo si pasaron dos días). */
export function contar(cr: Creencia, vistos: number, tick: number, dia: number): void {
  if (vistos >= cr.nos || cr.nosT < 0 || tick - cr.nosT > 2 * dia) {
    if (vistos > 0 || cr.nosT < 0) {
      cr.nos = Math.max(vistos, cr.nosT < 0 ? vistos : 0);
      cr.nosT = tick;
    }
  }
}

/**
 * Dónde está el explorador `j` en la hora `hora` desde que salió (casilla de la superficie, o −1): dan la vuelta a la
 * boca en dos anillos, un punto cada `explHoras`, cada uno empezando por otro lado. Pura (sale del mapa de hoy).
 */
export function puntoExplorador(m: GameMap, c: number, j: number, hora: number): number {
  const paso = Math.floor(hora / R.explHoras) + j * 3;
  const k = paso % 8, anillo = R.anillos[Math.floor(paso / 8) % R.anillos.length];
  const ang = (k * Math.PI) / 4;
  const x = m.xOf(c) + Math.round(Math.sin(ang) * anillo), y = m.yOf(c) - Math.round(Math.cos(ang) * anillo);
  for (let rr = 0; rr <= 3; rr++)
    for (let dy = -rr; dy <= rr; dy++)
      for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const xx = Math.min(m.w - 1, Math.max(0, x + dx)), yy = Math.min(m.h - 1, Math.max(0, y + dy));
        const p = m.idx(xx, yy, 0);
        if (m.walkable(p)) return p;
      }
  return -1;
}

// ------------------------------------------------------------------ el jefe decide (solo con lo que sabe)

interface Cand {
  plan: PlanE;
  obj: number;
  v: number;
  r: Razon[];
}

/**
 * El plan del jefe. NO recibe el estado real: la creencia, los suyos, su carácter, el modo y el plan de ahora. Los
 * empates se resuelven por el orden (mirar, cada boca en el orden en que la vieron, cercar, irse).
 */
export function decidir(cr: Creencia, pr: Propias, j: Jefe, dif: DificultadId, actual: { plan: number; obj: number }, tick: number): Decision {
  const permite = (p: PlanE) => PENSAR_DIF[dif].planes.includes(p);
  const cands: Cand[] = [];
  const sinMirar = cr.mir.filter((t) => t < 0).length;
  // Lo que no miraron les deja un margen: creen que somos algo más de lo que vieron.
  const nosEff = Math.ceil((Math.max(1, cr.nos) * (100 + 6 * sinMirar + 10 * cr.hue)) / 100);
  const ventaja = Math.floor((pr.n * 100) / nosEff);
  const bajasPct = pr.n0 > 0 ? Math.floor(((pr.n0 - pr.n) * 100) / pr.n0) : 0;
  if (permite(PlanE.Tantear) && sinMirar > 0 && pr.n >= 3 && pr.comidaH >= 24) {
    const v = 10 + sinMirar * 7 + Math.floor(j.astucia / 4) - (cr.ent.some((e) => e.cer === 0) ? 25 : 0);
    cands.push({ plan: PlanE.Tantear, obj: -1, v, r: [["sinMirar", sinMirar, 0], ["comida", pr.comidaH, 0]] });
  }
  for (const e of cr.ent) {
    const peligro = e.caen * R.caenPeso + e.trampa * R.trampaPeso;
    const r: Razon[] = [];
    if (e.caen) r.push(["caen", e.p, e.caen]);
    if (e.trampa) r.push(["trampa", e.p, 0]);
    if (e.cer === 0) {
      if (!permite(PlanE.Masa)) continue;
      const v = 55 + Math.max(-30, Math.min(30, Math.floor((ventaja - 100) / 3))) - peligro - 2 * e.def + Math.floor(j.audacia / 5);
      cands.push({ plan: PlanE.Masa, obj: e.p, v, r: [["abierta", e.p, 0], ventaja >= 100 ? ["muchos", cr.nos, pr.n] : ["pocos", cr.nos, pr.n], ...r] });
    } else {
      const max = Math.max(1, e.max), hp = e.hp < 0 ? max : e.hp;
      if (permite(PlanE.AbrirPaso) && pr.rompe) {
        const v = 40 + Math.floor(((max - hp) * 30) / max) + (hp * 2 <= max ? 10 : 0) - Math.floor(hp / 10) - peligro + Math.floor(j.audacia / 6) + Math.floor(cr.hab[0] / 6);
        const porque: Razon = e.tap ? ["tapiada", e.p, 0] : ["floja", e.p, hp * 1000 + max];
        cands.push({ plan: PlanE.AbrirPaso, obj: e.p, v, r: [porque, ...r, ...(cr.hab[0] >= 40 ? [["cierra", 0, 0] as Razon] : [])] });
      }
      // Parte 4 (Desquiciado): la puerta que aguanta mucho se rodea por abajo, cavando al lado (no a la tapiada: no hay puerta que evitar).
      if (permite(PlanE.Cavar) && pr.cava && !e.tap && !(pr.noCava ?? []).includes(e.p)) {
        const v = 15 + Math.floor(hp / 5) + Math.floor(j.paciencia / 6) + Math.floor(j.astucia / 6) - Math.floor(peligro / 2);
        cands.push({ plan: PlanE.Cavar, obj: e.p, v, r: [["dura", e.p, hp * 1000 + max], ...r, ["paciencia", j.paciencia, 0]] });
      }
      // Parte 6 (Desquiciado): la puerta que creen de madera se quema (arde despacio y el humo baja); no la que vieron de piedra.
      if (permite(PlanE.Quemar) && pr.quemaPuerta && !e.tap && !e.pd) {
        const v = 18 + Math.floor(hp / 8) + Math.floor(j.orgullo / 6) + Math.floor(j.astucia / 8) - Math.floor(peligro / 2);
        cands.push({ plan: PlanE.Quemar, obj: e.p, v, r: [["madera", e.p, 0], ...r] });
      }
    }
  }
  if (permite(PlanE.Cercar) && pr.cerrado && pr.comidaH >= 72) {
    const v = 15 + Math.floor(j.paciencia / 3) + Math.floor(cr.hab[0] / 5) - (pr.n < 6 ? 10 : 0);
    cands.push({ plan: PlanE.Cercar, obj: -1, v, r: [["paciencia", j.paciencia, 0], ["comida", pr.comidaH, 0]] });
  }
  // Parte 4 (Desquiciado): quemar los huertos que vieron afuera, para que el hambre apure (una vez por día).
  if (permite(PlanE.Quemar) && pr.quema && cr.q?.length) {
    const v = 20 + Math.floor(j.orgullo / 5) + Math.floor(cr.hab[0] / 5) + (pr.cerrado ? 15 : 0);
    cands.push({ plan: PlanE.Quemar, obj: cr.q[0], v, r: [["huerto", 0, 0], pr.cerrado ? ["encerrados", 0, 0] : ["comida", pr.comidaH, 0]] });
  }
  // Parte 7: el carácter del jefe y lo que le falló pesan en cada plan (antes de ver si "no hay nada que hacer").
  const pesos = new Map<Cand, { v: number; fallo: number }>();
  const pesar = (c: Cand) => {
    if (j.car === undefined && !j.f) return;
    const p = pesoPlan(j.car, j.f, c.plan);
    pesos.set(c, p);
    c.v += p.v;
  };
  const mejorOtro = cands.reduce((a, c) => Math.max(a, c.v), -999);
  for (const c of cands) pesar(c);
  if (permite(PlanE.Irse)) {
    const r: Razon[] = [];
    let v = 0;
    if (pr.comidaH < 12) (v += 90), r.push(["comida", pr.comidaH, 0]);
    else if (pr.comidaH < 36) (v += 25), r.push(["comida", pr.comidaH, 0]);
    if (ventaja < 70) (v += 50), r.push(["pocos", cr.nos, pr.n]);
    else if (ventaja < 100) (v += 15), r.push(["pocos", cr.nos, pr.n]);
    v += Math.floor(bajasPct / 2) + Math.floor(j.cuidado / 6) - Math.floor(j.orgullo / 4);
    if (pr.comidaH >= 12) v -= PENSAR_DIF[dif].terco;
    if (mejorOtro < 30) {
      v += 40;
      r.push([!pr.rompe && pr.cerrado ? "noRompen" : "nada", 0, 0]);
    }
    if (r.length < 2) r.push(["comida", pr.comidaH, 0]);
    cands.push({ plan: PlanE.Irse, obj: -1, v, r });
    pesar(cands[cands.length - 1]);
  }
  if (!cands.length) cands.push({ plan: PlanE.Masa, obj: cr.c, v: 0, r: [["nada", 0, 0], ["comida", pr.comidaH, 0]] });
  let best = 0, bv = -Infinity, seg = -1, sv = -Infinity;
  const val = (c: Cand) => (c.plan === actual.plan && c.obj === actual.obj ? Math.floor((c.v * R.inerciaPct) / 100) : c.v);
  for (let k = 0; k < cands.length; k++) {
    const v = val(cands[k]);
    if (v > bv) {
      if (bv > -Infinity && cands[best].plan !== cands[k].plan) (seg = best), (sv = bv);
      best = k;
      bv = v;
    } else if (v > sv && cands[k].plan !== cands[best].plan) (seg = k), (sv = v);
  }
  const c = cands[best];
  const r = c.r.slice(0, 2);
  // Parte 7: si lo que decidió fue su carácter o una lección, la segunda razón lo dice (legible: así se conoce al jefe).
  const pb = pesos.get(c), ps = seg >= 0 ? pesos.get(cands[seg]) : undefined;
  const margen = seg >= 0 ? bv - sv : Infinity;
  if (ps && ps.fallo > 0 && margen <= ps.fallo) r[1] = ["fallo", cands[seg].plan, 0];
  else if (pb && j.car !== undefined && (JEFES.peso[j.car]?.[c.plan] ?? 0) > 0 && margen <= (JEFES.peso[j.car]?.[c.plan] ?? 0)) r[1] = ["caracter", j.car, 0];
  return { t: tick, plan: c.plan, obj: c.obj, r, v: bv, alt: seg >= 0 ? cands[seg].plan : -1, altV: seg >= 0 ? sv : 0 };
}

/** P5: la decisión se vuelve a evaluar contra la creencia de ese tick; solo se grita o se cuenta si sale igual. */
export function verdad(d: Decision, cr: Creencia, pr: Propias, j: Jefe, dif: DificultadId, actual: { plan: number; obj: number }): boolean {
  const o = decidir(cr, pr, j, dif, actual, d.t);
  return o.plan === d.plan && o.obj === d.obj && o.v === d.v && JSON.stringify(o.r) === JSON.stringify(d.r);
}

/** Una razón en palabras (`centro`: la boca principal, para decir de qué lado es cada una). */
export function razonTx(m: GameMap, centro: number, r: Razon): string {
  const T = PENSAR_TX.razon;
  const d = (p: number) => PENSAR_TX.lado(p === centro ? -1 : lado(m, centro, p));
  switch (r[0]) {
    case "sinMirar": return T.sinMirar(r[1]);
    case "abierta": return T.abierta(d(r[1]));
    case "floja": return T.floja(d(r[1]), Math.floor(r[2] / 1000), r[2] % 1000);
    case "caen": return T.caen(d(r[1]), r[2]);
    case "trampa": return T.trampa(d(r[1]));
    case "comida": return T.comida(r[1]);
    case "pocos": return T.pocos(r[1], r[2]);
    case "muchos": return T.muchos(r[1], r[2]);
    case "cierra": return T.cierra;
    case "sale": return T.sale;
    case "noRompen": return T.noRompen;
    case "paciencia": return T.paciencia;
    case "dura": return T.dura(d(r[1]), Math.floor(r[2] / 1000), r[2] % 1000);
    case "tapiada": return T.tapiada(d(r[1]));
    case "huerto": return T.huerto;
    case "madera": return BAJO_TX.madera(d(r[1]));
    case "encerrados": return T.encerrados;
    case "caracter": return JEFES_TX.razonCaracter(r[1]);
    case "fallo": return JEFES_TX.razonFallo(PENSAR_TX.plan[r[1]] ?? "");
    default: return T.nada;
  }
}

/**
 * Lo que se lee después: hasta tres de sus decisiones (la primera de cada plan, con su razón) y lo que no sabían (las
 * bocas que nunca vieron y las trampas que les saltaron sin saber). Solo lo que nosotros podemos saber.
 */
export function explicar(m: GameMap, quienes: string, dec: Decision[], cr: Creencia, bocas: number[], trampas: string[], mas: string[] = []): string {
  const hechos: string[] = [];
  const vistos = new Set<number>();
  for (const d of dec) {
    if (vistos.has(d.plan) || hechos.length >= 3) continue;
    vistos.add(d.plan);
    hechos.push(PENSAR_TX.hecho(d.plan, d.r.map((r) => razonTx(m, cr.c, r)).join(" y ")));
  }
  // Parte 7: lo que salió de fingir va primero (es lo que el jugador vio).
  const errores: string[] = [...mas];
  for (const b of bocas) if (!cr.ent.some((e) => e.p === b)) errores.push(PENSAR_TX.noSabian(PENSAR_TX.lado(b === cr.c ? -1 : lado(m, cr.c, b))));
  for (const t of trampas) errores.push(PENSAR_TX.noSabianTrampa(t));
  if (!hechos.length) return "";
  return PENSAR_TX.despues(quienes, hechos, errores.slice(0, 3));
}

// ------------------------------------------------------------------ en la batalla del campo

/** ¿Algún vivo de `ladoQueMira` ve a la unidad `u`? (mismo nivel, a `r` casillas, la vista libre). */
export function laVen(b: Batalla, m: GameMap, u: number, ladoQueMira: number, r: number): boolean {
  const p = b.pos[u];
  for (let v = 0; v < b.lado.length; v++) {
    if (b.lado[v] !== ladoQueMira || (b.st[v] !== Est.Pelea && b.st[v] !== Est.Llega)) continue;
    const q = b.pos[v];
    if (m.zOf(q) !== m.zOf(p) || cheb(m, p, q) > r) continue;
    if (vistaLibreMapa(m, q, p)) return true;
  }
  return false;
}

function centroLado(b: Batalla, m: GameMap, lado: number, soloVistos: number, r: number): { x: number; y: number; z: number; n: number } | null {
  let x = 0, y = 0, n = 0, z = -1;
  for (let u = 0; u < b.lado.length; u++) {
    if (b.lado[u] !== lado || b.st[u] !== Est.Pelea || local(b, m, b.pos[u]) < 0) continue;
    if (soloVistos >= 0 && !laVen(b, m, u, soloVistos, r)) continue;
    x += m.xOf(b.pos[u]);
    y += m.yOf(b.pos[u]);
    if (z < 0) z = m.zOf(b.pos[u]);
    n++;
  }
  return n ? { x: Math.round(x / n), y: Math.round(y / n), z, n } : null;
}

/**
 * El plan de ellos al empezar una batalla en el campo: todos juntos (Masa: fila cerrada, empujan) o, si saben (no en
 * Calmo; con astucia, con varias escuadras o sabiendo que solemos salir), una escuadra sujeta de frente en fila cerrada
 * y las demás rodean sueltas hasta `flancoDist` casillas al costado de nuestra fila (del lado donde vieron menos de los
 * nuestros), esperan juntarse y entran a la vez. Devuelve el plan y la decisión para el registro.
 */
export function planCampo(b0: Batalla, m: GameMap, cr: Creencia, j: Jefe, dif: DificultadId, tick: number, r: number): Decision {
  const b = asegurar(b0);
  b.p3 = 1;
  const ellos: number[] = [];
  for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && !b.eRota[e]) ellos.push(e);
  const yo = centroLado(b, m, 1, -1, r), nos = centroLado(b, m, 0, 1, r);
  const nN = nos?.n ?? 0;
  const dec: Decision = { t: tick, plan: PlanE.Masa, obj: -1, r: [["muchos", nN, yo?.n ?? 0], ["nada", 0, 0]], v: 0, alt: PlanE.DosFrentes, altV: 0 };
  const puede = PENSAR_DIF[dif].planes.includes(PlanE.DosFrentes) && ellos.length >= 2 && !!yo && !!nos;
  // Parte 7: el carácter y lo que le falló pesan (sin carácter, como en la parte 3).
  const pM = pesoPlan(j.car, j.f, PlanE.Masa), pD = pesoPlan(j.car, j.f, PlanE.DosFrentes), pF = pesoPlan(j.car, j.f, PlanE.Fingir);
  const v2 = Math.floor(j.astucia / 2) + Math.floor(cr.hab[1] / 2) + (ellos.length >= 3 ? 10 : 0) + pD.v;
  const v1 = 45 + Math.floor(j.audacia / 5) + pM.v;
  // Fingir que huyen (solo jefes astutos de los modos que lo traen, sabiendo que salimos, con su gente entera de ánimo).
  // (Al empezar, los nuestros casi siempre vienen en camino: se finge hacia atrás desde adonde iban, la meta.)
  const haciaN = nos ?? (b.meta >= 0 ? { x: m.xOf(b.meta), y: m.yOf(b.meta), z: m.zOf(b.meta), n: 0 } : null);
  const finge =
    PENSAR_DIF[dif].planes.includes(PlanE.Fingir) && j.car !== undefined && j.astucia >= JEFES.fingeAstucia && cr.hab[1] >= JEFES.fingeSale && !!yo && !!haciaN &&
    ellos.length > 0 && ellos.every((e) => b.eMo[e] - JEFES.fingeCosto >= JEFES.fingeQuiebra);
  const v3 = finge ? Math.floor(j.astucia / 2) + Math.floor(cr.hab[1] / 2) + pF.v : -999;
  const porCaracter = (plan: number, margen: number) => j.car !== undefined && (JEFES.peso[j.car]?.[plan] ?? 0) > 0 && margen <= (JEFES.peso[j.car]?.[plan] ?? 0);
  dec.v = v1;
  dec.altV = v2;
  if (cr.hab[1] >= 40) dec.r[1] = ["sale", 0, 0];
  for (const e of ellos) {
    b.eFo[e] = 1;
    b.eModo[e] = b.eModoC[e] = Modo.Empujar;
  }
  if (v3 > v1 && (!puede || v3 > v2)) {
    const dx = yo!.x - haciaN!.x, dy = yo!.y - haciaN!.y, L = Math.max(1, Math.hypot(dx, dy));
    const fx = yo!.x + Math.round((dx / L) * JEFES.fingeDist), fy = yo!.y + Math.round((dy / L) * JEFES.fingeDist);
    const fp = cercaPisable(b, m, fx, fy, yo!.z);
    if (fp >= 0) {
      const otro = puede && v2 > v1 ? v2 : v1;
      dec.plan = PlanE.Fingir;
      dec.v = v3;
      dec.alt = puede && v2 > v1 ? PlanE.DosFrentes : PlanE.Masa;
      dec.altV = otro;
      dec.r = [["sale", 0, 0], porCaracter(PlanE.Fingir, v3 - otro) ? ["caracter", j.car!, 0] : ["muchos", nN, yo!.n]];
      // Con dos escuadras o más, la última espera escondida a un costado del punto donde darán la vuelta.
      let emb = -1;
      if (ellos.length >= 2) {
        const em = ellos[ellos.length - 1];
        const s = j.astucia & 1 ? 1 : -1;
        const q = cercaPisable(b, m, fx + Math.round((-dy / L) * s * R.flancoDist), fy + Math.round((dx / L) * s * R.flancoDist), yo!.z);
        if (q >= 0) {
          b.eFo[em] = 0;
          b.eRuta[em] = [q];
          b.eRi[em] = 0;
          b.eDest[em] = q;
          b.eEsp[em] = 1;
          b.eOc[em] = 1;
          emb = em;
        }
      }
      b.fg = { p: fp, t: tick, h: -1, s: 0, e: emb, c: -1, v: -1 };
      b.pT = tick;
      return dec;
    }
  }
  if (!puede || v2 <= v1) {
    if (porCaracter(PlanE.Masa, puede ? v1 - v2 : Infinity)) dec.r[1] = ["caracter", j.car!, 0];
    return dec;
  }
  // Del lado con menos de los nuestros a la vista.
  const dx = nos!.x - yo!.x, dy = nos!.y - yo!.y, L = Math.max(1, Math.hypot(dx, dy));
  const px = -dy / L, py = dx / L;
  const cuenta = (s: number) => {
    const fx = nos!.x + Math.round(px * s * R.flancoDist), fy = nos!.y + Math.round(py * s * R.flancoDist);
    let n = 0;
    for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea && Math.max(Math.abs(m.xOf(b.pos[u]) - fx), Math.abs(m.yOf(b.pos[u]) - fy)) <= 6 && laVen(b, m, u, 1, r)) n++;
    return n;
  };
  const s = cuenta(1) < cuenta(-1) ? 1 : cuenta(1) > cuenta(-1) ? -1 : j.astucia & 1 ? 1 : -1;
  const f = cercaPisable(b, m, nos!.x + Math.round(px * s * R.flancoDist), nos!.y + Math.round(py * s * R.flancoDist), nos!.z);
  if (f < 0) return dec;
  dec.plan = PlanE.DosFrentes;
  dec.v = v2;
  dec.alt = PlanE.Masa;
  dec.altV = v1;
  dec.r = [cr.hab[1] >= 40 ? ["sale", 0, 0] : ["muchos", nN, yo!.n], porCaracter(PlanE.DosFrentes, v2 - v1) ? ["caracter", j.car!, 0] : ["nada", 0, 0]];
  // La primera sujeta (fila cerrada, empuja); las demás rodean sueltas y esperan a juntarse.
  ellos.forEach((e, k) => {
    if (k === 0) return;
    b.eFo[e] = 0;
    b.eRuta[e] = [f];
    b.eRi[e] = 0;
    b.eDest[e] = f;
    b.eEsp[e] = 1;
    b.eOc[e] = 1;
  });
  b.pT = tick;
  return dec;
}

/**
 * Cada `escuadraCada` ticks: las escuadras de ellos que rodean entran todas a la vez cuando llegaron (o pasó
 * `flancoEspera`); la que los vieron venir pierde la sorpresa; y, con la mitad de los suyos caída y viéndonos 3 por
 * cada 2, se retiran en orden a las tiendas (si el modo lo permite). Devuelve el grito (o "").
 */
export function escuadrasEllos(b0: Batalla, m: GameMap, tick: number, dif: DificultadId, jefe: string, r: number): string {
  const b = asegurar(b0);
  if (!b.p3 || (tick - b.t0) % R.escuadraCada !== 0) return "";
  let grito = "";
  const flanco: number[] = [];
  for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && b.eEsp[e] && !b.eRota[e] && !(b.fg && e === b.fg.e)) flanco.push(e); // la escondida del ardid sale con la vuelta
  // A la que los nuestros ven venir ya no sorprende.
  for (let u = 0; u < b.lado.length; u++) {
    const e = b.es[u];
    if (b.lado[u] !== 1 || !b.eOc[e] || b.st[u] !== Est.Pelea) continue;
    // Parte 7: los que acaban de dar la vuelta (fingían huir) sorprenden aunque los vean: no se los esperaba.
    if (b.fg && b.fg.h === 1 && tick - b.fg.v < 2 * R.escuadraCada && e !== b.fg.e) continue;
    if (laVen(b, m, u, 0, r)) b.eOc[e] = 0;
  }
  if (flanco.length) {
    const llegaron = flanco.every((e) => b.eRi[e] >= b.eRuta[e].length);
    if (llegaron || tick - (b.pT ?? b.t0) >= R.flancoEspera) {
      for (const e of flanco) b.eEsp[e] = 0;
      grito = PENSAR_TX.gritoAgrupan(jefe);
    }
  }
  // Parte 7: fingir que huyen (avanzan, al primer contacto retroceden en orden, y dan la vuelta cuando salimos tras ellos).
  if (b.fg && b.fg.h <= 0 && !b.eVuelveE) grito = fingir(b, m, tick, jefe) || grito;
  // Irse en orden (todos los modos lo tienen): la cuenta no les da.
  if (PENSAR_DIF[dif].planes.includes(PlanE.Irse) && !b.eVuelveE && !(b.fg && b.fg.h === 0) && (tick - b.t0) % PENSAR_DIF[dif].reaccion < R.escuadraCada) {
    let pie = 0, tot = 0, vistos = 0;
    for (let u = 0; u < b.lado.length; u++) {
      if (b.lado[u] === 1) {
        tot++;
        if (b.st[u] === Est.Pelea) pie++;
      } else if (b.st[u] === Est.Pelea && laVen(b, m, u, 1, r)) vistos++;
    }
    tot += b.reserva;
    if (pie > 0 && (tot - pie - b.reserva) * 100 >= tot * R.irseCaidosPct && vistos * 100 >= pie * R.irseRazonPct) {
      b.eVuelveE = 1;
      b.reserva = 0;
      for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && !b.eRota[e]) {
        b.eModo[e] = Modo.Volver;
        b.eEsp[e] = 0;
        b.eRuta[e] = [];
        b.eRi[e] = 0;
        b.eDest[e] = -1;
      }
      grito = PENSAR_TX.gritoVuelven(jefe);
    }
  }
  return grito;
}

/** Se retiran todos en orden a sus tiendas (el ardid se volvió huida, o la cuenta no les da). */
function retirar(b: ReturnType<typeof asegurar>): void {
  b.eVuelveE = 1;
  b.reserva = 0;
  for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && !b.eRota[e]) {
    b.eModo[e] = Modo.Volver;
    b.eEsp[e] = 0;
    b.eRuta[e] = [];
    b.eRi[e] = 0;
    b.eDest[e] = -1;
  }
}

/**
 * Parte 7: un paso del ardid de fingir que huyen (lo llama `escuadrasEllos` cada `escuadraCada` ticks). Devuelve el grito
 * (o ""). Avanzan como todos juntos; al primer contacto retroceden en orden y sin soltar las armas hacia `fg.p` (pierden
 * `fingeCosto` de ánimo: si alguna queda bajo `fingeQuiebra`, huyen de verdad); cuando los nuestros salieron tras ellos
 * `fingeSacar` casillas (un tercio de los que pelean), dan la vuelta y sorprenden, y la escondida sale; si nadie sale en
 * `fingeEspera` ticks, vuelven sin sorpresa. Puro y sin azar.
 */
export function fingir(b0: Batalla, m: GameMap, tick: number, jefe: string): string {
  const b = asegurar(b0);
  const fg = b.fg!;
  const finos: number[] = [];
  for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === 1 && e !== fg.e) finos.push(e);
  const quiebra = () => {
    fg.h = 2;
    retirar(b);
    return JEFES_TX.fingeQuiebra(jefe);
  };
  if (fg.h === -1) {
    // Empiezan a retroceder al tenernos cerca (antes del golpe: si no, se retiran con los nuestros encima).
    let cerca = !!b.contacto;
    for (let u = 0; u < b.lado.length && !cerca; u++) {
      if (b.lado[u] !== 1 || b.st[u] !== Est.Pelea || !finos.includes(b.es[u])) continue;
      for (let v = 0; v < b.lado.length && !cerca; v++)
        if (b.lado[v] === 0 && b.st[v] === Est.Pelea && cheb(m, b.pos[u], b.pos[v]) <= JEFES.fingeCerca) cerca = true;
    }
    if (!cerca) return "";
    fg.h = 0;
    fg.t = tick;
    const c = centroLado(b, m, 0, -1, 0);
    fg.c = c ? m.idx(c.x, c.y, c.z) : -1;
    for (const e of finos) {
      if (b.eRota[e]) continue;
      b.eModo[e] = Modo.Volver;
      b.eFo[e] = 0; // sueltos: más ligeros que nuestra fila cerrada
      b.eEsp[e] = 0;
      b.eRuta[e] = [];
      b.eRi[e] = 0;
      b.eDest[e] = -1;
      b.eMo[e] = Math.max(0, b.eMo[e] - JEFES.fingeCosto);
    }
    if (finos.some((e) => !b.eRota[e] && b.eMo[e] < JEFES.fingeQuiebra)) return quiebra();
    return JEFES_TX.finge(jefe);
  }
  if (finos.some((e) => b.eRota[e] || b.eMo[e] < JEFES.fingeQuiebra)) return quiebra();
  // ¿Cuántos de los nuestros salieron tras ellos? (se alejaron `fingeSacar` casillas de donde estábamos al empezar a
  // retroceder, hacia el punto de la vuelta)
  let k = 0, pie = 0;
  const d0 = fg.c >= 0 ? cheb(m, fg.c, fg.p) : 0;
  for (let u = 0; u < b.lado.length; u++) {
    if (b.lado[u] !== 0 || b.st[u] !== Est.Pelea) continue;
    pie++;
    // Cabo suelto de la parte 7: la escuadra que frenó se quedó en su sitio (el de adelante no salió tras ellos).
    if (b.fgC && b.fgC[b.es[u]] === 2) continue;
    if (fg.c >= 0 && cheb(m, b.pos[u], fg.c) >= JEFES.fingeSacar && cheb(m, b.pos[u], fg.p) < d0) k++;
  }
  const sale = k > 0 && k * 4 >= pie;
  if (!sale && tick - fg.t < JEFES.fingeEspera) return "";
  fg.h = 1;
  fg.s = sale ? k : 0;
  fg.v = tick;
  for (const e of finos) {
    if (b.eRota[e]) continue;
    b.eModo[e] = b.eModoC[e] = Modo.Empujar;
    b.eFo[e] = 1;
    b.eOc[e] = sale ? 1 : 0;
    // La trampa que funcionó los envalentona (recuperan lo que costó fingir, y más); la que no, no.
    if (sale) b.eMo[e] = Math.min(b.eMo0[e] ?? 100, b.eMo[e] + JEFES.fingeAnimo);
  }
  if (fg.e >= 0 && !b.eRota[fg.e]) {
    b.eEsp[fg.e] = 0;
    b.eModo[fg.e] = b.eModoC[fg.e] = Modo.Empujar;
  }
  // Cabo suelto de la parte 7: si alguno de nuestros cabos frenó a los suyos, el jefe ve que lo conocen.
  if (!sale && b.fgC && b.fgC.some((x) => x === 2)) return JEFES_TX.fingeConocen(jefe);
  return sale ? JEFES_TX.fingeVuelta(jefe) : JEFES_TX.fingeNadie(jefe);
}
