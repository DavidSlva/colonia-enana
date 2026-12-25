/**
 * Las sorpresas que quedaban del apartado D (D4 y D6 de "Un juego desquiciado"; docs/diseno.md, "Las cadenas entre
 * sistemas", Ficha 19c; decisión "2026-12-25 · El agua que revienta, la gran crecida, la caravana atacada y la pieza
 * que vuelve" en docs/decisiones.md). David las aprobó el 25 de diciembre: "si todas pasan, también es un problema".
 * Solo datos: lo importa src/core/caos/sorpresas.ts. Los números por dificultad son SOLO de estos cuatro sucesos (no
 * tocan `CAOS` ni los presupuestos globales).
 *
 * La regla de los cuatro: SEÑAL antes del daño (la roca que suda, el río que viene turbio, la fiera junto al camino,
 * la pieza que se ve en la hueste), CAUSA en la carta, la barra y la crónica, y el "¿Por qué?" entero después.
 * Calmo avisa y no mata; clásico daña sin muertes en el acto (la herida grave sigue con su fiebre); Desquiciado puede
 * matar en cadena.
 */
import type { DificultadId } from "./dificultad";

export interface SorpresaDif {
  // ---------------------------------------------------------------- D4a: el agua que revienta al cavar
  /** % de que una casilla cavada a dos pasos de agua escondida deje la roca sudando (0 = nunca). */
  sudaPct: number;
  /** Días entre dos rocas que sudan (la misma partida no suda en cada golpe de pico). */
  sudaCadaDias: number;
  /** Días de señal (la roca suda) antes de que reviente. */
  sudaDias: number;
  /** % de que la pared tapada con piedra aguante. */
  aguantaPct: number;
  /** Casillas que entran por hora al reventar (0 = solo gotea, como el acuífero). */
  reventonPorHora: number;
  /** Casillas que el reventón anega como mucho. */
  reventonMax: number;
  /** % de que quien está a REVENTON_R de la pared salga malherido (los demás, herida leve); −1 = nadie se lastima. */
  reventonGravePct: number;
  /** % de que quien está a REVENTON_R se ahogue (cada uno por separado: la muerte en cadena). 0 = nunca. */
  reventonMataPct: number;

  // ---------------------------------------------------------------- D4b: la gran crecida
  /** % de los años con crecida en que la crecida es la grande (0 = nunca). */
  granPct: number;
  /** Casillas desde el río que cubre la grande (la de siempre: 2). */
  granDist: number;
  /** Casillas de galería que anega el agua que baja por la boca (0 = el agua se queda arriba). */
  granBajaMax: number;
  /** Casillas por hora que bajan por la boca. */
  granBajaPorHora: number;
  /** % de que quien quedó en la vega sin avisar salga malherido (los demás, herida leve); −1 = nadie se lastima. */
  granGravePct: number;
  /** % de que quien quedó en la vega se ahogue (dormido, el doble). */
  granMataPct: number;
  /** % de lo crudo de una despensa de la superficie que el agua se lleva (si no la subieron). */
  granComidaPct: number;

  // ---------------------------------------------------------------- D6a: la caravana atacada en nuestro camino
  /** Días antes de la visita en que se ve la fiera junto al camino (0 = no hay suceso). */
  caravanaAviso: number;
  /** Qué les pasa a los que vienen si nadie sale: 0 se asustan, 1 uno herido, 2 uno muere. */
  caravanaDanio: 0 | 1 | 2;
  /** Peso del agravio "no cuidaron el paso" (0 = no hay agravio). */
  caravanaAgravio: number;
  /** % de que la fiera le salte a quien salió a esperarlos (herida leve). */
  escoltaPct: number;
  /** % de que esa herida sea grave. */
  escoltaGravePct: number;
  /** % de que lo mate (solo Desquiciado). */
  escoltaMataPct: number;

  // ---------------------------------------------------------------- D6b: la pieza vendida que vuelve en la hueste
  /** La pieza hiere en el choque (false: solo se ve en sus manos). */
  piezaHiere: boolean;
  /** % de que la herida sea de muerte en el lance (solo Desquiciado); si mata, alcanza a otro (malherido). */
  piezaMataPct: number;
  /** % de que la pieza quede en el campo y vuelva a casa después del choque. */
  piezaVuelvePct: number;
}

export const SORPRESAS: Readonly<Record<DificultadId, SorpresaDif>> = {
  calmo: {
    sudaPct: 25, sudaCadaDias: 120, sudaDias: 3, aguantaPct: 100, reventonPorHora: 0, reventonMax: 6, reventonGravePct: -1, reventonMataPct: 0,
    granPct: 10, granDist: 3, granBajaMax: 0, granBajaPorHora: 0, granGravePct: -1, granMataPct: 0, granComidaPct: 0,
    caravanaAviso: 2, caravanaDanio: 0, caravanaAgravio: 0, escoltaPct: 0, escoltaGravePct: 0, escoltaMataPct: 0,
    piezaHiere: false, piezaMataPct: 0, piezaVuelvePct: 50,
  },
  clasico: {
    sudaPct: 25, sudaCadaDias: 60, sudaDias: 2, aguantaPct: 70, reventonPorHora: 6, reventonMax: 60, reventonGravePct: 25, reventonMataPct: 0,
    granPct: 15, granDist: 4, granBajaMax: 30, granBajaPorHora: 3, granGravePct: 20, granMataPct: 0, granComidaPct: 30,
    caravanaAviso: 2, caravanaDanio: 1, caravanaAgravio: 12, escoltaPct: 40, escoltaGravePct: 15, escoltaMataPct: 0,
    piezaHiere: true, piezaMataPct: 0, piezaVuelvePct: 40,
  },
  caotico: {
    sudaPct: 40, sudaCadaDias: 30, sudaDias: 1, aguantaPct: 40, reventonPorHora: 10, reventonMax: 150, reventonGravePct: 50, reventonMataPct: 50,
    granPct: 25, granDist: 5, granBajaMax: 80, granBajaPorHora: 6, granGravePct: 50, granMataPct: 30, granComidaPct: 50,
    caravanaAviso: 1, caravanaDanio: 2, caravanaAgravio: 25, escoltaPct: 60, escoltaGravePct: 40, escoltaMataPct: 25,
    piezaHiere: true, piezaMataPct: 40, piezaVuelvePct: 25,
  },
};

/** Casillas alrededor de la pared que revienta donde el agua alcanza a la gente (mismo nivel). */
export const REVENTON_R = 2;
/** Piedra que pide tapar la pared que suda. */
export const TAPAR_PIEDRA = 6;
/** Piezas vendidas que se recuerdan como mucho (las más viejas se olvidan). */
export const VENDIDAS_MAX = 16;

// ------------------------------------------------------------------ textos (propios; límites de las cartas)

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lista = (xs: readonly string[]): string => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

export const SORPRESA_TEXTO = {
  cap,
  lista,
  suda: {
    titulo: "La roca suda",
    texto: (quien: string, nivel: number, agua: string, tapar: boolean) =>
      `${quien} picó en el nivel ${nivel} y la pared de al lado suda: detrás hay ${agua}. Si revienta, el agua entra a la galería${tapar ? ". Taparla pide piedra." : "."}`,
    tapar: "🧱 Tapar con piedra (−6)",
    dejar: "Dejarla",
    causaCavo: (quien: string, agua: string) => `${quien} cavó a dos pasos de ${agua} sin saberlo: no había gota antes.`,
    causaGeo: (geo: string) => `La roca de aquí es ${geo}: el agua se abre paso por ella.`,
    causaSenal: "La pared suda: es la señal (la gota en el mapa).",
    barra: (nivel: number) => `La roca suda en el nivel ${nivel}: hay agua detrás de la pared.`,
    tarjeta: "La roca suda: hay agua detrás. Puede reventar.",
    cronica: (quien: string, nivel: number) => `La roca empezó a sudar en el nivel ${nivel}, donde cavaba ${quien}.`,
    aguanto: (nivel: number) => `La pared que sudaba en el nivel ${nivel} aguantó: la piedra la cerró.`,
    tapada: "La taparon con piedra.",
    noTapada: "Nadie la tapó.",
    noAlcanzo: "La taparon con piedra, pero no alcanzó.",
    sinPiedra: "No había piedra para taparla.",
  },
  reventon: {
    titulo: "¡Reventó el agua!",
    tituloGotea: "La pared que sudaba gotea",
    texto: (nivel: number, heridos: string) =>
      `La pared del nivel ${nivel} cedió de golpe y el agua entra a la galería.${heridos ? ` ${heridos}` : ""} "Tapar la grieta" la cierra con piedra y barro.`,
    textoGotea: (nivel: number) => `La pared del nivel ${nivel} se abrió apenas: el agua gotea despacio y nadie corre peligro. "Tapar la grieta" la cierra.`,
    hace: (dias: number, nivel: number) => `Hace ${dias} ${dias === 1 ? "día" : "días"} la roca empezó a sudar en el nivel ${nivel}.`,
    herido: (n: string, grave: boolean) => `${n} ${grave ? "salió malherido" : "salió golpeado"}.`,
    heridoOrigen: "Lo arrastró el agua cuando reventó la pared.",
    ahogado: (n: string) => `${n} se ahogó.`,
    ahogadoPorque: (nivel: number) => `Estaba junto a la pared del nivel ${nivel} cuando reventó el agua.`,
    cronica: (nivel: number, muertos: string) => `Reventó el agua en el nivel ${nivel}${muertos ? ` y se llevó a ${muertos}` : ""}.`,
  },
  gran: {
    titulo: "Viene la gran crecida",
    texto: (dias: number, casillas: number, boca: boolean) =>
      `El río baja negro y mucho más alto que otras veces. En ${dias} días cubrirá ${casillas} casillas, más allá de la vega${boca ? ", y puede bajar por la boca a las galerías" : ""}. Lo que quede allí se pierde.`,
    sacar: "Sacar a todos y subir la comida",
    seguir: "Seguir como siempre",
    causaLluvia: "Este año llovió mucho río arriba: el agua de todo el valle baja junta.",
    causaEstacion: "Es la estación de las lluvias: el río se sale de su cauce.",
    causaBoca: "La boca de la colonia está en la tierra baja, junto al río.",
    barra: (casillas: number) => `La gran crecida cubrió ${casillas} casillas.`,
    llegaTitulo: "La gran crecida",
    llegaTexto: (casillas: number, abajo: boolean, comida: number, heridos: string) =>
      `El río cubrió ${casillas} casillas${abajo ? " y el agua bajó por la boca" : ""}.${comida ? ` Se llevó ${comida} de comida de la despensa.` : ""}${heridos ? ` ${heridos}` : ""}`,
    sacaron: "Los sacaron a tiempo y subieron la comida.",
    noSacaron: "Nadie los sacó de la tierra baja.",
    herido: (n: string, grave: boolean) => `${n} ${grave ? "salió malherido del agua" : "salió magullado del agua"}.`,
    heridoOrigen: "Lo arrastró la gran crecida.",
    ahogado: (n: string) => `${n} se ahogó en la crecida.`,
    ahogadoPorque: (dormia: boolean) => (dormia ? "Dormía en la tierra baja cuando llegó la gran crecida." : "Estaba en la tierra baja cuando llegó la gran crecida."),
    abajoCausa: "El agua bajó por la escalera de la boca.",
    cronica: (muertos: string) => `Llegó la gran crecida y cubrió la tierra baja${muertos ? `; se ahogó ${muertos}` : ""}.`,
  },
  caravana: {
    titulo: "Una fiera ronda el camino",
    texto: (fiera: string, dias: number) =>
      `Viene gente por el camino y ${fiera} anda suelta junto a él. Llegan en ${dias === 1 ? "un día" : `${dias} días`}: si nadie sale a esperarlos, pueden cruzarse con ella.`,
    salir: "🛡 Salir a esperarlos",
    solos: "Que vengan solos",
    causaFiera: (fiera: string) => `${cap(fiera)} anda suelta en la superficie, cerca del camino.`,
    causaVienen: "Viene gente por el camino: los vieron en la ladera.",
    barra: (fiera: string) => `${cap(fiera)} ronda el camino y viene gente.`,
    sale: (n: string) => `${n} sale a esperar a los que vienen.`,
    atacoTitulo: (clan: string) => `La fiera atacó a los ${clan}`,
    atacoTexto: (clan: string, fiera: string, danio: 0 | 1 | 2) =>
      danio === 0
        ? `Los ${clan} se cruzaron con ${fiera} en el camino. Llegaron asustados, pero enteros.`
        : danio === 1
          ? `${cap(fiera)} les saltó a los ${clan} en el camino: uno llegó herido. Dicen que no cuidamos el paso.`
          : `${cap(fiera)} les saltó a los ${clan} en el camino y mató a uno. Dicen que en nuestro camino corrió su sangre.`,
    hace: (dias: number, fiera: string) => `Hace ${dias} ${dias === 1 ? "día" : "días"} se vio a ${fiera} junto al camino.`,
    nadieSalio: "Nadie salió a esperarlos.",
    agravio: (clan: string) => `Los ${clan} dicen que no cuidamos el paso.`,
    agravioFrase: (danio: 0 | 1 | 2) => (danio === 2 ? "murió uno de los suyos en nuestro camino" : "una fiera los atacó en nuestro camino"),
    escoltaBien: (n: string, clan: string) => `${n} esperó a los ${clan} en el camino: la fiera no se les acercó.`,
    escoltaTitulo: (n: string) => `La fiera le saltó a ${n}`,
    escoltaTexto: (n: string, clan: string, grave: boolean, murio: boolean) =>
      murio ? `${n} salió a esperar a los ${clan} y la fiera lo mató. Los visitantes llegaron enteros.` : `${n} salió a esperar a los ${clan} y la fiera le saltó: ${grave ? "quedó malherido" : "salió con un zarpazo"}. Los visitantes llegaron enteros.`,
    escoltaOrigen: "Lo atacó la fiera del camino.",
    escoltaPorque: (clan: string) => `Salió a esperar a los ${clan} y se cruzó con la fiera del camino.`,
    cronica: (clan: string, danio: 0 | 1 | 2) =>
      danio === 2 ? `Una fiera mató a uno de los ${clan} en nuestro camino; dijeron que no cuidamos el paso.` : danio === 1 ? `Una fiera atacó a los ${clan} en nuestro camino; dijeron que no cuidamos el paso.` : `Los ${clan} se cruzaron con una fiera en nuestro camino.`,
    cronicaEscolta: (n: string, murio: boolean) => `${n} salió a esperar a los visitantes y la fiera ${murio ? "lo mató" : "lo hirió"}.`,
  },
  pieza: {
    titulo: (pieza: string) => `Traen ${pieza}`,
    texto: (clan: string, pieza: string, autor: string, anio: number) =>
      `Dicen que entre los ${clan} viene ${pieza} que hizo ${autor}: se la dimos en un trato el año ${anio}. Si hay pelea, la usarán contra nosotros.`,
    causaVenta: (pieza: string, clan: string, anio: number) => `Les dimos ${pieza} a los ${clan} en un trato el año ${anio}.`,
    causaHueste: (clan: string) => `Los ${clan} vienen en hueste contra nosotros.`,
    barra: (clan: string, pieza: string) => `Entre los ${clan} viene ${pieza}, la que les dimos.`,
    hirioTitulo: (pieza: string) => `${cap(pieza)} volvió contra nosotros`,
    hirioTexto: (pieza: string, quien: string, mato: boolean, otro: string, vuelve: boolean) =>
      `En el choque, ${pieza} alcanzó a ${quien}${mato ? " y lo mató" : ": quedó malherido"}.${otro ? ` ${otro}` : ""}${vuelve ? " Después la encontraron en el campo y volvió a casa." : ""}`,
    vista: (pieza: string, vuelve: boolean) => `En el choque se vio ${pieza} en sus manos.${vuelve ? " Después la encontraron en el campo y volvió a casa." : ""}`,
    origen: (pieza: string) => `Lo hirieron con ${pieza}, la que vendimos.`,
    mataPorque: (pieza: string, clan: string) => `Lo mataron con ${pieza}, que les habíamos dado a los ${clan}.`,
    otro: (n: string) => `En la misma embestida cayó malherido ${n}.`,
    seLaLlevan: (clan: string, pieza: string) => `Los ${clan} se fueron con ${pieza} al hombro.`,
    noLesDimos: "No les dimos lo que pedían y hubo pelea.",
    hizo: (autor: string) => `La hizo ${autor}.`,
    cronica: (pieza: string, clan: string, quien: string, mato: boolean) =>
      quien ? `${cap(pieza)}, que les vendimos a los ${clan}, volvió en su hueste y ${mato ? "mató" : "hirió"} a ${quien}.` : `${cap(pieza)}, que les vendimos a los ${clan}, volvió en su hueste.`,
    volvio: (pieza: string) => `${cap(pieza)} volvió a casa.`,
  },
  /**
   * Los hilos de la crónica (pedido de David, "mejoras de la historia", 2026-12-25): cada suceso anota quién estaba, qué
   * lo causó, qué se perdió y qué lo cierra, con los campos de siempre de `Hecho`: `n` = tick en que se abrió el hilo
   * (el mismo en todos sus hechos), `s` = la familia (`caos:suda`, `caos:gran`, `caos:caravana`, `caos:pieza`) y termina
   * en `:cierra` el que lo cierra, `s2` = la frase para cuando se vuelva mito, `a`/`b` = quién.
   */
  hilo: {
    estaban: (ns: readonly string[]) => (ns.length ? `Estaban ${lista(ns)}.` : "No había nadie junto a la pared."),
    suda: {
      mito: (quien: string) => `la pared que lloró donde cavaba ${quien}`,
      aguanto: "Lo cerró la piedra: no se perdió nada.",
      gotea: (max: number) => `Se abrió apenas y gotea, hasta ${max} casillas, hasta que tapen la grieta.`,
      revento: (max: number) => `El agua anega la galería, hasta ${max} casillas, hasta que tapen la grieta.`,
      seco: "El agua de detrás se había ido: no pasó nada.",
    },
    gran: {
      mito: (anio: number) => `el año ${anio}, cuando el río subió a buscarnos`,
      perdido: (casillas: number, comida: number) => `Se perdieron ${casillas} casillas de tierra baja${comida ? ` y ${comida} de comida` : ""}.`,
      cierra: "Lo cierra el río al bajar, y deja limo.",
    },
    caravana: {
      mito: (clan: string) => `el paso donde la fiera esperó a los ${clan}`,
      /** Antes de que lleguen no se sabe de qué clan son. */
      delCamino: "del camino",
      noLlegaron: "Los que venían no llegaron por ese camino: no pasó nada.",
      sinFiera: (clan: string) => `Cuando llegaron los ${clan}, la fiera ya no estaba: no pasó nada.`,
      bien: "Lo cerró quien salió a esperarlos: no se perdió nada.",
      escolta: "Lo cerró quien salió a esperarlos, con su sangre.",
      agravio: (clan: string) => `Queda el agravio de los ${clan}: no lo olvidan.`,
      nada: "No se perdió nada.",
    },
    pieza: {
      mito: (pieza: string, autor: string) => `${pieza} de ${autor}, que se fue y volvió`,
      salio: (pieza: string, autor: string, clan: string) => `${cap(pieza)} que hizo ${autor} se fue con los ${clan} en un trato.`,
      vuelve: "Lo cerró la pieza misma, que volvió a casa.",
      queda: (clan: string) => `La pieza se quedó con los ${clan}.`,
      seFueron: (clan: string, pieza: string) => `Los ${clan} se fueron sin pelea y ${pieza} con ellos.`,
    },
  },
};
