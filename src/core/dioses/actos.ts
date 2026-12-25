/**
 * MD1: lo que hacen los dioses en el mundo (docs/diseno.md, "Las diez esferas como dios"): favores, castigos espejo,
 * milagros, antojos y regalos de doble filo. Cada uno toca lo que ya existe (ánimo, descansos, hogueras, bancales,
 * la roca, las cuencas por `st.arcano`) dentro de los rangos de siempre: nada crea comida, piedra, mineral ni piezas,
 * y nada mata (cimiento 16; el castigo de la roca evacúa antes de cerrar, como el derrumbe de siempre).
 * Todo en enteros, con el azar de "dioses-actos" (favores, castigos) o "dioses-antojo" (lo desquiciado).
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { ESFERAS, type Esfera } from "../../content/types";
import { ANTOJOS, DIOSES_MD1, DIOS_ESFERAS } from "../../content/dioses";
import type { Eslabon } from "./api";
import type { DiosG, OfensaG } from "./estado";
import type { Dioses } from "./index";
import { esEsferaDeEra, favorEra, castigoEra, milagroEra } from "./eras";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { evacuate } from "../events/mapfx";
import { stoneAgeOf } from "../systems/stoneage";
import { huertosOf, Peste, PesteEtapa } from "../systems/huertos";
import { aguaOf } from "../systems/agua";
import { exteriorOf } from "../exterior";

const DIA = TICKS_PER_DAY;
const HAMBRE = 140; // como HUNGRY_AT de events/metrics.ts
const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "Alguien");

export interface Crisis {
  /** La crisis que permite la súplica, o null. */
  cual: "hambre" | "peste" | "hueste" | "sequia" | null;
  porque: string;
  peste: boolean;
  sequia: boolean;
  muerte: boolean;
}

/** Personas N0 vivas (en orden). */
function vivos(sim: Sim): number[] {
  const ag = sim.agents;
  ag.tierLists();
  const out: number[] = [];
  for (let k = 0; k < ag.n0Count; k++) {
    const a = ag.n0[k];
    if (ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.push(ag.nameId[a]);
  }
  return out.sort((x, y) => x - y);
}

/** ¿Hay una crisis de las que piden súplica? (hambre, peste en todos los bancales, hueste a la vista, sequía). Pura. */
export function crisisDe(mod: Dioses): Crisis {
  const sim = mod.sim;
  const ag = sim.agents;
  let pob = 0;
  let hambre = 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
    pob++;
    if (ag.tier[a] === Tier.Detailed && ag.hunger[a] >= HAMBRE) hambre++;
  }
  const out: Crisis = { cual: null, porque: "", peste: false, sequia: false, muerte: false };
  const h = huertosOf(sim);
  if (h && h.bancales.length) {
    let con = 0;
    for (const b of h.bancales) if (b.pest !== Peste.Ninguna) con++;
    out.peste = con > 0;
    if (con === h.bancales.length && con >= 2) {
      out.cual = "peste";
      out.porque = `Hay peste en los ${con} bancales.`;
    }
  }
  const ag2 = aguaOf(sim);
  if (ag2) for (let b = 0; b < ag2.dry.length; b++) if (ag2.dry[b]) out.sequia = true;
  const ev = eventsOf(sim);
  if (ev) for (const [, t] of ev.ctx.st.deaths) if (sim.tick - t < 10 * DIA) out.muerte = true;
  if (pob > 0 && (sim.stock.food < 3 * pob || hambre * 3 >= Math.max(1, vivos(sim).length))) {
    out.cual = "hambre";
    out.porque = `Quedan ${Math.floor(sim.stock.food)} raciones para ${pob}; ${hambre} pasan hambre.`;
  } else if (!out.cual && exteriorOf(sim)?.huestes.some((q) => q.e === 2 || q.e === 3)) {
    out.cual = "hueste";
    out.porque = "Hay una hueste a la vista de la colonia.";
  } else if (!out.cual && out.sequia && ag2 && ag2.dry.every((x) => x === 1)) {
    out.cual = "sequia";
    out.porque = "Todas las cuencas están secas.";
  }
  return out;
}

function ctxDe(mod: Dioses) {
  return eventsOf(mod.sim)?.ctx ?? null;
}

function animo(mod: Dioses, ps: readonly number[], label: string, v: number, ticks: number): void {
  const ctx = ctxDe(mod);
  if (!ctx) return;
  for (const p of ps) addMoodThought(ctx, p, label.slice(0, 40), v, Math.max(1, ticks));
}

function descanso(mod: Dioses, p: number, ticks: number, motivo: string): void {
  const ctx = ctxDe(mod);
  if (!ctx || p < 0) return;
  ctx.st.rests.set(p, { u: mod.sim.tick + Math.max(1, ticks), m: motivo.slice(0, 120) });
}

const escala = (n: number, pct: number) => Math.max(1, Math.round((n * pct) / 100));

/** La casilla más cercana a `c0` (mismo nivel, ±1) que cumple `ok`, en un radio. -1 si nada. */
function cercana(sim: Sim, c0: number, r: number, ok: (i: number) => boolean, dz = 1): number {
  const m = sim.map;
  if (c0 < 0) return -1;
  const x0 = m.xOf(c0);
  const y0 = m.yOf(c0);
  const z0 = m.zOf(c0);
  let best = -1;
  let bd = 1e9;
  for (let z = Math.max(0, z0 - dz); z <= Math.min(m.d - 1, z0 + dz); z++)
    for (let y = Math.max(0, y0 - r); y <= Math.min(m.h - 1, y0 + r); y++)
      for (let x = Math.max(0, x0 - r); x <= Math.min(m.w - 1, x0 + r); x++) {
        const i = m.idx(x, y, z);
        if (!ok(i)) continue;
        const d = (x - x0) ** 2 + (y - y0) ** 2 + (z - z0) ** 2 * 4;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
  return best;
}

/** Dónde obra el dios: su altar, o el centro de la colonia (la primera persona viva). */
function lugarDe(mod: Dioses, d: DiosG): number {
  const al = mod.altarDe(d.espiritu);
  if (al) return al.pos;
  const ag = mod.sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) return ag.pos[a];
  return -1;
}

/** "La roca que se cierra" y "el temblor": una casilla de un fondo de saco cerca de la ofensa vuelve a ser roca. */
function cerrarRoca(mod: Dioses, c0: number): number {
  const sim = mod.sim;
  const m = sim.map;
  const plane = m.w * m.h;
  const rocas = (i: number) => {
    const x = m.xOf(i);
    const y = m.yOf(i);
    let n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) n++;
      else if (m.tiles[i - x - y * m.w + xx + yy * m.w] === Tile.Rock) n++;
    }
    return n;
  };
  const i = cercana(sim, c0, 6, (j) => j >= plane && m.tiles[j] === Tile.Open && m.marks[j] === 0 && rocas(j) >= 3, 0);
  if (i < 0) return -1;
  const ctx = ctxDe(mod);
  m.setTile(i, Tile.Rock);
  m.clearMark(i);
  if (ctx) {
    evacuate(ctx, new Set([i]));
    ctx.metrics.markDirty();
  }
  return i;
}

/** La veta (o lo que esconde la roca abajo) más cercana: se ve (una luz en la vista y la casilla en la barra). */
function mostrar(mod: Dioses, d: DiosG, abajo: boolean): { que: string; lugar: number } {
  const sim = mod.sim;
  const m = sim.map;
  const c0 = lugarDe(mod, d);
  if (c0 < 0) return { que: fill(DIOSES_MD1.nadaVisto, { dios: mod.nombre(d.espiritu) }), lugar: -1 };
  const base = abajo ? Math.min(m.d - 1, m.zOf(c0) + 1) : m.zOf(c0);
  const c1 = m.idx(m.xOf(c0), m.yOf(c0), base);
  const i = cercana(sim, c1, 12, (j) => m.tiles[j] === Tile.Ore || (abajo && m.tiles[j] === Tile.Water), abajo ? 1 : 0);
  if (i < 0) return { que: fill(DIOSES_MD1.nadaVisto, { dios: mod.nombre(d.espiritu) }), lugar: -1 };
  const dist = Math.max(Math.abs(m.xOf(i) - m.xOf(c0)), Math.abs(m.yOf(i) - m.yOf(c0)));
  mod.luz(d.espiritu, i, TICKS_PER_SEASON, ESFERAS.indexOf(abajo ? "profundidad" : "piedra"));
  return { que: fill(abajo ? DIOSES_MD1.abajoVisto : DIOSES_MD1.vetaVista, { n: dist }), lugar: i };
}

function hogueras(sim: Sim, f: (h: number, fuel: number) => number): number {
  const sa = stoneAgeOf(sim);
  if (!sa) return 0;
  let n = 0;
  for (let h = 0; h < sa.hearthFuel.length; h++) {
    const v = f(h, sa.hearthFuel[h]);
    if (v !== sa.hearthFuel[h]) n++;
    sa.hearthFuel[h] = Math.max(0, v);
  }
  return n;
}

/** El favor de una esfera (`mult` 2 para el generoso que da de más). */
export function aplicarFavor(mod: Dioses, d: DiosG, esf: Esfera, mult: number, quien: number): { que: string; lugar: number } {
  const sim = mod.sim;
  const N = mod.nombre(d.espiritu);
  const fieles = mod.fieles(d.espiritu);
  const def = DIOS_ESFERAS[esf];
  const T = DIOSES_MD1.animo;
  const dur = TICKS_PER_SEASON * mult;
  void quien;
  if (esEsferaDeEra(esf)) return favorEra(mod, d, esf, mult); // MD7
  switch (esf) {
    case "piedra":
      return mostrar(mod, d, false);
    case "profundidad":
      return mostrar(mod, d, true);
    case "fuego": {
      const n = hogueras(sim, (_h, f) => (f > 0 ? f + (DIA / 2) * mult : f));
      return { que: n ? def.favor.texto : `${def.favor.texto} Hoy no había hoguera encendida.`, lugar: -1 };
    }
    case "muerte":
      animo(mod, fieles, T.buenMorir, 3, dur);
      return { que: def.favor.texto, lugar: -1 };
    case "agua":
      mod.efecto("cuenca", d.espiritu, dur, `${def.favor.nombre} de ${N}`);
      return { que: def.favor.texto, lugar: -1 };
    case "hongos": {
      const h = huertosOf(sim);
      let n = 0;
      let lugar = -1;
      if (h)
        for (const b of h.bancales) {
          if (n >= mult) break;
          if (b.pest !== Peste.Ninguna) {
            if (b.pStage === PesteEtapa.Brote) b.pStage = PesteEtapa.Senal;
            else {
              b.pest = Peste.Ninguna;
              b.pStage = PesteEtapa.Ninguna;
            }
            b.rMoho = 0;
            b.rMosq = 0;
            lugar = b.tiles[0] ?? -1;
            n++;
          }
        }
      if (!n && h) for (const b of h.bancales) (b.rMoho = Math.max(0, b.rMoho - 30)), (b.rMosq = Math.max(0, b.rMosq - 30));
      if (h) h.version++;
      return { que: n ? def.favor.texto : "Los bancales quedan más lejos de la peste esta estación.", lugar };
    }
    case "oscuridad":
      mod.efecto("esconde", d.espiritu, dur, `${def.favor.nombre} de ${N}`);
      animo(mod, fieles, T.guardado, 2, dur);
      return { que: def.favor.texto, lugar: -1 };
    case "cielo":
      mod.efecto("aviso", d.espiritu, dur, "*");
      return { que: def.favor.texto, lugar: -1 };
    case "montana":
      mod.efecto("derrumbe", d.espiritu, dur, `${def.favor.nombre}: ${N} sostuvo la roca.`);
      return { que: def.favor.texto, lugar: -1 };
    case "sueno":
      mod.efecto("aviso", d.espiritu, dur, "director");
      animo(mod, fieles, T.buenSueno, 2, DIA * 3 * mult);
      return { que: def.favor.texto, lugar: -1 };
  }
}

/** El castigo espejo, con su fuerza (`pct` de la dificultad). Local y reversible; nadie muere. */
export function aplicarCastigo(mod: Dioses, d: DiosG, esf: Esfera, o: OfensaG, pct: number): { que: string; lugar: number } {
  const sim = mod.sim;
  const def = DIOS_ESFERAS[esf];
  const T = DIOSES_MD1.animo;
  const todos = vivos(sim);
  const dias = (n: number) => escala(n, pct) * DIA;
  const lugar0 = o.casilla !== undefined && o.casilla >= 0 ? o.casilla : lugarDe(mod, d);
  if (esEsferaDeEra(esf)) return castigoEra(mod, d, esf, o, pct); // MD7
  switch (esf) {
    case "piedra":
    case "montana": {
      const i = cerrarRoca(mod, lugar0);
      if (i < 0) {
        animo(mod, todos, T.roca, -3, dias(2));
        return { que: `${def.castigo.texto} No había casilla suelta: queda el miedo.`, lugar: lugar0 };
      }
      animo(mod, todos, T.roca, -2, dias(2));
      return { que: def.castigo.texto, lugar: i };
    }
    case "fuego":
      hogueras(sim, () => 0);
      animo(mod, todos, T.frio, -2, dias(1));
      return { que: def.castigo.texto, lugar: -1 };
    case "muerte":
      animo(mod, todos, T.pesadillas, -4, dias(3));
      return { que: def.castigo.texto, lugar: -1 };
    case "profundidad": {
      const p = o.persona >= 0 ? o.persona : todos[0] ?? -1;
      descanso(mod, p, dias(1), DIOSES_MD1.descanso.aire);
      animo(mod, p >= 0 ? [p] : [], T.aire, -3, dias(2));
      return { que: def.castigo.texto, lugar: lugar0 };
    }
    case "agua":
      animo(mod, todos, T.agrio, -3, dias(3));
      return { que: def.castigo.texto, lugar: -1 };
    case "hongos": {
      const h = huertosOf(sim);
      const b = h?.bancales.find((x) => x.pest === Peste.Ninguna);
      if (b) {
        b.rMoho = 100; // la peste llega con su señal de siempre (huertos.ts, cimiento 20)
        if (h) h.version++;
        return { que: def.castigo.texto, lugar: b.tiles[0] ?? -1 };
      }
      animo(mod, todos, T.agrio, -2, dias(2));
      return { que: `${def.castigo.texto} No había bancal sano: queda el miedo.`, lugar: -1 };
    }
    case "oscuridad": {
      const p = o.persona >= 0 ? o.persona : todos.length ? todos[mod.actos.int(todos.length)] : -1;
      descanso(mod, p, dias(1), DIOSES_MD1.descanso.perdido);
      return { que: def.castigo.texto, lugar: -1 };
    }
    case "cielo":
      animo(mod, todos, T.rayo, -3, dias(2));
      return { que: def.castigo.texto, lugar: -1 };
    case "sueno":
      animo(mod, todos, T.sinSueno, -3, dias(3));
      return { que: def.castigo.texto, lugar: -1 };
  }
}

/** El milagro de la súplica (o lo que hace el avatar). Devuelve lo que pasó, en una línea. */
export function aplicarMilagro(mod: Dioses, d: DiosG, esf: Esfera): string {
  const sim = mod.sim;
  const N = mod.nombre(d.espiritu);
  const def = DIOS_ESFERAS[esf];
  animo(mod, vivos(sim), fill(DIOSES_MD1.animo.milagro, { dios: N }), 4, 5 * DIA);
  if (esEsferaDeEra(esf)) return milagroEra(mod, d, esf); // MD7
  switch (esf) {
    case "piedra":
      mod.efecto("derrumbe", d.espiritu, DIA, `${def.milagro.nombre}: ${N} sostuvo la roca.`);
      break;
    case "montana":
      mod.efecto("derrumbe", d.espiritu, TICKS_PER_SEASON, `${def.milagro.nombre}: ${N} cerró la grieta.`);
      break;
    case "fuego":
      hogueras(sim, (_h, f) => (f > 0 ? f + DIA : f));
      break;
    case "muerte": {
      const ctx = ctxDe(mod);
      if (ctx) {
        let peor = -1;
        for (const [p, inj] of ctx.st.injuries) if (inj.g === 1 && inj.u > sim.tick && (peor < 0 || (inj.w ?? 0) > (ctx.st.injuries.get(peor)?.w ?? 0))) peor = p;
        if (peor >= 0) {
          const inj = ctx.st.injuries.get(peor)!;
          ctx.st.injuries.set(peor, { g: 0, u: Math.min(inj.u, sim.tick + 2 * DIA) });
          return `${def.milagro.texto} ${nombre1(sim, peor)} sana.`;
        }
      }
      break;
    }
    case "agua":
    case "profundidad":
      mod.efecto("cuenca", d.espiritu, TICKS_PER_SEASON, `${def.milagro.nombre} de ${N}`);
      break;
    case "hongos": {
      const h = huertosOf(sim);
      if (h) {
        for (const b of h.bancales)
          if (b.pest !== Peste.Ninguna) {
            if (b.pStage === PesteEtapa.Brote) b.pStage = PesteEtapa.Senal;
            else {
              b.pest = Peste.Ninguna;
              b.pStage = PesteEtapa.Ninguna;
            }
          }
        h.version++;
      }
      break;
    }
    case "oscuridad":
      mod.efecto("esconde", d.espiritu, DIA, `${def.milagro.nombre} de ${N}`);
      break;
    case "cielo":
    case "sueno":
      mod.efecto("aviso", d.espiritu, TICKS_PER_SEASON, esf === "cielo" ? "*" : "director");
      break;
  }
  return def.milagro.texto;
}

/** El problema del regalo de doble filo (el favor ya se dio doble). Devuelve la línea de lo que pasó. */
export function aplicarDobleFilo(mod: Dioses, d: DiosG, esf: Esfera): string {
  const sim = mod.sim;
  const T = DIOSES_MD1.animo;
  switch (esf) {
    case "fuego": {
      const sa = stoneAgeOf(sim);
      if (sa && sa.fuel > 0) {
        const n = Math.max(1, Math.floor(sa.fuel / 3));
        sa.fuel -= n;
        return `Se quemaron ${n} de leña.`;
      }
      return "";
    }
    case "hongos":
      animo(mod, mod.fieles(d.espiritu), T.dobleFilo, -1, 5 * DIA);
      return "Hay que despejar el pasillo.";
    case "muerte":
    case "sueno":
    case "cielo":
      animo(mod, vivos(sim), T.dobleFilo, -2, 3 * DIA);
      return "";
    case "oscuridad": {
      const f = mod.fieles(d.espiritu);
      const p = f.length ? f[mod.antojo.int(f.length)] : -1;
      descanso(mod, p, DIA, DIOSES_MD1.descanso.perdido);
      return p >= 0 ? `${nombre1(sim, p)} no aparece en todo el día.` : "";
    }
    default:
      return "";
  }
}

/** Un antojo del caprichoso, armado desde el estado real (quien más le reza, la Voz). null si no cabe ninguno. */
export function aplicarAntojo(mod: Dioses, d: DiosG): { id: string; texto: string; persona: number; cadena: Eslabon[] } | null {
  const sim = mod.sim;
  const lo = mod.lore;
  if (!lo) return null;
  const f = mod.fieles(d.espiritu);
  let dev = -1;
  let p = -1;
  for (const q of f) if (lo.devotion(q) > dev) (dev = lo.devotion(q)), (p = q);
  const voz = mod.soc?.voz ?? -1;
  const cab = ANTOJOS.filter((a) => (a.texto.includes("{a.nombre}") ? p >= 0 || (a.id === "setas_cama" && voz >= 0) : true));
  if (!cab.length) return null;
  const a = cab[mod.antojo.int(cab.length)];
  const quien = a.id === "setas_cama" && voz >= 0 ? voz : p;
  const N = mod.nombre(d.espiritu);
  const texto = fill(a.texto, { dios: N, "a.nombre": nombre1(sim, quien) });
  const T = DIOSES_MD1.animo;
  const cadena: Eslabon[] = [];
  if (quien >= 0) cadena.push({ hecho: sim.tick, causa: quien === voz && a.id === "setas_cama" ? `${nombre1(sim, quien)} es la Voz.` : fill(DIOSES_MD1.porqueFe, { "a.nombre": nombre1(sim, quien) }) });
  switch (a.id) {
    case "canto":
      animo(mod, [quien], fill(T.canto, { dios: N }), 3, 3 * DIA);
      break;
    case "pozo_color":
      animo(mod, vivos(sim), T.pozoColor, -1, 5 * DIA);
      break;
    case "velar":
      descanso(mod, quien, 3 * DIA, fill(DIOSES_MD1.descanso.velar, { dios: N }));
      break;
    case "setas_cama":
      animo(mod, [quien], T.setas, -2, 5 * DIA);
      break;
    case "piedra_canta":
      animo(mod, vivos(sim), T.piedraCanta, -1, DIA);
      break;
    case "polillas":
      animo(mod, [quien], T.polillas, -1, 5 * DIA);
      break;
  }
  return { id: a.id, texto, persona: quien, cadena };
}
