/**
 * Fase 8e, tramo C6: lo que viaja de las criaturas a la pantalla (`Snapshot.criaturas`), armado en el worker con la
 * API del núcleo y mandado solo cuando cambia (como las zonas). Hoy lo llena la fauna fantástica de C1
 * (`faunaFantasticaOf(sim)`: rastros, nidos y velos del nivel visible y el Bestiario de la fauna vista); las Grandes,
 * sus rumores y el peligro del lugar los sumará C4 (`criaturasOf(sim).vista()`) cuando una. Sin DOM.
 */
import type { Sim } from "../core/sim";
import type { CriaturasVista } from "../core/criaturas/api";
import { faunaFantasticaOf } from "../core/criaturas/fauna";

export class CriaturasFeed {
  private clave = "";
  /** La vista del nivel z si cambió desde la última vez (undefined si no cambió o no hay fauna fantástica). */
  foto(sim: Sim, z: number): CriaturasVista | undefined {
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
