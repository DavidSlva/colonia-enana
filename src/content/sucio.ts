/**
 * Fase 11, tramo 11b ("Humo y agua sucia", src/core/sucio): números y textos. Ficha V8 a V10 de la Era 7 en
 * docs/diseno.md ("Fase 11: tramos paralelos y sus contratos"); decisión "Fase 11, tramo 11b" en docs/decisiones.md.
 * Los umbrales del diseño (HUMO_TOS, HUMO_CIELO_NEGRO, SUCIA_ENFERMA, SUCIA_PECES) y las cuentas puras están en el
 * contrato (src/core/industria/api.ts); aquí va lo que es solo de este tramo. Textos propios.
 */

/** Los saberes del tramo (siguen en `SABER_FUTURO` hasta que su era exista; `darSucio` los da en las pruebas). */
export const SABERES_SUCIO = ["chimenea_alta", "pajaro_mina", "filtro_arena"] as const;

/** Días que una fuente de humo sigue contando después del último `coque:humo` que se oyó de ella (11a lo dice una vez por día). */
export const HUMO_VIVE_DIAS = 2;
/** Lo que vierte por día al agua más cercana una caldera u horno (ceniza lavada) y una fábrica (tintes y lejías). */
export const VIERTE_FUEGO = 4;
export const VIERTE_FABRICA = 25;
/** Hasta cuántas casillas se busca el agua donde cae lo vertido o de donde bebe la fuente del filtro (mismo nivel). */
export const VIERTE_RADIO = 10;
/** Bajo este humo (tras haber pasado HUMO_CIELO_NEGRO) el cielo negro se da por terminado: no titila (una chimenea alta lo saca de 60 a 40). */
export const CIELO_VUELVE = 50;
/** Bajo esta suciedad (tras pasar SUCIA_PECES) los peces dejan de morir: no titila. */
export const PECES_VUELVEN = 40;
/** Días seguidos sobre HUMO_TOS tras los que la colonia pide la chimenea alta (una estación). */
export const CHIMENEA_PIDE_DIAS = 15;
/** Piedra y días de obra de la chimenea alta; días para volver a pedirla si se dijo "Todavía no". */
export const CHIMENEA_PIEDRA = 40;
export const CHIMENEA_DIAS = 5;
export const CHIMENEA_REPIDE_DIAS = 30;
/** Tope de chimeneas, filtros y jaulas por ciudad (costo; nadie llega). */
export const SUCIO_TOPE = 32;

/** Gas de la galería de hulla (por bloque de 16 × 16 de un nivel): lo que suelta cada casilla de hulla cavada y lo que se va solo por día. */
export const GAS_POR_HULLA = 6;
export const GAS_SE_VA = 4;
/** Con los mineros fuera (el pájaro calló), se va más rápido: nadie lo remueve. */
export const GAS_SE_VA_FUERA = 20;
/** El pájaro calla desde aquí (la señal); sin pájaro, el gas daña desde GAS_DANA (alguien cae). */
export const GAS_PAJARO = 40;
export const GAS_DANA = 60;
/** Bajo esto el pájaro vuelve a cantar y los mineros entran. */
export const GAS_CANTA = 20;
export const GAS_TOPE = 100;
/** Años que arde una veta prendida por el gas (la veta que no se apaga): cuenta como una fuente de humo en su barrio. */
export const VETA_ARDE_ANIOS = 20;

/** Distancia (celdas del mundo) hasta la que un clan sobre nuestro río, aguas abajo, siente lo que ensuciamos. */
export const RIO_ABAJO_CELDAS = 12;
/** Un año entero (días) de agua limpia en la fuente: la prueba "rayo_limpia" del paso al Rayo. */
export const LIMPIA_DIAS = 60;

export const SUCIO_T = {
  nombreBarrio: (b: number) => `el barrio ${b + 1}`,
  fuente: (causa: string) => (/f[aá]brica/i.test(causa) ? "la fábrica" : /horno|coque/i.test(causa) ? "los hornos de coque" : "las calderas"),
  // Humo
  cieloNegro: (barrio: string, n: number) => `Cielo negro sobre ${barrio}: el humo de ${n} ${n === 1 ? "fuego" : "fuegos"} no deja ver el sol.`,
  cieloVuelve: (barrio: string) => `Se ve otra vez el cielo sobre ${barrio}.`,
  cieloCausa: (barrio: string, n: number, chim: number, viento: number) =>
    `${n} ${n === 1 ? "caldera u horno arde" : "calderas y hornos arden"} en ${barrio}${chim ? `; ${chim === 1 ? "la chimenea alta saca" : `${chim} chimeneas altas sacan`} parte` : ", sin chimenea alta"}${viento ? "; el viento ayuda un poco" : "; hoy no hay viento"}`,
  tosCausa: (barrio: string, h: number) => `Pulmón negro: respira el humo de ${barrio} (humo ${h} de 100), que echan las calderas y los hornos`,
  // Chimenea alta
  chimeneaTitulo: "¿Una chimenea alta?",
  chimeneaTexto: (barrio: string, h: number, dias: number) =>
    `${cap(barrio)} lleva ${dias} días con humo ${h} de 100 y la gente tose. Una chimenea de ladrillo que toque el cielo le quita 20. Cuesta ${CHIMENEA_PIEDRA} de piedra y ${CHIMENEA_DIAS} días.`,
  chimeneaOpciones: ["Levantarla", "Todavía no"],
  chimeneaCausa: (barrio: string, dias: number) => `${cap(barrio)} pasó de 40 de humo ${dias} días seguidos.`,
  chimeneaSinPiedra: (n: number) => `No alcanza la piedra para la chimenea alta (faltan ${n}).`,
  chimeneaEmpieza: (barrio: string) => `Empiezan la chimenea alta de ${barrio}.`,
  chimeneaHecha: (barrio: string) => `Por fin se ve el cielo sobre ${barrio}: la chimenea alta ya echa su humo arriba.`,
  // Agua sucia
  cuencaSucia: (cuenca: string, quien: string) => `${cap(cuenca)} baja turbia: ${quien} vierte en ella.`,
  bebioCausa: (cuenca: string, quien: string, filtro: boolean) =>
    `Bebió de ${cuenca}, sucia por lo que vierte ${quien}${filtro ? " (aun pasada por la arena)" : ""}`,
  pecesMueren: (cuenca: string, quien: string) => `Los peces de ${cuenca} flotan panza arriba: ${quien} la ensució.`,
  pecesCausa: (quien: string, s: number) => `Lo que vierte ${quien} dejó el agua en ${s} de 100; desde 50 los peces mueren.`,
  pecesVuelven: (cuenca: string) => `Vuelve a haber peces vivos en ${cuenca}.`,
  agravio: "ensuciamos el río que baja a su tierra",
  // Filtro
  filtroNoAgua: "El filtro de arena va junto al agua de donde bebe la fuente.",
  limpiaLinea: (dias: number) => `El agua de la fuente sale limpia: ${dias} de ${LIMPIA_DIAS} días`,
  limpiaSinFiltro: "Ninguna fuente pasa el agua por arena",
  // Gas y pájaro
  pajaroCallo: "El pájaro de la galería calló: los mineros salen hasta que vuelva a cantar.",
  pajaroCausa: (g: number) => `El gas de la galería de hulla llegó a ${g} de 100; el pájaro calla desde ${GAS_PAJARO}, antes de que haga daño.`,
  pajaroCanta: "El pájaro vuelve a cantar en la galería: los mineros bajan.",
  gasCayo: (n: string) => `${n} cayó en la galería de hulla: el gas no se ve ni se huele.`,
  gasCausa: (g: number) => `Se cavó hulla sin aire y sin pájaro: el gas llegó a ${g} de 100.`,
  gasOrigen: "el gas de la galería",
  gasDesmayo: (n: string) => `${n} se desmayó en la galería de hulla y lo sacaron a tiempo.`,
  vetaArde: "El gas prendió en la llama de la galería: la veta de hulla arde y no se apaga.",
  vetaCausa: "El gas de la galería tocó una llama encendida dentro del mismo tramo.",
  // Poner y quitar
  noSabe: (que: string) => `Todavía no saben hacer ${que}.`,
  nombres: { chimenea: "una chimenea alta", filtro: "un filtro de arena", jaula: "la jaula del pájaro" } as Record<"chimenea" | "filtro" | "jaula", string>,
  jaulaArriba: "La jaula del pájaro va en una galería, bajo tierra.",
  tope: "Ya hay demasiadas.",
  puesto: (que: string) => `Listo: ${que}.`,
  // Tarjeta
  tarjetaHumo: (barrio: string, h: number) => `Humo de ${barrio}: ${h} de 100${h >= 60 ? " · cielo negro" : h >= 40 ? " · la gente tose" : ""}`,
  tarjetaAgua: (cuenca: string, s: number, filtro: boolean) =>
    `${cap(cuenca)}: suciedad ${s} de 100${s >= 50 ? " · los peces mueren" : s >= 30 ? " · enferma a quien la bebe" : ""}${filtro ? ` · con filtro llega ${Math.floor(s / 2)}` : ""}`,
  tarjetaGas: (g: number, jaula: boolean) => (jaula ? `Gas de la galería: el pájaro ${g >= GAS_PAJARO ? "calla" : "canta"}` : "Sin pájaro: el gas de la galería no se sabe"),
} as const;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
