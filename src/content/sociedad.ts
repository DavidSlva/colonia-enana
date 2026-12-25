/**
 * Fase 7, tramo 1, "Sociedad": los textos de lo suyo, la Voz, la ronda del agua y los bandos ("Fase 7, tramos: cómo
 * entra la sociedad" en docs/diseno.md). Texto propio. El motor está en src/core/sociedad.
 *
 * Toda frase dice solo lo que la simulación hizo o calculó: cada causa del respaldo sale de un dato del estado y las
 * pruebas la vuelven a sumar (sociedad.test.ts). `{n}` = nombre de pila; los nombres completos van como `N`.
 */
import { aPasado, cabe, sinNombre } from "./voz";

/** Tipos de cosa con dueño. El orden se guarda: agregar al final. */
export const enum CosaTipo {
  Bancal = 0,
  Pozo = 1,
  Nasa = 2,
  /** Pieza con nombre de la elaboración (6g, contrato ObjetosConDueno). */
  Objeto = 3,
}

export const COSA_NOMBRE = ["el bancal", "el pozo", "la nasa", "la pieza"] as const;

/** Por qué una cosa es de alguien. El orden se guarda: agregar al final. */
export const enum Causa {
  Cuida = 0,
  Cavo = 1,
  Tendio = 2,
  Hizo = 3,
  Heredo = 4,
  Pleito = 5,
  /** Tramo 2: la pidió siendo de todos y se le dio. */
  Pidio = 6,
  /** Tramo 2: dijo que el muerto se la prometió y se le dio. */
  Promesa = 7,
}

export const first = (name: string | undefined): string => (name ?? "Alguien").split(" ")[0];

export function causaTexto(c: Causa, fecha: string): string {
  switch (c) {
    case Causa.Cuida:
      return `lo cuida desde ${fecha}`;
    case Causa.Cavo:
      return `lo cavó ${fecha}`;
    case Causa.Tendio:
      return `la tendió ${fecha}`;
    case Causa.Hizo:
      return `la hizo ${fecha}`;
    case Causa.Heredo:
      return `lo heredó ${fecha}`;
    case Causa.Pleito:
      return `lo ganó en un pleito ${fecha}`;
    case Causa.Pidio:
      return `lo pidió ${fecha}, cuando era de todos`;
    case Causa.Promesa:
      return `dice que se lo prometieron; se le dio ${fecha}`;
  }
}

/** Por qué alguien pretende una herencia (en la carta y la crónica). */
export const PRETENSION = {
  pareja: "su pareja",
  hijo: (mujer: boolean) => (mujer ? "su hija mayor" : "su hijo mayor"),
  hermano: (mujer: boolean) => (mujer ? "su hermana" : "su hermano"),
  otraUnion: (mujer: boolean) => (mujer ? "su hija de otra unión" : "su hijo de otra unión"),
  trabaja: "lo trabajaba",
  /** Tramo 2: el falso heredero. La carta no miente: dice que nadie lo oyó. */
  promesa: "dice que se lo prometió",
} as const;

// ------------------------------------------------------------------ la Voz

export const VOZ = {
  titulo: "Quién habla",
  rol: "🗣 Habla por todos",
  nadie: "Nadie habla por todos todavía: el corro aún no elige a quién escuchar.",
  vacante: "Se disputa quién habla: la carta espera.",
  desde: (fecha: string) => `Habla por todos desde ${fecha}.`,
  barra: (n: string) => `${n} habla por todos: es a quien más escuchan.`,
  cronicaPrimera: (N: string, porque: string) => `${N} empezó a hablar por todos: le valió ${aPasado(porque)}.`,
  cronicaSucede: (N: string, muerto: string) => `Tras la muerte de ${muerto}, pasó a hablar ${N}.`,
  cronicaVacante: (N: string) => `Nadie hablaba por todos, hasta que empezó a hacerlo ${N}.`,
  cronicaDisputa: (muerto: string, A: string, B: string, gano: string) => `Tras la muerte de ${muerto}, ${A} y ${B} se disputaron la voz; ganó ${gano}.`,
  cronicaDesafio: (A: string, B: string, gano: string) => `${B} le disputó la voz a ${A}; ganó ${gano}.`,
  porque: { respeto: "el respeto que le tienen", trato: "su buen trato", años: "sus años", valores: "pensar como el clan" } as const,
  cartaTitulo: "¿Quién habla ahora?",
  cartaTexto: (muerto: string, A: string, ca: string, B: string, cb: string, costumbre: string) =>
    `Murió ${muerto}. ${A} (${ca}) y ${B} (${cb}) quieren hablar por todos. Si no eliges, manda la costumbre: ${costumbre}.`,
  cartaCausa: "Los dos tienen gente detrás; nadie pidió esta disputa.",
  opcion: (n: string, causa: string) => `Que hable ${n} (${causa})`.slice(0, 40),
  costumbreSangre: "la sangre",
  costumbreMayor: "el mayor",
  costumbreApoyo: "el que más apoyan",
  causaSangre: (padre: string) => `es hijo de ${padre}`,
  causaRespeto: "la respetan",
  desafioBarra: (B: string, A: string) => `${B} le disputa la voz a ${A}: el respaldo de ${A} está por el suelo.`,
} as const;

/** Causas del respaldo de la Voz: [id, texto]. Los números los pone el motor. */
export const RESPALDO = {
  base: "Lo que pesa la palabra de quien habla",
  aprecian: "Lo aprecian",
  noQuieren: "No lo quieren",
  sinPleito: "Llegó sin pleito",
  conPleito: "Llegó en una disputa",
  hambre: "Hay hambre",
  sed: "Hay sed",
  ronda: "Armó la ronda del agua",
  rondaRota: "La ronda se rompe sin castigo",
  castigo: "Hizo cumplir la ronda",
  bando: (b: string) => `${b} le dan la espalda`,
  piden: "Lo que piden espera tu sí",
  nepotismo: "Favoreció a los suyos en un pleito",
  comeAparte: "Come aparte",
  falloJusto: "Falló un pleito con justicia",
  // Tramo 2
  ritoEspera: "Los creyentes piden un lugar y espera",
  defendio: "Defendió la doctrina",
  persigue: "Persigue a los que rezan distinto",
  tolera: "Deja rezar a cada cual",
  credo: (e: string) => `Los de ${e} no rezan con quien habla`,
} as const;

// ------------------------------------------------------------------ pedidos de la Voz

export const PEDIDO = {
  parteTitulo: "La parte de quien habla",
  parteTexto: (n: string, raciones: number, porque: string) =>
    `${n} pide ${raciones} raciones para su fuego: ${porque}. Sobra comida, pero los que trabajan lo verán comer aparte.`,
  partePorque: { avaro: "lo suyo es suyo", ambicioso: "quiere que se note quién habla", riqueza: "ansía tener" } as const,
  parteOpciones: ["Dársela", "No por ahora"],
  castigoTitulo: "Que pague quien rompió",
  castigoTexto: (n: string, quien: string, victima: string) =>
    `${quien} no esperó su turno del agua y se lo quitó a ${victima}. ${n} pide que pague con un día sin turno.`,
  castigoOpciones: ["Que pague", "Dejarlo"],
  castigoCausa: (porque: string) => `Quien habla ${porque}.`,
  castigoPorque: { ley: "respeta la ley", colera: "es de mecha corta" } as const,
} as const;

// ------------------------------------------------------------------ lo suyo y los pleitos

export const HERENCIA = {
  cronicaHereda: (A: string, cosa: string, N: string) => `${A} heredó ${cosa} de ${N}.`,
  cronicaTodos: (cosa: string, N: string) => `Nadie heredó ${cosa} de ${N}: ahora es de todos.`,
  cronicaPleito: (A: string, B: string, cosa: string, N: string, gano: string) => `${A} y ${B} pleitearon por ${cosa} de ${N}: se le dio a ${gano}.`,
  cartaTitulo: (cosa: string) => cabe(32, `Pleito por ${cosa}`, `Pleito por ${sinNombre(cosa)}`, "Un pleito por una herencia"),
  cartaTexto: (N: string, cosa: string, A: string, ca: string, B: string, cb: string, voz: string | null) =>
    `Murió ${N} y ${cosa} queda sin dueño. ${A} lo pide (${ca}); ${B} también (${cb}). ` + (voz ? `Si no eliges, decide ${voz}.` : "Si no eliges, se lo queda el de sangre."),
  cartaCausa: "Dos tienen causa sobre lo mismo: nadie lo armó.",
  opcion: (n: string, causa: string) => `Para ${n} (${causa})`.slice(0, 40),
  opcionVoz: (voz: string) => `Que decida ${voz}`.slice(0, 40),
  todos: "de todos",
} as const;

export const ANIMO = {
  perdioPleito: "Perdió un pleito",
  sinTurno: "Le quitaron su turno del agua",
  peleaAgua: "Se peleó por el agua",
  castigado: "Lo castigaron por la ronda",
  sinParte: "Le negaron su parte",
  conParte: "Le dieron su parte",
  sueloVoz: "Habla por todos y duerme en el suelo",
  perdioVoz: "Perdió la voz",
  // Tramo 2
  reza: "Tiene dónde rezar",
  rezaTemplo: "Reza en el templo",
  ritoNadie: "Piden un lugar para el rito y nadie lo da",
  ritoQuitado: "Quitaron el lugar del rito",
  libres: (e: string) => `Puede rezarle a ${e}`.slice(0, 40),
  exigieron: "Le exigieron volver a la doctrina",
  extrana: (que: string) => `Extraña ${que}`.slice(0, 40),
  envidia: (o: string) => `Duerme peor que ${o}`.slice(0, 40),
  codicia: "Quiere un lugar mejor",
  austero: "Le basta un jergón",
  mentiroso: "Lo llamaron mentiroso",
  negado: (cosa: string) => `Le negaron ${cosa}`.slice(0, 40),
  dado: (cosa: string) => `Le dieron ${cosa}`.slice(0, 40),
  reconciliado: "El consejo lo reconcilió",
} as const;

export const AGRAVIO = {
  pleito: (cosa: string) => `perdió el pleito por ${cosa}`,
  turno: "le quitó su turno del agua",
  voz: "le ganó la voz",
  castigo: "lo hizo castigar",
  falso: (cosa: string) => `se quedó con ${cosa} con una promesa que nadie oyó`,
  exige: "le exigió volver a la doctrina",
  todos: (cosa: string) => `se quedó con ${cosa}, que era de todos`,
  texto: (o: string, motivo: string) => `Le guarda rencor a ${o}: ${motivo}.`,
} as const;

// ------------------------------------------------------------------ la ronda del agua

export const RONDA = {
  barra: (quien: string) => `${quien} armó la ronda del agua: tres turnos, uno por día.`,
  barraSinVoz: "Los mayores armaron la ronda del agua: tres turnos, uno por día.",
  cronicaPrimera: (quien: string) => `El agua apretó y ${quien} armó la primera ronda del agua.`,
  cronica: "El agua apretó y se armó la ronda del agua.",
  rompe: (n: string, v: string) => `${n} no esperó su turno del agua y le quitó el suyo a ${v}.`,
  pelea: (a: string, b: string) => `${a} y ${b} se pelearon en la orilla: el agua no alcanza y no hay turnos.`,
  levanta: "Volvió el agua: se levantó la ronda.",
  panelActiva: (dias: number, turno: string) => `💧 Hay ronda del agua desde hace ${dias} ${dias === 1 ? "día" : "días"}: hoy es el turno de ${turno}.`,
  panelNo: "💧 El agua no aprieta: no hace falta ronda.",
  panelAprieta: "💧 El agua aprieta y todavía no hay ronda: hay peleas en la orilla.",
} as const;

// ------------------------------------------------------------------ bandos

/** Nombre del bando de un valor (índice de VALUES en people/data) según su signo. */
export const BANDO_VALOR: readonly [string, string][] = [
  ["Los del fuego viejo", "Los de la piedra nueva"], // tradición
  ["Los de manos duras", "Los del descanso"], // trabajo
  ["Los de la palabra dada", "Los sin cerco"], // ley
  ["Los del mismo fuego", "Los de camino propio"], // familia
  ["Los que preguntan", "Los que no leen huellas"], // saber
  ["Los de la roca que oye", "Los que no rezan"], // fe
  ["Los del puño cerrado", "Los de mano abierta"], // riqueza
  ["Los del buen filo", "Los de lo justo"], // artesanía
  ["Los de lo que crece", "Los de la roca pelada"], // naturaleza
  ["Los del agua mansa", "Los del hacha alzada"], // paz
];

/** Por qué existe el bando de un valor: lo que comparten (VALUES[v].pos/neg en minúscula) y lo que tienen contra la Voz. */
export const BANDO = {
  deNombre: (n: string) => `Los de ${n}`,
  porqueValor: (comparten: string, contra: "agravio" | "alreves") =>
    `Todos: «${comparten}»; ${contra === "alreves" ? "quien habla piensa al revés" : "tienen algo contra quien habla"}`,
  porqueSucesion: (n: string, voz: string) => `Querían que hablara ${n}, no ${voz}`,
  cronicaNace: (b: string, nombres: string) => `Nacen ${b}: ${nombres}.`,
  cronicaFin: (b: string) => `Se deshicieron ${b}.`,
  miembro: (b: string) => `Es de ${b}`,
} as const;

// ------------------------------------------------------------------ tramo 2: la fe

/** Lo que la doctrina de cada esfera (índice de ESFERAS en content/types) permite, castiga y promete, y el valor que
 *  pide (índice de VALUES). Lo que MANDA sale del mito (la costumbre). Solo creencia: lo prometido se dice "Dicen que". */
export const DOCTRINA: readonly { permite: string; castiga: string; promete: string; valor: number }[] = [
  { permite: "partir la roca por su veta", castiga: "romper una pared sin pedir permiso", promete: "la roca no cae sobre quien la respeta", valor: 0 }, // piedra · tradición
  { permite: "comer junto al fuego de noche", castiga: "dejar morir una brasa", promete: "el fuego no abandona a quien lo cuida", valor: 3 }, // fuego · familia
  { permite: "llorar a los muertos tres días", castiga: "enterrar sin despedida", promete: "los muertos velan a los suyos", valor: 0 }, // muerte · tradición
  { permite: "bajar a lo hondo con un compañero", castiga: "cavar solo en lo hondo", promete: "lo hondo guarda lo que nadie vio", valor: 4 }, // profundidad · saber
  { permite: "beber de cualquier agua viva", castiga: "ensuciar el agua", promete: "el agua vuelve a quien la comparte", valor: 8 }, // agua · naturaleza
  { permite: "comer de lo que crece en la oscuridad", castiga: "arrancar un huerto entero", promete: "la tierra devuelve lo que se le da", valor: 1 }, // hongos · trabajo
  { permite: "dormir sin luz", castiga: "silbar en la oscuridad", promete: "la oscuridad esconde a quien la respeta", valor: 2 }, // oscuridad · ley
  { permite: "salir bajo el cielo abierto", castiga: "señalar el rayo", promete: "el cielo avisa antes de la tormenta", valor: 8 }, // cielo · naturaleza
  { permite: "cavar de día", castiga: "saltar en las galerías", promete: "la montaña no tiembla con quien la cuida", valor: 1 }, // montaña · trabajo
  { permite: "contar los sueños", castiga: "despertar a quien habla dormido", promete: "los sueños dicen lo que viene", valor: 5 }, // sueño · fe
  // MD7: las esferas de las eras (un espíritu nuevo puede llegar a ser el de un credo).
  { permite: "fundir de noche si el horno lo pide", castiga: "colar en un molde mojado", promete: "el metal sale limpio para quien cuida el horno", valor: 7 }, // fragua · artesanía
  { permite: "jurar ante la piedra", castiga: "romper una promesa", promete: "la palabra dada sostiene a quien la cumple", valor: 2 }, // juramento · ley
  { permite: "guardar el secreto del oficio", castiga: "vender el secreto del gremio", promete: "la mano del maestro no tiembla", valor: 7 }, // oficio · artesanía
  { permite: "leer lo que otros escribieron", castiga: "dejar que se pierda lo escrito", promete: "lo escrito no se olvida", valor: 4 }, // letra · saber
];

export const FE = {
  titulo: "La fe",
  sinDoctrina: "Todavía no hay doctrina: hacen falta tres que crean y un relato que contar.",
  nadieSigue: "Nadie la sigue ya.",
  doctrina: (e: string) => `La doctrina de ${e}`,
  palabra: (e: string) => `La palabra de ${e}`,
  nace: (fuente: string) => `Nació de «${fuente}».`,
  manda: (m: string) => `Manda: ${m}.`,
  permite: (m: string) => `Permite ${m}.`,
  castiga: (m: string) => `Castiga ${m}.`,
  promete: (m: string) => `Dicen que ${m}.`,
  creyentes: (n: number, lejos: number) => `${n} ${n === 1 ? "cree" : "creen"}${lejos ? `; ${lejos} ${lejos === 1 ? "se aleja" : "se alejan"}` : ""}.`,
  suProfeta: "su profeta",
  cronicaNace: (fuente: string, e: string, manda: string) => `De «${fuente}» nació la doctrina de ${e}: ${manda}.`,
  barraNace: (e: string) => `Los creyentes ya tienen doctrina: la de ${e}.`,
  cree: (e: string) => `🕯 Cree en ${e}`,
  sigue: (e: string) => `🕯 Sigue la palabra de ${e}`,
  seAleja: (causa: string) => `Se aleja de la doctrina: ${causa}`,
  /** Causas de la lejanía (renglones). */
  lejos: {
    otro: (e: string) => `venera a ${e}`,
    tantos: (e: string) => `los de ${e} ya son tantos como los de la doctrina`,
    ferviente: "es ferviente",
    valores: "sus valores chocan con la doctrina",
    noResponde: (e: string) => `${e} no responde`,
    exigieron: "le exigieron volver",
    vozSuya: "quien habla reza con él",
    rito: "tiene dónde rezar",
    /** Tramo 3: la ley del rito. */
    ley: "la ley lo lleva al rito",
  },
} as const;

export const CISMA = {
  cartaTitulo: "Se apartan de la doctrina",
  cartaTexto: (p: string, n: number, e: string, e0: string, causa: string) =>
    `${p} y ${n - 1} más ya no rezan como manda la doctrina de ${e0}: siguen la palabra de ${e}. Causa: ${causa}. Si no eliges, decide quien habla.`,
  cartaCausa: "Se alejaron solos: nadie lo armó.",
  opciones: ["Que cada cual rece a quien quiera", "Que vuelvan a la doctrina"] as const,
  cronica: (p: string, e0: string, e: string, causa: string) => `${p} y los suyos se apartaron de la doctrina de ${e0} por la palabra de ${e}. Pesó que ${aPasado(causa)}.`,
  barra: (p: string, e: string) => `${p} y los suyos se apartan: siguen la palabra de ${e}.`,
  vuelven: (e: string) => `Los de la palabra de ${e} volvieron a la doctrina.`,
  bando: (e: string) => `Los de ${e}`,
  porqueBando: (e: string, e0: string) => `Siguen la palabra de ${e}; la doctrina es la de ${e0}`,
} as const;

export const RITO = {
  deseo: (n: number, e: string) => `${n} creyentes de ${e} piden un lugar para el rito: toca una casilla libre y elige «Aquí el rito».`,
  boton: "⛩ Aquí el rito",
  quitar: "Quitar el rito",
  titulo: (templo: boolean, e: string) => `${templo ? "El templo" : "El lugar del rito"} de ${e}`.slice(0, 32),
  texto: (n: number, manda: string) => `${n} ${n === 1 ? "creyente reza" : "creyentes rezan"} aquí. Manda: ${manda}.`,
  cronica: (e: string, templo: boolean) => `Los creyentes de ${e} alzaron su ${templo ? "templo" : "lugar del rito"}.`,
  barra: (e: string) => `Los creyentes de ${e} alzan su lugar del rito.`,
  quitado: (e: string) => `Se quitó el lugar del rito de ${e}.`,
  perdido: (e: string) => `El lugar del rito de ${e} quedó tapado: ya no rezan ahí.`,
  tarjetaDeseo: (e: string) => `Los creyentes de ${e} piden un lugar para el rito. Aquí se puede.`,
} as const;

export const CONSEJO = {
  panel: (nombres: string) => `El consejo: ${nombres} (los mayores, en el círculo).`,
  opcion: "Que decida el consejo",
  propone: (n: string) => `El consejo propone: para ${n}.`,
  peleaTitulo: "Pelea en la orilla",
  peleaTexto: (a: string, b: string) => `${a} y ${b} se pelearon por el agua. El consejo de los mayores puede reconciliarlos.`,
  peleaOpciones: ["Que el consejo los reconcilie", "Que se arreglen solos"] as const,
  peleaCausa: "El agua no alcanza y no hay turnos.",
  cronica: (a: string, b: string) => `El consejo de los mayores reconcilió a ${a} y ${b}.`,
} as const;

/** Lo que se extraña de cada era al dejarla (índice de era: 0 Piedra Viva, 1 Asentamiento…). */
export const ANTES: readonly (readonly string[])[] = [
  ["la carne a la brasa", "dormir todos junto al fuego", "cazar lejos, sin huertos"],
  ["el corro de los mayores", "la muela de mano", "las vasijas de barro"],
  ["la palabra dicha", "el fuego de cada casa", "el camino a pie"],
];

export const BANDO_ANTES = {
  nombre: "Los de antes",
  porque: (que: string) => `Extrañan ${que}; quien habla no respeta lo viejo`,
} as const;

export const RANGO = {
  barra: (n: string) => `${n} elige primero en el reparto: habla por todos.`,
} as const;

export const FALSO = {
  causa: (N: string) => `dice que ${N} se lo prometió; nadie lo oyó`,
  cartaTexto: (N: string, cosa: string, A: string | null, ca: string, F: string, voz: string | null) =>
    `Murió ${N}. ${A ? `${A} pide ${cosa} (${ca}). ` : `Nadie hereda ${cosa}. `}${F} dice que ${N} se lo prometió; nadie lo oyó. ` +
    (voz ? `Si no eliges, decide ${voz}.` : A ? "Si no eliges, queda para la sangre." : "Si no eliges, queda de todos."),
  opcionTodos: "Que sea de todos",
  // Hasta 100 letras, como toda línea de la crónica, pero sin cortar el nombre de una pieza a la mitad de sus comillas
  // («Luniglishu» («la Pi…): si no cabe, primero sin lo que quiere decir el nombre y después sin el nombre.
  cronica: (F: string, N: string, cosa: string, G: string) => {
    const f = (c: string) => `${F} dijo que ${N} le prometió ${c}: se le dio a ${G}.`;
    let t = f(cosa);
    if (t.length > 100) t = f(cosa.replace(/\s*\(«[^»]*»\)/g, ""));
    if (t.length > 100) t = f(cosa.replace(/\s*\(«[^»]*»\)/g, "").replace(/\s*«[^»]*»/g, ""));
    return t; // sin cortar: una línea larga se lee; una cortada, no (Una sola voz)
  },
} as const;

export const PIDE = {
  titulo: (n: string, cosa: string) => cabe(32, `${n} pide ${cosa}`, `${n} pide ${sinNombre(cosa)}`, `${n} pide algo de todos`),
  texto: (n: string, cosa: string, porque: string, voz: string | null) =>
    `${n} pide ${cosa}, que es de todos: ${porque}. ` + (voz ? `Si no eliges, decide ${voz}.` : "Si no eliges, sigue de todos."),
  porque: { avaro: "lo suyo es suyo", ambicioso: "quiere más", riqueza: "ansía tener" } as const,
  opciones: ["Que sea suyo", "Que siga de todos"] as const,
  cronicaSi: (N: string, cosa: string) => `${N} pidió ${cosa}, que era de todos: se le dio.`,
  cronicaNo: (N: string, cosa: string) => `${N} pidió ${cosa}, que era de todos: se le negó.`,
} as const;

/** La tarjeta de las marcas de la sociedad en el mapa (S8, S9). */
export const MARCA = {
  habla: "La piedra del habla",
  hablaTexto: (voz: string, r: number) => `Aquí habla ${voz}. Respaldo: ${r} %.`,
  hablaVacia: "Aquí hablaba quien habla por todos; ahora se disputa la voz.",
  disputa: "Se pleitea por esto",
  disputaTexto: (cosa: string, a: string, b: string) => `Se pleitea por ${cosa}: ${a} y ${b}. La carta espera.`,
  turno: "Ronda del agua",
  turnoTexto: (t: string) => `Hoy es el turno de ${t}. Mañana, el siguiente.`,
} as const;
