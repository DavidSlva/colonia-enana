/**
 * Fase 10, tramo 10d: fuerza y agua. Los textos y las tablas de las obras (cigoñal, noria de tiro, rueda del agua,
 * muela del río, martillo del río, tornillo, compuerta, brazos del aire, fuelle de rueda, bomba de émbolo) y de los
 * trazos (línea de ejes, acueducto, presa). El núcleo está en src/core/fuerza/; la ficha de vista en docs/diseno.md
 * ("Ficha 10d · Fuerza y agua"); la decisión en docs/decisiones.md ("Fase 10, tramo 10d: fuerza y agua").
 */
import type { Fuente, Maquina } from "../core/edades/api";

/** Las obras de este tramo, en el orden en que se guardan (agregar al final). */
export const OBRAS_FUERZA = ["cigonal", "noria", "rueda", "muela", "martinete", "tornillo", "compuerta", "aspas", "fuelle", "bomba"] as const;
export type ObraFuerzaK = (typeof OBRAS_FUERZA)[number];
/** Los trazos (con el dedo, en L): sus marcas del mapa mientras se hacen son 25, 26 y 27. */
export const TRAZOS_FUERZA = ["ejes", "acueducto", "presa"] as const;
export type TrazoFuerzaK = (typeof TRAZOS_FUERZA)[number];

export interface ObraFuerzaDef {
  nombre: string;
  /** El saber que la abre (en SABER_FUTURO hasta que su era exista). */
  saber: string;
  /** Lo que es en una red (o nada: el cigoñal y la compuerta no son de la red). */
  fuente?: Fuente;
  maquina?: Maquina;
  /** ¿Sube agua un nivel (moja bancales)? */
  sube?: boolean;
  piedra: number;
  /** Ticks de trabajo a pleno para levantarla. */
  ticks: number;
  /** Texto del momento de la primera vez ({n} = quien estaba). */
  primera: string;
  /** Hecho de la crónica la primera vez que trabaja. */
  cronica: string;
}

export const OBRA_FUERZA: Readonly<Record<ObraFuerzaK, ObraFuerzaDef>> = {
  cigonal: { nombre: "Cigoñal", saber: "cigonal", sube: true, piedra: 2, ticks: 300, primera: "{n} sube el primer balde con el cigoñal", cronica: "{n} subió el primer balde con el cigoñal y el agua llegó a los bancales de arriba." },
  noria: { nombre: "Noria de tiro", saber: "noria_tiro", fuente: "noria_tiro", sube: true, piedra: 4, ticks: 600, primera: "El primer agua sube sin manos: el animal hace girar la noria", cronica: "Por primera vez el agua subió sin manos: un animal hizo girar la noria." },
  rueda: { nombre: "Rueda del agua", saber: "rueda_agua", fuente: "rueda_agua", piedra: 6, ticks: 800, primera: "La rueda del río gira por primera vez", cronica: "La rueda del río giró por primera vez: el agua empezó a trabajar." },
  muela: { nombre: "Muela del río", saber: "molino_agua", maquina: "muela", piedra: 6, ticks: 700, primera: "{n} muele el primer saco en el molino del río", cronica: "{n} molió el primer saco en el molino del río." },
  martinete: { nombre: "Martillo del río", saber: "martinete", maquina: "martinete", piedra: 6, ticks: 700, primera: "El martillo del río da su primer golpe", cronica: "El río empezó a golpear: el martillo dio su primer golpe." },
  tornillo: { nombre: "Tornillo de agua", saber: "tornillo_agua", maquina: "tornillo", sube: true, piedra: 3, ticks: 500, primera: "El agua sube girando por el tornillo", cronica: "El agua subió sola por el tornillo." },
  compuerta: { nombre: "Compuerta", saber: "compuerta", piedra: 1, ticks: 200, primera: "{n} abre la primera compuerta", cronica: "{n} cerró la primera compuerta: desde entonces se decide qué huerto riega." },
  aspas: { nombre: "Brazos del aire", saber: "molino_aspas", fuente: "molino_aspas", piedra: 6, ticks: 900, primera: "Las aspas giran por primera vez", cronica: "Las aspas del molino giraron por primera vez con el viento." },
  fuelle: { nombre: "Fuelle de rueda", saber: "fuelle_rueda", maquina: "fuelle_rueda", piedra: 2, ticks: 400, primera: "El fuelle sopla solo junto al horno", cronica: "El fuelle grande empezó a soplar solo: ya nadie sopla el horno." },
  bomba: { nombre: "Bomba de émbolo", saber: "bomba_embolo", maquina: "bomba", piedra: 6, ticks: 900, primera: "La bomba saca el agua de la galería honda", cronica: "La bomba sacó el agua de la galería: la mina se pudo trabajar con el agua detrás." },
};

export const TRAZO_FUERZA: Readonly<Record<TrazoFuerzaK, { nombre: string; saber: string; piedra: number; ticks: number; primera: string; cronica: string }>> = {
  ejes: { nombre: "Línea de ejes", saber: "", piedra: 0, ticks: 60, primera: "La línea de ejes lleva la fuerza al taller", cronica: "Una línea de ejes llevó la fuerza del agua hasta el taller." },
  acueducto: { nombre: "Acueducto", saber: "acueducto", piedra: 1, ticks: 120, primera: "El agua cruza la galería por el acueducto", cronica: "El agua cruzó la sala por el aire: se terminó el primer acueducto." },
  presa: { nombre: "Presa de piedra", saber: "presa", piedra: 2, ticks: 150, primera: "La presa guarda su primera agua", cronica: "Se cerró la presa: el agua de la crecida se quedó para la sequía." },
};

/** Los saberes de este tramo (los que dan las partidas armadas y los que mira `sabe`). */
export const SABERES_FUERZA = ["cigonal", "noria_tiro", "rueda_agua", "molino_agua", "martinete", "tornillo_agua", "acueducto", "presa", "molino_aspas", "fuelle_rueda", "compuerta", "bomba_embolo"] as const;

const pl = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

export const FUERZA_TXT = {
  /** La barra de una red. */
  barra: (da: number, pide: number, causa: string) => `Fuerza ${da}/${pide}: ${causa}`,
  causa: {
    pleno: "todo va a su ritmo",
    sobra: "sobra fuerza para otra máquina",
    sinMaquinas: "nada que mover todavía",
    sinFuente: "no está unida a ninguna fuente",
    rioBajo: "la rueda va floja, el río está bajo",
    rioHelado: "el río está helado",
    fuera: "la rueda está fuera del agua",
    tramo: "dos ruedas en el mismo tramo se quitan agua",
    quieta: "esa agua está quieta: la rueda pide agua que corre",
    pocoViento: "hay poco viento hoy",
    sinViento: "hoy no sopla",
    velas: "las velas están recogidas",
    aspaRota: "un aspa está rota",
    helado: "las aspas están heladas",
    tapado: "lo tapa lo que hay alrededor",
    sinAnimal: "no hay animal que tire",
    descansa: "el animal descansa",
    rota: "está rota y espera arreglo",
    enObra: "todavía se está levantando",
  },
  /** Por qué no se puede poner algo en una casilla (la prueba antes de Poner). */
  no: {
    noSabe: (saber: string) => `Nadie sabe hacerlo todavía (${saber}).`,
    fuera: "Fuera del mapa.",
    ocupada: "Ahí ya hay otra cosa.",
    trabajo: "Ahí ya hay un trabajo pendiente.",
    tope: (n: number) => `Ya hay ${n} obras de fuerza.`,
    piedra: (n: number) => `Falta piedra: hacen falta ${n}.`,
    suelo: "Va sobre suelo libre.",
    rio: "Va en el agua de un río, en la orilla.",
    orilla: "Tiene que tocar suelo firme para levantarla.",
    sinAgua: "No hay agua que subir: va junto a un pozo hecho o con agua viva un nivel más abajo.",
    superficie: "Va en la superficie, al aire libre.",
    acequia: "Va sobre una casilla de acequia ya cavada.",
    horno: "No hay horno a 2 casillas que soplar.",
    anegada: "No hay galería anegada a 6 casillas.",
    trazo: "El trazo va sobre suelo libre y sin marcas (la línea de ejes también baja por una escalera).",
    presaAgua: "La presa empieza junto al agua de un río o una charca.",
    largo: (n: number) => `Es muy largo: ${n} casillas como mucho.`,
    nadaQueQuitar: "Ahí no hay nada de fuerza que quitar.",
  },
  /** Avisos de la prueba (se puede igual). */
  aviso: {
    tramo: "Ya hay una rueda en este tramo del río: las dos darán la mitad.",
    quieta: "Esa agua está quieta: aquí la rueda no dará nada.",
    rinde: (palabra: string) => `Aquí rinde ${palabra}${palabra === "poco" ? ": lo tapa la ladera" : ""}.`,
    camas: (n: number) => `El martillo quedaría cerca de ${pl(n, "cama", "camas")}: no dormirán bien.`,
    sinAnimal: "No hay animal de carga o de arado que tire: no dará fuerza hasta que lo haya.",
    sinHerreria: "No hay herrería que lo use todavía: golpeará en vacío.",
    lejos: "No hay fuente a 2 casillas: hará falta una línea de ejes.",
    crecida: "Está en la vega: la crecida lo moja.",
  },
  rinde: ["bien", "regular", "poco"] as const,
  /** Mensajes de la barra de abajo. */
  dicho: {
    puesta: (nombre: string) => `Van a levantar: ${nombre}.`,
    hecha: (quien: string, nombre: string) => `${quien} terminó: ${nombre}.`,
    trazo: (nombre: string, n: number) => `Van a hacer ${nombre.toLowerCase()} (${pl(n, "casilla", "casillas")}).`,
    trazoHecho: (nombre: string) => `Se terminó ${nombre.toLowerCase()}.`,
    quitada: (nombre: string) => `Se quitó: ${nombre}. Vuelve la mitad de la piedra.`,
    sacar: "Van a sacar la rueda del río.",
    sacada: (quien: string) => `${quien} sacó la rueda del río: espera a que baje el agua.`,
    puestaDeVuelta: (quien: string) => `${quien} volvió a poner la rueda en el río.`,
    velas: "Recogieron las velas del molino.",
    velasSueltas: "Soltaron las velas del molino.",
    velasSolas: "Viene tormenta: recogieron solos las velas del molino.",
    compuertaAbre: "Abrieron la compuerta: el agua sigue por la acequia.",
    compuertaCierra: "Cerraron la compuerta: la acequia lleva agua solo hasta ella.",
    arreglada: (quien: string, nombre: string) => `${quien} arregló: ${nombre}.`,
    noHayQueMoler: "La muela está quieta: no hay comida que moler.",
    tirar: (quien: string) => `${quien} tiró del cigoñal toda la mañana.`,
  },
  cartas: {
    crecida: {
      titulo: "El río viene crecido: sacar la rueda",
      texto: (n: number, dias: number) =>
        `En ${pl(dias, "día", "días")} el río se saldrá de su cauce. ${n === 1 ? "La rueda está" : `Las ${n} ruedas están`} en el agua: si nadie ${n === 1 ? "la saca" : "las saca"}, el río ${n === 1 ? "se la llevará" : "se las llevará"}. Sacarla es un trabajo; cuando baje el agua vuelve sola a su sitio.`,
      opciones: ["⤒ Sacar la rueda", "Dejarla puesta"],
      causa: "Es la estación de las lluvias: el agua de todo el valle baja por el río, y una rueda puesta no aguanta la corriente crecida.",
    },
    llevada: {
      titulo: "El río se llevó la rueda",
      texto: (porque: string) => `La crecida arrancó la rueda y se la llevó río abajo. ${porque} Lo que movía va más lento o se para hasta que se haga otra.`,
      porque: { nadie: "Nadie la sacó a tiempo.", dejar: "Se eligió dejarla puesta." },
      causa: "El río crecido se llevó una rueda que estaba en el agua.",
    },
    tormenta: {
      titulo: "Viene tormenta: recoger las velas",
      texto: "Mañana sopla un vendaval. Con las velas puestas, el molino corre sin freno y se rompe un aspa. Recogidas, no gira ese día y no se rompe.",
      opciones: ["⛵ Recoger las velas", "Dejarlas"],
      causa: "El viento de otoño e invierno trae tormentas: el aviso sale el día antes.",
    },
    aspa: {
      titulo: "La tormenta rompió un aspa",
      texto: "El molino corrió sin freno con las velas puestas y un aspa se partió. No gira hasta que alguien la arregle.",
      causa: "Tormenta con las velas puestas.",
    },
    mina: {
      titulo: "La bomba no da abasto: la mina se anega",
      texto: (saca: string, entra: string, causa: string) =>
        `La bomba saca ${saca} y entra ${entra}: el agua gana de a poco. La barra de su red dice: ${causa}. Hace falta más fuerza (otra fuente, menos máquinas en la red) o tapar la grieta.`,
      causa: "La bomba saca agua con la fuerza de su red; si la red flojea, el agua que entra gana.",
    },
    mojado: {
      titulo: "La crecida mojó el martillo del río",
      texto: "Estaba en la vega y el agua lo cubrió. Está parado hasta que alguien lo arregle.",
      causa: "El martillo estaba en la vega cuando el río creció.",
    },
  },
  tarjeta: {
    de: (quien: string) => (quien ? `Es de ${quien}, que la levantó.` : "Es de todos."),
    maquila: (sacos: number, tandas: number, dueno: string) => `Molió ${pl(tandas, "tanda", "tandas")}; ${dueno ? `${dueno} se quedó` : "quedaron"} ${pl(sacos, "saco", "sacos")} de maquila.`,
    tornillo: (n: number) => (n > 0 ? `Moja a ${pl(n, "casilla", "casillas")} alrededor.` : "Quieto: no moja."),
    bomba: (saca: string, entra: string) => `Saca ${saca}; entra ${entra}.`,
    presa: (pct: number, dias: number) => `Guarda ${pct} %: aguanta ~${pl(dias, "día", "días")} de sequía.`,
    sinHerreria: "No hay herrería que lo use todavía.",
    sinHorno: "No hay horno que soplar.",
    /** Por estado de la obra (0 en obra, 2 sacando, 3 sacada, 4 reponiendo, 5 rota). */
    estado: ["En obra: espera a quien la levante.", "", "Van a sacarla del río antes de la crecida.", "Está fuera del río: vuelve sola cuando baje el agua.", "Van a volver a ponerla en el río.", "Está rota: espera a quien la arregle."] as readonly string[],
    cigonal: (hoy: boolean) => (hoy ? "Hoy tiraron de él: moja los bancales de alrededor." : "Nadie tiró hoy del cigoñal."),
  },
  ritmo: {
    porHora: (n: number) => `${n === 0 ? "nada" : n === 100 ? "1 casilla" : `${n / 100} casillas`} por hora`,
    cadaHoras: (h: number) => `1 casilla cada ${h} horas`,
  },
} as const;

/** Pensamiento de quien duerme cerca del martillo (THOUGHTS de people/data.ts). */
export const PENSAMIENTO_MARTILLO = "martillo_noche";
