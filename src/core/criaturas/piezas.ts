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
  let out: Map<number, number> | null = null;
  const n = sim.agents.count;
  for (let k = 0; k < e.n; k++) {
    if (e.flags[k] & 128 /* libre */ || e.mat[k] < MAT_CRIATURA_DESDE) continue;
    const a = e.holder[k];
    if (a < 0 || a >= n || a === ARMERO) continue;
    const f = e.forma[k];
    let b = 0;
    if (f === Forma.Abrigo && e.mat[k] === MAT_PIEL_BLANCA && e.ropa[a] === k) b = PC_ABRIGO_BLANCO;
    else if (f === 14 /* rodela */) b = placaVista(e.mat[k]) << PC_RODELA_SHIFT;
    else if (f === 15 /* casco */) b = placaVista(e.mat[k]) << PC_CASCO_SHIFT;
    if (!b) continue;
    out ??= new Map();
    out.set(a, (out.get(a) ?? 0) | b);
  }
  if (!out) return null;
  const r = new Int32Array(out.size * 2);
  let i = 0;
  for (const [a, b] of [...out].sort((x, y) => x[0] - y[0])) (r[i++] = a), (r[i++] = b);
  return r;
}
