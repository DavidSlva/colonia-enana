/**
 * Fase 8e, tramo C6: los textos de la pantalla de las criaturas (tarjeta V1 y Bestiario V3). Lo que la atrae, lo que
 * la aleja y lo que deja, en palabras; los botones de cada vínculo; los nombres de los escalones de una Grande y de
 * cuánto se sabe. Textos propios. Los "¿Por qué?" de cada especie están en `PORQUE` de content/criaturas.ts (C1).
 */
import type { Aleja, Conocimiento, Escalon, Estimulo, Vinculo, VidaGrande, Cuerpo, Tamano } from "../core/criaturas/api";

export const ATRAE_TXT: Readonly<Record<Estimulo, string>> = {
  ruido_cantera: "el ruido de la cantera",
  humo: "el humo",
  olor_despensa: "el olor de la despensa",
  ganado: "el ganado",
  luz_oscuro: "la luz en lo oscuro",
  agua_desviada: "el agua que se desvía",
  metal_fundido: "el metal recién fundido",
  sangre: "la caza en su territorio",
  pasto_alto: "el pasto alto",
  sal: "la sal",
  carne_curada: "la carne que se cura al aire",
  agua_honda: "el agua honda bajo la arena",
  agua_mismo_punto: "sacar agua siempre del mismo punto",
  brillante_suelto: "lo brillante que queda suelto afuera",
  verde_tierno: "lo verde tierno de los huertos de arriba",
  moho: "el moho de lo húmedo",
  polillas: "las polillas que siguen la luz",
  calor: "el calor de los fuegos",
  veta_abierta: "la veta abierta que nadie trabaja",
  ruido: "los golpes fuertes en lo hondo",
  combustible: "el carbón y la leña",
  quietud: "la quietud",
  profanar_santuario: "que se profane su santuario",
};

export const ALEJA_TXT: Readonly<Record<Aleja, string>> = {
  fuego: "el fuego",
  fuego_grande: "un fuego grande",
  humo: "el humo",
  humo_amargo: "el humo de hierba amarga",
  ruido: "el ruido",
  ruido_cantera: "el ruido de la cantera",
  silencio: "el silencio",
  agua_corre: "el agua que corre",
  sal: "la sal en el lindero",
  muda: "su propia muda guardada",
  caza: "que se la cace",
  sequedad: "lo seco",
  roca_dura: "la roca dura",
  agua: "el agua",
  muro_sordo: "los muros sordos de tierra",
  vaciar_charca: "vaciar la charca",
};

/** Lo que deja (ids de `Deja.mat` que no son materiales de criatura). */
export const DEJA_TXT: Readonly<Record<string, string>> = {
  carne: "carne", cuero: "cuero", cuero_grueso: "cuero grueso", lana: "lana", grasa: "grasa", hueso: "hueso",
};

/** El vínculo en palabras (lo que se puede hacer con ella). */
export const VINCULO_TXT: Readonly<Record<Vinculo, string>> = {
  cazar: "Cazarla",
  criar: "Criarla",
  domar: "Domarla",
  evitar: "Evitarla",
  apaciguar: "Acercarse sin cazarla",
  ahuyentar: "Ahuyentarla",
  seguir: "Seguirla",
  trato: "Tratar con ella",
  convivir: "Convivir con ella",
};

export const SABE_TXT: Readonly<Record<Conocimiento, string>> = { nada: "no se sabe nada", oida: "oída", vista: "vista", estudiada: "estudiada" };
export const ESCALON_TXT: Readonly<Record<Escalon, string>> = {
  sabe: "Se sabe de ella",
  desperto: "Despertó",
  rastro: "Dejó rastro cerca",
  ronda: "Ronda la colonia",
  llegada: "Llegó",
};
export const VIDA_TXT: Readonly<Record<VidaGrande, string>> = {
  dormida: "duerme", ronda: "ronda su territorio", hambrienta: "anda hambrienta", herida: "se esconde herida", vieja: "está vieja", muerta: "murió",
};
export const CUERPO_TXT: Readonly<Record<Cuerpo, string>> = {
  serpentina: "serpentina", mole: "mole", alada: "alada", coraza: "coraza", gusano: "gusano", seis_patas: "de seis patas", raigambre: "raigambre", cresta: "cresta",
};
export const TAMANO_TXT: Readonly<Record<Tamano, string>> = { grande: "grande", enorme: "enorme", colosal: "colosal" };

export const CRIATURAS_UI = {
  pestana: "Bestiario",
  vacio: "Todavía no se vio ninguna criatura ni se oyó de ninguna bestia.",
  seccionFauna: "Criaturas",
  seccionGrandes: "Las Grandes",
  loSabido: "Lo que se sabe",
  atrae: "La atrae",
  aleja: "La aleja",
  deja: "Deja",
  noSe: "¿?",
  nada: "nada que valga",
  porQue: "¿Por qué?",
  porQueOida: "Solo se oyó de ella: lo que la trae y lo que la aleja se sabrá al verla.",
  dicen: "Dicen que…",
  leyenda: "Su leyenda",
  escalon: "Ahora",
  guarida: "Su guarida está marcada en el mapa del mundo.",
  primerHecho: "Está en la crónica.",
  criado: (nombre: string, dueno: string) => `${nombre ? `Se llama ${nombre}. ` : ""}La cuida ${dueno}.`,
  arisco: "Se volvió arisca: se olvidó cómo amansarla.",
  falta: (saber: string) => `Hace falta saber ${saber}.`,
  // Órdenes de C1 que la tarjeta puede dar (con lo que cuestan).
  quemarVelos: "Quemar los velos de aquí",
  quemarNido: "Echar con humo a los tamborileros",
  quemarNidoAviso: "El humo los echa a todos y se pierde su cera.",
  toco: "Dejar baratijas en un tocón (1 🪨)",
  sal: "Poner una piedra de sal aquí (1 🪨)",
  cebo: "Dejar un cebo de carne vieja aquí (2 🍖)",
};

/** C2 (vista de la crianza): la tarjeta del criado y los botones de criar en la tarjeta del animal (V1). */
export const CRIANZA_UI = {
  cinta: "Su cinta",
  uso: {
    guardian: "Guardián", carga: "Carga", leche: "Leche y lana", lana: "Lana", luz: "Luz viva", seda: "Seda",
    arado: "Musgo vivo", calor: "Calor", pelea: "Pelea", ninguno: "Compañía",
  } as Record<string, string>,
  hambre: (d: number) => `Lleva ${d} ${d === 1 ? "día" : "días"} sin comer${d >= 2 ? ": mañana se va si nadie le da" : ""}`,
  arisco: "Arisco: ya nadie sabe amansar. No trabaja ni se deja llevar.",
  doma: (dias: number, de: number) => (de > 1 ? `La están amansando: día ${dias} de ${de} (come 2 🍖 por día).` : "La están amansando: alguien con Agricultura va a su lado."),
  velario: "Armar velario aquí",
  criarGaleria: "Criarla y elegir su galería",
  otraGaleria: "Llevarla a otra galería",
};
