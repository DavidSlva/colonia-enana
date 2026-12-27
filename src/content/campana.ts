/**
 * Fase 9, tramo 9d: la guerra en el mundo y los que marchan (docs/diseno.md, "Fase 9: guerra y diplomacia", reglas 11 a
 * 13; ficha "9d · La guerra en el mapa del mundo"). Números y textos de src/core/campana/. Solo datos.
 *
 * Todo freno y todo aviso va por dificultad en `CAMPANA_DIF` (no en src/content/dificultad.ts, para no pisar a 9a y
 * 9b). Un juego desquiciado (2026-12-24) no cambia estos números: la marcha ya era más dura en el tercer nivel, y la
 * muerte en el lance de Desquiciado la decide `Dificultad.muerteEnLance` con la enfermería.
 */
import type { DificultadId } from "./dificultad";
import type { Objetivo } from "../core/guerra/api";

/** Los números de la campaña (enteros). */
export const CAMPANA = {
  /** Era desde la que se puede marchar (1 = el Asentamiento, regla 11). */
  eraMin: 1,
  /**
   * Los que marchan: como mucho, como poco, y adultos que tienen que quedar en casa. La guerra, parte 5 (decisión de
   * David, 2026-12-26): hasta 24 (antes 12), sin pasar de un tercio de los adultos (antes un cuarto).
   */
  marchanMax: 24,
  marchanMin: 3,
  quedanMin: 5,
  /** Un tercio de los adultos, como mucho, sale a marchar (guerra parte 5; antes un cuarto). */
  marchanDiv: 3,
  edadMax: 60,
  /** Hijo de esta edad o menos: el padre o la madre sin pareja viva no marcha. */
  ninoChico: 8,
  /** Raciones por persona y día de marcha (más una para el día del choque), y días de comida que quedan en casa. */
  racionDia: 1,
  quedaComidaDias: 5,
  /** Días por celda de los que marchan y de las huestes del mundo (una celda por día, cimiento 7). */
  diasPorCelda: 1,
  /** Días de marcha más lejos de los que no se va (ida). */
  diasMax: 14,
  /** Días que se juntan las huestes del mundo antes de salir. */
  juntaDias: 2,
  /** % de los adultos del clan que va en su hueste, y topes. */
  huestePct: 25,
  huesteMin: 6,
  huesteMax: 80,
  /**
   * % de los adultos que defienden su tierra, y cuántos por cada uno que llega (`alPaso`, en décimos): una marcha chica
   * cae sobre una parte de su tierra, no sobre todo el clan; los demás llegan tarde.
   */
  defiendenPct: 30,
  defiendenMin: 4,
  alPaso: 15,
  /** Fuerza de un luchador de un clan N2: combate, arma por era de la colonia y armadura. */
  clanCombate: 2,
  clanBelicoso: 2,
  clanArma: 2,
  clanArmaPorEra: 2,
  clanArmadura: 2,
  /** La ciudad dormida: % de su gente que defiende (más con encargo frontera), y su boca angosta. */
  dormidaPct: 25,
  dormidaFronteraPct: 45,
  dormidaCombate: 3,
  dormidaAncho: 2,
  /** Botín por cabeza de los nuestros que vuelven (cobrar) y el doble al escarmentar. */
  botinPiedra: 6,
  botinMineral: 2,
  /** Lo que se lleva una hueste de una ciudad dormida si gana: % de su comida y su piedra. */
  saqueoPct: 30,
  /** A esta distancia de su camino, una hueste del mundo asedia una ciudad dormida nuestra. */
  asedioDist: 1,
  /** Una hueste corta una ruta en su celda y las de al lado. */
  corteDist: 1,
  /** Rencor que deja (en el bloque del exterior, contra la colonia): escarmentar, negar ayuda, el peaje. */
  rencorEscarmiento: 45,
  rencorAyudaNegada: 12,
  rencorPeaje: 4,
  rencorDerrota: 25,
  /** Confianza que mueven. */
  confianzaMarcha: -10,
  confianzaEscarmientoOtros: -3,
  confianzaSocorro: 15,
  confianzaComida: 8,
  confianzaNegada: -8,
  confianzaPeaje: -2,
  /** Un clan con esta confianza es del círculo (un aliado de trato que pide ayuda) y hasta esta distancia. */
  aliado: 50,
  aliadoDist: 12,
  /** Comida que se manda a un aliado. */
  ayudaComida: 12,
  /** Confianza por debajo de la cual una hueste ajena asedia una ciudad dormida nuestra que tiene al lado. */
  asediaBajo: -15,
  /** Peaje de guerra: piedra por cabeza de la hueste que cruza un camino nuestro (el doble de lo justo). */
  peajePiedra: 2,
  /** Días que rodea una hueste enemiga a la que se le cierra el paso. */
  rodeoDias: 2,
  /** Lo que tarda una hueste del mundo en volver a salir en la misma guerra (días). */
  respiroDias: 30,
  /** XP de Combate de quien vuelve de un choque. */
  xpChoque: 200,
} as const;

/** Lo que cambia por dificultad (regla "La dificultad" de la fase 9). Calmo y caótico se pueden aflojar aquí. */
export interface CampanaDif {
  /** % de que una guerra del mundo saque su hueste visible esta estación (la tabla: calmo la mitad, caótico más). */
  huesteMundoPct: number;
  /** Peligro por día (ppm) que suma una hueste en su celda y las de al lado a las caravanas que pasan. */
  cortePpm: number;
  /** % de los muertos sin nombre de una ciudad DORMIDA asediada que sobreviven (los colonos que marchan no: los decide la enfermería). */
  sobrevivePct: number;
  /** % de las veces que una hueste ajena con motivo asedia una ciudad dormida al pasar. */
  asedioPct: number;
  /** ¿Los aliados piden ayuda? */
  ayuda: boolean;
  /** Lances como mucho en un choque resumido del mundo (guerras largas en caótico). */
  lancesMax: number;
}

export const CAMPANA_DIF: Readonly<Record<DificultadId, CampanaDif>> = {
  calmo: { huesteMundoPct: 50, cortePpm: 80_000, sobrevivePct: 100, asedioPct: 40, ayuda: true, lancesMax: 6 },
  clasico: { huesteMundoPct: 100, cortePpm: 150_000, sobrevivePct: 50, asedioPct: 70, ayuda: true, lancesMax: 8 },
  caotico: { huesteMundoPct: 140, cortePpm: 250_000, sobrevivePct: 35, asedioPct: 100, ayuda: true, lancesMax: 8 },
};

export function campanaDif(id: string | undefined): CampanaDif {
  return CAMPANA_DIF[(id ?? "clasico") as DificultadId] ?? CAMPANA_DIF.clasico;
}

/** Los objetivos que el jugador elige al marchar (socorrer sale de un pedido de ayuda). */
export const OBJETIVOS_MARCHA: readonly { k: Objetivo; icono: string; nombre: string; lema: string }[] = [
  { k: "cobrar", icono: "⚖", nombre: "Cobrar", lema: "Ir por lo que nos deben: traen piedra y mineral si ceden." },
  { k: "escarmentar", icono: "🔥", nombre: "Escarmentar", lema: "Saquear su tierra: más botín y un rencor que todos los clanes ven." },
  { k: "liberar", icono: "⛓", nombre: "Liberar", lema: "Traer de vuelta a los nuestros que tienen ellos." },
];

const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
const lista = (xs: readonly string[], max = 4): string =>
  xs.length <= 1 ? (xs[0] ?? "") : xs.length <= max ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : `${xs.slice(0, max).join(", ")} y ${xs.length - max} más`;

export const OBJETIVO_TEXTO: Record<string, string> = {
  cobrar: "cobrar lo que nos deben",
  escarmentar: "escarmentarlos",
  liberar: "traer a los nuestros",
  socorrer: "socorrer a un aliado",
  someter: "someterlos",
  tomar: "tomar un paso",
  tributo: "hacerles pagar tributo",
  tomar_ciudad: "tomar su ciudad", // 11f (src/core/conquista): el asalto
};

/** Lo que se espera del choque, en palabras, por la razón de las fuerzas (nuestra × 100 / la suya). */
export function espera(r: number): string {
  if (r >= 170) return "les ganamos de lejos";
  if (r >= 120) return "vamos mejor";
  if (r >= 85) return "parejo";
  if (r >= 55) return "nos superan";
  return "nos superan de lejos";
}

/** Por qué no va alguien (para la carta y las pruebas). */
export const NO_VA = {
  unico: "es el único que sabe algo",
  padre: "cría solo a un niño chico",
  crisis: "anda en crisis",
  embarazo: "espera un hijo",
  viejo: "es mayor para marchar",
  voz: "habla por todos",
};

export const MARCHA = {
  /** Desquiciado (2026-12-24): el aviso de la muerte en el lance, al empezar la carta de la marcha. */
  muerteEnLance: "Aquí se puede morir en el lance.",
  boton: "⚔ Marchar contra ellos",
  sinGuerra: "No estamos en guerra con ellos.",
  sinEra: "Marchar a la guerra pide el Asentamiento.",
  sinMundo: "Sin mundo no hay a dónde marchar.",
  yaVan: "Ya hay gente nuestra marchando.",
  disperso: "Ese clan ya no existe.",
  lejos: (dias: number) => `Queda a ${plural(dias, "día", "días")} de marcha: demasiado lejos.`,
  pocos: "Somos pocos: si marchan, la colonia queda sin manos.",
  comida: (hay: number, pide: number) => `Falta comida para el camino: hay ${hay} y hacen falta ${pide}.`,
  titulo: (clan: string) => `Marchar contra los ${clan}`.slice(0, 32),
  texto: (quienes: string, objetivo: string, comida: number, dias: number, noVan: string) =>
    `Irían ${quienes} a ${objetivo}. Llevan ${comida} de comida para ${plural(dias, "día", "días")} de ida y vuelta.${noVan ? ` No van ${noVan}.` : ""}`,
  causa: (n: number, f: number, m: number, g: number, esperado: string) => `Somos ${n} (fuerza ${f}) contra unos ${m} (fuerza ${g}): ${esperado}.`,
  opciones: ["No", "Que marchen"] as const,
  no: "Nadie marcha.",
  yaNo: "Ya no se puede marchar:",
  sale: (nombres: string, clan: string, dias: number) => `${nombres} marchan contra los ${clan}. Vuelven en unos ${plural(dias, "día", "días")}.`,
  cronicaSale: (nombres: string, clan: string, objetivo: string) => `${nombres} marcharon contra los ${clan} para ${objetivo}.`,
  fila: (nombres: string, clan: string, fase: string, dias: number) => `${nombres}: ${fase} los ${clan} · vuelven en ${plural(dias, "día", "días")}`,
  faseIda: "marchan hacia",
  faseAlla: "chocan con",
  faseVuelta: "vuelven de",
  faseEspera: "esperan con",
  // El camino.
  caminoHerido: (n: string, causa: string) => `${n} se hirió en el camino (${causa})`,
  // Herida de muerte, lejos de casa (regla 10: carta y horas antes de morir).
  /** La secuela que la campaña propone a la enfermería para quien sobrevive a un golpe de muerte. */
  secuela: "cicatriz",
  muerteTitulo: "Herido de muerte allá",
  muerteTexto: (n: string, clan: string, de: string, horas: number) =>
    `${n} cayó en el choque contra los ${clan} (${de}). Lo traen en andas; puede morir en unas ${horas} horas.`,
  muerteCausa: "Un golpe de muerte deja de 6 a 24 horas; lejos de casa solo lo cuidan los que marchan.",
  muerteActo: (n: string, clan: string, de: string) => `${n} murió en el choque contra los ${clan} (${de}).`,
  murioAlla: (n: string) => `${n} murió de sus heridas en el camino`,
  salvo: (n: string) => `${n} sobrevivió a su herida`,
  porqueMuerte: (clan: string, de: string) => `Lo hirieron de muerte en el choque contra los ${clan}: ${de}.`,
  // La vuelta.
  vuelta: (clan: string) => `Volvieron de los ${clan}`.slice(0, 32),
  vueltaMala: (clan: string) => (`Volvieron de los ${clan}, con muertos`.length <= 32 ? `Volvieron de los ${clan}, con muertos` : "Volvieron, con muertos"),
  ganamos: (clan: string) => `Los ${clan} cedieron.`,
  perdimos: (clan: string) => `Los nuestros cedieron ante los ${clan}.`,
  parejo: "Nadie cedió.",
  trajeron: (que: string) => ` Trajeron ${que}.`,
  muertos: (nombres: string) => ` Murieron ${nombres}.`,
  heridos: (nombres: string) => ` Heridos: ${nombres}.`,
  marca: (nombres: string) => ` A ${nombres} les quedará la marca.`,
  tarde: (clan: string) => `Llegaron tarde: la hueste de los ${clan} ya se había ido.`,
  vueltaCausa: (lances: number, causa: string) => `Choque de ${plural(lances, "lance", "lances")}: ${causa}.`,
  cronica: (nombres: string, clan: string, como: string, que: string) => `${nombres} volvieron de marchar contra los ${clan}: ${como}${que}`,
  liberados: (n: number) => `vuelven ${n} de los nuestros que tenían`,
  sinCautivos: "no tenían a nadie nuestro",
  cobrado: (que: string) => `traen ${que}`,
  escarmiento: (clan: string) => `Saquearon la tierra de los ${clan}: todos los clanes lo saben`,
  rencorEscarmiento: (anio: number) => `los saqueamos el año ${anio}`,
  rencorDerrota: (anio: number) => `los vencimos en su tierra el año ${anio}`,
};

export const HUESTE_MUNDO = {
  fila: (clan: string, contra: string, n: number, fase: string) => `Hueste de los ${clan} (unos ${n}) ${fase} los ${contra}`,
  faseJunta: "se junta contra",
  faseMarcha: "marcha contra",
  faseChoque: "choca con",
  faseVuelve: "vuelve de pelear con",
  corta: (clan: string) => `Cortada: por ahí marcha la hueste de los ${clan}`,
  cronicaChoque: (a: string, b: string, gana: string, muertos: number) => `La hueste de los ${a} chocó con los ${b}: ${gana}; ${plural(muertos, "muerto", "muertos")}.`,
  ganaA: (a: string) => `los ${a} se llevaron lo que pudieron`,
  ganaB: (b: string) => `los ${b} los echaron`,
  nadie: "nadie cedió",
  peaje: (clan: string, piedra: number) => `La hueste de los ${clan} pagó ${piedra} de piedra por cruzar nuestro camino.`,
  rodeo: (clan: string) => `Les cerramos el camino: la hueste de los ${clan} tuvo que rodear.`,
  peajeLinea: (on: boolean) => (on ? "Cobramos peaje de guerra a las huestes que cruzan nuestros caminos." : "Las huestes ajenas cruzan nuestros caminos sin pagar."),
  peajeOn: "⚖ Cobrar peaje de guerra",
  peajeOff: "Dejar pasar sin peaje",
  peajeCausa: "Cobrar el doble a quien está en guerra es un agravio leve; al enemigo se le cierra el paso.",
};

export const ASEDIO = {
  titulo: (ciudad: string) => `Asedian ${ciudad}`.slice(0, 32),
  texto: (ciudad: string, clan: string, como: string, muertos: number, heridos: number, comida: number) =>
    `La hueste de los ${clan} cayó sobre ${ciudad}: ${como}.${muertos ? ` Murieron ${muertos}.` : ""}${heridos ? ` ${plural(heridos, "herido", "heridos")}.` : ""}${comida ? ` Se llevaron ${comida} de comida.` : ""}`,
  aguantaron: "la boca aguantó y se fueron",
  cayeron: "los nuestros cedieron y saquearon",
  parejo: "pelearon todo el día y se retiraron",
  rencor: (ciudad: string, anio: number) => `les defendimos ${ciudad} el año ${anio}`,
};

export const AYUDA_ALIADO = {
  titulo: (clan: string) => `Los ${clan} piden ayuda`.slice(0, 32),
  texto: (clan: string, contra: string, n: number, dias: number, quienes: string) =>
    `Una hueste de los ${contra} (unos ${n}) marcha contra los ${clan} y llega en ${plural(dias, "día", "días")}.${quienes ? ` Irían ${quienes}.` : " No hay quién pueda ir: solo comida."}`,
  causa: (clan: string) => `Los ${clan} son del círculo: tratamos de confianza. Negarles ayuda es un agravio.`,
  opciones: (comida: number, gente: boolean) => (gente ? ["No", `Mandar ${comida} de comida`, "Mandar gente"] : ["No", `Mandar ${comida} de comida`]),
  negada: (clan: string) => `No mandamos nada a los ${clan}. No lo olvidarán.`,
  comida: (clan: string, n: number) => `Mandamos ${n} de comida a los ${clan}.`,
  gente: (nombres: string, clan: string) => `${nombres} marchan a socorrer a los ${clan}.`,
  rencor: "les negamos ayuda en la guerra",
  cronicaNegada: (clan: string, contra: string) => `Los ${clan} pidieron ayuda contra los ${contra} y no les mandamos nada.`,
  cronicaComida: (clan: string, contra: string) => `Mandamos comida a los ${clan} en su guerra con los ${contra}.`,
};

export { lista as listaCampana };
