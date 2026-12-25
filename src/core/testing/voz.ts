/**
 * "Una sola voz" (mejora 5 de "pulir la historia", 2026-12-25): la revisión automática de los textos que se muestran.
 * Busca lo que rompe la voz del que cuenta: números del sistema, frases cortadas, el presente en medio del pasado,
 * lo repetido pegado, el género equivocado y nombres o datos del sistema en lugar del nombre propio. Pura: recibe
 * textos y devuelve faltas. La usa `src/core/cronica/voz.test.ts` sobre la crónica, las cartas y la barra.
 */

/**
 * Dónde sale el texto: la crónica (registro, relato, vidas y mitos, títulos de capítulo), una carta, su "¿Por qué?"
 * (la causa y sus cláusulas) o la barra. El "¿Por qué?" de los sucesos raros dice lo medido ("llueve 55 de 100",
 * decisión del 2026-12-24): ahí se permite la cifra con su escala, nunca un medidor con nombre ("(ganas 55)").
 */
export type Superficie = "cronica" | "relato" | "mito" | "titulo" | "carta" | "porque" | "barra";

export interface Falta {
  regla: "numero" | "corte" | "presente" | "repetido" | "genero" | "sistema";
  trozo: string;
  texto: string;
}

/** Sexo de cada nombre de pila, para el género ("Mirta" → mujer). */
export type Sexos = ReadonlyMap<string, "mujer" | "hombre">;

/**
 * Medidores del sistema entre paréntesis ("(ganas 55)", "(riqueza 3641)", "(vez 4)", "(humo 60 de 100)"). Un año,
 * una cuenta de gente ("unos 30") o lo que queda ("quedan 3") sí se pueden decir; un medidor nunca.
 */
const MEDIDOR =
  /\((?:[a-záéíóúñ]+ )*?(?:ganas|riqueza|vez|fuerza|opinión|generosidad|confianza|valentía|humo|suciedad|apego)(?: de [a-záéíóúñ]+)*:? [+−-]?\d+(?:[.,]\d+)?(?: de \d+)?\)/i;
/** "60 de 100": un medidor sin nombre. */
const DE_CIEN = /\b\d+ de 100\b/;
/** En la voz del que cuenta tampoco van los niveles de oficio ("(atención 3)") ni cifras con coma ("2,5 de comida"). */
const OFICIO = /\((?:atención|agricultura|artesanía|combate|nivel|minería|social) \d+\)/i;
const DECIMAL = /\b\d+,\d+\b/;
/** Una cuenta de uno en cifras ("enfermaron 1", "robó 1"): en un relato se escribe en letras (el año, el nivel o el día, no). */
const UNO_EN_CIFRA = /(?<!\b(?:año|nivel|día))(?:^|[^\d.,−-])1 (?!de |%)(?=[a-záéíóúñ])/;
/** Los datos de desempate de un título ("«La montaña se sacude (año 3)»"): solo el título. */
const TITULO_CON_DATOS = /«[^«»]*\((?:[^()«»]*?, )?(?:(?:primavera|verano|otoño|invierno) del )?año \d+\)(?: · \d+)?»/;
/** Lo que el código no llenó. */
const SIN_LLENAR = /\{[a-z_.0-9]+\}|\bundefined\b|\bNaN\b|\bnull\b|\[object |\bInfinity\b/;
/** Ids de plantillas o saberes ("relato_perdido", "punta_endurecida"). */
const ID = /\b[a-z]+_[a-z_]+\b/;
/** La frase de una causa usada como nombre ("choque con La trae el humo de los hornos"). */
const CAUSA_COMO_NOMBRE = /(?<![.!?:«"—]\s?)(?<=\S\s)(?:La|Lo) traen? /;
/** Glifos de la pantalla en la voz del que cuenta ("✓ Huertos que rinden"). */
const GLIFO = /[✓✔✗✘★☆→←⚠]|\p{Extended_Pictographic}/u;

/**
 * El presente en medio del pasado: verbos en presente de la vida de la colonia. Se permiten tras "desde entonces",
 * "todavía", "aún", "hasta hoy" o "se cuenta/dicen" (lo que sigue vivo), y dentro de comillas o de un título.
 */
const PRESENTE =
  /\b(?:ya hay|hay varias|lleva al cuello|ya no guarda|ya no vive|siguen la palabra|se apartan|se pudre|afilan hachas|nos miran mal|arrasa una|vuelve a los|deja de ser|queda ocupada|cae (?:por|en|a)|se alzan|no se sostienen|se sabe que|tiene un saber más hoy)\b/i;
const PRESENTE_PERMITIDO = /\b(?:desde entonces|todavía|aún|hasta hoy|cuentan|dicen|se cuenta|se dice|desde ese día|para siempre)\b/i;

/** Formas de un sustantivo de estación con artículo equivocado ("El primavera", "la invierno"). */
const ESTACION_MAL = /\b(?:[Ee]l primavera|[Ll]a (?:verano|otoño|invierno)|[Uu]n primavera)\b/;

/** Quita lo citado (entre comillas o «») para no juzgar la voz de otro. */
function sinCitas(s: string): string {
  return s.replace(/«[^«»]*»/g, "«»").replace(/"[^"]*"/g, '""');
}

function balance(s: string, a: string, b: string): boolean {
  let d = 0;
  for (const ch of s) {
    if (ch === a) d++;
    else if (ch === b && --d < 0) return false;
  }
  return d === 0;
}

/** Las faltas de un texto. `sexos` habilita la revisión del género con los nombres de la partida. */
export function revisarVoz(texto: string, sup: Superficie, sexos?: Sexos): Falta[] {
  const out: Falta[] = [];
  const falta = (regla: Falta["regla"], m: RegExpExecArray | string | null) => {
    if (m) out.push({ regla, trozo: typeof m === "string" ? m : m[0], texto });
  };
  const narrado = sup === "cronica" || sup === "relato" || sup === "mito" || sup === "titulo";
  // Números del sistema.
  falta("numero", MEDIDOR.exec(texto));
  if (sup !== "porque") falta("numero", DE_CIEN.exec(texto));
  if (narrado) {
    falta("numero", OFICIO.exec(texto));
    falta("numero", DECIMAL.exec(texto));
    falta("numero", UNO_EN_CIFRA.exec(sinCitas(texto)));
  }
  // Frases cortadas.
  if (!balance(texto, "(", ")")) falta("corte", "( )");
  if (!balance(texto, "«", "»")) falta("corte", "« »");
  if (((texto.match(/"/g) ?? []).length & 1) === 1) falta("corte", '"');
  if ((sup === "cronica" || sup === "relato") && texto.length > 0 && !/[.!?…»)"]$/.test(texto.trim())) falta("corte", texto.slice(-12));
  // Presente en medio del pasado (solo en lo narrado en pasado: el mito habla en presente a propósito).
  if (sup === "cronica" || sup === "relato") {
    for (const frase of sinCitas(texto).split(/(?<=[.!?])\s+/)) {
      const m = PRESENTE.exec(frase);
      if (m && !PRESENTE_PERMITIDO.test(frase)) falta("presente", m);
    }
  }
  // Datos y nombres del sistema.
  falta("sistema", TITULO_CON_DATOS.exec(texto));
  falta("sistema", SIN_LLENAR.exec(texto));
  falta("sistema", ID.exec(sinCitas(texto)));
  falta("sistema", CAUSA_COMO_NOMBRE.exec(texto));
  if (narrado) falta("sistema", GLIFO.exec(texto));
  // Género.
  falta("genero", ESTACION_MAL.exec(texto));
  if (sexos) for (const g of generoMal(texto, sexos)) falta("genero", g);
  // Lo repetido pegado.
  if (sup === "relato" || sup === "cronica") for (const r of repetidosPegados(texto)) falta("repetido", r);
  return out;
}

/** Participios y adjetivos que concuerdan con quien se nombra justo después o antes. */
const ADJ = "muert|herid|nacid|llegad|elegid|perdid|enferm|avar|colóric|temeros|solitari|ancian|viud|cansad|dormid|preñad";
const ANTES = new RegExp(`\\b((?:${ADJ})[oa]s?) ([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)`, "gi");
const DESPUES = new RegExp(`\\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)(?: [A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)? (?:es|era|fue|quedó|estaba|está|murió|cayó|volvió) ((?:${ADJ})[oa]s?)\\b`, "g");

/** "Muerto Mirta Raíz", "Selma era avaro": un adjetivo que no concuerda con el sexo de quien nombra. */
export function generoMal(texto: string, sexos: Sexos): string[] {
  const out: string[] = [];
  const mira = (adj: string, nombre: string, trozo: string) => {
    const sx = sexos.get(nombre);
    if (!sx) return;
    const fin = adj.replace(/s$/, "").slice(-1).toLowerCase();
    if ((sx === "mujer" && fin === "o") || (sx === "hombre" && fin === "a")) out.push(trozo);
  };
  for (const m of texto.matchAll(ANTES)) mira(m[1], m[2], m[0]);
  for (const m of texto.matchAll(DESPUES)) mira(m[2], m[1], m[0]);
  return out;
}

/** Quita un conector del comienzo ("Más tarde, ", "Otra vez, ") para comparar frases. */
function sinConector(f: string): string {
  const m = /^[^,]{1,24}, (.+)$/.exec(f);
  const s = m && m[1].length > 12 ? m[1] : f;
  return s.toLowerCase().replace(/[.!?]+$/, "");
}

/** Dos frases seguidas que dicen lo mismo ("Echamos a Edra. Más tarde, echamos a Edra."). */
export function repetidosPegados(parrafo: string): string[] {
  const frases = parrafo.split(/(?<=[.!?])\s+/).filter((f) => f.length > 0);
  const out: string[] = [];
  for (let k = 1; k < frases.length; k++) {
    const a = sinConector(frases[k - 1]);
    const b = sinConector(frases[k]);
    if (a.length >= 16 && (a === b || b.endsWith(a) || a.endsWith(b))) out.push(frases[k]);
  }
  return out;
}
