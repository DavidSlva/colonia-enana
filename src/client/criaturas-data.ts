/**
 * Fase 8e, tramo C6: lo que viaja de las criaturas a la pantalla (`Snapshot.criaturas`), armado en el worker con la
 * API del núcleo y mandado solo cuando cambia (como las zonas). Hoy lo llena la fauna fantástica de C1
 * (`faunaFantasticaOf(sim)`: rastros, nidos y velos del nivel visible y el Bestiario de la fauna vista); las Grandes,
 * sus rumores, sus rastros y el peligro del lugar los suma C4 (`criaturasOf(sim).vistaNivel(z)`). Sin DOM.
 */
import type { Sim } from "../core/sim";
import type { CriaturasVista } from "../core/criaturas/api";
import { faunaFantasticaOf } from "../core/criaturas/fauna";
import { criaturasOf } from "../core/criaturas/grandes";

export class CriaturasFeed {
  private clave = "";
  /** La vista del nivel z si cambió desde la última vez (undefined si no cambió o no hay fauna fantástica). */
  foto(sim: Sim, z: number): CriaturasVista | undefined {
    // C4: con Grandes, su vista ya trae lo de C1 (bestiario, rastros, nidos, velos) más las Grandes; sube `version`
    // cuando algo de ellas cambia (y una vez por día, por lo de C1).
    const gr = criaturasOf(sim);
    if (gr) {
      const c = `g|${z}|${gr.version}|${Math.floor(sim.tick / 1200)}`;
      if (c === this.clave) return undefined;
      this.clave = c;
      return gr.vistaNivel(z);
    }
    const ff = faunaFantasticaOf(sim);
    if (!ff) return undefined;
    const n = ff.vistaNivel(z);
    const bestiario = ff.bestiario();
    const clave = `${z}|${n.rastros.join(",")}|${n.nidos.join(",")}|${n.velos.join(",")}|${bestiario.map((e) => e.sp).join(",")}`;
    if (clave === this.clave) return undefined;
    this.clave = clave;
    return { bestiario, grandes: [], rastros: n.rastros, nidos: n.nidos, velos: n.velos, rumores: [] };
  }
  /** Al empezar o cargar otra partida. */
  olvidar(): void {
    this.clave = "";
  }
}
