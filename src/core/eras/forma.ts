/**
 * La forma de la era, para que los sistemas la lean sin importar el módulo de eras (que importa medio núcleo): la
 * pone installEras y la leen huertos (los surcos con dueño), lugar (lo de todos), el saber y la sociedad (la casa de
 * los mayores). Decisión "Propuesta: el paso de era con sentido" (24 de diciembre de 2026). Sin módulo de eras, nada.
 */
const registro = new WeakMap<object, () => readonly string[]>();

/** Lo pone installEras: las formas de las eras alcanzadas (índice = era; "" sin forma). */
export function ponerFormas(sim: object, f: () => readonly string[]): void {
  registro.set(sim, f);
}

/** La forma de la era actual ("" si no tiene o no hay módulo de eras). */
export function formaDe(sim: object): string {
  const fs = registro.get(sim)?.();
  return fs && fs.length ? fs[fs.length - 1] : "";
}

/** ¿La colonia vive con esta forma (de la era actual o de una anterior que no perdió)? */
export function tieneForma(sim: object, id: string): boolean {
  return registro.get(sim)?.().includes(id) ?? false;
}
