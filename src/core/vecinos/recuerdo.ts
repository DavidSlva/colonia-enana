/**
 * Ciudades vecinas, el cabo de la parte 3: EL RECUERDO ("Ver el recuerdo" en la ficha del clan). La ciudad como la
 * vimos la última vez que llegó una caravana nuestra: quieta, apagada y con su fecha. No es la ciudad de hoy.
 *
 * Qué se guarda: nada de mapa. Al llegar la caravana (`Vecinos.vimos`) la ficha anota la FOTO de los números de la ficha
 * que `levantarCiudad` usa (`FichaCiudad.vf`: era, gente por edades, pico, quiebra, último paso de era, muralla, ruina),
 * junto al tick (`v[0]`) y lo roto de ese día (`vr`). Lo demás de la entrada no cambia en la partida (semilla del mundo,
 * el lugar de su celda, si son belicosos y sus valores), así que el recuerdo se rearma igual cada vez: puro y
 * determinista, como la visita.
 *
 * La escena (`RecuerdoCiudad`) envuelve la `VisitaCiudad` de ese día con la gente detenida a media mañana de ese día
 * (nadie anda: todos quietos donde estaban) y `paso` no hace nada: la colonia sigue con su reloj, el recuerdo no.
 * Como toda escena, no se guarda ni entra en `stateHash`, y abrirlo no cambia la partida.
 *
 * Partidas con visitas de antes del recuerdo (`v` sin `vf`): se rearma aproximada de la ficha de hoy y sus hitos (la
 * era de ese año, la muralla y la quiebra si ya estaban, la gente que anotamos); la planta es la misma.
 */
import type { Sim } from "../sim";
import type { GameMap } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { Activity } from "../agents";
import type { Escena, CasaEscena, GenteEscena, FotoEscena } from "../escena";
import { Hito } from "../../content/vecinos";
import { worldOf } from "../world";
import { siteAt } from "../world/eval";
import { vecinosOf, type FichaCiudad } from ".";
import { levantarCiudad, h, type EntradaCiudad } from "./levantar";
import { VisitaCiudad, GENTE_MAX, VIDA_VACIA } from "./visita";

/** Largo de la foto de la ficha (`FichaCiudad.vf`). */
export const FOTO_LARGO = 10;
/** La hora del recuerdo: a media mañana del día en que llegaron (la gente afuera, quieta). */
const HORA_RECUERDO = Math.floor((10 * TICKS_PER_DAY) / 24);

/** El tick en que se ve el recuerdo (media mañana del día de la visita `v`). */
export const tickRecuerdo = (v: number): number => v - (((v % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY) + HORA_RECUERDO;

/** ¿La ficha tiene un recuerdo (una caravana nuestra llegó alguna vez)? */
export const hayRecuerdo = (f: Readonly<FichaCiudad> | null | undefined): boolean => !!f?.v;

/** La entrada de `levantarCiudad` de la ciudad del clan `c` como la vimos (null sin recuerdo). */
export function entradaRecuerdo(sim: Sim, c: number): EntradaCiudad | null {
  const w = worldOf(sim);
  const f = vecinosOf(sim)?.ficha(c);
  const cl = w?.world.clans[c];
  if (!w || !f || !cl || !f.v) return null;
  const t = f.v[0];
  const vf = f.vf;
  let era: number, gente: [number, number, number], pico: number, quiebra: number, sube: number, m0: number, m1: number, ruina: boolean;
  if (vf && vf.length === FOTO_LARGO) {
    [era, gente, pico, quiebra, sube, m0, m1, ruina] = [vf[0], [vf[1], vf[2], vf[3]], vf[4], vf[5], vf[6], vf[7], vf[8], vf[9] === 1];
  } else {
    // Aproximada (visita de antes del recuerdo): la era de ese año por los hitos y la gente que anotamos.
    era = f.e;
    sube = -1;
    for (const [tt, k] of f.h) {
      if (tt > t) era += k === Hito.SubeEra ? -1 : k === Hito.Olvida ? 1 : 0;
      else if (k === Hito.SubeEra) sube = tt;
    }
    era = Math.max(0, era);
    gente = [0, f.v[1], 0];
    pico = f.v[1];
    quiebra = f.q !== undefined && f.q <= t ? f.q : -1;
    [m0, m1] = f.m && f.m[0] <= t ? f.m : [-1, -1];
    ruina = false;
  }
  return {
    mundo: w.world.seed,
    clan: c,
    sitio: siteAt(w.world, cl.x, cl.y),
    era,
    gente,
    pico,
    ...(m0 >= 0 ? { muralla: [m0, m1] as const } : {}),
    ...(quiebra >= 0 ? { quiebra } : {}),
    ...(sube >= 0 ? { subeEra: sube } : {}),
    ruina,
    ...(f.vr?.length ? { roto: f.vr.map((x) => [x[0], x[1], x[2]]) } : {}),
    belicoso: !!cl.warlike,
    fe: cl.values[5] ?? 0,
    artesania: cl.values[7] ?? 0,
    tick: t,
  };
}

/** La ciudad como la vimos: una escena quieta (la gente detenida, sin reloj). */
export class RecuerdoCiudad implements Escena {
  readonly id: string;
  readonly nombre: string;
  readonly mapa: GameMap;
  readonly muros: Uint8Array;
  readonly casas: readonly CasaEscena[];
  readonly gente: GenteEscena;
  /** Tick del día en que la vimos (para "Así la vimos el año…"). */
  readonly visto: number;
  private readonly fija: FotoEscena;

  constructor(readonly visita: VisitaCiudad) {
    this.id = `recuerdo:${visita.clan}`;
    this.nombre = visita.nombre;
    this.mapa = visita.mapa;
    this.muros = visita.muros;
    this.casas = visita.casas;
    this.gente = visita.gente;
    this.visto = visita.entrada.tick;
    visita.paso(tickRecuerdo(this.visto));
    // Quietos: nadie anda (la figura queda parada donde estaba).
    this.gente.act.fill(Activity.Idle);
    this.fija = visita.foto();
  }

  /** El recuerdo no sigue el reloj de la colonia. */
  paso(_tick: number): void {}

  foto(): FotoEscena {
    return { agentes: this.fija.agentes.slice(), hogueras: this.fija.hogueras.slice() };
  }

  tocar(x: number, y: number, z?: number): string | null {
    return this.visita.tocar(x, y, z);
  }
}

/** Rearma el recuerdo de la ciudad del clan `c` (null si nunca la vimos). Solo lee la partida. */
export function recuerdoDe(sim: Sim, c: number, max = GENTE_MAX): RecuerdoCiudad | null {
  const e = entradaRecuerdo(sim, c);
  const cl = worldOf(sim)?.world.clans[c];
  if (!e || !cl) return null;
  const lengua = sim.lengua;
  const nombrar = (k: number) => {
    const s = (h(e.mundo, c, 0x4e4d, k) % 2147483647) >>> 0;
    return lengua ? lengua.name(c + 1, "persona", s).word : `${cl.name} ${k + 1}`;
  };
  return new RecuerdoCiudad(new VisitaCiudad(c, cl.name, levantarCiudad(e), e, nombrar, max, VIDA_VACIA));
}
