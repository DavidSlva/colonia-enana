/**
 * La fórmula del choque (fase 9, tramo 0; regla 8, 10 y 12 de "Fase 9: guerra y diplomacia" en docs/diseno.md).
 * Funciones PURAS en enteros: no leen ni escriben la partida y solo sacan azar del `Azar` que reciben (el flujo
 * "choque" en la ciudad mirada, 9b; el flujo "campana" en el choque resumido, 9d). Nunca Math.random.
 * La usan igual el choque en la ciudad (9b, lance por lance cada hora de juego) y el choque resumido (9d,
 * `resolverResumido`), así los dos cálculos no se separan.
 *
 * Costo: todo es O(n) en los luchadores del frente (sin ordenar, sin caminos) más O(golpes), y los golpes de un lance
 * no pasan del frente del que los recibe.
 */
import { dificultadDe, type DificultadId } from "../../content/dificultad";
import {
  HORAS_HERIDA_MUERTE,
  LANCES,
  modValido,
  type ChoqueEntrada,
  type ChoqueResultado,
  type Golpe,
  type Grado,
  type GrupoResumido,
  type Luchador,
  type Lugar,
  type Modificador,
} from "./api";

/** Lo único que la fórmula pide del azar: un entero en [0, n). `Rng` de rng.ts lo cumple. */
export interface Azar {
  int(n: number): number;
}

/** Constantes de la fórmula (las ajustan 9b y 9d con las pruebas con semillas; cambiar una cambia partidas). */
export const FORMULA = {
  /** Fuerza de un luchador = (base + combate × porCombate + arma + armadura / armaduraDiv) × (100 + ánimo / animoDiv) %. */
  base: 10,
  porCombate: 3,
  armaduraDiv: 2,
  animoDiv: 4,
  /** Luchadores que caben en el frente por casilla de ancho (ancho 0: campo abierto, todos). */
  porAncho: 3,
  /** % de fuerza de quien defiende según el muro (0, 1, 2 = con almenas). */
  muroPct: [100, 125, 150] as const,
  alturaPct: 10,
  nochePct: 10,
  /** Una trampa recordada quita fuerza / trampaRecordadaDiv (el clan la rodea). */
  trampaRecordadaDiv: 3,
  /** Un golpe por cada `golpeCada` de fuerza del otro lado (el resto, con azar). */
  golpeCada: 150,
  /** Con la puerta trancada, cada `puertaDiv` de fuerza del atacante es un punto menos de la puerta. */
  puertaDiv: 20,
  /** Con la puerta trancada, quien defiende solo golpea desde el muro o la altura, a este %. */
  desdeMuroPct: 50,
  /** % de golpe de muerte y grave antes de arma y armadura, y sus topes. */
  muertePct: 5,
  muerteMin: 1,
  muerteMax: 20,
  gravePct: 25,
  graveMin: 5,
  graveMax: 50,
  /** Una de cada `secuelaDe` heridas graves deja secuela. */
  secuelaDe: 3,
  /** En caótico, % de golpes de muerte que matan en el acto (dicho antes en la carta de la postura). */
  enElActoPct: 25,
  /** Aguante: inicial, extra por defender la casa, tope, punto en que el bando cede. */
  aguanteBase: 100,
  aguanteCasa: 20,
  aguanteMax: 150,
  aguanteRoto: 30,
  /** Puntos de baja por grado y cuánto pesan sobre el aguante (puntos × aguanteK / cabezas). */
  bajaLeve: 1,
  bajaGrave: 3,
  bajaMuerte: 5,
  aguanteK: 40,
} as const;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const esGrupo = (g: Luchador[] | GrupoResumido): g is GrupoResumido => !Array.isArray(g);

/** Fuerza de un luchador (entero ≥ 1; 0 si se heló, parte 8 de las peleas); crece con Combate, arma, armadura y ánimo. */
export function fuerzaLuchador(l: Luchador): number {
  if (l.helado) return 0;
  const F = FORMULA;
  const cruda = F.base + F.porCombate * Math.max(0, l.combate | 0) + Math.max(0, l.arma | 0) + Math.floor(Math.max(0, l.armadura | 0) / F.armaduraDiv);
  const animo = clamp(l.animo | 0, -100, 100);
  return Math.max(1, Math.floor((cruda * (100 + Math.trunc(animo / F.animoDiv))) / 100));
}

/** Cabezas de un lado. */
export function cabezas(g: Luchador[] | GrupoResumido): number {
  return esGrupo(g) ? Math.max(0, g.n | 0) : g.length;
}

/** Cuántos caben en el frente (los primeros en el orden dado: quien maneja el choque pone adelante a quien va). */
export function frenteDe(n: number, lugar: Lugar): number {
  return lugar.ancho > 0 ? Math.min(n, lugar.ancho * FORMULA.porAncho) : n;
}

export interface FuerzaLado {
  fuerza: number;
  frente: number;
  causas: string[];
}

/**
 * Fuerza del lado `lado` (0 nuestros, 1 ellos) en un lance. `defiende`: qué lado tiene el lugar. Suma la fuerza de los
 * del frente, le aplica el lugar (solo a quien defiende), los modificadores de su lado con causa y le resta las
 * trampas que saltan (solo a quien ataca; la recordada quita menos).
 */
export function fuerzaGrupo(g: Luchador[] | GrupoResumido, lugar: Lugar, mods: readonly Modificador[], lado: 0 | 1, defiende: 0 | 1): FuerzaLado {
  const F = FORMULA;
  const n = cabezas(g);
  const frente = frenteDe(n, lugar);
  const causas: string[] = [];
  let fuerza = 0;
  if (esGrupo(g)) fuerza = n > 0 ? Math.floor((Math.max(0, g.fuerza | 0) * frente) / n) : 0;
  else for (let i = 0; i < frente; i++) fuerza += fuerzaLuchador(g[i]);
  if (frente < n) causas.push(`Solo ${frente} de ${n} caben en el frente`);
  let pct = 100;
  if (lado === defiende) {
    pct = F.muroPct[lugar.muro] ?? 100;
    if (lugar.muro > 0) causas.push(lugar.muro === 2 ? "Muro con almenas" : "Muro");
    if (lugar.altura) {
      pct += F.alturaPct;
      causas.push("Pelean desde lo alto");
    }
    if (lugar.noche) {
      pct += F.nochePct;
      causas.push("De noche, en su lugar");
    }
  }
  for (const m of mods) {
    if (m.bando !== lado || !modValido(m)) continue;
    pct += m.fuerzaPct | 0;
    causas.push(m.causa);
  }
  fuerza = Math.floor((fuerza * Math.max(0, pct)) / 100);
  if (lado !== defiende)
    for (const t of lugar.trampas) {
      const quita = t.recordada ? Math.floor(t.fuerza / F.trampaRecordadaDiv) : t.fuerza;
      fuerza -= Math.max(0, quita);
      causas.push(t.recordada ? `${t.causa} (la conocían y la rodearon)` : t.causa);
    }
  return { fuerza: Math.max(0, fuerza), frente, causas };
}

export interface Herida {
  grado: Grado;
  avisoHoras: number;
  enElActo: boolean;
  secuela: boolean;
}

/**
 * Lo que deja un golpe según la dificultad (regla 10): en calmo el de muerte baja a grave con secuela (nadie muere
 * por guerra); en clásico deja de 6 a 24 horas de aviso; en caótico puede matar en el acto (enElActoPct %), y si no,
 * avisa igual. Una de cada tres graves deja secuela.
 */
export function herida(rng: Azar, grado: Grado, dificultad: DificultadId): Herida {
  if (grado === "leve") return { grado, avisoHoras: 0, enElActo: false, secuela: false };
  if (grado === "grave") return { grado, avisoHoras: 0, enElActo: false, secuela: rng.int(FORMULA.secuelaDe) === 0 };
  if (dificultad === "calmo") return { grado: "grave", avisoHoras: 0, enElActo: false, secuela: true };
  if (dificultad === "caotico" && rng.int(100) < FORMULA.enElActoPct) return { grado, avisoHoras: 0, enElActo: true, secuela: false };
  // La tirada se hace siempre (mismo flujo); el plazo nunca baja del aviso mínimo de la dificultad (E3,
  // `Dificultad.muerteAvisoMin`): en clásico, 24 horas (David, 2026-12-24: "Normal, deberian ser 24").
  const tiro = HORAS_HERIDA_MUERTE.min + rng.int(HORAS_HERIDA_MUERTE.max - HORAS_HERIDA_MUERTE.min + 1);
  const horas = Math.min(HORAS_HERIDA_MUERTE.max, Math.max(tiro, dificultadDe(dificultad).muerteAvisoMin));
  return { grado, avisoHoras: horas, enElActo: false, secuela: false };
}

/** El grado de un golpe por el arma de quien da y la armadura de quien recibe. */
export function gradoDe(rng: Azar, arma: number, armadura: number): Grado {
  const F = FORMULA;
  const muerte = clamp(F.muertePct + Math.floor(arma / 3) - Math.floor(armadura / 3), F.muerteMin, F.muerteMax);
  const grave = clamp(F.gravePct + Math.floor(arma / 2) - armadura, F.graveMin, F.graveMax);
  const r = rng.int(100);
  return r < muerte ? "muerte" : r < muerte + grave ? "grave" : "leve";
}

/** Cuántos golpes da una fuerza: uno por `golpeCada`, el resto con azar. */
function cuantos(rng: Azar, fuerza: number): number {
  const F = FORMULA;
  const base = Math.floor(fuerza / F.golpeCada);
  const resto = fuerza - base * F.golpeCada;
  return base + (resto > 0 && rng.int(F.golpeCada) < resto ? 1 : 0);
}

export interface LanceOpciones {
  /** Número del lance (1, 2, …). */
  lance: number;
  defiende: 0 | 1;
  dificultad: DificultadId;
  /** Aguante de la puerta trancada al empezar el lance (si falta, `lugar.puerta`). */
  puerta?: number;
}

export interface LanceResultado {
  golpes: Golpe[];
  /** Aguante de la puerta al terminar el lance. */
  puerta: number;
  fuerza: [number, number];
  causas: string[];
}

/** Reparte los golpes que recibe `lado` (O(golpes)). */
function golpear(rng: Azar, out: Golpe[], recibe: Luchador[] | GrupoResumido, frenteR: number, da: Luchador[] | GrupoResumido, frenteD: number, veces: number, lado: 0 | 1, o: LanceOpciones): void {
  const tope = Math.min(veces, frenteR);
  for (let k = 0; k < tope; k++) {
    // Quién da el golpe (para el arma y el "de") y quién lo recibe.
    const di = frenteD > 0 ? rng.int(frenteD) : 0;
    const ri = rng.int(frenteR);
    let atq: Luchador | null = null;
    if (esGrupo(da)) atq = di < da.nombrados.length ? da.nombrados[di] : null;
    else atq = da[di] ?? null;
    let vic: Luchador | null = null;
    if (esGrupo(recibe)) vic = ri < recibe.nombrados.length ? recibe.nombrados[ri] : null;
    else vic = recibe[ri];
    const grado = gradoDe(rng, atq ? atq.arma : 0, vic ? vic.armadura : 0);
    const h = herida(rng, grado, o.dificultad);
    const de = atq ? atq.causa : esGrupo(da) ? (da.causa ?? "uno de ellos") : "uno de ellos";
    out.push({ lance: o.lance, bando: lado, a: vic ? vic.agente : -1, persona: vic ? vic.persona : -1, grado: h.grado, de, avisoHoras: h.avisoHoras, enElActo: h.enElActo, secuela: h.secuela });
  }
}

/**
 * Un lance (una hora de juego): fuerza de cada lado, golpes que recibe cada uno (pesados por la fuerza contraria) y
 * la puerta. Con la puerta trancada (`puerta` > 0) quien ataca golpea la puerta y no a la gente, y quien defiende solo
 * golpea si tiene muro o altura (a desdeMuroPct %). Los golpes de los modificadores pasan por `herida` igual que los
 * demás: la magia no se salta el aviso. Orden fijo del azar: lado 0 recibe, lado 1 recibe, golpes de modificadores.
 */
export function lance(rng: Azar, a: Luchador[] | GrupoResumido, b: Luchador[] | GrupoResumido, lugar: Lugar, mods: readonly Modificador[], o: LanceOpciones): LanceResultado {
  const fa = fuerzaGrupo(a, lugar, mods, 0, o.defiende);
  const fb = fuerzaGrupo(b, lugar, mods, 1, o.defiende);
  const causas = [`Fuerza ${fa.fuerza} contra ${fb.fuerza}`, ...fa.causas, ...fb.causas];
  let puerta = Math.max(0, o.puerta ?? lugar.puerta);
  if (puerta > 0) for (const m of mods) if (m.bando === o.defiende && m.puerta && modValido(m)) puerta = Math.max(0, puerta + (m.puerta | 0));
  const golpes: Golpe[] = [];
  const atacaFuerza = o.defiende === 0 ? fb.fuerza : fa.fuerza;
  let fuerzaContraA = fb.fuerza;
  let fuerzaContraB = fa.fuerza;
  if (puerta > 0) {
    puerta = Math.max(0, puerta - Math.ceil(atacaFuerza / FORMULA.puertaDiv));
    causas.push(puerta > 0 ? "La puerta aguanta" : "La puerta cedió");
    const desde = lugar.muro > 0 || lugar.altura ? FORMULA.desdeMuroPct : 0;
    if (o.defiende === 0) {
      fuerzaContraA = 0;
      fuerzaContraB = Math.floor((fa.fuerza * desde) / 100);
    } else {
      fuerzaContraB = 0;
      fuerzaContraA = Math.floor((fb.fuerza * desde) / 100);
    }
  }
  golpear(rng, golpes, a, fa.frente, b, fb.frente, cuantos(rng, fuerzaContraA), 0, o);
  golpear(rng, golpes, b, fb.frente, a, fa.frente, cuantos(rng, fuerzaContraB), 1, o);
  for (const m of mods) {
    if (!modValido(m)) continue;
    for (const g of m.golpes) {
      const h = herida(rng, g.grado, o.dificultad);
      golpes.push({ ...g, lance: o.lance, grado: h.grado, avisoHoras: h.avisoHoras, enElActo: h.enElActo, secuela: h.secuela, de: g.de || m.causa });
    }
  }
  return { golpes, puerta, fuerza: [fa.fuerza, fb.fuerza], causas };
}

/** Puntos de baja de un golpe. */
export function bajaDe(grado: Grado): number {
  return grado === "leve" ? FORMULA.bajaLeve : grado === "grave" ? FORMULA.bajaGrave : FORMULA.bajaMuerte;
}

/** Aguante al empezar: el base (o el del grupo resumido), más la casa si defiende la suya, más los modificadores. */
export function aguanteInicial(lado: 0 | 1, base: number, defiendeCasa: boolean, mods: readonly Modificador[]): number {
  let v = (base > 0 ? base : FORMULA.aguanteBase) + (defiendeCasa ? FORMULA.aguanteCasa : 0);
  for (const m of mods) if (m.bando === lado && modValido(m)) v += m.aguante | 0;
  return clamp(v, 0, FORMULA.aguanteMax);
}

/**
 * Aguante del lado `lado` después de un lance: baja por los golpes que recibió (pesados por cuántos son: a menos
 * cabezas, más duele cada uno) y cambia con los modificadores de su lado con causa. Nunca sube por un golpe.
 */
export function aguante(actual: number, golpes: readonly Golpe[], lado: 0 | 1, n: number, mods: readonly Modificador[] = []): number {
  let baja = 0;
  for (const g of golpes) if (g.bando === lado) baja += bajaDe(g.grado);
  const cab = Math.max(1, n | 0);
  let v = actual - Math.floor((baja * FORMULA.aguanteK + cab - 1) / cab);
  for (const m of mods) if (m.bando === lado && modValido(m)) v += m.aguante | 0;
  return clamp(v, 0, FORMULA.aguanteMax);
}

/** ¿Cede un bando con este aguante? */
export const cede = (ag: number): boolean => ag <= FORMULA.aguanteRoto;

/** Saca del frente a los caídos (grave o muerte) de un lado: O(n). En un grupo resumido, los sin nombre restan cabezas. */
function sinCaidos(g: Luchador[] | GrupoResumido, golpes: readonly Golpe[], lado: 0 | 1): Luchador[] | GrupoResumido {
  const caidos = new Set<number>();
  let anon = 0;
  for (const x of golpes) {
    if (x.bando !== lado || x.grado === "leve") continue;
    if (x.a >= 0) caidos.add(x.a);
    else anon++;
  }
  if (!esGrupo(g)) return caidos.size ? g.filter((l) => !caidos.has(l.agente)) : g;
  const nombrados = caidos.size ? g.nombrados.filter((l) => !caidos.has(l.agente)) : g.nombrados;
  const n = Math.max(0, g.n - anon - (g.nombrados.length - nombrados.length));
  const fuerza = g.n > 0 ? Math.floor((g.fuerza * n) / g.n) : 0;
  return { ...g, n, fuerza, nombrados };
}

export interface ResumidoOpciones {
  dificultad: DificultadId;
  /** Modificadores de todo el choque (magia, criaturas). Los golpes y la puerta que traen cuentan en el primer lance. */
  mods?: readonly Modificador[];
  /** Si defiende su casa cada lado (suma aguante). */
  casa?: [boolean, boolean];
  maxLances?: number;
}

/**
 * El choque resumido (regla 12, 9d; también sirve a 9b para la carta de "lo que se espera"): lances de `lance` hasta
 * que un lado cede (desde el lance LANCES.min) o se llega a LANCES.max. Las trampas saltan solo en el primer lance;
 * los caídos salen del frente para el siguiente. El botín lo llena quien llama.
 */
export function resolverResumido(rng: Azar, e: ChoqueEntrada, o: ResumidoOpciones): ChoqueResultado {
  const mods = o.mods ?? [];
  const casa = o.casa ?? [e.defiende === 0, e.defiende === 1];
  const max = clamp(o.maxLances ?? LANCES.max, 1, LANCES.max);
  let a = e.nuestros;
  let b = e.ellos;
  let agA = aguanteInicial(0, esGrupo(a) ? a.aguante : 0, casa[0], mods);
  let agB = aguanteInicial(1, esGrupo(b) ? b.aguante : 0, casa[1], mods);
  let puerta = Math.max(0, e.lugar.puerta);
  const golpes: Golpe[] = [];
  const causas: string[] = [];
  let quien: "nosotros" | "ellos" | null = null;
  let lances = 0;
  const sinTrampas: Lugar = { ...e.lugar, trampas: [] };
  const sinGolpes: Modificador[] = mods.map((m) => ({ ...m, golpes: [], puerta: 0 }));
  for (let l = 1; l <= max; l++) {
    lances = l;
    const lugar = l === 1 ? e.lugar : sinTrampas;
    const r = lance(rng, a, b, lugar, l === 1 ? mods : sinGolpes, { lance: l, defiende: e.defiende, dificultad: o.dificultad, puerta });
    puerta = r.puerta;
    if (l === 1) causas.push(...r.causas);
    for (const g of r.golpes) golpes.push(g);
    agA = aguante(agA, r.golpes, 0, cabezas(a));
    agB = aguante(agB, r.golpes, 1, cabezas(b));
    a = sinCaidos(a, r.golpes, 0);
    b = sinCaidos(b, r.golpes, 1);
    const caeA = cede(agA) || cabezas(a) === 0;
    const caeB = cede(agB) || cabezas(b) === 0;
    if (l >= LANCES.min && (caeA || caeB)) {
      // Si los dos se rompen a la vez, cede el que quedó con menos aguante (y, parejos, quien ataca).
      quien = caeA && caeB ? (agA < agB || (agA === agB && e.defiende === 1) ? "nosotros" : "ellos") : caeA ? "nosotros" : "ellos";
      break;
    }
  }
  if (quien) causas.push(quien === "nosotros" ? "Los nuestros cedieron" : "Ellos cedieron");
  return { golpes, cede: quien, lances, botin: { bienes: {}, cautivos: [] }, aguante: [agA, agB], puerta, causas };
}
