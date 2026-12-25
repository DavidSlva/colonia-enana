/**
 * Fase 10, tramo 10f, "Lo hondo": textos y números (docs/diseno.md, fila 10f de "Fase 10: tramos paralelos y sus
 * contratos" y la regla 8 de "Varias ciudades y mapas grandes", "el fondo se abre al bajar"; decisión "Fase 10, tramo
 * 10f" en docs/decisiones.md). El código está en src/core/hondo/ y el generador por capa en src/core/worldgen-hondo.ts.
 *
 * Lo invisible siempre avisa (cimiento 16): la roca tibia (el Mar de Brasa detrás) avisa antes de picar y la brasa que
 * sube por una boca avisa los días de `brasaAvisoDias` (src/content/edades.ts); lo que se ve (la mina que cruje) tiene su
 * señal y, en calmo y clásico, su carta antes (`minaCrujeDias`).
 */
import type { Capa } from "../core/edades/api";

/** Niveles del mapa de hoy (128 × 128 × 10): lo hondo empieza debajo. Sin niveles hondos el tramo no hace nada. */
export const NIVELES_HOY = 10;
/** Distancia (Chebyshev, en su nivel; o hasta dos niveles encima) a la que la roca está tibia junto a la brasa. */
export const RADIO_TIBIA = 2;
/** Nivel desde el que la roca cruje si se abre un vano ancho sin pilar (la roca honda alta y lo de abajo). */
export const NIVEL_CRUJE = 19;
/** Lado del vano que cruje: un cuadrado de VANO × VANO casillas abiertas sin una sola de roca. */
export const VANO = 5;
/** Radio del derrumbe alrededor del centro del vano (un cuadrado de 2·r + 1). */
export const DERRUMBE_R = 1;
/** Piedra que cuesta apuntalar (un pilar en el centro del vano). */
export const PILAR_PIEDRA = 2;
/** Casillas (radio, en su nivel) que llena la brasa que sube por una boca. */
export const BOCA_R = 2;
/** Tope de crujidos y bocas vivos a la vez (lo demás espera a que se resuelvan). */
export const HONDO_TOPE = 16;
/** Ascuanas que llegan a la roca tibia cuando se abre (si su especie existe). */
export const ASCUANAS_LLEGAN = 2;

/** Nombre de cada capa en palabras (la tarjeta, la crónica). */
export const NOMBRE_CAPA: Readonly<Record<Capa, string>> = {
  roca_alta: "la roca alta",
  caverna_alta: "la caverna alta",
  roca_media: "la roca media",
  caverna_media: "la caverna media",
  roca_honda_alta: "la roca honda alta",
  caverna_honda: "la caverna honda",
  roca_honda: "la roca honda",
  mar_de_brasa: "el Mar de Brasa",
  fundido: "la piedra fundida",
};

/** Las capas cuya primera casilla cavada es un momento (crónica, `hondo:abierto`). */
export const CAPAS_MOMENTO: readonly Capa[] = ["roca_media", "caverna_media", "roca_honda_alta", "caverna_honda", "roca_honda", "mar_de_brasa"];

export const HONDO_TXT = {
  abierto: (capa: string, z: number) => `Se abrió ${capa}: la primera galería del nivel ${z}.`,
  abiertoCausa: (capa: string, z: number) => `Una escalera o una galería llegó al nivel ${z}, el primero de ${capa}.`,
  abiertoCronica: (capa: string, z: number, quien: string) => `${quien} cavó la primera galería de ${capa}, en el nivel ${z}.`,
  abiertoBrasa: (z: number) => `La roca del nivel ${z} está tibia y negra: más abajo corre la piedra como agua.`,

  // La roca tibia (lo invisible avisa antes de picar).
  tibiaTitulo: "La roca está tibia",
  tibiaTexto: (n: number, z: number, lado: string) =>
    `${n === 1 ? "Una casilla marcada para picar está" : `${n} casillas marcadas para picar están`} tibias, en el nivel ${z} (${lado}). ` +
    `Detrás está el Mar de Brasa. Si se pica la roca que lo toca, la brasa sube por la boca y llena lo cavado alrededor. Por ahora no se marcaron.`,
  tibiaCausa: "La roca que toca el Mar de Brasa se calienta: a dos casillas ya se nota tibia en la mano.",
  tibiaOpciones: ["Dejar la roca", "Picar igual"] as const,
  tibiaNo: "No se picará la roca tibia.",
  tibiaSi: (n: number) => `Marcadas ${n === 1 ? "la casilla" : `las ${n} casillas`} de roca tibia: si se pica la que toca la brasa, se abre una boca.`,
  tibiaCronica: (z: number) => `Picando en el nivel ${z}, la roca se puso tibia: allá abajo está el Mar de Brasa.`,

  // La boca (lo que sube del Mar de Brasa: invisible hasta que sube, avisa los días de la dificultad).
  bocaTitulo: "La brasa sube por la boca",
  bocaTexto: (z: number, dias: number) =>
    `Se picó la roca que tocaba el Mar de Brasa en el nivel ${z} y se abrió una boca. ` +
    `En ${dias === 1 ? "un día" : `${dias} días`} la brasa llenará lo cavado a su alrededor. "Tapar la boca": echan piedra en ella hasta cerrarla.`,
  bocaCausa: 'Se confirmó picar la roca tibia (la carta "La roca está tibia"): la piedra fundida busca el hueco.',
  bocaOpciones: ["Tapar la boca", "Dejar que suba"] as const,
  bocaTapada: (z: number) => `Taparon la boca del nivel ${z} con piedra: la brasa quedó del otro lado.`,
  bocaSinPiedra: "No hay piedra para tapar la boca: la brasa subirá.",
  bocaSube: (z: number, n: number) => `La brasa subió por la boca del nivel ${z} y llenó ${n === 1 ? "una casilla" : `${n} casillas`} de lo cavado.`,
  bocaCronica: (z: number, n: number) => `La brasa subió por la boca del nivel ${z} y se tragó ${n === 1 ? "una casilla" : `${n} casillas`} de galería.`,
  bocaSalvados: (n: number) => ` ${n === 1 ? "Uno salió" : `${n} salieron`} a tiempo de lo que se llenó.`,

  // La mina que cruje (se ve: la señal; en calmo y clásico, carta antes).
  crujeTitulo: "La montaña cruje",
  crujeTexto: (z: number, dias: number) =>
    `En el nivel ${z} se abrió un vano ancho sin pilar y la roca cruje. ` +
    (dias > 0 ? `En ${dias === 1 ? "un día" : `${dias} días`} el techo cae. ` : "El techo va a caer. ") +
    `"Apuntalar": levantan un pilar de piedra en el medio.`,
  crujeCausa: (v: number) => `La roca honda no aguanta un vano de ${v} × ${v} sin un pilar que la sostenga.`,
  crujeOpciones: ["Apuntalar", "Dejarla"] as const,
  crujeSenal: (z: number) => `La roca cruje en el nivel ${z}: hay un vano ancho sin pilar.`,
  crujePilar: (z: number) => `Levantaron un pilar en el nivel ${z}: la roca dejó de crujir.`,
  crujeSinPiedra: `No hay piedra para el pilar: la roca sigue crujiendo.`,
  crujeAguanta: (z: number) => `La roca del nivel ${z} dejó de crujir: algo la sostiene.`,
  derrumbe: (z: number, n: number) => `Se cayó el techo en el nivel ${z}: ${n === 1 ? "una casilla" : `${n} casillas`} de roca suelta.`,
  derrumbeCronica: (z: number) => `La montaña cayó en el nivel ${z}, donde la roca había crujido.`,
  derrumbeSalvados: (n: number) => ` ${n === 1 ? "Uno estaba debajo y salió" : `${n} estaban debajo y salieron`} a tiempo.`,

  // Las heridas de lo hondo (6c-3, tajada 3; punto 4 de "Lo que queda de 10f"): quien no salió de lo que se llena o cae.
  bocaQuemados: (nombres: string) => ` La brasa alcanzó a ${nombres}.`,
  bocaOrigen: (z: number) => `la brasa que subió por la boca del nivel ${z}`,
  derrumbeHeridos: (nombres: string) => ` Las piedras alcanzaron a ${nombres}.`,
  derrumbeOrigen: (z: number) => `el techo que cayó en el nivel ${z}`,
  /** La cadena de lo que pasó (el hecho publicado: 10h la cuenta). */
  cadenaAviso: (dias: number) => `Hubo ${dias === 1 ? "un día" : `${dias} días`} de aviso.`,
  cadenaBoca: "Nadie tapó la boca.",
  cadenaCruje: "Nadie apuntaló el vano.",
  cadenaMuere: (n: string) => `${n} estaba justo ahí y no salió.`,

  // Las criaturas hondas en su capa.
  llegaOyelejos: (z: number) => `Algo responde al pico en la caverna honda, nivel ${z}.`,
  llegaAscuana: (z: number) => `Piedra caliente que humea en el nivel ${z}: algo busca el calor de la brasa.`,
} as const;

/** El lado del mapa en palabras (para decir dónde está lo tibio). */
export function ladoDe(x: number, y: number, w: number, h: number): string {
  const ns = 3 * y < h ? "nor" : 3 * y >= 2 * h ? "sur" : "";
  const eo = 3 * x < w ? "oeste" : 3 * x >= 2 * w ? "este" : "";
  if (!ns && !eo) return "en el medio";
  if (!eo) return ns === "nor" ? "al norte" : "al sur";
  if (!ns) return `al ${eo}`;
  return `al ${ns}${eo}`;
}
