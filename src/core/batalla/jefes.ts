/**
 * La guerra, parte 7: "Jefes con carácter y memoria" (decisión en `docs/decisiones.md`; diseño "La guerra", parte 7).
 * Puro, como el resto de `batalla/`: no sabe de la Sim.
 *
 *  - NACE (`nacerJefe`): cada clan tiene un jefe de guerra por generación (`g`). Su carácter (el arrojado, el paciente,
 *    el astuto) sale de su gente (la cultura del clan: un pueblo que admira la guerra da arrojados; uno que respeta la
 *    tradición y la ley, pacientes; uno que ama el saber o la riqueza, astutos) y de su historia (los caídos que su pueblo
 *    recuerda contra nosotros empujan a elegir un jefe paciente). El rasgo del carácter va alto; los otros, más bajos.
 *  - NO CAMBIA: su carácter y sus rasgos son los de su nacimiento para siempre (no hay jefes que asciendan, cambien por
 *    vencer a alguien nuestro ni se venguen de una persona: ver la patente del "némesis" en decisiones, parte 3). Lo que
 *    aprende son LECCIONES sobre planes (`f`: cuántas veces le falló cada plan contra nosotros) y se acuerda de cuántas
 *    veces vino y perdió; todo eso vive en la memoria del pueblo (`batalla/memoria.ts`) y solo si él vuelve vivo.
 *  - DECIDE con su carácter: `decidir` y `planCampo` de `pensar.ts` suman `JEFES.peso[car][plan]` y restan lo que le
 *    falló (`JEFES.falloPeso`), y cuando eso inclina la balanza la razón lo dice ("su jefe es paciente", "ya les había
 *    fallado ir todos juntos").
 */
import { Caracter, JEFES, JEFES_TX } from "../../content/batalla";
import { Rng } from "../rng";

/** El jefe de una hueste (en el `Hostil`, se guarda con él). `r`: audacia, paciencia, astucia, cuidado, orgullo (0..100). */
export interface JefeH {
  /** Nombre (en la lengua de su pueblo). */
  n: string;
  car: Caracter;
  r: number[];
  /** Generación del jefe de ese clan (0 el primero). */
  g: number;
  /** Guerras que ya hizo contra nosotros y cuántas perdió (lo que recuerda al llegar). */
  ve: number;
  de: number;
  /** Lecciones: cuántas veces le falló cada plan (orden de `PlanE`); solo si alguna. */
  f?: number[];
  /** En esta guerra: cayó (herida de muerte), ganó (le pagaron o entró), y cómo le salió fingir (1 salieron tras ellos, 2 nadie, 3 se volvió huida, 4 nadie porque nuestros cabos los frenaron). */
  cae?: 1;
  gano?: 1;
  fi?: number;
  /** Cuántos de los nuestros salieron tras ellos cuando fingieron (si alguno). */
  s?: number;
}

/** Lo que su pueblo sabe de su gente para elegir jefe: la cultura (`values` de `ClanDef`, o null) y si admira la guerra. */
export interface PuebloJefe {
  valores: readonly number[] | null;
  belicoso: boolean;
  /** Caídos que su pueblo recuerda contra nosotros (la historia). */
  caidos: number;
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const V_TRADICION = 0, V_LEY = 2, V_FAMILIA = 3, V_SABER = 4, V_RIQUEZA = 6, V_PAZ = 9;

/** Los pesos de cada carácter para este pueblo (puros: los usa `nacerJefe` y se leen en la prueba). */
export function pesosCaracter(p: PuebloJefe): [number, number, number] {
  const v = (k: number) => p.valores?.[k] ?? 0;
  const pos = (x: number) => Math.max(0, x);
  const a = JEFES.pesoBase + (p.belicoso ? 25 : 0) + Math.floor(pos(-v(V_PAZ)) / 2);
  const pa = JEFES.pesoBase + Math.floor(pos(v(V_TRADICION) + v(V_LEY)) / 4) + Math.min(JEFES.caidoTope, p.caidos * JEFES.caidoPaciente);
  const s = JEFES.pesoBase + Math.floor(pos(v(V_SABER)) / 2) + Math.floor(pos(v(V_RIQUEZA)) / 4);
  return [a, pa, s];
}

/** Nace el jefe `g` del clan `clave`: carácter y rasgos, de la semilla, su gente y su historia. */
export function nacerJefe(seed: number, clave: string, g: number, p: PuebloJefe): { car: Caracter; r: number[] } {
  const rng = new Rng(seed, `jefe:${clave}:${g}`);
  const w = pesosCaracter(p);
  let t = rng.int(w[0] + w[1] + w[2]);
  let car = Caracter.Arrojado;
  if (t >= w[0]) {
    t -= w[0];
    car = t < w[1] ? Caracter.Paciente : Caracter.Astuto;
  }
  const r: number[] = [0, 0, 0, 0, 0];
  for (let k = 0; k < 3; k++) r[k] = k === car ? JEFES.domina + rng.int(101 - JEFES.domina) : 10 + rng.int(JEFES.resto + 1);
  const v = (k: number) => p.valores?.[k] ?? 0;
  r[3] = clamp(20 + rng.int(61) + v(V_FAMILIA) / 4);
  r[4] = clamp(20 + rng.int(61) + (p.belicoso ? 15 : 0));
  return { car, r };
}

/** Nombre de respaldo (sin lengua en la partida): dos sílabas de la semilla. */
export function nombreRespaldo(seed: number, clave: string, g: number): string {
  const rng = new Rng(seed, `jefe-nombre:${clave}:${g}`);
  const S = JEFES_TX.silabas;
  const a = S[2 * rng.int(S.length >> 1)], b = S[2 * rng.int(S.length >> 1) + 1];
  return a + b;
}

/** La semilla del nombre en la lengua (`Lengua.name(cultura, "persona", semilla)`). */
export function semillaNombre(seed: number, clave: string, g: number): number {
  return new Rng(seed, `jefe-nombre:${clave}:${g}`).int(2147483647);
}

/** Cuánto le pesa a `j` un plan (carácter y lecciones), y cuánto de eso es lo que le falló. */
export function pesoPlan(car: number | undefined, f: readonly number[] | undefined, plan: number): { v: number; fallo: number } {
  const c = car === undefined ? 0 : (JEFES.peso[car]?.[plan] ?? 0);
  const fallo = f?.[plan] ? Math.min(JEFES.falloTope, f[plan] * JEFES.falloPeso) : 0;
  return { v: c - fallo, fallo };
}

/**
 * Lo que aprendió de esta guerra (pura): con derrota, cada plan que usó (menos mirar e irse) le falló una vez más; con
 * victoria, una menos. Fingir cuenta aparte: le falla si nadie salió tras ellos o si se volvió huida (`fingeMal`);
 * `veces` lecciones de una (2 cuando vio que nuestros cabos conocían el ardid).
 */
export function aprender(f: readonly number[] | undefined, planes: readonly number[], derrota: boolean, fingeMal: boolean | null, fingir: number, veces = 1): number[] | undefined {
  const out = f ? f.slice() : [];
  const sube = (p: number, d: number) => {
    while (out.length <= p) out.push(0);
    out[p] = Math.max(0, Math.min(9, out[p] + d));
  };
  for (const p of new Set(planes)) {
    if (p === 0 || p === 5 || p < 0 || p === fingir) continue;
    sube(p, derrota ? 1 : -1);
  }
  if (fingeMal !== null) sube(fingir, fingeMal ? veces : -1);
  return out.some((x) => x > 0) ? out : undefined;
}
