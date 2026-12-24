/**
 * Huertos vivos (fase 6f, tramo 1; cimiento 20; "Huertos vivos" en docs/diseno.md): los cultivos bajo tierra, lo
 * que les falta, las pestes y las frases de la tarjeta del bancal. La mecánica vive en src/core/systems/huertos.ts.
 *
 * Los números de los cultivos salen de la tabla del diseño (regla 2) y del ajuste de la comida (ECON-01): un bollo de
 * cueva da 3 por casilla cada 8 días, unos 0,4 por día con un granjero de oficio, menos la semilla.
 */

export interface CultivoDef {
  id: "bollo" | "barba" | "oreja" | "luz";
  name: string;
  /** Días de crecer al 100 % desde la siembra hasta maduro. */
  ciclo: number;
  /** Comida por casilla sembrada al cosechar (al 100 %, con la mano de un aprendiz). */
  rinde: number;
  /** Agua mínima (%): la barba aguanta lo seco y nunca baja del 75 %. */
  aguaMin: number;
  /** Necesita agua al lado (a 1 casilla): la oreja de charca. */
  orilla: boolean;
  /** Nivel mínimo (z) donde crece entero: la luz fría pide lo hondo. */
  hondo: number;
  /** Lo que la tarjeta dice que le gusta, en pocas palabras. */
  gusta: string;
  /** Cómo guarda lo cosechado (la barba se seca y aguanta). */
  guarda: string;
}

/** Índices: 0 bollo, 1 barba, 2 oreja, 3 luz (se guardan en las partidas: no cambiar el orden). */
export const CULTIVOS: readonly CultivoDef[] = [
  { id: "bollo", name: "Bollo de cueva", ciclo: 8, rinde: 3, aguaMin: 0, orilla: false, hondo: 0, gusta: "humedad pareja y oscuridad", guarda: "se pudre rápido" },
  { id: "barba", name: "Barba de roca", ciclo: 14, rinde: 5, aguaMin: 75, orilla: false, hondo: 0, gusta: "galerías secas y frescas", guarda: "se seca y aguanta" },
  { id: "oreja", name: "Oreja de charca", ciclo: 6, rinde: 4, aguaMin: 0, orilla: true, hondo: 0, gusta: "la orilla del agua", guarda: "se pudre muy rápido" },
  { id: "luz", name: "Luz fría", ciclo: 10, rinde: 3, aguaMin: 0, orilla: false, hondo: 4, gusta: "lo hondo", guarda: "aguanta como el bollo" },
];

/** Etapas del bancal (se guardan: no cambiar el orden). "Alfileres": la palabra "brote" queda para la peste que daña. */
export const ETAPAS = ["vacío", "recién sembrado", "alfileres", "crece", "maduro", "se pasa"] as const;

/**
 * Lo que falta (la condición peor: ley del mínimo). Se guarda como número: no cambiar el orden. `icono` es el dibujo
 * de la lente 🌱 (src/art/huerto.ts). Las frases salen de `lineaCrece` (ficha fina §5, ≤ 52 letras).
 */
export const FALTAS = [
  { id: "nada", icono: "" },
  { id: "agua", icono: "gota" },
  { id: "sol", icono: "sol" },
  { id: "frio", icono: "copo" },
  { id: "cama", icono: "cama" },
  { id: "maleza", icono: "maleza" },
  { id: "moho", icono: "moho" },
  { id: "hondura", icono: "sol" },
  // Fase 6g (G4): sin azada, el cuidado queda en justo.
  { id: "azada", icono: "maleza" },
] as const;

/** Orden en que se nombra cuando dos condiciones empatan (lo que antes se arregla primero): cuidado, cama, agua, luz, frío. */
export const ORDEN_EMPATE = [5, 8, 4, 1, 2, 7, 3] as const;

/** Frase corta de cada falta para el empate de dos ("cama gastada y maleza"). */
const CORTA: Record<number, string> = { 1: "agua", 2: "sol", 3: "frío", 4: "cama gastada", 5: "maleza", 7: "hondura", 8: "sin azada" };

/** Línea 2 de la tarjeta: "Crece al 50 %: le falta agua" (ficha fina §5). `faltas`: las que empatan en la peor. */
export function lineaCrece(pct: number, faltas: readonly number[], orilla = false): string {
  if (pct >= 100 || !faltas.length) return "Crece al 100 %: no le falta nada";
  if (faltas[0] === 6) return "No crece: el moho ganó en la cama";
  if (faltas.length >= 2) return `Crece al ${pct} %: ${CORTA[faltas[0]]} y ${CORTA[faltas[1]]}`;
  const f = faltas[0];
  if (pct <= 0) {
    if (f === 1) return orilla ? "No crece: la charca bajó y quedó lejos" : "No crece: no le llega agua";
    if (f === 3) return "No crece: está helado";
    if (f === 4) return "No crece: no tiene cama";
    return "No crece";
  }
  const p = `Crece al ${pct} %: `;
  if (f === 1) return p + (pct >= 75 ? "le falta un poco de agua" : "le falta agua");
  if (f === 2) return p + "le sobra sol";
  if (f === 3) return p + (pct >= 75 ? "le hace frío" : "se hiela de noche");
  if (f === 4) return p + "la cama está gastada";
  if (f === 5) return p + (pct >= 75 ? "tiene maleza" : "la maleza lo tapa");
  if (f === 7) return p + "le falta hondura";
  if (f === 8) return p + "le falta azada";
  return `Crece al ${pct} %`;
}

/** Pestes del tramo 1 (bajo tierra). Índices guardados: 0 ninguna, 1 moho, 2 mosquilla. */
export const PESTES = [
  { id: "", name: "", senal: "", brote: "", remedio: "" },
  { id: "moho", name: "Moho", senal: "manchas blancas en la cama", brote: "el bancal no dará", remedio: "rehacer la cama" },
  { id: "mosquilla", name: "Mosquilla", senal: "una nubecita de mosquitas sobre los hongos", brote: "se perderá la mitad", remedio: "cosechar antes" },
] as const;

/** Causas del riesgo de peste (bits de `causas` en el bancal), para el "¿Por qué?" (ficha fina §6). */
export const CAUSAS_PESTE = [
  "la cama está gastada",
  "tiene maleza",
  "galería cerrada con agua al lado",
  "un bancal vecino tiene la peste",
  "una hoguera cerca da calor",
  "hay comida pudriéndose en la despensa",
  "oreja de charca en el bancal",
  "el mismo hongo, siembra tras siembra, sin descanso",
] as const;

/** Nombre del bancal: "el bancal de bollo del nivel 2". */
export function nombreBancal(cultivo: number, z: number): string {
  const c = CULTIVOS[cultivo]?.id ?? "hongos";
  return `el bancal de ${c} ${z === 0 ? "de arriba" : `del nivel ${z}`}`;
}

const dias = (d: number) => (d <= 1 ? "1 día" : `${d} días`);

/** Textos de la tarjeta, las cartas, la crónica y los momentos (ficha fina §5 a §10). */
export const TEXTOS = {
  // Tarjeta, línea 1
  linea1: (cultivo: string, etapa: number, faltan: number | null, sinSemilla: boolean): string => {
    if (etapa === 0) return `${cultivo} · ${sinSemilla ? "sin sembrar: no hay semilla" : "cosechado: falta sembrar"}`;
    if (etapa === 1) return `${cultivo} · recién sembrado`;
    if (etapa === 2) return `${cultivo} · alfileres${faltan !== null ? ` · ~${dias(faltan)}` : ""}`;
    if (etapa === 3) return `${cultivo} · crece${faltan !== null ? ` · madura en ~${dias(faltan)}` : " · no madura así"}`;
    if (etapa === 4) return `${cultivo} · maduro: a cosechar`;
    return `${cultivo} · se pasa: cosechar ya`;
  },
  // Tarjeta, línea 3
  cuida: (n: string, nivel: number, cama: number): string => {
    const camaTxt = cama > 0 ? `cama: ${cama === 1 ? "1 cosecha más" : `${cama} cosechas más`}` : "cama gastada";
    const base = `Lo cuida ${n} (agricultura ${nivel}) · ${camaTxt}`;
    return base.length <= 52 ? base : `Lo cuida ${n} (agri. ${nivel}) · ${camaTxt}`;
  },
  nadie: "Nadie lo cuida: faltan manos en el campo",
  /** VIS6-07: lo que suma el saber que hace rendir los bancales (Surco de esporas u Hongo de la luz fría). */
  rinde: (de: string) => `🌾 Lo que saben ${de}: cosecha un cuarto más y se escarda en la mitad del tiempo.`,
  /** DREV-05: el renglón del agua cuando se sabe la Acequia de piedra (lo seco pierde la mitad de lo que perdía). */
  /** Sin agua viva cerca, pero el lugar es húmedo y alcanza. */
  humedad: "Sin agua viva cerca, pero aquí la humedad alcanza.",
  /** La roca somera hiela (decisión "El lugar vuelve a apretar", 2026-12-24): el porqué del ❄ de un bancal bajo tierra. */
  rocaHiela: "(en esta tierra la roca de los dos primeros niveles hiela en otoño e invierno: más hondo crece entero)",
  /** CIE6-14: de dónde le llega el agua al bancal (`fuenteAgua` de agua.ts). */
  fuente: (via: "cuenca" | "acequia" | "pozo", nombre: string) =>
    `Le llega ${nombre.startsWith("el ") ? `del ${nombre.slice(3)}` : `de ${nombre}`}${via === "acequia" ? " por la acequia" : via === "pozo" ? " por el pozo" : ""}.`,
  riegoSaber: (base: number, conSaber: number) => `Lo que saben de acequias lo sube del ${base} al ${conSaber} %.`,
  /** REV6C-05: por qué llegó la peste que ya está en el bancal. */
  pesteCausa: (peste: string, causa: string) => `${peste === "moho" ? "El" : "La"} ${peste} llegó porque ${causa}`,
  /** El trabajo del bancal espera hace días: nadie libre o el camino cortado (agua, derrumbe). */
  nadieLlega: (dias: number) => `Hace ${dias} días que nadie llega: ¿manos o camino?`,
  sinSemilla: (c: string) => `Sin semilla de ${c}: sale con la recolección`,
  despensaLlena: (dias: number) => `Espera: la despensa pasa de ${dias} días por cabeza`,
  /** Lo que ya crece llenará la despensa (decisión "La barba vuelve a aguantar lo árido", 2026-12-24). */
  despensaLlenara: (dias: number) => `Espera: con lo que ya crece pasa de ${dias} días`,
  mohoSenal: (d: number) => `Moho en señal: rehacer la cama antes de ${dias(d)}`,
  mosqSenal: (d: number) => `Mosquilla en señal: cosechar antes de ${dias(d)}`,
  mohoBrote: "Moho: el bancal no da. Hay que tirar la cama",
  mosqBrote: "Mosquilla: se come la mitad de esta cosecha",
  pie: "Arreglar otra cosa no lo hace crecer: manda la que falta.",
  ojo: (n: string, nivel: number, d: number) =>
    nivel >= 3 ? `${n} lo vio a tiempo. Con agricultura ${nivel} se ve ${dias(d)} antes del daño.` : "Se ve 1 día antes; un granjero con más oficio lo vería antes.",
  // Avisos (§7)
  mohoTitulo: (b: string) => `Moho en ${b}`.slice(0, 32),
  mohoTexto: (n: string, d: number) => `${n} vio manchas blancas en la cama. Si no se rehace, en ${dias(d)} el bancal no dará. ${n} va a rehacerla.`,
  mosqTitulo: (b: string) => `Mosquilla en ${b}`.slice(0, 32),
  mosqTexto: (n: string, d: number) => `Una nubecita de mosquitas sobre los hongos. Si no se cosecha antes, se perderá la mitad en ${dias(d)}. ${n} va a cosechar antes.`,
  nadieLibre: "Nadie con «Cultivar» está libre: ¿sacar a alguien de la mina?",
  mohoGano: (b: string) => `El moho ganó en ${b}`.slice(0, 32),
  mohoGanoTexto: "La cama se puso verde y el bancal no da. Hay que tirarla y hacer otra.",
  // CIE6-01: el limo de la crecida (agua-obras.ts) en la tarjeta del bancal.
  limoCorto: "limo: +50 %",
  limo: (n: number, de: number) =>
    `🟤 Limo de la crecida en ${n === de ? (de === 1 ? "su casilla" : `sus ${de} casillas`) : `${n} de sus ${de} casillas`}: ${n === 1 ? "rinde" : "rinden"} la mitad más al cosechar, hasta el fin del año que viene.`,
  sinManos: (casillas: number, granjeros: number, sobran: number) =>
    `Hay ${casillas} casillas de huerto y ${granjeros} ${granjeros === 1 ? "granjero" : "granjeros"}: quedan ${sobran} sin cuidar.`,
  // Carta de la semilla (§8)
  semillaTitulo: "¿Comer la semilla?",
  semilla: (n: number, cultivo: string, d: number) =>
    `Se acabó la comida. Quedan ${n} de semilla de ${cultivo}: alcanza para ${dias(d)}. La próxima siembra será de la mitad.`,
  semillaCausa: (hambre: number) => `La despensa está vacía y ${hambre} ${hambre === 1 ? "tiene" : "tienen"} hambre.`,
  semillaOpciones: ["Comer la semilla", "Comer solo la mitad", "Guardarla"],
  semillaComen: "Comen la semilla. La próxima siembra será de la mitad.",
  semillaMitad: "Comen la mitad de la semilla. Se sembrará algo menos.",
  semillaGuardan: "La semilla queda. El hambre sigue: salen a recolectar.",
  // Momentos de primera vez (§10, tira ≤ 60) y crónica (§9, ≤ 100)
  tiraBancal: (n: string) => `${n} siembra el primer bancal de la colonia`,
  tiraCosecha: (n: string) => `${n} cosecha el primer bollo de la colonia`,
  tiraSemilla: (n: string) => `${n} guarda la primera semilla en el cesto`,
  tiraPeste: (n: string, moho: boolean) => (moho ? `${n} ve el moho a tiempo y rehace la cama` : `${n} ve la mosquilla a tiempo y cosecha antes`),
  cronBancal: (N: string) => `${N} sembró el primer bancal de la colonia.`,
  cronCosecha: (N: string) => `${N} cosechó el primer bollo: comida salida de unas manos, no de la piedra.`,
  cronSemilla: (N: string) => `${N} guardó la primera semilla en un cesto. Esa noche nadie la tocó.`,
  cronPeste: (N: string, moho: boolean) => (moho ? `${N} vio el moho antes que nadie y rehízo la cama: el bancal se salvó.` : `${N} vio la mosquilla a tiempo y cosechó antes.`),
  cronMoho: (N: string) => `El moho se llevó una cama; ${N} la tiró y empezó otra.`,
  cronMosquilla: "La mosquilla se comió la mitad de una cosecha de bollo.",
  cronPasado: "Nadie cosechó a tiempo un bancal: se pudrió en la cama.",
  cronComieron: (y: number) => `El año ${y} se comió la semilla. La siembra siguiente fue de la mitad.`,
  cronGuardaron: "Con hambre, la colonia no tocó la semilla, y salió a buscar comida a la roca.",
  migracion: "Los huertos ahora son bancales que se siembran, se cuidan y se cosechan: los granjeros lo hacen solos.",
} as const;
