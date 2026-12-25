/**
 * Autonomía, tramo 8: "Ocurrencias y modos" (docs/diseno.md, "Enanos que trabajan solos (autonomía)", tabla "Modos y
 * eras"; decisión "Autonomía, tramo 8 …" en docs/decisiones.md). Textos propios de las ocurrencias: alguien con carácter
 * empieza algo sin preguntar. En calmo lo propone, en clásico lo hace sin daño y en Desquiciado le puede salir mal.
 *
 * Los textos reciben el nombre de pila (`n`) y, si hace falta, el de otra persona (`o`), el nivel (`z`) o cantidades.
 */
import { cuantos } from "./voz";
import { F } from "../core/people/data";

/** Las ocurrencias de la Piedra Viva (orden estable: se guarda por nombre, no por índice). */
export type OcurrenciaId = "mirador" | "losas" | "piedra" | "fogata" | "vigilia";

export interface OcurrenciaDef {
  id: OcurrenciaId;
  /** Rasgos (índices de FACETS) que la piden: basta uno de 75 o más. */
  rasgos: readonly number[];
  /** ¿Necesita el motor de obras del tramo 6? (gancho: hoy ninguna de estas; las obras grandes del carácter sí). */
  obraGrande?: boolean;
  /** Qué quiere hacer, para la carta ("cavar un mirador"). */
  quiere: string;
}

export const OCURRENCIAS: readonly OcurrenciaDef[] = [
  { id: "mirador", rasgos: [F.curiosidad, F.aventura], quiere: "cavar un mirador" },
  { id: "losas", rasgos: [F.estetica, F.imaginacion], quiere: "enlosar la sala" },
  { id: "piedra", rasgos: [F.vanidad, F.ambicion], quiere: "levantar una piedra con su nombre" },
  { id: "fogata", rasgos: [F.sociabilidad, F.humor], quiere: "juntar a todos junto al fuego" },
  { id: "vigilia", rasgos: [F.piedad], quiere: "velar toda la noche con los devotos" },
];

/**
 * Gancho para el motor de obras (tramo 6): las ocurrencias que levantan una obra grande. No salen mientras
 * `Ocurrencias.motorObras` sea nulo; cuando el motor exista, las recibe como pedido con su motivo y su protagonista.
 */
export const OCURRENCIAS_OBRA_GRANDE: readonly { id: string; rasgos: readonly number[]; quiere: string; motivo: string }[] = [
  { id: "torre", rasgos: [F.valentia], quiere: "levantar una torre para vigilar el paso", motivo: "miedo" },
  { id: "monumento", rasgos: [F.vanidad], quiere: "levantar un monumento", motivo: "orgullo" },
];

/** Por qué lo quiere (el rasgo, en palabras propias). */
export const POR_RASGO: Readonly<Record<number, (n: string) => string>> = {
  [F.curiosidad]: (n) => `${n} es curioso: quiere saber qué hay detrás de la roca.`,
  [F.aventura]: (n) => `${n} es aventurero: sueña con lo que hay más allá de lo cavado.`,
  [F.estetica]: (n) => `${n} es esteta: la sala le parece fea con el suelo pelado.`,
  [F.imaginacion]: (n) => `${n} es soñador: imagina la sala cubierta de losas.`,
  [F.vanidad]: (n) => `${n} es vanidoso: quiere que todos vean una piedra con su nombre.`,
  [F.ambicion]: (n) => `${n} es ambicioso: quiere dejar algo suyo en la sala.`,
  [F.sociabilidad]: (n) => `${n} es gregario: no soporta otra noche cada uno por su lado.`,
  [F.humor]: (n) => `${n} es bromista: tiene cuentos guardados para una noche entera.`,
  [F.piedad]: (n) => `${n} es devoto: siente que hace falta velar.`,
};

const dondeZ = (z: number) => (z === 0 ? "en la superficie" : `en el nivel −${z}`);

export const OCU = {
  /** La línea del modo, para el "¿Por qué?". */
  modo: {
    calmo: "En calmo, las ocurrencias se proponen: tú decides.",
    clasico: "En clásico, las ocurrencias se hacen sin preguntar y sin daño: nunca hacia el agua, lo tuyo ni lo oculto.",
    caotico: "En Desquiciado, una ocurrencia puede salir mal.",
  } as Record<string, string>,
  opciones: ["Que lo haga", "Mejor no"] as const,
  ninguno: "Ninguno",
  deOtro: (n: string) => `Lo de ${n}`,
  /** Carta de calmo: lo propone. */
  propone: {
    titulo: (n: string, quiere: string) => `${n} quiere ${quiere}`,
    texto: (n: string, quiere: string, donde: string) => `${n} pregunta si puede ${quiere} ${donde}. Si dices que sí, lo hace sin daño.`,
  },
  /** Carta de clásico y Desquiciado: lo empieza. */
  empieza: {
    titulo: (n: string, quiere: string) => `${n} va a ${quiere}`,
    texto: (n: string, quiere: string, donde: string) => `Nadie se lo pidió: ${n} va a ${quiere} ${donde}. Puedes quitar la marca si no lo quieres.`,
    barra: (n: string, quiere: string) => `💡 Ocurrencia de ${n}: va a ${quiere}.`,
  },
  donde: {
    mirador: (z: number) => dondeZ(z),
    losas: (z: number) => `en la sala ${dondeZ(z)}`,
    piedra: (z: number) => `en la sala ${dondeZ(z)}`,
    fogata: () => "junto al fuego",
    vigilia: () => "esta noche",
  } as Record<string, (z: number) => string>,
  /** Lo que salió bien. */
  bien: {
    mirador: (n: string, z: number) => `${n} cavó su mirador ${dondeZ(z)}.`,
    losas: (n: string, k: number) => `${n} enlosó ${k} casillas de la sala.`,
    piedra: (n: string) => `${n} levantó una piedra con su nombre en la sala.`,
    fogata: (n: string, k: number) => `${n} juntó a ${k} junto al fuego: una noche de cuentos.`,
    vigilia: (n: string, k: number) => `${n} veló toda la noche con ${cuantos(k, "devoto", "devotos")}.`,
    medias: (n: string) => `El mirador de ${n} quedó a medias después de la pelea.`,
  } as Record<string, (n: string, k: number) => string>,
  /** Lo que salió mal (Desquiciado), con su causa. */
  mal: {
    caverna: {
      titulo: (n: string) => `El mirador de ${n} abrió una caverna`,
      texto: (n: string, z: number) => `La galería que ${n} cavó ${dondeZ(z)} dio a un hueco que nadie había pisado. Lo que vive ahí ya tiene camino.`,
      causa: (n: string) => `${n} cavó hacia el eco que se oía detrás de la roca, sin que nadie revisara adónde iba.`,
      /** La señal (en la carta de la caverna y en la barra), dos días antes de lo que pasa. */
      senal: {
        agua: `Desde la caverna se oye agua que corre y la roca de la boca suda: si nadie cierra el mirador con un muro, en dos días el agua entra.`,
        bichos: `En lo oscuro de la caverna algo rasca y chilla, y hay rastros frescos en la boca: si nadie cierra el mirador con un muro, en dos días sale lo que vive ahí.`,
      } as Record<string, string>,
      /** Lo que pasa a los dos días (solo en Desquiciado), con su causa. */
      agua: {
        titulo: (n: string) => `Se inunda la caverna que abrió ${n}`,
        texto: (n: string, z: number) =>
          `El agua de la charca de la caverna encontró el camino que abrió el mirador de ${n} y entra en la galería ${dondeZ(z)}, unas casillas por hora, hasta que la charca quede a la mitad. "Tapar la grieta": echan piedra y barro en el borde del agua. Sin respuesta, la tapan.`,
        causa: (n: string) => `${n} abrió la caverna con su mirador y nadie cerró la boca: hace dos días ya se oía correr el agua.`,
      },
      bichos: {
        titulo: (n: string, plural: string) => `Salieron ${plural} de la caverna que abrió ${n}`,
        texto: (n: string, z: number, k: number, nombre: string, plural: string, desc: string) =>
          `Por el mirador de ${n} ${dondeZ(z)} salió lo que vivía en la caverna: ${k === 1 ? `un ${nombre}` : `${k} ${plural}`}. ${desc}`,
        causa: (n: string) => `${n} abrió la caverna con su mirador y nadie cerró la boca: hace dos días ya rascaban en lo oscuro.`,
      },
      /** Cerraron la boca a tiempo (sin daño). */
      cerrada: (n: string, k: string) => `La boca de la caverna que abrió ${n} quedó cerrada a tiempo: ${k === "agua" ? "el agua no entró" : "lo que rascaba en lo oscuro no salió"}.`,
    },
    roca: {
      titulo: (n: string) => `${n} se golpeó cavando su mirador`,
      texto: (n: string) => `Una roca floja se soltó del techo de la galería. ${n} tiene una herida leve.`,
      causa: (n: string) => `${n} cavó solo y deprisa, sin nadie que mirara el techo.`,
      origen: (n: string) => `una roca floja del mirador que ${n} cavaba solo`,
    },
    losas: {
      titulo: (n: string, o: string) => `${o} discutió con ${n} por las losas`,
      texto: (n: string, o: string) => `${n} enlosó la sala sin preguntar y a ${o}, que es ordenado, le pareció un desorden. Discutieron.`,
      causa: (n: string, o: string) => `${n} cambió la sala de todos sin preguntar; ${o} necesita cada cosa en su sitio.`,
    },
    piedra: {
      titulo: (n: string, o: string) => `${o} se burló de la piedra de ${n}`,
      texto: (n: string, o: string) => `${o} dice que la piedra de ${n} es un monumento a su vanidad. ${n} se lo tomó como un insulto.`,
      causa: (n: string, o: string) => `${o} no aprecia a ${n} y la piedra con su nombre quedó en medio de la sala de todos.`,
    },
    fogata: {
      titulo: (n: string) => `La fogata de ${n} se comió la despensa`,
      texto: (n: string, k: number) => `Entre cuento y cuento nadie contó las raciones: se comieron ${k} de la despensa.`,
      causa: (n: string) => `${n} convidó a todos y nadie llevó la cuenta de lo que se comía.`,
    },
    vigilia: {
      titulo: (n: string) => `Nadie durmió en la vigilia de ${n}`,
      texto: (n: string, k: number) => `${n} y ${cuantos(k, "devoto", "devotos")} velaron hasta el amanecer. Hoy trabajan cansados.`,
      causa: (n: string) => `${n} no quiso cortar la vigilia y los demás no se atrevieron a irse.`,
    },
  },
  /** Se dejó (sin daño). */
  deja: {
    quitada: (n: string) => `Quitaste la marca: ${n} deja su ocurrencia.`,
    nadie: (n: string) => `${n} deja su ocurrencia: en 6 días no la terminaron.`,
    no: (n: string) => `${n} se queda con las ganas: dijiste que mejor no.`,
  },
  /** Peleas por un lugar. */
  disputa: {
    titulo: (a: string, b: string) => `${a} y ${b} quieren el mismo lugar`,
    texto: (a: string, qa: string, b: string, qb: string) => `${a} quiere ${qa} y ${b} quiere ${qb}, en el mismo lugar. ¿De quién es?`,
    causa: (a: string, qa: string, b: string, qb: string) => `${a} quería ${qa} y ${b} quería ${qb} en el mismo lugar.`,
    cede: (gana: string, cede: string) => `${cede} le cedió el lugar a ${gana}: tenía menos gente de su lado.`,
    discuten: (a: string, b: string) => `${a} y ${b} discutieron por el lugar.`,
    pelea: {
      titulo: (a: string, b: string) => `${a} y ${b} se pelearon por un lugar`,
      texto: (gana: string, pierde: string) => `La discusión fue a más: ${gana} empujó a ${pierde}, que tiene una herida leve. La obra quedó a medias.`,
      causa: (a: string, b: string) => `Ninguno cedió: entre ${a} y ${b} hay uno terco o colérico.`,
      origen: (o: string) => `la pelea con ${o} por un lugar`,
    },
  },
  /** La crónica. */
  cronica: {
    empieza: (n: string, quiere: string) => `Sin que nadie se lo pidiera, ${n} decidió ${quiere}.`,
  },
};
