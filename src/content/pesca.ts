/**
 * Textos de la pesca por su cuenta (systems/pesca-sola.ts; decisión "La pesca por su cuenta" en docs/decisiones.md).
 * Propios. Una línea por cosa: la causa ≤ 80 caracteres.
 */

const s = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const PESCA = {
  causa: {
    /** Por qué eligieron este puesto: la comida y lo que tiene el agua. */
    comida: (dias: number, meta: number, peces: string) => `Hay comida para ${s(dias, "día", "días")} (quieren ${meta}) y aquí hay ${peces}`,
    /** El puesto de antes se cansó y se mudaron. */
    mudan: (donde: string) => `La orilla de ${donde} se cansó: pescan en otra`,
  },
  /** La orilla pescada todos los días (la causa de que den menos o paren). */
  cansada: {
    poco: (veces: number) => `Pican menos: pescaron aquí ${s(veces, "vez", "veces")} hace poco`,
    descansa: (dias: number) => `La orilla descansa: pescaron mucho aquí. Vuelven a pescar en ~${s(dias, "día", "días")}`,
  },
  fantasma: "Mañana empiezan a pescar aquí.",
  suyo: "Lo eligieron ellos.",
  /** Mensajes de la barra (una vez por cosa). */
  toast: {
    ponen: (donde: string, causa: string) => `Pescarán en ${donde}: ${causa.charAt(0).toLowerCase()}${causa.slice(1)}.`,
    empiezan: (donde: string) => `Ya pescan en ${donde}.`,
    dejan: (donde: string, por: string) => `Dejan de pescar en ${donde}: ${por}.`,
    quitar: "Se quitó el puesto. Pueden elegir otro lejos de ahí.",
    noaqui: "No pescarán solos cerca de aquí.",
    permitir: "Pueden volver a pescar solos aquí.",
  },
  por: {
    seca: "se secó",
    helada: "se heló",
    sinPeces: "quedan pocos peces",
    peligro: "ahí es peligroso",
    lejos: "ya no se llega",
  },
  hoja: {
    /** "Lo que falta", fila Comer. */
    pescan: (donde: string) => `Pescan en ${donde}`,
    manana: (donde: string) => `Mañana pescan en ${donde}`,
  },
  boton: { quitar: "✕ Quitar", noaqui: "⊘ No aquí", permitir: "Permitir" },
  /** El "¿Cuánto hacen solos?" por debajo de su nivel (la tarjeta del agua). */
  nota: "Con «Hacen mucho» eligen solos dónde pescar.",
};
