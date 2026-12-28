/**
 * Ciudades vecinas, cabo «entrar a las ruinas con la caravana» (2026-12-28; decisión en docs/decisiones.md). El
 * diseño dice «A las ruinas también se entra»: una caravana va a la ciudad de un clan caído desde su ficha (el mismo
 * «Ir a tratar», que en un clan caído dice «Ir a las ruinas»; `Viaje.ru`), entra a mirar con la misma escena (la
 * ciudad levantada con `ruina`: casas caídas, lo roto que nadie reparó, la sala honda vacía) y lo que halla cuenta:
 *
 *  - LO QUE SABÍAN. Lo que sabe una ciudad (aprender.ts) se ve también en sus ruinas, pero solo `RUINA_SABER` por visita
 *    (no hay nadie trabajando: quedan los moldes, los hornos, los surcos). Con los mismos topes de la parte 4 (una vez
 *    por saber y ciudad, dos ciudades por saber, tres por año) y el mismo `saber.exponer` al volver.
 *  - UNA PIEZA CON NOMBRE, una vez por ruina (`FichaCiudad.rp`). Si su pueblo guardaba un artefacto de la historia previa
 *    (`ArtefactoPrevio.donde` = su pueblo), es ese, y entra por las ruinas de la historia (`ruinasOf(sim).hallarArtefacto`:
 *    su carta, su página y su origen) si la partida las tiene; si no, entra igual con su nombre. Si no guardaban
 *    ninguno, una pieza hecha allá si la ciudad llegó al Asentamiento, tuvo taller o pasó de `PIEZA_PICO` personas.
 *    Está entre las piedras de una casa: sacarla pide `PIEZA_DIA` día más allá («Que se queden un día más»). Si no se
 *    quedan, lo dicen al volver y queda para otra visita.
 *  - LOS NUESTROS QUE ESTABAN ALLÁ cuando cayó (prendas, cautivos, los que se fueron con la sequía: nuestros.ts),
 *    hasta `RASTROS_MAX`, una vez por ruina (la primera visita): si viven, con quién se fueron; si murieron, se traen
 *    sus huesos. Crónica `vecinos:rastro` / `vecinos:huesos`.
 *
 * Si otra familia volvió a poblar las ruinas, ya no se va a las ruinas: es la ciudad nueva, que se visita como siempre.
 * Determinismo: nada de azar de la partida (todo de la semilla del mundo, el clan y la ficha). Lo hallado viaja en el
 * viaje (`Viaje.rh`, guardado entero) y la ficha anota la visita (`rv`) y la pieza (`rp`) solo si alguien fue: sin
 * nadie que vaya a una ruina, ni el bloque ni el `stateHash` cambian.
 */
import type { Sim } from "../sim";
import { TICKS_PER_YEAR } from "../calendar";
import { People } from "../people/people";
import { HechoTipo } from "../cronica/api";
import { guerraOf } from "../guerra";
import { sequiaOf } from "../sequia";
import { historiaOf, puebloDeClan } from "../historia";
import { ruinasOf, formaDe } from "../historia/ruinas";
import { elaboracionOf } from "../elaboracion";
import { Forma, FORMAS, MATERIALES, MAT_ARCILLA, MAT_FIBRA, MAT_HUESO, MAT_MADERA, MAT_PIEDRA } from "../../content/formas";
import { RUINAS_VISITA as T } from "../../content/visita";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Hito } from "../../content/vecinos";
import type { Viaje } from "../comercio/caravana";
import { CASAS_TOPE, gentePorCasa, h } from "./levantar";
import type { FichaCiudad, Vecinos } from ".";

/** Saberes que se ven en unas ruinas por visita, como mucho (en una ciudad viva, `MIRAR_POR_VISITA`). */
export const RUINA_SABER = 1;
/** Días de más allá que pide sacar la pieza de entre las piedras. */
export const PIEZA_DIA = 1;
/** Sin artefacto de su pueblo, hay pieza hecha allá si la ciudad llegó a tener tanta gente (o al Asentamiento, o taller). */
export const PIEZA_PICO = 80;
/** Los nuestros que estaban allá que se cuentan, como mucho. */
export const RASTROS_MAX = 2;

/** Lo que se halla (`Viaje.rh`): [clase, casa (k de sus parcelas, −1 en la sala honda), …]. */
export const enum HallazgoK {
  /** [0, casa, artefacto de la historia o −1, forma, material] */
  Pieza = 0,
  /** [1, casa, persona, clan con que se fue o −1]: vive. */
  Rastro = 1,
  /** [2, casa, persona]: murió allá. */
  Huesos = 2,
}

/** Formas de la pieza hecha allá (sin armas ni muebles grandes), con su material: de las de antes y desde el Asentamiento. */
const PIEZAS_PIEDRA: readonly (readonly [number, number])[] = [[Forma.Vasija, MAT_PIEDRA], [Forma.Pico, MAT_PIEDRA], [Forma.Percutor, MAT_HUESO]];
const PIEZAS_ASENT: readonly (readonly [number, number])[] = [[Forma.Vasija, MAT_ARCILLA], [Forma.Arcon, MAT_MADERA], [Forma.Abrigo, MAT_FIBRA], [Forma.Cesto, MAT_FIBRA]];

/** Casas que llegó a tener (las de su pico): las caídas que se ven en las ruinas. */
export function casasDelPico(f: Pick<FichaCiudad, "e" | "p">): number {
  return Math.min(CASAS_TOPE, Math.floor(f.p / gentePorCasa(f.e)));
}

/**
 * La pieza de las ruinas del clan `c` (pura): el artefacto que guardaba su pueblo (`art`, el de id menor que no se
 * halló), o una hecha allá (art −1) si la ciudad llegó al Asentamiento, tuvo taller o pasó de PIEZA_PICO; o null.
 */
export function piezaDeRuina(
  mundo: number,
  c: number,
  f: Pick<FichaCiudad, "e" | "p">,
  artesania: number,
  art: number,
): { art: number; forma: number; mat: number } | null {
  if (art >= 0) return { art, forma: -1, mat: -1 };
  if (f.e < 1 && artesania < 25 && f.p < PIEZA_PICO) return null;
  const tabla = f.e >= 1 ? PIEZAS_ASENT : PIEZAS_PIEDRA;
  const [forma, mat] = tabla[h(mundo, c, 0x9e2a) % tabla.length];
  return { art: -1, forma, mat };
}

/** La casa donde está la pieza (fija por ciudad), o −1 si no tuvo casas (está en la sala honda). */
export function casaDePieza(mundo: number, c: number, f: Pick<FichaCiudad, "e" | "p">): number {
  const n = casasDelPico(f);
  return n > 0 ? h(mundo, c, 0x9e2b) % n : -1;
}

/** El artefacto de la historia que guardaba el pueblo del clan `c` y nadie halló todavía (−1 si ninguno). */
export function artefactoDelPueblo(sim: Sim, c: number): number {
  const hi = historiaOf(sim)?.h;
  const p = hi ? puebloDeClan(hi, c) : undefined;
  if (!hi || !p) return -1;
  const ya = ruinasOf(sim)?.hallados ?? [];
  for (const a of hi.artefactos) if (a.donde.k === "pueblo" && a.donde.id === p.id && !ya.includes(a.id)) return a.id;
  return -1;
}

/** Los nuestros que estaban en la ciudad del clan `c` (prendas, cautivos, idos con la sequía), vivos o no, en orden. */
function nuestrosAlla(sim: Sim, c: number): number[] {
  const ps = new Set<number>();
  for (const pr of guerraOf(sim)?.prendas ?? []) if (pr.nuestra && pr.c === c) ps.add(pr.persona);
  for (const i of sequiaOf(sim)?.irse.idas ?? []) if (i.c === c && i.e !== 1) for (const p of i.p) ps.add(p);
  return [...ps].sort((a, b) => a - b).slice(0, RASTROS_MAX);
}

/** El nombre de la pieza hecha allá, en la lengua del clan (puro: `name`, no `fresh`). */
function nombrePieza(sim: Sim, mundo: number, c: number): { w: string; g: string } {
  const n = sim.lengua?.name(c + 1, "obra", h(mundo, c, 0x9e2c));
  return n ? { w: n.word, g: n.gloss } : { w: `la pieza de los ${sim.lengua ? "" : "antiguos"}`.trim(), g: "lo que dejaron" };
}

/**
 * La caravana llegó a las ruinas del clan `v.d` (lo llama `Vecinos.llega`): elige lo que hallan y lo guarda en el viaje
 * (`vi` lo que sabían, `rh` lo demás). La ficha anota la visita (`rv`). Si otra familia ya vive allí, lo cuentan y nada más.
 */
export function llegaRuina(ve: Vecinos, v: Viaje, nombre: (p: number) => string): void {
  const sim = ve.sim;
  const c = v.d;
  const f = ve.fichas[c];
  const w = ve.w;
  const cl = w.world.clans[c];
  if (!f || !cl) return;
  if (f.ru !== undefined) {
    v.cuentan.push(T.yaViven(w.world.clans[f.ru]?.name ?? ""));
    return;
  }
  const mundo = w.world.seed;
  const primera = f.rv === undefined;
  f.rv = sim.tick;
  ve.vimos(c, true); // «Ver el recuerdo» de la ficha queda con las ruinas como las vimos
  ve.version++;
  // Lo que sabían: uno, con los topes de la parte 4.
  const ver = ve.queMirar(c).slice(0, RUINA_SABER);
  if (ver.length) v.vi = ver.map((x) => x.id);
  for (const x of ver) v.cuentan.push(T.saber(nombre(v.guia), cl.name, DESCUBRIMIENTOS.find((d) => d.id === x.id)?.name ?? x.id));
  const rh: number[][] = [];
  if (!f.rp) {
    const p = piezaDeRuina(mundo, c, f, cl.values[7] ?? 0, artefactoDelPueblo(sim, c));
    if (p) rh.push([HallazgoK.Pieza, casaDePieza(mundo, c, f), p.art, p.forma, p.mat]);
  }
  if (primera) {
    const pe = sim.people instanceof People ? sim.people : null;
    const con = f.h.find((x) => x[1] === Hito.Cae)?.[2] ?? -1;
    const casa = casasDelPico(f) - 1;
    for (const p of nuestrosAlla(sim, c)) rh.push(pe?.dead[p] ? [HallazgoK.Huesos, casa, p] : [HallazgoK.Rastro, casa, p, con]);
  }
  if (rh.length) v.rh = rh;
  if (!ver.length && !rh.length) v.cuentan.push(T.nada);
}

/** ¿Pueden sacar ya la pieza? (se quedaron el día de más que pide). */
export const sacan = (v: Pick<Viaje, "q">): boolean => (v.q ?? 0) >= PIEZA_DIA;

/**
 * Volvieron de las ruinas con alguien vivo (lo llama `Vecinos.vuelven` después de lo que sabían): la pieza (si se
 * quedaron a sacarla) y los nuestros que estaban allá, con su línea en lo que cuentan y en la crónica.
 */
export function vuelvenRuina(ve: Vecinos, v: Viaje, quien: number, nombre: (p: number) => string): void {
  const sim = ve.sim;
  const c = v.d;
  const f = ve.fichas[c];
  const cl = ve.w.world.clans[c];
  if (!f || !cl || !v.rh) return;
  const n = nombre(quien);
  const clanDe = (k: number) => (k >= 0 ? (ve.w.world.clans[k]?.name ?? "") : "");
  // Lo de las ruinas va primero en lo que cuentan (si la carta no alcanza, se cortan los rumores del camino).
  const antes = v.cuentan.splice(0);
  for (const x of v.rh) {
    if (x[0] === HallazgoK.Pieza) {
      if (f.rp) continue;
      if (!sacan(v)) {
        v.cuentan.push(T.piezaNo);
        continue;
      }
      ponerPieza(ve, v, x, quien, n);
    } else if (x[0] === HallazgoK.Rastro) {
      const nom = nombre(x[2]);
      v.cuentan.push(T.rastro(nom, clanDe(x[3])));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: x[2], s: "vecinos:rastro", x: T.cronicaRastro(nom, cl.name, clanDe(x[3])) });
    } else if (x[0] === HallazgoK.Huesos) {
      const nom = nombre(x[2]);
      v.cuentan.push(T.huesos(nom));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: x[2], s: "vecinos:huesos", x: T.cronicaHuesos(nom, cl.name) });
    }
  }
  v.cuentan.push(...antes);
  ve.version++;
}

/** La pieza entra a la colonia: por las ruinas de la historia si es su artefacto y la partida las tiene; si no, aquí. */
function ponerPieza(ve: Vecinos, v: Viaje, x: readonly number[], quien: number, n: string): void {
  const sim = ve.sim;
  const c = v.d;
  const f = ve.fichas[c];
  const cl = ve.w.world.clans[c];
  const art = x[2];
  const hi = historiaOf(sim)?.h;
  const a = art >= 0 ? hi?.artefactos[art] : undefined;
  const ru = ruinasOf(sim);
  const el = elaboracionOf(sim);
  if (a && ru) {
    // Las ruinas de la historia: su carta («Hallazgo en…»), su página «Lo hallado» y el origen de la pieza.
    ru.hallarArtefacto(a.id, `las ruinas de los ${cl.name}`);
    let nid = 0;
    for (const [k, id] of ru.piezas) if (id === a.id) nid = k;
    f.rp = [sim.tick, nid, a.id];
    v.cuentan.push(T.pieza(n, a.nombre, `${a.forma} de ${a.material}`));
    return;
  }
  let forma = x[3], mat = x[4], pulida = false, nom: { w: string; g: string };
  if (a) {
    const fm = formaDe(a);
    nom = { w: a.nombre, g: a.glosa };
    if (fm) (forma = fm.f), (mat = fm.mat), (pulida = fm.pulida);
    else forma = -1;
  } else nom = nombrePieza(sim, ve.w.world.seed, c);
  let nid = 0;
  if (el && forma >= 0) {
    const k = el.ponerHallada(forma, mat, pulida, nom.w, nom.g);
    nid = el.nid[k];
  }
  f.rp = [sim.tick, nid, a ? a.id : -1];
  const que = a ? `${a.forma} de ${a.material}` : `${FORMAS[forma]?.nombre ?? "pieza"} de ${MATERIALES[mat]?.nombre ?? "piedra"}`;
  v.cuentan.push(T.pieza(n, nom.w, que));
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: quien, s: "vecinos:pieza", s2: nom.w, x: T.cronicaPieza(n, nom.w, nom.g, cl.name) });
}

/** El origen de una pieza traída de unas ruinas (gancho de la elaboración), o null si no es de esas. */
export function origenPieza(ve: Vecinos, nid: number): string | null {
  if (nid <= 0) return null;
  for (let c = 0; c < ve.fichas.length; c++) {
    const rp = ve.fichas[c].rp;
    if (rp && rp[1] === nid) return T.origen(ve.w.world.clans[c]?.name ?? "", Math.floor(rp[0] / TICKS_PER_YEAR) + 1);
  }
  return null;
}

/** Lo que dice la ficha de un clan caído después de ir a sus ruinas ("" si nadie fue). */
export function segunRuina(ve: Vecinos, f: FichaCiudad): string {
  if (f.rv === undefined) return "";
  const anio = Math.floor(f.rv / TICKS_PER_YEAR) + 1;
  let pieza = "";
  if (f.rp) {
    const hi = historiaOf(ve.sim)?.h;
    const a = f.rp[2] >= 0 ? hi?.artefactos[f.rp[2]] : undefined;
    const c = ve.fichas.indexOf(f);
    pieza = T.traida(a?.nombre ?? nombrePieza(ve.sim, ve.w.world.seed, c).w);
  }
  return T.vistas(anio) + pieza;
}
