/**
 * Deuda de vista (fase 6e, cimiento 19: "lo que se descubre se ve"). Cada descubrimiento dice qué se ve de él
 * (`seVe.vista`) o por qué todavía no (`seVe.pendiente`). La deuda es la cuenta de los que no tienen nada visible.
 *
 * DEUDA_TOPE solo puede bajar: si la prueba dice que la deuda bajó, baja el tope al número nuevo en el mismo cambio.
 * Si sube (un descubrimiento nuevo que no se ve, o una vista que se quitó), hay que hacerlo visible antes de entrar.
 * Al cerrar la fase 6e debe ser 0 (VISTA-01 en docs/experiencia/backlog.md).
 */
import { describe, expect, it } from "vitest";
import { DESCUBRIMIENTOS } from "./saber";
import { HAND_NAMES } from "../art/dwarf";

/**
 * Historial: 21 de 27 al abrir la fase 6e (18-12-2026); 17 tras las herramientas en la mano (tajada 1); 14 tras la brasa
 * dormida, la tabla de muescas y la helada por las lunas (tajada 2); 7 tras los objetos del saber junto a la hoguera
 * (ahumadero, vasijas, horno, estantes, círculo), la piedra del rito y la venda del herido (tajada 3); 5 al unir el pozo y la acequia trazada (6b, segunda parte); 4 tras la luz fría
 * en los bancales (fase 6f, tramo 1).
 */
const DEUDA_TOPE = 4;

const deuda = () => DESCUBRIMIENTOS.filter((d) => !d.seVe?.vista?.trim());

describe("deuda de vista (cimiento 19)", () => {
  it("todo descubrimiento dice qué se ve o por qué todavía no", () => {
    for (const d of DESCUBRIMIENTOS) {
      expect(d.seVe, `${d.id} sin seVe`).toBeTruthy();
      const sv = d.seVe!;
      if (!sv.vista?.trim()) expect(sv.pendiente?.trim(), `${d.id}: sin vista y sin justificación`).toBeTruthy();
      if (sv.vista) expect(sv.donde?.length, `${d.id}: la vista dice dónde se ve`).toBeGreaterThan(0);
    }
  });

  it("las manos nombradas existen en el arte", () => {
    for (const d of DESCUBRIMIENTOS)
      for (const m of d.seVe?.manos ?? []) expect(HAND_NAMES as readonly string[], `${d.id}: mano "${m}"`).toContain(m);
    for (const d of DESCUBRIMIENTOS) if (d.seVe?.donde?.includes("mano")) expect(d.seVe.manos?.length, d.id).toBeGreaterThan(0);
  });

  it(`la deuda no pasa del tope (${DEUDA_TOPE}) y el tope se baja cuando ella baja`, () => {
    const ids = deuda().map((d) => d.id);
    expect(ids.length, `deuda de vista: ${ids.join(", ")}`).toBeLessThanOrEqual(DEUDA_TOPE);
    expect(ids.length, `la deuda bajó a ${ids.length}: baja DEUDA_TOPE en seve.test.ts`).toBe(DEUDA_TOPE);
  });
});
