/**
 * Ciudades vecinas, parte 3: la COSTURA con la guerra (guerra parte 5). Es lo que el anexo llama los dos contratos
 * guerra ↔ ciudades ("Lo que la guerra necesita de una ciudad vecina" y "Lo que una ciudad vecina entrega para una
 * batalla"), del lado de la ciudad:
 *
 *  - `plazaDeGuerra(sim, c, llegan)`: la ciudad del clan `c` tal como es HOY, para pelear en ella. Pura y sin azar de
 *    la partida: llama a `levantarCiudad` con la misma entrada que la visita en paz (lo que se vio de paseo es lo que
 *    se asalta) y agrega lo que la guerra pide (muros con su aguante por era, entradas con brechas y la secreta,
 *    puestos, botín, agua, respiraderos, gente que pelea con `defensores` de campana/, puntos de llegada según de dónde
 *    viene la colonia). `null` sin ciudades vecinas, sin mundo o si el clan cayó (se pelea en el campo). El contrato
 *    decía `(sim, ciudad, dia)`: el día es el de la partida (`sim.tick`), y `llegan` (cuántos llegan) es lo que
 *    `defensores` necesita para la cuenta de los que pelean.
 *  - `aplicarHuella(sim, huella)`: lo que la batalla devuelve. La batalla NO escribe la ficha: lo hace esto, que
 *    traduce las casillas de la huella a lo roto por índices (roto.ts) y baja la gente con `Vecinos.aplicarRoto`.
 *    Determinista: la misma huella sobre la misma partida da lo mismo, se mire o no la batalla.
 *
 * Lo roto queda roto hasta que lo reparan (`repararRoto`, una vez por estación) y la visita lo muestra. La batalla
 * misma (motor, marcha, plan) es de la guerra: aquí no hay nada de cómo se pelea.
 */
import type { Sim } from "../sim";
import { Tile, type GameMap } from "../map";
import { worldOf } from "../world";
import { defensores } from "../campana/resumido";
import { vecinosOf } from ".";
import { entradaDe } from "./visita";
import { levantarCiudad, muralla, parcelas, trazado, semillaCiudad, LADO, EstadoCasa, type PlanoCiudad } from "./levantar";
import { Roto, type EntradaRota } from "./roto";

/** Lo que la batalla devuelve (tal como lo escribió la guerra en su contrato). */
export interface HuellaDeGuerra {
  ciudad: number;
  dia: number;
  /** Puertas, muros y túneles rotos o cavados: casilla del mapa entero (con su nivel) y lo que era antes. */
  roto: { pos: number; era: Tile }[];
  /** Casillas con ceniza (nivel 0). */
  quemado: number[];
  muertos: number;
  heridos: number;
  huyeron: number;
  cautivos: number;
  botin: Record<string, number>;
  /** Sostuvimos el corazón. Antes del Vapor no cambia nada más (se llevan lo acordado y se van). */
  tomada: boolean;
}

export interface EntradaGuerra {
  pos: number;
  ancho: 1 | 2 | 3;
  k: "boca" | "puerta" | "brecha" | "secreta" | "agua";
  hp: number;
  /** Lo sabemos: la secreta nunca hasta que alguien la descubre (eso lo decide la guerra); lo demás, si la vimos. */
  sabida: boolean;
}

export interface PlazaDeGuerra {
  map: GameMap;
  era: number;
  cultura: number;
  entradas: EntradaGuerra[];
  muros: { pos: number; hp: number; almenas: boolean }[];
  corazon: number;
  casas: { puerta: number; adentro: Int32Array; viven: number }[];
  puestos: { pos: number; k: "vigia" | "torre" | "puerta" | "ronda" }[];
  botin: { pos: number; k: "comida" | "piedra" | "mineral" | "obra"; n: number }[];
  cautivos: number;
  agua: number[];
  respiraderos: number[];
  gente: { adultos: number; pelean: number; ninos: number; viejos: number; heridos: number };
  llegada: { borde: 0 | 1 | 2 | 3; pos: number }[];
  /** El plano entero (casas con su estado, sala honda, trazado), por si la guerra quiere más. */
  plano: PlanoCiudad;
}

/** Aguante de la muralla y de la puerta por era (en golpes de ariete; tabla del contrato, [M]). */
export const HP_MURO = [4, 8, 14, 24] as const;
export const HP_PUERTA = [4, 6, 10, 16] as const;
const porEra = (t: readonly number[], era: number) => t[Math.max(0, Math.min(t.length - 1, era))];

/** La ciudad del clan `c` para pelear en ella hoy (ver arriba). */
export function plazaDeGuerra(sim: Sim, c: number, llegan = 0): PlazaDeGuerra | null {
  const e = entradaDe(sim, c);
  const w = worldOf(sim);
  const f = vecinosOf(sim)?.ficha(c);
  if (!e || !w || !f || e.ruina) return null;
  const p = levantarCiudad(e);
  const L = LADO;
  const vista = f.v !== undefined;
  const entradas: EntradaGuerra[] = p.entradas.map((x) => ({
    pos: x.pos,
    ancho: Math.max(1, Math.min(3, x.ancho)) as 1 | 2 | 3,
    k: x.k,
    hp: x.k === "puerta" && !x.rota ? porEra(HP_PUERTA, e.era) : 0,
    sabida: x.k !== "secreta" && vista,
  }));
  const hpm = porEra(HP_MURO, e.era);
  const muros = p.muralla.map((pos) => ({ pos, hp: hpm, almenas: e.era >= 3 }));
  const casas = p.casas
    .filter((q) => q.estado === EstadoCasa.Viva)
    .map((q) => {
      const a: number[] = [];
      for (let j = 1; j < 4; j++) for (let i = 1; i < 4; i++) a.push((q.y + j) * L + q.x + i);
      return { puerta: q.puerta, adentro: Int32Array.from(a), viven: q.viven };
    });
  const puestos: PlazaDeGuerra["puestos"] = p.torres.map((pos) => ({ pos, k: "torre" as const }));
  for (const x of p.entradas) if (x.k === "puerta" && !x.rota) puestos.push({ pos: x.pos, k: "puerta" });
  // De dónde llega la colonia: el borde que mira hacia ella, y los dos de al lado.
  const cl = w.world.clans[c];
  const dx = w.x - cl.x, dy = w.y - cl.y;
  const principal: 0 | 1 | 2 | 3 = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 0 : 1;
  const medio = (b: number) => (b === 0 ? L >> 1 : b === 1 ? (L - 1) * L + (L >> 1) : b === 2 ? (L >> 1) * L : (L >> 1) * L + L - 1);
  const lados: (0 | 1 | 2 | 3)[] = principal < 2 ? [principal, 2, 3] : [principal, 0, 1];
  const llegada = lados.map((borde) => ({ borde, pos: medio(borde) }));
  const adultos = w.pop[c * 3 + 1];
  return {
    map: p.map,
    era: e.era,
    cultura: c + 1,
    entradas,
    muros,
    corazon: p.plaza,
    casas,
    puestos,
    botin: p.honda.botin,
    cautivos: -1,
    agua: p.map.tiles[p.pozo] === Tile.Water ? [p.pozo] : [],
    respiraderos: p.honda.respiraderos,
    gente: { adultos, pelean: defensores(adultos, llegan), ninos: w.pop[c * 3], viejos: w.pop[c * 3 + 2], heridos: 0 },
    llegada,
    plano: p,
  };
}

/**
 * Traduce las casillas de una huella a lo roto por índices (sin levantar el mapa entero: solo la planta y la muralla
 * de la ficha). Muralla → `Muro` (índice del anillo); un paso de calle o la casilla de al lado → `Puerta`; el borde o
 * el interior de una casa → `Casa`; lo demás (túneles, muros bajos, el nivel 1) → `Tunel`. Lo quemado dentro de una
 * casa la quema; afuera es `Ceniza`.
 */
export function huellaARoto(sim: Sim, hu: HuellaDeGuerra): EntradaRota[] {
  const w = worldOf(sim);
  const f = vecinosOf(sim)?.ficha(hu.ciudad);
  if (!w || !f) return [];
  const t = trazado(semillaCiudad(w.world.seed, hu.ciudad));
  const nMur = f.m ? Math.max(1, Math.min(48, f.m[1])) : 0;
  const mur = nMur ? muralla(t, nMur) : null;
  const par = parcelas(t, nMur, mur);
  const L = LADO, plano = L * L;
  const now = sim.tick;
  const anillo = new Map<number, number>();
  mur?.muros.forEach((i, j) => anillo.set(i, j));
  const paso = new Map<number, number>();
  for (const q of mur?.pasos ?? []) for (const n of [q.pos, q.pos - 1, q.pos + 1, q.pos - L, q.pos + L]) if (!paso.has(n)) paso.set(n, q.calle);
  const casaDe = (i: number) => {
    const x = i % L, y = Math.floor(i / L);
    for (let k = 0; k < Math.min(48, par.length); k++) if (x >= par[k].x && x < par[k].x + 5 && y >= par[k].y && y < par[k].y + 5) return k;
    return -1;
  };
  const out: EntradaRota[] = [];
  for (const { pos } of hu.roto) {
    if (pos < 0) continue;
    if (pos < plano && anillo.has(pos)) out.push([Roto.Muro, anillo.get(pos)!, now]);
    else if (pos < plano && paso.has(pos)) out.push([Roto.Puerta, paso.get(pos)!, now]);
    else if (pos < plano && casaDe(pos) >= 0) out.push([Roto.Casa, casaDe(pos), now]);
    else out.push([Roto.Tunel, pos, now]);
  }
  for (const pos of hu.quemado) {
    if (pos < 0 || pos >= plano) continue;
    const k = casaDe(pos);
    out.push(k >= 0 ? [Roto.Casa, k, now] : [Roto.Ceniza, pos, now]);
  }
  return out;
}

/** Contrato con la guerra: aplica lo que devolvió la batalla (ver arriba). Devuelve lo roto que se anotó. */
export function aplicarHuella(sim: Sim, hu: HuellaDeGuerra): EntradaRota[] {
  const v = vecinosOf(sim);
  if (!v || !v.ficha(hu.ciudad)) return [];
  const roto = huellaARoto(sim, hu);
  v.aplicarRoto(hu.ciudad, roto, hu.muertos, hu.huyeron, hu.cautivos);
  return roto;
}
