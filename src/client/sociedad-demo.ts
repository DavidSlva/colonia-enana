/**
 * Fase 7, tramo 2: el caso de `?demo=sociedad` para revisar lo de la sociedad en el mapa y en el panel sin jugar
 * semanas (corre en el worker; no es parte del juego). Con la Voz ya elegida: la doctrina, un cisma con su carta, el
 * lugar del rito de cada credo, un pozo con la ronda del agua (sus turnos) y un pleito abierto por ese pozo. Devuelve
 * adónde mirar (la piedra del habla).
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { TICKS_PER_DAY } from "../core/calendar";
import { sociedadOf, RITO_PIDE } from "../core/sociedad";
import { loreOf } from "../core/lore";
import { aguaOf } from "../core/systems/agua";
import { CosaTipo, Causa } from "../content/sociedad";
import { leyesOf } from "../core/sociedad/leyes";
import { elaboracionOf } from "../core/elaboracion";
import { People } from "../core/people/people";
import { F, NUM_FACETS } from "../core/people/data";
import { Forma, Grado, MAT_PIEDRA } from "../content/formas";

export function demoSociedad(sim: Sim): [number, number, number] | null {
  const so = sociedadOf(sim);
  const lo = loreOf(sim);
  if (!so || !lo) return null;
  while ((so.voz < 0 || so.habla < 0) && sim.tick < 8 * TICKS_PER_DAY) sim.step();
  const ad = so.adultos();
  if (so.voz < 0 || ad.length < 5 || so.habla < 0) return null;
  const grupo = ad.filter((p) => p !== so.voz).slice(0, 3);
  for (const p of ad) lo.setDevotion(p, grupo.includes(p) ? 100 : 80);
  lo.patron = (p: number) => (grupo.includes(p) ? 1 : 0); // solo la demo: quién venera a quién
  // La doctrina (como la arma la pasada del día) y el cisma (con su carta).
  const x = so as unknown as { fuenteDe(e: number): { fuente: string; manda: string }; cisma(e: number, g: number[]): void };
  const f = x.fuenteDe(0);
  so.credos = [{ e: 0, fuente: f.fuente, manda: f.manda, desde: sim.tick, profeta: -1, m: [], flojo: -1, ex: -1 }];
  x.cisma(1, grupo);
  const m = sim.map;
  const h = so.habla;
  const hx = m.xOf(h), hy = m.yOf(h), z = m.zOf(h);
  const libre = (dx: number, dy: number): number => {
    for (let r = 0; r < 6; r++)
      for (let k = -r; k <= r; k++) {
        const xx = hx + dx + k, yy = hy + dy + r;
        if (!m.inBounds(xx, yy, z)) continue;
        const i = m.idx(xx, yy, z);
        if (m.walkable(i) && m.tiles[i] === Tile.Open && !m.marks[i] && i !== h) return i;
      }
    return -1;
  };
  so.ritoDias = [RITO_PIDE, RITO_PIDE];
  const r0 = libre(3, -1);
  if (r0 >= 0) so.ponerRito(r0);
  const r1 = libre(-4, 1);
  if (r1 >= 0) so.ponerRito(r1);
  // Un pozo con la ronda del agua y un pleito por él.
  const pz = libre(0, 3);
  if (pz >= 0) {
    aguaOf(sim)?.obras.pozos.push({ pos: pz, water: pz, depth: 1, done: 1 });
    so.ronda.on = true;
    so.ronda.desde = sim.tick - 3 * TICKS_PER_DAY;
    const id = so.nextCosa++;
    so.cosas.push({ id, t: CosaTipo.Pozo, pos: pz, d: -1, c: Causa.Cavo, desde: -1, u: [] });
    const a = ad.find((p) => p !== so.voz && !grupo.includes(p)) ?? ad[0];
    const b = grupo[0];
    const card = sim.addCard({
      title: "Pleito por el pozo",
      text: "Demo: dos piden el pozo.",
      options: ["Para uno", "Para el otro"],
      gravity: "neutra",
      cause: "Demo",
      source: "sociedad:pleito",
      personId: a,
      auto: 0,
    });
    so.pend.push({ tipo: "her", card, cosa: id, a, b, ca: "su pareja", cb: "lo trabajaba", muerto: ad[ad.length - 1], voz: false });
  }
  // Tramo 3: dos leyes que rigen (la piedra de las leyes), lo fino en manos de uno y la carta de la ley de lo fino.
  const le = leyesOf(sim);
  const el = elaboracionOf(sim);
  const pe = sim.people instanceof People ? sim.people : null;
  if (le && el && pe) {
    le.leyes.push({ id: "ronda", v: 0, desde: sim.tick, quien: "la Voz", causa: "rompieron la ronda del agua 2 veces en un mes", m0: 3, r: 1, c: 1, sc: 0, fx: 0, disp: sim.tick });
    const rico = grupo[1] ?? ad[1];
    el.dar(pe.agentOf[rico], Forma.Pico, MAT_PIEDRA, Grado.Fino);
    for (const p of ad) if (p !== rico) el.perder(pe.agentOf[p]);
    for (const p of ad.filter((q) => q !== rico && q !== so.voz).slice(0, 3)) pe.facet[p * NUM_FACETS + F.vanidad] = 90;
    le.ultimaProp = -TICKS_PER_DAY * 100;
    const x2 = le as unknown as { piedraDia(): void; proponer(a: number[]): void };
    x2.piedraDia();
    x2.proponer(so.adultos()); // la carta de tres toques de la ley de lo fino
    le.leyes.push({ id: "herencia", v: 1, desde: sim.tick, quien: "la Voz", causa: "dos pleitearon por el pozo", m0: 0, r: 0, c: 0, sc: 0, fx: 1, disp: sim.tick });
  }
  so.version++;
  return [hx, hy, z];
}
