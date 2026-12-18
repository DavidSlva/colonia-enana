import { describe, it, expect } from "vitest";
import { Registro } from "./registro";
import { DiagWorker, PerfilSistemas, TICK_LENTO_MS, VENTANA_TICKS } from "./diag";
import { Sim } from "../core/sim";
import { registerSystems } from "../core/systems";
import { stateHash } from "../core/hash";

/** Almacén en memoria con el contrato de localStorage. */
function almacen(limite = Infinity) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limite) throw new Error("QuotaExceededError");
      m.set(k, v);
    },
  };
}

describe("registro de diagnóstico (pantalla)", () => {
  it("anota con hora, nivel, tema y fecha de la partida; junta las repetidas", () => {
    const r = new Registro(almacen());
    r.anotar("info", "partida", "Semilla 7", "año 1, primavera, día 1", 0);
    r.anotar("aviso", "rendimiento", "Tick lento", undefined, 1000);
    r.anotar("aviso", "rendimiento", "Tick lento", undefined, 2000);
    r.anotar("aviso", "rendimiento", "Tick lento", undefined, 3000);
    r.anotar("error", "error", "algo\n  en dos líneas", undefined, 4000);
    const l = r.ultimas(10);
    expect(l).toHaveLength(3);
    expect(l[0]).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {3}\[partida\] \{año 1, primavera, día 1\} Semilla 7$/);
    expect(l[1]).toMatch(/! \[rendimiento\] Tick lento \(×3\)$/);
    expect(l[2]).toMatch(/X \[error\] algo ⏎ en dos líneas$/);
  });

  it("tiene tope: se borran las más viejas", () => {
    const r = new Registro(almacen(), 2000, 50);
    for (let i = 0; i < 500; i++) r.anotar("info", "t", `línea ${i} ${"x".repeat(20)}`);
    expect(r.cantidad).toBeLessThanOrEqual(50);
    const l = r.ultimas(100);
    expect(l.join("\n").length).toBeLessThanOrEqual(2000);
    expect(l[l.length - 1]).toContain("línea 499");
  });

  it("se guarda en el dispositivo y vuelve al abrir; los errores se guardan al instante", () => {
    const a = almacen();
    const r = new Registro(a);
    r.error("error", "se rompió");
    expect(a.m.get("colonia-enana:registro")).toContain("se rompió");
    r.info("app", "inicio");
    r.guardar();
    const r2 = new Registro(a);
    expect(r2.cantidad).toBe(2);
    expect(r2.texto()).toContain("inicio");
  });

  it("sin lugar en el dispositivo se queda con lo más nuevo y no lanza", () => {
    const a = almacen(3000);
    const r = new Registro(a);
    for (let i = 0; i < 200; i++) r.info("t", `línea ${i}`);
    expect(() => r.guardar()).not.toThrow();
    expect(r.ultimas(1)[0]).toContain("línea 199");
  });

  it("el archivo trae cabecera con el contexto", () => {
    const r = new Registro(almacen());
    r.contexto = () => ({ Versión: "0.1.0 · abc1234", Partida: "semilla 7", Nada: undefined });
    r.info("app", "inicio");
    const t = r.texto();
    expect(t).toMatch(/^Colonia Enana: registro de diagnóstico\n/);
    expect(t).toContain("Versión: 0.1.0 · abc1234");
    expect(t).not.toContain("Nada:");
    expect(t.trimEnd().split("\n").pop()).toContain("inicio");
  });
});

describe("registro de diagnóstico (worker)", () => {
  it("medir por sistema no cambia la partida (determinismo)", () => {
    const mk = () => {
      const s = new Sim({ w: 32, h: 32, d: 3, seed: 11, colonists: 3 });
      registerSystems(s);
      return s;
    };
    const a = mk();
    const b = mk();
    const p = new PerfilSistemas();
    p.armar(b);
    for (let t = 0; t < 600; t++) {
      a.step();
      p.empiezaTick();
      b.step();
      p.terminaTick(0);
    }
    p.desarmar();
    for (let t = 0; t < 200; t++) {
      a.step();
      b.step();
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(p.resumen()).toMatch(/^600 ticks, media .* más caros: \S+ \d+ µs\/tick/);
  });

  it("un tick lento se anota, arma la medición por sistema y nombra al culpable la próxima vez", () => {
    let now = 0;
    const d = new DiagWorker(() => now);
    // Una partida falsa con dos sistemas: "lento" tarda 20 ms (en el reloj falso) cada 10 ticks.
    const sim = {
      tick: 0,
      systems: [
        { name: "rapido", period: 1, offset: 0, run: () => (now += 0.1) },
        { name: "lento", period: 10, offset: 0, run: (s: { tick: number }) => (s.tick % 10 === 0 ? (now += 20) : 0) },
      ],
    };
    const step = () => {
      sim.tick++;
      const a = now;
      d.antesDelTick();
      for (const s of sim.systems) if ((sim.tick + s.offset) % s.period === 0) s.run(sim);
      d.despuesDelTick(sim as unknown as Sim, now - a, () => `tick ${sim.tick}`);
    };
    for (let i = 0; i < 10; i++) step();
    let l = d.sacar()!;
    expect(l).toHaveLength(1);
    expect(l[0].texto).toMatch(/^Tick lento: 20\.1 ms en el tick 10; se mide por sistema/);
    expect(d.perfil.armado).toBe(true);
    now += 20_000; // pasa el espaciado entre avisos
    for (let i = 0; i < 10; i++) step();
    l = d.sacar()!;
    expect(l[0].texto).toMatch(/sistemas: lento 20\.0 ms/);
    // Al terminar la ventana (un día de juego) deja el resumen y desarma.
    for (let i = 0; i < VENTANA_TICKS; i++) step();
    l = d.sacar()!;
    expect(l.some((x) => /^Medición por sistema de un día: .*lento/.test(x.texto))).toBe(true);
    expect(d.perfil.armado).toBe(false);
    expect(sim.systems[0].run.name).not.toBe("");
    expect(TICK_LENTO_MS).toBe(8);
  });

  it("los errores repetidos no llenan el registro", () => {
    const d = new DiagWorker(() => 0);
    for (let i = 0; i < 250; i++) d.error("worker", new Error("falla"));
    const l = d.sacar()!;
    expect(l.map((x) => x.texto.split(" ⏎")[0])).toEqual(["falla", "falla (×100)", "falla (×200)"]);
  });
});
