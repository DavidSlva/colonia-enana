import { describe, it, expect } from "vitest";
import { Rng, rng } from "./rng";

describe("Rng (xoshiro128**)", () => {
  it("es determinista y los flujos son independientes", () => {
    const a = new Rng(123, "terreno"), b = new Rng(123, "terreno"), c = new Rng(123, "eventos");
    const sa = Array.from({ length: 5 }, () => a.nextU32());
    expect(Array.from({ length: 5 }, () => b.nextU32())).toEqual(sa);
    expect(Array.from({ length: 5 }, () => c.nextU32())).not.toEqual(sa);
  });
  it("guarda y restaura el estado", () => {
    const a = new Rng(7);
    a.nextU32();
    const st = a.getState();
    const x = a.nextU32();
    const b = new Rng(0);
    b.setState(st);
    expect(b.nextU32()).toBe(x);
  });
  it("da valores en [0,1) razonablemente uniformes", () => {
    const f = rng(99);
    let sum = 0;
    for (let i = 0; i < 100000; i++) {
      const v = f();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(Math.abs(sum / 100000 - 0.5)).toBeLessThan(0.01);
  });
});
