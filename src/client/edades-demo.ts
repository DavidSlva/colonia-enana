/**
 * Fase 10, tramo 10i, solo con `?demo=edades` (demoEdades() en la consola, después de fundar): pone junto al fuego más
 * viejo una muestra de cada cosa de las eras que ya existe en el núcleo, para revisar su modelo 3D y su tarjeta en la
 * partida de verdad: el Bronce de `demoMetal` (carbonera, horno, fuelle, molde, escorial), la piedra rúnica y el
 * archivo con tablillas crudas, cocidas y un libro, el torno y la rueda rajada, las obras de fuerza (levantadas, con su
 * red y sus ejes, el acueducto y la presa), los vehículos con sus caminos y la vía, y el puesto del mercado (balanza,
 * puesto, peaje y ceca). No es parte del juego: cambia la partida (los saberes se dan con los testkits de cada tramo,
 * como en sus pruebas). `caso`: "" todo; "noche" además pone la hora de noche. Devuelve dónde mirar.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { OBJ_EDADES } from "../core/edades/api";
import { vistaOf } from "../core/systems/vista";
import { stoneAgeOf } from "../core/systems/stoneage";
import { demoMetal } from "./metal-demo";
import { fuerzaOf } from "../core/fuerza";
import { darFuerza, levantarTodo } from "../core/fuerza/testkit";
import { OBRAS_FUERZA } from "../content/fuerza";
import { abrirCarros, CaminoTipo } from "../core/carros";
import { mercadoOf } from "../core/mercado";
import { darMercado } from "../core/mercado/testkit";
import { escritoOf } from "../core/escrito";
import { TICKS_PER_DAY } from "../core/calendar";

export function demoEdades(sim: Sim, caso = ""): { look: [number, number, number] | null; dice: string } {
  if (!stoneAgeOf(sim) || !vistaOf(sim)) return { look: null, dice: "Sin colonia: funda una primero." };
  // El Bronce de verdad (carbonera, horno, fuelle, molde): pone el fuego si no hay.
  demoMetal(sim, "azul");
  const vi = vistaOf(sim)!;
  const m = sim.map;
  const h = vi.hogueraVieja();
  if (h < 0) return { look: null, dice: "Sin fuego." };
  const hx = m.xOf(h), hy = m.yOf(h), z = m.zOf(h);
  // La plaza: un rectángulo de suelo libre al este del fuego (o al oeste si no cabe), sin tocar el fuego.
  const W = 18, H = 12;
  const x0 = hx + 3 + W < m.w - 1 ? hx + 3 : Math.max(1, hx - 3 - W);
  const y0 = Math.max(1, Math.min(m.h - H - 1, hy - 5));
  for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) {
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Hearth && !vi.ocupa(i)) m.setTile(i, Tile.Open);
  }
  const at = (x: number, y: number) => m.idx(x0 + x, y0 + y, z);
  // Lo del saber como objetos de casilla: el torno, la rueda rajada, la piedra rúnica (la primera y una de tumba), el archivo y el escorial.
  const objeto = (t: number, x: number, y: number, n: number) => {
    const o = (vi as unknown as { poner(t: number, i: number): import("../core/systems/vista").Objeto | null }).poner(t, at(x, y));
    if (o) vi.ponerN(o, n);
  };
  objeto(OBJ_EDADES.torno, 1, 1, 0);
  objeto(OBJ_EDADES.ruedaRota, 3, 1, 0);
  objeto(OBJ_EDADES.piedraRunica, 5, 1, 0);
  objeto(OBJ_EDADES.piedraRunica, 6, 1, 1);
  objeto(OBJ_EDADES.archivo, 8, 1, 7);
  objeto(OBJ_EDADES.escorial, 10, 1, 3);
  const es = escritoOf(sim);
  if (es && !es.tab.length) {
    for (let k = 0; k < 7; k++) es.tab.push({ d: k, a: 0, dia: k, c: k % 3 === 0 });
    es.libros.push({ d: 0, a: 0, dia: 3 });
  }
  // La fuerza: una obra de cada clase, levantada, con una línea de ejes entre la rueda y la muela, el acueducto y la presa.
  const fu = fuerzaOf(sim);
  if (fu) {
    darFuerza(sim);
    sim.stock.stone = Math.max(sim.stock.stone, 400);
    const sitio: Record<string, [number, number]> = {
      rueda: [1, 4], muela: [5, 4], martinete: [8, 4], tornillo: [11, 4], fuelle: [14, 4],
      noria: [1, 8], cigonal: [5, 8], compuerta: [8, 8], aspas: [11, 8], bomba: [14, 8],
    };
    for (const [k, [x, y]] of Object.entries(sitio)) {
      const pos = at(x, y);
      if (fu.obraEn(pos)) continue;
      sim.apply({ type: "fuerza", act: "poner", k: k as never, pos });
      // Lo que su prueba no deja poner aquí (sin río, sin pozo) se pone igual: es una muestra.
      if (!fu.obraEn(pos)) fu.obras.push({ k: OBRAS_FUERZA.indexOf(k as never), pos, est: 0, dueno: -1, dia: -1, pct: 0, acc: 0, tandas: 0, maquila: 0, velas: 0, porTormenta: 0, rinde: 100, tiro: -1, cerrada: 0, marca: 0 });
    }
    sim.apply({ type: "fuerza", act: "trazar", k: "ejes", x0: x0 + 2, y0: y0 + 4, x1: x0 + 4, y1: y0 + 4, z });
    sim.apply({ type: "fuerza", act: "trazar", k: "acueducto", x0: x0 + 16, y0: y0 + 2, x1: x0 + 16, y1: y0 + 6, z });
    sim.apply({ type: "fuerza", act: "trazar", k: "presa", x0: x0 + 1, y0: y0 + 10, x1: x0 + 4, y1: y0 + 10, z });
    levantarTodo(sim);
    for (const o of fu.obras) if (o.est === 0) o.est = 1;
    (fu as unknown as { sucio: boolean }).sucio = true;
    fu.horaPasa();
    for (const o of fu.obras) if (!o.pct) o.pct = 60;
  }
  // Los carros: uno de cada vehículo quieto en su camino, la vía y la rampa, y el montón de la cantera.
  const car = abrirCarros(sim, ["rueda", "allanar", "rueda_rayos", "carretilla", "vias"] as never);
  if (car && !car.vehs.some((v) => v.id >= 9000)) {
    for (let x = 6; x <= 15; x++) car.caminos.set(at(x, 10), x >= 12 ? CaminoTipo.Via : CaminoTipo.Allanado);
    car.caminos.set(at(6, 11), CaminoTipo.Tablones);
    car.caminos.set(at(7, 11), CaminoTipo.Rampa);
    car.montones.push({ i: at(16, 10), n: 17, desde: sim.tick } as never);
    const k = ["carro", "carro_ligero", "carretilla", "vagoneta", "narria", "carro_guerra"] as const;
    k.forEach((v, j) =>
      car.vehs.push({ id: 9000 + j, k: v, i: at(6 + j * 2 > 15 ? 15 : 6 + j * 2, j % 2 ? 11 : 10), rueda: 10, d: 0, quien: -1, tiro: -1, carga: j % 2 ? 0 : 4, job: -1, dest: -1, fase: 0, acc: 0, trab: 0, rota: false, via: -1, vi: 0, esp: 0 } as never),
    );
  }
  // El mercado: balanza, patio, peaje y la moneda acuñada (el puesto sale junto al fuego).
  const me = mercadoOf(sim);
  if (me) {
    darMercado(sim, "balanza", "patio", "moneda", "peaje", "tablilla_deuda", "precios_impresos");
    if (!me.mon) {
      sim.stock.ore = Math.max(sim.stock.ore, 40); // el lingote de la primera tanda
      me.acunar(70);
    }
    if (!me.peaje) me.peaje = 1;
  }
  if (caso === "noche") sim.tick += TICKS_PER_DAY / 2;
  return { look: [x0 + 8, y0 + 6, z], dice: `Muestra de las eras junto al fuego: (${x0}, ${y0}) a (${x0 + W - 1}, ${y0 + H - 1}), nivel ${z}.` };
}
