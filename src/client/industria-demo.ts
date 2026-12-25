/**
 * Fase 11, tramo 11j, solo con `?demo=industria` (demoIndustria() en la consola, después de fundar): pone junto al fuego
 * más viejo una muestra de cada cosa de las eras 7 a 9, para revisar su modelo 3D y su tarjeta en la partida de verdad:
 * las obras del vapor en sus estados (fría, trabajando, silbando, rota; una en obra) con su línea, la chimenea alta, el
 * filtro, la jaula y el humo sobre el barrio, la dinamo, las jarras, las casetas (un barrio con luz y otro a oscuras),
 * lámparas y ventilador, dos barrios trazados con su fábrica, fuente y escuela, la estación, el telégrafo y la boca del
 * túnel, y lo del sellado (tanques, planta, puerta, pozo de calor y sol de abajo). No es parte del juego: cambia la
 * partida (los saberes se dan con los testkits de cada tramo, como en sus pruebas; lo que su prueba no deja poner aquí se
 * pone igual, como muestra). `caso`: "" todo; "noche" además pone la hora de noche. Devuelve dónde mirar.
 * Las cosas que el núcleo vuelve a calcular por hora (la luz, el humo) siguen su regla desde la hora siguiente: con
 * pausa se ve la muestra tal cual.
 */
import type { Sim } from "../core/sim";
import { Tile } from "../core/map";
import { OBJ_INDUSTRIA } from "../core/industria/api";
import { vistaOf, type Objeto } from "../core/systems/vista";
import { stoneAgeOf } from "../core/systems/stoneage";
import { TICKS_PER_DAY } from "../core/calendar";
import { vaporOf, EstV } from "../core/vapor/index";
import { darVapor } from "../core/vapor/testkit";
import { sucioOf } from "../core/sucio/index";
import { darSucio, humear } from "../core/sucio/testkit";
import { rayoOf } from "../core/rayo/index";
import { darRayo } from "../core/rayo/testkit";
import { barriosOf } from "../core/barrios/index";
import { darBarrios, trazar } from "../core/barrios/testkit";
import { trenOf } from "../core/tren/index";
import { darTren } from "../core/tren/testkit";
import { selladoOf } from "../core/sellado/index";
import { darSellado } from "../core/sellado/testkit";

export function demoIndustria(sim: Sim, caso = ""): { look: [number, number, number] | null; dice: string } {
  const vi = vistaOf(sim);
  if (!stoneAgeOf(sim) || !vi) return { look: null, dice: "Sin colonia: funda una primero." };
  const sa = stoneAgeOf(sim)!;
  if (vi.hogueraVieja() < 0) {
    // Sin fuego (una partida recién fundada): lo enciende donde está el primero, como la demo del metal.
    const i0 = sim.agents.pos[0];
    sim.map.setTile(i0, Tile.Hearth);
    sa.hearthPos.push(i0);
    sa.hearthFuel.push(100_000);
  }
  const h = vi.hogueraVieja();
  if (h < 0) return { look: null, dice: "Sin fuego: enciende una hoguera primero." };
  const m = sim.map;
  const hx = m.xOf(h), hy = m.yOf(h), z = m.zOf(h);
  // La plaza: un rectángulo de suelo libre al oeste del fuego (o al este si no cabe; la de la 10i va al este).
  const W = 24, H = 16;
  const x0 = hx - 4 - W > 1 ? hx - 4 - W : Math.min(m.w - W - 2, hx + 4);
  const y0 = Math.max(1, Math.min(m.h - H - 1, hy - 7));
  for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) {
    const i = m.idx(x, y, z);
    if (m.tiles[i] !== Tile.Hearth && !vi.ocupa(i)) m.setTile(i, Tile.Open);
  }
  const at = (x: number, y: number) => m.idx(x0 + x, y0 + y, z);
  const poner = (t: number, x: number, y: number, n: number) => {
    const o = (vi as unknown as { poner(t: number, i: number): Objeto | null }).poner(t, at(x, y));
    if (o) vi.ponerN(o, n);
  };
  sim.stock.stone = Math.max(sim.stock.stone, 3000);
  sim.stock.ore = Math.max(sim.stock.ore, 300);

  // 11d primero: los barrios (así el humo y la luz caen en los suyos). Oeste vivienda, este talleres.
  const ba = barriosOf(sim);
  let bOeste = -1, bEste = -1;
  if (ba) {
    darBarrios(sim);
    if (!ba.barrios.length) {
      bOeste = trazar(sim, x0, y0, x0 + 11, y0 + H - 1, "vivienda", 2);
      bEste = trazar(sim, x0 + 12, y0, x0 + W - 1, y0 + H - 1, "talleres", 1);
    } else [bOeste, bEste] = [ba.barrios[0].id, ba.barrios[ba.barrios.length - 1].id];
    const base = { est: 1, dia: 0, dueno: -1, extra: 0, ajuste: 100, come: 0, turno: 0, parada: -1, acc: 0, hoy: 0, guardadas: 0, patron: -1, pedidoDia: 0, junta: 0 };
    const obra = (k: number, x: number, y: number, est: number, b: number) => {
      if (!ba.obraEn(at(x, y))) ba.obras.push({ ...base, k, pos: at(x, y), est, barrio: b } as never);
    };
    obra(0, 2, 13, 1, bOeste); // fuente
    obra(1, 6, 13, 1, bOeste); // escuela
    obra(2, 15, 13, 1, bEste); // fábrica
    obra(2, 19, 13, 0, bEste); // otra fábrica, en obra (fantasma)
    ba.calcular();
  }

  // 11a: las obras del vapor como objetos de casilla en sus estados (0 fría, 1 trabaja, 2 silba, 3 rota), una en obra y la línea.
  const va = vaporOf(sim);
  if (va) {
    darVapor(sim);
    va.activar();
    // Obras de verdad (en la lista del tramo, con su tarjeta) y su objeto en el estado de la muestra.
    const base = { tarea: 0, dueno: -1, dia: -1, pct: 0, p: 0, agua: 100, carga: 0, fuego: 0, oxido: 0, oxAcc: 0, valv: 0, silbaH: 0, fogonero: -1, aprendiz: -1, ult: -1, ultSabe: 1, saca: 0, avisada: 0, cuidada: 0, acc: 0, sacadas: 0, marca: 0, tapada: 1 };
    const obra = (k: number, x: number, y: number, n: number) => {
      const pos = at(x, y);
      if (va.obraEn(pos)) return;
      const est = n === 3 ? EstV.Rota : EstV.Hecha;
      const mas = k === 0 ? (n === 1 ? { fuego: 60, p: 55 } : n === 2 ? { fuego: 60, p: 88, silbaH: 3 } : {}) : k === 5 ? { tapada: n === 1 ? 0 : 1 } : { pct: n === 1 ? 60 : 0 };
      va.obras.push({ ...base, ...mas, k, pos, est } as never);
      poner(OBJ_INDUSTRIA.caldera + k, x, y, n);
    };
    obra(0, 1, 1, 0);
    obra(0, 3, 1, 1);
    obra(0, 5, 1, 2);
    obra(0, 7, 1, 3);
    obra(1, 9, 1, 1);
    obra(2, 11, 1, 1);
    obra(3, 13, 1, 1);
    obra(4, 16, 1, 1);
    obra(5, 19, 1, 1);
    obra(6, 22, 1, 1);
    if (!va.obras.some((o) => o.est === EstV.EnObra)) va.obras.push({ ...base, k: 6, pos: at(22, 4), est: EstV.EnObra, tarea: 1 } as never);
    va.obras.sort((a, b) => a.pos - b.pos);
    if (!va.lineas.length) {
      const tiles: number[] = [], built: number[] = [];
      for (let x = 1; x <= 10; x++) tiles.push(at(x, 3)), built.push(x <= 7 ? 1 : 0);
      va.lineas.push({ tiles, built });
    }
  }

  // 11b: chimenea alta (una hecha y una en obra), filtro, jaula (el pájaro calla) y humo sobre el barrio del oeste.
  const su = sucioOf(sim);
  if (su) {
    darSucio(sim);
    su.activar();
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    if (!su.chim.length) su.chim.push({ i: at(1, 6), b: su.barrio(at(1, 6)), hecha: hoy }, { i: at(4, 6), b: su.barrio(at(4, 6)), hecha: hoy + 30 });
    if (!su.filtros.length) su.filtros.push(at(7, 6));
    if (!su.jaulas.length) su.jaulas.push(at(9, 6));
    for (let k = 0; k < 5; k++) humear(sim, at(3, 1), "caldera");
    su.humo.set(su.barrio(at(3, 1)), { h: 72, d40: 0, cn: 0 });
  }

  // 11c: dinamo, jarras, lámparas, ventilador y dos casetas: el barrio del oeste con luz, el del este a oscuras.
  const ra = rayoOf(sim);
  if (ra) {
    darRayo(sim);
    ra.activar();
    const cosa = (k: number, x: number, y: number, prio: number, on: boolean, t: number) => {
      const pos = at(x, y);
      if (ra.cosas.some((c) => c.pos === pos)) return;
      ra.cosas.push({ k, pos, b: ra.barrioEn(pos), g: k === 2 ? 200 : 0, prio: prio as never, ancla: -1, da: k === 0 ? 160 : 0, causa: "", on });
      poner(t, x, y, on ? 1 : 0);
    };
    cosa(0, 13, 6, 1, true, OBJ_INDUSTRIA.dinamo);
    cosa(2, 15, 6, 1, true, OBJ_INDUSTRIA.acumulador);
    cosa(1, 10, 9, 2, true, OBJ_INDUSTRIA.casetaBarrio); // en el barrio del oeste
    cosa(1, 17, 9, 0, false, OBJ_INDUSTRIA.casetaBarrio); // en el del este
    cosa(3, 2, 9, 1, true, OBJ_INDUSTRIA.lampara);
    cosa(3, 6, 9, 1, true, OBJ_INDUSTRIA.lampara);
    cosa(3, 20, 9, 1, false, OBJ_INDUSTRIA.lampara);
    cosa(4, 22, 9, 1, false, OBJ_INDUSTRIA.ventilador);
    ra.luz.clear();
    ra.luz.add(ra.barrioEn(at(10, 9)));
    ra.barra = { da: 160, pide: 200, guardado: 120, cap: 400, causa: `poca agua en la rueda: a oscuras ${bEste >= 0 ? "el barrio de los talleres" : "el cuadro del este"} (prioridad 0)` };
    ra.version++;
  }

  // 11e: un túnel hecho y su hilo (la estación, la boca del túnel y el telégrafo salen junto al fuego).
  const tr = trenOf(sim);
  if (tr) {
    darTren(sim, "tunel_vapor", "telegrafo");
    if (!tr.lineas.length) tr.lineas.push({ a: 0, b: 1, fin: sim.tick, hecho: 1, hiloFin: sim.tick, hilo: 1 });
  }

  // 11g: los tanques, la planta, la puerta (cerrada, aire bajo y abierta), el pozo de calor y el sol de abajo, en sus estados.
  const se = selladoOf(sim);
  if (se) {
    darSellado(sim);
    se.activar();
    // Obras de verdad (con su tarjeta) y su objeto en el estado de la muestra. k: sello 0, planta 1, tanque de agua 2,
    // tanque de cultivo 3, pozo 4, sol 5 (`OBRAS_SELLADO`).
    const base = { hecha: 1, tarea: 0, dueno: -1, dia: 0, pct: 0, abierta: 0, quien: -1, fiesta: 0, horas: 0, avisada: 0, cultivo: 0, enfermo: 0, sana: 0, baja: 0, sube: 0, on: 0, guardia: -1, card: -1, vence: -1, arriesga: 0 };
    const obra = (k: number, t: number, x: number, y: number, n: number, mas: Partial<typeof base> = {}) => {
      const pos = at(x, y);
      if (!se.obraEn(pos)) se.obras.push({ ...base, ...mas, k, pos } as never);
      poner(t, x, y, n);
    };
    obra(2, OBJ_INDUSTRIA.tanqueAgua, 1, 11, 7);
    obra(3, OBJ_INDUSTRIA.tanqueCultivo, 3, 11, 0, { pct: 50 });
    obra(3, OBJ_INDUSTRIA.tanqueCultivo, 5, 11, 2, { cultivo: 2, pct: 50 });
    obra(3, OBJ_INDUSTRIA.tanqueCultivo, 7, 11, 4, { enfermo: 1, pct: 50 });
    obra(1, OBJ_INDUSTRIA.plantaAire, 9, 11, 2, { pct: 60, avisada: 1 });
    obra(1, OBJ_INDUSTRIA.plantaAire, 11, 11, 1, { pct: 60 });
    obra(0, OBJ_INDUSTRIA.puertaSello, 13, 11, 0);
    obra(0, OBJ_INDUSTRIA.puertaSello, 15, 11, 1);
    obra(0, OBJ_INDUSTRIA.puertaSello, 17, 11, 2, { abierta: 1 });
    obra(4, OBJ_INDUSTRIA.pozoCalor, 19, 11, 2, { sube: 1 });
    obra(5, OBJ_INDUSTRIA.solDeAbajo, 22, 11, 1, { on: 1 });
  }
  if (caso === "noche") sim.tick += TICKS_PER_DAY / 2;
  return { look: [x0 + W / 2, y0 + H / 2, z], dice: `Muestra de las eras 7 a 9 junto al fuego: (${x0}, ${y0}) a (${x0 + W - 1}, ${y0 + H - 1}), nivel ${z}.` };
}
