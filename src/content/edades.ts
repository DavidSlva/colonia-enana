/**
 * Fase 10 (eras 3 a 6), tramo 10·0: la dificultad de lo que traen las eras, como DATOS sin usar todavía (contrato en
 * src/core/edades/api.ts; tabla "La dificultad" de "Fase 10: tramos paralelos y sus contratos" en docs/diseno.md).
 *
 * Va aparte de src/content/dificultad.ts a propósito: ese archivo lo reescribe el juego desquiciado (ramas caos-*).
 * Se pide por id con `edadesDe(id)`; "desquiciado" (el nombre nuevo del tercer nivel, si entra) lee la columna de
 * "caotico". Cada tramo lee solo sus campos.
 *
 * Regla común (cimientos 16 y 18 en su redacción del juego desquiciado): lo que nace de algo a la vista (una carbonera
 * sin cuidar, un carro sin cuña, un molde mojado, una mina que cruje) tiene su SEÑAL en el mundo y puede pasar sin carta
 * previa; lo invisible (el estaño que no llega, lo que sube del Mar de Brasa) trae aviso; y todo trae su cadena después.
 * Nada mecánico se rompe al azar en ningún nivel.
 */

export interface EdadesDificultad {
  /** 10a: por mil por hora que una carbonera sin cuidar más de `CARBONERA_SIN_CUIDAR_H` arda entera. */
  carboneraArde: number;
  /** 10a: la colada con el molde mojado: "leve" solo quema; "grave" puede dejar herida grave (va por la fiebre); "muerte" puede matar (con su cadena después). */
  coladaDano: "leve" | "grave" | "muerte";
  /** 10a: % de las caravanas de estaño que se cortan cuando el mundo lo aprieta (guerra, sequía de una ruta). */
  estanoCorte: number;
  /** 10a: días de aviso de que el estaño no llegará (es invisible: siempre hay aviso). */
  estanoAvisoDias: number;
  /** 10b: daño del carro que se escapa en la rampa sin cuña y del atropello en la vía (como `coladaDano`). */
  carroDano: "leve" | "grave" | "muerte";
  /** 10b: % de desgaste de las ruedas sobre lo de siempre. */
  ruedaDesgastePct: number;
  /** 10c: por mil por día que una tablilla cruda junto a una filtración se moje y se borre. */
  tablillaMoja: number;
  /** 10d: días de aviso de la crecida que se lleva la rueda (6b ya avisa 3; 1 si la vega estuvo marcada). */
  ruedaCrecidaAvisoDias: number;
  /** 10d: si el molino de aspas recoge las velas solo con aviso de tormenta aunque el ajuste no lo deje. */
  velasSolas: boolean;
  /** 10e: % de la ley por debajo de la cual la moneda es "liviana" y los clanes la miran mal. */
  monedaLivianaLey: number;
  /** 10e: ganas de la ciudad libre de irse del todo (% sobre lo de siempre). */
  ligaGanasPct: number;
  /** 10f: días de "la montaña cruje" antes de un hundimiento en la mina honda (0: solo la señal en el mapa). */
  minaCrujeDias: number;
  /** 10f: días de aviso de lo que sube del Mar de Brasa (es invisible: siempre hay aviso). */
  brasaAvisoDias: number;
  /** 10f: si lo hondo puede matar en el acto (calor, derrumbe) con la cadena contada después. */
  hondoMata: boolean;
  /** 10h: ritmo de los sucesos raros de las eras, por mil por día con causa cumplida. */
  rarezasPorMil: number;
  /** 10h: días mínimos entre dos sucesos raros de las eras (0: pueden llegar juntos). */
  rarezasSeparacion: number;
  /** 10h: largo máximo de una cadena (un suceso que despierta otro); 1 = sin cadenas. */
  cadenaMax: number;
}

export const EDADES_POR_DIFICULTAD: Readonly<Record<"calmo" | "clasico" | "caotico", EdadesDificultad>> = {
  calmo: {
    carboneraArde: 5, coladaDano: "leve", estanoCorte: 10, estanoAvisoDias: 20, carroDano: "leve", ruedaDesgastePct: 70,
    tablillaMoja: 2, ruedaCrecidaAvisoDias: 5, velasSolas: true, monedaLivianaLey: 50, ligaGanasPct: 60, minaCrujeDias: 5,
    brasaAvisoDias: 10, hondoMata: false, rarezasPorMil: 20, rarezasSeparacion: 20, cadenaMax: 2,
  },
  clasico: {
    carboneraArde: 20, coladaDano: "grave", estanoCorte: 25, estanoAvisoDias: 10, carroDano: "grave", ruedaDesgastePct: 100,
    tablillaMoja: 6, ruedaCrecidaAvisoDias: 3, velasSolas: false, monedaLivianaLey: 70, ligaGanasPct: 100, minaCrujeDias: 2,
    brasaAvisoDias: 5, hondoMata: false, rarezasPorMil: 60, rarezasSeparacion: 6, cadenaMax: 4,
  },
  caotico: {
    carboneraArde: 45, coladaDano: "muerte", estanoCorte: 45, estanoAvisoDias: 5, carroDano: "muerte", ruedaDesgastePct: 140,
    tablillaMoja: 12, ruedaCrecidaAvisoDias: 1, velasSolas: false, monedaLivianaLey: 85, ligaGanasPct: 160, minaCrujeDias: 0,
    brasaAvisoDias: 2, hondoMata: true, rarezasPorMil: 140, rarezasSeparacion: 0, cadenaMax: 6,
  },
};

/** La columna de un nivel por su id ("desquiciado" lee la de "caotico"; lo desconocido, la de "clasico"). */
export function edadesDe(id: string | undefined): EdadesDificultad {
  if (id === "calmo") return EDADES_POR_DIFICULTAD.calmo;
  if (id === "caotico" || id === "desquiciado") return EDADES_POR_DIFICULTAD.caotico;
  return EDADES_POR_DIFICULTAD.clasico;
}
