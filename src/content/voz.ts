/**
 * "Una sola voz" (2026-12-25): ayudas para que lo que se cuenta suene como alguien viejo junto al fuego. Cuentas en
 * letras, y el paso a pasado de las frases que nacen en presente para una carta o la barra y después entran a la
 * crónica. La revisión automática que lo vigila está en `src/core/testing/voz.ts`.
 */

const UNIDADES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];

/** Un número en letras hasta 99 ("dieciocho", "cuarenta y dos"); en cifras desde 100. `fem`: "una", "veintiuna". */
export function enLetras(n: number, fem = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  let s = n < 30 ? UNIDADES[n] : DECENAS[Math.floor(n / 10)] + (n % 10 ? ` y ${UNIDADES[n % 10]}` : "");
  if (fem) s = s.replace(/uno$/, "una").replace(/veintiuno$/, "veintiuna");
  return s;
}

/** "una vez", "dieciocho veces". */
export function vecesEnLetras(n: number): string {
  return n === 1 ? "una vez" : `${enLetras(n, true)} veces`;
}

/** Cuántos de algo, en letras y con su plural ("un herido", "tres heridos"). */
export function cuantos(n: number, uno: string, varios: string, fem = false): string {
  if (n === 1) return `${fem ? "una" : "un"} ${uno}`;
  return `${enLetras(n, fem)} ${varios}`;
}

/** Verbos en presente que las cartas y la barra dicen y la crónica cuenta en pasado (palabra entera). */
const PASADO: Readonly<Record<string, string>> = {
  es: "era", son: "eran", está: "estaba", están: "estaban", hay: "había", tiene: "tenía", tienen: "tenían",
  tenemos: "teníamos", vive: "vivía", viven: "vivían", lleva: "llevaba", llevan: "llevaban", sigue: "seguía",
  siguen: "seguían", guarda: "guardaba", guardan: "guardaban", pelean: "peleaban", peleamos: "peleábamos",
  mata: "mataba", matan: "mataban", arrasa: "arrasaba", marcha: "marchaba", marchan: "marchaban", saben: "sabían",
  sabe: "sabía", falta: "faltaba", faltan: "faltaban", admira: "admiraba", busca: "buscaba", ansían: "ansiaban",
  pasamos: "pasábamos", dependen: "dependían", damos: "dábamos", cargan: "cargaban", recuerdan: "recordaban",
  desconfían: "desconfiaban", venera: "veneraba", chocan: "chocaban", responde: "respondía", reza: "rezaba",
  afilan: "afilaban", miran: "miraban", sobra: "sobraba", sostiene: "sostenía", quieren: "querían", quiere: "quería",
  puede: "podía", pueden: "podían", tose: "tosía", duerme: "dormía", corre: "corría", pudre: "pudría", respira: "respiraba",
};

/**
 * La frase en pasado, palabra por palabra ("Vieron lo que tenemos" → "Vieron lo que teníamos"). Solo para frases
 * escritas en este juego, cortas y de un solo tiempo (las causas de una carta, un rumor); respeta la mayúscula.
 */
export function aPasado(frase: string): string {
  return frase.replace(/[A-Za-zÁÉÍÓÚÑáéíóúñ]+/g, (w) => {
    const p = PASADO[w.toLowerCase()];
    if (!p) return w;
    return w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase() ? p[0].toUpperCase() + p.slice(1) : p;
  });
}

/**
 * El título de un relato sin sus datos de desempate ("La montaña se sacude (Doran, año 3)" → "La montaña se sacude"):
 * así se dice en una carta o en la barra. Mismo patrón que `baseTitle` de `src/core/cronica/texto.ts`.
 */
export function tituloSinDatos(ti: string): string {
  return ti.replace(/ \((?:[^()]*?, )?(?:(?:primavera|verano|otoño|invierno) del )?año \d+\)(?: · \d+)?$/, "");
}

/** Presente → pretérito para los momentos de primera vez ("{n} abre la primera carbonera" → "abrió"). */
const PRETERITO: Readonly<Record<string, string>> = {
  saca: "sacó", dice: "dijo", talla: "talló", abre: "abrió", echa: "echó", raja: "rajó", lleva: "llevó", ve: "vio",
  rompe: "rompió", sale: "salió", guarda: "guardó", hace: "hizo", engancha: "enganchó", sube: "subió", muele: "molió",
  cierra: "cerró", pone: "puso", corta: "cortó", enciende: "encendió", prende: "prendió", mueve: "movió", tira: "tiró",
  levanta: "levantó", cava: "cavó", lee: "leyó", escribe: "escribió", cose: "cosió", forja: "forjó", funde: "fundió",
};

/** El momento de primera vez (en presente, para la tira de la pantalla) contado en pretérito para la crónica. */
export function aPreterito(frase: string): string {
  const k = frase.indexOf(" que "); // lo que alguien dice ("dice que la sangre no se saca") queda como lo dijo
  const cab = k >= 0 ? frase.slice(0, k) : frase;
  return cab.replace(/[a-záéíóúñ]+/g, (w) => PRETERITO[w] ?? w) + (k >= 0 ? frase.slice(k) : "");
}

/** La cosa sin el nombre propio que lleva entre comillas ("pico de obsidiana «Gorum» («el duro»)" → "pico de obsidiana"). */
export function sinNombre(cosa: string): string {
  return cosa.replace(/\s*\(«[^»]*»\)/g, "").replace(/\s*«[^»]*»/g, "").trim();
}

/**
 * La primera de las frases que cabe en `max` letras, para no cortar una frase a la mitad (ni unas comillas). Si
 * ninguna cabe, la última, cortada en una palabra entera y con "…".
 */
export function cabe(max: number, ...opciones: string[]): string {
  for (const o of opciones) if (o.length <= max) return o;
  const u = opciones[opciones.length - 1] ?? "";
  const corte = u.slice(0, max - 1);
  const k = corte.lastIndexOf(" ");
  return `${(k > max / 2 ? corte.slice(0, k) : corte).replace(/[\s,;:«(]+$/, "")}…`;
}

/** La edad con su palabra: "menos de un año", "un año", "7 años". */
export function edadEnAnios(n: number): string {
  return n < 1 ? "menos de un año" : n === 1 ? "un año" : `${n} años`;
}
