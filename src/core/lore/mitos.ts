/**
 * Mitos que recuerdan algo (mejora 2 de "Pulir la historia", 25 de diciembre de 2026; decisión en docs/decisiones.md,
 * "Mitos que recuerdan algo").
 *
 *  - `mitoDe`: el mito de un relato. Guarda siempre un detalle verdadero (el nombre, el número o el motivo) y tuerce
 *    otro; puede decir lo contrario de lo que pasó, porque "lo que de verdad pasó" va siempre al lado. El espíritu que
 *    aparece es el de la esfera del tema (o el que nombra el propio hecho).
 *  - `pesoDeLeyenda`, `esLeyenda` y `leyendas`: qué pesó lo bastante para quedar como leyenda. Lo usan el lector
 *    (`Cronica.myths`) y los hilos del relato (para elegir las leyendas de cada colonia, con su tope).
 *
 * Todo se arma al leer, sin azar y sin guardar nada: depende solo de lo que el relato ya guarda (id, hecho, texto,
 * protagonistas, tick, tono), de los nombres (que no cambian) y del linaje y el sexo del protagonista (que tampoco).
 * Así un mismo relato cuenta siempre el mismo mito, y una partida vieja muestra el mito nuevo armado con su misma verdad.
 * No cambia el estado ni el `stateHash`.
 */
import { TICKS_PER_YEAR, dateOf } from "../calendar";
import { Activity, Tier } from "../agents";
import type { Story } from "./state";
import type { Esfera } from "../../content/types";
import { TONOS } from "../../content/tradicion";
import { MITO_INICIO, NUMERO_MITO, TEMAS_MITO, TEMA_DE_CAUSA, TEMA_DE_HECHO, TEMA_DE_TONO, TEMA_POR_TEXTO, type TemaMito } from "../../content/mitos";

/** Lo que el mito necesita de la tradición (la clase Lore lo cumple; las pruebas pueden armar uno a mano). */
export interface FuenteMitos {
  readonly st: { spirits: readonly { n: string }[]; stories: readonly Story[] };
  ownerOf(esfera: Esfera): number;
  maxFidelity(s: Story): number;
  stageOf(fid: number, s?: Story): number;
  readonly ctx: { sim: { names: readonly (string | undefined)[]; people?: unknown; agents?: AgentesLike } };
}

interface AgentesLike {
  count: number;
  tier: ArrayLike<number>;
  activity: ArrayLike<number>;
  nameId: ArrayLike<number>;
}

export type DetalleK = "nombre" | "numero" | "motivo";

export interface Mito {
  /** El mito entero, con su marco ("En los tiempos de antes, …."). */
  texto: string;
  /** Tema del hecho (clave de TEMAS_MITO), o "propio" si el hecho trae su mito escrito (sucesos raros). */
  tema: string;
  /** Índice del espíritu que aparece (−1: ninguno de la colonia). */
  espiritu: number;
  /** El detalle verdadero que guarda y cómo aparece en el texto. */
  verdad: { k: DetalleK; texto: string; valor?: number };
  /** El detalle que torció: de qué a qué. */
  torcido: { k: DetalleK; de: string; a: string } | null;
}

// ---------------------------------------------------------------------------------------------
// Números en letras (lo que dice un viejo junto al fuego)
// ---------------------------------------------------------------------------------------------

const UNIDADES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

/** 0..9999 en letras ("cuarenta", "ciento diez", "mil doscientos"); más, en cifras. */
export function enLetras(n: number): string {
  n = Math.trunc(n);
  if (n < 0 || n > 9999) return String(n);
  if (n < 30) return UNIDADES[n];
  if (n < 100) {
    const u = n % 10;
    return u ? `${DECENAS[Math.trunc(n / 10)]} y ${UNIDADES[u]}` : DECENAS[n / 10];
  }
  if (n === 100) return "cien";
  if (n < 1000) {
    const r = n % 100;
    return r ? `${CENTENAS[Math.trunc(n / 100)]} ${enLetras(r)}` : CENTENAS[n / 100];
  }
  const m = Math.trunc(n / 1000);
  const r = n % 1000;
  const miles = m === 1 ? "mil" : `${enLetras(m)} mil`;
  return r ? `${miles} ${enLetras(r)}` : miles;
}

const PALABRA_NUM: Readonly<Record<string, number>> = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100 };

// ---------------------------------------------------------------------------------------------
// El tema, el espíritu y los detalles
// ---------------------------------------------------------------------------------------------

/** Causa de una muerte, como la escribe la tradición ("Mirta Raíz murió de sed."). */
function causaDe(x: string): string | null {
  const m = /murió de (.+?)\.?$/.exec(x);
  return m ? m[1] : null;
}

/** Tema del relato (clave de TEMAS_MITO). Determinista: solo lee lo guardado. */
export function temaDe(s: Story): string {
  if (s.e === "muerte") {
    const c = causaDe(s.x);
    return (c && TEMA_DE_CAUSA[c]) || "muerte";
  }
  const porId = TEMA_DE_HECHO[s.e];
  if (porId) {
    const t = TEMAS_MITO[porId];
    if (!t.extrae || t.extrae.test(s.x)) return porId;
    // Sin lo que hay que sacar del texto: el mismo tema sin huecos propios, o el del tono.
    if (porId === "obra") return "obraSinNombre";
    if (porId === "sueno") return "suenoSinTexto";
  }
  for (const [re, t] of TEMA_POR_TEXTO) if (re.test(s.x) && (!TEMAS_MITO[t].extrae || TEMAS_MITO[t].extrae!.test(s.x))) return t;
  return TEMA_DE_TONO[TONOS[s.to] ?? "asombro"];
}

/** Espíritu del relato: el que nombra el propio hecho, o el dueño de la esfera de su tema. −1 si la colonia no tiene. */
export function espirituDe(f: FuenteMitos, s: Story): number {
  const sp = f.st.spirits;
  if (sp.length === 0) return -1;
  for (const txt of [s.x, s.ti]) for (let k = 0; k < sp.length; k++) if (sp[k].n && new RegExp(`(^|[^\\p{L}])${sp[k].n}([^\\p{L}]|$)`, "u").test(txt)) return k;
  return f.ownerOf(TEMAS_MITO[temaDe(s)].esfera);
}

interface PeopleLike {
  count: number;
  born?: ArrayLike<number>;
  sex: ArrayLike<number>;
  mother: ArrayLike<number>;
  father: ArrayLike<number>;
}

function peopleOf(f: FuenteMitos): PeopleLike | null {
  const p = f.ctx.sim.people as Partial<PeopleLike> | undefined;
  return p && p.sex && p.mother && p.father && typeof p.count === "number" ? (p as PeopleLike) : null;
}

/** Hash entero pequeño y estable (para elegir sin azar). */
const mezcla = (a: number, b: number) => (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)) >>> 0;

const VOCAL_DERIVA: Readonly<Record<string, string>> = { a: "o", e: "i", i: "e", o: "u", u: "o", á: "ó", é: "í", í: "é", ó: "ú", ú: "ó", A: "O", E: "I", I: "E", O: "U", U: "O", Á: "Ó", É: "Í", Í: "É", Ó: "Ú", Ú: "Ó" };

/** El nombre como queda tras pasar de boca en boca: cambia su primera vocal ("Gaspar" → "Gospar", "Mirta" → "Merta"). */
export function derivaNombre(n: string): string {
  for (let i = 0; i < n.length; i++) {
    const v = VOCAL_DERIVA[n[i]];
    if (v) return n.slice(0, i) + v + n.slice(i + 1);
  }
  return `${n}o`;
}

interface Quien {
  nombre: string;
  fem: boolean;
}

/** El héroe del origen: a quien se le atribuye lo que se está olvidando. */
export interface Heroe extends Quien {
  persona: number;
}

/** El número del hecho: el nivel o la cuenta que dice su texto, o si no, el año. */
function numeroDe(s: Story): { k: keyof typeof NUMERO_MITO; n: number } {
  const niv = /\bnivel (\d+)/.exec(s.x);
  if (niv) return { k: "nivel", n: Number(niv[1]) };
  const almas = /\b(\d+|[a-záéíóú]+) (almas|bocas)\b/i.exec(s.x) ?? /^hito_([a-z]+)_bocas$/.exec(s.e);
  if (almas) {
    const w = almas[1].toLowerCase();
    const n = /^\d+$/.test(w) ? Number(w) : PALABRA_NUM[w];
    if (n) return { k: "almas", n };
  }
  return { k: "anio", n: dateOf(s.t).year };
}

function fraseNumero(k: keyof typeof NUMERO_MITO, n: number): string {
  const f = NUMERO_MITO[k];
  return n === 1 ? f.uno : f.varios.replace("{n}", enLetras(n));
}

/** El número torcido: crece (por diez, o por siete si ya era grande), como crecen los números junto al fuego. */
function numeroTorcido(n: number, sal: number): number {
  return n >= 20 || sal % 3 === 0 ? n * 7 : n * 10;
}

function llenar(tpl: string, v: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
}

// ---------------------------------------------------------------------------------------------
// El mito
// ---------------------------------------------------------------------------------------------

/**
 * El mito del relato: un detalle verdadero y otro torcido, con el espíritu de su tema. `null` si el relato ya nació como
 * mito (`m`) o trae su mito escrito (`my`, los sucesos raros y los antepasados: ya recuerdan su propio hecho).
 */
export function mitoDe(f: FuenteMitos, s: Story, heroe?: Heroe | null, variante = 0): Mito | null {
  if (s.m) return null;
  const e = espirituDe(f, s);
  const eName = f.st.spirits[e]?.n ?? "la montaña";
  if (s.my) return { texto: `${MITO_INICIO}${s.my}.`, tema: "propio", espiritu: e, verdad: { k: "motivo", texto: s.my }, torcido: null };
  const temaId = temaDe(s);
  const tema: TemaMito = TEMAS_MITO[temaId];
  const h = mezcla(s.id, s.t);
  const names = f.ctx.sim.names;
  const pe = peopleOf(f);
  const p0 = s.p[0];
  const full = p0 !== undefined && p0 >= 0 ? names[p0] : undefined;
  const quien: Quien | null = full ? { nombre: full.split(" ")[0], fem: pe && p0 < pe.count ? pe.sex[p0] === 0 : /a$/.test(full.split(" ")[0]) } : null;
  // Qué se tuerce: con persona, el motivo la mitad de las veces y el nombre o el número la otra mitad; sin ella, el
  // motivo o el número.
  const r = h % 4;
  // Lo que cae en el hueco del medio se le atribuye al héroe del origen (Vansina): se tuerce el nombre.
  const alHeroe = !!heroe && heroe.persona !== p0;
  const tw: DetalleK = alHeroe ? "nombre" : quien ? (r < 2 ? "motivo" : r === 2 ? "nombre" : "numero") : r < 2 ? "motivo" : "numero";
  const num = numeroDe(s);
  const vars: Record<string, string> = { e: eName };
  // Huecos propios del texto del hecho ({obra}, {origen}, {costumbre}).
  if (tema.extrae) {
    const m = tema.extrae.exec(s.x);
    if (m) {
      if (temaId === "obra") vars.obra = `«${m[1]}»`;
      else {
        vars.origen = m[1];
        vars.costumbre = m[2];
      }
    }
  }
  const genero = (q: Quien) => {
    vars.o = q.fem ? "a" : "o";
    vars.el = q.fem ? "la" : "el";
    vars.lo = q.fem ? "la" : "lo";
    vars.un = q.fem ? "una" : "un";
    vars.del = q.fem ? "de la" : "del";
  };
  let verdad: Mito["verdad"];
  let torcido: Mito["torcido"] = null;
  let cuerpo: string;
  let clausula = "";
  if (tw === "motivo") {
    // El motivo se tuerce (a veces al revés); queda verdadero el nombre o, sin persona, el número.
    const lista = quien ? tema.torcidoP : tema.torcidoS;
    cuerpo = lista[(s.id + variante) % lista.length];
    if (quien) {
      genero(quien);
      vars.quien = quien.nombre;
      verdad = { k: "nombre", texto: quien.nombre };
    } else {
      clausula = fraseNumero(num.k, num.n);
      verdad = { k: "numero", texto: clausula, valor: num.n };
    }
    torcido = { k: "motivo", de: tema.clave, a: "otro motivo" };
  } else {
    // El motivo queda verdadero; se tuerce el nombre o el número.
    const lista = quien || alHeroe ? tema.fielP : tema.fielS;
    cuerpo = lista[(s.id + variante) % lista.length];
    verdad = { k: "motivo", texto: tema.clave };
    if (alHeroe) {
      const otro: Quien = { nombre: `${heroe!.nombre}, ${heroe!.fem ? "la" : "el"} de los primeros`, fem: heroe!.fem };
      genero(otro);
      vars.quien = otro.nombre;
      torcido = { k: "nombre", de: quien?.nombre ?? "los de entonces", a: heroe!.nombre };
    } else if (tw === "nombre" && quien) {
      const padre = pe && p0 < pe.count ? pe.father[p0] - 1 : -1;
      const madre = pe && p0 < pe.count ? pe.mother[p0] - 1 : -1;
      const pariente = (h >> 3) % 2 === 0 ? (madre >= 0 ? madre : padre) : padre >= 0 ? padre : madre;
      const pn = pariente >= 0 ? names[pariente]?.split(" ")[0] : undefined;
      // El hecho se lo quedó el padre o la madre (si se sabe), o el nombre se gastó de tanto contarlo.
      const otro: Quien = pn && pn !== quien.nombre ? { nombre: pn, fem: pariente === madre } : { nombre: derivaNombre(quien.nombre), fem: quien.fem };
      genero(otro);
      vars.quien = otro.nombre;
      torcido = { k: "nombre", de: quien.nombre, a: otro.nombre };
    } else {
      if (quien) {
        genero(quien);
        vars.quien = quien.nombre;
      }
      const n2 = numeroTorcido(num.n, h);
      clausula = fraseNumero(num.k, n2);
      torcido = { k: "numero", de: fraseNumero(num.k, num.n), a: clausula };
    }
  }
  let texto = llenar(cuerpo, vars);
  if (clausula) texto = `${clausula}, ${texto}`;
  return { texto: `${MITO_INICIO}${texto}.`, tema: temaId, espiritu: e, verdad, torcido };
}

// ---------------------------------------------------------------------------------------------
// Qué se vuelve leyenda
// ---------------------------------------------------------------------------------------------

/** Peso desde el que un relato deformado se cuenta como leyenda. */
export const UMBRAL_LEYENDA = 3;

/**
 * Cuánto pesó un relato (0 = nada). Suma lo importante (importancia 3), las muertes y los sucesos raros, y lo muy contado;
 * resta lo que repite un hecho ya contado antes (el segundo "Algo brilla en la roca") y los sueños sueltos. Los mitos de
 * origen de los espíritus no cuentan aquí: van con su espíritu.
 */
export function pesoDeLeyenda(f: FuenteMitos, s: Story): number {
  if (s.m) return 0;
  if (s.a) return UMBRAL_LEYENDA + 4; // lo de los antepasados: la primera leyenda del pueblo, encabeza los orígenes
  let w = s.i >= 3 ? 3 : 1;
  if (s.fam === "muerte" || s.fam === "rareza") w += 2;
  if (s.fam === "mito") w -= 1;
  w += Math.min(2, Math.floor(s.n / 40));
  if (s.fam !== "muerte" && f.st.stories.some((o) => o !== s && o.e === s.e && (o.t < s.t || (o.t === s.t && o.id < s.id)))) w -= 2;
  return Math.max(0, w);
}

/** ¿El relato ya es leyenda? Pesó lo bastante y ya se deformó al contarse (no es la versión fiel). */
export function esLeyenda(f: FuenteMitos, s: Story): boolean {
  return f.stageOf(f.maxFidelity(s), s) >= 1 && pesoDeLeyenda(f, s) >= UMBRAL_LEYENDA;
}

/**
 * Las leyendas de la colonia, de la que más pesó a la que menos (a igual peso, la más vieja). Con `tope`, solo las
 * primeras: los hilos del relato eligen así las pocas que guarda cada colonia.
 */
export function leyendas(f: FuenteMitos, tope?: number): Story[] {
  const out = f.st.stories.filter((s) => !s.m && esLeyenda(f, s));
  out.sort((a, b) => pesoDeLeyenda(f, b) - pesoDeLeyenda(f, a) || a.t - b.t || a.id - b.id);
  return tope === undefined ? out : out.slice(0, tope);
}

// ---------------------------------------------------------------------------------------------
// Olvidar como olvida un pueblo (idea 3 de "Juegos que arman su propia historia", aprobada el 25 de diciembre de 2026)
// ---------------------------------------------------------------------------------------------

/**
 * Un pueblo sin escritura recuerda mucho del origen y de lo que vieron los vivos, y casi nada de lo de en medio (el
 * "hueco que flota" de Jan Vansina). Las leyendas se ordenan en tres partes:
 *  - "origen": lo de los dos primeros años (la llegada, el primer invierno) y el relato de los antepasados;
 *  - "vivos": lo que vio con sus ojos alguien que todavía vive (nacido antes del hecho);
 *  - "olvidando": lo de en medio, que ya nadie vio. Se le atribuye al héroe del origen y solo quedan las que más pesaron.
 * Mientras vivan los fundadores no hay hueco; con cada generación que muere, lo de los vivos pasa al medio y la lista se
 * acorta sola. Solo lee: quién vive se toma de los colonos (sin `metrics.refresh`, que cambia cuándo se barre el mapa).
 */
export type ParteLeyenda = "origen" | "vivos" | "olvidando";

/** Años del origen: lo de los dos primeros años (la llegada y el primer invierno, que llega al empezar el segundo). */
export const ORIGEN_ANIOS = 2;
/** Cuántas leyendas guarda cada parte: unas ocho en total (decisión de David, 25 de diciembre de 2026). */
export const TOPE_PARTE: Readonly<Record<ParteLeyenda, number>> = { origen: 3, vivos: 4, olvidando: 2 };

/** Nacimiento (tick) de cada vivo detallado. Los fundadores nacieron antes de la colonia. */
function nacimientosVivos(f: FuenteMitos): number[] {
  const ag = f.ctx.sim.agents;
  const pe = peopleOf(f);
  if (!ag || !pe?.born) return [];
  const out: number[] = [];
  for (let i = 0; i < ag.count; i++) {
    const p = ag.nameId[i];
    if (ag.tier[i] === Tier.Detailed && ag.activity[i] !== Activity.Dead && p >= 0 && p < pe.count) out.push(pe.born[p]);
  }
  return out;
}

/** Parte de la memoria del pueblo a la que va un relato. `nacidos`: lo de `nacimientosVivos` (para no rearmarlo). */
export function parteDe(f: FuenteMitos, s: Story, nacidos: readonly number[] = nacimientosVivos(f)): ParteLeyenda {
  if (s.a || s.t < ORIGEN_ANIOS * TICKS_PER_YEAR) return "origen";
  for (const b of nacidos) if (b <= s.t) return "vivos";
  return "olvidando";
}

/** El héroe del origen: el protagonista de la leyenda del origen que más pesó (null si el origen no tiene nombres). */
export function heroeDelOrigen(f: FuenteMitos): Heroe | null {
  const names = f.ctx.sim.names;
  const pe = peopleOf(f);
  let best: Story | null = null;
  let bw = -1;
  for (const s of f.st.stories) {
    const p = s.p[0];
    if (s.m || s.a || p === undefined || p < 0 || !names[p] || s.t >= ORIGEN_ANIOS * TICKS_PER_YEAR) continue;
    const w = pesoDeLeyenda(f, s);
    if (w > bw || (w === bw && best && (s.t < best.t || (s.t === best.t && s.id < best.id)))) {
      best = s;
      bw = w;
    }
  }
  if (!best) return null;
  const p = best.p[0];
  const nombre = names[p]!.split(" ")[0];
  return { persona: p, nombre, fem: pe && p < pe.count ? pe.sex[p] === 0 : /a$/.test(nombre) };
}

export interface MemoriaDelPueblo {
  origen: Story[];
  vivos: Story[];
  olvidando: Story[];
  /** A quién se le atribuye lo que se está olvidando. */
  heroe: Heroe | null;
}

/**
 * Las leyendas que quedan y en qué parte (unas ocho: TOPE_PARTE). Es la regla única de qué recuerda la colonia: la usan
 * el lector (Leyendas en tres partes) y los hilos del relato en vez de un tope propio.
 */
export function memoriaDelPueblo(f: FuenteMitos): MemoriaDelPueblo {
  const nacidos = nacimientosVivos(f);
  const m: MemoriaDelPueblo = { origen: [], vivos: [], olvidando: [], heroe: heroeDelOrigen(f) };
  for (const s of leyendas(f)) {
    const parte = parteDe(f, s, nacidos);
    const lista = parte === "origen" ? m.origen : parte === "vivos" ? m.vivos : m.olvidando;
    if (lista.length < TOPE_PARTE[parte]) lista.push(s);
  }
  return m;
}

/**
 * El mito de un relato según la parte de la memoria en que cayó (lo del medio, atribuido al héroe del origen). `variante`
 * elige otra frase del mismo tema: el lector la usa para que dos leyendas de una colonia no digan lo mismo.
 */
export function mitoEnMemoria(f: FuenteMitos, s: Story, variante = 0): Mito | null {
  return mitoDe(f, s, parteDe(f, s) === "olvidando" ? heroeDelOrigen(f) : null, variante);
}
