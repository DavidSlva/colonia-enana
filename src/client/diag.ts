/**
 * Diagnóstico del lado del worker (registro de diagnóstico, src/client/registro.ts). Junta líneas y las manda a la
 * pantalla en grupo (mensaje "diag"); mide el tick y, cuando uno pasa de TICK_LENTO_MS, mide por sistema durante
 * un día de juego para decir qué sistema fue (y deja un resumen del día).
 *
 * El núcleo no depende de esto: las horas reales se toman aquí, en el worker, y medir un sistema es envolver su
 * `run` (no cambia qué hace ni en qué orden). Fuera de esa ventana, el costo por tick es una resta.
 */
import type { DiagLine } from "../core/protocol";
import type { Sim, System } from "../core/sim";
import { TICKS_PER_DAY } from "../core/calendar";

/** Un tick que pasa de esto es "lento" (el máximo de la meta del cimiento 7). */
export const TICK_LENTO_MS = 8;
/** Ticks que se mide por sistema después de un tick lento (un día de juego: pasan todos los sistemas diarios). */
export const VENTANA_TICKS = TICKS_PER_DAY;
/** Tras una ventana, cuánto tiempo real sin volver a medir (para no medir siempre en un teléfono lento). */
export const PAUSA_PERFIL_MS = 5 * 60_000;
/** Como mucho una línea de tick lento cada tanto (las demás se cuentan). */
export const ESPACIO_LENTO_MS = 10_000;

type Reloj = () => number;

interface Costo {
  name: string;
  total: number;
  calls: number;
  worst: number;
}

/** Mide cada sistema de una partida mientras está armado (envuelve `run` y lo restaura al desarmar). */
export class PerfilSistemas {
  private originales: { s: System; run: System["run"] }[] = [];
  private costos = new Map<string, Costo>();
  /** Lo que costó cada sistema en el tick en curso (para nombrar al culpable de un tick lento). */
  enTick: { name: string; ms: number }[] = [];
  ticks = 0;
  tickTotal = 0;
  tickPeor = 0;

  constructor(private reloj: Reloj = () => performance.now()) {}

  get armado(): boolean {
    return this.originales.length > 0;
  }

  armar(sim: Sim): void {
    if (this.armado) return;
    const list = (sim as unknown as { systems: System[] }).systems;
    this.costos.clear();
    this.ticks = this.tickTotal = this.tickPeor = 0;
    for (const s of list) {
      const run = s.run;
      this.originales.push({ s, run });
      const c: Costo = this.costos.get(s.name) ?? { name: s.name, total: 0, calls: 0, worst: 0 };
      this.costos.set(s.name, c);
      const reloj = this.reloj;
      const enTick = this.enTick;
      s.run = (x: Sim) => {
        const a = reloj();
        run(x);
        const ms = reloj() - a;
        c.total += ms;
        c.calls++;
        if (ms > c.worst) c.worst = ms;
        if (ms >= 0.5) enTick.push({ name: s.name, ms });
      };
    }
  }

  desarmar(): void {
    for (const { s, run } of this.originales) s.run = run;
    this.originales = [];
  }

  /** Llamar antes de cada tick medido. */
  empiezaTick(): void {
    this.enTick.length = 0;
  }

  /** Llamar después de cada tick medido, con lo que tardó entero. */
  terminaTick(ms: number): void {
    this.ticks++;
    this.tickTotal += ms;
    if (ms > this.tickPeor) this.tickPeor = ms;
  }

  /** Los sistemas que más costaron en el tick que acaba de pasar ("saber 12,3 ms, agua 2,1 ms"). */
  culpables(n = 3): string {
    return [...this.enTick]
      .sort((a, b) => b.ms - a.ms)
      .slice(0, n)
      .map((c) => `${c.name} ${c.ms.toFixed(1)} ms`)
      .join(", ");
  }

  /** Resumen de la ventana: media y peor tick, y los sistemas más caros (µs por tick y su peor vez). */
  resumen(n = 6): string {
    const t = Math.max(1, this.ticks);
    const top = [...this.costos.values()]
      .filter((c) => c.calls > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, n)
      .map((c) => `${c.name} ${Math.round((c.total / t) * 1000)} µs/tick (peor ${c.worst.toFixed(1)} ms)`);
    return `${this.ticks} ticks, media ${(this.tickTotal / t).toFixed(2)} ms, peor ${this.tickPeor.toFixed(1)} ms; más caros: ${top.join(", ")}`;
  }
}

/** Las líneas del worker y la vigilancia de ticks lentos. */
export class DiagWorker {
  private buf: DiagLine[] = [];
  readonly perfil: PerfilSistemas;
  private ventanaHasta = -1;
  private proximoPerfil = 0;
  private ultimoLento = -Infinity;
  private lentosCallados = 0;
  private peorCallado = 0;
  /** Errores ya anotados (mensaje → veces), para no llenar el registro con el mismo. */
  private errores = new Map<string, number>();

  constructor(private reloj: Reloj = () => performance.now()) {
    this.perfil = new PerfilSistemas(reloj);
  }

  anotar(n: DiagLine["n"], tema: string, texto: string, cuando?: string): void {
    this.buf.push({ n, tema, texto, cuando });
    if (this.buf.length > 400) this.buf.splice(0, this.buf.length - 400);
  }

  /** Un error del worker: se anota la primera vez y luego cada 100 repeticiones. */
  error(tema: string, err: unknown, cuando?: string): void {
    const msg = err instanceof Error ? err.message : String(err);
    const k = (this.errores.get(msg) ?? 0) + 1;
    this.errores.set(msg, k);
    if (k !== 1 && k % 100 !== 0) return;
    const pila = err instanceof Error && err.stack ? ` ⏎ ${err.stack.split("\n").slice(1, 4).map((l) => l.trim()).join(" ⏎ ")}` : "";
    this.anotar("error", tema, `${msg}${k > 1 ? ` (×${k})` : ""}${pila}`, cuando);
  }

  /** Saca las líneas juntadas (o null si no hay). */
  sacar(): DiagLine[] | null {
    if (!this.buf.length) return null;
    const out = this.buf;
    this.buf = [];
    return out;
  }

  /** La partida cambió (nueva o cargada): se desarma el perfil (los sistemas son otros). */
  partidaNueva(): void {
    this.perfil.desarmar();
    this.ventanaHasta = -1;
  }

  /** Antes de un tick: si hay ventana de medición, empieza la cuenta del tick. */
  antesDelTick(): void {
    if (this.perfil.armado) this.perfil.empiezaTick();
  }

  /**
   * Después de un tick que tardó `ms`. Si fue lento: lo anota (espaciado) con los sistemas culpables si se estaban
   * midiendo, y si no, arma la ventana de medición para el próximo día de juego.
   */
  despuesDelTick(sim: Sim, ms: number, cuando: () => string): void {
    const p = this.perfil;
    if (p.armado) {
      p.terminaTick(ms);
      if (sim.tick >= this.ventanaHasta) {
        this.anotar("info", "rendimiento", `Medición por sistema de un día: ${p.resumen()}`, cuando());
        p.desarmar();
        this.proximoPerfil = this.reloj() + PAUSA_PERFIL_MS;
      }
    }
    if (ms < TICK_LENTO_MS) return;
    const now = this.reloj();
    const quien = p.armado ? p.culpables() : "";
    if (now - this.ultimoLento < ESPACIO_LENTO_MS) {
      this.lentosCallados++;
      if (ms > this.peorCallado) this.peorCallado = ms;
    } else {
      const antes = this.lentosCallados ? ` (y ${this.lentosCallados} más desde la anterior, el peor de ${this.peorCallado.toFixed(1)} ms)` : "";
      this.anotar(
        "aviso",
        "rendimiento",
        `Tick lento: ${ms.toFixed(1)} ms en el tick ${sim.tick}${quien ? `; sistemas: ${quien}` : !p.armado && now >= this.proximoPerfil ? "; se mide por sistema el próximo día" : ""}${antes}`,
        cuando(),
      );
      this.ultimoLento = now;
      this.lentosCallados = 0;
      this.peorCallado = 0;
    }
    if (!p.armado && now >= this.proximoPerfil) {
      p.armar(sim);
      this.ventanaHasta = sim.tick + VENTANA_TICKS;
    }
  }
}
