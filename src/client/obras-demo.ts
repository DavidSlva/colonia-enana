/**
 * Fase 6a-2 (REV6A-13): los casos de `?demo=obras` para revisar la pantalla sin jugar días (corre en el worker). No es
 * parte del juego: arma el caso en la partida abierta, que no se guarda distinta de cualquier otra.
 *
 * Casos: "fantasma" (todos piden lugar ya), "tallado" (alguien pide su rincón), "dia" (avanza un día), "bajo" (una
 * galería con hoguera en el nivel −1: rincones y nichos), "union" o "nicho" (dos se juntan: mudanza al nicho y la
 * crónica del estreno), "muerte" ("Aquí dormía" en un nicho compartido), "prohibido" (todo "No aquí": el aviso sin
 * sitio), "hoguera" (una galería sin fuego pide hoguera con su carta) y "asino" (los jergones pasan a pedido).
 * Fase 6a, tramo 2: "calidad" (la galería con el fuego, sin camas, con estantes, vasijas y horno: la cocina completa
 * y su tramo; los enanos quedan adentro para llevar la cámara) y "taller" (el rincón de tallado hecho, con su grado y lo que le falta).
 *
 * Deja en `obras.anuncio` la casilla del caso: tocar la línea de la barra lleva ahí, como en el juego (REV6A-10).
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { Activity } from "../core/agents";
import { TICKS_PER_DAY } from "../core/calendar";
import { obrasOf, NOCHES_SUELO, NOCHES_CORRO } from "../core/systems/obras";
import { systemsState } from "../core/systems";
import { kill } from "../core/systems/needs";
import { stoneAgeOf } from "../core/systems/stoneage";
import { saberOf } from "../core/saber";
import { ObraTipo } from "../content/obras";
import { RelKind } from "../core/people/data";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_HORNO } from "../core/systems/vista";

interface ObDemo {
  ensure(): void;
  fresh(a: number): void;
  suelo: Uint8Array;
  corro: Uint8Array;
  planificar(): void;
  reparto(): void;
  tallas: Map<number, number>;
  proponer(): boolean;
  proponerHoguera(): boolean;
  hogNoches: Map<number, number>;
  prohibidas: Set<number>;
  obras: { pos: number; tipo: number; dueno: number; camas: number[]; estado: number; rollo: number[] }[];
  anuncio: string;
  anuncioPos: number;
  camaDe(a: number): number;
  version: number;
}

interface PeopleDemo {
  livingPartner(p: number): number;
  formCouple(p: number, q: number): void;
  lifeStage(p: number): number;
  setRelation(a: number, b: number, kind: RelKind, opinion: number): void;
}

function steps(sim: Sim, n: number): void {
  for (let k = 0; k < n; k++) sim.step();
}

function grant(sim: Sim, keys: string[]): void {
  const sab = saberOf(sim);
  if (!sab) return;
  const was = sab.unlocked.bind(sab);
  sab.unlocked = (k: string) => keys.includes(k) || was(k);
}

/** Todos durmieron en la piedra: piden lugar en la próxima vuelta. */
function sinLugar(sim: Sim, ob: ObDemo): void {
  ob.ensure();
  for (let a = 0; a < sim.agents.count; a++) {
    ob.fresh(a);
    ob.suelo[a] = NOCHES_SUELO;
  }
}

/** Una hoguera en suelo libre a 2–7 casillas de `p` (si no hay ninguna en ese nivel). */
function hogueraCerca(sim: Sim, p: number): void {
  const st = stoneAgeOf(sim);
  if (!st) return;
  const m = sim.map;
  const x0 = m.xOf(p),
    y0 = m.yOf(p),
    z0 = m.zOf(p);
  if (st.hearthPos.some((h) => m.zOf(h) === z0)) return;
  const n0 = st.hearthPos.length;
  for (let r = 2; r < 8 && st.hearthPos.length === n0; r++)
    for (let dy = -r; dy <= r && st.hearthPos.length === n0; dy++)
      for (let dx = -r; dx <= r && st.hearthPos.length === n0; dx++) {
        if (!m.inBounds(x0 + dx, y0 + dy, z0) || m.tiles[m.idx(x0 + dx, y0 + dy, z0)] !== Tile.Open) continue;
        sim.stock.stone += 10;
        sim.apply({ type: "hearth", x: x0 + dx, y: y0 + dy, z: z0 });
      }
  st.fuel += 60;
  for (let h = 0; h < st.hearthFuel.length; h++) st.hearthFuel[h] = Math.max(st.hearthFuel[h], 300);
}

/**
 * Una galería de 11 × 5 en el nivel −1, bajo el primero de la colonia, con todos adentro (sin caminos ni trabajos) y,
 * si `fuego`, la hoguera al centro. Devuelve el centro.
 */
function galeria(sim: Sim, fuego: boolean): number {
  const m = sim.map;
  const ag = sim.agents;
  const st = systemsState(sim);
  const p0 = ag.pos[0];
  const cx = Math.max(8, Math.min(m.w - 9, m.xOf(p0))),
    cy = Math.max(6, Math.min(m.h - 7, m.yOf(p0)));
  const z = Math.min(1, m.d - 1);
  for (let y = cy - 4; y <= cy + 4; y++)
    for (let x = cx - 7; x <= cx + 7; x++) {
      const i = m.idx(x, y, z);
      const borde = y < cy - 2 || y > cy + 2 || x < cx - 5 || x > cx + 5;
      if (borde) {
        if (m.tiles[i] !== Tile.Rock) m.setTile(i, Tile.Rock);
      } else if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
    }
  let k = 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.activity[a] === Activity.Dead) continue;
    if (st) {
      const id = ag.job[a];
      if (id >= 0 && st.jobs.claim[id] === a) st.jobs.unclaim(id);
      st.extra.clearPath(a);
    }
    ag.job[a] = -1;
    ag.activity[a] = Activity.Idle;
    ag.pos[a] = m.idx(cx - 5 + (k % 11), cy - 2 + (Math.floor(k / 11) % 5), z);
    k++;
  }
  m.version++;
  const c = m.idx(cx, cy, z);
  if (fuego) {
    const sa = stoneAgeOf(sim);
    sim.stock.stone += 10;
    sim.apply({ type: "hearth", x: cx, y: cy, z });
    if (sa) {
      sa.fuel += 60;
      for (let h = 0; h < sa.hearthFuel.length; h++) sa.hearthFuel[h] = Math.max(sa.hearthFuel[h], 300);
    }
  }
  return c;
}

/** Dos adultos sin pareja forman pareja (colonos). */
function juntar(sim: Sim): [number, number] | null {
  const people = sim.people as unknown as PeopleDemo | null;
  if (!people) return null;
  const ag = sim.agents;
  const solos: number[] = [];
  for (let a = 0; a < ag.count && solos.length < 2; a++)
    if (ag.activity[a] !== Activity.Dead && people.livingPartner(ag.nameId[a]) < 0 && people.lifeStage(ag.nameId[a]) !== 0) solos.push(a);
  if (solos.length < 2) return null;
  const [p, q] = [ag.nameId[solos[0]], ag.nameId[solos[1]]];
  people.setRelation(p, q, RelKind.Pareja, 80);
  people.setRelation(q, p, RelKind.Pareja, 80);
  people.formCouple(p, q);
  return [solos[0], solos[1]];
}

function anunciar(sim: Sim, ob: ObDemo, pos: number, texto: string): void {
  ob.anuncio = texto;
  ob.anuncioPos = pos;
  ob.version++;
  sim.say(texto);
}

export function demoObras(sim: Sim, caso: string): void {
  const ob = obrasOf(sim) as unknown as ObDemo | undefined;
  if (!ob) return;
  ob.ensure();
  const day = TICKS_PER_DAY;
  if (caso === "fantasma") {
    sinLugar(sim, ob);
    ob.planificar();
  } else if (caso === "tallado") {
    grant(sim, ["tallar"]);
    if (sim.agents.count) hogueraCerca(sim, sim.agents.pos[0]);
    ob.tallas.set(sim.agents.nameId[0], 5);
    ob.proponer();
  } else if (caso === "dia") steps(sim, day);
  else if (caso === "bajo") {
    galeria(sim, true);
    sinLugar(sim, ob);
    ob.planificar();
    steps(sim, Math.floor(day / 2));
    const n = ob.obras.find((o) => o.tipo === ObraTipo.Nicho);
    if (n) anunciar(sim, ob, n.camas[0], "Demo: rincones y nichos bajo tierra. Toca aquí para ir.");
  } else if (caso === "union" || caso === "nicho") {
    // Bajo tierra, cada uno en su lugar; luego dos se juntan: piden su nicho y se mudan.
    galeria(sim, true);
    sinLugar(sim, ob);
    ob.planificar();
    steps(sim, 3 * day);
    const par = juntar(sim);
    if (par) {
      ob.corro[par[0]] = NOCHES_CORRO;
      ob.corro[par[1]] = NOCHES_CORRO;
      for (let a = 0; a < sim.agents.count; a++) if (ob.camaDe(a) < 0) ob.suelo[a] = NOCHES_SUELO;
      ob.planificar();
      steps(sim, 3 * day);
      ob.reparto();
      const c = ob.camaDe(par[0]);
      if (c >= 0) anunciar(sim, ob, c, "Demo: la pareja estrena su nicho. Toca aquí para ir.");
    }
  } else if (caso === "muerte") {
    galeria(sim, true);
    sinLugar(sim, ob);
    const par = juntar(sim);
    ob.planificar();
    steps(sim, 4 * day);
    ob.reparto();
    const st = systemsState(sim);
    const a = par ? par[1] : 0;
    const c = ob.camaDe(a);
    if (st && c >= 0) {
      kill(sim, st, a, "accidente");
      ob.reparto();
      anunciar(sim, ob, c, "Demo: Aquí dormía. Toca aquí para ir.");
    }
  } else if (caso === "prohibido") {
    const m = sim.map;
    const z = sim.agents.count ? m.zOf(sim.agents.pos[0]) : 0;
    const P = m.w * m.h;
    for (let i = z * P; i < (z + 1) * P; i++) ob.prohibidas.add(i);
    ob.version++;
    sinLugar(sim, ob);
    ob.planificar();
  } else if (caso === "hoguera") {
    grant(sim, ["hogueras"]);
    if (sim.agents.count) hogueraCerca(sim, sim.agents.pos[0]);
    const c = galeria(sim, false);
    ob.hogNoches.set(sim.map.zOf(c), 9);
    ob.proponerHoguera();
  } else if (caso === "calidad") {
    // La galería con el fuego y sin camas (todos duermen en otro lado): la cocina, con estantes, vasijas y horno.
    const c = galeria(sim, true);
    const vi = vistaOf(sim) as unknown as { poner(t: number, pos: number, n?: number): unknown; objetoEn(i: number): unknown } | undefined;
    const m = sim.map;
    const libre = (dx: number, dy: number) => {
      const i = c + dx + dy * m.w;
      return m.tiles[i] === Tile.Open && !vi?.objetoEn(i) ? i : -1;
    };
    const sitio = (pref: [number, number][]) => pref.map(([x, y]) => libre(x, y)).find((i) => i >= 0) ?? -1;
    if (vi) {
      for (const [t, pref] of [
        [OBJ_ESTANTES, [[-4, -2], [-5, -2], [-4, 2]]],
        [OBJ_VASIJAS, [[-3, -2], [-5, -1], [-3, 2]]],
        [OBJ_HORNO, [[2, 0], [2, 1], [-2, 0]]],
      ] as [number, [number, number][]][]) {
        const i = sitio(pref);
        if (i >= 0) vi.poner(t, i, 4);
      }
    }
    sim.stock.food = Math.max(sim.stock.food, 100);
    ob.version++;
  } else if (caso === "taller") {
    grant(sim, ["tallar"]);
    galeria(sim, true);
    ob.tallas.set(sim.agents.nameId[0], 9);
    ob.proponer();
    const card = sim.cards.find((k) => k.source === "obras:tallado");
    if (card) sim.apply({ type: "choose", card: card.id, option: 0 });
    sim.stock.stone += 20;
    for (let d = 0; d < 8 && (ob as unknown as { tall: { estado: number } | null }).tall?.estado !== 2; d++) steps(sim, day);
    const t = (ob as unknown as { tall: { pos: number } | null }).tall;
    if (t) anunciar(sim, ob, t.pos, "Demo: el rincón de tallado y lo que le falta. Toca aquí para ir.");
  } else if (caso === "asino") {
    sinLugar(sim, ob);
    ob.planificar();
    const j = ob.obras.find((o) => o.tipo === ObraTipo.Jergon);
    if (j) sim.apply({ type: "obra", pos: j.pos, act: "asino" });
  }
}
