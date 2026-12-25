/**
 * Los cuidados: obras sin piedra (systems/cuidados.ts; decisión "Obras sin piedra: caminos, salas y lo gastado" en
 * docs/decisiones.md, aprobada por David el 2026-12-25 con "Las tres"). Números y textos propios; cada línea, corta
 * (la ficha y la lista de colonos, 384 px; la tarjeta ≤ 80 letras). Puntos de partida para ajustar al medir.
 */
import { SALA_EL } from "./cava";

/** Desgaste que deja una pisada mirada (cada CUIDADOS_PERIODO ticks) en un suelo que se gasta. */
export const GASTE_PASO = 1;
/** Desde aquí el suelo pide que lo asienten o apisonen; desde GASTE_FLOJO ya se tropieza (y la sala se ve descuidada). */
export const GASTE_PIDE = 6;
export const GASTE_FLOJO = 48;
export const GASTE_MAX = 96;
/** Casillas de suelo que se recuerdan como mucho (las más pisadas se anotan primero; no recorre el mapa). */
export const SUELOS_MAX = 2048;

/** Uso que deja cada persona despierta mirada en una sala sobre cada pieza de esa sala. */
export const USO_PIEZA = 1;
/** Desde aquí la pieza pide un repaso; desde PIEZA_GASTADA la sala se ve descuidada. */
export const PIEZA_PIDE = 16;
export const PIEZA_GASTADA = 120;
export const PIEZA_MAX = 200;

/** Uso de un jergón por cada mirada de alguien que duerme en él; pide mullirlo, y aplastado baja el dormitorio. */
export const JERGON_PIDE = 24;
export const JERGON_APLASTADO = 120;
export const JERGON_MAX = 200;

/** Herramientas: se repasa el filo en el tramo "gastado" (de 15 a 40 % de lo que dura); vuelve hasta aquí (%). */
export const FILO_VUELVE = 55;
/** Lo que dura como máximo baja a este % en cada repaso (el filo se come la piedra), y repasos como mucho. */
export const FILO_MAX = 94;
export const FILO_VECES = 3;

/** Ticks de cada cuidado (a velocidad 100 %). */
export const ASENTAR_TICKS = 100;
export const REPASAR_TICKS = 120;
export const MULLIR_TICKS = 80;
export const AFILAR_TICKS = 90;

/** Qué suelo es (para la etiqueta). */
export const enum Suelo {
  Losa = 0,
  Pasillo = 1,
  Sala = 2,
}

const salaEl = (t: number): string => SALA_EL[t] ?? "la sala";

export const CUIDADOS = {
  /** La ficha: asentar una losa, apisonar el pasillo o el suelo de una sala. */
  suelo: (s: Suelo, sala: number, trabajando: boolean) =>
    s === Suelo.Losa
      ? trabajando
        ? "Asentando una losa: la aflojaron los pasos"
        : "Va a asentar una losa floja"
      : s === Suelo.Sala
        ? trabajando
          ? `Apisonando ${salaEl(sala)}: el paso lo ahondó`
          : `Va a apisonar ${salaEl(sala)}`
        : trabajando
          ? "Apisonando el pasillo: el paso lo ahondó"
          : "Va a apisonar el pasillo",
  /** Repasar una pieza de sala (la lámpara se limpia de hollín). */
  pieza: (lampara: boolean, sala: number, trabajando: boolean) =>
    lampara
      ? trabajando
        ? `Limpia el hollín de la lámpara de ${salaEl(sala).replace(/^(el|la) /, "")}`
        : "Va a limpiar una lámpara"
      : trabajando
        ? `Repasando lo de ${salaEl(sala)}: lo gastó el uso`
        : `Va a repasar lo de ${salaEl(sala)}`,
  mullir: (trabajando: boolean) => (trabajando ? "Mullendo un jergón: quedó aplastado de dormir" : "Va a mullir un jergón"),
  afilar: (trabajando: boolean) => (trabajando ? "Repasa el filo de su herramienta: estaba gastada" : "Va a repasar el filo"),
  /** La barra, una vez por sala que se descuida (sin números). */
  descuidada: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} se ve descuidada: nadie tuvo tiempo de repasarla.`,
};
