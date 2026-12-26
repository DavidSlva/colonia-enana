/**
 * Sequías con historia, parte 1: "Años secos de verdad" (diseño aprobado por David el 2026-12-26; decisión "Sequías,
 * parte 1" en docs/decisiones.md). Textos propios de la carta, la barra, los bancales y la crónica. Nunca dicen cuánto
 * va a durar la sequía; lo narrado va sin cifras del sistema (content/voz.ts).
 */
import { enLetras } from "./voz";

const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

/** Lo que dicen los bancales y el almacén del lugar mientras dura (huertos.ts). */
export const HUERTOS_SEQUIA = {
  /** Tras "les falta agua: ". `hay`: "hay" o "había". */
  bancal: (hay: string) => `${hay} sequía y no llueve (junto a un río o un acuífero, algo más)`,
  lugar: "Con la sequía casi no crecen, ni regándolos; junto a un río o un acuífero, algo más.",
  porque: "Hay sequía: no llueve y casi no crece aunque lo rieguen (junto a un río o un acuífero, algo más).",
};

/** La carta de cada primavera seca: que no llovió y para cuántos días hay comida (nunca cuánto falta). */
export const CARTA_SEQUIA = {
  titulo: (otraVez: boolean) => (otraVez ? "Otro año sin lluvia" : "No llovió"),
  texto: (o: { otraVez: boolean; comida: number; bocas: number; dura: number; mas: boolean; rio: boolean; seco: boolean }) =>
    `${o.otraVez ? "Otra primavera llegó sin lluvia" : "La primavera llegó sin lluvia"}: las charcas bajan, la ladera da poco y los huertos casi no crecen, ni regándolos` +
    `${o.rio ? "; junto al río o al acuífero crecen algo más" : ""}${o.seco ? ". Aquí, donde ya llovía poco, se nota más" : ""}. ` +
    `Hoy hay ${o.comida} de comida para ${o.bocas} enanos: al ritmo de ahora alcanza para ${o.mas ? "más de " : ""}${dias(o.dura)}. ` +
    `Qué hacer: guardar lo que se pueda, pescar, cazar y cocinar, y plantar junto al agua que no se acaba${o.rio ? " (el río o el acuífero)" : ", si se la encuentra"}.`,
  causa: (region: string, dura: number, mas: boolean, bocas: number) =>
    `No llovió${region ? ` en ${region}` : ""} esta primavera. Comida para ${mas ? "más de " : ""}${dias(dura)} con ${bocas} enanos.`,
  barra: (dura: number, mas: boolean) => `No llovió: la comida guardada alcanza para ${mas ? "más de " : ""}${dias(dura)}.`,
};

/** La lluvia que la termina (carta buena y barra). */
export const LLUVIA = {
  titulo: "Llovió",
  texto: "Por fin llovió. Las charcas vuelven a juntar agua y los huertos vuelven a crecer.",
  causa: "Terminó la sequía.",
  barra: "Llueve: terminó la sequía.",
};

/** La crónica: un solo hilo por sequía (cronica/hilos.ts, clave "sequia:<tick de inicio>"). */
export const CRONICA_SEQUIA = {
  empieza: [
    "La primavera llegó sin lluvia. Las charcas empezaron a bajar y los huertos se quedaron quietos.",
    "Ese año no llovió: la tierra se agrietó y los bancales dejaron de crecer.",
    "Las nubes pasaron de largo toda la primavera. Empezó la sequía.",
  ],
  sigue: ["Pasó otro año y la lluvia siguió sin venir.", "Volvió la primavera, pero no la lluvia."],
  /** `anios`: años que duró (0: menos de una estación de cada cuatro, una sequía corta). */
  fin: (anios: number) =>
    anios <= 0
      ? "Después de una temporada sin lluvia, por fin llovió y las charcas volvieron a juntar agua."
      : anios <= 1
      ? "Después de un año entero seco, por fin llovió y las charcas volvieron a juntar agua."
      : `Después de ${enLetras(anios)} años sin lluvia, por fin llovió. Las charcas volvieron a juntar agua y los huertos, a crecer.`,
};

/** Cómo termina el hilo si la sequía sigue cuando termina el capítulo (cronica/texto.ts). */
export const H_SEQUIA_SIGUE = ["La lluvia seguía sin venir.", "La tierra seguía seca."] as const;
