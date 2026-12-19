/**
 * Fase 7b, tramo 1 (src/core/ciudades): textos de la expedición, la aldea hija, la ciudad dormida y el despertar.
 * Propios del juego. Las cifras las pone el núcleo; aquí solo las frases.
 */

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** "A", "A y B", "A, B y 5 más". */
export function listaNombres(ns: readonly string[], max = 2): string {
  if (ns.length === 0) return "";
  if (ns.length === 1) return ns[0];
  if (ns.length <= max + 1) return `${ns.slice(0, -1).join(", ")} y ${ns[ns.length - 1]}`;
  return `${ns.slice(0, max).join(", ")} y ${ns.length - max} más`;
}

export const CIUDADES_TXT = {
  /** Por qué todavía no se puede fundar (la primera que falla). */
  noEra: "En la Piedra Viva el clan es uno solo: una aldea hija pide el Asentamiento.",
  noTope: (tope: number) => `El pueblo ya tiene ${plural(tope, "ciudad", "ciudades")}, lo más que se puede sostener en esta era.`,
  noPrincipal: "Las expediciones salen de la ciudad principal.",
  noMundo: "Sin mapa del mundo no hay adónde ir.",
  enCamino: "Ya hay una expedición en camino.",
  propuesta: "Ya hay una expedición esperando tu respuesta.",
  pocosAdultos: (hay: number, pide: number) => `Faltan adultos: hay ${hay} y una aldea pide que queden al menos ${pide} aquí.`,
  pocaComida: (hay: number, pide: number) => `Falta comida: hay ${hay} y para que salgan y aquí no falte hacen falta ${pide}.`,
  sinGente: "No hay adultos sanos y jóvenes que puedan irse sin dejar a nadie solo.",
  lugarMalo: "Ahí no se puede vivir (agua, otro clan o ciudad propia muy cerca).",
  lejos: (d: number, max: number) => `Queda a ${d} días de marcha; más de ${max} y la gente no llega entera.`,
  puede: (adultos: number, comida: number) => `Hay ${adultos} adultos y ${comida} de comida: alcanza para que una parte se vaya.`,

  cartaTitulo: (lugar: string) => `¿Una aldea en ${lugar}?`,
  cartaTexto: (quienes: string, ninos: number, lugar: string, dias: number, comida: number, piedra: number, quedan: number) =>
    `${quienes}${ninos > 0 ? ` (y ${plural(ninos, "niño", "niños")})` : ""} quieren fundar en ${lugar}, a ${plural(dias, "día", "días")} de marcha. ` +
    `Llevan ${comida} 🍄 y ${piedra} 🪨. Aquí quedan ${quedan}.`,
  cartaSi: "Sí, que vayan",
  cartaNo: "No",
  cartaPorque: (adultos: number, comida: number, gente: string) => `Hay ${adultos} adultos y ${comida} de comida. Van ${gente}: parejas juntas, con sus hijos, y alguien que sabe sembrar.`,
  noSale: (causa: string) => `La expedición no sale: ${causa}`,
  sale: (n: number, lugar: string, dias: number) => `${plural(n, "enano parte", "enanos parten")} hacia ${lugar}; llegan en ${plural(dias, "día", "días")}.`,
  cronicaSale: (n: number, lugar: string) => `${plural(n, "de los nuestros partió", "de los nuestros partieron")} a fundar en ${lugar}.`,

  llegoTitulo: (nombre: string) => `Nace ${nombre}`,
  llegoTexto: (n: number, nombre: string, glosa: string, lugar: string) =>
    `La expedición llegó a ${lugar}. ${plural(n, "enano fundó", "enanos fundaron")} ${nombre}${glosa ? ` («${glosa}»)` : ""}. ` +
    `Duerme mientras miras otra ciudad; tócala en 🏘 Pueblo para ir a verla.`,
  llegoPorque: (dias: number) => `La marcha duró ${plural(dias, "día", "días")} y nadie se perdió.`,
  cronicaFunda: (n: number, nombre: string) => `${n === 1 ? "Uno" : String(n)} de los nuestros ${n === 1 ? "fundó" : "fundaron"} ${nombre}.`,

  /** El despertar: lo que hizo mientras dormía. */
  suenoTitulo: (nombre: string) => `Llegas a ${nombre}`,
  suenoNada: (dias: number) => `En ${plural(dias, "día", "días")} sin mirarla no pasó nada que contar.`,
  suenoCavo: (n: number) => `cavaron ${plural(n, "casilla", "casillas")}`,
  suenoHuertos: (n: number) => `pusieron ${plural(n, "bancal", "bancales")}`,
  suenoNacio: (n: number) => (n === 1 ? "nació uno" : `nacieron ${n}`),
  suenoMurio: (n: number) => (n === 1 ? "murió uno, de viejo" : `murieron ${n}, de viejos`),
  suenoHambre: (n: number) => (n === 1 ? "uno murió de hambre" : `${n} murieron de hambre`),
  suenoTexto: (dias: number, partes: string) => `En ${plural(dias, "día", "días")} sin mirarla ${partes}.`,
  suenoPorque: "Lo que hizo dormida sale de lo que de verdad le pasó en su último año despierta, estación por estación.",
  cronicaSueno: (nombre: string, partes: string) => `Mientras nadie miraba, en ${nombre} ${partes}.`,

  /** Filas del Pueblo. */
  aqui: "Aquí estás",
  dormida: (dias: number) => (dias <= 0 ? "Duerme desde hoy" : `Duerme hace ${plural(dias, "día", "días")}`),
  enCaminoFila: (dias: number) => `En camino: llegan en ${plural(dias, "día", "días")}`,
  irAMirar: "Ir a mirar",
  muyPronto: "Se durmió hoy: se puede ir mañana.",
  fundar: "Fundar una aldea",

  // ---------------------------------------------------------------- tramo 2
  noMarcha: "Nadie sabe la Marcha larga: sin ella una expedición no llega entera. Se descubre en el saber, después de la narria.",
  llegoPorqueCamino: (dias: number, que: string) => `La marcha duró ${plural(dias, "día", "días")}. En el camino: ${que}.`,
  expPerdidaTitulo: "La expedición no llegó",
  expPerdida: (lugar: string, que: string) => `Nadie de la expedición llegó a ${lugar}. En el camino: ${que}.`,
  cronicaExpPerdida: (lugar: string) => `La expedición a ${lugar} se perdió en el camino.`,

  /** Causas del apego (lo que dice "¿Por qué?"). */
  cDistancia: (d: number) => `queda a ${plural(d, "día", "días")} de la principal`,
  cTributo: (t: number) => (t === 2 ? "paga mucho tributo" : "paga tributo"),
  cCultura: "sus costumbres se alejan de las de la principal",
  cLengua: "su habla ya suena distinta",
  cDialecto: "habla su propio dialecto",
  cGobernador: (n: string, ambicioso: boolean) => (ambicioso ? `${n}, su gobernador, es ambicioso y piensa distinto` : `${n}, su gobernador, piensa distinto de la principal`),
  cHambre: "pasa hambre y nadie la socorre",
  cRecibe: "recibió envíos hace poco",
  cCuenta: (dio: number, rec: number) => `dio ${dio} y recibió ${rec}`,
  cParientes: (n: number) => `${plural(n, "familia tiene", "familias tienen")} parientes en la principal`,
  cFavor: "le concediste lo que pidió",
  cDesaire: "le negaste lo que pidió",

  tramos: { fiel: "fiel", tibia: "tibia", discola: "díscola", ruptura: "a punto de irse" } as Record<string, string>,
  tramoTitulo: (n: string, tramo: string) => `${n} está ${tramo}`,
  tramoTexto: (n: string, tramo: string, causa: string) =>
    tramo === "discola"
      ? `${n} retiene sus envíos y su tributo${causa ? `: ${causa}` : ""}. Si sigue bajando, hablará de irse.`
      : `${n} vuelve a estar contenta con la principal${causa ? `: ${causa}` : ""}.`,
  cronicaTramo: (n: string, tramo: string) => `${n} pasó a estar ${tramo}.`,
  rupturaTitulo: (n: string) => `${n} habla de irse`,
  ruptura: (n: string, causa: string) => `Hace una estación que ${n} no quiere saber nada de la principal${causa ? ` (${causa})` : ""}. Todavía no se va: si le concedes lo que pide o la socorres, puede volver.`,
  cronicaRuptura: (n: string) => `En ${n} se empezó a hablar de irse del pueblo.`,
  retiene: (n: string) => `${n} retuvo su envío: está díscola.`,
  noPaga: (n: string) => `${n} no pagó el tributo: está díscola.`,

  dialectoTitulo: (n: string) => `En ${n} hablan distinto`,
  dialecto: (n: string, w: string, g: string) => `Tantos años lejos cambiaron el habla: en ${n} ya se dicen ${w}${g ? ` («${g}»)` : ""}. Siguen siendo de los nuestros, pero cuesta un poco más entenderse.`,
  cronicaDialecto: (n: string, w: string) => `En ${n} ya se dicen ${w}.`,

  /** Perillas. */
  encargos: ["Libre", "Granero", "Cantera", "Mina", "Frontera"] as readonly string[],
  encargoAyuda: ["Hacen lo que aprendieron", "Más comida guardada, menos cavar", "Más piedra", "Cavan más", "Guardia: menos riesgo de fieras y caminos"] as readonly string[],
  tributos: ["Nada", "Poco", "Mucho"] as readonly string[],
  encargoNuevo: (n: string, e: string) => `${n} tiene un encargo nuevo: ${e.toLowerCase()}.`,
  tributoNuevo: (n: string, t: string) => `Tributo de ${n}: ${t.toLowerCase()}.`,
  gobNuevo: (g: string, n: string) => `${g} gobierna ahora ${n}.`,
  cronicaGobernador: (g: string, n: string) => `${g} pasó a gobernar ${n}.`,

  /** Envíos y caravanas. */
  carga: (comida: number, piedra: number, gente: number) => {
    const ps: string[] = [];
    if (comida > 0) ps.push(`${comida} 🍄`);
    if (piedra > 0) ps.push(`${piedra} 🪨`);
    if (gente > 0) ps.push(plural(gente, "persona", "personas"));
    return ps.length ? partesFrase(ps) : "nada";
  },
  tipoCaravana: { envio: "El envío", fijo: "El envío de la estación", tributo: "El tributo", mudanza: "La mudanza", socorro: "El socorro" } as Record<string, string>,
  caravanaFila: (tipo: string, de: string, a: string, carga: string, dias: number) => `${tipo} de ${de} a ${a} (${carga}): llega en ${plural(dias, "día", "días")}`,
  caravanaTitulo: (de: string) => `Llegó la caravana de ${de}`,
  caravanaPerdidaTitulo: "Una caravana no llegó",
  caravanaLlega: (tipo: string, de: string, a: string, carga: string) => `${tipo} de ${de} llegó a ${a} con ${carga}.`,
  caravanaVacia: (de: string, a: string, que: string) => `La caravana de ${de} a ${a} no llegó: ${que}.`,
  perdioCarga: (comida: number, piedra: number, causa: string) => `${CAUSA_CAMINO[causa] ?? "algo"} se llevó ${partesFrase([comida ? `${comida} 🍄` : "", piedra ? `${piedra} 🪨` : ""].filter(Boolean))}`,
  murioCamino: (nombre: string, causa: string) => `${nombre} murió por ${CAUSA_CAMINO_DE[causa] ?? "el camino"}`,
  porqueCamino: "Cada día de marcha cruza una celda del mundo: su peligro (fieras, frío, clanes) cuesta carga o gente. Frontera lo baja.",
  porqueLlega: (dias: number) => `La caravana tardó ${plural(dias, "día", "días")}: un día por celda del mundo.`,
  porqueNoticia: "Las noticias de otra ciudad llegan con el mensajero: tarda la mitad de los días de camino.",
  noDestino: "No hay adónde mandarlo.",
  nadaQueMandar: "No hay nada que mandar.",
  noAlcanza: (c: number, p: number) => `No alcanza: sin tocar la reserva se pueden mandar ${c} 🍄 y ${p} 🪨.`,
  envioSale: (carga: string, a: string, dias: number) => `Sale un envío a ${a} con ${carga}; llega en ${plural(dias, "día", "días")}.`,
  fijosTope: (n: number) => `Una ciudad manda a lo sumo ${n} envíos por estación.`,
  fijoNuevo: (de: string, a: string, carga: string) => `Cada estación, ${de} mandará ${carga} a ${a}.`,
  mudanzaPocos: "Quedan muy pocos adultos aquí para que una familia se vaya.",
  mudanzaSale: (quienes: string, a: string, dias: number) => `${quienes} se mudan a ${a}; llegan en ${plural(dias, "día", "días")}.`,
  cronicaMudanza: (quienes: string, a: string) => `${quienes} se mudaron a ${a}.`,

  /** Peticiones (regla 10: la ciudad tibia pide algo concreto). */
  pide: {
    menos_tributo: { corto: "menos tributo", texto: (n: string) => `En ${n} dicen que el tributo los deja sin reserva para el invierno. Piden pagar menos.` },
    comida: { corto: "comida", texto: (n: string, c: number) => `En ${n} pasan hambre y piden que la principal los socorra${c ? ` (${c} 🍄)` : ""}.` },
    devolver: { corto: "algo a cambio", texto: (n: string, c: number) => `En ${n} sienten que dan y no reciben. Piden que la principal les mande algo a cambio${c ? ` (${c} 🍄)` : ""}.` },
    familias: { corto: "familias", texto: (n: string) => `En ${n} se sienten solos tan lejos. Piden que se muden familias de la principal.` },
    gobernador: { corto: "otro gobernador", texto: (n: string) => `En ${n} no quieren a su gobernador. Piden que gobierne alguien más tranquilo.` },
    fiesta: { corto: "una fiesta", texto: (n: string, c: number) => `En ${n} sienten que ya no son del mismo pueblo. Piden una fiesta con la principal${c ? ` (${c} 🍄)` : ""}.` },
  } as Record<string, { corto: string; texto: (n: string, costo: number) => string }>,
  pideTitulo: (n: string, que: string) => `${n} pide ${que}`,
  pidePorque: (apego: number, causa: string) => `Apego ${apego} (tibia: bajo 60).${causa ? ` Le pesa: ${causa}.` : ""} Conceder lo sube; negar lo baja.`,
  conceder: "Conceder",
  negar: "No",
  noSePudo: (n: string) => `No se pudo darle a ${n} lo que pedía.`,
  cronicaConcedido: (n: string, que: string) => `La principal concedió a ${n} ${que}.`,
  cronicaNegado: (n: string, que: string) => `La principal le negó a ${n} ${que}.`,

  /** Sucesos raros de una ciudad dormida (DREV-07). */
  raroTitulo: (n: string) => `Noticias de ${n}`,
  raro: {
    fiera: (n: string, muertos: number, comida: number) => (muertos ? `Una fiera bajó del monte en ${n} y mató a uno de los nuestros.` : `Una fiera entró a la despensa de ${n} y se llevó ${comida} 🍄.`),
    derrumbe: (n: string) => `En ${n} se vino abajo una galería nueva y uno quedó bajo la piedra.`,
    crecida: (n: string, _m: number, comida: number) => `La crecida de primavera inundó la despensa de ${n}: se perdieron ${comida} 🍄.`,
  } as Record<string, (n: string, muertos: number, comida: number) => string>,
  suenoLlegaron: (n: number) => (n === 1 ? "llegó uno de otra ciudad" : `llegaron ${n} de otra ciudad`),
  suenoRaros: (n: number) => (n === 1 ? "pasó algo que contar (está en la crónica)" : `pasaron ${n} cosas que contar (están en la crónica)`),
  suenoSaber: (saber: string, quien: string) => `${quien} dio con ${saber}`,
} as const;

/** Quién o qué causa un percance en el camino (caravanas.ts, CausaCamino). */
const CAUSA_CAMINO: Record<string, string> = { clan: "Un clan belicoso", fieras: "Una fiera", frio: "El frío del paso", sed: "La sed", rio: "El río crecido" };
const CAUSA_CAMINO_DE: Record<string, string> = { clan: "un clan belicoso", fieras: "una fiera", frio: "el frío del paso", sed: "la sed", rio: "el río crecido" };

/** Lista "a, b y c" de partes de una frase. */
export function partesFrase(ps: readonly string[]): string {
  if (ps.length <= 1) return ps[0] ?? "";
  return `${ps.slice(0, -1).join(", ")} y ${ps[ps.length - 1]}`;
}
