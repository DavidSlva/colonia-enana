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
  bestia: "una bestia", // 8e (criaturas): solo en historias v2
  fuego: "el fuego", // la caída de una partida (historia/caida.ts)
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
    case "bestia":
      return "lo arrasó una bestia que todavía se nombra";
    case "fuego":
      return "se quemó";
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
  garras: "marcas de garras en la piedra y huesos enormes",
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
  /** Fase 8e (criaturas, C0): línea genérica de los sucesos de bestia (C3 los cuenta con el nombre de la bestia). */
  bestia: (k: "bestia_llega" | "bestia_mata" | "bestia_herida" | "bestia_duerme" | "bestia_muere", p: string, quien: string) =>
    k === "bestia_llega" ? `Llega una bestia a la tierra de los ${p}.`
    : k === "bestia_mata" ? `Una bestia mata a ${quien || "gente"} de los ${p}.`
    : k === "bestia_herida" ? `${quien || "Alguien"}, de los ${p}, hiere a una bestia.`
    : k === "bestia_duerme" ? "Una bestia se duerme y deja de oírse."
    : `Muere una bestia que asolaba a los ${p}.`,
} as const;

/** Fase 8b: ruinas en el mapa local, estudio, hallazgos, la tablilla, el lingote del río y reclamar. */
export const RUINAS = {
  /** Qué saber expone cada resto a la vista (los muros, los huesos y el hogar no enseñan un saber). */
  saberDe: { tiestos: ["barro"], escoria: ["horno"], pesas: ["huso", "telar"], muescas: ["muescas"], tumbas: ["rito"] } as Readonly<Partial<Record<Resto, readonly string[]>>>,
  /** El ¿Por qué? de la línea que abre un resto. */
  porque: (resto: string, ruina: string, pueblo: string, saber: string) => `Los ${resto} de ${ruina} dicen cómo hacían los ${pueblo}: ${saber.toLowerCase()}.`,
  porquePerdido: (ruina: string, pueblo: string, saber: string) => `En ${ruina} quedó lo que sabían los ${pueblo} y nadie más: ${saber.toLowerCase()}.`,
  hallaTitulo: (ruina: string) => `Ruinas de ${ruina}`.slice(0, 32),
  hallaTexto: (quien: string, ruina: string, glosa: string, linea: string, restos: string) =>
    `${quien} dio con ${ruina} («${glosa}»). ${linea} Se ve: ${restos}. La gente la irá recorriendo en sus ratos.`,
  hallaCausa: "Andaba cerca y vio los restos. Es de la historia de antes: lo dice la página «Lo que pasó antes».",
  cronicaHalla: (quien: string, ruina: string, pueblo: string, hace: number) => `${quien} encontró las ruinas de ${ruina}, de los ${pueblo}, caídas hace ${hace} años.`,
  cronicaEstudiada: (ruina: string) => `Se terminó de recorrer ${ruina}: ya no guardaba nada que no se supiera.`,
  // Cabos de la fase 8 (2026-12-23): el curioso que va a mirar una ruina de la que se sabía.
  sale: (quien: string, ruina: string) => `${quien} sale a mirar ${ruina}: lo que contaban al llegar le dio curiosidad.`,
  hallaCausaBuscada: "Fue a mirarla: se sabía de ella desde la llegada y le dio curiosidad. Es de la historia de antes: lo dice la página «Lo que pasó antes».",
  cronicaHallaBuscada: (quien: string, ruina: string, pueblo: string, hace: number) =>
    `${quien} fue a buscar las ruinas de ${ruina}, de las que se hablaba desde la llegada, y las encontró: eran de los ${pueblo}, caídas hace ${hace} años.`,
  label: (trabajando: boolean) => (trabajando ? "Mirando las ruinas" : "Yendo a mirar unas ruinas"),
  /** Línea de la ficha de una casilla de la ruina. */
  casilla: (ruina: string, linea: string, pct: number, vista: boolean) => `${ruina}: ${linea}${vista ? ` Estudiada ${pct} %.` : " Nadie la recorrió todavía."}`,
  hallazgoTitulo: (ruina: string) => `Hallazgo en ${ruina}`.slice(0, 32),
  hallazgoTexto: (nombre: string, glosa: string, que: string, quien: string, pueblo: string, hace: number) =>
    `Entre los restos apareció ${nombre} («${glosa}»): ${que}. La hizo ${quien}, de los ${pueblo}, hace ${hace} años.`,
  pieza: " Queda a la vista en la repisa: no se usa ni se da.",
  hallazgoCausa: (ruina: string) => `Se estudió lo bastante ${ruina} para dar con lo que guardaba.`,
  cronicaHallazgo: (nombre: string, glosa: string, que: string, ruina: string) => `Apareció ${nombre} («${glosa}»), ${que}, en ${ruina}.`,
  origen: (quien: string, pueblo: string, hace: number, donde: string) => `La hizo ${quien}, de los ${pueblo}, hace ${hace} años; estaba en ${donde}.`,
  // La tablilla de una deuda vieja.
  tablaTitulo: "La tablilla de una deuda vieja",
  tablaNosDeben: (clan: string, ruina: string) =>
    `En ${ruina} apareció una tablilla con muescas: los ${clan} les debían a los nuestros y nunca pagaron. ¿Se la pedimos o la perdonamos?`,
  tablaDebemos: (clan: string, ruina: string) =>
    `En ${ruina} apareció una tablilla con muescas: los nuestros les debían a los ${clan} y nunca pagaron. ¿La honramos o la callamos?`,
  tablaVieja: (de: string, a: string, ruina: string) => `En ${ruina} apareció una tablilla con muescas: los ${de} les debían a los ${a}. Ninguno de los dos sigue en el mundo.`,
  tablaCausa: "Las muescas son de una cuenta: cada raya, una carga prestada. Lo dice la historia de antes.",
  pedir: "Pedírsela",
  perdonar: "Perdonarla",
  honrar: "Honrarla",
  callar: "Callarla",
  cronicaPedir: (clan: string) => `Se les pidió a los ${clan} lo que debían a los nuestros desde hace siglos. No les gustó, pero queda en la cuenta.`,
  cronicaPerdonar: (clan: string) => `Se perdonó a los ${clan} una deuda vieja de siglos. Lo agradecieron.`,
  cronicaHonrar: (clan: string) => `Se honró ante los ${clan} una deuda de los antepasados: queda en la cuenta y la vendrán a pedir.`,
  cronicaCallar: (clan: string) => `Se calló la tablilla de lo que los nuestros les debían a los ${clan}.`,
  // El lingote del río.
  rioTitulo: (lingote: boolean) => (lingote ? "El lingote del río" : "Lo que trajo el río"),
  rioTexto: (que: string, pueblo: string) =>
    `Al bajar la crecida, en el limo de la vega apareció ${que}. Es de los ${pueblo}, los que venían por el agua: el río lo guardó todo este tiempo.`,
  rioLingote: "un lingote de forma extraña, con orejas",
  rioCausa: "La crecida removió el fondo de la vega. Río arriba vivieron quienes fundían metal.",
  cronicaRio: (que: string, pueblo: string) => `El río devolvió ${que}, de los ${pueblo}.`,
  rioPorque: (pueblo: string) => `El lingote que trajo el río dice cómo fundían los ${pueblo}: horno de barro.`,
  // Reclamar.
  reclamarLinea: (ruina: string, dias: number) => `🏚 ${ruina}, de los nuestros · ${dias} ${dias === 1 ? "día" : "días"}`,
  cronicaReclamar: (ruina: string, hace: number) => `Volvimos a ${ruina}, la que fue de los nuestros hace ${hace} años.`,
  // La página.
  hallado: "Lo hallado",
  estudio: (pct: number) => ` · estudiada ${pct} %`,
};
