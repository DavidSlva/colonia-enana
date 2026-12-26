/**
 * Peleas y monstruos, parte 7 ("Huellas y fama", 2026-12-26): los textos de la fama. La crónica ya nombraba batallas
 * y daba epíteto a quien sostuvo la boca (src/core/events/rarezas/guerra.ts) y anotaba quién mató a una Grande
 * (src/core/criaturas/grandes.ts); aquí se suma con qué arma, quién cubrió a quién y cómo cayó, y el apodo que sale
 * de eso (lo lee la biografía). Todo en pasado y sin números del sistema (src/core/testing/voz.ts).
 */

/** Con qué peleó, por lo que llevaba en la mano (la 9c) o, sin arma, la herramienta del trabajo o los puños. */
export type ArmaFama = "lanza" | "maza" | "hacha" | "espada" | "honda" | "herramienta" | "mano";

/** "con su lanza", "a mano limpia"… */
export const CON_ARMA: Record<ArmaFama, string> = {
  lanza: "con su lanza",
  maza: "con su maza",
  hacha: "con su hacha",
  espada: "con su hoja",
  honda: "con su honda",
  herramienta: "con la herramienta del trabajo",
  mano: "a mano limpia",
};

/** El apodo por el arma, sin artículo (el artículo va por quien lo lleva). */
const POR_ARMA: Record<ArmaFama, { el: string; la: string }> = {
  lanza: { el: "el de la Lanza", la: "la de la Lanza" },
  maza: { el: "el de la Maza", la: "la de la Maza" },
  hacha: { el: "el del Hacha", la: "la del Hacha" },
  espada: { el: "el de la Hoja", la: "la de la Hoja" },
  honda: { el: "el de la Honda", la: "la de la Honda" },
  herramienta: { el: "Manos de Oficio", la: "Manos de Oficio" },
  mano: { el: "Puño de Piedra", la: "Puño de Piedra" },
};

export const FAMA = {
  /** El apodo de quien sostuvo la boca: si cubrió a alguien que cayó, eso pesa más que el arma. */
  apodoHeroe: (arma: ArmaFama, fem: boolean, cubierto: string | null): string =>
    cubierto ? `Escudo de ${cubierto}` : fem ? POR_ARMA[arma].la : POR_ARMA[arma].el,
  /** El apodo de quien dio el último golpe a una Grande. */
  apodoGrande: (fem: boolean): string => (fem ? "la Tumbabestias" : "el Tumbabestias"),
  /** El epíteto de quien sostuvo la boca, con el arma y a quién cubrió (≤ 180). */
  heroe: (n: string, ep: string, b: string, arma: ArmaFama, cubierto: string | null) =>
    `A ${n} le dicen ${ep} desde ${b}: sostuvo la boca ${CON_ARMA[arma]}${cubierto ? ` y cubrió a ${cubierto} cuando cayó` : ""}.`,
  /** Cómo cayó la Grande: quién, con qué, dónde y quién cubrió a quién (`cubre` null: lo cubrió el mismo que la mató; ≤ 230). */
  grande: (n: string, quien: string, arma: ArmaFama, foso: boolean, cubre: string | null, cubierto: string | null) =>
    `${quien} mató a ${n} en la gran cacería${foso ? ", junto al foso" : ""}: le dio el último golpe ${CON_ARMA[arma]}` +
    (cubierto ? (cubre ? `, y ${cubre} cubrió a ${cubierto} cuando cayó.` : `, después de cubrir a ${cubierto} cuando cayó.`) : "."),
} as const;
