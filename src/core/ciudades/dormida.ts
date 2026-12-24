/**
 * Fase 7b, tramo 1: la ciudad dormida (docs/diseno.md, "Varias ciudades: las reglas", reglas 4 y 5).
 *
 * Una ciudad que nadie mira no se simula: se resume en unos pocos números (gente, comida, piedra, saber) y en
 * **tasas aprendidas de su propia historia** (lo que de verdad le pasó en su último año despierta, por estación), y
 * avanza una vez por día con aritmética entera, sin azar. Lo que hizo dormida (cavó, puso bancales, nacieron y
 * murieron) queda contado y se aplica al despertar ("obras de sueño", src/core/ciudades/index.ts).
 *
 * Todo en enteros: comida y piedra en milésimas, nacimientos y muertes en partes por millón por cabeza y día.
 */
import { DAYS_PER_SEASON, SEASONS, TICKS_PER_DAY } from "../calendar";

/** Una muestra diaria de la ciudad despierta (lo que se aprende). `d` es el día absoluto (tick / TICKS_PER_DAY). */
export interface Muestra {
  d: number;
  /** Vivos. */
  pop: number;
  food: number;
  stone: number;
  /** Descubrimientos sabidos. */
  saber: number;
  /** Casillas excavadas (suma de `sim.mined`). */
  cav: number;
  /** Casillas de huerto. */
  hu: number;
  /** Personas creadas hasta hoy (nacimientos y llegadas: `people.count`). */
  per: number;
}

/** Días de historia que se guardan: un año entero, para tener las cuatro estaciones. */
export const HIST_DIAS = DAYS_PER_SEASON * SEASONS.length;
/** Muestras mínimas de una estación para usar su propia tasa (si no, la media del año). */
const MIN_ESTACION = 3;
/** La comida dormida se acerca a su perfil un 1/ACERCA_DIAS de la distancia por día. */
export const ACERCA_DIAS = 4;
/** Días de hambre seguidos por cada muerte de hambre en una ciudad dormida. */
export const DIAS_POR_MUERTE_HAMBRE = 5;

/** Lo aprendido de la historia de una ciudad. */
export interface Tasas {
  /** Comida neta por cabeza y día, por estación (milésimas). Solo para leer: el paso usa el perfil. */
  food: number[];
  /**
   * Comida por cabeza que tuvo en cada estación (media, milésimas): la despensa no crece sin fin, la gente siembra más
   * cuando falta y deja de juntar cuando sobra, así que dormida la comida va hacia lo que tenía en esa estación.
   */
  perfil: number[];

  /** Piedra neta por día (milésimas). */
  stone: number;
  /** Nacimientos y llegadas por cabeza y día (partes por millón). */
  nac: number;
  /** Muertes por cabeza y día (partes por millón). */
  muer: number;
  /** Casillas cavadas por día (milésimas). */
  cav: number;
  /** Casillas de huerto nuevas por día (milésimas). */
  hu: number;
  /** Descubrimientos por día (milésimas). */
  saber: number;
  /** La comida más alta que tuvo (lo que caben sus despensas y lo que la gente junta antes de parar). */
  foodMax: number;
  /** Días de historia de los que salen (0 = prestadas, ver `prestar`). */
  dias: number;
}

/** El resumen de una ciudad dormida. */
export interface Resumen {
  pop: number;
  /** Comida y piedra en milésimas. */
  foodM: number;
  stoneM: number;
  saber: number;
  tasas: Tasas;
  /** Acumuladores de las tasas (restos que todavía no llegan a una unidad). */
  acc: { nac: number; muer: number; cav: number; hu: number; saber: number };
  /** Lo que pasó dormida y todavía no se aplicó al mapa ni a la gente. */
  obras: { cav: number; hu: number; nac: number; muer: number; hambre: number; saber: number };
  /** Días seguidos sin comida. */
  diasHambre: number;
  /** Días que lleva dormida. */
  dias: number;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);
const seasonOfDay = (d: number) => Math.floor((d % HIST_DIAS) / DAYS_PER_SEASON);

/** Tasas de una historia (muestras en orden; solo cuentan los pares de días seguidos). */
export function aprender(hist: readonly Muestra[]): Tasas {
  const dF = [0, 0, 0, 0];
  const pS = [0, 0, 0, 0];
  const pN = [0, 0, 0, 0];
  for (const m of hist) {
    if (m.pop <= 0) continue;
    const s = seasonOfDay(m.d);
    pS[s] += idiv(1000 * m.food, m.pop);
    pN[s]++;
  }
  const pAll = pN.reduce((x, y) => x + y, 0) > 0 ? idiv(pS.reduce((x, y) => x + y, 0), pN.reduce((x, y) => x + y, 0)) : 0;

  const hF = [0, 0, 0, 0];
  const nF = [0, 0, 0, 0];
  let heads = 0, days = 0, nac = 0, muer = 0, cav = 0, hu = 0, stone = 0, saber = 0, foodMax = 0;
  for (let i = 0; i < hist.length; i++) foodMax = Math.max(foodMax, hist[i].food);
  for (let i = 1; i < hist.length; i++) {
    const a = hist[i - 1];
    const b = hist[i];
    if (b.d - a.d !== 1) continue;
    const s = seasonOfDay(a.d);
    dF[s] += b.food - a.food;
    hF[s] += a.pop;
    nF[s]++;
    heads += a.pop;
    days++;
    const born = Math.max(0, b.per - a.per);
    nac += born;
    muer += Math.max(0, a.pop + born - b.pop);
    cav += Math.max(0, b.cav - a.cav);
    hu += b.hu - a.hu;
    stone += b.stone - a.stone;
    saber += Math.max(0, b.saber - a.saber);
  }
  const all = heads > 0 ? idiv(1000 * dF.reduce((x, y) => x + y, 0), heads) : 0;
  return {
    food: dF.map((v, s) => (nF[s] >= MIN_ESTACION && hF[s] > 0 ? idiv(1000 * v, hF[s]) : all)),
    perfil: pS.map((v, s) => (pN[s] >= MIN_ESTACION ? idiv(v, pN[s]) : pAll)),

    stone: days > 0 ? idiv(1000 * stone, days) : 0,
    nac: heads > 0 ? idiv(1_000_000 * nac, heads) : 0,
    muer: heads > 0 ? idiv(1_000_000 * muer, heads) : 0,
    cav: days > 0 ? idiv(1000 * cav, days) : 0,
    hu: days > 0 ? Math.max(0, idiv(1000 * hu, days)) : 0,
    saber: days > 0 ? idiv(1000 * saber, days) : 0,
    foodMax,
    dias: days,
  };
}

/**
 * Tasas para una ciudad que nunca estuvo despierta (la aldea recién fundada): nacimientos y muertes por cabeza de la
 * madre (es la misma gente), y la comida quieta (ni gana ni pierde) hasta tener historia propia: la comida neta de la
 * madre depende de su despensa (lo que se pudre) y de sus bancales, que la aldea no tiene. Sin obras: una aldea que
 * nadie miró nunca no cava. Decisión "Fase 7b, tramo 1" en docs/decisiones.md.
 */
export function prestar(madre: Tasas, comidaInicial: number, gente: number): Tasas {
  const pc = gente > 0 ? idiv(1000 * comidaInicial, gente) : 0;
  return { food: [0, 0, 0, 0], perfil: [pc, pc, pc, pc], stone: 0, nac: madre.nac, muer: madre.muer, cav: 0, hu: 0, saber: 0, foodMax: comidaInicial, dias: 0 };
}

export function nuevoResumen(m: { pop: number; food: number; stone: number; saber: number }, tasas: Tasas): Resumen {
  return {
    pop: m.pop,
    foodM: Math.max(0, Math.round(m.food * 1000)),
    stoneM: Math.max(0, Math.round(m.stone * 1000)),
    saber: m.saber,
    tasas,
    acc: { nac: 0, muer: 0, cav: 0, hu: 0, saber: 0 },
    obras: { cav: 0, hu: 0, nac: 0, muer: 0, hambre: 0, saber: 0 },
    diasHambre: 0,
    dias: 0,
  };
}

/**
 * Fase 7b, tramo 2: el encargo de la ciudad (regla 8: "decide cómo se reparten los oficios dormida"), en porcentajes
 * sobre lo aprendido: [comida que guarda, casillas que cava, piedra que junta]. 0 libre (lo aprendido, sin cambios),
 * 1 granero, 2 cantera, 3 mina, 4 frontera (la guardia: produce un poco menos y aguanta mejor fieras y caravanas).
 */
export const ENCARGO_PCT: readonly (readonly [number, number, number])[] = [
  [100, 100, 100],
  [115, 70, 80],
  [92, 120, 160],
  [92, 160, 120],
  [95, 90, 100],
];

/** Un día de la ciudad dormida (`tick`: el del día que pasa). Sin azar: misma entrada, mismo resultado. */
export function pasoDormido(r: Resumen, tick: number, encargo = 0): void {
  const t = r.tasas;
  const [pF, pC, pS] = ENCARGO_PCT[encargo] ?? ENCARGO_PCT[0];
  const s = seasonOfDay(Math.floor(tick / TICKS_PER_DAY));
  r.dias++;
  if (r.pop <= 0) return;
  const cap = idiv(Math.max(t.foodMax, 0) * 1000 * Math.max(100, pF), 100);
  // Una estación por debajo de la media del año no se repite: despierta, un bajón (una peste, un otoño flaco) hace
  // sembrar más y se recupera, y al año siguiente cae en otro lado (REV7B-01, decisión "Fidelidad de la ciudad
  // dormida: contra varias partidas"). Luego, mitad la de su estación y mitad la del año: un solo año de historia es
  // poco para fiarse de cada estación. La mitad "del año" es la media de verdad del año (2026-12-24, decisión "La
  // ciudad dormida sin el sesgo hacia arriba"): antes se sacaba de las estaciones ya subidas al piso, así que el bajón
  // se borraba dos veces y la dormida guardaba más comida que la despierta en 11 de 14 partidas del panel.
  const media = idiv(t.perfil[0] + t.perfil[1] + t.perfil[2] + t.perfil[3], 4);
  const est = Math.max(t.perfil[s], media);
  const target = idiv(Math.max(0, idiv(est + media, 2)) * pF, 100) * r.pop;
  const step = idiv(target - r.foodM, ACERCA_DIAS);
  r.foodM = Math.max(0, r.foodM + step);
  if (r.foodM < 1000 && step <= 0) r.foodM = 0; // menos de una ración: se acabó
  if (cap > 0 && step > 0 && r.foodM > cap) r.foodM = Math.max(cap, r.foodM - step); // no pasa del tope; lo que ya tenía, queda
  if (r.foodM < 1000) {
    r.diasHambre++;
    if (r.diasHambre % DIAS_POR_MUERTE_HAMBRE === 0) {
      r.pop--;
      r.obras.hambre++;
    }
  } else r.diasHambre = 0;
  // Sin comida no nace nadie (como en people/life.ts: con hambre no hay embarazos).
  if (r.foodM >= 1000) {
    r.acc.nac += t.nac * r.pop;
    while (r.acc.nac >= 1_000_000) {
      r.acc.nac -= 1_000_000;
      r.pop++;
      r.obras.nac++;
    }
  }
  r.acc.muer += t.muer * r.pop;
  while (r.acc.muer >= 1_000_000 && r.pop > 0) {
    r.acc.muer -= 1_000_000;
    r.pop--;
    r.obras.muer++;
  }
  r.acc.cav += idiv(t.cav * pC, 100);
  while (r.acc.cav >= 1000) {
    r.acc.cav -= 1000;
    r.obras.cav++;
  }
  r.acc.hu += t.hu;
  while (r.acc.hu >= 1000) {
    r.acc.hu -= 1000;
    r.obras.hu++;
  }
  r.acc.saber += t.saber;
  while (r.acc.saber >= 1000) {
    r.acc.saber -= 1000;
    r.obras.saber++;
  }
  r.stoneM = Math.max(0, r.stoneM + (t.stone > 0 ? idiv(t.stone * pS, 100) : t.stone));
}

/** Comida y piedra del resumen en unidades enteras. */
export const comidaDe = (r: Resumen) => Math.floor(r.foodM / 1000);
export const piedraDe = (r: Resumen) => Math.floor(r.stoneM / 1000);
