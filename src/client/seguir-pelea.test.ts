/** Peleas, parte 6: «Seguir la pelea» sale solo con una pelea, un asalto o una llegada en curso, y dice adónde ir. */
import { afterEach, describe, expect, it } from "vitest";
import type { Snapshot } from "../core/protocol";
import { dondePelea } from "./seguir-pelea";

const base = {} as Snapshot;
afterEach(() => { delete (globalThis as { __peleaDemo?: unknown }).__peleaDemo; });

describe("peleas, parte 6: dónde está la pelea", () => {
  it("sin nada en curso no hay botón", () => {
    expect(dondePelea(null)).toBeNull();
    expect(dondePelea(base)).toBeNull();
    expect(dondePelea({ ...base, llegada3d: { grande: 1, fase: "ronda", desde: 0, puede: 0, borde: [0, 5], valor: [] } } as Snapshot)).toBeNull();
  });
  it("el choque, el asalto y la llegada, en ese orden", () => {
    const choque = { frente: [12, 13, 0] } as unknown as NonNullable<NonNullable<Snapshot["guerra3d"]>["choque"]>;
    expect(dondePelea({ ...base, guerra3d: { choque } } as unknown as Snapshot)).toEqual({ x: 12, y: 13, z: 0 });
    const puerta = { x: 4, y: 5, z: 1 };
    expect(dondePelea({ ...base, asalto3d: { puerta, trampas: [], huyen: [] } } as unknown as Snapshot)).toEqual({ x: 4, y: 5, z: 1 });
    const ll = { grande: 7, fase: "llegada", desde: 0, puede: 0, borde: [0, 9], valor: [] };
    expect(dondePelea({ ...base, llegada3d: ll } as unknown as Snapshot)).toEqual({ x: 0, y: 9, z: 0 });
    const criaturas = { grandes: [{ id: 7, local: { x: 30, y: 31, z: 0, yaw: 0 } }] };
    expect(dondePelea({ ...base, llegada3d: ll, criaturas } as unknown as Snapshot)).toEqual({ x: 31, y: 32, z: 0 });
  });
  it("la demo de la pelea también (para verlo sin consola)", () => {
    (globalThis as { __peleaDemo?: unknown }).__peleaDemo = { x: 3, y: 4, z: 0 };
    expect(dondePelea(base)).toMatchObject({ x: 3, y: 4, z: 0 });
  });
});
