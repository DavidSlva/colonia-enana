/**
 * Menú 🔨, tramo 2: el caso de `?demo=construir` para revisar Suelo y Grabar sin jugar días (corre en el worker). No es
 * parte del juego. Un nivel abajo del primer colono, un cuarto de 7 × 5 en granito: la pared norte pulida con dos
 * grabados (uno con tema, otro de vetas), la mitad del suelo enlosado (granito y caliza), una marca de Suelo y una de
 * Grabar pendientes, y piedra de dos materiales en la reserva. Devuelve adónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile, Mark } from "../core/map";
import { Activity, Tier } from "../core/agents";
import { Mat } from "../core/materials";
import { construirOf, TemaDe } from "../core/systems/construir";
import { cavaOf } from "../core/systems/cava";
import { renovarOf } from "../core/systems/renovar";
import { obrasOf } from "../core/systems/obras";
import { SalaTipo } from "../content/cava";

export function demoConstruir(sim: Sim): [number, number, number] | null {
  const c = construirOf(sim);
  if (!c) return null;
  const m = sim.map;
  const ag = sim.agents;
  let a0 = -1;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) { a0 = a; break; }
  if (a0 < 0) return null;
  const z = Math.min(m.d - 1, m.zOf(ag.pos[a0]) + 1);
  const cx = Math.max(6, Math.min(m.w - 8, m.xOf(ag.pos[a0]))), cy = Math.max(5, Math.min(m.h - 7, m.yOf(ag.pos[a0])));
  const x0 = cx - 3, x1 = cx + 3, y0 = cy - 2, y1 = cy + 2;
  for (let y = y0 - 1; y <= y1 + 1; y++)
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      const i = m.idx(x, y, z);
      const sala = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      m.setTile(i, sala ? Tile.Open : Tile.Rock);
      m.mats[i] = Mat.Granito;
      m.marks[i] = Mark.None;
    }
  // Una escalera para que lleguen (desde la casilla del primer colono).
  const up = m.idx(cx, y1 + 1, z - 1 >= 0 ? z - 1 : z);
  if (z > 0) {
    m.setTile(up, Tile.Stair);
    m.setTile(m.idx(cx, y1 + 1, z), Tile.Stair);
  }
  // Pared norte pulida, con dos grabados.
  for (let x = x0; x <= x1; x++) c.pulidas.set(m.idx(x, y0 - 1, z), Tile.Rock);
  const nombre = ag.nameId[a0];
  c.grabados.set(m.idx(x0 + 1, y0 - 1, z), { t: Tile.Rock, tema: "La noche en que el río subió hasta las camas", de: TemaDe.Relato, autor: nombre, tick: sim.tick });
  c.grabados.set(m.idx(x1 - 1, y0 - 1, z), { t: Tile.Rock, tema: "", de: TemaDe.Vetas, autor: nombre, tick: sim.tick });
  // La mitad del suelo, enlosada: dos filas de granito y una de caliza; una losa pulida.
  for (let x = x0; x <= x1; x++) {
    c.losas.set(m.idx(x, y0, z), [Mat.Granito, Mat.Granito]);
    c.losas.set(m.idx(x, y0 + 1, z), [Mat.Granito, Mat.Granito]);
    c.losas.set(m.idx(x, y0 + 2, z), [Mat.Granito, Mat.Caliza]);
    m.mats[m.idx(x, y0 + 2, z)] = Mat.Caliza;
  }
  c.pulidas.set(m.idx(cx, y0, z), Tile.Open);
  // Piedra de dos materiales en la reserva y dos órdenes pendientes.
  sim.stock.stone += 14;
  c.cuadrar();
  c.piedras[0] -= 14;
  c.piedras[Mat.Granito] += 9;
  c.piedras[Mat.Caliza] += 5;
  sim.apply({ type: "construir", act: "suelo", x0: x0, y0: y1, x1: x0 + 1, y1: y1, z, mat: Mat.Caliza });
  sim.apply({ type: "construir", act: "grabar", x0: x0 + 3, y0: y0 - 1, x1: x0 + 3, y1: y0 - 1, z });
  c.version++;
  return [cx, cy, z];
}

/**
 * Muros de verdad, parte 1: `demoConstruir("muros")`. Un pueblo arriba (nivel 0), cerca del primer colono, con lo que
 * levantan las obras grandes: tres casas de 5 × 5 (granito, caliza y arenisca) con su puerta y su piso de losas, la
 * muralla de granito con un paso de 2 en el medio de cada lado, la torre de 2 × 2 de basalto y el monumento de caliza
 * con su anillo de losas. Son muros hechos (`Construir.muros`), como los de una partida. Devuelve adónde mirar.
 */
export function demoMuros(sim: Sim): [number, number, number] | null {
  const c = construirOf(sim);
  if (!c) return null;
  const m = sim.map;
  const ag = sim.agents;
  let a0 = -1;
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) { a0 = a; break; }
  if (a0 < 0) return null;
  const R = 14;
  const cx = Math.max(R + 2, Math.min(m.w - R - 3, m.xOf(ag.pos[a0]))), cy = Math.max(R + 2, Math.min(m.h - R - 3, m.yOf(ag.pos[a0])));
  // El lugar: pasto llano en el nivel 0 sobre tierra firme.
  for (let y = cy - R - 1; y <= cy + R + 1; y++)
    for (let x = cx - R - 1; x <= cx + R + 1; x++) {
      const i = m.idx(x, y, 0), j = m.idx(x, y, 1);
      if (m.tiles[j] !== Tile.Rock && m.tiles[j] !== Tile.Soil) { m.setTile(j, Tile.Soil); m.setMat(j, 23); }
      if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
      m.setMat(i, 29);
      if (m.marks[i]) m.clearMark(i);
    }
  const muro = (x: number, y: number, mat: number) => {
    const i = m.idx(x, y, 0);
    m.setTile(i, Tile.Rock);
    m.setMat(i, mat);
    c.muros.add(i);
  };
  const losa = (x: number, y: number, mat: number) => {
    const i = m.idx(x, y, 0);
    c.losas.set(i, [m.mats[i], mat]);
    m.setMat(i, mat);
  };
  // Las casas: el anillo de 5 × 5 menos la puerta (hacia el centro) y las losas de adentro.
  const casa = (x0: number, y0: number, mat: number) => {
    const ccx = x0 + 2, ccy = y0 + 2, dx = cx - ccx, dy = cy - ccy;
    const puerta = Math.abs(dx) >= Math.abs(dy) ? [dx < 0 ? x0 : x0 + 4, ccy] : [ccx, dy < 0 ? y0 : y0 + 4];
    for (let y = y0; y <= y0 + 4; y++)
      for (let x = x0; x <= x0 + 4; x++) {
        const borde = x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4;
        if (x === puerta[0] && y === puerta[1]) losa(x, y, mat);
        else if (borde) muro(x, y, mat);
        else losa(x, y, mat);
      }
  };
  casa(cx - 10, cy - 9, Mat.Granito);
  casa(cx + 4, cy - 9, Mat.Caliza);
  casa(cx - 10, cy + 3, Mat.Arenisca);
  // La muralla: el rectángulo con un paso de 2 en el medio de cada lado.
  const x0 = cx - R + 1, x1 = cx + R - 1, y0 = cy - R + 2, y1 = cy + R - 2;
  const enPaso = (k: number, a: number, b: number) => { const mid = (a + b) >> 1; return k >= mid - 1 && k < mid + 1; };
  for (let x = x0; x <= x1; x++) if (!enPaso(x, x0, x1)) { muro(x, y0, Mat.Granito); muro(x, y1, Mat.Granito); }
  for (let y = y0 + 1; y < y1; y++) if (!enPaso(y, y0, y1)) { muro(x0, y, Mat.Granito); muro(x1, y, Mat.Granito); }
  // La torre (2 × 2) y el monumento (1), con su anillo de losas.
  const hito = (hx: number, hy: number, lado: number, mat: number, suelo: number) => {
    for (let y = hy - 1; y <= hy + lado; y++)
      for (let x = hx - 1; x <= hx + lado; x++) {
        if (x >= hx && x < hx + lado && y >= hy && y < hy + lado) muro(x, y, mat);
        else losa(x, y, suelo);
      }
  };
  hito(cx + 6, cy + 5, 2, Mat.Basalto, Mat.Granito);
  hito(cx + 1, cy + 6, 1, Mat.Caliza, Mat.Caliza);
  // Nadie queda adentro de la piedra.
  const libre = m.idx(cx, cy, 0);
  for (let a = 0; a < ag.count; a++) if (m.tiles[ag.pos[a]] === Tile.Rock && m.zOf(ag.pos[a]) === 0) ag.pos[a] = libre;
  c.version++;
  return [cx, cy, 0];
}

/**
 * Muros de verdad, parte 2 ("Casas con techo y puerta"): `demoConstruir("casas")` o, sin consola, `?demo=casas&era=0|1`.
 * Un pueblo de cinco casas de 5 × 5 alrededor de una plaza de losas, arriba (nivel 0) junto al primer colono, cada una
 * con su puerta hacia la plaza y uno de los colonos adentro (para ver quién está cuando el techo se abre). Son muros
 * hechos (`Construir.muros`), como los de una partida. Devuelve adónde mirar. Parte 5: `era` es la de cada muro y losa de
 * la demo (`Construir.eraDe`; la partida no cambia de era). Con `renovar` (`?demo=casas&renovar=1`), las casas quedan de
 * eras viejas (Piedra Viva, Asentamiento y Bronce) y la renovación trabaja como si la colonia ya estuviera en la era
 * `max(era, 3)`, sin el freno de la comida (solo en la demo): al darle ▶ se ven renovarse una por una.
 */
export function demoCasas(sim: Sim, pisos = false, era = 0, renovar = false, muralla = false, familias = false): [number, number, number] | null {
  const c = construirOf(sim);
  if (!c) return null;
  const m = sim.map;
  const ag = sim.agents;
  const vivos: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) vivos.push(a);
  if (!vivos.length) return null;
  // Con la muralla (parte 5, `&muralla=1`) se despeja más: la muralla va a 17 casillas de la plaza.
  const R = muralla ? 18 : 13;
  const cx = Math.max(R + 2, Math.min(m.w - R - 3, m.xOf(ag.pos[vivos[0]]))), cy = Math.max(R + 2, Math.min(m.h - R - 3, m.yOf(ag.pos[vivos[0]])));
  for (let y = cy - R - 1; y <= cy + R + 1; y++)
    for (let x = cx - R - 1; x <= cx + R + 1; x++) {
      const i = m.idx(x, y, 0), j = m.idx(x, y, 1);
      if (m.tiles[j] !== Tile.Rock && m.tiles[j] !== Tile.Soil) { m.setTile(j, Tile.Soil); m.setMat(j, 23); }
      if (m.tiles[i] !== Tile.Open) m.setTile(i, Tile.Open);
      m.setMat(i, 29);
      if (m.marks[i]) m.clearMark(i);
    }
  // La era de cada obra: la de la demo, o en la de renovar, una vieja por casa (la plaza y los caminos, de la Piedra Viva).
  let eraAhora = renovar ? 0 : era;
  const muro = (x: number, y: number, mat: number) => {
    const i = m.idx(x, y, 0);
    m.setTile(i, Tile.Rock);
    m.setMat(i, mat);
    c.muros.add(i);
    c.ponerEra(i, eraAhora);
  };
  const losa = (x: number, y: number, mat: number) => {
    const i = m.idx(x, y, 0);
    c.losas.set(i, [m.mats[i], mat]);
    m.setMat(i, mat);
    c.ponerEra(i, eraAhora);
  };
  const adentro: number[] = [];
  const puertas: [number, number][] = [];
  const casa = (x0: number, y0: number, mat: number) => {
    const ccx = x0 + 2, ccy = y0 + 2, dx = cx - ccx, dy = cy - ccy;
    const puerta = Math.abs(dx) >= Math.abs(dy) ? [dx < 0 ? x0 : x0 + 4, ccy] : [ccx, dy < 0 ? y0 : y0 + 4];
    puertas.push([puerta[0] + Math.sign(puerta[0] - ccx), puerta[1] + Math.sign(puerta[1] - ccy)]);
    for (let y = y0; y <= y0 + 4; y++)
      for (let x = x0; x <= x0 + 4; x++) {
        const borde = x === x0 || x === x0 + 4 || y === y0 || y === y0 + 4;
        if (x === puerta[0] && y === puerta[1]) losa(x, y, mat);
        else if (borde) muro(x, y, mat);
        else losa(x, y, mat);
      }
    adentro.push(m.idx(ccx, ccy, 0));
  };
  const viejas = [0, 1, 2, 0, 1];
  const casaDe = (k: number, x0: number, y0: number, mat: number) => {
    if (renovar) eraAhora = viejas[k];
    casa(x0, y0, mat);
    if (renovar) eraAhora = 0;
  };
  casaDe(0, cx - 12, cy - 2, Mat.Granito);
  casaDe(1, cx + 8, cy - 2, Mat.Caliza);
  casaDe(2, cx - 2, cy - 12, Mat.Arenisca);
  casaDe(3, cx - 9, cy + 6, Mat.Basalto);
  casaDe(4, cx + 5, cy + 6, Mat.Granito);
  if (renovar) {
    const r = renovarOf(sim);
    if (r) r.demo = { era: Math.max(3, era) };
    sim.stock.stone += 200;
  }
  // La plaza: losas de caliza.
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) losa(x, y, Mat.Caliza);
  if (pisos) caminosYSala(sim, cx, cy, puertas, losa);
  if (muralla) {
    // Muros, parte 5: la muralla alrededor (con su paso de dos al sur), una torre y un monumento, de la era de la demo.
    const M = 17;
    for (let k = -M; k <= M; k++) {
      muro(cx + k, cy - M, Mat.Granito);
      if (k < -1 || k > 0) muro(cx + k, cy + M, Mat.Granito);
      if (k > -M && k < M) { muro(cx - M, cy + k, Mat.Granito); muro(cx + M, cy + k, Mat.Granito); }
    }
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) muro(cx + 11 + x, cy - 13 + y, Mat.Caliza);
    muro(cx - 11, cy - 12, Mat.Arenisca);
  }
  // Uno adentro de cada casa; el resto, en la plaza (nadie queda adentro de la piedra).
  const libre = m.idx(cx, cy, 0);
  vivos.forEach((a, k) => { if (k < adentro.length) ag.pos[a] = adentro[k]; });
  for (let a = 0; a < ag.count; a++) if (m.tiles[ag.pos[a]] === Tile.Rock && m.zOf(ag.pos[a]) === 0) ag.pos[a] = libre;
  c.version++;
  if (familias) {
    // Muros, parte 6 (`&familias=1`): cada casa con las camas de su familia (piel de abrigo; camas de madera una sí y
    // otra no) y cada uno acostado en la suya. De noche (`&noche=1`), con gente adentro, las ventanas se encienden.
    const ob = obrasOf(sim);
    if (ob) {
      ob.amueblarCasasDemo();
      for (let a = 0; a < ag.count; a++) {
        if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
        const p = ob.puestoDe(a);
        if (p >= 0) ag.pos[a] = p;
      }
      // Se mira la casa del oeste (la primera), con su familia adentro: al acercar, su techo se abre.
      return [cx - 10, cy, 0];
    }
  }
  return [cx, cy, 0];
}

/**
 * Muros, parte 3 ("Pisos y caminos"): `?demo=casas&pisos=1`. Un camino de losas de cada puerta a la plaza, cada uno de
 * otra piedra (granito, caliza, arenisca, basalto y mármol: su color real), y dos niveles abajo de la plaza una sala de
 * 9 × 5 enlosada en franjas de cinco piedras, rodeada de granito (se ve bajando el nivel). Solo para ver los pisos.
 */
function caminosYSala(sim: Sim, cx: number, cy: number, puertas: [number, number][], losa: (x: number, y: number, mat: number) => void): void {
  const m = sim.map, c = construirOf(sim)!;
  const piedras = [Mat.Granito, Mat.Caliza, Mat.Arenisca, Mat.Basalto, Mat.Marmol];
  puertas.forEach(([x0, y0], k) => {
    let x = x0, y = y0;
    for (let n = 0; n < 40; n++) {
      if (Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2) break;
      const i = m.idx(x, y, 0);
      if (m.tiles[i] !== Tile.Open) break;
      if (!c.losas.has(i)) losa(x, y, piedras[k % piedras.length]);
      if (Math.abs(y - cy) > 2) y += Math.sign(cy - y);
      else x += Math.sign(cx - x);
    }
  });
  const z = 2;
  if (m.d <= z + 1) return;
  for (let y = cy - 3; y <= cy + 3; y++)
    for (let x = cx - 5; x <= cx + 5; x++) {
      const sala = Math.abs(x - cx) <= 4 && Math.abs(y - cy) <= 2;
      const i = m.idx(x, y, z), j = m.idx(x, y, z + 1);
      m.setTile(i, sala ? Tile.Open : Tile.Rock);
      m.setMat(i, Mat.Granito);
      if (m.marks[i]) m.clearMark(i);
      if (m.tiles[j] !== Tile.Rock) { m.setTile(j, Tile.Rock); m.setMat(j, Mat.Granito); }
      if (sala) {
        const mat = piedras[(y - cy + 2) % piedras.length];
        c.losas.set(i, [Mat.Granito, mat]);
        m.setMat(i, mat);
      }
    }
}

/**
 * Muros, parte 4 ("Salas bajo tierra"): `?demo=salas3d`, sin consola. Dos niveles bajo el primer colono, en granito: dos
 * pasillos de roca viva y cuatro salas de la colonia (salas hechas de la cava, con su marco de madera en la boca): arriba
 * un comedor pulido entero con su friso grabado en la pared del fondo y piso de losas, y una despensa con el fondo y un
 * muro del medio levantados de caliza (bloques claros); abajo un dormitorio de roca viva y un taller con el fondo y el
 * oeste pulidos. Dos colonos adentro. Solo para ver las paredes; no se autoguarda.
 */
export function demoSalas3d(sim: Sim): [number, number, number] | null {
  const c = construirOf(sim), cv = cavaOf(sim);
  if (!c || !cv) return null;
  const m = sim.map, ag = sim.agents;
  const vivos: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) vivos.push(a);
  if (!vivos.length) return null;
  const z = Math.min(m.d - 2, m.zOf(ag.pos[vivos[0]]) + 2);
  const RX = 8, RY = 7;
  const cx = Math.max(RX + 2, Math.min(m.w - RX - 3, m.xOf(ag.pos[vivos[0]]))), cy = Math.max(RY + 2, Math.min(m.h - RY - 3, m.yOf(ag.pos[vivos[0]])));
  // Todo granito macizo (y lo de abajo, para que haya piso).
  for (let y = cy - RY; y <= cy + RY; y++)
    for (let x = cx - RX; x <= cx + RX; x++) {
      for (const zz of [z, z + 1]) {
        const i = m.idx(x, y, zz);
        if (m.tiles[i] !== Tile.Rock) m.setTile(i, Tile.Rock);
        m.setMat(i, Mat.Granito);
        if (m.marks[i]) m.clearMark(i);
      }
    }
  const abrir = (x: number, y: number) => { const i = m.idx(x, y, z); m.setTile(i, Tile.Open); return i; };
  // Dos pasillos, cada uno con dos salas al norte (la cámara de siempre mira al norte: ve el fondo de cada sala y la
  // pared del pasillo con sus marcos), y una escalera hacia arriba en la punta oeste del de abajo.
  const salas: { t: SalaTipo; x0: number; y0: number; x1: number; y1: number; bx: number; by: number }[] = [];
  const sala = (t: SalaTipo, x0: number, x1: number, y0: number, bx: number) => {
    const y1 = y0 + 2, py = y1 + 2;
    const celdas = [abrir(bx, py - 1)];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) celdas.push(abrir(x, y));
    cv.salas.push({ id: cv.nextId++, t, z, celdas, estado: 2, dia: sim.tick, inicio: sim.tick, pide: 0, r1: 0, r2: 0, causa: "" } as (typeof cv.salas)[number]);
    salas.push({ t, x0, y0, x1, y1, bx, by: py - 1 });
  };
  for (const py of [cy - 1, cy + 5]) for (let x = cx - 6; x <= cx + 6; x++) abrir(x, py);
  const sube = m.idx(cx - 6, cy + 5, z - 1);
  if (m.tiles[sube] === Tile.Rock || m.tiles[sube] === Tile.Soil) m.setTile(sube, Tile.Stair);
  m.setTile(m.idx(cx - 6, cy + 5, z), Tile.Stair);
  for (let y = cy; y <= cy + 4; y++) abrir(cx - 6, y); // los pasillos se juntan al oeste
  sala(SalaTipo.Comedor, cx - 4, cx - 2, cy - 5, cx - 3);
  sala(SalaTipo.Despensa, cx + 1, cx + 4, cy - 5, cx + 2);
  sala(SalaTipo.Dormir, cx - 4, cx - 2, cy + 1, cx - 3);
  sala(SalaTipo.Taller, cx + 1, cx + 4, cy + 1, cx + 3);
  // El anillo de roca de una sala (lo que se pule), sin la fila que da al pasillo.
  const anillo = (s: (typeof salas)[number], f: (x: number, y: number) => boolean) => {
    for (let y = s.y0 - 1; y <= s.y1; y++)
      for (let x = s.x0 - 1; x <= s.x1 + 1; x++) {
        const i = m.idx(x, y, z);
        if (m.tiles[i] === Tile.Rock && f(x, y)) c.pulidas.set(i, Tile.Rock);
      }
  };
  const nombre = ag.nameId[vivos[0]];
  // El comedor: todo pulido, el fondo grabado y el piso de losas.
  const com = salas[0];
  anillo(com, () => true);
  for (let x = com.x0; x <= com.x1; x++) {
    const i = m.idx(x, com.y0 - 1, z);
    c.grabados.set(i, { t: Tile.Rock, tema: x === com.x0 ? "La noche en que el río subió hasta las camas" : "", de: x === com.x0 ? TemaDe.Relato : TemaDe.Vetas, autor: nombre, tick: sim.tick });
  }
  for (let y = com.y0; y <= com.y1; y++) for (let x = com.x0; x <= com.x1; x++) c.losas.set(m.idx(x, y, z), [Mat.Granito, Mat.Granito]);
  // El taller: pulido solo el fondo y el oeste.
  const tal = salas[3];
  anillo(tal, (x, y) => x < tal.x0 || y < tal.y0);
  // La despensa: el fondo levantado de caliza y un muro levantado que la parte a lo largo.
  const gr = salas[1];
  const levantar = (x: number, y: number) => { const i = m.idx(x, y, z); if (m.tiles[i] !== Tile.Rock) m.setTile(i, Tile.Rock); m.setMat(i, Mat.Caliza); c.muros.add(i); };
  for (let x = gr.x0 - 1; x <= gr.x1 + 1; x++) levantar(x, gr.y0 - 1);
  for (let x = gr.x0 + 1; x <= gr.x1; x++) levantar(x, gr.y0 + 1);
  (cv as unknown as { reindex(): void }).reindex();
  // Dos colonos adentro: en el comedor y en el dormitorio.
  ag.pos[vivos[0]] = m.idx(com.x0 + 1, com.y0 + 1, z);
  if (vivos[1] !== undefined) ag.pos[vivos[1]] = m.idx(salas[2].x0 + 1, salas[2].y0 + 1, z);
  c.version++;
  return [cx, cy, z];
}
