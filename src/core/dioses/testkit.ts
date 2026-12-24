/**
 * MD1: partidas armadas para las pruebas de los dioses. `prepararDios` deja a un espíritu con doctrina, altar de
 * hace más de un año y creyentes fervientes; `sostener` le sube el favor cada día hasta que despierta (el favor de
 * la tradición baja solo 2 por día, y despertar pide 30 días con favor ≥ 30).
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { TICKS_PER_YEAR } from "../calendar";
import { ESFERAS, type Esfera } from "../../content/types";
import { loreOf } from "../lore";
import { sociedadOf } from "../sociedad";
import { worldCase, type ResumeCase } from "../testing/guardado";
import { TICKS_PER_DAY } from "../calendar";
import { DIOSES_MD1 } from "../../content/dioses";
import { diosesOf } from "./index";

const DIA = TICKS_PER_DAY;

/** Prepara al espíritu 0 (con `esfera` como principal, si se da). Devuelve su índice. Llamar antes del primer tick. */
export function prepararDios(sim: Sim, o: { esfera?: Esfera; favor?: number; templo?: boolean } = {}): number {
  const lo = loreOf(sim)!;
  const so = sociedadOf(sim)!;
  const e = 0;
  const sp = lo.st.spirits[e];
  if (o.esfera) {
    const idx = ESFERAS.indexOf(o.esfera);
    // Que la esfera sea solo suya (las demás la sueltan).
    for (const s of lo.st.spirits) s.es = s.es.filter((x) => x !== idx);
    sp.es = [idx, ...sp.es].slice(0, 3);
  }
  sp.fa = o.favor ?? 60;
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) lo.setDevotion(ag.nameId[a], 90);
  if (!so.credos.length) so.credos.push({ e, fuente: "El mito", manda: "se respeta la roca", desde: sim.tick - TICKS_PER_YEAR, profeta: -1, m: [], flojo: -1, ex: -1 });
  else so.credos[0].e = e;
  const m = sim.map;
  let pos = -1;
  const a0 = ag.pos[0];
  for (let r = 2; r < 12 && pos < 0; r++)
    for (let dy = -r; dy <= r && pos < 0; dy++)
      for (let dx = -r; dx <= r && pos < 0; dx++) {
        const x = m.xOf(a0) + dx;
        const y = m.yOf(a0) + dy;
        if (!m.inBounds(x, y, m.zOf(a0))) continue;
        const i = m.idx(x, y, m.zOf(a0));
        if (m.tiles[i] === Tile.Open && m.marks[i] === 0) pos = i;
      }
  so.ritos = [{ pos, k: 0, desde: sim.tick - TICKS_PER_YEAR - 1, templo: !!o.templo }];
  return e;
}

/** Cada día (antes del despertar): favor y devoción altos, como una colonia que lo sostiene. */
export function sostener(sim: Sim, e = 0, favor = 60): void {
  const lo = loreOf(sim);
  if (!lo) return;
  if (lo.st.spirits[e].fa < favor) lo.st.spirits[e].fa = favor;
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) lo.setDevotion(ag.nameId[a], 90);
}

/** T1: un dios del sueño sostenido hasta despertar; el día 34, enojado, una ofensa y un voto. */
export function casoT1(seed: number): ResumeCase {
  const base = worldCase(seed, 0, []);
  let e = 0;
  return {
    ...base,
    setup: (s) => {
      e = prepararDios(s, { esfera: "sueno" });
    },
    daily: (s, st) => {
      base.daily?.(s, st);
      const mod = diosesOf(s)!;
      const dia = Math.floor(s.tick / DIA) + 1;
      if (!mod.despierto(e)) sostener(s, e);
      if (dia === 34) {
        loreOf(s)!.st.spirits[e].fa = -45;
        mod.ofender("sueno", "Se despertó a alguien para mandarlo.", 0);
        mod.prometer(e, DIOSES_MD1.votoTemplo, 60, 0, "milagro");
      }
    },
    ticks: 40 * DIA,
    saves: [35 * DIA + 300, 37 * DIA],
    every: 50,
  };
}

