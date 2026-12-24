/**
 * Fase 9a: términos de paz, la paz que se compra y el peso de la guerra (reglas 4, 5 y 9 de "Fase 9: guerra y
 * diplomacia" en docs/diseno.md). Funciones PURAS en enteros: `guerra/index.ts` les pasa el estado y aplica lo que
 * devuelven. Cada cláusula lleva su línea en palabras (la carta la muestra tal cual).
 */
import { MAX_CLAUSULAS, type BandoId, type Clausula, type ChoqueResultado, type Razon } from "./api";
import { CLAUSULA, PAZ, bienesTexto } from "../../content/guerra";

/** Era desde la que entra el vasallaje (el Hierro: después de piedra viva, asentamiento y bronce). */
export const ERA_HIERRO = 3;
/** Era desde la que hay matrimonio entre linajes (el Asentamiento) y la confianza que pide. */
export const ERA_MATRIMONIO = 1;
export const CONFIANZA_MATRIMONIO = 40;

/** Peso de la guerra (regla 9). */
export const PESO = {
  /** Centésimos que suma cada día de guerra a cada lado (× pesoPct de la dificultad); 200 = un punto. */
  diaCentesimos: 100,
  centesimosPorPunto: 200,
  /** Por choque. */
  muerto: 10,
  grave: 4,
  leve: 1,
  cede: 8,
  gana: 6,
  /** Con este peso un lado pide la paz; con los dos sobre `blanca`, paz blanca. */
  pidePaz: 50,
  blanca: 70,
  max: 100,
} as const;

/** Años de tregua y de prenda por defecto. */
export const TREGUA_ANIOS = 2;
export const PRENDA_ANIOS = 3;
export const TRIBUTO_ANIOS = 1;

/** Lo que vale un regalo de paz para las ganas que baja (regla 5): piedra + 2 × mineral, a 1 punto cada 8. */
export const COMPRA_PUNTOS_POR = 8;
export const COMPRA_MAX = 40;

const idiv = (a: number, b: number) => Math.trunc(a / b);

/**
 * Cuánto bajan las ganas con un regalo de `piedra` y `mineral` (regla 5): rinde más cuanto mayor es el agravio que
 * repara (`agravio`: el peso de la razón que repara) y la mitad si la razón es sangre (baja pero no se borra).
 */
export function rindeCompra(piedra: number, mineral: number, agravio: number, sangre: boolean): number {
  let p = idiv(piedra + 2 * mineral, COMPRA_PUNTOS_POR);
  p += idiv(Math.min(p, agravio), 2);
  if (sangre) p >>= 1;
  return Math.max(0, Math.min(COMPRA_MAX, p));
}

/** Quién va ganando y por qué, en palabras. `lado`: 1 vamos ganando, −1 ellos, 0 parejo. */
export function quienGana(ganNos: number, ganEllos: number, pesoNos: number, pesoEllos: number): { lado: -1 | 0 | 1; frase: string } {
  const choques = ganNos - ganEllos;
  const peso = pesoEllos - pesoNos;
  const v = choques * 15 + peso;
  const por = ganNos + ganEllos > 0 ? PAZ.porChoques(ganNos, ganEllos) : PAZ.porPeso(pesoNos, pesoEllos);
  if (v >= 10) return { lado: 1, frase: PAZ.ganamos(por) };
  if (v <= -10) return { lado: -1, frase: PAZ.ganan(por) };
  return { lado: 0, frase: PAZ.parejo };
}

export interface TerminosEntrada {
  nos: BandoId;
  ellos: BandoId;
  nombre: string;
  gana: -1 | 0 | 1;
  /** 0 los de siempre; 1 "Pedir otros términos" (más suaves para quien pierde: prenda en vez de pago). */
  variante: 0 | 1;
  /** Lo que se llevaron de lo nuestro en la guerra (para "devolver"). */
  saqueado: { piedra: number; mineral: number };
  razon: Razon["k"];
  era: number;
  /** Un dios ante quien jurar (de FeHook), o null. */
  dios: { id: number; nombre: string } | null;
  /** Persona nuestra que podría ir como prenda (−1 si nadie). */
  prendaNuestra: number;
  /** Pago de base (lo que pedía su hueste o su enviado). */
  base: { piedra: number; mineral: number };
}

const bienes = (piedra: number, mineral: number) => ({ ...(piedra > 0 ? { piedra } : {}), ...(mineral > 0 ? { mineral } : {}) });

/**
 * Los términos (como mucho cuatro cláusulas; la tregua siempre entra). Quien va ganando pide más: si ganan ellos,
 * pagamos (o damos una prenda, o tributo); si ganamos, devuelven lo saqueado o pagan, y desde el Hierro, vasallaje;
 * parejo, solo tregua (y prendas cruzadas en la variante). Con un dios, la tregua se jura.
 */
export function armarTerminos(e: TerminosEntrada): Clausula[] {
  const out: Clausula[] = [];
  const anios = TREGUA_ANIOS + e.variante;
  if (e.dios) out.push({ k: "juramento", dios: e.dios.id, de: e.nos, a: e.ellos, linea: CLAUSULA.treguaJurada(anios, e.dios.nombre) });
  out.push({ k: "tregua", anios, de: e.nos, a: e.ellos, linea: CLAUSULA.tregua(anios) });
  const bp = Math.max(0, e.base.piedra);
  const bm = Math.max(0, e.base.mineral);
  if (e.gana < 0) {
    const sangre = e.razon === "venganza";
    if ((e.variante === 1 || sangre) && e.prendaNuestra >= 0)
      out.push({ k: "prenda", persona: e.prendaNuestra, anios: PRENDA_ANIOS, de: e.nos, a: e.ellos, linea: CLAUSULA.prenda(CLAUSULA.nuestra, PRENDA_ANIOS) });
    else if (e.variante === 1) {
      const p = bp >> 1;
      const m = bm >> 1;
      out.push({ k: "tributo", porEstacion: bienes(p, m), anios: TRIBUTO_ANIOS, de: e.nos, a: e.ellos, linea: CLAUSULA.tributo(CLAUSULA.pagamos, bienesTexto(p, m), TRIBUTO_ANIOS) });
    } else out.push({ k: "pagar", bienes: bienes(bp, bm), de: e.nos, a: e.ellos, linea: CLAUSULA.pagar(CLAUSULA.pagamos, bienesTexto(bp, bm)) });
  } else if (e.gana > 0) {
    const s = e.saqueado;
    if (s.piedra + s.mineral > 0)
      out.push({ k: "devolver", bienes: bienes(s.piedra, s.mineral), personas: [], de: e.ellos, a: e.nos, linea: CLAUSULA.devolver(bienesTexto(s.piedra, s.mineral)) });
    else if (e.variante === 0) {
      const p = bp >> 1;
      const m = bm >> 1;
      out.push({ k: "pagar", bienes: bienes(p, m), de: e.ellos, a: e.nos, linea: CLAUSULA.pagar(CLAUSULA.pagan, bienesTexto(p, m)) });
    }
    if (e.era >= ERA_HIERRO && e.variante === 0) out.push({ k: "vasallaje", de: e.ellos, a: e.nos, linea: CLAUSULA.vasallaje(e.nombre) });
  } else if (e.variante === 1 && e.prendaNuestra >= 0) {
    out.push({ k: "prenda", persona: e.prendaNuestra, anios: PRENDA_ANIOS, de: e.nos, a: e.ellos, linea: CLAUSULA.prenda(CLAUSULA.nuestra, PRENDA_ANIOS) });
    out.push({ k: "prenda", persona: -1, anios: PRENDA_ANIOS, de: e.ellos, a: e.nos, linea: CLAUSULA.prenda(CLAUSULA.suya, PRENDA_ANIOS) });
  }
  return out.slice(0, MAX_CLAUSULAS);
}

/** Las líneas de los términos, juntas ("tregua de 2 años, pagamos 40 de piedra"). La tregua jurada reemplaza a la tregua. */
export function lineas(t: readonly Clausula[]): string {
  const jurada = t.some((c) => c.k === "juramento");
  return t
    .filter((c) => !(jurada && c.k === "tregua"))
    .map((c) => c.linea)
    .join(", ");
}

/**
 * Lo que suma un choque al peso de cada lado (0 = nosotros, 1 = ellos): muertos, graves y leves de cada uno, más el
 * que cedió; el que hizo ceder al otro descansa un poco (la victoria resta).
 */
export function pesoDeChoque(res: ChoqueResultado): [number, number] {
  const s: [number, number] = [0, 0];
  for (const g of res.golpes) s[g.bando] += g.grado === "muerte" ? PESO.muerto : g.grado === "grave" ? PESO.grave : PESO.leve;
  if (res.cede === "nosotros") (s[0] += PESO.cede), (s[1] -= PESO.gana);
  else if (res.cede === "ellos") (s[1] += PESO.cede), (s[0] -= PESO.gana);
  return s;
}

/** Muertos y heridos por lado de un choque. */
export function caidos(res: ChoqueResultado): { muertos: [number, number]; heridos: [number, number] } {
  const muertos: [number, number] = [0, 0];
  const heridos: [number, number] = [0, 0];
  for (const g of res.golpes) {
    if (g.grado === "muerte") muertos[g.bando]++;
    else heridos[g.bando]++;
  }
  return { muertos, heridos };
}
