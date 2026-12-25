/**
 * Fase 11, tramo 11a: Vapor. Los textos y las tablas de las obras (caldera, bomba de fuego, horno de coque, torno de
 * cable, gran rueda, boca de vapor, máquina de vapor) y de la línea de vapor. El núcleo está en src/core/vapor/; la
 * ficha en docs/diseno.md ("Era 7 · Vapor" y la fila 11a de "Fase 11: tramos paralelos y sus contratos"); la decisión en
 * docs/decisiones.md ("Fase 11, tramo 11a: Vapor"). Ids y orden se guardan: agregar al final. Textos propios.
 */
import type { CausaReventon } from "../core/industria/api";

/** Las obras del tramo, en el orden en que se guardan; su objeto de vista es OBJ_INDUSTRIA 90 + índice. */
export const OBRAS_VAPOR = ["caldera", "bomba_fuego", "horno_coque", "torno_cable", "gran_rueda", "boca_vapor", "maquina_vapor"] as const;
export type ObraVaporK = (typeof OBRAS_VAPOR)[number];

export interface ObraVaporDef {
  nombre: string;
  /** El saber que la abre (en SABER_FUTURO hasta que 11h lleve la era 7 a ERAS). */
  saber: string;
  /** Fuente de su red: "vapor" (la caldera, por presión), "giro" (gran rueda, boca de vapor: mueven el torno sin máquina). */
  fuente?: "vapor" | "giro";
  /** Lo que pide como máquina de la red. */
  pide?: number;
  /** Necesita algo que gire en su red (una máquina de vapor, la gran rueda o la boca de vapor). */
  giro?: boolean;
  piedra: number;
  ticks: number;
  primera: string;
  cronica: string;
}

export const OBRA_VAPOR: Readonly<Record<ObraVaporK, ObraVaporDef>> = {
  caldera: { nombre: "Caldera", saber: "bomba_fuego", fuente: "vapor", piedra: 30, ticks: 900, primera: "{n} enciende la primera caldera", cronica: "{n} encendió la primera caldera: el fuego cerrado empezó a empujar." },
  bomba_fuego: { nombre: "Bomba de fuego", saber: "bomba_fuego", pide: 60, piedra: 24, ticks: 900, primera: "La bestia respira por primera vez", cronica: "La bestia respiró por primera vez: el balancín sacó agua de la mina sin río ni viento." },
  horno_coque: { nombre: "Horno de coque", saber: "coque", piedra: 16, ticks: 600, primera: "El fuego de piedra sale del primer horno de coque", cronica: "Salió la primera hulla cocida del horno, con su humo amarillo." },
  torno_cable: { nombre: "Torno de cable", saber: "vagoneta_cable", pide: 40, giro: true, piedra: 16, ticks: 700, primera: "La mina sube sola: el torno tira de la primera vagoneta", cronica: "El torno de cable subió la primera vagoneta sin animales: la mina sube sola." },
  gran_rueda: { nombre: "Gran rueda", saber: "gran_rueda", fuente: "giro", piedra: 40, ticks: 1200, primera: "La gran rueda gira: cinco enanos de alto", cronica: "Cinco enanos de alto, y gira: la gran rueda de hierro empezó a trabajar." },
  boca_vapor: { nombre: "Boca de vapor", saber: "vapor_roca", fuente: "giro", piedra: 30, ticks: 900, primera: "La roca respira para nosotros", cronica: "Se tapó la fumarola con su caperuza de hierro: la roca respiró para nosotros." },
  maquina_vapor: { nombre: "Máquina de vapor", saber: "caldera", piedra: 24, ticks: 900, primera: "La primera rueda que gira sin río ni viento", cronica: "La máquina de vapor giró su volante: la primera rueda que gira sin río ni viento." },
};

export const LINEA_VAPOR = { nombre: "Línea de vapor", saber: "caldera", piedra: 1, ticks: 120, primera: "El vapor llega al taller por su línea", cronica: "Una línea de vapor llevó el empuje de la caldera hasta las máquinas." };

/** Los saberes de este tramo (los que da la partida armada y los que mira `sabe`). */
export const SABERES_VAPOR = ["bomba_fuego", "valvula", "coque", "vagoneta_cable", "caldera", "vapor_roca", "gran_rueda"] as const;

/** Por qué reventó, en una frase que se lee en la carta y en la crónica. */
export const CAUSA_TXT: Readonly<Record<CausaReventon, string>> = {
  poca_agua: "a la caldera le faltaba agua y el hierro seco no aguantó",
  oxido: "el óxido había comido la caldera y ya no aguantaba la presión de siempre",
  fogonero_sin_ensenar: "quien echaba carga no sabía el oficio: no bajó el fuego cuando silbó",
  valvula_trabada: "la válvula estaba trabada y no pudo silbar",
  sin_valvula: "la caldera no tenía válvula que avisara",
};

const nom = (s: string) => s.split(" ")[0] || "Alguien";

export const VAPOR_TXT = {
  barra: (da: number, pide: number, causa: string) => `Vapor ${da}/${pide}${causa ? `: ${causa}` : ""}`,
  causa: {
    sobra: "sobra empuje para otra máquina",
    sinFuente: "no está unida a ninguna caldera ni rueda",
    sinGiro: "no hay máquina de vapor que haga girar el torno (la caldera sola empuja el balancín)",
    fria: "la caldera está fría",
    sinCarga: "la caldera no tiene carga (hulla, coque o leña)",
    sinAgua: "la caldera no tiene agua cerca y el fogonero la apagó",
    poca: "la presión está baja",
    rota: "la caldera reventó y está por arreglar",
    rioBajo: "el río está bajo para la gran rueda",
    rioHelado: "el río está helado",
    quieta: "la gran rueda no está en agua que corra",
    destapada: "la boca de vapor está destapada",
    cortado: "el cable está cortado",
  },
  no: {
    fuera: "Fuera del mapa.",
    noSabe: (n: string) => `Todavía no se sabe hacer: ${n}.`,
    ocupada: "Ahí ya hay una obra.",
    trabajo: "Ahí hay otro trabajo marcado.",
    tope: (n: number) => `Ya hay ${n} obras de vapor: no caben más.`,
    piedra: (n: number) => `Hace falta ${n} de piedra.`,
    suelo: "Necesita suelo libre.",
    rio: "La gran rueda va en el agua de un río, junto a la orilla.",
    orilla: "No hay orilla desde donde levantarla.",
    fumarola: "La boca de vapor va solo sobre una fumarola, donde la roca respira.",
    trazo: "La línea pasa solo por suelo libre, sin otras obras ni trabajos.",
    largo: (n: number) => `La línea no puede pasar de ${n} casillas.`,
    nada: "Ahí no hay obra de vapor.",
  },
  aviso: {
    sinAgua: "No hay agua a 4 casillas: la caldera se secará; el fogonero la apagará antes, si sabe.",
    sinValvula: "Sin válvula: la caldera no silbará antes de reventar.",
    sinCaldera: "No hay caldera a 2 casillas: hará falta una línea de vapor.",
    sinAnegada: "No hay agua de una filtración cerca para sacar.",
  },
  dicho: {
    puesta: (n: string) => `Marcada: ${n}.`,
    hecha: (q: string, n: string) => `${nom(q)} terminó: ${n}.`,
    arreglada: (q: string, n: string) => `${nom(q)} arregló: ${n}.`,
    quitada: (n: string) => `Quitada: ${n}.`,
    trazo: (n: string, c: number) => `${n}: ${c} casillas marcadas.`,
    trazoHecho: (n: string) => `${n} terminada.`,
    valvula: "Marcada: ponerle válvula a la caldera.",
    valvulaPuesta: (q: string) => `${nom(q)} le puso la válvula a la caldera: ahora silba antes.`,
    limpiar: "Marcada: limpiar el óxido de la caldera.",
    limpia: (q: string) => `${nom(q)} limpió la caldera: la válvula vuelve a moverse.`,
    trabadaOxido: "La válvula de la caldera se trabó de herrumbre: ya no silbará (Limpiar).",
    trabadaMano: (q: string) => `${nom(q)} trabó la válvula para que dejara de silbar.`,
    destraba: (q: string) => `${nom(q)} soltó la válvula trabada.`,
    tapa: (on: boolean) => (on ? "La boca de vapor quedó tapada." : "La boca de vapor quedó destapada: quema a quien pasa."),
    fogonero: (q: string) => `${nom(q)} es ahora el fogonero.`,
    aprendiz: (q: string) => `${nom(q)} aprende el oficio de fogonero.`,
    ensenado: (q: string) => `${nom(q)} ya sabe el oficio de fogonero.`,
    cableGastado: "El cable del torno está deshilachado: conviene cambiarlo antes de que se corte.",
  },
  tarjeta: {
    presion: (p: number, silba: boolean, tiembla: boolean) => `Presión ${p}/100${silba ? " · silba (chorro blanco)" : tiembla ? " · tiembla" : ""}`,
    agua: (a: number, cerca: boolean) => `Agua ${a} %${cerca ? "" : " · sin agua cerca"}`,
    carga: (h: number, que: string) => (h > 0 ? `Carga para ${h} h (${que})` : "Sin carga"),
    valvula: (v: "buena" | "trabada" | "ninguna") => (v === "buena" ? "Válvula: buena" : v === "trabada" ? "Válvula: TRABADA (no silbará)" : "Sin válvula (no avisa)"),
    oxido: (o: number) => (o >= 40 ? `Óxido ${o} %: roñosa, aguanta menos` : o > 0 ? `Óxido ${o} %` : "Sin óxido"),
    fogonero: (f: string, ensenado: boolean) => (f ? `Fogonero: ${nom(f)}${ensenado ? "" : " (sin enseñar)"}` : "Sin fogonero"),
    aprendiz: (a: string, ensenado: boolean) => (a ? `Aprendiz: ${nom(a)}${ensenado ? " (ya sabe)" : ""}` : "Sin aprendiz"),
    bomba: (saca: number, entra: number) => `Saca ${saca} casillas por hora; entran ${entra}`,
    cable: (pct: number) => (pct >= 80 ? `Cable gastado ${pct} %: cambiarlo` : `Cable gastado ${pct} %`),
    coque: (c: number, h: number) => `Coque guardado: ${c} · hulla: ${h}`,
    rueda: (nivel: number) => `Río al ${nivel} % (pide más de la mitad)`,
    boca: (tapada: boolean) => (tapada ? "Tapada: da vapor sin combustible" : "Destapada: quema a quien pasa"),
    enObra: "En obra.",
    rota: "Rota: espera que la arreglen.",
  },
  cartas: {
    revento: {
      titulo: "La caldera reventó",
      texto: (causa: string, quien: string, extra: string) =>
        `La caldera reventó porque ${causa}.${quien ? ` ${quien}.` : ""}${extra ? ` ${extra}` : ""} Hay que arreglarla antes de volver a encenderla.`,
      causa: "Una caldera revienta solo por una causa que se ve: sin válvula, válvula trabada, poca agua, óxido o un fogonero sin enseñar.",
    },
    cerca: {
      titulo: "La caldera tiembla",
      texto: (p: number, porque: string) => `La presión de la caldera llegó a ${p} y ${porque}. Si nadie baja el fuego, va a reventar.`,
      causa: "En calmo, la caldera que se acerca al reventón trae carta además de su señal.",
    },
    mina: {
      titulo: "La bestia no da abasto",
      texto: (saca: number, entra: number, causa: string) => `La bomba de fuego saca ${saca} por hora y entran ${entra}: la mina se anega de a poco. ${causa ? `Causa: ${causa}.` : ""}`,
      causa: "La bomba de fuego saca menos agua de la que entra por la filtración.",
    },
    cable: {
      titulo: "Se cortó el cable del torno",
      texto: "El cable deshilachado se cortó y la vagoneta cayó al fondo. El torno queda quieto hasta cambiar el cable.",
      causa: "El cable se gasta con el uso; la tarjeta del torno avisó cuando pasó del 80 %.",
    },
  },
  quien: {
    echaba: (q: string, ensenado: boolean) => `${nom(q)} echaba carga${ensenado ? "" : " sin saber el oficio"}`,
    nadie: "No había nadie en la caldera",
    ausente: (f: string, porque: string) => `${nom(f)}, el fogonero, no estaba: ${porque}.`,
    duerme: "dormía",
    herido: "estaba herido",
    muerto: "había muerto",
    fuera: "se había ido",
  },
  heridaOrigen: (causa: string) => `La caldera reventó: ${causa}`,
  ritmo: (n: number) => `${n}`,
};
