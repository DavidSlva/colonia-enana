/**
 * Fase 11, tramo 11i: partidas armadas para las pruebas de los sucesos raros y las cadenas de las eras 7 a 9. Los tramos
 * 11a a 11g todavía no publican y las eras 7 a 9 aún no se juegan (11h): las pruebas publican a mano por el canal del
 * contrato (`publicarIndustria`), como lo harán ellos. No abre nada: el módulo es perezoso por sí mismo (su bloque nace
 * con el primer hecho oído).
 */
import type { Sim } from "../sim";
import { Rng } from "../rng";
import { publicarIndustria, type HechoIndustria } from "./api";

/** Un paso de guion: [día desde que empieza, hecho, causa en palabras (como la diría su tramo)]. */
export type PasoGuion = readonly [number, HechoIndustria, string];

/** Publica un hecho ahora, a nombre del colono `a` (o de nadie con a = -1), en su casilla y en la ciudad 0. */
export function publicarAMano(sim: Sim, k: HechoIndustria, causa: string, a = 0, ciudad = 0, tick = sim.tick): void {
  const ok = a >= 0 && a < sim.agents.count;
  publicarIndustria(sim, { k, tick, persona: ok ? sim.agents.nameId[a] : -1, casilla: ok ? sim.agents.pos[a] : sim.agents.count ? sim.agents.pos[0] : 0, ciudad, causa });
}

const lugares = new WeakMap<Sim, Map<string, number>>();
/**
 * Publica un paso de guion como lo haría su tramo: la cosa que lo publica (la caldera, la mina, el barrio) está siempre
 * en el mismo lugar (la casilla de quien la vio la primera vez), y lo vive el colono `a`.
 */
export function publicarGuion(sim: Sim, k: HechoIndustria, causa: string, a = 0): void {
  let m = lugares.get(sim);
  if (!m) lugares.set(sim, (m = new Map()));
  const cosa = k.split(":")[0];
  const ok = a >= 0 && a < sim.agents.count;
  if (!m.has(cosa)) m.set(cosa, ok ? sim.agents.pos[a] : 0);
  publicarIndustria(sim, { k, tick: sim.tick, persona: ok ? sim.agents.nameId[a] : -1, casilla: m.get(cosa)!, ciudad: 0, causa });
}

/**
 * Guiones que publican lo que publicarían 11a a 11g en una partida con las eras puestas a mano (uno por cadena de la
 * ficha y algunos sucesos sueltos). Las causas dicen lo que el tramo sabría decir.
 */
export const GUIONES_INDUSTRIA: readonly (readonly PasoGuion[])[] = [
  // El cielo que apagó la mina.
  [[0, "barrio:cielo_negro", "el Barrio Bajo pasó una estación con humo sobre 60"], [3, "caldera:revento", "el fogonero tosía y fue a curarse; su aprendiz sin enseñar quedó en la caldera"],
    [4, "bomba_fuego:para", "sin la caldera, la bestia que saca el agua paró"], [9, "mina:anegada", "el agua subió en la galería honda sin la bomba"]],
  // El río que se llevó la luz.
  [[0, "fabrica:patron", "el patrón pide más telas teñidas"], [2, "cuenca:sucia", "El río baja turbio: la fábrica vierte en él."], [5, "peces:mueren", "Lo que vierte la fábrica dejó el agua en 60 de 100; desde 50 los peces mueren."],
    [12, "rayo:corte", "los pescadores sin oficio cortaron el hilo del barrio alto: sabotaje"], [14, "rayo:corte", "el corte sigue y llega a la galería del grano bajo las lámparas"]],
  // La tormenta y la huelga.
  [[0, "fabrica:patron", "el patrón pide turnos más largos"], [1, "tormenta:viene", "viene tormenta del oeste en tres días"], [4, "rayo:corte", "la tormenta tumbó la red y se apagó el barrio obrero, prioridad 0"]],
  // La ciudad que no se dejó.
  [[0, "telegrafo:noticia", "llegó por el hilo el precio del grano de la hija"], [1, "ciudad:murmura", "la ocupada murmura: poca guarnición y lengua distinta"],
    [8, "ciudad:alzada", "la ocupada se alzó contra la guarnición"], [10, "tren:atraso", "el tren de la comida quedó parado en el túnel de la alzada"]],
  // La puerta de la fiesta.
  [[0, "aire:bajo", "en la fiesta quedó abierta la puerta sellada del Barrio Hondo"], [4, "aire:falta", "el aire del cuarto sellado pasó bajo 20: la planta forzada se cansa"]],
  // La veta que no se apaga.
  [[0, "veta:arde", "la mina de hulla se cerró sin sellar y el fuego del vertedero bajó a la veta"], [6, "barrio:cielo_negro", "el humo de la veta cubre el barrio"]],
  // Sucesos sueltos.
  [[0, "pajaro:callo", "El gas de la galería de hulla llegó a 40 de 100; el pájaro calla desde 40, antes de que haga daño."]],
  [[0, "gas:galeria", "Se cavó hulla sin aire y sin pájaro: el gas llegó a 80 de 100."]],
  [[0, "caldera:oxido", "la caldera vieja lleva años sin cuidar"], [3, "bomba_fuego:para", "la bestia vieja paró"]],
  [[0, "acumulador:vacio", "las jarras se vaciaron en la sequía"], [0, "rayo:corte", "sin jarras, la presa no alcanza"]],
  [[0, "tanque:enfermo", "las algas del tanque se pusieron pardas"], [3, "telegrafo:noticia", "llegó una noticia por el hilo"]],
  [[0, "agua_cerrada:baja", "el tanque de agua cerrada baja 3 por día"], [5, "agua_cerrada:baja", "el tanque sigue bajando"], [6, "pozo_calor:sube", "el pozo de calor se cavó de más"]],
  [[0, "caldera:silba", "la presión pasó de 80"], [0, "caldera:silba", "otra vez"], [1, "caldera:silba", "y otra"], [1, "caldera:revento", "el fogonero fue a la fiesta y dejó a un aprendiz sin enseñar"]],
];

/**
 * Corre el guion `g` desde el día `d0` y publica lo que toque en el día `d`. Útil para un bucle por días: devuelve los
 * pasos pendientes (los que ya salieron se quitan de la cola).
 */
export function colaDeGuiones(seed: number): { tocar(d: number): PasoGuion[] } {
  const r = new Rng(seed, "prueba-11i");
  const cola: [number, HechoIndustria, string][] = [];
  return {
    tocar(d: number): PasoGuion[] {
      if (r.int(30) === 0) for (const [k, h, c] of GUIONES_INDUSTRIA[r.int(GUIONES_INDUSTRIA.length)]) cola.push([d + k, h, c]);
      const hoy: PasoGuion[] = [];
      for (let j = cola.length - 1; j >= 0; j--) if (cola[j][0] === d) hoy.unshift(cola.splice(j, 1)[0]);
      return hoy;
    },
  };
}
