/**
 * Vista 3D, tramo 2: los lotes del terreno. Un lote junta LOTE×LOTE casillas de un nivel (varios bloques de
 * TRES_B×TRES_B de la foto) en una sola malla por clase (opaca, agua, tapa, arriba): menos llamadas de dibujo. Puro
 * (sin three ni DOM): lo usa el worker del mallado y se prueba solo.
 */
import { TRES_B } from "../core/protocol";

/** Lado del lote en casillas (múltiplo de TRES_B). 32 dio menos llamadas sin rehacer de más (docs/decisiones.md). */
export const LOTE = 32;

export class Lotes {
  readonly lw: number;
  readonly lh: number;
  /** 1 = hay que (re)mallar el lote. Nace todo en 1. */
  readonly sucio: Uint8Array;
  constructor(readonly w: number, readonly h: number, readonly d: number, readonly lado = LOTE) {
    this.lw = Math.ceil(w / lado);
    this.lh = Math.ceil(h / lado);
    this.sucio = new Uint8Array(this.lw * this.lh * d).fill(1);
  }

  id(lx: number, ly: number, z: number): number {
    return (z * this.lh + ly) * this.lw + lx;
  }
  /** lx, ly, z del lote. */
  de(id: number): [number, number, number] {
    const plano = this.lw * this.lh;
    const z = Math.floor(id / plano), r = id % plano;
    return [r % this.lw, Math.floor(r / this.lw), z];
  }
  /** Región en casillas [x0, x1) × [y0, y1) del lote. */
  region(id: number): [number, number, number, number, number] {
    const [lx, ly, z] = this.de(id);
    return [lx * this.lado, ly * this.lado, Math.min(this.w, (lx + 1) * this.lado), Math.min(this.h, (ly + 1) * this.lado), z];
  }

  /**
   * Un bloque de la foto cambió: ensucia los lotes que lo miran al mallarse (el suyo, los de las casillas vecinas y
   * los niveles de encima y de abajo: caras de los lados, sombra de esquina y el suelo del nivel de encima). `margen`:
   * casillas de borde que miran (1; los muros de arriba, más: muros.ts mira la casa o el paso entero).
   */
  ensuciarBloque(b: number, margen = 1): void {
    const bw = Math.ceil(this.w / TRES_B), bh = Math.ceil(this.h / TRES_B);
    const z = Math.floor(b / (bw * bh)), r = b % (bw * bh);
    const bx = r % bw, by = Math.floor(r / bw);
    const x0 = Math.max(0, bx * TRES_B - margen), x1 = Math.min(this.w - 1, (bx + 1) * TRES_B - 1 + margen);
    const y0 = Math.max(0, by * TRES_B - margen), y1 = Math.min(this.h - 1, (by + 1) * TRES_B - 1 + margen);
    const lx0 = Math.floor(x0 / this.lado), lx1 = Math.floor(x1 / this.lado);
    const ly0 = Math.floor(y0 / this.lado), ly1 = Math.floor(y1 / this.lado);
    for (let zz = Math.max(0, z - 1); zz <= Math.min(this.d - 1, z + 1); zz++)
      for (let ly = ly0; ly <= ly1; ly++) for (let lx = lx0; lx <= lx1; lx++) this.sucio[this.id(lx, ly, zz)] = 1;
  }

  /** Lotes sucios de los niveles z0..z1, los más cercanos a (cx, cy) primero (y a igual distancia, el nivel de arriba). */
  pendientes(z0: number, z1: number, cx: number, cy: number): number[] {
    const out: number[] = [];
    for (let z = Math.max(0, z0); z <= Math.min(this.d - 1, z1); z++)
      for (let ly = 0; ly < this.lh; ly++) for (let lx = 0; lx < this.lw; lx++) if (this.sucio[this.id(lx, ly, z)]) out.push(this.id(lx, ly, z));
    const L = this.lado;
    const dist = (id: number) => {
      const [lx, ly, z] = this.de(id);
      return ((lx + 0.5) * L - cx) ** 2 + ((ly + 0.5) * L - cy) ** 2 + z * 0.01;
    };
    return out.sort((a, b) => dist(a) - dist(b));
  }
}
