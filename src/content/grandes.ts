/**
 * Las Grandes (fase 8e, tramo C3): las piezas con que se arma cada bestia generada por semilla y los textos de su
 * leyenda. Diseño en docs/diseno.md, "Criaturas fantásticas" ("Bestias generadas por semilla: las Grandes"); decisión
 * en docs/decisiones.md, "Fase 8e, tramo C3". Texto propio. Más extrañas y maravillosas que sangrientas: las heridas
 * no tienen sangre a la vista, y ninguna bestia habla.
 *
 * Todo lo de aquí son datos: el armado (qué cuerpo va con qué guarida, qué arma) lo hace src/core/criaturas/grandes-gen.ts.
 * Las listas de tipos (CUERPOS, PIELES…) viven en src/core/criaturas/api.ts y se guardan por índice.
 */
import type { Apetito, AlejaGrande, Arma, Cuerpo, Guarida, Piel, Tamano } from "../core/criaturas/api";

/** Lo que cada cuerpo admite: armas, guaridas, pieles que no le van y cómo se nombra en una frase. */
export interface CuerpoDef {
  /** "una serpentina", "un gusano": con su artículo. */
  una: string;
  /** Su forma en una frase (la silueta de la ficha V7). */
  forma: string;
  armas: readonly Arma[];
  guaridas: readonly Guarida[];
  /** Pieles que no tienen sentido con este cuerpo (una alada no cava). */
  sinPiel: readonly Piel[];
  /** Lo que se le hiere (para la herida vieja). */
  heridas: readonly { texto: string; g: "m" | "f" }[];
}

export const CUERPO_DEF: Readonly<Record<Cuerpo, CuerpoDef>> = {
  serpentina: {
    una: "una serpentina",
    forma: "larga, de muchas costillas que se marcan bajo la piel y quijada ancha",
    armas: ["hiel", "abrazo", "mordida"],
    guaridas: ["charca", "caverna", "ruina", "grieta"],
    sinPiel: ["trepadora"],
    heridas: [{ texto: "le falta el ojo {lado}", g: "m" }, { texto: "tiene la quijada {lado} torcida", g: "f" }, { texto: "lleva tres costillas hundidas del lado {lado}", g: "m" }],
  },
  mole: {
    una: "una mole",
    forma: "un bulto de cuatro patas cortas con el lomo cubierto de losas",
    armas: ["pisoton", "cola", "chillido"],
    guaridas: ["risco", "caverna", "ruina", "bosque_viejo"],
    sinPiel: ["trepadora", "anfibia"],
    heridas: [{ texto: "le falta una losa del lomo, del lado {lado}", g: "m" }, { texto: "cojea de la pata {lado}", g: "f" }],
  },
  alada: {
    una: "una alada",
    forma: "alas de cuero sin plumas, patas de garfio y cuello corto",
    armas: ["chillido", "polvo", "mordida"],
    guaridas: ["risco", "ruina", "bosque_viejo"],
    sinPiel: ["cavadora", "anfibia"],
    heridas: [{ texto: "tiene el ala {lado} rasgada y vuela torcida", g: "f" }, { texto: "le falta el garfio {lado}", g: "m" }],
  },
  coraza: {
    una: "una coraza",
    forma: "un caparazón de roca, ocho patas y dos pinzas desiguales",
    armas: ["cola", "mordida", "espinas"],
    guaridas: ["caverna", "charca", "grieta", "risco"],
    sinPiel: ["trepadora"],
    heridas: [{ texto: "tiene la pinza {lado} partida y camina en círculo", g: "f" }, { texto: "le falta una pata del lado {lado}", g: "m" }],
  },
  gusano: {
    una: "un gusano",
    forma: "un tubo sin patas con la boca redonda de dientes en anillos",
    armas: ["polvo", "mordida", "abrazo"],
    guaridas: ["caverna", "grieta", "charca"],
    sinPiel: ["trepadora", "muchos_ojos"],
    heridas: [{ texto: "tiene un anillo de dientes roto, el del lado {lado}", g: "m" }, { texto: "lleva una costura de piedra en el costado {lado}", g: "m" }],
  },
  seis_patas: {
    una: "una fiera de seis patas",
    forma: "seis patas, cuello largo y cabeza estrecha",
    armas: ["mordida", "espinas", "chillido"],
    guaridas: ["risco", "bosque_viejo", "caverna", "ruina"],
    sinPiel: [],
    heridas: [{ texto: "le falta el ojo {lado}", g: "m" }, { texto: "arrastra la pata {lado} del medio", g: "f" }],
  },
  raigambre: {
    una: "una raigambre",
    forma: "una masa de raíces y carne que se arrastra y se planta",
    armas: ["abrazo", "espinas", "polvo"],
    guaridas: ["bosque_viejo", "ruina", "charca"],
    sinPiel: ["trepadora", "cavadora"],
    heridas: [{ texto: "tiene quemadas las raíces del lado {lado}", g: "m" }, { texto: "le falta el brazo de raíz {lado}", g: "m" }],
  },
  cresta: {
    una: "una cresta",
    forma: "un lagarto erguido sobre dos patas, con una cresta de espinas que se abre",
    armas: ["espinas", "chillido", "cola"],
    guaridas: ["risco", "grieta", "bosque_viejo", "ruina"],
    sinPiel: ["anfibia"],
    heridas: [{ texto: "tiene la cresta rota del lado {lado}", g: "m" }, { texto: "le falta el ojo {lado}", g: "m" }],
  },
};

/** La piel o el rasgo: cómo se dice y la frase que cambia una decisión. */
export const PIEL_DEF: Readonly<Record<Piel, { de: string; rasgo: string }>> = {
  pizarra: { de: "de piel de pizarra", rasgo: "Las puntas de piedra le resbalan: hace falta bronce, obsidiana o una trampa" },
  muchos_ojos: { de: "cubierta de ojos", rasgo: "No se la sorprende nunca: ve hacia todos lados a la vez" },
  dormidora: { de: "de piel gris de polvo", rasgo: "Duerme décadas y despierta con hambre" },
  anfibia: { de: "de piel lisa y siempre mojada", rasgo: "Vive bajo el agua y sale cuando le tocan su charca" },
  con_crias: { de: "de vientre claro", rasgo: "Deja un nido en su guarida" },
  luz_propia: { de: "que brilla por dentro", rasgo: "Brilla en lo oscuro: se la ve de lejos, y las polillas la siguen" },
  cavadora: { de: "de lomo raspado", rasgo: "Llega por la roca, no por la boca: antes se oye un golpe lento en las paredes" },
  trepadora: { de: "de garras largas", rasgo: "Entra por arriba: por los pozos de luz y las chimeneas" },
  olfato_sangre: { de: "de hocico abierto", rasgo: "La caza en su tierra la despierta" },
  vieja: { de: "de piel cuarteada por los siglos", rasgo: "Es lenta, y la leyenda sabe dónde le duele" },
};

/** El arma en una frase (cada daño ya existe y se cura; ninguno contagia). */
export const ARMA_TEXTO: Readonly<Record<Arma, string>> = {
  hiel: "Escupe una hiel que quema",
  polvo: "Sopla un polvo que hace toser y ciega por dos días",
  espinas: "Suelta espinas que dan fiebre",
  cola: "Su cola tumba puntales y muros de tierra",
  abrazo: "Atrapa a uno y lo aprieta hasta que los demás lo sueltan",
  chillido: "Chilla de una manera que espanta al ganado y no deja dormir",
  pisoton: "Sus pasos tumban lo que está en pie",
  mordida: "Muerde y no suelta: se lleva a quien no siguen",
};

/** La guarida: dónde vive (con artículo, para "duerme en …"). */
export const GUARIDA_TEXTO: Readonly<Record<Guarida, string>> = {
  risco: "la cueva del risco",
  charca: "el fondo de la charca",
  caverna: "la caverna de abajo",
  ruina: "la ruina que tomó",
  bosque_viejo: "el bosque viejo",
  grieta: "la grieta caliente",
};

/** Lo que la trae: siempre algo que la colonia hace y puede dejar de hacer (la carta lo nombra). */
export const APETITO_TEXTO: Readonly<Record<Apetito, string>> = {
  ruido_cantera: "el ruido de las canteras",
  humo: "el humo de los hornos",
  olor_despensa: "el olor de la despensa",
  ganado: "el ganado",
  metal_fundido: "el metal recién fundido",
  agua_desviada: "el agua que se saca de su charca",
  luz_oscuro: "la luz en lo oscuro",
  sangre: "la sangre de la caza en su tierra",
  profanar_santuario: "que se toque el santuario que guarda",
};

/** Lo que la aleja (si se sabe). */
export const ALEJA_TEXTO: Readonly<Record<AlejaGrande, string>> = {
  fuego_grande: "un fuego grande",
  humo_amargo: "el humo de hierba amarga",
  silencio: "el silencio: si nada suena, se va",
  agua_corre: "el agua que corre",
  sal: "la sal en el lindero",
  muda: "su propia muda, guardada",
};

export const TAMANO_TEXTO: Readonly<Record<Tamano, string>> = { grande: "grande", enorme: "enorme", colosal: "colosal" };

/**
 * Epítetos en castellano (siempre "la que…" / "la de…": la Grande es femenina en la lengua de la colonia, sea el cuerpo
 * que sea). Por arma, por piel, por guarida y por cuerpo; el de la leyenda ("la que tumbó {sitio}") sale del suceso.
 */
export const EPITETO_ARMA: Readonly<Record<Arma, readonly string[]>> = {
  hiel: ["la de la hiel que quema", "la que escupe brasa líquida"],
  polvo: ["la que sopla polvo", "la del aliento gris"],
  espinas: ["la de las mil espinas", "la que suelta agujas"],
  cola: ["la que barre los muros", "la de la cola de losa"],
  abrazo: ["la que abraza", "la de los brazos que no sueltan"],
  chillido: ["la que chilla en la roca", "la del grito que vacía corrales"],
  pisoton: ["la de los pasos que tumban", "la que hace temblar el suelo"],
  mordida: ["la que no suelta", "la que se los lleva"],
};
export const EPITETO_PIEL: Readonly<Partial<Record<Piel, readonly string[]>>> = {
  pizarra: ["la de piel de pizarra", "la que no se raya"],
  muchos_ojos: ["la de los ojos sin cuenta", "la que mira para atrás"],
  dormidora: ["la que duerme cien inviernos", "la que ronca bajo la piedra"],
  anfibia: ["la que bebe el río", "la que vive bajo el lago"],
  luz_propia: ["la que brilla bajo la piedra", "la del farol en el pecho"],
  cavadora: ["la que golpea las paredes", "la que viene por la roca"],
  trepadora: ["la que baja por las chimeneas", "la que anda por el techo"],
  olfato_sangre: ["la que huele la caza", "la que sigue el rastro rojo"],
  vieja: ["la más vieja", "la que vio a los primeros"],
};
export const EPITETO_CUERPO: Readonly<Record<Cuerpo, readonly string[]>> = {
  serpentina: ["la de las costillas", "la larga"],
  mole: ["la del lomo de losas", "la que parece una loma"],
  alada: ["la de alas de cuero", "la que tapa el sol"],
  coraza: ["la de las pinzas desiguales", "la de ocho pasos"],
  gusano: ["la boca de anillos", "la que traga piedra"],
  seis_patas: ["la de los seis pasos", "la del cuello largo"],
  raigambre: ["la que echa raíz", "la que se planta"],
  cresta: ["la de la cresta abierta", "la que anda erguida"],
};
/** Epíteto de la leyenda: el lugar que hizo caer, o la figura que la hirió. */
export const EPITETO_TUMBO = ["la que tumbó {sitio}", "la que se tragó {sitio}", "la que vació {sitio}"] as const;
export const EPITETO_HERIDA = ["la herida por {quien}", "la que lleva la marca de {quien}"] as const;
export const EPITETO_SIERVA = ["la que guarda a {dios}", "la sierva de {dios}"] as const;
export const EPITETO_OBRA = ["la hija de {dios}", "la que salió del enojo de {dios}"] as const;

/** Cómo llegó (suceso "bestia_llega"). {B} la bestia, {P} el pueblo más cerca, {donde} la guarida. */
export const LLEGA: readonly string[] = [
  "Llega {B} a {donde}, cerca de los {P}: una noche se abrió la tierra y a la mañana estaba.",
  "Llega {B} a {donde}, en la tierra de los {P}. Nadie la vio venir; los pájaros se fueron un día antes.",
  "Los {P} ven por primera vez a {B}: bajó de lejos siguiendo el agua y se quedó en {donde}.",
  "Llega {B} a {donde}. Los {P} dicen que el suelo cantó tres días antes.",
];
/** Las que son obra de un dios. {dios}: su nombre. */
export const LLEGA_OBRA: readonly string[] = [
  "{dios} se enoja con los {P} y de su enojo sale {B}, que se queda en {donde}.",
  "Los {P} piden a {dios} algo grande, y {dios} les da {B}. Vive desde entonces en {donde}.",
];
/** Las siervas de un dios. */
export const LLEGA_SIERVA: readonly string[] = [
  "Llega {B} a {donde} para guardar lo que es de {dios}. Los {P} le dejan ofrendas.",
  "{B} viene a servir a {dios} y se queda en {donde}, cerca de los {P}.",
];
/** Mata a una figura ({f}) o a gente de un pueblo. */
export const MATA: readonly string[] = [
  "{f}, de los {P}, sigue a {B} hasta {donde} para pedirle que se vaya. Solo vuelve su lámpara, encendida.",
  "{B} se lleva a {f}, de los {P}, de su cama. Dejó la manta doblada.",
  "{B} se lleva a {f}, de los {P}. Solo quedó su martillo.",
  "{B} sale de {donde} y se lleva a {f}, de los {P}. La buscaron siete días.",
  "{f}, de los {P}, fue a mirar a {B} de cerca y no volvió.",
];
export const MATA_GENTE: readonly string[] = [
  "{B} cae sobre los {P} de noche y se lleva a los que dormían junto al fuego.",
  "{B} pasa por la tierra de los {P}: se llevó a cinco y dejó el suelo raspado.",
  "{B} ronda a los {P} toda una estación; los corrales quedan vacíos.",
  "{B} se asoma a la tierra de los {P} y todos los perros se van con ella. No vuelve ninguno.",
  "Los {P} encuentran sus graneros dados vuelta y huellas del ancho de una puerta: {B} pasó.",
  "{B} se sienta en medio de los campos de los {P} tres días, mirando. Al cuarto se lleva a los pastores.",
  "Una niebla que huele a piedra baja a la tierra de los {P}; cuando se levanta, {B} se llevó a los que dormían afuera.",
];
/** Cae un lugar por ella: lo dice caidaFrase con su nombre ("lo arrasó {B}"). */
export const TUMBA: readonly string[] = ["lo arrasó {B}", "{B} se lo tragó con su gente dentro", "{B} lo dejó lleno de marcas de garras"];
/** La hiere una figura ({f}); {herida}: lo que le quedó. */
export const HERIDA: readonly string[] = [
  "{f}, de los {P}, hiere a {B}: desde entonces {herida}.",
  "{f}, de los {P}, se planta frente a {B} y la hiere; {herida}.",
  "{B} vuelve herida a {donde}: {f}, de los {P}, le dejó la marca, y {herida}.",
];
/** Las heridas que siguen a la primera (la primera tiene su texto, con el lado). */
export const OTRA_HERIDA: readonly string[] = ["le quedó otra marca", "anda más despacio", "ya no sale de día", "se le oye respirar torcido"];
export const DUERME: readonly string[] = [
  "{B} se enrosca en {donde} y duerme tanto que los niños de los {P} se hacen viejos.",
  "{B} se duerme en {donde}; de noche, la piedra de encima se entibia.",
  "{B} se duerme en {donde} y deja de oírse.",
  "{B} se duerme en {donde}. Dicen que todavía ronca bajo la piedra.",
  "{B} se queda quieta en {donde} tanto tiempo que le crece musgo encima.",
];
export const MUERE_MANOS: readonly string[] = [
  "{f}, de los {P}, mata a {B}. Sus huesos quedaron en {donde}.",
  "{B} muere a manos de {f}, de los {P}. Con sus dientes hicieron una puerta.",
];
export const MUERE_VIEJA: readonly string[] = [
  "{B} muere de vieja en {donde}. Los {P} van a mirar sus huesos.",
  "{B} se apaga en {donde}, de puro vieja. Nadie se atreve a tocar sus restos.",
];

/** Lo que se dice de una Grande de una historia v1 (sin sucesos: solo rumor, "se dice que"). */
export const RUMOR_APARTE: readonly string[] = [
  "Se dice que hace {n} años {B} llegó a {donde} y que todavía vive allí.",
  "Se dice que {B} duerme en {donde} desde hace {n} años, y que un día despertará.",
  "Se dice que nadie que fue a buscar a {B} a {donde} volvió con algo más que un cuento.",
];

/** Frase de la leyenda en la descripción ("Dicen que …"), por suceso. */
export const DICEN = {
  tumbo: (sitio: string, anios: number) => `hace ${anios} años tumbó ${sitio}`,
  mato: (quien: string, anios: number) => `hace ${anios} años se llevó a ${quien}`,
  herida: (quien: string, herida: string) => `${quien} la hirió, y desde entonces ${herida}`,
  llego: (anios: number) => `llegó hace ${anios} años y nadie sabe de dónde`,
  aparte: (anios: number) => `está allí desde hace ${anios} años`,
  sierva: (dios: string, anios: number) => `hace ${anios} años vino a guardar lo que es de ${dios}`,
  obra: (dios: string, anios: number) => `hace ${anios} años la hizo ${dios}`,
} as const;

/** Arma la descripción: "Una serpentina enorme de piel de pizarra. {Rasgo}. {Arma}. Dicen que {leyenda}." */
export function descripcionGrande(c: Cuerpo, p: Piel, a: Arma, t: Tamano, leyenda: string | null, don: string | null): string {
  const cd = CUERPO_DEF[c];
  const una = cd.una[0].toUpperCase() + cd.una.slice(1);
  // "Una fiera de seis patas enorme" se lee mal: con "de", el tamaño va antes ("Una enorme fiera de seis patas").
  const antes = t === "grande" ? "gran" : TAMANO_TEXTO[t];
  const cabeza = cd.una.includes(" de ") ? `${una.split(" ")[0]} ${antes} ${cd.una.split(" ").slice(1).join(" ")}` : `${una} ${TAMANO_TEXTO[t]}`;
  const partes = [`${cabeza} ${PIEL_DEF[p].de}.`, `${PIEL_DEF[p].rasgo}.`, `${ARMA_TEXTO[a]}.`];
  if (don) partes.push(`${don}`);
  if (leyenda) partes.push(`Dicen que ${leyenda}.`);
  return partes.join(" ");
}
