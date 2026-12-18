/**
 * Fase 6e, "Lo que se sabe se ve" (cimiento 19; "Descubrimientos que se ven" en docs/diseno.md): los textos de la
 * primera vez que se usa un saber, de la brasa dormida y de la tabla de muescas. Texto propio. Cada frase dice solo
 * lo que la simulación hizo de verdad (src/core/systems/vista.ts y stoneage.ts).
 *
 * Límites (los de las cartas): la tira, una línea de 60 letras como mucho con el nombre de pila; la crónica, 100 con el
 * nombre completo (la crónica lo vuelve tocable).
 */

/** La primera vez que se usa un descubrimiento: la tira de abajo y la línea de la crónica. Clave = id del saber. */
export const PRIMERA_VEZ: Readonly<Record<string, { tira: (a: string) => string; cronica: (a: string) => string }>> = {
  brasa_dormida: {
    tira: (a) => `${a} tapa la brasa: alumbra menos y las fieras se acercan`,
    cronica: (a) => `Esa noche ${a} tapó la brasa con ceniza y por primera vez una hoguera durmió hasta el alba.`,
  },
  muescas: {
    tira: (a) => `${a} marca la primera muesca de la cuenta`,
    cronica: (a) => `${a} clavó la tabla de muescas junto al fuego y marcó la primera: desde ese día se cuenta.`,
  },
  punta_endurecida: {
    tira: (a) => `${a} sale a cazar con la primera punta negra`,
    cronica: (a) => `${a} cazó por primera vez con una lanza de punta endurecida al fuego.`,
  },
  piedra_pulida: {
    tira: (a) => `${a} cava con el primer pico pulido`,
    cronica: (a) => `${a} cavó por primera vez con un pico de piedra pulida, que brilla y no se mella.`,
  },
  // Fase 6b, agua viva (systems/agua.ts y agua-obras.ts).
  arpon: {
    tira: (a) => `${a} saca el primer pez con arpón de hueso`,
    cronica: (a) => `${a} pescó por primera vez con un arpón de hueso: la púa no dejó escapar al pez.`,
  },
  trenzado: {
    tira: (a) => `${a} tiende la primera nasa: pesca sola`,
    cronica: (a) => `${a} trenzó la primera nasa y la tendió en el agua: desde entonces hay peces sin nadie en la orilla.`,
  },
  galeria: {
    tira: (a) => `${a} saca el primer balde del pozo`,
    cronica: (a) => `${a} apuntaló el primer pozo hasta el agua de abajo y sacó el primer balde.`,
  },
  acequia: {
    tira: (a) => `El agua corre por la acequia de ${a}`,
    cronica: (a) => `${a} abrió la última piedra y el agua corrió por la primera acequia hasta los huertos.`,
  },
};

/** Cuando nadie en particular lo hizo (o ya no está): el sujeto de la frase. */
export const ALGUIEN = "Alguien";

/** Tarjeta de la hoguera: la brasa dormida (luz o leña). */
export const BRASA = {
  titulo: "De noche",
  duerme:
    "Duerme de noche: la brasa tapada con ceniza gasta la mitad, da calor y se asa en ella, pero alumbra solo 2 casillas y al corro que duerme alrededor: las fieras se acercan al resto.",
  vela:
    "Alumbra entera toda la noche: las fieras no entran a 5 casillas, pero gasta el doble que dormida.",
  ahora: "Ahora duerme: brasa roja bajo la ceniza.",
  noSabe: "Nadie sabe tapar la brasa: de noche arde entera y gasta lo mismo que de día.",
  dormir: "🌙 Que duerma",
  velar: "🔥 Luz toda la noche",
  todasDormir: "Todas duermen",
  todasVelar: "Todas con luz",
} as const;

/** Tarjeta de la tabla de muescas. */
export const TABLA = {
  titulo: "🪵 Tabla de muescas",
  texto: (dias: number) =>
    `Una muesca por cada día desde que se cuenta (${dias}). Con ella el almacén dice números exactos y para cuántos días alcanza la comida.`,
  olvidada: "Nadie sabe ya leer las muescas: la tabla sigue ahí, pero el almacén volvió a las palabras.",
} as const;

/**
 * Para cuántos días alcanza algo, en palabras (sin "Muescas de cuenta" la colonia no cuenta los días). Los avisos
 * siguen saliendo igual (cimiento 16): lo que se pierde es la precisión.
 */
export function diasEnPalabras(dias: number): string {
  if (!Number.isFinite(dias)) return "para mucho tiempo";
  if (dias < 1) return "ni para hoy";
  if (dias < 3) return "para un par de días";
  if (dias < 8) return "para unos días";
  if (dias < 15) return "para menos de una estación";
  if (dias < 30) return "para una estación o algo más";
  return "para mucho tiempo";
}

/** Cuánto del invierno cubre la comida, en palabras. */
export function inviernoEnPalabras(cubre: number, dias: number): string {
  const f = dias > 0 ? cubre / dias : 1;
  if (f >= 1) return "todo el invierno";
  if (f >= 0.75) return "casi todo el invierno";
  if (f >= 0.45) return "la mitad del invierno, más o menos";
  if (f >= 0.2) return "un pedazo del invierno";
  return "muy poco del invierno";
}

/**
 * Cuenta de las lunas (clave calendario): días hasta la primera helada, la del comienzo de la próxima estación que hiela
 * en este lugar (`cold` por estación, de clima.ts). 0 si ya hiela hoy; null si en este lugar no hiela nunca.
 */
export function heladaEnDias(tick: number, cold: readonly boolean[], ticksPerDay: number, daysPerSeason: number): number | null {
  const season = Math.floor(tick / (ticksPerDay * daysPerSeason)) % 4;
  if (cold[season]) return 0;
  const dayInSeason = Math.floor((tick % (ticksPerDay * daysPerSeason)) / ticksPerDay);
  for (let k = 1; k <= 4; k++) if (cold[(season + k) % 4]) return (k - 1) * daysPerSeason + (daysPerSeason - dayInSeason);
  return null;
}

/** Línea de la helada para el almacén (con la Cuenta de las lunas). */
export function heladaTexto(dias: number | null): string {
  if (dias === null) return "🌙 Por las lunas: en este lugar no hiela.";
  if (dias === 0) return "🌙 Por las lunas: ya es tiempo de helada.";
  return `🌙 Por las lunas: la primera helada llega en ${dias} ${dias === 1 ? "día" : "días"}.`;
}
