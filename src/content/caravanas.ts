/**
 * Fase 7c, tramo 2: "Los que van" (caravanas propias), las rutas que se aprenden, lo que vuelven contando y la deuda
 * que se hereda (fichas 28 a 32 en docs/diseno.md, "Comercio"). Texto propio. El motor está en src/core/comercio/caravana.ts.
 *
 * Toda frase dice lo que la simulación hizo: quién fue, qué llevó, lo que pasó en cada día de marcha (la causa sale de
 * la celda del mundo: `riesgoCelda` de la 7b) y lo que contaron (sale del estado del clan).
 */
import { partesFrase } from "./ciudades";

/** Gente de la caravana: la voz del trato y de 1 a 3 cargadores. */
export const VAN_MIN = 2;
export const VAN_MAX = 4;
/** Lotes que carga cada persona. */
export const CARGAS_POR_PERSONA = 2;
/** Adultos que tienen que quedar en casa. */
export const QUEDAN_MIN = 5;
/** Días de comida por cabeza que tienen que quedar para los que se quedan. */
export const QUEDA_COMIDA_DIAS = 5;
/** Edad más alta de quien va. */
export const VAN_EDAD_MAX = 55;
/** Un destino a más de esto no se alcanza (días de ida). */
export const DIAS_MAX = 12;
/** Lo que se conoce una ruta baja el riesgo: ×100 / (100 + 25 × viajes), con viajes hasta 8 (un tercio). */
export const RUTA_POR_VIAJE = 25;
export const RUTA_VIAJES_TOPE = 8;
/** Viajes desde los que una senda es un camino. */
export const CAMINO_DESDE = 3;
/** Una ruta donde murió alguien es peligrosa por una estación. */
export const PELIGROSA_DIAS = 15;
/** Percance: cada cuánto mata (1 de cada N) y qué parte de la carga se lleva (1/N). */
export const PERCANCE_MATA = 3;
export const PERCANCE_CARGA = 4;
/** La voz de la sociedad deja de cargar en el ánimo la deuda heredada cuando la cuenta vuelve a esto. */
export const DEUDA_HEREDA_DESDE = 20;
/** Con esta confianza, un clan perdona la mitad de lo que le debía un muerto. */
export const PERDONA_CONFIANZA = 50;

/** Riesgo de todo el viaje (ppm sumados de ida y vuelta) en palabras. */
export function riesgoPalabra(ppm: number): string {
  if (ppm < 60_000) return "seguro";
  if (ppm < 200_000) return "con algún peligro";
  if (ppm < 450_000) return "peligroso";
  return "muy peligroso";
}

const CAUSA: Record<string, string> = { clan: "un clan belicoso", fieras: "las fieras", frio: "el frío del paso", sed: "la sed", rio: "el río crecido", bestia: "una bestia grande que ronda" };
export const causaCamino = (c: string) => (c.startsWith("hueste:") ? `una hueste de los ${c.slice(7)}` : (CAUSA[c] ?? "el camino"));

const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

export const VAN = {
  boton: "🐂 Ir a tratar",
  sinSaber: "Falta saber: Los que van (nadie sabe armar una caravana).",
  yaVan: "Ya hay una caravana nuestra en camino.",
  lejos: (dias: number) => `Queda a ${plural(dias, "día", "días")}: demasiado lejos para ir y volver.`,
  disperso: "Ese clan ya no existe.",
  cerrado: (clan: string, frase: string) => `Los ${clan} no quieren tratar: recuerdan que ${frase}.`,
  sinVoz: "No hay quien pueda hablar por la colonia y salir.",
  pocos: "No hay gente para mandar: quedarían muy pocos en casa.",
  nada: (destino: string) => `No hay nada apartado que valga algo para ${destino}.`,
  comida: (hay: number, pide: number) => `No alcanza la comida: el viaje pide ${pide} y en casa tienen que quedar los días de los que se quedan (hay ${hay}).`,
  aqui: "Es la ciudad que miras.",
  titulo: (destino: string) => `Los que van: a ${destino}`.slice(0, 32),
  texto: (quienes: string, lleva: string, comida: number, dias: number) =>
    `Van ${quienes}. Llevan ${lleva} y ${comida} de comida para el camino: ${plural(dias, "día", "días")} de ida, uno allá y la vuelta.`,
  causa: (pagan: string, riesgo: string, causa: string) => `${pagan} El camino es ${riesgo}${riesgo === "seguro" ? "" : `: ${causa}`}.`,
  pagan: (destino: string, que: string) => `En ${destino} pagan bien ${que}.`,
  paganCiudad: (destino: string) => `${destino} cambia a precio justo.`,
  opciones: ["No por ahora", "Que vayan"] as const,
  sale: (quienes: string, destino: string, dias: number) => `Salió la caravana a ${destino}: ${quienes}. Vuelven en ${plural(dias, "día", "días")}.`,
  yaNo: "La caravana no salió: lo que se iba a llevar o la gente ya no estaban.",
  no: "La caravana se queda en casa.",
  cronicaPrimera: (guia: string, destino: string) => `${guia} guió la primera caravana de la colonia, a ${destino}.`,
  fila: (quienes: string, destino: string, fase: string, dias: number) => `${quienes} ${fase} ${destino}: vuelven en ${plural(dias, "día", "días")}.`,
  faseIda: "van a",
  faseAlla: "tratan en",
  faseVuelta: "vuelven de",
};

export const VUELTA = {
  titulo: (destino: string) => `Volvió la caravana de ${destino}`.slice(0, 32),
  tituloMala: (destino: string) => `Volvió con pena de ${destino}`.slice(0, 32),
  texto: (dimos: string, trajeron: string) => `Dimos ${dimos} y trajeron ${trajeron}.`,
  nadaTrajeron: "nada",
  camino: (partes: string[]) => (partes.length ? ` En el camino: ${partesFrase(partes)}.` : ""),
  cuentan: (partes: string[]) => (partes.length ? ` Cuentan que ${partesFrase(partes)}.` : ""),
  causa: "Allá tratan solos, sin el recargo del camino: lo cargamos nosotros. Lo que no trajeron queda a favor.",
  causaCiudad: "Entre ciudades del pueblo se cambia a precio justo de la estación; la cuenta del pueblo lo anota.",
  murio: (nombre: string, causa: string) => `${nombre} murió por ${causaCamino(causa)}`,
  perdio: (que: string, causa: string) => `${causaCamino(causa)} se llevó ${que}`,
  porqueMuerte: (destino: string, causa: string) => `Murió en el camino a ${destino}, por ${causaCamino(causa)}.`,
  cronica: (guia: string, destino: string, dimos: string, trajeron: string) => `${guia} volvió con la caravana de ${destino}: dimos ${dimos} y trajeron ${trajeron}.`,
  tabu: (clan: string, frase: string) => `los ${clan} devolvieron lo ofendido: para ellos ${frase}`,
  perdida: (destino: string) => `La caravana a ${destino} no volvió`.slice(0, 32),
  perdidaTexto: (destino: string, partes: string[]) => `Nadie volvió de ${destino}. ${partes.length ? `Se supo después: ${partesFrase(partes)}.` : ""}`.trim(),
  perdidaCausa: "Cada día de marcha cruza una celda del mundo con su peligro; murieron todos los que iban.",
  cronicaPerdida: (destino: string) => `La caravana a ${destino} no volvió: murieron todos en el camino.`,
  mula: "La mula que sabía el camino",
  mulaTexto: (destino: string, que: string) => `Murieron todos los que fueron a ${destino}, pero el hozador de carga conocía la ruta y volvió solo con ${que}.`,
  mulaCausa: "La ruta ya se había andado y el animal la recordaba: trajo la mitad de la carga.",
  cronicaMula: (destino: string) => `Nadie volvió de ${destino}: solo el animal de carga, que sabía el camino.`,
};

export const CUENTAN = {
  falta: (clan: string, que: string) => `en la tierra de los ${clan} falta ${que}`,
  aprecian: (clan: string, que: string) => `los ${clan} aprecian ${que}`,
  tabu: (voz: string, clan: string, frase: string) => `${voz} notó que para los ${clan} ${frase}`,
  masAlla: (otro: string, dias: number) => `más allá, a ${plural(dias, "día", "días")}, viven los ${otro}`,
  seArman: (otro: string) => `los ${otro} afilan hachas`,
  ciudad: (ciudad: string, gente: number, comida: number) => `en ${ciudad} son ${gente} y tienen ${comida} de comida`,
  /** Fase 8e, C5e: lo raro de las bestias que se dio, con su precio (pct de la cláusula "rareza": 300 → ×3). */
  rareza: (clan: string, que: string, pct: number) =>
    `los ${clan} pagaron como cosa rara ${que} (×${Math.floor(pct / 100)}${pct % 100 ? "," + String(pct % 100).padStart(2, "0").replace(/0$/, "") : ""})`,
};

export const RUTA = {
  /** Por la categoría que más trae (índice de Cat en content/comercio.ts). */
  nombre: (cat: number) => `el Camino ${["de la comida", "de la piedra", "del mineral", "del cuero", "del hueso", "de la leña", "de las herramientas", "de las vasijas"][cat] ?? "largo"}`,
  cronicaCamino: (destino: string, nombre: string) => `De tanto ir, la senda a ${destino} ya es un camino: lo llaman ${nombre}.`,
  linea: (nombre: string, viajes: number, estado: string) => `${nombre} · ${plural(viajes, "viaje", "viajes")} · ${estado}`,
  senda: "senda",
  camino: "camino",
  peligrosa: "peligrosa",
};

export const DEUDA = {
  palabra: (quien: string) => ` · la palabra es de ${quien}`,
  heredada: (quien: string, de: string) => ` · la palabra es de ${quien}, heredada de ${de}`,
  deTodos: (de: string) => ` · era palabra de ${de}: ahora es de todos`,
  hereda: (quien: string, parentesco: string, de: string, clan: string) => `${quien} heredó la deuda de ${parentesco} ${de} con los ${clan}.`,
  heredaLey: (quien: string, de: string, clan: string) => `${quien}, la nueva voz del trato, heredó por ley la deuda de ${de} con los ${clan}.`,
  todos: (de: string, clan: string) => `Murió ${de} sin herederos: su deuda con los ${clan} es de toda la colonia.`,
  perdon: (clan: string, de: string) => `Los ${clan} lloraron a ${de} y perdonaron la mitad de lo que se les debía.`,
  animo: (de: string, clan: string) => `Carga la deuda de ${de} con los ${clan}`,
  pide: (quien: string) => ` Se lo piden a ${quien}, que heredó la palabra.`,
};
