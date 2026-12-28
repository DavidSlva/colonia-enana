/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"): los textos de la visita a la ciudad de un clan (src/core/vecinos/visita.ts,
 * src/client/visita-ui.ts) y de la caravana que va solo a mirar (comercio/caravana.ts). Textos propios.
 */

/** Oficio de quien se ve en la calle, por era (índice de ERAS) y por lo que hace. */
const OFICIOS: readonly (readonly string[])[] = [
  ["junta leña", "talla piedra", "busca raíces", "cuida el fuego"],
  ["siembra", "acarrea agua", "talla piedra", "teje"],
  ["siembra", "funde cobre", "acarrea piedra", "trae agua del pozo"],
  ["forja", "siembra", "hace guardia", "carga leña"],
  ["trabaja en su gremio", "comercia", "siembra", "hace guardia"],
];

export const oficioDe = (era: number, k: number): string => {
  const o = OFICIOS[Math.max(0, Math.min(OFICIOS.length - 1, era))];
  return o[k % o.length];
};

export const VISITA = {
  /** El cartel cuando la caravana llega (o está allá). */
  llegaron: (clan: string) => `Los nuestros llegaron a los ${clan}`,
  entrar: "Entrar a mirar",
  seguir: "Seguir",
  volver: "Volver",
  volverCasa: "Volver a casa",
  quedar: "Que se queden un día más",
  /** La barra de arriba mientras se mira: "Los Peñahonda · Era del Bronce · quedan 2 días". */
  barra: (clan: string, era: string, dias: number) =>
    `Los ${clan} · ${era} · ${dias <= 1 ? "se vuelven mañana" : `quedan ${dias} días`}`,
  barraDemo: (clan: string, era: string) => `Los ${clan} · ${era}`,
  /** Lo que se dice al pausar sola la colonia mientras se mira. */
  enCasa: "En casa pasó algo: el juego se pausó.",
  noHay: "No hay nadie de los nuestros en esa ciudad.",
  /** El recuerdo (cabo de la parte 3): la barra mientras se mira la ciudad como la vimos. */
  recuerdo: (clan: string, era: string, anio: number) => `Así la vimos el año ${anio} · los ${clan} · ${era}`,
  sinRecuerdo: "Nunca llegó una caravana nuestra a esa ciudad: no hay nada que recordar.",
  // Lo que dice un toque.
  casaViva: (era: string, viven: number) => `Una casa de la ${era}. Viven ${viven === 1 ? "una persona" : `unas ${viven}`}.`,
  casaVacia: "Una casa vacía: la dejaron cuando su tierra no dio para todos.",
  casaCaida: "Una casa caída: hace años que nadie vive en ella.",
  fuego: "El fuego de la plaza, donde se juntan al caer la tarde.",
  pozo: "El pozo de la ciudad.",
  huerto: "Un huerto de la ciudad.",
  muralla: (anio: number) => `La muralla: la levantaron el año ${anio}.`,
  torre: "Una torre de guardia junto a la entrada.",
  rito: "La piedra del rito, en medio de la plaza.",
  taller: "Un taller con su fuego: aquí trabajan lo fino.",
  persona: (nombre: string, oficio: string) => `${nombre}: ${oficio}.`,
  nino: (nombre: string) => `${nombre}: un niño de la ciudad.`,
  anciano: (nombre: string) => `${nombre}: de los mayores de la ciudad.`,
  ruina: "Ruinas: aquí ya no vive nadie.",
  // Ciudades vecinas, parte 3: lo roto y la sala honda.
  casaQuemada: "Una casa quemada: todavía huele a humo.",
  casaRota: "Una casa caída: la rompió una guerra o el desorden de una crisis, y nadie la levantó todavía.",
  brecha: "Una brecha en la muralla: las piedras siguen en el suelo.",
  puertaRota: "La puerta está rota: se llevaron las jambas.",
  ceniza: "Suelo quemado.",
  escalera: "La escalera a su sala honda, bajo la plaza.",
  sala: "Su sala honda: aquí se juntan cuando afuera aprieta.",
  despensa: "La despensa de la ciudad, bajo tierra.",
  refugio: "El refugio: donde se esconden los que no pelean.",
  hondo: "El refugio hondo, un nivel más abajo.",
  tunel: "Un túnel angosto que se aleja de la sala.",
  secreta: "Una escalera escondida entre la hierba: baja a un túnel.",
  /** Lo roto que vimos, después de "La vimos el año…" (vacío si nada). */
  vistaRoto: (r: { casillas: number; casas: number }) =>
    r.casillas + r.casas === 0
      ? ""
      : ` Estaba ${[r.casillas ? "con la muralla rota" : "", r.casas ? (r.casas === 1 ? "con una casa rota" : `con ${r.casas} casas rotas`) : ""].filter(Boolean).join(" y ")}.`,
  /** La ficha del clan cuando ya la vimos (reemplaza "Según cuentan…"). */
  vista: (anio: number, gente: number, casas: number) =>
    `La vimos el año ${anio}: ${gente < 20 ? "poca gente" : `unas ${Math.round(gente / 10) * 10} personas`} en ${casas === 1 ? "una casa" : `${casas} casas`}.`,
};

/** La caravana que va solo a mirar (no hay nada que llevar), en la carta y al volver. */
export const MIRAR = {
  titulo: (destino: string) => `¿Van a mirar a ${destino}?`,
  texto: (quienes: string, comida: number, dias: number) =>
    `No hay nada que llevar, pero ${quienes} pueden ir a conocer su ciudad. Comen ${comida} en el camino; vuelven en ${dias} días.`,
  causa: (riesgo: string, peor: string) => `Ver con nuestros ojos cómo viven. El camino: ${riesgo}${peor ? ` (${peor})` : ""}.`,
  vuelta: "Fueron a mirar: no trajeron nada, pero ahora sabemos cómo viven.",
  /** Barra al pedir un día más. */
  quedan: (n: number) => `Se quedan ${n === 1 ? "un día más" : `${n} días más`} allá.`,
  noQuedan: "Ya no pueden quedarse más.",
  sinComida: "No hay comida para que se queden otro día.",
};

/**
 * Ciudades vecinas, parte 4 ("Aprender mirando, y los tuyos allá"): lo que se ve de un oficio que no sabemos, lo que
 * cuentan los que vuelven, lo que nos copian y los nuestros que viven allá. Topes: toque ≤ 160, crónica en pasado.
 */
export const APRENDER = {
  /** Al tocar a alguien cuyo oficio no sabemos: "Ama: trabaja en «Cobre que corre», que nosotros no sabemos." */
  oficio: (nombre: string, saber: string) => `${nombre}: trabaja en «${saber}», que nosotros no sabemos.`,
  /** Lo que se agrega según lo miremos. */
  mirando: (quien: string) => ` ${quien} lo mira de cerca.`,
  visto: " Ya lo miramos una vez: lo demás hay que indagarlo en casa.",
  /** El taller cuando hacen algo que no sabemos. */
  taller: (saber: string) => `Un taller con su fuego: aquí hacen «${saber}», que nosotros no sabemos.`,
  /** Lo que cuentan al volver (va en la carta de la vuelta). */
  cuentan: (quien: string, clan: string, saber: string) => `${quien} miró cómo los ${clan} hacen «${saber}»`,
  /** El ¿Por qué? de la línea de indagación que adelantó. */
  porque: (quien: string, clan: string) => `${quien} lo vio hacer en la ciudad de los ${clan}.`,
  cronica: (quien: string, clan: string, saber: string) =>
    `${quien} volvió de la ciudad de los ${clan} habiendo visto cómo hacían «${saber}»: lo empezamos a entender.`,
  espera: (quien: string, saber: string) => `${quien} vio «${saber}», pero ahora nadie tiene tiempo para indagarlo.`,
  cronicaCopian: (clan: string, era: string) =>
    `Los ${clan} llegaron a la ${era}; buena parte lo habían copiado de nuestros tratos.`,
  // Los nuestros allá.
  prenda: (nombre: string, desde: number, hasta: number) =>
    `${nombre}, de los nuestros: vive aquí en prenda de paz desde el año ${desde}; vuelve el año ${hasta}.`,
  /** Asalto a cabos: el que quedó atrás, herido, cuando perdimos el asalto (vuelve al plazo, o antes si lo liberan). */
  cautivo: (nombre: string, desde: number, hasta: number) =>
    `${nombre}, de los nuestros: quedó atrás, herido, en el asalto del año ${desde}; lo tienen vigilado hasta el año ${hasta}.`,
  sequia: (nombre: string, anio: number) => `${nombre}, de los nuestros: llegó con la sequía del año ${anio} y espera la lluvia.`,
  sequiaSeQuedo: (nombre: string, anio: number) => `${nombre}, de los nuestros: llegó con la sequía del año ${anio} y se quedó.`,
  casado: (con: string) => ` Se casó con ${con}, de aquí.`,
  /** La casa de los forasteros, donde viven los nuestros. */
  casaNuestros: (nombres: string) => `La casa de los forasteros. Aquí viven los nuestros: ${nombres}.`,
  /** Un pariente de alguien de este clan que vive con nosotros. */
  pariente: (nombre: string, lazo: string, nuestro: string) => `${nombre}: ${lazo} de ${nuestro}, que vive con nosotros.`,
  lazos: ["la madre", "el hermano", "la hermana", "el tío", "la prima", "el abuelo"] as const,
};

/**
 * Ciudades vecinas, cabo «entrar a las ruinas con la caravana» (2026-12-28; decisión en docs/decisiones.md): la
 * caravana que va a las ruinas de un clan caído (comercio/caravana.ts, `Viaje.ru`), lo que hallan (vecinos/ruinas.ts)
 * y lo que dice tocar la ciudad caída (vecinos/visita.ts). Toque ≤ 160, crónica en pasado, carta ≤ 230.
 */
export const RUINAS_VISITA = {
  /** El botón de la ficha del clan caído (el mismo de «Ir a tratar»; `world-ui.ts` lo lleva escrito para no traer este archivo). */
  boton: "🐂 Ir a las ruinas",
  titulo: (destino: string) => `¿A las ruinas de ${destino}?`,
  texto: (quienes: string, comida: number, dias: number) =>
    `Allá ya no vive nadie, pero ${quienes} pueden ir a ver lo que quedó entre las piedras. Comen ${comida} en el camino; vuelven en ${dias} días.`,
  causa: (riesgo: string, peor: string) => `Ver qué dejaron al irse. El camino: ${riesgo}${peor ? ` (${peor})` : ""}.`,
  vuelta: "Volvieron de las ruinas.",
  causaVuelta: "Lo que hallaron en las ruinas: lo que sabían, lo que dejaron y quién estaba con ellos al caer.",
  /** Las ruinas ya las pobló otra familia: se va a ellos (la ciudad nueva), no a las ruinas. */
  repobladas: (clan: string) => `Ahora viven allí los ${clan}: se va a ellos.`,
  /** Llegaron y otra familia ya vivía entre las ruinas. */
  yaViven: (clan: string) => `al llegar, los ${clan} ya vivían entre las ruinas`,
  nada: "entre las ruinas no hallaron más que piedras caídas",
  // Lo que se halla (va en lo que cuentan al volver).
  saber: (quien: string, clan: string, saber: string) => `${quien} vio en las ruinas de los ${clan} lo que quedó de «${saber}»`,
  porque: (quien: string, clan: string) => `${quien} vio lo que quedó de eso en las ruinas de los ${clan}.`,
  cronicaSaber: (quien: string, clan: string, saber: string) =>
    `${quien} volvió de las ruinas de los ${clan} habiendo visto lo que quedó de «${saber}»: lo empezamos a entender.`,
  pieza: (quien: string, nombre: string, que: string) => `${quien} sacó de entre las piedras ${nombre} (${que})`,
  piezaNo: "vieron algo entre las piedras de una casa, pero no tuvieron tiempo de sacarlo",
  cronicaPieza: (quien: string, nombre: string, glosa: string, clan: string) =>
    `${quien} sacó de las ruinas de los ${clan} ${nombre} («${glosa}»), que habían dejado al irse.`,
  /** Origen de la pieza (la ficha de la pieza: «¿De dónde viene?»). */
  origen: (clan: string, anio: number) => `De las ruinas de los ${clan}: la trajo una caravana el año ${anio}.`,
  rastro: (nombre: string, con: string) => `${nombre} vivía con ellos cuando cayeron${con ? ` y se fue con los ${con}` : ""}`,
  huesos: (nombre: string) => `hallaron los huesos de ${nombre}, de los nuestros, y los trajeron`,
  cronicaRastro: (nombre: string, clan: string, con: string) =>
    `En las ruinas de los ${clan} supimos que ${nombre} vivía con ellos cuando cayeron${con ? ` y que se fue con los ${con}` : ""}.`,
  cronicaHuesos: (nombre: string, clan: string) => `Trajeron de las ruinas de los ${clan} los huesos de ${nombre}, de los nuestros.`,
  /** La ficha del clan caído después de ir. */
  vistas: (anio: number) => `Fuimos a sus ruinas el año ${anio}.`,
  traida: (nombre: string) => ` De allá trajimos ${nombre}.`,
  // Lo que dice un toque en la ciudad caída.
  ruina: (anio: number) => `Ruinas: aquí no vive nadie desde el año ${anio}.`,
  casaCaida: "Una casa caída: cuando se fueron, el techo cedió y la hierba entró.",
  asoma: "Entre las piedras de esta casa asoma algo: con un día más lo sacan.",
  sacando: (quien: string) => `${quien} saca algo de entre las piedras de esta casa.`,
  forasteros: (nombres: string) => `La casa de los forasteros, vacía. Aquí vivían los nuestros: ${nombres}.`,
  sala: "Su sala honda, vacía: se llevaron todo al irse.",
  despensa: "La despensa, vacía: ni un grano en el suelo.",
  refugio: "El refugio, abandonado: quedan unas mantas podridas.",
};
