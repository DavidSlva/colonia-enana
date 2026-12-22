/**
 * Fase 6g, tramo 1: el caso de `?demo=hecho` para revisar lo hecho a mano sin jugar días (corre en el worker). No es
 * parte del juego. Junto a la hoguera más vieja (o una nueva junto al primer colono): una fila de roca marcada para
 * cavar y seis mineros con picos distintos (obsidiana, cuarcita, piedra común, pulido; fino y de maestro; gastado,
 * por romperse y atado de nuevo), un séptimo con azada en un bancal, la repisa a medias, la fosa humeando con las
 * vasijas (una fina) y el montón de tiestos. Devuelve adónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile, Mark } from "../core/map";
import { Activity, Tier } from "../core/agents";
import { stoneAgeOf } from "../core/systems/stoneage";
import { vistaOf, OBJ_FOSA, OBJ_VASIJAS, OBJ_BANCO, OBJ_TINA, OBJ_TELAR, OBJ_MUEBLE, OBJ_NICHO } from "../core/systems/vista";
import { elaboracionOf, FL_PULIDA, FL_EXPEDICION, FL_RESINA, FL_FIRMA, MUEBLE, EXPUESTA } from "../core/elaboracion";
import { Forma, Grado, MAT_PIEDRA, MAT_PIEL, MAT_MADERA, MAT_CUERO, MAT_TELA, NUM_PTS } from "../content/formas";
import { HEARTH_COST } from "../core/systems/tuning";
import { saberOf } from "../core/saber";
import { obrasOf, ObraEstado, NOCHES_SUELO } from "../core/systems/obras";
import { ObraTipo } from "../content/obras";
import { DESCUBRIMIENTOS } from "../content/saber";

/** Índices de MATERIALES (src/content/formas.ts). */
const OBSIDIANA = 1, CUARCITA = 2;

export function demoHecho(sim: Sim): [number, number, number] | null {
  const el = elaboracionOf(sim);
  const sa = stoneAgeOf(sim);
  const vi = vistaOf(sim);
  if (!el || !sa || !vi) return null;
  const m = sim.map;
  const ag = sim.agents;
  const vivos: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) vivos.push(a);
  if (!vivos.length) return null;
  // La hoguera: la más vieja, o una nueva junto al primero.
  if (!sa.hearthPos.length) {
    const p = ag.pos[vivos[0]];
    sim.stock.stone += HEARTH_COST;
    sa.fuel += 20;
    sim.apply({ type: "hearth", x: m.xOf(p) + 1, y: m.yOf(p), z: m.zOf(p) });
    sim.step();
  }
  const h = sa.hearthPos[0];
  if (h === undefined) return null;
  const hx = m.xOf(h), hy = m.yOf(h), z = m.zOf(h);
  // La fila de roca (3 casillas al sur de la hoguera) con los mineros encima, cada uno frente a la suya.
  const y = hy + 3;
  const xs = [-5, -3, -1, 1, 3, 5].map((d) => hx + d).filter((x) => x > 0 && x < m.w - 1);
  for (const x of xs) {
    if (!m.inBounds(x, y, z) || !m.inBounds(x, y - 1, z)) continue;
    m.setTile(m.idx(x, y, z), Tile.Rock);
    if (m.tiles[m.idx(x, y - 1, z)] !== Tile.Open) m.setTile(m.idx(x, y - 1, z), Tile.Open);
  }
  for (const x of xs) sim.apply({ type: "designate", x0: x, y0: y, x1: x, y1: y, z, mark: Mark.Dig });
  el.vaciar();
  // Puntos de mano por grado [nivel, herramienta, lugar, material, ánimo, suerte], coherentes con calidad.ts.
  const PTS_DEMO: Record<number, number[]> = {
    [Grado.Tosco]: [1, -2, -2, 0, 0, 0], [Grado.Comun]: [5, 0, 1, 0, 0, 0], [Grado.Bueno]: [8, 0, 1, 0, 1, 0],
    [Grado.Fino]: [10, 1, 1, 2, 0, 0], [Grado.Maestro]: [14, 2, 1, 2, 1, 0],
  };
  const picos: [number, number, number, number, number][] = [
    // [material, grado, flags, % que le queda, atadas]
    [OBSIDIANA, Grado.Fino, 0, 100, 0],
    [CUARCITA, Grado.Maestro, 0, 90, 0],
    [MAT_PIEDRA, Grado.Comun, FL_EXPEDICION, 60, 0],
    [MAT_PIEDRA, Grado.Bueno, FL_PULIDA, 100, 0],
    [OBSIDIANA, Grado.Comun, 0, 30, 1],
    [CUARCITA, Grado.Tosco, 0, 10, 0],
  ];
  for (let i = 0; i < Math.min(xs.length, vivos.length); i++) {
    const a = vivos[i];
    const [mat, g, fl, pct, at] = picos[i];
    const k = el.dar(a, Forma.Pico, mat, g, fl);
    el.dur[k] = Math.max(1, Math.floor((el.max[k] * pct) / 100));
    el.atadas[k] = at;
    if (!(fl & FL_EXPEDICION)) {
      // La hizo el último de la fila (el que talla en la demo), con puntos que dan su grado.
      el.autor[k] = ag.nameId[vivos[vivos.length - 1]];
      const pts = PTS_DEMO[g];
      for (let j = 0; j < NUM_PTS; j++) el.pts[k * NUM_PTS + j] = pts[j] ?? 0;
    }
    ag.pos[a] = m.idx(xs[i], y - 1, z);
  }
  // Un séptimo con azada (y uno más con hoz) quedan en la repisa con un percutor: la repisa a medias.
  el.dar(vivos[Math.min(6, vivos.length - 1)], Forma.Percutor, CUARCITA, Grado.Bueno);
  for (const f of [Forma.Azada, Forma.Hoz, Forma.Lanza]) {
    const k = el.dar(vivos[0], f, MAT_PIEDRA, Grado.Comun);
    el.holder[k] = -1;
  }
  // El pico vuelve a la mano del primero (dar lo cambió).
  for (let k = 0; k < el.n; k++) {
    if (el.forma[k] !== Forma.Pico || el.mat[k] !== OBSIDIANA || el.grado[k] !== Grado.Fino) continue;
    el.mano[vivos[0]] = k;
    el.holder[k] = vivos[0];
  }
  // La fosa humeando, las vasijas (una fina) y los tiestos.
  if (!vi.objeto(OBJ_FOSA)) vi.ponerCerca(OBJ_FOSA, 2, 4, false);
  el.fosaHasta = sim.tick + 2400;
  el.vasijas[Grado.Comun] += 5;
  el.vasijas[Grado.Fino] += 1;
  el.tiestos += 3;
  if (!vi.objeto(OBJ_VASIJAS)) vi.ponerCerca(OBJ_VASIJAS, 2, 4, true);
  sim.stock.stone += 20;
  // Tramo 2: abrigos puestos, un odre lleno, el pico de maestro con nombre y dueño, dos encargos, lascas y el banco.
  // Ficha G32: de cuero curtido (con abarcas), de tela (con el motivo) y de piel, para verlos lado a lado.
  const ROPAS = [MAT_CUERO, MAT_TELA, MAT_PIEL, MAT_CUERO];
  for (let i = 0; i < Math.min(4, vivos.length); i++) el.dar(vivos[i], Forma.Abrigo, ROPAS[i], i === 0 ? Grado.Bueno : Grado.Comun, 0);
  if (vivos.length > 1) {
    el.dar(vivos[1], Forma.Odre, MAT_PIEL, Grado.Comun, 0);
    el.llenarOdre(vivos[1]);
  }
  for (let k = 0; k < el.n; k++) {
    if (el.forma[k] !== Forma.Pico || el.grado[k] !== Grado.Maestro) continue;
    el.flags[k] |= FL_RESINA | FL_FIRMA;
    (el as unknown as { nombrar(k: number, por: string): void }).nombrar(k, "maestro");
  }
  el.encargar(Forma.Lanza, -1, ag.nameId[vivos[Math.min(2, vivos.length - 1)]], true);
  el.encargar(Forma.Azada, -1, -1, false);
  el.lascas = 5;
  const banco = vi.ponerCerca(OBJ_BANCO, 2, 4, true);
  if (banco) vi.ponerN(banco, Grado.Fino);
  // Tramo 3: la mano encendida (la chispa sobre la cabeza) en dos mineros, y el segundo con su aprendiz.
  el.encender(ag.nameId[vivos[0]]);
  if (vivos.length > 2) el.encender(ag.nameId[vivos[2]]);
  if (vivos.length > 3) el.maestroDe.set(ag.nameId[vivos[3]], ag.nameId[vivos[2]]);
  // Tramo 3 (E5 a E8): todos saben los cuatro oficios (como si los hubieran descubierto), la tina con pieles, el telar tejiendo, una mesa y un arcón junto al fuego y la pieza de prueba en
  // su nicho (objetos de vista.ts; las tarjetas los leen de la elaboración).
  const sab = saberOf(sim);
  if (sab)
    for (const id of ["curtido", "huso", "telar", "carpinteria"]) {
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      for (const a of vivos) sab.darSaber(ag.nameId[a], d);
    }
  const tina = vi.ponerCerca(OBJ_TINA, 4, 7, false);
  if (tina) {
    el.of.tinaN = 3;
    el.of.tinaHasta = sim.tick + 2 * 2400;
    vi.ponerN(tina, 3);
    // Ficha G32: quien cuida la tina lleva el delantal (el quinto minero, o el primero si son menos).
    el.of.curte = ag.nameId[vivos[Math.min(4, vivos.length - 1)]];
  }
  el.of.hilo = 6;
  el.of.tela = 2;
  el.of.cuero = 2;
  const telar = vi.ponerCerca(OBJ_TELAR, 2, 4, true);
  if (telar) {
    vi.ponerN(telar, 1);
    el.of.teje = ag.nameId[vivos[0]];
  }
  for (const [f, g] of [[Forma.Mesa, Grado.Fino], [Forma.Arcon, Grado.Comun], [Forma.Estante, Grado.Bueno]] as const) {
    const o = vi.ponerCerca(OBJ_MUEBLE, 2, 4, true);
    if (!o) continue;
    const k = el.nueva(f, MAT_MADERA, g, PTS_DEMO[g], ag.nameId[vivos[Math.min(1, vivos.length - 1)]], 0, -1);
    el.holder[k] = MUEBLE;
    el.sitio[k] = o.pos;
    vi.ponerN(o, f * 8 + g);
  }
  const nicho = vi.ponerCerca(OBJ_NICHO, 2, 4, true);
  if (nicho) {
    const k = el.nueva(Forma.Percutor, CUARCITA, Grado.Fino, PTS_DEMO[Grado.Fino], ag.nameId[vivos[0]], 0, -1);
    el.holder[k] = EXPUESTA;
    el.sitio[k] = nicho.pos;
    (el as unknown as { nombrar(k: number, por: string): void }).nombrar(k, "prueba");
    el.maestros.set(ag.nameId[vivos[0]], 0);
    vi.ponerN(nicho, Forma.Percutor);
  }
  // Arreglos f7 (ficha G31): camas hechas junto al fuego, todas con su manta menos una; quien hila y quien hizo un
  // mueble hoy, descansando junto a la hoguera; y las tablas que se secan junto al banco para el próximo mueble.
  const ob = obrasOf(sim);
  if (ob) {
    const obx = ob as unknown as { fresh(a: number): void; acabar(o: unknown, a: number): void };
    for (const a of vivos) {
      obx.fresh(a);
      ob.suelo[a] = NOCHES_SUELO;
    }
    ob.planificar();
    for (const o of ob.obras) {
      if ((o.tipo !== ObraTipo.Jergon && o.tipo !== ObraTipo.Nicho) || o.estado === ObraEstado.Hecha) continue;
      for (const c of o.camas.length ? o.camas : [o.pos]) if (m.tiles[c] !== Tile.Open) m.setTile(c, Tile.Open);
      if (m.tiles[o.pos] !== Tile.Open) m.setTile(o.pos, Tile.Open);
      obx.acabar(o, -1);
    }
    el.of.mantas = Math.max(0, ob.lugaresDormir() - 1);
  }
  el.of.muebleDias = 1;
  const libres = vivos.slice(xs.length);
  const quien = [libres[0] ?? vivos[vivos.length - 1], libres[1] ?? vivos[Math.max(0, Math.min(xs.length, vivos.length) - 1)]];
  // Sin un octavo, el último minero deja su roca y su pico: hoy hizo un mueble y descansa con la azuela.
  if (!libres[1] && xs.length) {
    const x = xs[Math.min(xs.length, vivos.length) - 1];
    sim.apply({ type: "designate", x0: x, y0: y, x1: x, y1: y, z, mark: Mark.None });
    el.perder(quien[1]);
  }
  quien.forEach((a, j) => {
    const x = hx - 2 + j * 4;
    if (m.inBounds(x, hy, z) && m.tiles[m.idx(x, hy, z)] === Tile.Open) ag.pos[a] = m.idx(x, hy, z);
    ag.activity[a] = Activity.Idle;
  });
  el.of.hila = ag.nameId[quien[0]];
  el.of.carpintero = ag.nameId[quien[1]];
  el.version++;
  el.sincronizarObjetos();
  return [hx, hy + 2, z];
}
