/**
 * Fase 10, tramo 10e: la red de ciudades, la moneda y los mercaderes (src/core/mercado/). Números y textos.
 * Ficha 10e de docs/diseno.md ("Fase 10: tramos paralelos y sus contratos"); decisión "Fase 10, tramo 10e" en
 * docs/decisiones.md. La dificultad (`monedaLivianaLey`, `ligaGanasPct`) está en src/content/edades.ts.
 */

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ------------------------------------------------------------------ números

export const MERCADO = {
  /** Mena que hace falta para un lingote mientras 10a no funde lingotes de verdad (un lingote = esta mena). */
  lingoteMena: 10,
  /** Leyes que se ofrecen en la carta (plena, media, liviana). */
  leyes: [100, 85, 60] as const,
  /** La ceca acuña sola un lingote por estación mientras haya mena de sobra (el doble de un lingote) y menos de esto. */
  monedasTope: 400,
  /** Confianza que baja por estación con cada clan que trata con nosotros si la moneda es liviana. */
  livianaConfianza: 3,
  /** Reacuñar a ley plena cuesta estos lingotes. */
  reacunarLingotes: 2,
  /** % de que llegue un mercader por estación (no en invierno); con el patio de los forasteros, más. */
  mercaderPct: 35,
  patioPct: 20,
  /** Un clan acepta la moneda con esta confianza o con estos tratos hechos. */
  aceptaConfianza: 20,
  aceptaTratos: 3,
  /** Lo que trae un mercader (unidades) y lo que vale cada una en la medida del trato. */
  lote: { comida: 30, piedra: 20, mena: 10 } as const,
  valor: { comida: 1, piedra: 1, mena: 3 } as const,
  /** Una moneda vale esto en la medida del trato (un peso de cobre, lo mismo). */
  valorMoneda: 2,
  /** Cláusulas del precio del mercader (%): lo que nos falta, sin hoja de precios. */
  escasezPct: 125,
  sinHojaPct: 115,
  /** Comida por cabeza bajo la cual "nos falta" comida. */
  faltaComida: 12,
  /** Deuda en barro: plazo (una estación) y confianza que baja si no se paga. */
  deudaConfianza: -8,
  /** Lo que sube la confianza de un trato cumplido con un mercader. */
  compraConfianza: 2,
  /** Peaje: monedas por estación por túnel; cobrar de más, el doble y −2 de confianza a los que pasan. */
  peajeMonedas: 4,
  peajeDeMasConfianza: -2,
  /** Mercaderes entre las ciudades: comida por cabeza baja y alta, y el lote (con la letra, el doble). */
  ciudadBaja: 10,
  ciudadAlta: 24,
  ciudadLote: 40,
  /** Gente mínima para el día de mercado. */
  mercadoGente: 20,
} as const;

export const LIGA = {
  /** Lo que suma al apego ser ciudad libre. */
  autonomia: 12,
  /** Ganas de irse que suma cada "No" a lo que pide (× `ligaGanasPct` / 100) y lo que restan conceder y negociar. */
  ganasNo: 20,
  ganasSi: 15,
  ganasNegocia: 5,
  /** Desde estas ganas la liga habla de irse (una carta) y el apego lo siente entero. */
  ganasIrse: 100,
  /** Lo que resta al apego: ganas / esto, hasta `ganasTope`. */
  ganasDiv: 5,
  ganasTope: 20,
  /** Grano que pide una ciudad libre para sus artesanos (negociar: la mitad). */
  comidaPide: 60,
  /** Camino de túnel: piedra (base + por día de marcha) y días de obra por día de marcha. */
  tunelPiedra: 60,
  tunelPiedraDia: 10,
  tunelObraDia: 5,
  /** Un "Ahora no" al túnel o a la libertad espera un año para volver a proponerse. */
  esperaAnios: 1,
} as const;

/** Nombres de las eras por índice (las de hoy y las que vienen), para la causa del tope de ciudades. */
export const ERA_NOMBRES: readonly string[] = [
  "la Era de la Piedra Viva", "la Era del Asentamiento", "la Era del Bronce y las Runas", "la Era del Hierro",
  "la Era de los Gremios", "la Era de la Pólvora", "la Era del Vapor",
];

// ------------------------------------------------------------------ textos

export const MERCADO_TXT = {
  topeCausa: (tope: number, era: number, siguiente: number | null) =>
    `El pueblo ya tiene ${plural(tope, "ciudad", "ciudades")}: en ${ERA_NOMBRES[Math.min(era, ERA_NOMBRES.length - 1)]} no se ${tope === 1 ? "sostiene" : "sostienen"} más.` +
    (siguiente !== null ? ` Con ${ERA_NOMBRES[Math.min(era + 1, ERA_NOMBRES.length - 1)]}, hasta ${siguiente}.` : ""),

  // Disco con marca
  monedaTitulo: "Disco con marca",
  moneda: (nombre: string, gloss: string, ops: readonly number[], n: (ley: number) => number) =>
    `Podemos acuñar el ${nombre} («${gloss}»). Un lingote da ${ops.map((l) => `${n(l)} a ley ${l}`).join(", ")}. Con poca ley salen más, pero los clanes pueden mirarlo mal.`,
  monedaPorque: (mena: number) => `Se sabe acuñar y hay ${mena} de mena para el primer lingote.`,
  monedaOps: ["Ley plena", "Ley media", "Ley liviana", "Todavía no"] as const,
  cronicaMoneda: (nombre: string, gloss: string, ley: number) => `Se acuñó la primera moneda de la colonia: el ${nombre} («${gloss}»), de ley ${ley}.`,
  momentoMoneda: "Se acuña la primera moneda de la colonia",

  // Moneda liviana
  livianaTitulo: (nombre: string) => `El ${nombre} pesa poco`,
  liviana: (nombre: string, ley: number, umbral: number, clanes: string, aparte: string) =>
    `El ${nombre} lleva ${ley} de cada 100${aparte ? ` y ${aparte} acuña el suyo aparte` : ""}: ${clanes || "los clanes"} lo miran mal. La buena se guarda y la mala corre; bajo ${umbral} de ley, los precios suben.`,
  livianaCausa: (nombre: string, ley: number, umbral: number, n: number) =>
    `Ley ${ley} del ${nombre}, bajo ${umbral}: −${n} de confianza por estación con quien trata con nosotros.`,
  livianaOps: (lingotes: number) => [`Reacuñar (${lingotes * MERCADO.lingoteMena} de mena)`, "Dejarla así"],
  reacunada: (nombre: string) => `Se reacuñó el ${nombre} a ley plena.`,

  // Mercaderes
  mercaderTitulo: (clan: string) => `Mercader de los ${clan}`,
  mercader: (quien: string, clan: string, n: number, que: string, precio: string, falta: boolean, hoja: string) =>
    `${quien}, de los ${clan}, trae ${n} de ${que}${falta ? ", que nos falta" : ""} y pide ${precio}.${hoja ? ` ${hoja}` : ""}`,
  precioMonedas: (n: number, nombre: string) => `${n} ${nombre.toLowerCase()}`,
  precioPesos: (n: number) => plural(n, "peso de cobre", "pesos de cobre"),
  mercaderOps: (precio: string, deuda: boolean) => [`Comprar (${precio})`, ...(deuda ? ["Comprar a deuda"] : []), "No por ahora"],
  que: { comida: "comida", piedra: "piedra", mena: "mena" } as Record<string, string>,
  compra: (clan: string, n: number, que: string) => `Se le compraron ${n} de ${que} al mercader de los ${clan}.`,
  noAlcanza: (clan: string) => `No alcanzó para pagarle al mercader de los ${clan}: se fue sin vender.`,
  deudaAnotada: (clan: string, n: number) => `Quedó en una tablilla: debemos ${n} a los ${clan}.`,
  deudaPagada: (clan: string, n: number) => `Se pagó la tablilla de los ${clan} (${n}).`,
  deudaNoTitulo: (clan: string) => `La tablilla de los ${clan}`,
  deudaNo: (clan: string, n: number) => `Venció la tablilla y no había con qué pagarles ${n}. Los ${clan} lo recuerdan.`,
  deudaNoCausa: "La deuda en barro no se pierde como una vara: lo escrito se cobra.",
  robadoTitulo: (clan: string) => `Asaltaron al mercader de los ${clan}`,
  robado: (quien: string, causa: string) => `${quien} venía a vender, pero en el camino ${causa}. Llegó con las manos vacías.`,
  causaCamino: { clan: "lo asaltó un clan belicoso", fieras: "lo atacaron las fieras", frio: "el frío le mató el animal", sed: "se quedó sin agua", rio: "el río se llevó su carga", bestia: "pasó por la tierra de una Grande" } as Record<string, string>,
  robadoCausa: (dias: number) => `Su camino cruzaba ${plural(dias, "día", "días")} de tierra peligrosa.`,
  rutina: "Los del camino largo lo compraron solos: es trato de rutina.",
  primeraCompra: (clan: string, quien: string) => `Por primera vez un mercader por su cuenta vendió en la colonia: ${quien}, de los ${clan}.`,

  // Cláusulas del precio (comercio/valor.ts las arma; aquí sus palabras)
  clBase: (n: number, que: string, v: number) => `${n} de ${que}: ${v}`,
  clEscasez: (p: number) => `Nos falta: +${p - 100} %`,
  clLiviana: (nombre: string, ley: number, p: number) => `El ${nombre} lleva ${ley} de ley: +${p - 100} %`,
  clSinHoja: (p: number) => `Sin hoja de precios no sabemos lo que vale en otra parte: +${p - 100} %`,
  clMoneda: (v: number, n: number) => `${v} de valor son ${n} a ${MERCADO.valorMoneda} cada una`,
  hoja: (lineas: string) => `La hoja de precios dice: ${lineas}.`,

  // Peaje
  peajeTitulo: "Lo que se declara",
  peaje: (n: number, nombre: string) =>
    `Los mercaderes que pasan por el túnel declaran su carga. Cobrar lo justo deja ${n} ${nombre.toLowerCase()} por estación; de más, el doble, y los que pasan lo recuerdan.`,
  peajeCausa: "Hay un camino de túnel propio y se sabe cobrar lo que se declara.",
  peajeOps: ["Cobrar lo justo", "Cobrar de más"] as const,

  // Mercaderes entre ciudades y día de mercado
  flujo: (n: number, de: string, a: string, letra: boolean) => `Los mercaderes llevan ${n} 🍄 de ${de} a ${a}${letra ? " (pagan con letra)" : ""}.`,
  primerMercado: "El primer día de mercado: puestos en la plaza y gente que compra y vende entre sí.",
} as const;

export const LIGA_TXT = {
  libreTitulo: (c: string) => `${c} quiere ser libre`,
  libre: (c: string) =>
    `${c} pide gobernarse sola, como las ciudades de los gremios: no pagaría tributo ni recibiría encargos, pero seguiría con el pueblo y con su gente.`,
  librePorque: (c: string, apego: number) => `Su apego está en ${apego} y sus gremios quieren decidir lo suyo.`,
  libreOps: ["Que sea libre", "No"] as const,
  cronicaLibre: (c: string) => `${c} se volvió ciudad libre: se gobierna sola sin dejar el pueblo.`,
  cAutonomia: "Ciudad libre: se gobierna sola",
  cNegado: "Le negaron lo que pidió la liga",
  fila: (ganas: number) => `Ciudad libre${ganas >= LIGA.ganasIrse ? " · habla de irse" : ganas > 0 ? ` · ganas de irse ${ganas}` : ""}`,
  pideTitulo: (c: string) => `La liga de ${c} pide`,
  pide: {
    acunar: (c: string) => `${c} quiere acuñar su propia moneda. Le daría orgullo, pero dos monedas en el pueblo hacen que la buena se esconda.`,
    comida: (c: string, n: number) => `${c} pide ${n} de comida para sus artesanos. Negociando, la mitad.`,
    leyes: (c: string) => `${c} quiere sus propias leyes para el mercado. No cuesta nada, pero el consejo de la principal manda menos.`,
  } as Record<string, (c: string, n: number) => string>,
  pidePorque: (ganas: number) => `Una ciudad libre pide por sus gremios; cada "No" suma ganas de irse (hoy ${ganas}).`,
  pideOps: ["Conceder", "Negociar", "No"] as const,
  irseTitulo: (c: string) => `${c} habla de irse`,
  irse: (c: string) => `La liga de ${c} juntó demasiados "No". Todavía no se declara: su apego lo dirá.`,
  // Túnel
  tunelTitulo: (c: string) => `Un camino de túnel a ${c}`,
  tunel: (c: string, hoy: number, luego: number, piedra: number, obra: number) =>
    `Hoy ${c} queda a ${plural(hoy, "día", "días")}; por un túnel, a ${plural(luego, "día", "días")}. Cuesta ${piedra} de piedra y ${plural(obra, "día", "días")} de obra.`,
  tunelPorque: "Desde el Hierro se cavan caminos bajo la montaña: viajes, caravanas y apego van a la mitad de días.",
  tunelOps: ["Cavarlo", "Ahora no"] as const,
  tunelObra: (c: string, d: number) => `Túnel a ${c}: faltan ${plural(d, "día", "días")}`,
  tunelHecho: (c: string, d: number) => `Por el túnel: ${plural(d, "día", "días")}`,
  cronicaTunel: (a: string, b: string) => `Se terminó el camino de túnel entre ${a} y ${b}.`,
  // Cartas rúnicas
  cCartas: "Las cartas rúnicas acortan el camino",
} as const;

export { cap as capMercado };
