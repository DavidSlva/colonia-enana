/**
 * Fase 10, tramo 10f, "Lo hondo": las capas por nivel (`capaDe` del contrato, src/core/edades/api.ts) y lo que lleva
 * cada una según el lugar. Puro, sin estado: lo usan el generador por capa (src/core/worldgen-hondo.ts) y el módulo
 * (src/core/hondo/index.ts). Regla 8 de "Varias ciudades y mapas grandes" en docs/diseno.md ("el fondo se abre al
 * bajar"); decisión "Fase 10, tramo 10f" en docs/decisiones.md.
 *
 *  roca alta 0–3 · caverna alta 4–8 · roca media 9–13 · caverna media 14–18 · roca honda alta 19–23 ·
 *  caverna honda 24–30 · roca honda 31…mar−1 (menas raras: piedra imán, cobre gris) · Mar de Brasa mar…mar+3 ·
 *  piedra fundida debajo (no se cava). El primer nivel del mar (`mar`) va de 44 a 52 según el lugar.
 */
import { Mat } from "../materials";
import { Geology, type SiteParams } from "../world/site";
import { capaDe, CAPAS, type Capa } from "../edades/api";
import { SP_OYELEJOS, SP_ASCUANA } from "../systems/fauna";

export { capaDe, CAPAS, type Capa };

/** Primer y último nivel posibles del Mar de Brasa (diseño: "44 a 52 según el lugar"). */
export const MAR_MIN = 44;
export const MAR_MAX = 52;
/** Niveles de la roca tibia encima del mar (roca de brasa: negra y tibia, se ve antes de llegar). */
export const TIBIA_NIVELES = 2;

/**
 * Primer nivel del Mar de Brasa del lugar. La roca ígnea lo tiene más cerca (44), la caliza más lejos (52); la altura
 * lo corre hasta dos niveles (una cumbre está más lejos del fuego de abajo). Entero, sin azar.
 */
export function marDe(site: Pick<SiteParams, "geology" | "elevation">): number {
  const base = site.geology === Geology.Ignea ? 45 : site.geology === Geology.Metamorfica ? 47 : site.geology === Geology.Sedimentaria ? 49 : 51;
  const alto = Math.floor((Math.max(0, Math.min(100, site.elevation | 0)) - 50) / 25); // −2..2
  return Math.max(MAR_MIN, Math.min(MAR_MAX, base + alto));
}

/** Primer nivel de cada capa con un mar dado (el último es el primero de la siguiente menos uno). */
export function primerNivel(capa: Capa, mar: number): number {
  switch (capa) {
    case "roca_alta": return 0;
    case "caverna_alta": return 4;
    case "roca_media": return 9;
    case "caverna_media": return 14;
    case "roca_honda_alta": return 19;
    case "caverna_honda": return 24;
    case "roca_honda": return 31;
    case "mar_de_brasa": return mar;
    case "fundido": return mar + 4;
  }
}
/** Niveles [desde, hasta] (inclusive) de una capa, recortados al mapa. Vacío (desde > hasta) si el mapa no llega. */
export function nivelesDe(capa: Capa, mar: number, d: number): [number, number] {
  const k = CAPAS.indexOf(capa);
  const desde = primerNivel(capa, mar);
  const hasta = k + 1 < CAPAS.length ? primerNivel(CAPAS[k + 1], mar) - 1 : d - 1;
  return [desde, Math.min(d - 1, hasta)];
}

/** Si la capa es de caverna (galerías abiertas que el generador talla). */
export function esCaverna(capa: Capa): boolean {
  return capa === "caverna_alta" || capa === "caverna_media" || capa === "caverna_honda";
}

/** Lo que lleva la roca de cada capa honda según la geología: piedra, menas con su peso, densidad de mena (por mil). */
export interface CapaRoca {
  piedra: Mat;
  menas: readonly (readonly [Mat, number])[];
  menaPorMil: number;
}

/** Piedra honda por geología (la más dura de cada familia; la roca de brasa encima del mar es igual en todas). */
const PIEDRA_HONDA: Record<number, readonly [Mat, Mat]> = {
  [Geology.Sedimentaria]: [Mat.Caliza, Mat.Granito],
  [Geology.Ignea]: [Mat.Diorita, Mat.Basalto],
  [Geology.Metamorfica]: [Mat.Gneis, Mat.Cuarcita],
  [Geology.Caliza]: [Mat.Dolomia, Mat.Marmol],
};

/**
 * La roca de un nivel hondo (z ≥ 9) según su capa. La roca media tiene vetas más ricas que arriba; la roca honda
 * alta, plata y cuarzo; la roca honda, las menas raras (piedra imán y cobre gris) que solo se encuentran cavando (no
 * hay escáner: lo que se sabe de lo hondo se sabe bajando). Las cavernas usan la piedra de su capa vecina.
 */
export function rocaDe(capa: Capa, geology: number): CapaRoca {
  const [media, honda] = PIEDRA_HONDA[geology] ?? PIEDRA_HONDA[Geology.Metamorfica];
  switch (capa) {
    case "roca_alta":
    case "caverna_alta":
    case "roca_media":
    case "caverna_media":
      return { piedra: media, menas: [[Mat.Hierro, 35], [Mat.Cobre, 30], [Mat.Estano, 15], [Mat.Plata, 10], [Mat.Hulla, 10]], menaPorMil: 45 };
    case "roca_honda_alta":
    case "caverna_honda":
      return { piedra: honda, menas: [[Mat.Plata, 35], [Mat.Hierro, 30], [Mat.Cuarzo, 20], [Mat.CobreGris, 15]], menaPorMil: 40 };
    default:
      return { piedra: honda, menas: [[Mat.CobreGris, 45], [Mat.PiedraIman, 40], [Mat.Plata, 15]], menaPorMil: 30 };
  }
}

/**
 * Las criaturas hondas de "Criaturas" en su capa (docs/diseno.md, "El bestiario base", y la regla 8): el oyelejos
 * caza el ruido en la caverna honda; la ascuana busca el calor y vive en la roca tibia sobre el Mar de Brasa (y en
 * la caverna honda, junto a los fuegos): su rango va de la caverna honda a la roca tibia y quien la trae busca
 * primero la roca tibia. Niveles [desde, hasta] recortados al mapa, o null si no es de lo hondo.
 */
export function capaDeCriatura(sp: number, mar: number, d: number): [number, number] | null {
  if (sp === SP_OYELEJOS) return nivelesDe("caverna_honda", mar, d);
  if (sp === SP_ASCUANA) return [primerNivel("caverna_honda", mar), Math.min(d - 1, mar - 1)];
  return null;
}
