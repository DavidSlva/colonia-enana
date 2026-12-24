/**
 * Fase 8e, tramos C5b, C5c y C5d: lo de las criaturas en las piezas y en el trato (docs/diseno.md, "Criaturas
 * fantásticas", "Materiales de criatura" y ficha V8; decisión "Fase 8e, tramos C5b, C5c y C5d: el precio de lo raro,
 * la piel blanca y la escama en las piezas, y las piezas con nombre de criatura").
 *
 * No tiene estado propio ni bloque: une lo que ya existe.
 *  - C5b: la materia de criatura de la crianza (`crianzaOf(sim).materia`) entra al trato (`AlmacenHoy.materiaCriatura`
 *    de comercio/index.ts): lo que sobra de lo que guardan los oficios, con su precio de lo raro (`rareza` de
 *    comercio/valor.ts), lo que aprecia y el tabú de cada clan.
 *  - C5c: la misma materia llega a la elaboración (`Elaboracion.materiaCriatura`): la piel blanca de escarchón al abrigo
 *    (un grado más; abriga y dura más) y la escama en placa y la quitina a la rodela y al casco (armas.ts; más armadura
 *    en la fórmula del choque, sin tocar la fórmula).
 *  - C5d: el cuerno espiral y la crin blanca del albadón (`OficiosCriaturas.trofeoHook`) y los restos de una Grande que
 *    la colonia guarda (`Grandes.restosHook`) son trofeos con nombre en la repisa (`Elaboracion.ponerTrofeo`): de quien
 *    cazó, en la crónica y en lo suyo de la sociedad (se heredan).
 *  - La vista 3D: `piezasCriaturaFoto` arma `Snapshot.piezasCriatura3d` (agente y bits) para colono.ts.
 *
 * Sin las criaturas (`{ criaturas: false }`) o sin la crianza no se instala: el abrigo, las armas y el trato son los
 * de siempre y el `stateHash` no cambia. Sin materia de criatura, tampoco cambia nada.
 */
import type { Sim } from "../sim";
import { People } from "../people";
import { elaboracionOf } from "../elaboracion";
import { AlmacenHoy, comercioOf } from "../comercio";
import { vistaOf } from "../systems/vista";
import {
  Forma, MATERIALES, MAT_CRIATURA_DESDE, MAT_PIEL_BLANCA, MAT_RESTOS_GRANDE, PIEZAS_CRIATURA, placaVista,
} from "../../content/formas";
import { ARMERO } from "../elaboracion/armas";
import { crianzaOf } from "./crianza";
import { oficiosCriaturasOf } from "./oficios";
import { criaturasOf } from "./grandes";
import { PC_ABRIGO_BLANCO, PC_RODELA_SHIFT, PC_CASCO_SHIFT } from "../protocol";
import {
  TRO_CUERNO, TRO_CRIN, TRO_GRANDE, TRO_CUERPO_SHIFT, TRO_PIEL_SHIFT, TRO_ARMA_SHIFT, TRO_TAMANO_SHIFT, TRO_HERIDA_SHIFT, TROFEO_STRIDE,
} from "../protocol";
import { FORMA_TROFEO, MAT_CUERNO_ESPIRAL, MAT_CRIN_BLANCA, raspaPaso, raspadurasDe, TROFEO_RASPA } from "../../content/formas";
import { EXPUESTA } from "../elaboracion";
import { OBJ_REPISA } from "../systems/vista";
import { sociedadOf } from "../sociedad";
import { nombreCompleto } from "./grandes-gen";
import { CUERPOS, PIELES, ARMAS, TAMANOS, type GrandeDef } from "./api";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { MAGIA_TROFEO } from "../../content/magia";

const IDX_MAT = new Map(MATERIALES.map((m, i) => [m.id, i]));


/**
 * Instala las costuras (al final de registerSystems, después de los oficios de las criaturas). Devuelve false si no
 * había crianza (sin criaturas): entonces nada cambia.
 */
export function installPiezasCriatura(sim: Sim): boolean {
  const cr = crianzaOf(sim);
  if (!cr) return false;
  const mc = {
    hay: (id: string) => crianzaOf(sim)?.materia.get(id) ?? 0,
    tomar: (id: string, n: number) => crianzaOf(sim)?.tomar(id, n) ?? 0,
    // C5e: lo que la caravana trae de vuelta sin darlo.
    poner: (id: string, n: number) => {
      const c = crianzaOf(sim);
      if (!c) return;
      c.activar();
      c.sumar(id, n);
    },
  };
  const e = elaboracionOf(sim);
  if (e) e.materiaCriatura = mc;
  const co = comercioOf(sim);
  if (co && co.fuente instanceof AlmacenHoy) co.fuente.materiaCriatura = mc;
  // C5d: el cuerno espiral y la crin blanca del albadón, trofeos de quien lo cazó.
  const oc = oficiosCriaturasOf(sim);
  if (oc && e) {
    oc.trofeoHook = (mat, _sp, a) => {
      const m = IDX_MAT.get(mat);
      if (m === undefined || !MATERIALES[m].conNombre) return false;
      const pid = a >= 0 && a < sim.agents.count ? sim.agents.nameId[a] : -1;
      e.ponerTrofeo(m, pid, PIEZAS_CRIATURA.deAlbadon);
      alTrofeo(sim, pid, a >= 0 && a < sim.agents.count ? sim.agents.pos[a] : -1);
      return true;
    };
  }
  // C5d: los restos de una Grande que la colonia guarda (reliquia o piezas), trofeo de quien dio el golpe.
  const gr = criaturasOf(sim);
  if (gr && e) {
    gr.restosHook = (_g, persona, nombre) => {
      e.ponerTrofeo(MAT_RESTOS_GRANDE, persona, PIEZAS_CRIATURA.deGrande(nombre), PIEZAS_CRIATURA.huesosDe(nombre));
      const pe = sim.people;
      const a = pe instanceof People && persona >= 0 ? (pe.agentOf[persona] ?? -1) : -1;
      alTrofeo(sim, persona, a >= 0 ? sim.agents.pos[a] : -1);
    };
  }
  return true;
}

/** El recuerdo de quien trajo el trofeo y el momento (la primera vez de la colonia). */
function alTrofeo(sim: Sim, pid: number, pos: number): void {
  if (pid < 0) return;
  sim.people?.addThought(pid, "trofeo_propio");
  if (pos >= 0) vistaOf(sim)?.momentoOtro("trofeo", "Primer trofeo", PIEZAS_CRIATURA.momentoTrofeo((sim.names[pid] ?? "Alguien").split(" ")[0]), pid, pos);
}

/**
 * Lo que la vista 3D dibuja de las piezas de criatura sobre cada colono (de a dos: agente, bits PC_*): el abrigo de piel
 * blanca y las placas de la rodela y del casco. Null si nadie lleva ninguna (lo común: no viaja nada). Lee los arreglos
 * de la elaboración sin cambiarlos. Costo: O(piezas) por foto.
 */
export function piezasCriaturaFoto(sim: Sim): Int32Array | null {
  const e = elaboracionOf(sim);
  if (!e || !e.materiaCriatura) return null;
  const n = sim.agents.count;
  // Sin Map, sin arreglos de pares ni orden con closure: los bits por agente en un búfer del módulo (vuelve a cero al
  // salir) y los agentes tocados, ordenados con el orden nativo del arreglo tipado. La foto corre en cada foto 3D: así
  // cuesta poco también en frío (decisión "El plano en frío", el caso de la foto de las piezas).
  if (fotoBits.length < n) {
    fotoBits = new Int32Array(n);
    fotoTocados = new Int32Array(n);
  }
  const bits = fotoBits,
    tocados = fotoTocados;
  const flags = e.flags,
    mat = e.mat,
    holder = e.holder,
    forma = e.forma,
    ropa = e.ropa;
  let m = 0;
  for (let k = 0, np = e.n; k < np; k++) {
    if (flags[k] & 128 /* libre */ || mat[k] < MAT_CRIATURA_DESDE) continue;
    const a = holder[k];
    if (a < 0 || a >= n || a === ARMERO) continue;
    const f = forma[k];
    let b = 0;
    if (f === Forma.Abrigo && mat[k] === MAT_PIEL_BLANCA && ropa[a] === k) b = PC_ABRIGO_BLANCO;
    else if (f === 14 /* rodela */) b = placaVista(mat[k]) << PC_RODELA_SHIFT;
    else if (f === 15 /* casco */) b = placaVista(mat[k]) << PC_CASCO_SHIFT;
    if (!b) continue;
    if (bits[a] === 0) tocados[m++] = a;
    bits[a] |= b;
  }
  if (!m) return null;
  const orden = tocados.subarray(0, m).sort();
  const r = new Int32Array(m * 2);
  for (let j = 0; j < m; j++) {
    const a = orden[j];
    r[2 * j] = a;
    r[2 * j + 1] = bits[a];
    bits[a] = 0;
  }
  return r;
}
/** Búferes de `piezasCriaturaFoto` (bits por agente, siempre en cero entre fotos, y agentes tocados). */
let fotoBits = new Int32Array(0),
  fotoTocados = new Int32Array(0);

// ---------------------------------------------------------------- tramo C5e: el trofeo en la pared y la raspadura

/** Los trofeos expuestos (índices de la elaboración): primero los restos de las Grandes, después por día en que llegaron. */
function trofeos(sim: Sim): number[] {
  const e = elaboracionOf(sim);
  if (!e) return [];
  const out: number[] = [];
  for (let k = 0; k < e.n; k++) if (!(e.flags[k] & 128) && e.forma[k] === FORMA_TROFEO && e.holder[k] === EXPUESTA) out.push(k);
  return out.sort((a, b) => Number(e.mat[b] === MAT_RESTOS_GRANDE) - Number(e.mat[a] === MAT_RESTOS_GRANDE) || e.tick[a] - e.tick[b] || a - b);
}

/** La Grande de unos restos (por lo que quiere decir su nombre: "los huesos de …"), o null. */
function grandeDe(sim: Sim, gloss: string | undefined): GrandeDef | null {
  if (!gloss?.startsWith(PIEZAS_CRIATURA.HUESOS)) return null;
  const n = gloss.slice(PIEZAS_CRIATURA.HUESOS.length);
  return criaturasOf(sim)?.defs.find((d) => nombreCompleto(d) === n) ?? null;
}

/** La forma de un trofeo para el 3D (bits TRO_* de protocol.ts). */
function formaTrofeo(sim: Sim, k: number): number {
  const e = elaboracionOf(sim)!;
  const m = e.mat[k];
  if (m === MAT_CUERNO_ESPIRAL) return TRO_CUERNO;
  if (m === MAT_CRIN_BLANCA) return TRO_CRIN;
  const g = grandeDe(sim, e.nombres.get(e.nid[k])?.g);
  if (!g) return TRO_GRANDE;
  const i = <T>(xs: readonly T[], x: T | undefined) => Math.max(0, xs.indexOf(x as T));
  const her = g.herida?.lado === "izquierda" ? 1 : g.herida?.lado === "derecha" ? 2 : 0;
  return TRO_GRANDE | (i(CUERPOS, g.cuerpo) << TRO_CUERPO_SHIFT) | ((PIELES.indexOf(g.piel) + 1) << TRO_PIEL_SHIFT) |
    ((ARMAS.indexOf(g.arma) + 1) << TRO_ARMA_SHIFT) | (i(TAMANOS, g.tamano) << TRO_TAMANO_SHIFT) | (her << TRO_HERIDA_SHIFT);
}

/** La esencia que da un trofeo y cuántas veces más se puede raspar. */
function esenciaTrofeo(sim: Sim, k: number): { de: string; n: number; quedan: number; r: number } | null {
  const e = elaboracionOf(sim)!;
  const es = MATERIALES[e.mat[k]]?.esencia;
  if (!es) return null;
  const r = raspadurasDe(e.dur[k], e.max[k], es.n);
  return { de: es.de, n: es.n, quedan: Math.max(0, es.n - r), r };
}

const cacheFoto = new WeakMap<Sim, { v: number; z: number; rep: number; out: Int32Array | null }>();

/**
 * Lo que la vista 3D dibuja de los trofeos (`Snapshot.trofeos3d`): los de la repisa del nivel `z`, de a cuatro (x, y,
 * forma, raspaduras). Null sin trofeos o sin repisa en ese nivel. Se rehace solo cuando cambia la elaboración (su
 * `version`), el nivel o la repisa: lo común es que no recorra nada.
 */
export function trofeosFoto(sim: Sim, z: number): Int32Array | null {
  const e = elaboracionOf(sim);
  if (!e || !e.materiaCriatura) return null;
  const rep = vistaOf(sim)?.objeto(OBJ_REPISA)?.pos ?? -1;
  const c = cacheFoto.get(sim);
  if (c && c.v === e.version && c.z === z && c.rep === rep) return c.out;
  let out: Int32Array | null = null;
  if (rep >= 0 && sim.map.zOf(rep) === z) {
    const ks = trofeos(sim);
    if (ks.length) {
      out = new Int32Array(ks.length * TROFEO_STRIDE);
      const x = sim.map.xOf(rep), y = sim.map.yOf(rep);
      ks.forEach((k, j) => {
        out![j * TROFEO_STRIDE] = x;
        out![j * TROFEO_STRIDE + 1] = y;
        out![j * TROFEO_STRIDE + 2] = formaTrofeo(sim, k);
        out![j * TROFEO_STRIDE + 3] = esenciaTrofeo(sim, k)?.r ?? 0;
      });
    }
  }
  cacheFoto.set(sim, { v: e.version, z, rep, out });
  return out;
}

/** Un trofeo que la olla puede raspar (lo lee magia/mezcla.ts). `clave`: "trofeo:<nombre de la pieza>", estable al guardar. */
export interface TrofeoEsencia {
  clave: string;
  /** Id del material (de MATERIALES): sus puntos y su especie para la mezcla. */
  mat: string;
  /** Esfera de su esencia y cuántas raspaduras le quedan. */
  de: string;
  quedan: number;
  /** Cómo se dice: "raspadura del cuerno espiral Xyz". */
  nombre: string;
  /** Nombre de pila de su dueño vivo (quien lo cazó o lo heredó), o "". */
  dueno: string;
}

const PREFIJO = "trofeo:";
const esClave = (mat: string) => mat.startsWith(PREFIJO);

function trofeoDeClave(sim: Sim, clave: string): number {
  if (!esClave(clave)) return -1;
  const nid = Number(clave.slice(PREFIJO.length));
  const e = elaboracionOf(sim);
  if (!e || !Number.isInteger(nid) || nid <= 0) return -1;
  for (const k of trofeos(sim)) if (e.nid[k] === nid) return k;
  return -1;
}

function duenoVivo(sim: Sim, k: number): number {
  const e = elaboracionOf(sim)!;
  const so = sociedadOf(sim);
  const d = so && e.nid[k] > 0 ? so.duenoDe(e.nid[k]) : e.autor[k];
  const p = d >= 0 ? d : e.autor[k];
  const pe = sim.people;
  if (p < 0 || !(pe instanceof People) || pe.dead[p] || pe.agentOf[p] < 0) return -1;
  return p;
}

function vistaTrofeo(sim: Sim, k: number): TrofeoEsencia | null {
  const e = elaboracionOf(sim)!;
  const es = esenciaTrofeo(sim, k);
  if (!es || es.quedan <= 0 || !(e.nid[k] > 0)) return null;
  const nm = e.nombres.get(e.nid[k]);
  const id = MATERIALES[e.mat[k]].id;
  const g = nm?.g?.startsWith(PIEZAS_CRIATURA.HUESOS) ? nm.g.slice(PIEZAS_CRIATURA.HUESOS.length) : undefined;
  const d = duenoVivo(sim, k);
  return {
    clave: PREFIJO + e.nid[k], mat: id, de: es.de, quedan: es.quedan,
    nombre: TROFEO_RASPA.material(PIEZAS_CRIATURA.dicho(id, g), e.mat[k] === MAT_RESTOS_GRANDE ? "" : (nm?.w ?? "")),
    dueno: d >= 0 ? (sim.names[d] ?? "").split(" ")[0] : "",
  };
}

/**
 * Los trofeos que la olla puede raspar (con esencia que les queda), en orden fijo. Vacío sin trofeos: la magia sigue
 * igual que antes.
 */
export function trofeosConEsencia(sim: Sim): TrofeoEsencia[] {
  if (!elaboracionOf(sim)?.materiaCriatura) return [];
  const out: TrofeoEsencia[] = [];
  for (const k of trofeos(sim)) {
    const t = vistaTrofeo(sim, k);
    if (t) out.push(t);
  }
  return out;
}

/** El trofeo de una clave de la olla (null si no es una clave de trofeo, o ya no está o no le queda). */
export function trofeoEsencia(sim: Sim, clave: string): TrofeoEsencia | null {
  const k = trofeoDeClave(sim, clave);
  return k >= 0 ? vistaTrofeo(sim, k) : null;
}

/**
 * Raspa un trofeo para la olla (el precio que la carta dijo antes): baja un paso su vida (queda la marca, a la vista y
 * en la tarjeta), la crónica lo cuenta y a su dueño le duele una estación. No crea nada: lo que da es lo que el trofeo
 * pierde. Devuelve false si ya no se puede.
 */
export function rasparTrofeo(sim: Sim, clave: string, quien: number, para: string): boolean {
  const k = trofeoDeClave(sim, clave);
  const t = k >= 0 ? vistaTrofeo(sim, k) : null;
  if (!t) return false;
  const e = elaboracionOf(sim)!;
  const es = MATERIALES[e.mat[k]].esencia!;
  e.dur[k] = Math.max(1, e.dur[k] - raspaPaso(e.max[k], es.n));
  e.version++;
  const nm = e.nombres.get(e.nid[k]);
  const g = nm?.g?.startsWith(PIEZAS_CRIATURA.HUESOS) ? nm.g.slice(PIEZAS_CRIATURA.HUESOS.length) : undefined;
  const dicho = PIEZAS_CRIATURA.dicho(t.mat, g) + (e.mat[k] === MAT_RESTOS_GRANDE || !nm?.w ? "" : ` ${nm.w}`);
  const N = quien >= 0 ? (sim.names[quien] ?? "Alguien").split(" ")[0] : "Alguien";
  const x = MAGIA_TROFEO.cronica(N, dicho, `el ${para}`).slice(0, 100);
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: quien >= 0 ? quien : undefined, s: `pieza:trofeo:raspado`, s2: nm?.w ?? "", x });
  sim.say(x);
  const d = duenoVivo(sim, k);
  const ctx = eventsOf(sim)?.ctx;
  if (d >= 0 && ctx) addMoodThought(ctx, d, MAGIA_TROFEO.duele, -4, DAYS_PER_SEASON * TICKS_PER_DAY);
  return true;
}
