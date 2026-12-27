/**
 * Fase 9, tramo 9b: la defensa y el choque en la ciudad (docs/diseno.md, "Fase 9: guerra y diplomacia", reglas 7, 8
 * y 10; decisión "Fase 9b: la defensa y el choque en la ciudad" en docs/decisiones.md). Solo datos y textos: los lee
 * src/core/defensa. Textos propios; las cartas siguen los topes de siempre (título 32, texto 230, causa 120 letras).
 *
 * TODO aviso y freno de este tramo es un número de `DEFENSA_DIF` por dificultad. Un juego desquiciado (2026-12-24): la
 * carta de la postura sigue siendo el aviso (amenaza que pausa); en Desquiciado dice además que se puede morir en el
 * lance (`DEF.muerteEnLance`, `Dificultad.muerteEnLance`).
 */
import { cuantos } from "./voz";
import type { DificultadId } from "./dificultad";

export type NivelGuardia = "pocos" | "justo" | "muchos";
export const NIVELES_GUARDIA: readonly NivelGuardia[] = ["pocos", "justo", "muchos"];

/** 1 de cada N adultos va a la guardia, por nivel (regla 7). */
export const GUARDIA_DE: Readonly<Record<NivelGuardia, number>> = { pocos: 15, justo: 8, muchos: 4 };
export const GUARDIA_NOMBRE: Readonly<Record<NivelGuardia, string>> = { pocos: "Pocos", justo: "Lo justo", muchos: "Muchos" };

/** Avisos y frenos por dificultad. */
export interface DefensaDif {
  /** Horas que la hueste acampada espera la postura antes de que se elija sola "Cerrar la boca". */
  horasPostura: number;
  /** Horas desde que acampan hasta el primer lance (como mínimo; la carta de la postura va antes). */
  horasAntesDeGolpe: number;
  /** % de lo que tenemos que se llevan por día de asedio (comida de arriba, piedra), y su tope por la hueste. */
  saqueoDiaPct: number;
  /** Días de comida con que llega una hueste (si quien la manda no dice). */
  diasComida: number;
  /**
   * Herida de muerte: % de morir al vencer el plazo, sin ayuda; lo que resta cada ayuda; el piso. HOY NO SE USAN: el
   * desenlace lo decide la enfermería (`EnfermeriaHook.desenlace`, tramo E3) y sin ella nadie muere (David,
   * 2026-12-23). Quedan como propuesta de la 9b para la tabla de E3.
   */
  muertePct: number;
  menosCurandero: number;
  menosHoguera: number;
  menosAdentro: number;
  muerteMin: number;
  /** ¿La carta de la herida de muerte pausa en "Solo lo importante"? (la lista de autopause la incluye). */
  pausaHerida: boolean;
  /** Puntos de aguante de la barricada de una boca sin puerta y de la puerta de la boca (W4). */
  barricada: number;
  puerta: number;
  /** Fuerza fija que quita cada trampa la primera vez (la recordada, un tercio: formula.ts). */
  zanja: number;
  humo: number;
  techo: number;
  /** Combate que gana un guardia por día de práctica (en décimas de punto de experiencia del oficio). */
  practicaXp: number;
}

export const DEFENSA_DIF: Readonly<Record<DificultadId, DefensaDif>> = {
  calmo: { horasPostura: 24, horasAntesDeGolpe: 12, saqueoDiaPct: 4, diasComida: 3, muertePct: 0, menosCurandero: 25, menosHoguera: 15, menosAdentro: 15, muerteMin: 0, pausaHerida: true, barricada: 40, puerta: 160, zanja: 90, humo: 70, techo: 220, practicaXp: 60 },
  clasico: { horasPostura: 12, horasAntesDeGolpe: 6, saqueoDiaPct: 7, diasComida: 4, muertePct: 65, menosCurandero: 25, menosHoguera: 15, menosAdentro: 15, muerteMin: 10, pausaHerida: true, barricada: 30, puerta: 140, zanja: 80, humo: 60, techo: 200, practicaXp: 50 },
  caotico: { horasPostura: 6, horasAntesDeGolpe: 3, saqueoDiaPct: 10, diasComida: 6, muertePct: 75, menosCurandero: 20, menosHoguera: 10, menosAdentro: 10, muerteMin: 20, pausaHerida: true, barricada: 20, puerta: 120, zanja: 70, humo: 50, techo: 180, practicaXp: 40 },
};

/** Obras de defensa (regla 7). "solo": la colonia las hace sola; "carta": las propone; "jugador": las decide él. */
export type DefensaObraTipo = "muro" | "tranca" | "vigia" | "patio" | "estandarte" | "piedra" | "puerta" | "zanja" | "humo" | "techo" | "rueda" | "oido" | "contra";
export const OBRA_DEF: Readonly<Record<DefensaObraTipo, { nombre: string; icono: string; quien: "solo" | "carta" | "jugador"; trabajo: number; piedra: number }>> = {
  muro: { nombre: "Muro en la boca", icono: "🧱", quien: "solo", trabajo: 0, piedra: 0 },
  tranca: { nombre: "Tranca de la puerta", icono: "🪵", quien: "solo", trabajo: 0, piedra: 0 },
  vigia: { nombre: "Mojón del vigía", icono: "📯", quien: "solo", trabajo: 300, piedra: 4 },
  patio: { nombre: "Poste de golpes", icono: "🪓", quien: "solo", trabajo: 200, piedra: 0 },
  estandarte: { nombre: "Estandarte", icono: "🚩", quien: "solo", trabajo: 120, piedra: 0 },
  piedra: { nombre: "Piedra de los caídos", icono: "🪦", quien: "solo", trabajo: 350, piedra: 6 },
  puerta: { nombre: "Puerta de la boca", icono: "🚪", quien: "carta", trabajo: 420, piedra: 10 },
  zanja: { nombre: "Zanja de puntas", icono: "🪤", quien: "carta", trabajo: 360, piedra: 0 },
  humo: { nombre: "Humo en la boca", icono: "💨", quien: "carta", trabajo: 250, piedra: 0 },
  techo: { nombre: "Techo suelto", icono: "🪨", quien: "jugador", trabajo: 300, piedra: 0 },
  // La guerra, parte 6 (bajo tierra): números y textos en `src/content/bajo-tierra.ts`.
  rueda: { nombre: "Puerta de piedra", icono: "🪨", quien: "carta", trabajo: 600, piedra: 20 },
  oido: { nombre: "Oído en la roca", icono: "👂", quien: "solo", trabajo: 120, piedra: 0 },
  contra: { nombre: "Contramina", icono: "⛏", quien: "solo", trabajo: 150, piedra: 0 },
};

/** Secuelas (regla 10: una de cada tres graves). */
export type SecuelaTipo = "cojera" | "ojo" | "mano" | "cara";
export const SECUELAS: readonly SecuelaTipo[] = ["cojera", "ojo", "mano", "cara"];
export const SECUELA: Readonly<Record<SecuelaTipo, { nombre: string; epiteto: string; pensamiento: string; oficio: string }>> = {
  cojera: { nombre: "cojea", epiteto: "Pata-Tiesa", pensamiento: "Cojea desde el choque", oficio: "no carga peso" },
  ojo: { nombre: "perdió un ojo", epiteto: "Un-Ojo", pensamiento: "Le falta un ojo", oficio: "caza mal" },
  mano: { nombre: "tiene una mano torpe", epiteto: "Mano-Rota", pensamiento: "La mano no le responde", oficio: "talla peor" },
  cara: { nombre: "lleva la cara marcada", epiteto: "Cara-Cortada", pensamiento: "Lleva la marca del choque", oficio: "nada que no pueda hacer" },
};

const corto = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Textos de las cartas, la barra y la crónica. `uno`: quien llega es una sola bestia con su nombre (una Grande), no
 * una hueste de un clan: los verbos van en singular ("Una sola voz", 2026-12-25).
 */
export const DEF = {
  // La postura (regla 8): la única carta de la guerra que pausa siempre.
  posturaTitulo: (quien: string) => corto(`${quien} a la boca`, 32),
  posturaTexto: (quien: string, n: number, piden: string, esp: string, uno = false) => corto(`${uno ? `${quien} se echó frente a la boca` : `Acampan unos ${n} de ${quien}`}${piden ? ` y piden ${piden}` : ""}. ${esp}`, 230),
  posturaCausa: (razon: string) => corto(razon || "Vinieron con las armas en la mano.", 120),
  cerrar: "Cerrar la boca",
  salir: "Salir al paso",
  tratar: "Tratar",
  sinBoca: "No hay boca que cerrar: vivimos arriba.",
  esperaCerrar: (dias: number, puerta: number, sinBoca: boolean) =>
    sinBoca ? "Cerrar: no hay boca que cerrar." : `Cerrar: ${puerta > 60 ? "la puerta aguanta" : "la barricada es floja"}; se llevan lo de arriba unos ${dias} días.`,
  esperaSalir: (nos: number, ellos: number, h0: number, h1: number, muere: boolean, gana: number) =>
    `Salir: ${nos} con armas contra unos ${ellos}; ganamos ${gana} de 5. De ${h0} a ${h1} heridos${muere ? " y puede morir alguno" : ""}.`,
  esperaTratar: (piden: string, alcanza: boolean) => (piden ? `Tratar: dar ${piden}${alcanza ? "" : " (no alcanza)"}.` : "Tratar: no quieren hablar."),
  porDefecto: "Nadie eligió: cerraron la boca.",
  /** Desquiciado: lo que la carta de la postura agrega (el aviso de la muerte en el lance). */
  muerteEnLance: " Aquí se puede morir en el lance.",
  // Hostiles.
  aLaVista: (quien: string, n: number, uno = false) => (uno ? `${quien} entra por el borde del valle.` : `Una hueste de ${quien} (unos ${n}) entra por el borde del valle.`),
  aLaVistaVigia: (quien: string, n: number, uno = false) => `📯 El vigía tocó el cuerno: ${uno ? `${quien} baja` : `unos ${n} de ${quien} bajan`} al valle.`,
  acampan: (quien: string, uno = false) => `${quien} ${uno ? "se echa" : "acampan"} frente a la boca.`,
  seVan: (quien: string, por: string, uno = false) => (uno ? `${quien} se va: ${por}.` : `${quien} levantan el campamento y se van: ${por}.`),
  sinComida: "se les acabó la comida",
  cedieron: "cedieron en el choque",
  pagaron: "les dimos lo que pedían",
  saqueo: (quien: string, comida: number, piedra: number, uno = false) => `${quien} ${uno ? "saquea lo de arriba: se lleva" : "saquean lo de arriba: se llevan"} ${comida} de comida y ${piedra} de piedra.`,
  // Choque.
  choqueEmpieza: (donde: string) => `Empieza el choque ${donde}.`,
  enLaBoca: "en la boca",
  enElCampo: "en el campo",
  enLaPuerta: "contra la puerta",
  puertaCede: "¡La puerta cedió!",
  puertaAguanta: (hp: number) => `La puerta aguanta (le quedan ${hp}).`,
  ganamos: (quien: string, uno = false) => (uno ? `${quien} cede y huye.` : `${quien} ceden y huyen: dejan a sus caídos y lo que cargaban.`),
  perdimos: "Los nuestros ceden y se repliegan; trancan la boca.",
  parejo: "El choque termina sin que nadie ceda.",
  trampa: (t: string) => `${t} saltó contra ellos.`,
  // Heridas (regla 10).
  muerteTitulo: (n: string) => corto(`${n} cayó malherido`, 32),
  muerteTexto: (nombre: string, de: string, horas: number, ayuda: string) =>
    corto(`${nombre} cayó con una herida de muerte (${de}). En unas ${horas} horas se sabrá. Si queda grave, la fiebre puede matarlo si nadie lo atiende. ${ayuda}`, 230),
  muerteCausa: (de: string) => corto(`Una herida de muerte en el choque: ${de}.`, 120),
  muerteWhy: (de: string, faltas: string[]) => `Lo hirió ${de} en el choque.${faltas.length ? ` Faltó ${faltas.join(" y ")}.` : " Ni con cuidados se salvó."}`,
  salvado: (n: string) => `${n} pasó lo peor de su herida, pero queda grave: si nadie lo atiende, la fiebre puede matarlo.`,
  /** Herido grave en el choque (la fiebre de heridas.ts puede matar; la tratan E1 y E3 de la enfermería). */
  graveFiebre: (n: string, de: string, mujer = false) => `${n} quedó ${mujer ? "herida" : "herido"} de gravedad (${de}): si nadie ${mujer ? "la" : "lo"} atiende, la fiebre puede ${mujer ? "matarla" : "matarlo"}.`,
  enElActo: (n: string, de: string) => `${n} murió en el choque: ${de}.`,
  secuela: (n: string, s: string) => `${n} ${s} desde el choque.`,
  // Caídos enemigos y cautivos.
  caidosTitulo: (n: number) => corto(`Quedaron ${n} de ellos`, 32),
  caidosTexto: (n: number, quien: string) => corto(`En el campo quedaron ${n} de ${quien}, heridos. Curarlos y devolverlos es un gesto que su clan recuerda; también pueden quedarse con nosotros, vigilados, hasta la paz.`, 230),
  caidosCausa: "Cedieron y huyeron dejando a sus caídos.",
  curar: "Curarlos y devolverlos",
  quedarse: "Que se queden hasta la paz",
  dejar: "Dejarlos ir solos",
  cautivosVuelven: (n: number, quien: string) => `${n} cautivos de ${quien} vuelven a su gente con la paz.`,
  // La guardia y la defensa.
  guardiaCosto: (pct: number) => (pct > 0 ? `−${pct} % en el trabajo de todos los días` : "casi no se nota en el trabajo"),
  practica: "De guardia: practica con la lanza",
  enFrente: "En el frente, con la guardia",
  obraFantasma: (n: string, por: string) => `${n}: ${por}`,
  obraHecha: (n: string) => `Terminaron: ${n}.`,
  porAmenaza: (quien: string) => `porque ${quien} vienen con las armas`,
  muroBoca: "esta boca no la usa nadie y deja otra entrada al enemigo",
  vigiaPor: "para ver venir a la hueste desde lo alto",
  patioPor: "para que la guardia practique",
  estandartePor: "para que los nuestros lo vean en el choque",
  piedraPor: (n: number) => `por ${n === 1 ? "el que cayó" : `los ${n} que cayeron`} en la guerra`,
  // Propuestas con carta.
  propTitulo: (n: string) => corto(`¿${n}?`, 32),
  propPuerta: "La boca da al valle y viene una hueste. Proponen dos losas sobre goznes y una tranca: cerrada, no se pasa hasta romperla. Piden una segunda salida.",
  propZanja: "Proponen cavar una zanja con estacas de punta negra en el camino a la boca. La primera vez rinde mucho; quien la vio saltar la rodea.",
  propHumo: "Proponen una hoguera de hongo verde lista en la boca: encendida, quien entra pelea a medias. Sin chimenea, el humo también nos ahoga.",
  propSi: "Sí, háganla",
  propNo: "No",
  propCausa: (quien: string) => corto(`${quien} afilan las armas contra nosotros.`, 120),
  // Lo del jugador.
  armarSi: "Cada adulto lleva un arma: más fuerza, más tensión y más accidentes.",
  techoHecho: "Marcaron los puntales con cuerda roja: si entran, el techo cae sobre ellos.",
  techoCae: (n: number) => `¡Soltaron el techo! La galería se vino abajo sobre ${n} de ellos.`,
  techoNo: "Ahí no: tiene que ser una galería bajo tierra, lejos del agua y sin marcas.",
  vegaAnegada: "Abrieron el agua sobre la vega: barro hasta las rodillas para quien acampe; la cosecha de arriba se pierde.",
  vegaNo: "No hay vega que anegar: hacen falta huertos arriba.",
  // Crónica.
  cronicaChoque: (quien: string, donde: string, gano: string, heridos: number, muertos: number) =>
    `Choque con ${quien} ${donde}: ${gano.replace(/\.$/, "")}. ${heridos ? upper(cuantos(heridos, "herido", "heridos")) : "Nadie quedó herido"}${muertos ? `, y ${cuantos(muertos, "caído", "caídos")} de muerte` : ""}.`,
  cronicaAsedio: (quien: string, dias: number, por: string, uno = false) => `${quien} ${uno ? "rondó" : "asediaron"} la boca ${cuantos(dias, "día", "días")} y ${uno ? "se fue" : "se fueron"}: ${por}.`,
} as const;

/** Por qué no se proponen obras de defensa (Pendientes). */
export const NO_DEFENSA = {
  sinSitio: "No encontraron sitio libre cerca de la boca.",
  sinPiedra: "Falta piedra.",
  sinSaber: "Nadie sabe endurecer puntas.",
} as const;

/**
 * Peleas, parte 8 ("Miedo de verdad", 2026-12-26; David aprobó las ocho partes sabiendo que esta es la única que cambia
 * reglas y puede costar vidas). Solo en Clásico y Desquiciado: Calmo no tiene entrada y el choque sigue como antes.
 * En cada lance, quien tiene la valentía bajo `umbral` puede helarse (no pega ni esquiva ese lance) o huir (sale del
 * choque). El miedo = (umbral − valentía) × porPunto + lo que ve (× presionPct / 100) − quien lo sostiene; la
 * probabilidad del lance es ese miedo con tope `tope`; si el miedo llega a `huyeDesde`, huye en vez de helarse. Cada
 * uno que huye baja el aguante de los nuestros `aguanteHuida` puntos (los demás lo ven irse) y, con `alcanzaPct`, lo
 * alcanzan por la espalda (en las batallas de verdad la mayoría de los muertos caía en la huida).
 */
export interface MiedoDif {
  umbral: number;
  porPunto: number;
  tope: number;
  huyeDesde: number;
  presionPct: number;
  aguanteHuida: number;
  /** % de que a quien huye lo alcancen por la espalda (un golpe de los de enfrente, sin armadura que valga). */
  alcanzaPct: number;
}
export const MIEDO_DIF: Readonly<Partial<Record<DificultadId, MiedoDif>>> = {
  clasico: { umbral: 25, porPunto: 2, tope: 45, huyeDesde: 45, presionPct: 100, aguanteHuida: 6, alcanzaPct: 25 },
  caotico: { umbral: 35, porPunto: 2, tope: 65, huyeDesde: 35, presionPct: 130, aguanteHuida: 8, alcanzaPct: 40 },
};
/** Lo que pesa en el miedo (puntos): lo que ve y quién lo sostiene. */
export const MIEDO = {
  /** Por cada compañero que cayó (grave o muerte) en el lance anterior, tope. */
  cayo: 12,
  cayoTope: 36,
  /** Por cada compañero que huyó en el lance anterior, tope (el pánico se contagia). */
  huyo: 10,
  huyoTope: 30,
  /** Una bestia o una Grande enfrente; en el primer lance (cuando ruge), más. */
  bestia: 20,
  ruge: 10,
  /** Ya recibió un golpe en este choque. */
  herido: 15,
  /** Los nuestros flaquean (aguante bajo `flaquean`). */
  flaqueanBajo: 60,
  flaquean: 10,
  /** Valentía desde la que un compañero sostiene a los demás, y lo que quita; un amigo, pareja o pariente al lado. */
  valiente: 70,
  sostieneValiente: 15,
  sostieneAmigo: 15,
  /** Horas que quien huyó se queda escondido (no trabaja) y su pensamiento. */
  horasEscondido: 3,
  animoHuyo: -10,
  animoHelado: -4,
} as const;
export const MIEDO_TX = {
  // La valentía en palabras (la voz no dice medidores con nombre: `testing/voz.ts`); `f`: es mujer (el género concuerda).
  helado: (n: string, v: number, por: string, f = false) =>
    `${n}, ${v < 12 ? "muy " : ""}temeros${f ? "a" : "o"}, se quedó helad${f ? "a" : "o"} en el choque: ${por}.`,
  huyo: (n: string, v: number, por: string, f = false) => `${n}, ${v < 12 ? "muy " : ""}temeros${f ? "a" : "o"}, huyó del choque: ${por}.`,
  espalda: (n: string, f = false) => `A ${n} ${f ? "la" : "lo"} alcanzaron por la espalda mientras huía.`,
  deEspalda: (de: string) => `${de}, por la espalda mientras huía`,
  sostuvo: (n: string, quien: string, f = false) => `${n} tembló en el choque, pero ${quien} ${f ? "la" : "lo"} sostuvo.`,
  vioCaer: (q: string) => `vio caer a ${q}`,
  vioCaerVarios: (q: string, n: number) => `vio caer a ${q} y a ${n === 1 ? "otro" : `otros ${n}`}`,
  vioHuir: (q: string) => `vio huir a ${q}`,
  ruge: (b: string) => `rugía ${b}`,
  bestia: (b: string) => `tenía enfrente a ${b}`,
  herido: (f = false) => (f ? "ya estaba herida" : "ya estaba herido"),
  flaquean: "los suyos flaqueaban",
  solo: (f = false) => `nadie valiente ${f ? "la" : "lo"} sostenía`,
  escondido: "Se esconde después de huir del choque",
  animoHuyo: "Huyó del choque",
  animoHelado: "Se quedó helado en el choque",
} as const;
