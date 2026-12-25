/**
 * Fase 11, tramo 11a: la caldera, en cuentas puras (sin Sim). Lo que hace quien echa carga cada hora y lo que da la
 * caldera según su presión. La presión misma la lleva `presionHora` del contrato (industria/api.ts); aquí solo lo que
 * la rodea. Nada al azar: el mismo estado da siempre lo mismo.
 *
 *  - Quien SABE el oficio (fogonero enseñado) mantiene la presión entre `PRESION_BAJA` y `PRESION_ALTA`: sube el fuego si
 *    falta, lo baja antes de que silbe, y si silba lo baja de golpe. Al irse a dormir deja el fuego justo para lo que
 *    piden las máquinas (sin subir), así la caldera no sube sola de noche mientras nada cambie.
 *  - Quien NO sabe (sin enseñar) echa para que se mueva y no mira el manómetro: no baja el fuego cuando silba, y si la
 *    caldera silba `SILBA_TRABA` horas seguidas traba la válvula para que se calle (lo que hacían los fogoneros novatos
 *    de verdad). Por eso la causa del reventón que sigue es "fogonero sin enseñar".
 *  - El agua: quien sabe rellena bajo `RELLENA_SABE`; quien no, bajo `RELLENA_NOVATO`. Sin agua cerca, quien sabe la
 *    apaga antes de que falte; quien no, sigue.
 */
import { FUERZA_DA_INDUSTRIA, PRESION_SILBA, CALDERA_POCA_AGUA } from "../industria/api";

export const PRESION_BAJA = 40;
export const PRESION_ALTA = 65;
/** Horas seguidas silbando con un novato al lado hasta que traba la válvula. */
export const SILBA_TRABA = 3;
export const RELLENA_SABE = 60;
export const RELLENA_NOVATO = 25;
/** Lo que gasta de agua por hora cada punto de fuego (%). */
export const AGUA_POR_FUEGO = 4;
/** Desde esta presión la caldera da todo su empuje; por debajo, en proporción. */
export const PRESION_PLENA = 40;

/** Lo que da una caldera esta hora (rueda del agua = 100), según su presión. */
export function daCaldera(p: number): number {
  const q = Math.max(0, Math.min(PRESION_PLENA, Math.floor(p)));
  return Math.floor((FUERZA_DA_INDUSTRIA.caldera * q) / PRESION_PLENA);
}

/** Lo que las máquinas gastan de presión por hora (0..30) por lo que esta caldera entrega (0..150). */
export function sacaDe(entrega: number): number {
  return Math.max(0, Math.min(30, Math.floor((Math.max(0, entrega) * 30) / FUERZA_DA_INDUSTRIA.caldera)));
}

export interface Decision {
  fuego: number;
  rellena: boolean;
  /** El novato trabó la válvula (silbó demasiado). */
  traba: boolean;
  /** El que sabe soltó una válvula trabada a mano. */
  destraba: boolean;
}

/**
 * Lo que hace quien está en la caldera esta hora. `silbaH`: horas seguidas que lleva silbando; `trabadaMano`: la válvula
 * la trabó un novato (quien sabe la suelta; la trabada por óxido pide Limpiar). `aguaCerca`: hay agua para rellenar.
 */
export function decidir(o: {
  sabe: boolean; p: number; fuego: number; saca: number; agua: number; aguaCerca: boolean; silba: boolean; silbaH: number;
  trabadaMano: boolean; valvulaBuena: boolean; sinCarga: boolean;
}): Decision {
  const base = Math.max(0, Math.min(3, Math.floor(o.saca / 10)));
  const d: Decision = { fuego: o.fuego, rellena: false, traba: false, destraba: false };
  if (o.sabe) {
    if (o.trabadaMano) d.destraba = true;
    if (o.silba || o.p >= PRESION_SILBA) d.fuego = Math.max(0, base - 1);
    else if (o.p >= PRESION_ALTA) d.fuego = base;
    else if (o.p < PRESION_BAJA) d.fuego = Math.min(3, base + 1);
    else d.fuego = Math.min(d.fuego, base + 1);
    if (o.agua < RELLENA_SABE && o.aguaCerca) d.rellena = true;
    if (!o.aguaCerca && o.agua < CALDERA_POCA_AGUA + 10) d.fuego = 0;
  } else {
    // Echa para que se mueva y no mira el manómetro.
    d.fuego = Math.max(o.fuego, Math.min(3, base + 1));
    if (o.agua < RELLENA_NOVATO && o.aguaCerca) d.rellena = true;
    if (o.silba && o.silbaH + 1 >= SILBA_TRABA && o.valvulaBuena) d.traba = true;
  }
  if (o.sinCarga) d.fuego = 0;
  return d;
}

/** El fuego que deja quien sabe al irse a dormir: lo justo para lo que piden, sin subir. */
export function fuegoAlDormir(saca: number): number {
  return Math.max(0, Math.min(3, Math.floor(saca / 10)));
}
