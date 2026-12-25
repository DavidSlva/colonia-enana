/**
 * Los cinco medidores de la sociedad (docs/diseno.md, "Cómo ocurre una transición"), normalizados 0..100 con las
 * metas de la era actual (src/content/eras.ts). Cada medidor se arma con partes que dicen de dónde sale cada punto
 * ("+18 hogueras encendidas (2 de 3)"), más lo que suman o restan las decisiones de las crisis (MODIFICADORES).
 *
 * Costo: un recorrido de los colonos N0 (habilidades, etapa de la vida, nacidos en la colonia) y uno de las muertes
 * guardadas, sin escribir nada en la simulación: se puede llamar desde la vista sin cambiar la partida. El módulo lo
 * llama una vez por día. Pesos de cada parte (de 100): energía = comida 20 + hogueras 30 + combustible 5 + excedente 45
 * (sin ningún año con excedente no llega al umbral 60: lo que ata es el excedente, no que se acabe la leña);
 * población = enanos 50 + lugar 20 + nacidos 30; instituciones = especialistas 40 + relatos 20 + saber de costumbres 40;
 * estabilidad = ánimo 50 + días sin hambre 25 + calma 25 (menos muertes y crisis). Lee las métricas del motor de eventos tal como quedaron en su última medición.
 */
import type { Sim } from "../sim";
import type { EventsCtx } from "../events/ctx";
import type { EraDef } from "../../content/eras";
import { MEDIDOR_LABEL, MODIFICADORES, RITMO_ERAS, NOTA_EXCEDENTE, RACIONES_EXCEDENTE } from "../../content/eras";
import { MEDIDORES, type Medidor, type MedidorView, type SaberApi, type EraId } from "../saber/api";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { stoneAgeOf } from "../systems/stoneage";
import { People, DEATH_CAUSES } from "../people/people";
import { NUM_SKILLS } from "../systems/worktypes";
import { SKILLS } from "../people/api";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { potenciaDe, potenciaPorEnano } from "../industria/api";

/** Oficios que dan comida (los demás hacen "especialistas que no producen comida"). */
const FOOD_SKILLS = new Set(["agricultura", "cocina", "combate", "pesca"].map((s) => (SKILLS as readonly string[]).indexOf(s)));
/** Nivel desde el que un oficio cuenta como especialidad, y desde el que un enano es maestro (sin módulo del saber). */
const SPECIALIST_LEVEL = 5;
const MASTER_LEVEL = 10;
/**
 * Claves del saber (src/content/saber.ts, `unlocks`) que cuentan como instituciones: contar, ritos, consejo,
 * calendario y almacén común. Una clave que el contenido no tenga simplemente no suma.
 */
const INSTITUTION_KEYS = ["conteo", "ritos", "consejo", "calendario", "almacen"] as const;
const OLD_AGE = (DEATH_CAUSES as readonly string[]).indexOf("vejez");

/**
 * Fase 7b (DREV-02, decisión "Fase 7b, tramo 2"): la era es del pueblo. Lo que suman las OTRAS ciudades (las que
 * duermen, por su resumen): gente, comida, nacidos y saberes. Instituciones y estabilidad son de la principal: si se
 * mira otra ciudad, llegan como los midió la principal la última vez que estuvo despierta (`inst`, `estab`).
 * Lo pone src/core/ciudades (solo con más de una ciudad); sin él, todo como antes.
 */
export interface PuebloMedida {
  ciudades: number;
  pop: number;
  food: number;
  born: number;
  /** Ids de saberes que se saben en alguna otra ciudad. */
  saber: readonly string[];
  inst?: number;
  estab?: number;
}
export const puebloDe = new WeakMap<object, () => PuebloMedida | null>();

/** Lo que se midió (también lo usan las crisis para saber cuál aprieta más). */
export interface RawState {
  /** Fase 7b: lo que suman las otras ciudades del pueblo (si hay más de una). */
  pueblo?: PuebloMedida;
  pop: number;
  n0: number;
  food: number;
  lit: number;
  hearths: number;
  fuel: number;
  free: number;
  born: number;
  adults: number;
  specialists: number;
  elders: number;
  stories: number;
  mood: number;
  crisis: number;
  hungerFree: number;
  recentDeaths: number;
  farms: number;
  /** Saberes con riesgo 2 (un solo portador o en peligro), si hay módulo del saber. */
  fragile: number;
}

export function emptyRaw(): RawState {
  return { pop: 0, n0: 0, food: 0, lit: 0, hearths: 0, fuel: 0, free: 0, born: 0, adults: 0, specialists: 0, elders: 0, stories: 0, mood: 0, crisis: 0, hungerFree: 0, recentDeaths: 0, farms: 0, fragile: 0 };
}

const part = (got: number, full: number, max: number): number => (full <= 0 ? max : Math.max(0, Math.min(max, Math.floor((got * max) / full))));
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Lo que suman los enanos y los nacidos al medidor de población (lugar para todos: 20). */
export const PESO_ENANOS = 50;
export const PESO_NACIDOS = 30;
const ERA_SHORT: Partial<Record<EraId, string>> = {
  piedra_viva: "Piedra Viva", asentamiento: "era del Asentamiento", bronce_runas: "era del Bronce",
  // Eras jugables (2026-12-25).
  hierro_reinos: "era del Hierro", gremios: "era de los Gremios", polvora_imprenta: "era de la Pólvora",
  vapor: "era del Vapor", rayo: "era del Rayo", estrellas_profundas: "era de las Estrellas Profundas",
};

/** Mide la colonia (solo lectura). */
export function measureRaw(sim: Sim, ctx: EventsCtx, saber: SaberApi | null): RawState {
  const r = emptyRaw();
  const m = ctx.metrics;
  r.pop = m.get("poblacion");
  r.n0 = m.rosterN;
  r.food = Math.max(0, Math.floor(sim.stock.food));
  const sa = stoneAgeOf(sim);
  if (sa) {
    r.hearths = sa.hearthPos.length;
    for (let h = 0; h < sa.hearthFuel.length; h++) if (sa.hearthFuel[h] > 0) r.lit++;
    r.fuel = Math.max(0, Math.floor(sa.fuel));
  }
  r.free = m.get("lugar_libre");
  r.mood = m.get("animo_medio");
  r.crisis = m.get("en_crisis");
  r.hungerFree = m.get("dias_sin_hambre");
  r.farms = m.get("huertos");
  const people = sim.people instanceof People ? sim.people : null;
  if (people) {
    for (let k = 0; k < m.rosterN; k++) {
      const p = m.rosterPerson[k];
      if (p < 0 || p >= people.count) continue;
      if (people.mother[p] > 0) r.born++;
      const stage = people.lifeStage(p);
      if (stage === 0) continue;
      r.adults++;
      if (stage === 2) r.elders++;
      // REV5-02: especialista = tiene un oficio que no da comida (nivel >= 5), aunque también cultive o cace.
      // Antes contaba solo su mejor oficio, y el que además araba dejaba de contar sin que se viera por qué.
      for (let sk = 0; sk < NUM_SKILLS; sk++) {
        if (!FOOD_SKILLS.has(sk) && people.skillLevel(p, sk) >= SPECIALIST_LEVEL) {
          r.specialists++;
          break;
        }
      }
    }
  }
  r.stories = ctx.lore ? ctx.lore.countStories("cualquiera") : 0;
  const since = sim.tick - RITMO_ERAS.ventanaMuertes * TICKS_PER_DAY;
  ctx.st.deaths.forEach((t, p) => {
    if (t < since) return;
    if (people && p < people.count && people.deathCause[p] === OLD_AGE) return;
    r.recentDeaths++;
  });
  if (saber) {
    if (saber.atRisk) r.fragile = saber.atRisk().length;
    else for (const v of saber.views().known) if (v.state === 2 && v.risk === 2) r.fragile++;
  }
  const pb = puebloDe.get(sim)?.();
  if (pb && pb.ciudades > 0) r.pueblo = pb;
  return r;
}

/** Maestros de oficio vivos (sin módulo del saber, el conocimiento se mide por ellos). */
function masters(sim: Sim, ctx: EventsCtx): number {
  const people = sim.people instanceof People ? sim.people : null;
  if (!people) return 0;
  const m = ctx.metrics;
  let n = 0;
  for (let k = 0; k < m.rosterN; k++) {
    const p = m.rosterPerson[k];
    if (p < 0 || p >= people.count) continue;
    for (let sk = 0; sk < NUM_SKILLS; sk++)
      if (people.skillLevel(p, sk) >= MASTER_LEVEL) {
        n++;
        break;
      }
  }
  return n;
}

/** Hitos cumplidos (sin módulo del saber, cuentan como "saber de instituciones"). */
function hitos(ctx: EventsCtx): number {
  let n = 0;
  for (const id of ctx.st.done) if (id.startsWith("hito_")) n++;
  return n;
}

/** Los cinco medidores de la era `def` (en el orden de MEDIDORES). */
export function measureMeters(sim: Sim, ctx: EventsCtx, saber: SaberApi | null, def: EraDef, raw: RawState): MedidorView[] {
  const g = def.metas;
  const pop = Math.max(1, raw.pop);
  const out: MedidorView[] = [];
  const reasons: Record<Medidor, { label: string; value: number; max?: number; nota?: string }[]> = { energia: [], poblacion: [], conocimiento: [], instituciones: [], estabilidad: [] };
  /** Un ajuste (solo si pesa algo). */
  const add = (k: Medidor, label: string, value: number) => {
    if (value !== 0) reasons[k].push({ label, value });
  };
  /** Una parte con máximo (REV5-03: va siempre, aunque valga 0, para que se vea lo que falta). */
  const part2 = (k: Medidor, label: string, value: number, max: number) => {
    reasons[k].push({ label, value, max });
  };

  // Energía por enano: comida guardada, hogueras encendidas, combustible y años con excedente.
  const pb = raw.pueblo;
  const popT = pop + (pb?.pop ?? 0);
  const foodT = raw.food + (pb?.food ?? 0);
  const foodDays = Math.floor(foodT / popT);
  part2("energia", `comida guardada${pb ? " del pueblo" : ""} (${foodDays} de ${g.diasComida} días por enano)`, part(foodT, popT * g.diasComida, 20), 20);
  const need = Math.max(1, Math.ceil(raw.pop / g.enanosPorHoguera));
  // Eras jugables (regla 12 de "Agua, viento y energía"): desde el Vapor, la potencia de la red (11a, más lo que
  // sumen 11c y 11g y lo que entrega la red de la 10d) pesa 20 de los 30 de las hogueras, con la causa de la red.
  const pot = g.potenciaPorEnano ? potenciaDe(sim) : null;
  const hog = pot ? 10 : 30;
  part2("energia", `hogueras encendidas (${raw.lit} de ${need})`, part(raw.lit, need, hog), hog);
  if (pot && g.potenciaPorEnano) {
    const pe = potenciaPorEnano(pot.n, pop);
    part2("energia", `potencia de la red (${pe} de ${g.potenciaPorEnano} por enano${pot.causa ? `; ${pot.causa}` : ""})`, part(pot.n, pop * g.potenciaPorEnano, 20), 20);
  }
  part2("energia", `combustible (${raw.fuel} de ${pop * g.combustiblePorEnano})`, part(raw.fuel, pop * g.combustiblePorEnano, 5), 5);
  const surplus = ctx.st.surplusYears;
  part2("energia", `años con excedente (${surplus} de ${g.aniosExcedente})`, part(surplus, g.aniosExcedente, 45), 45);
  // Cabos de la fase 8: cuándo y cómo se cuentan (el director, al cerrar cada año, con la comida de esta ciudad).
  reasons.energia[reasons.energia.length - 1].nota = NOTA_EXCEDENTE(
    RACIONES_EXCEDENTE,
    Math.floor(raw.food / pop),
    Math.max(1, Math.ceil((TICKS_PER_YEAR - (sim.tick % TICKS_PER_YEAR)) / TICKS_PER_DAY)),
  );

  // Sin ningún fuego encendido, la energía vale la mitad: sin fuego no hay excedente que sostenga quedarse.
  if (raw.lit === 0 && !(pot && pot.n > 0)) {
    let e = 0;
    for (const r of reasons.energia) e += r.value;
    add("energia", "ningún fuego encendido", -Math.ceil(e / 2));
  }

  // Población y densidad.
  const popPueblo = raw.pop + (pb?.pop ?? 0);
  part2("poblacion", pb ? `enanos del pueblo (${popPueblo} de ${g.poblacion}; ${pb.pop} en otras ciudades)` : `enanos (${raw.pop} de ${g.poblacion})`, part(popPueblo, g.poblacion, PESO_ENANOS), PESO_ENANOS);
  if (raw.free >= 0) part2("poblacion", "lugar para todos", 20, 20);
  else part2("poblacion", `hacinados (faltan ${-raw.free} lugares)`, clamp(20 + 4 * raw.free, 0, 20), 20);
  const bornT = raw.born + (pb?.born ?? 0);
  part2("poblacion", `nacidos en la colonia (${bornT} de ${g.nacidos})`, part(bornT, g.nacidos, PESO_NACIDOS), PESO_NACIDOS);

  // Conocimiento: descubrimientos clave (o maestros de oficio si no hay módulo del saber).
  if (saber) {
    for (const [era, w] of Object.entries(g.claves) as [EraId, number][]) {
      const kc = saber.keyCount(era);
      // Fase 7b: un saber clave que solo se sabe en otra ciudad también cuenta (el pueblo lo sabe).
      let extra = 0;
      if (pb) for (const id of new Set(pb.saber)) if (!saber.has(id) && DESCUBRIMIENTOS.some((d) => d.id === id && d.era === era && d.key)) extra++;
      const known = Math.min(kc.total, kc.known + extra);
      part2("conocimiento", `saberes clave de la ${ERA_SHORT[era] ?? era} (${known} de ${kc.total}${extra ? `; ${extra} en otras ciudades` : ""})`, part(known, kc.total, w), w);
    }
  } else {
    const ms = masters(sim, ctx);
    part2("conocimiento", `maestros de oficio (${ms} de ${g.maestros})`, part(ms, g.maestros, 100), 100);
  }

  // Complejidad institucional: especialistas que no producen comida, tradición y saber de instituciones.
  const specGoal = Math.max(1, Math.ceil((Math.max(1, raw.adults) * g.especialistasPct) / 100));
  part2("instituciones", `especialistas (${raw.specialists} de ${specGoal})`, part(raw.specialists * 100, Math.max(1, raw.adults) * g.especialistasPct, 40), 40);
  part2("instituciones", `relatos vivos (${raw.stories} de ${g.relatos})`, part(raw.stories, g.relatos, 20), 20);
  if (saber) {
    let inst = 0;
    for (const k of INSTITUTION_KEYS) if (saber.unlocked(k)) inst++;
    part2("instituciones", `instituciones sabidas (${inst} de ${g.saberInstitucional})`, part(inst, g.saberInstitucional, 40), 40);
  } else {
    const h = hitos(ctx);
    part2("instituciones", `hitos cumplidos (${h} de ${g.saberInstitucional * 3})`, part(h, g.saberInstitucional * 3, 40), 40);
  }

  // Estabilidad: ánimo, hambre, muertes y crisis.
  part2("estabilidad", `ánimo medio (${raw.mood > 0 ? "+" : ""}${raw.mood})`, clamp(raw.mood + 30, 0, 50), 50);
  part2("estabilidad", `días sin hambre (${raw.hungerFree} de ${g.diasSinHambre})`, part(raw.hungerFree, g.diasSinHambre, 25), 25);
  const dPen = 8 * raw.recentDeaths;
  const cPen = 4 * raw.crisis;
  const calm = 25;
  if (dPen === 0 && cPen === 0) part2("estabilidad", "sin muertes ni crisis", calm, calm);
  else {
    part2("estabilidad", "calma", calm, calm);
    const dv = -Math.min(calm, dPen);
    add("estabilidad", `${s(raw.recentDeaths, "muerte", "muertes")} este mes`, dv);
    add("estabilidad", s(raw.crisis, "enano en crisis", "enanos en crisis"), -Math.min(calm + dv, cPen));
  }

  // Lo que pesan las decisiones (banderas con días).
  for (const md of MODIFICADORES) if (ctx.flag(md.bandera)) add(md.medidor, md.etiqueta, md.valor);

  // Fase 7b: instituciones y estabilidad son de la principal (si se mira otra ciudad, como las midió la principal).
  if (pb?.inst !== undefined) reasons.instituciones = [{ label: "como en la ciudad principal", value: pb.inst }];
  if (pb?.estab !== undefined) reasons.estabilidad = [{ label: "como en la ciudad principal", value: pb.estab }];

  for (const id of MEDIDORES) {
    const rs = reasons[id];
    let v = 0;
    for (const r of rs) v += r.value;
    rs.sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || (a.label < b.label ? -1 : 1));
    out.push({ id, label: MEDIDOR_LABEL[id], value: clamp(v, 0, 100), threshold: def.umbral[id], floor: def.piso[id], reasons: rs });
  }
  return out;
}
