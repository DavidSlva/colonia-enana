/**
 * La lengua en la partida (fase 6). Lo instala registerSystems antes de los eventos (los espíritus de la tradición ya
 * se nombran con ella) y queda en `sim.lengua` (y `lenguaOf(sim)`).
 *
 * Bloque "idioma" (IDIOMA_BLOB, JSON): { f: formato, v: versión del generador, u: [[palabra, cultura, clase, semilla]] }.
 * Las lenguas no se guardan: salen de la semilla del mundo. Se guarda el registro de nombres dados, en orden, para
 * que guardar y seguir dé los mismos nombres nuevos que no guardar, y la versión del generador, para que una partida
 * vieja siga con el suyo (un generador nuevo no la renombra: si `v` no es uno que este juego sepa armar, no carga).
 * Partidas anteriores a la fase 6 (sin bloque): empiezan el registro de cero con el generador de hoy; los nombres que
 * ya tenían (espíritus, clanes) son los guardados en sus propios bloques y no cambian.
 */
import type { Sim } from "../sim";
import { IDIOMA_BLOB } from "../cronica/api";
import { worldOf } from "../world";
import { GEN_VERSION } from "./gen";
import { CLASES, Lenguas, type Lengua } from "./lengua";

export { Lenguas, CLASES, type Lengua } from "./lengua";
export { GEN_VERSION, NUM_FAMILIAS } from "./gen";
export { prohibida } from "./filtro";

export const IDIOMA_FORMAT = 1;

interface IdiomaBlob {
  f: number;
  v: number;
  u: [string, number, number, number][];
}

/** Lee y valida un bloque "idioma" (lanza Error si está dañado o es de un generador que este juego no tiene). */
export function parseIdiomaBlob(buf: ArrayBuffer): IdiomaBlob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as IdiomaBlob;
  if (d.f !== IDIOMA_FORMAT) throw new Error(`idioma: formato ${d.f}`);
  if (d.v !== GEN_VERSION) throw new Error(`idioma: generador ${d.v}, este usa el ${GEN_VERSION}`);
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!Array.isArray(d.u) || d.u.some((e) => !Array.isArray(e) || e.length !== 4 || typeof e[0] !== "string" || !int(e[1]) || !int(e[2]) || !int(e[3]) || e[2] >= CLASES.length))
    throw new Error("idioma: registro dañado");
  return d;
}

const modules = new WeakMap<Sim, Lengua>();

/** La lengua de una simulación (undefined si no se instaló). */
export function lenguaOf(sim: Sim): Lengua | undefined {
  return modules.get(sim);
}

/** Semilla de las lenguas: la del mundo si hay (así coinciden con los clanes del mapa), si no la de la partida. */
export function lenguaSeed(sim: Sim): number {
  return (sim.site.worldSeed ?? sim.seed) >>> 0;
}

export function installLengua(sim: Sim): Lengua {
  const blob = sim.restoreBlobs?.[IDIOMA_BLOB];
  const d = blob ? parseIdiomaBlob(blob) : null;
  // La familia de cada clan la pone el mundo (gen.ts, por cercanía); el mundo se instala después: se consulta al usarla.
  const lengua = new Lenguas(lenguaSeed(sim), (c) => worldOf(sim)?.world.clans[c - 1]?.lang, d?.v ?? GEN_VERSION);
  if (d) {
    lengua.restoreEntries(d.u);
    delete sim.restoreBlobs![IDIOMA_BLOB];
  } else lengua.reserve(lengua.colonia().word);
  modules.set(sim, lengua);
  sim.lengua = lengua;
  sim.saveHooks.set(IDIOMA_BLOB, () => {
    const data: IdiomaBlob = { f: IDIOMA_FORMAT, v: lengua.genVersion, u: lengua.entries().map((e) => [e[0], e[1], e[2], e[3]]) };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  });
  return lengua;
}
