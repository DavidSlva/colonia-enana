/**
 * CAVA-02 y CAVA-03 (ficha 16b): `?demo=cava` → `demoCava(caso)` en la consola, para revisar la pantalla sin jugar a
 * mano. Corre la partida de verdad en el worker y devuelve dónde mirar. Casos: "mover" (el fantasma del primer
 * dormitorio, antes de picar), "comedor" (el comedor abierto con gente comiendo), "cementerio" (dos muertes: la segunda
 * va a una tumba cavada), "salas" (salas equipadas: el comedor con su mesa, su lámpara y sus bancos), "dormitorio" (el dormitorio con su lámpara y su arcón), "perder" (salas, parte 4: la primera mesa, de madera, se
 * quema; la barra, la carta del fuego, el ánimo de la ficha y la crónica lo cuentan), "bronce" (salas, parte 5: la
 * colonia sabe el bronce, la forja y el soplado del vidrio, y sus salas ya tienen la mesa y los bancos torneados, la
 * lámpara de bronce, el arcón con herrajes, las camas torneadas, la lámpara blanca, el tajo con piezas de hierro y la
 * vasija de vidrio). Con `?demo=cava&caso=…` el caso corre solo al empezar (para el celular, sin consola). No es
 * parte del juego.
 */
import type { Sim } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";
import { cavaOf } from "../core/systems/cava";
import { systemsState } from "../core/systems";
import { kill } from "../core/systems/needs";
import { vistaOf, OBJ_TUMBA } from "../core/systems/vista";
import { Activity } from "../core/agents";
import { SalaTipo } from "../content/cava";
import { salasOf } from "../core/systems/salas";
import { caosOf } from "../core/caos";
import { Forma, MAT_MADERA, MAT_BRONCE, MAT_COBRE, MAT_HIERRO, MAT_ARCILLA, FORMA_ASIENTO, FORMA_LAMPARA, FORMA_TAJO, FORMA_CAMA } from "../content/formas";
import { nSala } from "../core/systems/salas";
import { obrasOf } from "../core/systems/obras";
import { saberOf } from "../core/saber";
import { DESCUBRIMIENTOS } from "../content/saber";

const hasta = (sim: Sim, tick: number, alto?: () => boolean) => {
  while (sim.tick < tick && !(alto && alto())) sim.step();
};

export function demoCava(sim: Sim, caso: string): [number, number, number] | null {
  const cv = cavaOf(sim);
  if (!cv) return null;
  const m = sim.map;
  const mira = (i: number): [number, number, number] => [m.xOf(i), m.yOf(i), m.zOf(i)];
  if (caso === "mover") {
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.salas.some((s) => s.t !== SalaTipo.Escalera && cv.movible(s)));
    const s = cv.salas.find((x) => x.t !== SalaTipo.Escalera && cv.movible(x));
    return s ? mira(s.celdas[2] ?? s.celdas[0]) : null;
  }
  if (caso === "comedor") {
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Comedor).length > 0 && cv.enComedor >= 2);
    const s = cv.hechas(SalaTipo.Comedor)[0];
    return s ? mira(s.celdas[2]) : null;
  }
  // Salas equipadas, parte 1: el comedor con su mesa, su lámpara y sus bancos (toca la sala para ver su tarjeta).
  if (caso === "salas") {
    const sa = salasOf(sim);
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => {
      const s = cv.hechas(SalaTipo.Comedor)[0];
      return !!s && !!sa && sa.piezasDe(s.id).length >= 4;
    });
    const s = cv.hechas(SalaTipo.Comedor)[0];
    return s ? mira(s.celdas[2]) : null;
  }
  // Salas equipadas, parte 2: el dormitorio con su lámpara y su arcón (toca una casilla libre de la sala).
  if (caso === "dormitorio") {
    const sa = salasOf(sim);
    const listo = () => cv.hechas(SalaTipo.Dormir).find((s) => !!sa && sa.piezasDe(s.id).length >= 2);
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => !!listo());
    const s = listo();
    if (!s) return null;
    const p = sa!.piezasDe(s.id)[0];
    return mira(p.pos);
  }
  // Salas equipadas, parte 4: la primera mesa (con su historia) pasa a madera y se prende; mira la barra, la carta del
  // fuego, las fichas ("El fuego quemó lo que tenía su sala") y la crónica ("Se perdió la primera mesa del comedor").
  if (caso === "perder") {
    const sa = salasOf(sim);
    const com = () => cv.hechas(SalaTipo.Comedor)[0];
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => !!com() && !!sa && sa.piezasDe(com()!.id).some((p) => p.f === Forma.Mesa));
    const s = com();
    const mesa = s && sa ? sa.piezasDe(s.id).find((p) => p.f === Forma.Mesa) : undefined;
    const vi = vistaOf(sim);
    const o = mesa ? vi?.objetoEn(mesa.pos) : undefined;
    if (!mesa || !o) return null;
    mesa.mat = MAT_MADERA;
    mesa.esc = 1;
    o.n = 7 * 256 + (o.n & 255);
    const pos = mesa.pos;
    (caosOf(sim)?.encender as ((j: number, q: string, c: string) => boolean) | undefined)?.call(caosOf(sim), pos, "sala", "Una brasa de la hoguera saltó a la mesa nueva de madera.");
    hasta(sim, sim.tick + TICKS_PER_DAY / 6);
    return mira(pos);
  }
  // Salas, parte 5 ("Del Bronce en adelante"): juega hasta tener el comedor y un dormitorio equipados, le enseña a
  // todos los saberes de verdad (madera, barro, bronce, forja, soplado del vidrio) y pone en cada sala lo de cada era.
  // La madera torneada ("Arco que gira") y la lámpara blanca (del Rayo) todavía no se aprenden: se ponen igual, para verlas.
  if (caso === "bronce") {
    const sa = salasOf(sim);
    if (!sa) return null;
    const dor = () => cv.hechas(SalaTipo.Dormir).find((s) => sa.piezasDe(s.id).length >= 2);
    const com = () => cv.hechas(SalaTipo.Comedor).find((s) => sa.piezasDe(s.id).length >= 4);
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => !!com() && !!dor());
    const sb = saberOf(sim);
    for (const id of ["carpinteria", "barro", "bronce", "hierro", "forja", "soplado"]) {
      const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
      if (sb && d >= 0) for (let a = 0; a < sim.agents.count; a++) if (sim.agents.activity[a] !== Activity.Dead) sb.darSaber(sim.agents.nameId[a], d);
    }
    const vi = vistaOf(sim);
    const pasa = (p: { pos: number; f: number; mat: number; esc: number; g: number }, mat: number, esc: number) => {
      p.mat = mat;
      p.esc = esc;
      const o = p.pos >= 0 ? vi?.objetoEn(p.pos) : undefined;
      if (o) o.n = nSala(p.f, mat, esc, p.g);
    };
    let mira0 = -1;
    const c = com();
    if (c) {
      for (const p of sa.piezasDe(c.id)) {
        if (p.f === Forma.Mesa) (pasa(p, MAT_MADERA, 2), (mira0 = p.pos));
        else if (p.f === FORMA_ASIENTO) pasa(p, MAT_MADERA, 2);
        else if (p.f === FORMA_LAMPARA) pasa(p, MAT_BRONCE, 2);
      }
    }
    const d = dor();
    if (d) {
      for (const p of sa.piezasDe(d.id)) {
        if (p.f === Forma.Arcon) pasa(p, MAT_MADERA, 2);
        else if (p.f === FORMA_LAMPARA) pasa(p, MAT_COBRE, 3);
      }
      // Las camas torneadas, debajo de cada jergón hecho.
      for (const i of sa.jergonesDe(d)) {
        const ya = sa.piezas.find((p) => p.f === FORMA_CAMA && p.pos === i);
        if (ya) ya.esc = 2;
        else sa.piezas.push({ id: sa.nextId++, sala: d.id, f: FORMA_CAMA, mat: MAT_MADERA, g: 2, esc: 2, autor: -1, dia: 0, pos: i, suyo: -1, h: 0, de: -1, ap: 0 });
      }
    }
    for (const t of cv.hechas(SalaTipo.Taller)) for (const p of sa.piezasDe(t.id)) if (p.f === FORMA_TAJO) pasa(p, MAT_HIERRO, 2);
    // La vasija de vidrio de la despensa, si hay despensa con lugar.
    const priv = sa as unknown as { colocar(p: unknown, s: unknown, to: number): boolean; destino(s: unknown, f: number): number };
    for (const s of cv.hechas(SalaTipo.Despensa)) {
      if (sa.piezasDe(s.id).some((p) => p.f === Forma.Vasija)) continue;
      const to = priv.destino(s, Forma.Vasija);
      if (to >= 0) priv.colocar({ id: sa.nextId++, sala: s.id, f: Forma.Vasija, mat: MAT_ARCILLA, g: 3, esc: 2, autor: -1, dia: 0, pos: -1, suyo: -1, h: 0, de: -1, ap: 0 }, s, to);
    }
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    sa.version++;
    hasta(sim, sim.tick + 2);
    return mira0 >= 0 ? mira(mira0) : c ? mira(c.celdas[2]) : null;
  }
  if (caso === "cementerio") {
    const st = systemsState(sim);
    if (!st) return null;
    const matar = () => {
      for (let a = sim.agents.count - 1; a >= 0; a--)
        if (sim.agents.activity[a] !== Activity.Dead) return kill(sim, st, a, "vejez");
    };
    hasta(sim, sim.tick + 30 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Dormir).length > 0);
    matar();
    hasta(sim, sim.tick + 40 * TICKS_PER_DAY, () => cv.hechas(SalaTipo.Cementerio).length > 0);
    matar();
    const vi = vistaOf(sim);
    hasta(sim, sim.tick + 4 * TICKS_PER_DAY, () => !!vi?.objs.some((o) => o.t === OBJ_TUMBA && o.n === 1));
    const t = vi?.objs.find((o) => o.t === OBJ_TUMBA && o.n === 1);
    return t ? mira(t.pos) : null;
  }
  return null;
}
