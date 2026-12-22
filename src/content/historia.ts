/**
 * Textos de la historia previa (fase 8a, src/core/historia). Propios; nada copiado.
 * Las frases reciben nombres ya escritos (pueblos, lugares, figuras) y devuelven una línea en pasado.
 */
import type { CausaCaida, Resto, TipoSitio } from "../core/historia/api";

export const CAUSA_TEXTO: Readonly<Record<CausaCaida, string>> = {
  guerra: "la guerra",
  hambre: "el hambre",
  peste: "la peste",
  crecida: "una crecida del río",
  derrumbe: "un derrumbe",
  frio: "los inviernos largos",
  abandono: "el abandono: la gente se fue yendo",
};

/** Cómo cayó un lugar, en una frase corta ("lo quemaron los X", "se lo tragó el río"). */
export function caidaFrase(causa: CausaCaida, por: string | null): string {
  switch (causa) {
    case "guerra":
      return por ? `lo tomaron y quemaron los ${por}` : "cayó en una guerra";
    case "hambre":
      return "lo vació el hambre de tres años sin cosecha";
    case "peste":
      return "lo vació una peste";
    case "crecida":
      return "se lo llevó una crecida del río";
    case "derrumbe":
      return "se hundió en un derrumbe";
    case "frio":
      return "lo dejaron tras inviernos que no terminaban";
    case "abandono":
      return "se fue quedando vacío";
  }
}

export const TIPO_SITIO: Readonly<Record<TipoSitio, string>> = {
  aldea: "aldea",
  fortaleza: "fortaleza",
  mina: "mina",
  santuario: "santuario",
};

export const RESTO_TEXTO: Readonly<Record<Resto, string>> = {
  tiestos: "tiestos de vasijas",
  escoria: "montones de escoria",
  pesas: "pesas de telar",
  muescas: "palos con muescas",
  huesos: "huesos",
  muro: "muros caídos",
  tumbas: "tumbas",
  hogar: "hogares fríos",
};

/** Forma y material de un artefacto según lo que sabía su pueblo (saber → forma). Orden: el primero que sepa. */
export const FORMAS_ARTEFACTO: readonly { saber: string; forma: string; materiales: readonly string[] }[] = [
  { saber: "telar", forma: "manto", materiales: ["lana teñida", "lino fino"] },
  { saber: "carpinteria", forma: "arcón", materiales: ["madera negra", "roble"] },
  { saber: "muescas", forma: "tablilla", materiales: ["hueso", "madera dura"] },
  { saber: "barro", forma: "vasija", materiales: ["barro rojo", "barro negro"] },
  { saber: "piedra_pulida", forma: "hacha pulida", materiales: ["piedra verde", "basalto", "jade de río"] },
  { saber: "aguja_hueso", forma: "collar", materiales: ["hueso", "ámbar", "dientes de fiera"] },
  { saber: "piedra_tallada", forma: "punta", materiales: ["obsidiana", "pedernal"] },
];

/** Saberes que dejan un resto a la vista en las ruinas de quien los sabía. */
export const RESTO_DE_SABER: Readonly<Record<string, Resto>> = {
  barro: "tiestos",
  horno: "escoria",
  telar: "pesas",
  huso: "pesas",
  muescas: "muescas",
  rito: "tumbas",
};

export const ANTES = {
  /** Encabezado de la página. */
  titulo: "Lo que pasó antes",
  resumen: (anios: number, pueblos: number, ruinas: number) =>
    `Antes de nosotros pasaron ${anios} años. Se sabe de ${pueblos} ${pueblos === 1 ? "pueblo" : "pueblos"} y de ${ruinas} ${ruinas === 1 ? "ruina" : "ruinas"}.`,
  faltan: (n: number) => (n === 0 ? "Ya se sabe todo lo que se cuenta del pasado." : `Quedan ${n} cosas del pasado por saber: las cuentan los viajeros y las guardan las ruinas.`),
  siglo: (hace: number) => (hace >= 100 ? `Hace ${Math.floor(hace / 100) * 100} años` : "Los últimos años"),
  vive: (clan: string) => `Sigue vivo: es el clan ${clan}.`,
  cayo: (hace: number, causa: string) => `Se acabó hace ${hace} años, por ${causa}.`,
  propio: "Nuestros antepasados.",
  // Sucesos (en pasado; hace = años antes de la colonia).
  nace: (p: string) => `Aparecen los ${p}.`,
  separa: (p: string, de: string, lugar: string) => `Los ${p} se separan de los ${de} y se van a ${lugar}.`,
  funda: (p: string, lugar: string, tipo: string) => `Los ${p} levantan ${lugar}, una ${tipo}.`,
  guerra: (a: string, b: string, por: "rencor" | "codicia" | "belicoso" | undefined) =>
    `Los ${a} van a la guerra contra los ${b}${por === "rencor" ? " por un rencor viejo" : por === "codicia" ? " por su tierra" : por === "belicoso" ? ": vivían de pelear" : ""}.`,
  batalla: (a: string, b: string, heroe: string | null) => `Los ${a} vencen a los ${b}${heroe ? `: ahí gana su nombre ${heroe}` : ""}.`,
  paz: (a: string, b: string) => `Los ${a} y los ${b} hacen la paz.`,
  cae: (lugar: string, p: string, frase: string) => `Cae ${lugar}, de los ${p}: ${frase}.`,
  descubre: (p: string, quien: string, saber: string) => `${quien}, de los ${p}, da con «${saber}».`,
  olvida: (p: string, saber: string) => `Con los ${p} se pierde «${saber}»: nadie más lo sabía.`,
  obra: (quien: string, p: string, obra: string, forma: string) => `${quien}, de los ${p}, hace ${obra}, ${forma}.`,
  roba: (a: string, obra: string, b: string) => `Los ${a} se llevan ${obra} de los ${b}.`,
  deuda: (a: string, b: string, obra: string) => `Los ${a} prestan grano a los ${b}; la deuda queda en ${obra}.`,
  jefe: (quien: string, p: string) => `${quien} empieza a mandar entre los ${p}.`,
  extingue: (p: string, causa: string) => `Los ${p} se acaban, por ${causa}.`,
  // Rencores y saber perdido.
  rencor: (de: string, contra: string, causa: "guerra" | "robo" | "deuda", hace: number) =>
    `Los ${de} no olvidan ${causa === "guerra" ? "la guerra" : causa === "robo" ? "lo que les robaron" : "la deuda que no se pagó"} de los ${contra} (hace ${hace} años).`,
  perdido: (saber: string, p: string, lugar: string | null) => `«${saber}»: lo sabían los ${p}${lugar ? `; sus restos siguen en ${lugar}` : ""}.`,
  figura: (nombre: string, epiteto: string | undefined, p: string, papel: string) => `${nombre}${epiteto ? `, ${epiteto}` : ""}: ${papel} ${p}.`,
  papel: { jefe: "mandó a los", heroe: "peleó por los", sabio: "fue de los sabios de los", artesano: "trabajó con las manos para los", fundador: "llevó a su tierra a los" } as const,
  // Crónica de la colonia. relatoTitulo y relatoMito: para el relato de los antepasados en la tradición (tramo 8d).
  cronicaOrigen: (propio: string, hace: number, causa: string, lugar: string | null) =>
    `Antes de nosotros fueron los ${propio}. Se acabaron hace ${hace} años, por ${causa}${lugar ? `; su último lugar fue ${lugar}` : ""}. Somos lo que quedó de ellos.`,
  relatoTitulo: (propio: string) => `Los ${propio}, que fueron antes`,
  relatoMito: (propio: string) => `Dicen que los ${propio} eran tan altos que tocaban la roca del cielo, y que la montaña los guardó para que volvieran.`,
  cuentan: (clan: string, linea: string) => `Los del clan ${clan} contaron algo de antes: ${linea}`,
  ruinaVista: (lugar: string, linea: string) => `Desde las lomas se ve ${lugar}: ${linea}`,
  agravioViejo: (lo: string) => `lo que les hicieron los de antes: ${lo}`,
} as const;
