/**
 * Hilos del Relato (mejora 1 de "pulir la historia", aprobada por David el 2026-12-25; decisión "La historia por
 * hilos" en docs/decisiones.md). Los hechos que comparten una persona, una bestia, un clan o una desgracia se cuentan
 * juntos, de principio a fin, en vez de como frases sueltas. Todo se DEDUCE AL LEER del registro (nada se guarda por
 * hilo): leer no cambia la partida y una partida vieja tiene sus hilos igual.
 *
 *   contextoDe(st)                 lo que hace falta una vez por versión: las hambrunas, los nombres de las bestias y
 *                                  los clanes que salen en el registro.
 *   clavesDe(...)                  los hilos posibles de un hecho ("bestia:Gojok", "persona:12", "hambre:3600",
 *                                  "clan:Doku", "desgracia:derrumbe", "sociedad").
 *   hilosDelCapitulo(...)          el hilo grande y uno o dos menores de un capítulo, con lo de antes y lo de después.
 *   hiloDe(...)                    el hilo principal de un hecho (HechoView.hilo, para la pantalla y las cartas).
 *   caidaDatos(...)                lo que el último hilo de una colonia caída necesita (mejora 3).
 *
 * Determinista y en enteros: solo lee el registro y People.
 */
import { DEATH_CAUSES, type People } from "../people/people";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "./api";
import { NONE, type HechoStore } from "./store";

const DIA = TICKS_PER_DAY;
const CAUSA_HAMBRE = (DEATH_CAUSES as readonly string[]).indexOf("hambre");
const CAUSA_HERIDAS = (DEATH_CAUSES as readonly string[]).indexOf("sus heridas");
/** Sequías, parte 5: la muerte por un mal durante una sequía va en su hilo (con el hambre llegan los males). */
const CAUSA_ENFERMEDAD = (DEATH_CAUSES as readonly string[]).indexOf("enfermedad");
const CAUSA_VEJEZ = (DEATH_CAUSES as readonly string[]).indexOf("vejez");
/** Una muerte por heridas se ata al golpe que la antecede a esta distancia o menos. */
const ATA_HERIDA = 40 * DIA;
/** Lo que pasa en estos días tras una muerte del hilo y nombra a su familia (la herencia, el rito) va con ella. */
const DIAS_DESPUES = 10 * DIA;
/** La hueste de la defensa que llega a esta distancia de la entrada de una bestia es la bestia. */
const DIAS_BESTIA_HUESTE = 5 * DIA;
/** Hilos por capítulo: el grande y hasta dos menores. */
export const HILOS_POR_CAPITULO = 3;
/** Peso mínimo de un hilo menor (un par de hechos notables). */
const PESO_MENOR = 60;

export type HiloK = "bestia" | "persona" | "hambre" | "clan" | "desgracia" | "sociedad" | "caos" | "sequia";

export interface ContextoHilos {
  /** Hambrunas: desde, hasta (Infinity si sigue) y su clave. */
  hambres: { t0: number; t1: number; key: string }[];
  /** Nombres de las bestias (las Grandes y lo que hiere con nombre propio). */
  bestias: string[];
  /** Clanes que salen en el registro (llegadas, visitas, partidas). */
  clanes: string[];
  /**
   * Sequías (src/core/sequia, parte 1): desde, hasta (Infinity si sigue) y su clave "sequia:<tick de inicio>". El hambre
   * que cae dentro de una sequía va en su hilo: la sequía es UN hilo, no hechos sueltos. Opcional: contextos armados a mano.
   */
  sequias?: { t0: number; t1: number; key: string }[];
}

export interface Hilo {
  key: string;
  k: HiloK;
  /** El nombre del hilo para el texto: la bestia, el clan, la persona (PersonId en `p`). */
  quien: string;
  p?: number;
  /** Filas del capítulo, en orden. */
  rows: number[];
  /** Hechos del hilo antes y después del capítulo (los de después solo si el capítulo está cerrado). */
  antes: number;
  despues: number;
  peso: number;
  /** ¿Lo cierra un hecho del propio hilo? (la muerte de su persona, el fin del hambre, la muerte de la bestia) */
  cerrado: boolean;
}

/** Familias de desgracia por el id del hecho (las mismas palabras que historia/caida.ts `familiaDe`). */
function desgracia(s: string): string | null {
  if (/fuego|incendio|llamas|quema/.test(s)) return "fuego";
  if (/cisma/.test(s)) return "cisma";
  if (/rabieta|furia|jarras/.test(s)) return "crisis";
  if (s.startsWith("agua:anega") || s.startsWith("agua:crecida") || /acuifero|crecida/.test(s)) return "agua";
  if (/derrumbe/.test(s)) return "derrumbe";
  // Salas equipadas, parte 4: la pieza con nombre que se llevó el agua o se rompió en una pelea (la del fuego ya cae arriba).
  if (s === "sala:perdida:agua") return "agua";
  if (s === "sala:perdida:pelea") return "crisis";
  if (s.startsWith("peste:")) return "plaga";
  if (/^mal:|enfermeria:mal|contagio/.test(s)) return "peste";
  return null;
}

const NOMBRE_BESTIA = /^(.+?) (?:entró|volvió|rondó|despertó|murió|dejó|arrasó|nació|bajó|se fue|salió|cayó)(?=[\s.,;:]|$)/;

export function contextoDe(st: HechoStore): ContextoHilos {
  const hambres: ContextoHilos["hambres"] = [];
  const bestias = new Set<string>();
  const clanes = new Set<string>();
  const sequias: { t0: number; t1: number; key: string }[] = [];
  let open = -1;
  for (let r = 0; r < st.len; r++) {
    const k = st.k[r];
    if (k === HechoTipo.Hambre) {
      if (st.n[r] === 0 || st.n[r] === NONE) open = open >= 0 ? open : st.t[r] - 3 * DIA;
      else {
        const t0 = open >= 0 ? open : st.t[r] - st.n[r] * DIA;
        hambres.push({ t0, t1: st.t[r], key: `hambre:${t0}` });
        open = -1;
      }
    } else if (k === HechoTipo.Ataque) {
      const s = st.getStr(st.s[r]);
      if (s && esNombrePropio(s)) bestias.add(s);
    } else if (k === HechoTipo.Otro) {
      const s = st.getStr(st.s[r]) ?? "";
      if (s === "sequia:empieza" && st.n[r] !== NONE) sequias.push({ t0: st.n[r], t1: Infinity, key: `sequia:${st.n[r]}` });
      else if (s === "sequia:fin" && st.n[r] !== NONE) {
        const q = sequias.find((x) => x.t0 === st.n[r]);
        if (q) q.t1 = st.t[r];
      }
      if (s.startsWith("bestia:")) {
        const m = NOMBRE_BESTIA.exec(st.getStr(st.x[r]) ?? "");
        if (m && esNombrePropio(m[1])) bestias.add(m[1]);
      }
    } else if ((k === HechoTipo.Llegada || k === HechoTipo.Partida) && st.s[r] >= 0) clanes.add(st.getStr(st.s[r])!);
  }
  if (open >= 0) hambres.push({ t0: open, t1: Infinity, key: `hambre:${open}` });
  // Los nombres largos primero (que "Gojok la Vieja" no se tome por "Gojok").
  return { hambres, sequias, bestias: [...bestias].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)), clanes: [...clanes].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)) };
}

/** "Un garrón", "las fieras" no son nombres; "Gojok" sí. */
function esNombrePropio(s: string): boolean {
  return /^[A-ZÁÉÍÓÚÑ]/.test(s) && !/^(Un|Una|Unos|Unas|El|La|Los|Las|Alguien|Algo) /.test(s);
}

/** ¿El hecho puede ser parte de un hilo? (nacimientos, saberes, obras comunes y rutina, no). */
export function elegible(st: HechoStore, r: number): boolean {
  const k = st.k[r];
  switch (k) {
    case HechoTipo.Muerte:
    case HechoTipo.Ataque:
    case HechoTipo.Hambre:
    case HechoTipo.SaberPerdido:
    case HechoTipo.Crisis:
      return true;
    case HechoTipo.Carta:
      return st.n[r] === NONE; // la respuesta va con su carta
    case HechoTipo.Otro: {
      const s = st.getStr(st.s[r]) ?? "";
      return !s.startsWith("uso:") && !s.startsWith("edad:escrito") && s !== "antes:origen";
    }
    case HechoTipo.Llegada:
    case HechoTipo.Partida:
      return st.s[r] >= 0;
    case HechoTipo.Obra:
      return st.i[r] >= 3;
    default:
      return false;
  }
}

function hambreEn(cx: ContextoHilos, t: number): string | null {
  for (const h of cx.hambres) if (t >= h.t0 && t <= h.t1) return h.key;
  return null;
}

/** La sequía en curso en el tick t (su clave), o null. */
function sequiaEn(cx: ContextoHilos, t: number): string | null {
  for (const q of cx.sequias ?? []) if (t >= q.t0 && t <= q.t1) return q.key;
  return null;
}

/** El golpe con nombre (bestia) que antecede a una muerte por heridas de p, o null. */
function golpeDe(st: HechoStore, cx: ContextoHilos, r: number, p: number): string | null {
  for (let q = r - 1; q >= 0 && st.t[r] - st.t[q] <= ATA_HERIDA; q--) {
    if (st.k[q] !== HechoTipo.Ataque || st.a[q] !== p) continue;
    const s = st.getStr(st.s[q]);
    return s && cx.bestias.includes(s) ? `bestia:${s}` : null;
  }
  return null;
}

function bestiaEn(cx: ContextoHilos, x: string): string | null {
  for (const b of cx.bestias) if (x.includes(b)) return b;
  return null;
}

/** Los hilos posibles de un hecho, del más fuerte al más débil (el primero es su hilo principal). */
export function clavesDe(st: HechoStore, cx: ContextoHilos, r: number): string[] {
  const out: string[] = [];
  const k = st.k[r];
  const s = st.getStr(st.s[r]) ?? "";
  const x = st.getStr(st.x[r]) ?? "";
  const a = st.a[r];
  const b = st.b[r];
  const t = st.t[r];
  switch (k) {
    case HechoTipo.Hambre: {
      const q = sequiaEn(cx, t);
      if (q) out.push(q);
      const h = hambreEn(cx, t);
      if (h) out.push(h);
      break;
    }
    case HechoTipo.Muerte: {
      if (st.n[r] === CAUSA_HAMBRE) {
        const q = sequiaEn(cx, t);
        if (q) out.push(q);
        const h = hambreEn(cx, t);
        if (h) out.push(h);
      } else if (st.n[r] === CAUSA_ENFERMEDAD) {
        const q = sequiaEn(cx, t);
        if (q) out.push(q);
      } else if (st.n[r] === CAUSA_HERIDAS && a >= 0) {
        const g = golpeDe(st, cx, r, a);
        // Si no hubo golpe anotado, la causa guardada dice quién hirió ("Lo hirió Gojok…").
        const n = g ? null : bestiaEn(cx, st.getStr(st.w[r]) ?? "");
        if (g) out.push(g);
        else if (n) out.push(`bestia:${n}`);
      }
      break;
    }
    case HechoTipo.Ataque:
      if (cx.bestias.includes(s)) out.push(`bestia:${s}`);
      break;
    case HechoTipo.SaberPerdido: {
      // El saber que se fue con un muerto va con el muerto.
      for (let q = r - 1; q >= 0 && t - st.t[q] <= DIA; q--)
        if (st.k[q] === HechoTipo.Muerte && st.a[q] >= 0) {
          out.push(...clavesDe(st, cx, q), `persona:${st.a[q]}`);
          break;
        }
      break;
    }
    case HechoTipo.Llegada:
    case HechoTipo.Partida:
      if (s) out.push(`clan:${s}`);
      break;
    default: {
      // Los sucesos que abren y cierran (caos/sorpresas.ts): s = "caos:<familia>[:cierra]", n = tick de apertura.
      const sorpresa = /^caos:(suda|gran|caravana|pieza)(?::|$)/.exec(s);
      if (sorpresa && st.n[r] !== NONE) out.push(`caos:${sorpresa[1]}:${st.n[r]}`);
      // La sequía (sequia/index.ts): s = "sequia:<qué>", n = tick de inicio. Las partes 2 a 4 suman sus hechos así.
      if (s.startsWith("sequia:") && st.n[r] !== NONE) out.push(`sequia:${st.n[r]}`);
      if (s.startsWith("bestia:")) {
        const n = bestiaEn(cx, x);
        if (n) out.push(`bestia:${n}`);
      } else if (s.startsWith("defensa:")) {
        // La hueste que llega días después de que una bestia entró es esa bestia (la defensa la cuenta como hueste).
        for (let q = r - 1; q >= 0 && t - st.t[q] <= DIAS_BESTIA_HUESTE; q--) {
          if (st.k[q] !== HechoTipo.Otro || st.getStr(st.s[q]) !== "bestia:llegada") continue;
          const n = bestiaEn(cx, st.getStr(st.x[q]) ?? "");
          if (n) out.push(`bestia:${n}`);
          break;
        }
      } else if (s.startsWith("sociedad:") || s.startsWith("ley")) out.push("sociedad");
      else if (/^(trato|exterior|campana|guerra|comercio|liga|mercader):/.test(s)) {
        // El clan nombrado como clan ("los Doku", "de los Doku"), no el apellido de alguien que vive aquí.
        for (const c of cx.clanes)
          if (new RegExp(`(?:los|clan) ${c}`).test(x)) {
            out.push(`clan:${c}`);
            break;
          }
      }
      const d = desgracia(s);
      if (d) out.push(`desgracia:${d}`);
      if (out.length === 0) {
        const n = x ? bestiaEn(cx, x) : null;
        if (n) out.push(`bestia:${n}`);
        const h = /hambre|semilla|despensa/.test(s + x) ? hambreEn(cx, t) : null;
        if (h) out.push(h);
      }
    }
  }
  if (a >= 0) out.push(`persona:${a}`);
  if (b >= 0 && b !== a) out.push(`persona:${b}`);
  return [...new Set(out)];
}

/** El hilo principal de un hecho, o undefined. */
export function hiloDe(st: HechoStore, cx: ContextoHilos, r: number): string | undefined {
  if (!elegible(st, r)) return undefined;
  return clavesDe(st, cx, r)[0];
}

function tipoDe(key: string): HiloK {
  return key.slice(0, key.indexOf(":") < 0 ? key.length : key.indexOf(":")) as HiloK;
}

/** Peso de un hecho dentro de un hilo: los notables mucho; los menores (la bestia que entra) poco. */
function pesoFila(st: HechoStore, r: number): number {
  const i = st.i[r];
  let w = i >= 2 ? i * i * 10 : 2;
  if (st.k[r] === HechoTipo.Muerte && st.n[r] !== CAUSA_VEJEZ) w += 40;
  return w;
}

/**
 * El hilo grande y hasta dos menores de las filas [r0, r1). `cerradoCap`: el capítulo terminó (si no, lo de después
 * todavía no pasó). `nombre(p)` da el nombre de una persona. Filas en orden; un hecho va en un solo hilo.
 */
export function hilosDelCapitulo(
  st: HechoStore,
  pe: People | null,
  cx: ContextoHilos,
  idx: Map<string, number[]>,
  r0: number,
  r1: number,
  cerradoCap: boolean,
  nombre: (p: number) => string,
  fuera: (r: number) => boolean = () => false,
): Hilo[] {
  const por = new Map<string, number[]>();
  for (const [key, l] of idx) {
    const a = antesDe(l, r0);
    const b = antesDe(l, r1);
    if (b > a) {
      const rows = l.slice(a, b).filter((r) => !fuera(r));
      if (rows.length) por.set(key, rows);
    }
  }
  const usados = new Set<number>();
  const out: Hilo[] = [];
  const muertoEn = (key: string, rows: number[]) => {
    if (!key.startsWith("persona:")) return false;
    const p = Number(key.slice(8));
    return rows.some((r) => st.k[r] === HechoTipo.Muerte && st.a[r] === p && st.n[r] !== CAUSA_HAMBRE && st.n[r] !== CAUSA_VEJEZ);
  };
  while (out.length < HILOS_POR_CAPITULO) {
    let best: string | null = null;
    let bw = 0;
    let bRows: number[] = [];
    for (const [key, all] of por) {
      const rows = all.filter((r) => !usados.has(r));
      const notables = rows.filter((r) => st.i[r] >= 2).length;
      if (notables === 0) continue;
      const k = tipoDe(key);
      // Una persona es hilo solo si muere en el capítulo (por algo que no es el hambre: esa la cuenta su hambruna);
      // tres cosas sueltas de alguien no hacen una historia. Lo demás, con dos hechos.
      if (k === "persona" && !muertoEn(key, rows)) continue;
      if (k !== "persona" && k !== "caos" && k !== "sequia" && rows.length < 2) continue;
      // Lo mismo muchas veces (cien llegadas, cien tratos) pesa poco más que dos: pesa la variedad y la sangre.
      let w = 0;
      const veces = new Map<string, number>();
      for (const r of rows) {
        const kk = `${st.k[r]}|${st.s[r]}`;
        const v = (veces.get(kk) ?? 0) + 1;
        veces.set(kk, v);
        w += v <= 2 || st.k[r] === HechoTipo.Muerte || st.i[r] >= 3 ? pesoFila(st, r) : 1;
      }
      if (k === "persona") w = Math.floor((w * 4) / 5); // a igual peso, la bestia o el hambre que la tocó
      if (out.length > 0 && w < PESO_MENOR) continue;
      if (w > bw || (w === bw && best !== null && key < best)) {
        bw = w;
        best = key;
        bRows = rows;
      }
    }
    if (!best) break;
    const rows = bRows.slice();
    // Lo que siguió a una muerte del hilo y nombra a su familia (la herencia, el rito, el saber que se fue).
    if (pe)
      for (const d of rows.slice()) {
        if (st.k[d] !== HechoTipo.Muerte || st.a[d] < 0) continue;
        const muerto = st.a[d];
        for (let q = d + 1; q < r1 && st.t[q] - st.t[d] <= DIAS_DESPUES; q++) {
          if (usados.has(q) || rows.includes(q) || st.i[q] < 2 || fuera(q)) continue;
          const k = st.k[q];
          if (k !== HechoTipo.Carta && k !== HechoTipo.Crisis && k !== HechoTipo.Otro && k !== HechoTipo.SaberPerdido && k !== HechoTipo.Descubrimiento && k !== HechoTipo.Obra) continue;
          // Por el id del hecho (no su texto: "las tumbas de Locutut" no es este muerto).
          const s = st.getStr(st.s[q]) ?? "";
          const kin = [st.a[q], st.b[q]].some((p) => p >= 0 && p < pe.count && muerto < pe.count && (p === muerto || pe.isKin(p, muerto)));
          if (kin || k === HechoTipo.SaberPerdido || (k !== HechoTipo.Descubrimiento && /muert|rito|tumba|duelo|hered|pleito|despedi/.test(s))) rows.push(q);
        }
      }
    rows.sort((x, y) => x - y);
    for (const r of rows) usados.add(r);
    const k = tipoDe(best);
    const todas = idx.get(best) ?? [];
    // De una bestia, lo de antes son sus entradas (no cada rastro ni cada ronda).
    const antesN = k === "bestia" ? todas.slice(0, antesDe(todas, r0)).filter((r) => st.getStr(st.s[r]) === "bestia:llegada").length : antesDe(todas, r0);
    const despues = cerradoCap ? todas.length - antesDe(todas, r1) : 0;
    let quien = best.slice(best.indexOf(":") + 1);
    let p: number | undefined;
    if (k === "persona") {
      p = Number(quien);
      quien = nombre(p);
    } else if (k === "hambre") quien = "el hambre";
    else if (k === "sociedad") quien = "la colonia";
    else if (k === "sequia") quien = "la sequía";
    const cerrado =
      (k === "persona" && muertoEn(best, rows)) ||
      (k === "hambre" && rows.some((r) => st.k[r] === HechoTipo.Hambre && st.n[r] > 0)) ||
      (k === "bestia" && rows.some((r) => /^bestia:(muere|restos|caza)/.test(st.getStr(st.s[r]) ?? ""))) ||
      (k === "caos" && rows.some((r) => (st.getStr(st.s[r]) ?? "").endsWith(":cierra"))) ||
      (k === "sequia" && rows.some((r) => st.getStr(st.s[r]) === "sequia:fin"));
    out.push({ key: best, k, quien, p, rows, antes: antesN, despues, peso: bw, cerrado });
  }
  return out;
}

/** Todos los hechos de cada hilo en el registro, en orden (se arma una vez por versión en el lector). */
export function indiceDe(st: HechoStore, cx: ContextoHilos): Map<string, number[]> {
  const idx = new Map<string, number[]>();
  for (let r = 0; r < st.len; r++) {
    if (!elegible(st, r)) continue;
    for (const key of clavesDe(st, cx, r)) {
      const l = idx.get(key);
      if (l) l.push(r);
      else idx.set(key, [r]);
    }
  }
  return idx;
}

/** Cuántas filas de la lista (ordenada) hay antes de r. */
function antesDe(l: readonly number[], r: number): number {
  let lo = 0;
  let hi = l.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (l[m] < r) lo = m + 1;
    else hi = m;
  }
  return lo;
}

// ------------------------------------------------------------------ la caída (mejora 3)

export interface CaidaDatos {
  /** Tick de la última muerte (la caída). */
  fin: number;
  /** Desde cuándo se cuenta la caída: la primera muerte del último año (o la del hambre que la terminó). */
  desde: number;
  /** Causa de muerte que más pesó en el último año (clave de DEATH_CAUSES). */
  causa: string;
  /** Muertes de la caída en orden: persona y tick. */
  muertes: { p: number; t: number }[];
  /** Tumbas que quedan (todos los muertos de la partida). */
  tumbas: number;
}

/** Lo que el último hilo de una colonia caída necesita; null si queda alguien vivo o no hay People. */
export function caidaDatos(pe: People | null, vivos: number): CaidaDatos | null {
  if (!pe || vivos > 0) return null;
  let fin = -1;
  let tumbas = 0;
  for (let p = 0; p < pe.count; p++)
    if (pe.deathTick[p] > 0) {
      tumbas++;
      fin = Math.max(fin, pe.deathTick[p] - 1);
    }
  if (fin < 0) return null;
  const muertes: { p: number; t: number }[] = [];
  const cuenta = new Map<number, number>();
  for (let p = 0; p < pe.count; p++) {
    const t = pe.deathTick[p] - 1;
    if (pe.deathTick[p] > 0 && fin - t <= TICKS_PER_YEAR) {
      muertes.push({ p, t });
      cuenta.set(pe.deathCause[p], (cuenta.get(pe.deathCause[p]) ?? 0) + 1);
    }
  }
  muertes.sort((x, y) => x.t - y.t || x.p - y.p);
  let causa = 0;
  let bc = -1;
  for (const [c, n] of [...cuenta.entries()].sort((x, y) => x[0] - y[0])) if (n > bc) (bc = n), (causa = c);
  return { fin, desde: muertes[0]?.t ?? fin, causa: DEATH_CAUSES[causa] ?? "otra", muertes, tumbas };
}
