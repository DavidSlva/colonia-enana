/**
 * Medir las pausas automáticas de una partida real (decisión "Solo lo importante pausa", 2026-12-18): la partida del
 * teléfono (lugar sugerido del mundo, 128×128×10, 7 fundadores) jugada con la estrategia scriptada o descuidada,
 * y en cada tick lo que haría la pantalla: `decidePause` con las cartas nuevas y los hechos, y el aviso de comida de
 * Pendientes (`foodWarning` + `foodPauses`, mirado cada 10 ticks como la foto del worker). Nadie responde las cartas:
 * es el peor caso, todas se eligen solas a los dos días.
 *
 * A 1× un día dura 120 s (TICKS_PER_DAY / BASE_TPS): 30 días por hora real, 5 días cada 10 minutos.
 */
import { Sim } from "../sim";
import { registerSystems } from "../systems";
import { TICKS_PER_DAY } from "../calendar";
import { Activity } from "../agents";
import { BASE_TPS } from "../protocol";
import { newStrategy, strategyDay, REAL_SITE } from "./estrategia";
import { newWorldChoice, siteAt } from "../world";
import { DEFAULT_AUTOPAUSE, decidePause, foodPauses, importantCard, type AutoPauseSettings, type PauseMode } from "../autopause";
import { foodWarning, type FoodStage } from "../../client/pending";

/** Días de juego por hora real a 1×. */
export const DIAS_POR_HORA = 3600 / (TICKS_PER_DAY / BASE_TPS);
/** Hambre crítica (la misma que cuenta el worker para Pendientes). */
const HUNGER_CRITICAL = 200;

export interface PausaVista {
  dia: number;
  /** Qué la pidió: "carta:<gravedad>[+op]:<source o título>", "muerte", "crisis" o "comida<etapa>". */
  que: string;
  titulo: string;
}

export interface MedidaModo {
  pausas: PausaVista[];
  /** Pausas por día de juego y por hora real a 1×. */
  porDia: number;
  porHora: number;
}

export interface MedidaPausas {
  seed: number;
  careless: boolean;
  dias: number;
  modos: Record<PauseMode, MedidaModo>;
  /** Lo importante que pasó (cartas de `importantCard`, comida en etapa 2, fin de capítulo), con su día. */
  importantes: PausaVista[];
  /** De esas, las que NO pausaron en cada modo (debe quedar vacío). */
  perdidas: Record<PauseMode, PausaVista[]>;
  /** Cartas con opciones que se eligieron solas (nadie responde) y las que esperaron respuesta. */
  porDefecto: number;
  conOpciones: number;
  /** Cartas que hablan de fiebre, frío o un ataque grave sin la `source` que las hace importantes (debe ser 0). */
  sinSource: number;
}

const settingsOf = (modo: PauseMode): AutoPauseSettings => ({ ...DEFAULT_AUTOPAUSE, modo });

/** Juega `dias` días y cuenta las pausas en los dos modos. */
export function medirPausas(seed: number, careless: boolean, dias: number): MedidaPausas {
  const ch = newWorldChoice(seed);
  const sg = ch.suggestions[seed % ch.suggestions.length];
  const sim = new Sim({ ...REAL_SITE, seed, site: siteAt(ch.world, sg.x, sg.y) });
  registerSystems(sim);
  const s = newStrategy();
  const modos: PauseMode[] = ["importante", "todo"];
  const pausas: Record<PauseMode, PausaVista[]> = { importante: [], todo: [] };
  const perdidas: Record<PauseMode, PausaVista[]> = { importante: [], todo: [] };
  const fw: Record<PauseMode, FoodStage> = { importante: 0, todo: 0 };
  const importantes: PausaVista[] = [];
  let last = -1;
  let porDefecto = 0;
  let conOpciones = 0;
  let sinSource = 0;
  for (let d = 0; d < dias; d++) {
    if (!careless || d === 0) strategyDay(sim, s);
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      const e0 = sim.events.length;
      sim.step();
      const fresh = e0 <= sim.events.length ? sim.events.slice(e0) : sim.events.slice();
      const nc = sim.cards.filter((c) => c.id > last);
      for (const c of nc) {
        last = Math.max(last, c.id);
        if (c.options.length) conOpciones++;
        if (/tiene fiebre|se está helando| hirió a /.test(c.title) && !importantCard(c)) sinSource++;
        if (importantCard(c)) importantes.push({ dia: d, que: `carta:${importantCard(c)}:${c.source ?? ""}`, titulo: c.title });
      }
      porDefecto += fresh.filter((e) => e.type === "default_choice").length;
      for (const m of modos) {
        const dec = decidePause(nc, fresh, settingsOf(m));
        if (dec?.pause) {
          const c = nc.find((k) => k.title === dec.reason);
          const que = c ? `carta:${c.gravity ?? "neutra"}${c.options.length ? "+op" : ""}:${c.source ?? c.title}` : fresh.some((e) => e.type === "death") ? "muerte" : "crisis";
          pausas[m].push({ dia: d, que, titulo: dec.reason });
        }
        for (const c of nc) if (importantCard(c) && !dec?.pause) perdidas[m].push({ dia: d, que: c.source ?? "", titulo: c.title });
      }
      if (t % 10 === 0) {
        const a = sim.agents;
        let hungry = 0;
        for (let i = 0; i < a.count; i++) if (a.tier[i] !== 0 && a.activity[i] !== Activity.Dead && a.hunger[i] >= HUNGER_CRITICAL) hungry++;
        for (const m of modos) {
          const w = foodWarning(fw[m], sim.stock.food, a.alive, hungry);
          fw[m] = w.warned;
          if (!w.warn) continue;
          if (m === "importante" && w.warned === 2) importantes.push({ dia: d, que: "comida2", titulo: "Casi sin comida" });
          if (foodPauses(w.warned, settingsOf(m))) pausas[m].push({ dia: d, que: `comida${w.warned}`, titulo: "Comida" });
          else if (w.warned === 2) perdidas[m].push({ dia: d, que: "comida2", titulo: "Casi sin comida" });
        }
      }
    }
  }
  const out = {} as Record<PauseMode, MedidaModo>;
  for (const m of modos) out[m] = { pausas: pausas[m], porDia: pausas[m].length / dias, porHora: (pausas[m].length / dias) * DIAS_POR_HORA };
  return { seed, careless, dias, modos: out, importantes, perdidas, porDefecto, conOpciones, sinSource };
}

/** Una línea por partida para el registro de las pruebas. */
export function lineaMedida(r: MedidaPausas): string {
  const i = r.modos.importante, t = r.modos.todo;
  return (
    `semilla ${r.seed} ${r.careless ? "descuidada" : "estrategia"}, ${r.dias} días: ` +
    `«Solo lo importante» ${i.pausas.length} pausas (${i.porHora.toFixed(1)}/h), «Preguntar todo» ${t.pausas.length} (${t.porHora.toFixed(1)}/h); ` +
    `${r.conOpciones} cartas con opciones, ${r.porDefecto} elegidas solas; importantes ${r.importantes.length}`
  );
}

/** Lo que más pausa, contado: "12 carta:mala+op:personal_pesadilla". */
export function resumenPausas(rs: readonly MedidaPausas[], modo: PauseMode): string[] {
  const n = new Map<string, number>();
  for (const r of rs) for (const p of r.modos[modo].pausas) n.set(p.que, (n.get(p.que) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`);
}
