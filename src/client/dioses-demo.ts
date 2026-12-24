/**
 * "Magia y dioses", MD5, solo con `?demo=dioses` (`demoDioses(esfera?)` en la consola, en una partida empezada): con la
 * partida de verdad, prepara un espíritu con doctrina, un altar con templo de hace un año y creyentes fervientes (como
 * `prepararDios` de core/dioses/testkit.ts, sin traer el código de pruebas al worker), lo sostiene hasta que despierta
 * (~32 días de juego) y pone lo que la vista 3D tiene que mostrar (ficha de vista MD5 de docs/diseno.md): una columna
 * de luz, el avatar de su esfera, tres que usan lo arcano (ruega, vela y graba; uno con hondura 70), marcas en sus
 * cuatro tramos y una que late al revés, el lugar de poder de la semilla a la vista, un altar profanado y un desborde.
 * No mueve la cámara: dice dónde está el altar (lo usa `verAltar()` de demos.ts, solo si se lo llama). Cambia la partida.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../core/calendar";
import { Activity, Tier } from "../core/agents";
import { Tile } from "../core/map";
import { ESFERAS, type Esfera } from "../content/types";
import { loreOf } from "../core/lore";
import { sociedadOf } from "../core/sociedad";
import { diosesOf } from "../core/dioses";
import { magiaOf } from "../core/magia";
import { tintaDe } from "../core/dioses/api";
import { MARCA_TRAMOS, type MarcaK } from "../core/magia/api";
import { maldicionesOf } from "../core/dioses/maldiciones";
import { consagrar } from "../core/dioses/reliquias";
import { elaboracionOf } from "../core/elaboracion";
import { Forma, Grado, MAT_PIEDRA } from "../content/formas";
import { ollaPos } from "../core/magia/mezcla";
import { tumbas } from "../core/magia/callada";
import { vistaOf } from "../core/systems/vista";
import { stoneAgeSystemOf } from "../core/systems/stoneage";

const DIA = TICKS_PER_DAY;

export function demoDioses(sim: Sim, caso = ""): { dice: string; look: [number, number, number] | null } {
  const dz = diosesOf(sim), mg = magiaOf(sim), lo = loreOf(sim), so = sociedadOf(sim);
  if (!dz || !mg || !lo || !so) return { dice: "Sin dioses ni magia en esta partida.", look: null };
  const ag = sim.agents, m = sim.map;
  const vivos: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) vivos.push(a);
  if (vivos.length < 3) return { dice: "Hacen falta al menos tres colonos.", look: null };
  let d = dz.despiertos()[0];
  if (!d) {
    const esf: Esfera = (ESFERAS as readonly string[]).includes(caso) ? (caso as Esfera) : "piedra";
    const e = 0, sp = lo.st.spirits[e];
    const idx = ESFERAS.indexOf(esf);
    for (const s of lo.st.spirits) s.es = s.es.filter((x) => x !== idx);
    sp.es = [idx, ...sp.es].slice(0, 3);
    if (!so.credos.length) so.credos.push({ e, fuente: "El mito", manda: "se respeta la roca", desde: sim.tick - TICKS_PER_YEAR, profeta: -1, m: [], flojo: -1, ex: -1 });
    else {
      so.credos[0].e = e;
      so.credos.length = 1; // sin cisma: los fieles del segundo credo no cuentan para el primero
    }
    const pos = libreCerca(sim, ag.pos[vivos[0]], 2, 10);
    if (pos < 0) return { dice: "No hay lugar abierto para el altar.", look: null };
    so.ritos = [{ pos, k: 0, desde: sim.tick - TICKS_PER_YEAR - 1, templo: true }];
    for (let dia = 0; dia < 50 && !dz.despierto(e); dia++) {
      sp.fa = Math.max(sp.fa, 60);
      for (const a of vivos) if (ag.activity[a] !== Activity.Dead) lo.setDevotion(ag.nameId[a], 90);
      for (let t = 0; t < DIA; t++) sim.step();
    }
    d = dz.despiertos()[0];
    if (!d) return { dice: "El espíritu no despertó en 50 días.", look: null };
  }
  const e = d.espiritu;
  const al = dz.altarDe(e);
  if (!al) return { dice: "El dios despertó pero no tiene altar.", look: null };
  const ap = al.pos;
  const look: [number, number, number] = [m.xOf(ap), m.yOf(ap), m.zOf(ap)];
  // La luz que responde (tres días) y el avatar (un día; si le falta poder, igual: es la demo).
  dz.luz(e, ap, 3 * DIA, lo.st.spirits[e].es[0] ?? 0);
  dz.avatar(d, "templo");
  if (!(d.avatarHasta > sim.tick)) d.avatarHasta = sim.tick + DIA;
  // Un altar profanado a unas casillas (se ve en ruinas cinco días).
  const prof = libreCerca(sim, ap, 4, 9);
  if (prof >= 0) dz.st.profanados.push([prof, (tintaDe(lo.st.spirits[e].n) + 5) % 10, sim.tick + 5 * DIA]);
  // Tres que usan lo arcano junto al altar: ruega, vela (con hondura 70) y graba.
  mg.registrar();
  const N = dz.nombre(e);
  // Los tres más cerca del altar (nadie se mueve a la fuerza).
  const dist = (a: number) => Math.abs(m.xOf(ag.pos[a]) - look[0]) + Math.abs(m.yOf(ag.pos[a]) - look[1]) + 8 * Math.abs(m.zOf(ag.pos[a]) - look[2]);
  vivos.sort((a, b) => dist(a) - dist(b) || a - b);
  const p = (k: number) => ag.nameId[vivos[k % vivos.length]];
  mg.usar(p(0), 20, "ruego", N);
  mg.usar(p(1), 70, "vigilia", N);
  mg.usar(p(2), 25, "marca", "firmeza");
  // Marcas: las cinco clases, en sus cuatro tramos, una muerta y una que late al revés.
  const ks: MarcaK[] = ["firmeza", "frescor", "guarda", "calma", "hallazgo", "firmeza"];
  const gasto = [0, 30, 55, 80, MARCA_TRAMOS * 25, 10];
  let puestas = 0;
  for (let k = 0; k < ks.length; k++) {
    const i = junto_a_pared(sim, ap, 2, 9, mg.st.marcas.map((x) => x.i));
    if (i < 0) break;
    mg.st.marcas.push({ k: ks[k], i, c: 0, desgaste: gasto[k], autor: p(2), dia: mg.dia, id: mg.st.nextId++, vuelta: k === 5 ? mg.dia + 2 : -1, ...(k === 5 ? { invertida: true } : {}) });
    puestas++;
  }
  // El lugar de poder de la semilla, a la vista.
  if (mg.semilla.length) mg.lugarG(0).revelado = true;
  // Un desborde de la vigilia donde vela.
  mg.contarDesborde("vigilia", "vision_compartida", p(1), ag.pos[vivos[1 % vivos.length]], "Lo que vio en la vela lo vieron todos un momento.", ["hondura 70"]);
  const mas = demoCosturas(sim, e, vivos, look);
  mg.version++;
  dz.version++;
  return { dice: `${N} despierto; altar en (${look.join(", ")}). Luz, avatar, ${puestas} marcas, ${mg.semilla.length ? "un lugar de poder" : "sin lugar de poder"} y un desborde.${mas}`, look };
}

/**
 * MD5b: lo de MD3 y MD4 con sus propias APIs, para ver las costuras en 3D: una reliquia consagrada (una pieza de
 * maestro con nombre), tres malditos (desvelado, seco y mudado, este con su noche hoy: de noche anda como criatura),
 * la olla que silba sobre la primera hoguera con quien cuece (se aparta desde su tarjeta, o estalla en dos días con
 * una quemadura leve), unos ojos claros y la Callada: quien habla con un muerto en su tumba y un muerto que no se va.
 * Sin tumbas, pone dos montículos sin nombre junto al altar (solo se ven: no hay a quién hablarle de verdad).
 */
function demoCosturas(sim: Sim, e: number, vivos: number[], look: [number, number, number]): string {
  const md = maldicionesOf(sim), mg = magiaOf(sim)!, el = elaboracionOf(sim);
  const ag = sim.agents, m = sim.map;
  const p = (k: number) => ag.nameId[vivos[k % vivos.length]];
  const out: string[] = [];
  const ap = m.idx(look[0], look[1], look[2]);
  if (md && el) {
    const k = el.nueva(Forma.Hoz, MAT_PIEDRA, Grado.Maestro, null, p(3), 0, -1);
    el.nombrar(k, "maestro", p(3));
    if (consagrar(md, e, el.nid[k])) out.push("una reliquia");
    const ks = ["desvelado", "seco", "mudado"] as const;
    let n = 0;
    for (let j = 0; j < 3; j++) {
      const mm = md.maldecir(p(3 + j), e, "altar", "La demo de la vista.", false, 0, -1, "", ks[j]);
      if (mm && ks[j] === "mudado") mm.mudaDia = md.dia; // su noche es hoy: de noche anda como la criatura de su esfera
      if (mm) n++;
    }
    if (n) out.push(`${n} malditos (el mudado, de noche)`);
  }
  const md4 = mg.st.md4;
  // Sin hoguera, se arma una cerca del altar como la pediría el jugador (con su piedra y si saben encender fuego).
  if (ollaPos(mg) < 0) {
    const h = libreCerca(sim, ap, 3, 9);
    if (h >= 0) stoneAgeSystemOf(sim)?.buildHearth(m.xOf(h), m.yOf(h), m.zOf(h), false);
  }
  const op = ollaPos(mg);
  if (op >= 0) {
    md4.olla = { autor: p(6), pos: op, dia: mg.dia + 2, k: "ojo" };
    mg.usar(p(6), 15, "mezcla", "ojo");
    out.push("la olla que silba (Apartar la olla, en su tarjeta)");
  }
  md4.tomas.push({ p: p(7), k: "ojo", g: 2, autor: p(6), hasta: mg.dia + 5 });
  out.push("ojos claros");
  let ts = tumbas(mg).filter((t) => m.zOf(t.pos) === look[2]);
  const vi = vistaOf(sim);
  if (ts.length < 2 && vi) {
    for (let j = ts.length; j < 2; j++) {
      const pos = libreCerca(sim, ap, 3 + j, 9);
      if (pos >= 0) vi.tumba(pos, -1, p(8));
    }
    ts = [...ts, ...vi.objs.filter((o) => o.t === 20 && o.p < 0 && m.zOf(o.pos) === look[2]).map((o, j) => ({ pos: o.pos, m: -1 - j }))];
  }
  if (ts.length) {
    // Habla quien está más cerca de la tumba (nadie se mueve a la fuerza).
    const t0 = ts[0].pos;
    const cerca = (a: number) => Math.abs(m.xOf(ag.pos[a]) - m.xOf(t0)) + Math.abs(m.yOf(ag.pos[a]) - m.yOf(t0)) + 8 * Math.abs(m.zOf(ag.pos[a]) - m.zOf(t0));
    const h = ag.nameId[vivos.filter((_, j) => j >= 3 && j !== 6 && j !== 7).sort((a, b) => cerca(a) - cerca(b) || a - b)[0] ?? vivos[8 % vivos.length]];
    mg.usar(h, 20, "callada", "");
    mg.charla(h, ts[0].m, ts[0].pos);
    if (ts[1]) md4.noSeVan = [...md4.noSeVan, [ts[1].m, ts[1].pos, mg.dia + 5]];
    out.push(ts[1] ? "la Callada y un muerto que no se va" : "la Callada");
  }
  return out.length ? ` Y ${out.join(", ")}.` : "";
}

/** Una casilla abierta y sin marcas a distancia r0..r1 de i (en su nivel), o -1. */
function libreCerca(sim: Sim, i: number, r0: number, r1: number): number {
  const m = sim.map;
  const x0 = m.xOf(i), y0 = m.yOf(i), z = m.zOf(i);
  for (let r = r0; r <= r1; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx, y = y0 + dy;
        if (!m.inBounds(x, y, z)) continue;
        const j = m.idx(x, y, z);
        if (m.tiles[j] === Tile.Open && m.marks[j] === 0) return j;
      }
  return -1;
}

/** Una casilla abierta con pared al lado (para que la marca se vea grabada), sin repetir; si no hay, una abierta. */
function junto_a_pared(sim: Sim, i: number, r0: number, r1: number, usadas: number[]): number {
  const m = sim.map;
  const x0 = m.xOf(i), y0 = m.yOf(i), z = m.zOf(i);
  let suelta = -1;
  for (let r = r0; r <= r1; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx, y = y0 + dy;
        if (!m.inBounds(x, y, z)) continue;
        const j = m.idx(x, y, z);
        if (m.tiles[j] !== Tile.Open || m.marks[j] !== 0 || usadas.includes(j)) continue;
        const pared = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => m.inBounds(x + a, y + b, z) && m.tiles[m.idx(x + a, y + b, z)] === Tile.Rock);
        if (pared) return j;
        if (suelta < 0) suelta = j;
      }
  return suelta;
}
