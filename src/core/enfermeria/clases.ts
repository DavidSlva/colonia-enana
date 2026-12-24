/**
 * La clase de una herida (tramo E2 de "Enfermería y zonas", regla E7), pura y sin estado: la importan los que hieren
 * (defensa, criaturas) sin cargar la enfermería. La usa `enfermeria/tratar.ts`.
 */
import type { ClaseHerida } from "./api";

/** Palabras del origen, en orden (la primera que calza gana). */
const CLASE_POR_PALABRA: readonly [RegExp, ClaseHerida][] = [
  [/flecha|saeta|dardo/, "punta"],
  [/quem|fuego|brasa|llama|incendi|chamusc|hiel|ardi[oó]/, "quemadura"],
  [/mordi|colmill|garra|zarpa|dientes|fiera|ataque de|pinza|picotaz/, "mordida"],
  [/hacha|cuchill|filo|hoja|lasca|corte|cort[oó]|tajo|lanza|arp[oó]n|espina|cuerno/, "corte"],
  [/derrumb|cay[oó]|ca[ií]da|aplast|desprend|pisot|hundi|fractur|quebr|rod[oó]|abrazo|cola/, "hueso"],
  [/maza|piedra|honda|golpe|palo|porra|garrote|patada|choque|guerra|hueste/, "golpe"],
];

/** La clase que dice la frase del origen ("Lo hirió un hacha en el choque." → corte), o null si no dice. */
export function claseDeOrigen(origen: string): ClaseHerida | null {
  if (!origen) return null;
  const s = origen.toLowerCase();
  for (const [re, k] of CLASE_POR_PALABRA) if (re.test(s)) return k;
  return null;
}

/** La clase de lo que hiere una Grande (C4) según su arma (`criaturas/api.ts`, ARMAS). */
export function claseDeArmaGrande(arma: string): ClaseHerida {
  switch (arma) {
    case "mordida":
      return "mordida";
    case "hiel":
      return "quemadura";
    case "espinas":
      return "corte";
    case "cola":
    case "abrazo":
    case "pisoton":
      return "hueso";
    default:
      return "golpe";
  }
}

