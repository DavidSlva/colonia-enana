/**
 * Sequías con historia, parte 1: "Años secos de verdad" (diseño aprobado por David el 2026-12-26; decisión "Sequías,
 * parte 1" en docs/decisiones.md). Textos propios de la carta, la barra, los bancales y la crónica. Nunca dicen cuánto
 * va a durar la sequía; lo narrado va sin cifras del sistema (content/voz.ts).
 */
import { enLetras } from "./voz";

const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

/** Para cuánto alcanza la comida, como lo dice una carta ("6 días", "más de 120 días"). */
export const duraTexto = (n: number, mas: boolean) => `${mas ? "más de " : ""}${dias(n)}`;

/** Lo que dicen los bancales y el almacén del lugar mientras dura (huertos.ts). */
export const HUERTOS_SEQUIA = {
  /** Tras "les falta agua: ". `hay`: "hay" o "había". */
  bancal: (hay: string) => `${hay} sequía y no llueve (junto a un río o un acuífero, algo más)`,
  lugar: "Con la sequía casi no crecen, ni regándolos; junto a un río o un acuífero, algo más.",
  porque: "Hay sequía: no llueve y casi no crece aunque lo rieguen (junto a un río o un acuífero, algo más).",
};

/** La carta de cada primavera seca: que no llovió y para cuántos días hay comida (nunca cuánto falta). */
export const CARTA_SEQUIA = {
  titulo: (otraVez: boolean) => (otraVez ? "Otro año sin lluvia" : "No llovió"),
  texto: (o: { otraVez: boolean; comida: number; bocas: number; dura: number; mas: boolean; rio: boolean; seco: boolean }) =>
    `${o.otraVez ? "Otra primavera llegó sin lluvia" : "La primavera llegó sin lluvia"}: las charcas bajan, la ladera da poco y los huertos casi no crecen, ni regándolos` +
    `${o.rio ? "; junto al río o al acuífero crecen algo más" : ""}${o.seco ? ". Aquí, donde ya llovía poco, se nota más" : ""}. ` +
    `Hoy hay ${o.comida} de comida para ${o.bocas} enanos: al ritmo de ahora alcanza para ${o.mas ? "más de " : ""}${dias(o.dura)}. ` +
    `Qué hacer: guardar lo que se pueda, pescar, cazar y cocinar, y plantar junto al agua que no se acaba${o.rio ? " (el río o el acuífero)" : ", si se la encuentra"}.`,
  causa: (region: string, dura: number, mas: boolean, bocas: number) =>
    `No llovió${region ? ` en ${region}` : ""} esta primavera. Comida para ${mas ? "más de " : ""}${dias(dura)} con ${bocas} enanos.`,
  barra: (dura: number, mas: boolean) => `No llovió: la comida guardada alcanza para ${mas ? "más de " : ""}${dias(dura)}.`,
};

/** La lluvia que la termina (carta buena y barra). */
export const LLUVIA = {
  titulo: "Llovió",
  texto: "Por fin llovió. Las charcas vuelven a juntar agua y los huertos vuelven a crecer.",
  causa: "Terminó la sequía.",
  barra: "Llueve: terminó la sequía.",
};

/** La crónica: un solo hilo por sequía (cronica/hilos.ts, clave "sequia:<tick de inicio>"). */
export const CRONICA_SEQUIA = {
  empieza: [
    "La primavera llegó sin lluvia. Las charcas empezaron a bajar y los huertos se quedaron quietos.",
    "Ese año no llovió: la tierra se agrietó y los bancales dejaron de crecer.",
    "Las nubes pasaron de largo toda la primavera. Empezó la sequía.",
  ],
  sigue: ["Pasó otro año y la lluvia siguió sin venir.", "Volvió la primavera, pero no la lluvia."],
  /** `anios`: años que duró (0: menos de una estación de cada cuatro, una sequía corta). */
  fin: (anios: number) =>
    anios <= 0
      ? "Después de una temporada sin lluvia, por fin llovió y las charcas volvieron a juntar agua."
      : anios <= 1
      ? "Después de un año entero seco, por fin llovió y las charcas volvieron a juntar agua."
      : `Después de ${enLetras(anios)} años sin lluvia, por fin llovió. Las charcas volvieron a juntar agua y los huertos, a crecer.`,
};

/** Cómo termina el hilo si la sequía sigue cuando termina el capítulo (cronica/texto.ts). */
export const H_SEQUIA_SIGUE = ["La lluvia seguía sin venir.", "La tierra seguía seca."] as const;

// ------------------------------------------------------------------------------------------------------------------
// Sequías, parte 2: "Apretarse y después irse" (decisión "Sequías, parte 2" en docs/decisiones.md). Primero comen menos,
// si sigue algunos se van con un clan amigo y con la lluvia algunos vuelven. Lo narrado va sin cifras (content/voz.ts).

/** "A", "A y B", "A, B y C". */
export function listaNombres(n: readonly string[]): string {
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

/** Un grupo que se va o vuelve: cómo se nombra y si el verbo va en plural. */
export interface Grupo {
  q: string;
  pl: boolean;
}

/** Los nombres de un grupo: hasta tres; con niños, "y sus hijos"; si son más, "y los suyos". */
export function nombresGrupo(adultos: readonly string[], ninos: number): Grupo {
  if (adultos.length === 0) return { q: ninos === 1 ? "un niño" : "unos niños", pl: ninos !== 1 };
  if (adultos.length > 3) return { q: `${adultos.slice(0, 2).join(", ")} y los suyos`, pl: true };
  if (ninos > 0) return { q: `${listaNombres(adultos)} y ${adultos.length === 1 ? "sus hijos" : "los hijos"}`, pl: true };
  return { q: listaNombres(adultos), pl: adultos.length > 1 };
}

const v = (g: Grupo, uno: string, varios: string) => (g.pl ? varios : uno);

/** La carta de la media ración (reusa el título de "Poco para tantos", events-era1.ts). */
export const RACION = {
  titulo: "Poco para tantos",
  texto: (dura: string) =>
    `No llueve y los huertos casi no dan: al ritmo de ahora, la comida guardada alcanza para ${dura}. Alrededor del fuego todos miran la olla, ` +
    "y alguien propone servir media ración hasta que vuelva a llover.",
  opciones: ["Media ración hasta que llueva", "Comer como siempre"],
  causa: (dura: string) => `No llueve: comiendo como siempre, la comida guardada alcanza para ${dura}.`,
  si: "Media ración para todos hasta que llueva: la comida dura más, pero nadie se levanta satisfecho.",
  no: "Se come como siempre: la olla se vacía más rápido.",
  animo: "Media ración hasta que llueva",
  cronica: [
    "Empezaron a servir media ración: la olla tenía que durar hasta la lluvia.",
    "Nadie se llenaba ya: se repartía media ración y se guardaba el resto para los días secos.",
  ],
  cronicaNo: "Hubo quien pidió servir menos, pero se siguió comiendo como siempre.",
};

/** La gente que se va con un clan amigo, la que se queda si se lo piden y la que vuelve con la lluvia. */
export const IRSE = {
  titulo: (g: Grupo) => `${cap(g.q)} ${v(g, "quiere", "quieren")} irse`,
  texto: (g: Grupo, clan: string, dura: string, manana: boolean) =>
    `${cap(g.q)} no ${v(g, "quiere", "quieren")} esperar a que se vacíe la olla: ${v(g, "piensa", "piensan")} irse con ${clan}, donde todavía hay comida, ` +
    `${manana ? "mañana mismo" : "en un par de días"}. Si se ${v(g, "le", "les")} pide que se ${v(g, "quede", "queden")}, ${v(g, "se quedará", "se quedarán")}, ` +
    `pero ${v(g, "seguirá", "seguirán")} comiendo de lo guardado (alcanza para ${dura}).`,
  opciones: ["Dejarlos ir", "Pedirles que se queden"],
  causa: (dura: string) => `No llueve y la comida alcanza para ${dura}. Antes de que falte del todo, algunos se van con quien todavía tiene.`,
  seVanTitulo: (clan: string) => `Se fueron con ${clan}`,
  seVan: (g: Grupo, clan: string) => `${cap(g.q)} se ${v(g, "fue", "fueron")} con ${clan} a esperar la lluvia. Quedan menos bocas para lo guardado.`,
  seVanCausa: "No llovía y la comida no alcanzaba: se fueron con un clan que todavía tenía.",
  ultimos: (g: Grupo, clan: string) => `${cap(g.q)} ya no ${v(g, "aguantaba", "aguantaban")} el hambre: se ${v(g, "fue", "fueron")} con ${clan} antes de que fuera tarde.`,
  ultimosCausa: "La olla estaba vacía y llevaban días sin comer: se fueron antes de morir de hambre.",
  todosTitulo: "Se fueron todos",
  todos: (clan: string) => `Los últimos se fueron con ${clan}. La colonia quedó vacía, esperando una lluvia que nadie vio llegar.`,
  quedan: (g: Grupo) => `${cap(g.q)} se ${v(g, "queda", "quedan")}: ${v(g, "esperará", "esperarán")} la lluvia con todos.`,
  animoQuedan: "Se quedó aunque quería irse",
  barra: (g: Grupo, clan: string) => `${cap(g.q)} se ${v(g, "fue", "fueron")} con ${clan}: no llueve y la comida no alcanza.`,
  cronica: [
    (g: Grupo, clan: string) => `${cap(g.q)} se ${v(g, "fue", "fueron")} con ${clan} a esperar la lluvia.`,
    (g: Grupo, clan: string) => `Con la olla casi vacía, ${g.q} ${v(g, "tomó", "tomaron")} el camino de ${clan}.`,
  ],
  cronicaUltimos: (g: Grupo, clan: string) => `Con la olla vacía, ${g.q} se ${v(g, "fue", "fueron")} con ${clan} antes de morir de hambre.`,
  cronicaTodos: (clan: string) => `Los últimos se fueron con ${clan} y la colonia quedó vacía.`,
  cronicaQuedan: (g: Grupo) => `${cap(g.q)} ${v(g, "quiso", "quisieron")} irse, pero se ${v(g, "quedó", "quedaron")} cuando se lo pidieron.`,
  aOtroLado: "otro clan",
};

export const VOLVER = {
  titulo: (g: Grupo) => `${v(g, "Volvió", "Volvieron")} ${g.q}`,
  texto: (g: Grupo, clan: string) =>
    `${cap(g.q)} ${v(g, "volvió", "volvieron")} de ${clan}: allá ${v(g, "supo", "supieron")} que había llovido. ${v(g, "Llega", "Llegan")} con hambre y con ganas de quedarse.`,
  causa: "Llovió: algunos de los que se fueron con la sequía vuelven a casa.",
  barra: (g: Grupo) => `${v(g, "Volvió", "Volvieron")} ${g.q}: ${v(g, "supo", "supieron")} que había llovido.`,
  animo: "Volvió a casa después de la sequía",
  cronica: (g: Grupo, clan: string) => `Con la lluvia ${v(g, "volvió", "volvieron")} ${g.q}, que ${v(g, "había", "habían")} esperado con ${clan}.`,
  cronicaNo: (g: Grupo, clan: string) => `${cap(g.q)} no ${v(g, "volvió", "volvieron")}: se ${v(g, "quedó", "quedaron")} con ${clan}.`,
};

// ------------------------------------------------------------------------------------------------------------------
// Sequías, parte 3: "La región también se seca" (decisión "Sequías, parte 3" en docs/decisiones.md). A los clanes de
// cerca también se les secan los campos: piden comida, la cambian cara y su gente llega a pedir refugio. Lo que la
// colonia hace queda como confianza o agravio. Lo narrado va sin cifras (content/voz.ts).

export const VECINOS = {
  /** La causa del hecho de fuera (la hambruna del clan), dicha como verdad. */
  causa: (region: string) => `la sequía: no llovió${region ? ` en ${region}` : ""} y se les secaron los campos`,
  /** Lo que cuenta el mensajero que pide comida. */
  pedido: "no llueve y se les secaron los campos; los viejos y los niños ya comen una vez al día",
  /** De qué huyen los refugiados (con su "de"). */
  huyen: "de la sequía, que les secó los campos",
  ayudaTitulo: (clan: string) => `Los ${clan} piden comida`,
  ayudaTexto: (clan: string, comida: number, queda: number) =>
    `Un mensajero de los ${clan} sube flaco y polvoriento: a ellos tampoco les llovió y se les secaron los campos. ` +
    `Piden ${comida} 🍄 para pasar la estación. Si se manda, quedan ${queda} en el almacén. Lo que decidamos lo van a recordar.`,
  ayudaCausa: (rel: string) => `La sequía también es de ellos. La relación es «${rel}»: dar se recuerda como confianza, negar como agravio.`,
  refugioTitulo: (clan: string) => `Llegan de los ${clan}`,
  refugioTexto: (n: number, clan: string) =>
    `${n === 1 ? "Llega una persona" : `Llegan ${n}`} de los ${clan}: la sequía les secó los campos y vienen adonde todavía hay comida. ` +
    "Piden quedarse; cada boca come de lo guardado. Lo que decidamos lo van a recordar.",
  refugioCausa: "No llovió tampoco en su tierra: la gente va adonde todavía hay comida.",
  /** La barra al decidir (la carta ya dijo los números). */
  dado: (clan: string) => `Mandamos comida a los ${clan}: no lo van a olvidar.`,
  negado: (clan: string) => `Los ${clan} se fueron sin comida. Tampoco eso lo van a olvidar.`,
  recibidos: (clan: string) => `Los de los ${clan} se quedan con nosotros.`,
  rechazados: (clan: string) => `Los de los ${clan} siguieron camino, con hambre y sin techo.`,
  /** El agravio de negar comida (comercio, tras "Los agravios"). */
  agravio: "les negamos comida cuando pasaban hambre",
  /** Cláusula del trato: la comida en tiempo de sequía (lo que nos traen y lo que les damos). */
  clausulaTraen: (clan: string) => `A los ${clan} también les secó la sequía: la comida la dan cara`,
  clausulaDamos: (clan: string) => `Los ${clan} pasan hambre por la sequía: nuestra comida les vale más`,
  /** La crónica, en el hilo de la sequía. */
  cronicaSeca: [
    (clan: string) => `A los ${clan} también se les secaron los campos.`,
    (clan: string) => `La sequía llegó hasta los ${clan}: se les quemó la cosecha en el campo.`,
    (clan: string) => `Contaron que los ${clan} tampoco habían cosechado.`,
  ],
  cronicaDar: (clan: string) => `Los ${clan} pidieron comida en plena sequía y se la mandamos.`,
  cronicaNegar: (clan: string) => `Los ${clan} pidieron comida en plena sequía y se fueron con las manos vacías.`,
  cronicaRecibir: (clan: string, varios: boolean) => `Recibimos a ${varios ? "unos" : "uno"} de los ${clan}, que ${varios ? "huían" : "huía"} de la sequía.`,
  cronicaRechazar: (clan: string, varios: boolean) => `${varios ? "Unos" : "Uno"} de los ${clan} ${varios ? "pidieron" : "pidió"} refugio de la sequía y no ${varios ? "los" : "lo"} recibimos.`,
};

/**
 * Sequías, parte 4: "El vecino con hambre" (src/core/sequia/vecinos.ts y la hueste del mundo exterior). Un clan al que
 * la sequía le secó los campos y que además nos guarda rencor (negarle comida cuenta) viene a llevarse la despensa.
 */
export const ASALTO = {
  /** La causa de la hueste (el hecho de fuera y el "¿Por qué?"), dicha como verdad. */
  causaNegada: "pasan hambre y les negamos comida",
  causaRencor: "pasan hambre y nos guardan rencor",
  causaBelicosos: "pasan hambre y su gente vive de pelear",
  /** La carta del aviso (32 letras como mucho). */
  avisoTitulo: (negada: boolean) => (negada ? "Pasan hambre; les negamos comida" : "Vienen por nuestra comida"),
  avisoTexto: (clan: string, n: number, dias: number, comida: number) =>
    `Los ${clan} no tienen qué comer desde que se les secaron los campos. Unos ${n} vienen hacia aquí; llegarían en unos ${dias} días ` +
    `a llevarse ${comida} 🍄 de la despensa. Se les puede mandar comida al camino o esperarlos.`,
  avisoCausa: (causa: string, portador: string) => `${cap(causa)}. Lo trajeron ${portador}.`,
  regalo: (comida: number) => `Mandarles ${comida} 🍄 al camino`,
  regaloHecho: (clan: string) => `Les mandamos comida al camino y los ${clan} se volvieron a su tierra.`,
  regaloNoAlcanza: (clan: string) => `No había comida para mandarles: los ${clan} siguen su marcha.`,
  llegaTitulo: "Vienen por la despensa",
  llegaTexto: (clan: string, n: number, comida: number) =>
    `Unos ${n} de los ${clan}, flacos y con las armas en la mano, acampan junto a la colonia. Piden ${comida} 🍄. Si no se les da, vendrán a buscarla.`,
  llegaCausa: (causa: string) => `${cap(causa)}.`,
  dar: (comida: number) => `Darles ${comida} 🍄`,
  dado: (clan: string, comida: number) => `Les dimos ${comida} 🍄 a los ${clan} y levantaron el campo.`,
  saqueo: (clan: string, comida: number) => `Los ${clan} se llevaron por la fuerza ${comida} 🍄 de la despensa.`,
  /** Lo que pide el enviado de una guerra que encendió el hambre. */
  pideEnviado: (comida: number) => `${comida} 🍄 de nuestra despensa`,
  /** Las partes de las ganas de guerra (el "¿Por qué?") y lo que las bajaría. */
  parteNegada: "Pasan hambre y les negamos comida",
  parteHambre: "Pasan hambre y saben que tenemos comida",
  bajaria: "Lo bajaría mandarles comida mientras dure su hambre.",
  /** La crónica, en el hilo de la sequía: en pasado y sin cifras. */
  cronicaViene: (clan: string, negada: boolean) =>
    negada ? `Los ${clan}, con hambre y sin la comida que les negamos, salieron a buscarla a nuestra despensa.` : `Los ${clan}, con hambre, salieron a buscar nuestra comida.`,
  cronicaRegalo: (clan: string) => `Les mandamos comida al camino a los ${clan} y se volvieron.`,
  cronicaDado: (clan: string) => `Los ${clan} acamparon a la puerta y les dimos de la despensa.`,
  cronicaSaqueo: (clan: string) => `Los ${clan} se llevaron por la fuerza comida de la despensa.`,
  cronicaCerrado: (clan: string) => `Los ${clan} vinieron por la despensa y no se la abrimos.`,
  /** El rencor que deja en la colonia (8c: lo que se llevaron). */
  rencorSaqueo: (anio: number) => `se llevaron nuestra comida en el año ${anio}`,
  cronicaDeshecha: (clan: string) => `Los ${clan} venían por la despensa, pero el hambre los deshizo en el camino.`,
  cronicaGuerra: (clan: string) => `El hambre de los ${clan} encendió el pleito que nos tenían.`,
};

/**
 * Sequías, parte 5: hambre y enfermedad. Una línea en el hilo de la sequía, la primera vez que el hambre abre la puerta
 * a un mal (en pasado y sin cifras). {n} quien enfermó, {mal} el mal con su artículo ("la tos"), {clan} de dónde venían.
 */
export const ENFERMOS = {
  cronica: [
    (n: string, mal: string) => `Con el hambre llegaron los males: ${n}, que llevaba días comiendo poco, cayó con ${mal}.`,
    (n: string, mal: string) => `La sequía no mató solo de hambre: ${n}, flaco de tantos días a media ración, enfermó de ${mal}.`,
  ],
  /** La causa del primer enfermo de la demo (`?demo=sequia&caso=enfermos`). */
  causaDemo: "Lleva días a media ración y el hambre le bajó las defensas",
  cronicaLlegan: (clan: string, mal: string) => `Los ${clan} llegaron flacos de hambre y con ellos entró ${mal}.`,
};

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
