/**
 * MD1: las ofensas medidas en el juego (docs/diseno.md, "Las diez esferas como dios", "Lo ofende"). Cada una se lee de
 * lo que ya existe, en el momento en que pasa (ningún barrido del mapa):
 *  - piedra: Demoler (o cavar) lo pulido o grabado (envuelve `construir.demolido` y `construir.excavado`);
 *  - fuego: la hoguera del clan que se apaga (las hogueras de `stoneage`);
 *  - muerte: un muerto sin tumba más de tres días (los cadáveres y `EventsState.deaths`);
 *  - profundidad: cavar solo bajo el nivel seis; montaña: cavar de noche (quien cava, en una pasada de pocos ticks);
 *  - hongos: comerse la semilla (envuelve `huertos.answer`);
 *  - cielo: dormir arriba sin techo (`EventsState.sleep`);
 *  - sueño: reclutar o mandar a alguien que duerme (envuelve `sim.apply` de esas órdenes, solo para mirar antes);
 *  - profanación: quitar el altar de un dios despierto (envuelve `sociedad.quitarRito`).
 * Agua (ensuciar el agua de beber) y oscuridad (matar a una criatura de lo oscuro) quedan para cuando haya con qué
 * medirlas (la vista de sitio y las criaturas): hoy no se ofenden nunca.
 *
 * Todo esto corre solo con un dios despierto de esa esfera: sin dioses, los envoltorios llaman al original y nada más.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { Mark } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { isNightTick } from "../systems/tuning";
import { ESFERAS, type Esfera } from "../../content/types";
import type { OfensaG } from "./estado";
import type { Dioses } from "./index";
import type { SystemsState } from "../systems/state";
import { construirOf } from "../systems/construir";
import { stoneAgeOf } from "../systems/stoneage";
import { huertosOf } from "../systems/huertos";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";

const DIA = TICKS_PER_DAY;
/** Cada cuánto se mira quién cava (8 veces por día). */
const PASADA = TICKS_PER_DAY / 8;
const HONDO_Z = 6;
const MUERTO_DIAS = 3;
const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "Alguien");

/** ¿Hay un dios despierto cuya esfera principal es `e`? */
function hay(mod: Dioses, e: Esfera): boolean {
  if (!mod.st.dioses.length) return false;
  const idx = ESFERAS.indexOf(e);
  const lo = mod.lore;
  return mod.st.dioses.some((d) => d.despierto >= 0 && lo?.st.spirits[d.espiritu]?.es[0] === idx);
}

function hogueraEncendida(sim: Sim): boolean {
  const sa = stoneAgeOf(sim);
  if (!sa) return false;
  for (let h = 0; h < sa.hearthFuel.length; h++) if (sa.hearthFuel[h] > 0) return true;
  return false;
}

/** Cadáveres sin tumba hace más de MUERTO_DIAS días: [persona, días]. */
function sinTumba(sim: Sim): [number, number][] {
  const ev = eventsOf(sim);
  if (!ev) return [];
  const ag = sim.agents;
  const out: [number, number][] = [];
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] !== Activity.Dead) continue;
    const p = ag.nameId[a];
    const t = ev.ctx.st.deaths.get(p);
    if (p < 0 || t === undefined) continue;
    const dias = Math.floor((sim.tick - t) / DIA);
    if (dias > MUERTO_DIAS) out.push([p, dias]);
  }
  return out;
}

/** Quienes durmieron arriba la última vez (EventsState.sleep: 1 superficie). */
function arriba(sim: Sim): number[] {
  const ev = eventsOf(sim);
  if (!ev) return [];
  const out: number[] = [];
  const ag = sim.agents;
  for (const [a, v] of ev.ctx.st.sleep) if (v === 1 && a < ag.count && ag.activity[a] !== Activity.Dead && ag.tier[a] === Tier.Detailed) out.push(ag.nameId[a]);
  return out;
}

/** ¿Sigue la causa de una ofensa? (para "Arreglarlo": si ya no sigue, se salda). Pura. */
export function causaSigue(mod: Dioses, o: OfensaG): boolean {
  const sim = mod.sim;
  const dia = mod.dia;
  switch (o.k) {
    case "fuego": return !hogueraEncendida(sim);
    case "muerte": return sinTumba(sim).length > 0;
    case "cielo": return arriba(sim).length > 0;
    case "montana": return mod.st.noche[0] >= dia - 1;
    case "profundidad": return mod.st.hondo[0] >= dia - 1;
    case "piedra": {
      const c = construirOf(sim);
      return !(o.casilla !== undefined && o.casilla >= 0 && c?.pulida(o.casilla));
    }
    case "profanacion": return !mod.altarDe(o.dios);
    case "hongos": return (huertosOf(sim)?.bancales.length ?? 0) === 0;
    case "voto": return true;
    default: return false;
  }
}

export function instalarOfensas(mod: Dioses, sim: Sim, sys: SystemsState | null): void {
  // Piedra: demoler o cavar lo pulido o grabado.
  const co = construirOf(sim);
  if (co) {
    const dem = co.demolido.bind(co);
    co.demolido = (i: number, a: number) => {
      const era = hay(mod, "piedra") && (co.pulida(i) || !!co.grabado(i));
      dem(i, a);
      if (era) mod.ofenderOrden("piedra", `Se demolió lo ${co.grabado(i) ? "grabado" : "pulido"}.`.replace("lo  ", "lo "), sim.agents.nameId[a] ?? -1, i);
    };
    const exc = co.excavado.bind(co);
    co.excavado = (tile: number, i: number, mat: number) => {
      const era = hay(mod, "piedra") && (co.pulida(i) || !!co.grabado(i));
      exc(tile, i, mat);
      if (era) mod.ofenderOrden("piedra", "Se cavó una pared pulida.", -1, i);
    };
  }
  // Profanación: quitar el altar de un dios despierto.
  const so = sociedadOf(sim);
  if (so) {
    const quitar = so.quitarRito.bind(so);
    so.quitarRito = (pos: number) => {
      const e = mod.espirituDeAltar(pos);
      const despierto = e >= 0 && mod.despierto(e);
      const ok = quitar(pos);
      if (ok && despierto) {
        mod.st.profanados.push([pos, tintaDe(mod.nombre(e)), sim.tick + 60 * DIA]);
        if (mod.st.profanados.length > 8) mod.st.profanados.shift();
        mod.ofenderDios(e, "profanacion", `Se quitó el altar de ${mod.nombre(e)} sin rito de despedida.`, -1, pos, true);
        const d = mod.diosDe(e);
        if (d && d.templo) mod.avatar(d, "profanado");
      }
      return ok;
    };
  }
  // Hongos: comerse la semilla (la carta de la semilla de los huertos).
  const hu = huertosOf(sim);
  if (hu) {
    const ans = hu.answer.bind(hu);
    hu.answer = (card: number, option: number) => {
      const era = hay(mod, "hongos") && card === (hu as unknown as { seedCard: number }).seedCard && option !== 2;
      ans(card, option);
      if (era) mod.ofenderOrden("hongos", "Se comieron la semilla.", -1);
    };
  }
  // Sueño: reclutar o mandar a quien duerme (se mira antes de la orden; la orden sigue igual).
  const apply = sim.apply.bind(sim);
  sim.apply = (cmd: Command) => {
    let dormia = -1;
    if ((cmd.type === "draft" && cmd.on) || cmd.type === "order" || cmd.type === "move") {
      const a = cmd.agent;
      if (a >= 0 && a < sim.agents.count && sim.agents.activity[a] === Activity.Sleeping && hay(mod, "sueno")) dormia = sim.agents.nameId[a];
    }
    apply(cmd);
    if (dormia >= 0) mod.ofenderOrden("sueno", `Se despertó a ${nombre1(sim, dormia)} para mandarlo.`, dormia);
  };
  // Lo que se mira unas veces por día: fuego, muertos, quien cava (solo, hondo, de noche), quien duerme arriba.
  sim.addSystem({
    name: "dioses-ofensas",
    period: PASADA,
    offset: 71,
    run: () => {
      if (!mod.st.dioses.length) return;
      const dia = mod.dia;
      const st = mod.st;
      if (hay(mod, "fuego")) {
        const ahora = hogueraEncendida(sim) ? 1 : 0;
        if (st.fuegoAyer === 1 && ahora === 0) mod.ofender("fuego", "Se dejó morir la hoguera del clan.", -1);
        st.fuegoAyer = ahora;
      }
      if (hay(mod, "muerte"))
        for (const [p, d] of sinTumba(sim))
          if (!st.muertos.includes(p)) {
            st.muertos.push(p);
            if (st.muertos.length > 32) st.muertos.shift();
            mod.ofender("muerte", `${nombre1(sim, p)} lleva ${d} días sin tumba.`, -1);
          }
      if (hay(mod, "cielo") && st.intemperie !== dia && sim.tick % DIA < PASADA) {
        const ps = arriba(sim);
        if (ps.length) {
          st.intemperie = dia;
          mod.ofender("cielo", ps.length === 1 ? `${nombre1(sim, ps[0])} durmió arriba sin techo.` : `${ps.length} durmieron arriba sin techo.`, ps[0]);
        }
      }
      const montana = hay(mod, "montana") && isNightTick(sim.tick) && st.noche[0] !== dia;
      const hondo = hay(mod, "profundidad") && st.hondo[0] !== dia;
      if ((montana || hondo) && sys) cavan(mod, sim, sys, montana, hondo);
    },
  });
}

/** Quien cava ahora: de noche (montaña) o solo bajo el nivel seis (lo hondo). */
function cavan(mod: Dioses, sim: Sim, sys: SystemsState, noche: boolean, hondo: boolean): void {
  const ag = sim.agents;
  const m = sim.map;
  ag.tierLists();
  const dia = mod.dia;
  for (let k = 0; k < ag.n0Count; k++) {
    const a = ag.n0[k];
    if (ag.activity[a] !== Activity.Working) continue;
    const id = ag.job[a];
    if (id < 0) continue;
    const kind = sys.jobs.kind[id];
    if (kind !== Mark.Dig && kind !== Mark.Stair) continue;
    const p = ag.nameId[a];
    if (noche && mod.st.noche[0] !== dia) {
      mod.st.noche = [dia, p];
      mod.ofender("montana", `${nombre1(sim, p)} cavó de noche.`, p, ag.pos[a]);
    }
    const z = m.zOf(ag.pos[a]);
    if (hondo && mod.st.hondo[0] !== dia && z >= HONDO_Z) {
      let solo = true;
      for (let j = 0; j < ag.n0Count && solo; j++) {
        const b = ag.n0[j];
        if (b === a || ag.activity[b] === Activity.Dead) continue;
        const q = ag.pos[b];
        if (m.zOf(q) === z && Math.max(Math.abs(m.xOf(q) - m.xOf(ag.pos[a])), Math.abs(m.yOf(q) - m.yOf(ag.pos[a]))) <= 5) solo = false;
      }
      if (solo) {
        mod.st.hondo = [dia, p];
        mod.ofender("profundidad", `${nombre1(sim, p)} cavó solo en lo hondo.`, p, ag.pos[a]);
      }
    }
  }
}

import { tintaDe } from "./api";
