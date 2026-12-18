import { it } from "vitest";
import { playEcon } from "./testing/estrategia";
const from = Number(process.env.S0 ?? 1), to = Number(process.env.S1 ?? 1), years = Number(process.env.Y ?? 3);
const careless = process.env.CARELESS === "1";
it("medida", () => {
  for (let seed = from; seed <= to; seed++) {
    const r = playEcon(seed, years, careless);
    console.log(`SEED ${seed} ${careless ? "desc" : "norm"} | ${r.autumns.map((a) => `${a.days}d(${a.food}/${a.alive})`).join(" ")} | hambre ${r.hungerDeaths} hambrunas ${r.famines} vivos ${r.alive} | ${Math.round(r.ms)} ms`);
  }
}, 3_600_000);
