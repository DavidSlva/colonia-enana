/**
 * Catálogo de las enfermedades de personas (tramo E4 de "Enfermería y zonas", regla E11 y ficha E4 de docs/diseno.md;
 * decisión "Enfermería E4: las enfermedades y aislar"). Datos y textos propios; los usa src/core/enfermeria/males.ts.
 * Topes de las cartas: título 32, texto 230, causa 120 (LIMITES de content/types.ts).
 */
import { enLetras } from "./voz";
import type { Mal } from "../core/enfermeria/api";

export interface MalDef {
  /** ¿Se pega a quien duerme o está cerca? (solo la tos). */
  contagia: boolean;
  /** % de agravarse sin atender (regla de los dos momentos), y lo que suma si es débil. */
  agravaPct: number;
  debilPct: number;
  /** Días hasta el primer momento (¿se agrava?), hasta el desenlace del agravado y lo que tarda en sanar. */
  agravaDias: number;
  desenlaceDias: number;
  sanaDias: number;
  /** El saber que cura bien este mal (id de content/saber.ts) y lo que no se supo hacer sin él. */
  sabe: string;
  noSupo: string;
  /** Lo que se hizo, en pasado, con el saber y sin él. */
  hecho: readonly string[];
  hechoSolo: readonly string[];
  /** Lo que supo sin el saber, en infinitivo ("Ovo solo supo abrigarlo"). */
  soloSupo: string;
  /** ¿Se gasta el musgo de herida como remedio? (la infusión de hierba). */
  musgo: boolean;
}

export const MAL_DEF: Readonly<Record<Mal, MalDef>> = {
  tos: {
    contagia: true,
    agravaPct: 22,
    debilPct: 25,
    agravaDias: 1.5,
    desenlaceDias: 2,
    sanaDias: 3,
    sabe: "hierba_herida",
    noSupo: "dar la hierba para la tos",
    hecho: ["lo abrigó", "le dio hierba caliente"],
    hechoSolo: ["lo abrigó"],
    soloSupo: "abrigarlo",
    musgo: true,
  },
  charca: {
    contagia: false,
    agravaPct: 30,
    debilPct: 25,
    agravaDias: 1.5,
    desenlaceDias: 2,
    sanaDias: 3,
    sabe: "hierba_herida",
    noSupo: "bajar la fiebre con hierba",
    hecho: ["le bajó la fiebre con paños mojados", "le dio hierba"],
    hechoSolo: ["le puso paños mojados"],
    soloSupo: "ponerle paños mojados",
    musgo: true,
  },
  tripa: {
    contagia: false,
    agravaPct: 18,
    debilPct: 30,
    agravaDias: 1,
    desenlaceDias: 2,
    sanaDias: 2,
    sabe: "agua_hervida",
    noSupo: "darle agua hervida",
    hecho: ["le dio agua hervida", "lo dejó en reposo"],
    hechoSolo: ["le dio agua y lo dejó en reposo"],
    soloSupo: "darle agua y reposo",
    musgo: false,
  },
};

/** La causa en una frase (la que dice la ficha, la carta y la muerte). */
export const MAL_CAUSA_DE = {
  caravana: (d: string) => `La trajo la caravana que volvió de ${d}, donde hubo peste`,
  refugiados: (d: string) => `La trajeron los ${d} que llegaron huyendo; en su tierra hubo peste`,
  /** Sequías, parte 5: los que llegan de un clan al que la sequía le secó la cosecha. */
  refugiadosHambre: (d: string) => `La trajeron los ${d} que llegaron flacos de hambre; la sequía les secó los campos`,
  contagio: (n: string) => `Se la pegó ${n}, que tose y duerme cerca`,
  frio: "Se enfrió durmiendo a la intemperie en pleno invierno",
  charca: (k: string) => `Duerme a dos pasos de ${k}, agua quieta que no corre`,
  podrido: (_n: number) => "Comió de lo crudo que se pudría en la despensa",
  aguaBaja: (k: string) => `Bebió de ${k}, que está baja y turbia`,
} as const;

const PEGA = " y apartarlo en un cuarto para aislar: la tos se pega";

/** Cartas, líneas de la barra y la ficha. {n} quien enferma. */
export const MALES_T = {
  /** El primer caso de un brote: aviso antes del daño. */
  titulo: { tos: (n: string) => `${n} tose`, charca: (n: string) => `${n} tiene fiebre de charca`, tripa: (n: string) => `${n} tiene mal de tripa` },
  texto: (n: string, causa: string, dias: number, contagia: boolean) =>
    `${causa}. Si ${n} no se cuida, en ${dias === 1 ? "un día" : "día y medio"} puede agravarse. Ayudan que lo atienda quien sepa curar${contagia ? PEGA : ""}.`,
  causaCarta: "Un mal con causa: se cura con atención y reposo.",
  dice: { tos: (n: string) => `${n} tose.`, charca: (n: string) => `${n} tiene fiebre de charca.`, tripa: (n: string) => `${n} tiene mal de tripa.` },
  /** El agravado. */
  agravaTitulo: (n: string) => `${n} guarda cama`,
  agravaTexto: (n: string, mal: string, dias: number, puede: boolean, porque: string) =>
    `${mal}: a ${n} se le agravó. ` + (puede ? `Si en ${dias} días no mejora, puede morir${porque ? ` (${porque})` : ""}. ` : `Guarda cama unos días. `) + `Que lo atienda quien sepa curar.`,
  agravaCausa: "El mal se agravó: la atención y el reposo deciden.",
  mejora: (n: string) => `${n} mejora: ya no está tan mal.`,
  vencio: (n: string, mal: string) => `${n} venció ${mal} y se recupera.`,
  sano: (n: string, mal: string) => `${n} ya está sano de ${mal}.`,
  atendio: (c: string, n: string, g: string) => `${c} cuidó a ${n} (atención ${g}).`,
  aislado: (n: string, donde: string) => `${n} queda aislado ${donde}.`,
  noAislado: (n: string) => `${n} ya no está aislado.`,
  sinDonde: "No hay dónde aislar: un cuarto con destino \"Aislar\" o una cama de curar libre en un cuarto cerrado",
  dondeCuarto: "en el cuarto para aislar",
  dondeCama: "en la cama de curar",
  /** La ficha: cómo va. */
  como: {
    tose: (dias: number) => `Tiene síntomas; si no se cuida, puede agravarse en ${dias} día${dias === 1 ? "" : "s"}`,
    cama: "Guarda cama: el mal se le agravó",
    camaMorir: "Guarda cama: el mal se le agravó y puede llevárselo",
    sana: "Va sanando",
  },
  reposo: { agravado: "Guarda cama por el mal", aislado: "Aislado para que no la pegue" },
  /** Por qué es débil (lo que dice la carta). */
  debil: { anciano: "es mayor", nino: "es muy chico", herido: "está herido", hambriento: "lleva días comiendo poco" },
  /** Desquiciado (caos en tres): el adulto sano que nadie atiende también puede morir; lo que dice la carta. */
  sinCuidar: "si nadie lo cuida",
  /** La muerte: la frase entera, con cláusulas verdaderas. */
  muerte: {
    agravo: "el mal se le agravó y no cedió",
    atendio: (c: string, g: string) => `${c} lo cuidó (atención ${g})`,
    nadie: "nadie llegó a cuidarlo",
    faltaba: (x: string) => `faltó ${x}`,
    sinAislar: "nadie lo apartó en un cuarto para aislar",
    edad: "A su edad, el mal pega más fuerte.",
    nino: "Era muy chico para aguantarlo.",
    herido: "Ya estaba herido y no tenía fuerzas.",
    hambriento: "Llevaba días comiendo poco y no le quedaban fuerzas.",
    sano: "Era fuerte, pero sin nadie que lo cuidara el mal pudo más.",
  },
  brote: (malArt: string, anio: number) => `${malArt} del año ${anio}`,
  broteFin: (brote: string, n: number, muertos: number) =>
    `Terminó ${brote}: ${n === 1 ? "enfermó uno" : `enfermaron ${enLetras(n)}`}${muertos ? (muertos === 1 ? " y murió uno" : ` y murieron ${enLetras(muertos)}`) : " y nadie murió"}.`,
  botonAislar: (n: string) => `Aislar a ${n}`,
  botonSoltar: "Dejar de aislar",
} as const;

/** Nombre del mal en minúscula, para las frases ("la tos", "la fiebre de charca", "el mal de tripa"). */
export const MAL_ART: Readonly<Record<Mal, string>> = { tos: "la tos", charca: "la fiebre de charca", tripa: "el mal de tripa" };
