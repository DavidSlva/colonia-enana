/**
 * La huella de una crónica (fase 6d, docs/diseno.md "Cómo se mide que cada partida sea distinta"; DREV-01). Solo la
 * usan las pruebas.
 *
 * La huella es el conjunto de FIRMAS de los hechos de importancia 2 y 3 de la crónica, cada una con su peso (la suma
 * de las importancias de los hechos que la tienen). La firma deja fuera nombres, días y números: lo que se compara es
 * qué pasó, no a quién.
 *  - Hechos de siempre: tipo y clave (`Carta|plantilla`, `Descubrimiento|saber`, `Era|era`, `Muerte|causa`…).
 *  - Sucesos raros: el suceso ARMADO, con sus piezas (causa × lugar × persona × desenlace, el diseño de la 6d):
 *    detonante:desenlace, el nivel donde pasó, el papel de quien lo protagonizó (el primer `preferir` que cumplía,
 *    o su edad si no cumplía ninguno), lo que se respondió a la señal, el testigo (quién de los suyos lo vio: pareja,
 *    hijo, amigo, rencor… o nadie) y la estación (la fecha del hecho la dice). Dos "piedra imán" son el mismo suceso
 *    solo si pasaron en el mismo nivel, a alguien del mismo papel, con la misma respuesta, el mismo testigo y en la
 *    misma estación.
 *
 * El parecido entre dos huellas es el Jaccard ponderado: Σ min(pesoA, pesoB) / Σ max(pesoA, pesoB).
 */
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import type { DificultadId } from "../../content/dificultad";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../calendar";
import { newStrategy, strategyDay } from "./estrategia";
import { CONTRAST_SITES } from "./lugares";
import { HechoTipo } from "../cronica/api";
import { cronicaOf } from "../cronica";
import { rarezasOf, type RegistroCarta } from "../events/rarezas";
import { verificador } from "../events/rarezas/testkit";
import { RAREZA_DE } from "../../content/rarezas";
import { matches, ROLE_INDEX } from "../events/conditions";

export type Huella = Map<string, number>;

export interface PartidaHuella {
  seed: number;
  lugar: string;
  /** Huella de la crónica (firma → peso). */
  huella: [string, number][];
  /** Firmas armadas de los sucesos raros (con sus piezas), en orden. */
  raras: string[];
  /** Firmas detonante:desenlace (sin piezas), en orden. */
  simples: string[];
  mentiras: string[];
  sinSenal: string[];
  anios: number;
  ms: number;
}

/** Edad en palabras gruesas (la pieza de persona cuando no la eligió un `preferir`). */
function edadClase(edad: number): string {
  return edad < 12 ? "niño" : edad < 60 ? "adulto" : "mayor";
}

/**
 * Juega una semilla con la estrategia de las pruebas largas y saca su huella. Sin `dificultad`, la de fábrica (clásico:
 * el director y el presupuesto de los sucesos raros de clásico, que son los de la crónica por defecto).
 */
export function jugarHuella(seed: number, anios: number, dificultad?: DificultadId): PartidaHuella {
  const t0 = performance.now();
  const lugares = Object.entries(CONTRAST_SITES);
  const [lugar, site] = lugares[seed % lugares.length];
  // En la mitad de las semillas el jugador responde "seguir igual" a cada señal (para que el daño llegue).
  const sigue = (seed >> 2) % 2 === 1;
  const sim = new Sim({ w: 64, h: 64, d: 4, seed, colonists: 10, site });
  registerSystems(sim, dificultad ? { dificultad } : {});
  const rz = rarezasOf(sim)!;
  const mentiras: string[] = [];
  const cartas: RegistroCarta[] = [];
  verificador(rz, mentiras, cartas);
  // El papel de la persona se mide en el momento de la carta (después puede haber muerto o cambiado).
  const papeles = new Map<RegistroCarta, string>();
  const prev = rz.onCarta!;
  rz.onCarta = (r) => {
    prev(r);
    const d = RAREZA_DE.get(r.det);
    const pa = r.actores[0];
    let papel = "-";
    if (d && pa >= 0) {
      const ac = d.actores.find((x) => ROLE_INDEX[x.rol] === 0);
      const ag = rz.ctx.agentOf(pa);
      const k = ag >= 0 ? (ac?.preferir ?? []).findIndex((f) => matches(rz.ctx, pa, ag, { ...f, disponible: false }, r.actores)) : -1;
      papel = k >= 0 ? `p${k}` : edadClase(rz.ctx.people?.ageOf(pa) ?? 30);
    }
    papeles.set(r, papel);
  };
  const s = newStrategy();
  const days = (anios * TICKS_PER_YEAR) / TICKS_PER_DAY;
  let d = 0;
  for (; d < days && sim.agents.alive > 0; d++) {
    strategyDay(sim, s);
    if (sigue)
      for (const c of sim.cards.slice())
        if (c.rareza?.senal && c.options.length > 1) sim.apply({ type: "choose", card: c.id, option: c.options.length - 1 });
    for (let t = 0; t < TICKS_PER_DAY; t++) sim.step();
  }
  // Señal antes del daño (la misma regla que rarezas.slow.test.ts).
  const sinSenal: string[] = [];
  for (const c of cartas) {
    if (!c.danio) continue;
    const sg = cartas.find((k) => k.senal && k.det === c.det && k.tick < c.tick);
    if (!sg) sinSenal.push(`${c.det}/${c.des}: daño sin señal`);
    else if (c.tick - sg.tick < 3 * TICKS_PER_DAY) sinSenal.push(`${c.det}/${c.des}: señal ${((c.tick - sg.tick) / TICKS_PER_DAY).toFixed(1)} días antes`);
    else if (c.respuesta === 0) sinSenal.push(`${c.det}/${c.des}: daño con la respuesta prudente`);
  }
  // Sucesos raros armados: un desenlace por carta (las señales cuentan dentro de su desenlace).
  const raras: string[] = [];
  const simples: string[] = [];
  for (const c of cartas) {
    if (c.senal || !c.des) continue;
    const nivel = c.lugar >= 0 ? `n${sim.map.zOf(c.lugar)}` : "n-";
    const resp = c.respuesta < 0 ? "" : c.respuesta === 0 ? ":prudente" : ":nada";
    const estacion = ["primavera", "verano", "otoño", "invierno"][dateOf(c.tick).season];
    raras.push(`${c.det}:${c.des}|${nivel}|${papeles.get(c) ?? "-"}${resp}|${c.testigo || "solo"}|${estacion}`);
    simples.push(`${c.det}:${c.des}`);
  }
  return { seed, lugar, huella: [...huellaDe(sim, raras)], raras, simples, mentiras, sinSenal, anios: d / (TICKS_PER_YEAR / TICKS_PER_DAY), ms: Math.round(performance.now() - t0) };
}

/** Huella de la crónica de una partida: los hechos de importancia 2 y 3 sin los sucesos raros, más los raros armados. */
export function huellaDe(sim: Sim, raras: readonly string[]): Huella {
  const h: Huella = new Map();
  const add = (f: string, w: number) => h.set(f, (h.get(f) ?? 0) + w);
  const cr = cronicaOf(sim);
  if (cr) {
    const st = cr.store;
    for (let r = 0; r < st.len; r++) {
      const x = st.get(r);
      if (x.i < 2) continue;
      if (x.k === HechoTipo.Otro && x.s?.startsWith("rareza:")) continue;
      add(firmaHecho(x.k, x.s, x.n), x.i);
    }
  }
  // Los sucesos raros pesan como lo notable (2): su importancia real va de 1 a 3 según el desenlace.
  for (const f of raras) add(`R|${f}`, 2);
  return h;
}

/** Firma de un hecho de siempre: tipo y clave, sin personas ni números (salvo la causa de muerte, que es un id). */
export function firmaHecho(k: HechoTipo, s: string | undefined, n: number | undefined): string {
  switch (k) {
    case HechoTipo.Muerte:
      return `${k}|${n ?? ""}`;
    case HechoTipo.Nacimiento:
    case HechoTipo.Pareja:
    case HechoTipo.Fundacion:
      return `${k}`;
    case HechoTipo.Llegada:
    case HechoTipo.Partida:
      return `${k}`; // s = clan: el nombre cambia con la semilla, no lo que pasó
    case HechoTipo.Obra:
    case HechoTipo.Espiritu:
      return `${k}`; // nombres generados
    case HechoTipo.Ataque:
      return `${k}|${n ?? 0}`;
    case HechoTipo.Hambre:
      return `${k}`;
    case HechoTipo.Lugar:
      return `${k}|${s ?? ""}`;
    default:
      return `${k}|${s ?? ""}`;
  }
}

/** Jaccard ponderado entre dos huellas (0: nada en común; 1: iguales). Dos huellas vacías: 0. */
export function parecido(a: Huella, b: Huella): number {
  let mn = 0;
  let mx = 0;
  for (const [f, wa] of a) {
    const wb = b.get(f) ?? 0;
    mn += Math.min(wa, wb);
    mx += Math.max(wa, wb);
  }
  for (const [f, wb] of b) if (!a.has(f)) mx += wb;
  return mx === 0 ? 0 : mn / mx;
}

export interface MedidaHuellas {
  parecidoMedio: number;
  /** Semillas con al menos 3 sucesos raros (armados) que ninguna otra semilla tuvo. */
  conTresPropios: number;
  /** El suceso raro (armado) que sale en más semillas, y en cuántas. */
  masComun: [string, number];
  porDecada: number;
  distintas: number;
}

/**
 * La huella de los sucesos raros sola: cada suceso armado pesa 2 y su forma simple (detonante:desenlace) 1, así dos
 * partidas con el mismo peligro en otra forma se parecen algo. Es la que mide la 6d: el progreso (saberes, hitos,
 * encargos) lo hace igual la estrategia scriptada en todas las semillas (decisión del 19-12-2026).
 */
export function huellaRaras(r: PartidaHuella): Huella {
  const h: Huella = new Map();
  for (const f of r.raras) h.set(`R|${f}`, (h.get(`R|${f}`) ?? 0) + 2);
  for (const f of r.simples) h.set(`S|${f}`, (h.get(`S|${f}`) ?? 0) + 1);
  return h;
}

export function medir(rs: readonly PartidaHuella[]): MedidaHuellas {
  const hs = rs.map(huellaRaras);
  let suma = 0;
  let pares = 0;
  for (let i = 0; i < hs.length; i++)
    for (let j = i + 1; j < hs.length; j++) {
      suma += parecido(hs[i], hs[j]);
      pares++;
    }
  const enSemillas = new Map<string, number>();
  for (const r of rs) for (const f of new Set(r.raras)) enSemillas.set(f, (enSemillas.get(f) ?? 0) + 1);
  // Propio: un suceso (detonante:desenlace) de la semilla con alguna de sus formas armadas que ninguna otra tuvo. Un
  // peligro que vuelve en la misma partida cuenta una vez.
  let conTresPropios = 0;
  for (const r of rs) {
    const propios = new Set<string>();
    r.raras.forEach((f, k) => {
      if (enSemillas.get(f) === 1) propios.add(r.simples[k]);
    });
    if (propios.size >= 3) conTresPropios++;
  }
  let masComun: [string, number] = ["", 0];
  for (const [f, n] of enSemillas) if (n > masComun[1]) masComun = [f, n];
  const anios = rs.reduce((n, r) => n + r.anios, 0);
  return {
    parecidoMedio: pares ? suma / pares : 0,
    conTresPropios,
    masComun,
    porDecada: anios ? (rs.reduce((n, r) => n + r.raras.length, 0) * 10) / anios : 0,
    distintas: enSemillas.size,
  };
}
