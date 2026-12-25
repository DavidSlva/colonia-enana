/**
 * Fase 8e, tramo C4: los textos de las Grandes en la partida (src/core/criaturas/grandes.ts): la escalera de avisos,
 * las cartas, lo que hacen al llegar, el lindero, la ofrenda, ahuyentar, la gran cacería, los restos, las crías y la
 * crónica. Diseño en docs/diseno.md ("Criaturas fantásticas", "Contacto con la colonia"); decisión en
 * docs/decisiones.md ("Fase 8e, tramo C4"). Texto propio. Más extrañas y maravillosas que sangrientas (pregunta de
 * gusto 1, con la recomendación del diseño): las heridas no tienen sangre a la vista, y ninguna bestia habla
 * (pregunta 2); la sierva de un dios "entiende" las ofrendas, nada más.
 * Topes de las cartas: título 32, texto 230, causa 120 letras (los corta `corto` del núcleo si hiciera falta).
 */
import { vecesEnLetras } from "./voz";
import type { Arma, Cuerpo, Guarida } from "../core/criaturas/api";

/** La señal de "despertó" según su guarida (lo que se ve u oye en el lugar). */
export const SENAL_DESPERTO: Readonly<Record<Guarida, string>> = {
  risco: "de noche caen piedras del risco sin viento",
  charca: "la charca bajó sin sequía",
  caverna: "la roca de abajo golpea, lento, como un corazón",
  ruina: "en la ruina se ven luces que nadie prende",
  bosque_viejo: "en el bosque viejo los árboles crujen sin viento",
  grieta: "sale vapor tibio por la grieta",
};

/** El rastro en el mapa según el cuerpo (V2: el tipo de RASTROS y la frase). */
export const RASTRO_GRANDE: Readonly<Record<Cuerpo, { k: "huellas" | "arboles_tumbados" | "raspadura" | "muda" | "burbujas" | "pasto_aplastado"; frase: string }>> = {
  serpentina: { k: "pasto_aplastado", frase: "un surco ancho, como de un tronco arrastrado" },
  mole: { k: "huellas", frase: "huellas hondas, cada una del tamaño de una mesa" },
  alada: { k: "arboles_tumbados", frase: "copas partidas desde arriba y plumas de cuero" },
  coraza: { k: "raspadura", frase: "piedra raspada en dos líneas desiguales" },
  gusano: { k: "raspadura", frase: "un anillo de tierra removida, redondo y limpio" },
  seis_patas: { k: "huellas", frase: "seis huellas por paso, en hilera" },
  raigambre: { k: "pasto_aplastado", frase: "raíces nuevas que no estaban ayer" },
  cresta: { k: "huellas", frase: "huellas de dos patas, hondas y separadas" },
};

/** Lo que hace al llegar a una cosa (la primera visita golpea cosas, no personas). */
export const GOLPE_COSA = {
  hoguera: (B: string) => `${B} apagó una hoguera de un pisotón.`,
  despensa: (B: string, n: number) => `${B} metió la cabeza en la despensa y se llevó ${n} raciones.`,
  huerto: (B: string) => `${B} se echó sobre un huerto y lo dejó aplastado.`,
  piedra: (B: string, n: number) => `${B} desparramó ${n} de piedra apilada.`,
} as const;

/** El golpe a una persona según el arma (pasa por `injure`, como las heridas de siempre; ninguno contagia). */
export const GOLPE_PERSONA: Readonly<Record<Arma, { grave: boolean; frase: (B: string, n: string) => string; como: string }>> = {
  hiel: { grave: true, frase: (B, n) => `${B} escupió su hiel cerca de ${n}: le quema la piel.`, como: "Le alcanzó la hiel que quema. El agua y la ceniza sobre la herida bajan la fiebre." },
  polvo: { grave: false, frase: (B, n) => `${B} sopló su polvo sobre ${n}: tose y no ve.`, como: "Respiró el polvo de su aliento: tos y ceguera por dos días. Un paño mojado lo evita." },
  espinas: { grave: true, frase: (B, n) => `${B} sacudió sus espinas y alcanzó a ${n}.`, como: "Una espina suya le dio fiebre." },
  cola: { grave: false, frase: (B, n) => `${B} barrió con la cola y tumbó a ${n}.`, como: "Lo tumbó su cola al barrer." },
  abrazo: { grave: true, frase: (B, n) => `${B} atrapó a ${n}; entre todos lo soltaron.`, como: "Lo apretó hasta que los demás lo soltaron." },
  chillido: { grave: false, frase: (B, n) => `${B} chilló tan cerca de ${n} que cayó al suelo.`, como: "Su chillido lo tiró al suelo." },
  pisoton: { grave: false, frase: (B, n) => `${B} pasó cerca de ${n} y lo tiró de un pisotón.`, como: "Lo tiró un paso suyo." },
  mordida: { grave: true, frase: (B, n) => `${B} mordió a ${n} y lo soltó al ver el fuego.`, como: "Lo mordió y no lo soltaba." },
};

export const GRANDE = {
  // ── La escalera ──────────────────────────────────────────────────────────────────────────────────────────────────
  despertoTitulo: (n: string) => `Dicen que ${n} se mueve`,
  despertoTexto: (n: string, senal: string, trae: string | null) =>
    `Los que vienen de afuera dicen que ${senal}: ${n} despertó y mira hacia acá.${trae ? ` La trae ${trae}: si se deja de hacer, se calma.` : " No se sabe qué la trae."}`,
  despertoCausa: (trae: string | null) => (trae ? `La trae ${trae}.` : "Algo de lo que hacemos la llama; no se sabe qué."),
  rastroTitulo: (n: string) => `Rastro de ${n}`,
  rastroTexto: (quien: string, frase: string, donde: string) =>
    `${quien} vio ${frase}, ${donde}. Es ella. Se puede trazar un lindero, guardar lo de afuera o preparar la cacería.`,
  ronda: (n: string, llevo: string, trae: string | null) =>
    `${n} ronda la colonia. ${llevo}${trae ? ` La trae ${trae}.` : ""} Si sigue, entrará en dos días o más.`,
  rondaTitulo: (n: string) => `${n} ronda`,
  llevo: {
    comida: (q: number) => `Anoche se llevó ${q} raciones de afuera.`,
    animal: (sp: string) => `Anoche se llevó ${sp}.`,
    nada: "Anoche se oyó su respiración junto a la boca.",
  },
  opLindero: "Lindero",
  opOfrenda: (n: number) => `Ofrenda (${n} raciones)`,
  opAhuyentar: (con: string) => `Ahuyentarla (${con})`,
  opCazar: "Cazarla",
  opEsperar: "Esperar",
  opRefugio: "Refugio: todos adentro",
  llegadaTitulo: (n: string) => `¡${n} entra!`,
  llegada: (n: string, donde: string, primera: boolean) =>
    `${n} está ${donde}.${primera ? " Es la primera vez: busca lo que la trae, no a la gente, salvo que alguien la ataque." : " Esta vez puede herir a quien se cruce."}`,
  llegadaCausa: (trae: string | null, aleja: string | null) =>
    `${trae ? `La trajo ${trae}.` : "No se sabe qué la trajo."}${aleja ? ` La aleja ${aleja}.` : ""}`,
  seVa: (n: string) => `${n} se volvió a su guarida.`,
  muda: (n: string) => `${n} dejó su muda junto a la boca. La guardamos: dicen que su muda la aleja.`,
  refugio: "Todos adentro: nadie sale mientras ella esté. Se llevará más de lo de afuera.",
  calma: (n: string) => `${n} dejó de rondar: ya no la llama lo que hacíamos.`,
  // ── Lo que decide el jugador ─────────────────────────────────────────────────────────────────────────────────────
  linderoHondo: (n: string, z: number) => `Lindero por ${n}: nadie cava ni alumbra más hondo que el nivel ${z}.`,
  linderoCharca: (n: string) => `Lindero por ${n}: no se saca agua de su charca.`,
  linderoLinea: (n: string) => `Lindero por ${n}: lo de más allá de la línea es suyo.`,
  linderoQuitado: (n: string) => `Se quitó el lindero de ${n}.`,
  linderoRoto: (n: string) => `Lo que hacemos más allá del lindero de ${n} la sigue llamando.`,
  ofrenda: (n: string, q: number, total: number) => `Le dejamos ${q} raciones a ${n} en el lindero (${total} en total). No subirá esta estación.`,
  ofrendaSierva: (n: string, dios: string) => `${n} es sierva de ${dios}: entiende la ofrenda y no vendrá en un año.`,
  ofrendaNoAlcanza: (n: string, q: number) => `No hay ${q} raciones para dejarle a ${n}.`,
  ahuyentaOk: (n: string, con: string) => `Con ${con}, ${n} se volvió atrás.`,
  ahuyentaFalla: (n: string, con: string) => `Con ${con} no pasó nada: lo que se decía de ${n} no era cierto.`,
  ahuyentaSinCon: (n: string, falta: string) => `No se puede ahuyentar a ${n}: ${falta}.`,
  ahuyentaNoSe: (n: string) => `No se sabe qué aleja a ${n}.`,
  falta: {
    fuego_grande: "hacen falta dos hogueras encendidas y leña",
    humo_amargo: "hace falta leña para el humo",
    silencio: "hoy se cavó: no hay silencio",
    agua_corre: "no hay una acequia que corra",
    sal: "hace falta piedra para la sal del lindero (20)",
    muda: "no tenemos su muda",
  },
  conAleja: {
    fuego_grande: "un fuego grande",
    humo_amargo: "humo amargo",
    silencio: "silencio",
    agua_corre: "el agua de la acequia",
    sal: "sal en el lindero",
    muda: "su muda",
  },
  // ── La gran cacería ──────────────────────────────────────────────────────────────────────────────────────────────
  caceriaTitulo: (n: string) => `Cacería de ${n}`,
  caceriaTexto: (quienes: string, donde: string, chance: string) => `Van ${quienes}, ${donde}. ${chance}`,
  donde: { foso: "al foso", boca: "a la boca", guarida: "a su guarida" } as Record<string, string>,
  chance: (palabra: string, causas: string[]) => `${palabra}${causas.length ? `: ${causas.join("; ")}` : ""}.`,
  palabras: ["Casi imposible", "Muy arriesgado", "Arriesgado", "Parejo", "A favor"] as const,
  causa: {
    pizarra: "su piel de pizarra hace resbalar las puntas de piedra",
    bronce: "el bronce no le resbala en la pizarra",
    ojos: "no se la sorprende: el foso no sirve",
    foso: "el foso ayuda",
    boca: "en la boca pelean de a pocos",
    herida: (t: string, lado: string) => `${t}: entrar por la ${lado}`,
    pocos: "van pocos",
    muchos: (n: number) => `van ${n}`,
  },
  sinCazadores: "No hay quién vaya: nadie sano en edad de cazar.",
  caceriaGana: (n: string, quien: string) => `¡${quien} dio el golpe! ${n} cayó.`,
  caceriaHuye: (n: string) => `${n} se fue herida a su guarida: no volverá en un tiempo.`,
  caceriaPierde: (n: string) => `La cacería no pudo con ${n}: volvieron como pudieron.`,
  heridaMuerte: (p: string, n: string) => `${p} quedó herido de muerte por ${n}. Lo cuidan.`,
  salvo: (p: string) => `${p} sigue vivo: la herida se cerró, pero queda la marca.`,
  secuela: "una cicatriz grande",
  // ── Lo que queda ─────────────────────────────────────────────────────────────────────────────────────────────────
  restosTitulo: (n: string) => `Los restos de ${n}`,
  restosTexto: (n: string) => `Quedaron los huesos, la piel y los dientes de ${n}. Son materia de piezas con nombre.`,
  restosOp: ["Reliquia", "Hacer piezas", "Venderlos", "Que nadie los toque"] as const,
  restos: {
    reliquia: (n: string) => `Los huesos de ${n} quedan a la vista: la colonia los cuida.`,
    pieza: (n: string, hueso: number, cuero: number) => `De ${n} salen ${hueso} de hueso y ${cuero} de cuero para las manos que sepan.`,
    venta: (n: string) => `Los restos de ${n} se apartan para el próximo trato.`,
    nunca: (n: string) => `Nadie toca los restos de ${n}.`,
  },
  criasTitulo: (n: string) => `El nido de ${n}`,
  criasTexto: (n: string, k: number) => `En la guarida de ${n} quedan ${k === 1 ? "una cría" : `${k} crías`}. Si se dejan, en unas décadas habrá otra como ella.`,
  criasOp: ["Dejarlas", "Destruir el nido"] as const,
  criasDejadas: (n: string) => `Dejamos el nido de ${n}. Dicen que algún día volverá con otro nombre.`,
  criasDestruidas: (n: string) => `Destruimos el nido de ${n}.`,
  // ── El mundo ─────────────────────────────────────────────────────────────────────────────────────────────────────
  arrasa: (n: string, clan: string) => `${n} salió de su guarida con hambre y cayó sobre una aldea de los ${clan}`,
  muereVieja: (n: string) => `Dicen que ${n} murió de vieja en su guarida: quedan sus huesos.`,
  nace: (n: string, donde: string) => `Dicen que en ${donde} salió algo nuevo: lo llaman ${n}.`,
  naceDe: (n: string, madre: string) => `Dicen que una cría de ${madre} creció: la llaman ${n}.`,
  duerme: (n: string) => `Dicen que ${n} volvió a dormirse.`,
  despierta: (n: string) => `Dicen que ${n} despertó en su guarida.`,
  // ── Crónica ──────────────────────────────────────────────────────────────────────────────────────────────────────
  cronica: {
    desperto: (n: string) => `${n} despertó y miró hacia la colonia.`,
    rastro: (n: string, quien: string) => `${quien} halló el rastro de ${n}.`,
    ronda: (n: string) => `${n} rondó la colonia.`,
    llegada: (n: string, k: number) => (k <= 1 ? `${n} entró en la colonia por primera vez.` : `${n} volvió a entrar en la colonia; ya iban ${vecesEnLetras(k)}.`),
    ofrenda: (n: string, q: number) => `Le dimos ${q} raciones a ${n}.`,
    lindero: (n: string) => `Trazamos un lindero por ${n}.`,
    ahuyento: (n: string, con: string) => `Ahuyentamos a ${n} con ${con}.`,
    caza: (n: string, quien: string) => `${quien} mató a ${n} en la gran cacería.`,
    caceria: (n: string) => `Salimos a cazar a ${n} y volvimos sin ella.`,
    arrasa: (n: string, clan: string) => `${n} cayó sobre una aldea de los ${clan}.`,
    muere: (n: string) => `${n} murió de vieja.`,
    nace: (n: string) => `Se supo de una Grande nueva: ${n}.`,
  },
  /** Epíteto que gana quien da el golpe. */
  epiteto: (n: string) => `la que mató a ${n}`,
  // ── El riesgo del camino ─────────────────────────────────────────────────────────────────────────────────────────
  riesgo: (n: string) => `${n} ronda por ahí`,
} as const;
