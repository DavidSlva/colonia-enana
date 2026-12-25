/**
 * Los quehaceres de todos los días (systems/quehaceres.ts; decisión "Trabajo diario: dos canteras y los quehaceres" en
 * docs/decisiones.md, aprobada por David el 2026-12-25: "me interesa que hayan cosas cotidianas que hacer"). Números y
 * textos; cada línea, corta (va en la ficha y en la lista de colonos, 384 px). Puntos de partida para ajustar al probar.
 */
import { SALA_EL } from "./cava";

/** Polvo que deja una pisada mirada (cada QUEHACERES_PERIODO ticks) en una sala o una losa; en una losa de afuera, más. */
export const POLVO_PISADA = 2;
export const POLVO_AFUERA = 3;
/** Polvo que echa cavar una casilla en cada casilla de sala o losa de al lado (y en ella). */
export const POLVO_CAVA = 4;
/** Desde aquí la casilla pide que la barran; nunca guarda más que POLVO_MAX. */
export const POLVO_SUCIA = 6;
export const POLVO_MAX = 40;
/** Ticks de barrer una casilla (a velocidad 100 %); al barrer, las vecinas quedan con la mitad. */
export const BARRER_TICKS = 40;
/** Cosas que entran al almacén (piedra y comida) por cada pasada de ordenar, y sus ticks. */
export const ORDENA = 6;
export const ORDENAR_TICKS = 50;
/** Desorden que se recuerda como mucho (el almacén no se desordena más allá de esto). */
export const DESORDEN_MAX = 120;
/** Quehaceres sin tomar a la vez como mucho (además del tope por quien está libre). */
export const QUEHACERES_MAX = 12;

/** De dónde viene el polvo de una casilla (se guarda: agregar al final). */
export const enum Polvo {
  Pies = 0,
  Cava = 1,
  Afuera = 2,
}

/** El lugar de una casilla de barrer: una sala de la cava (su tipo) o el camino de losas (0). */
export const CAMINO = 0;

const lugar = (t: number): string => (t === CAMINO ? "el camino de losas" : (SALA_EL[t] ?? "la sala"));
const causa = (c: Polvo): string => (c === Polvo.Cava ? "el polvo de la cava" : c === Polvo.Afuera ? "la tierra de afuera" : "lo que traen los pies");

export const QUEHACERES = {
  /** La ficha: barriendo (con la causa) o yendo a barrer. */
  barrer: (t: number, c: Polvo, trabajando: boolean) => (trabajando ? `Barriendo ${lugar(t)}: ${causa(c)}` : `Va a barrer ${lugar(t)}`),
  /** Ordenar el almacén: lo que entró sin acomodar. */
  ordenar: (n: number, trabajando: boolean) => (trabajando ? `Ordenando el almacén: entraron ${n} cosas` : "Va a ordenar el almacén"),
};
