/**
 * Arreglo de enteros del tamaño del mapa guardado por páginas (fase 6c, PERF-MAPA-04): solo ocupan memoria las
 * páginas que se escribieron con un valor distinto del de fondo. Una página son PAGE casillas seguidas en el orden
 * del mapa (índice >>> PAGE_SHIFT), así que leer cuesta un corrimiento y dos lecturas, sin divisiones.
 *
 * Todas las páginas sin escribir apuntan a la página 0 del depósito, llena con el valor de fondo y que nunca se
 * escribe. Las páginas no se liberan una por una: `reset()` las devuelve todas de una vez.
 */
export const PAGE_SHIFT = 8;
export const PAGE = 1 << PAGE_SHIFT;
const PAGE_MASK = PAGE - 1;

export class PagedI32 {
  /** Página → posición de su primera casilla en `pool` (0 = la página de fondo, compartida). */
  private off: Int32Array;
  private pool: Int32Array;
  /** Casillas usadas del depósito (múltiplo de PAGE; la primera página es la de fondo). */
  private used = PAGE;

  constructor(public size: number, readonly fill: number) {
    this.off = new Int32Array((size + PAGE - 1) >>> PAGE_SHIFT);
    this.pool = new Int32Array(PAGE * 4).fill(fill);
  }

  get(i: number): number {
    // `| 0`: una casilla más allá del tamaño (el mapa creció, 6c-3) lee el fondo.
    return this.pool[(this.off[i >>> PAGE_SHIFT] | 0) + (i & PAGE_MASK)];
  }

  set(i: number, v: number): void {
    const p = i >>> PAGE_SHIFT;
    if (p >= this.off.length) {
      if (v === this.fill) return;
      this.crecer((p + 1) << PAGE_SHIFT);
    }
    let o = this.off[p];
    if (o === 0) {
      if (v === this.fill) return;
      o = this.alloc(p);
    }
    this.pool[o + (i & PAGE_MASK)] = v;
  }

  /** Fase 6c-3: el mapa creció (GameMap.crecer); las casillas nuevas valen el fondo. */
  crecer(size: number): void {
    if (size <= this.size) return;
    const off = new Int32Array((size + PAGE - 1) >>> PAGE_SHIFT);
    off.set(this.off);
    this.off = off;
    this.size = size;
  }

  /** Todas las casillas vuelven al valor de fondo (se sueltan las páginas). */
  reset(): void {
    this.off.fill(0);
    this.used = PAGE;
    // La página de fondo nunca se escribe y las demás se llenan al pedirlas: no hay que limpiar el depósito.
  }

  /** Páginas escritas (sin la de fondo). */
  pages(): number {
    return (this.used >>> PAGE_SHIFT) - 1;
  }

  private alloc(p: number): number {
    if (this.used + PAGE > this.pool.length) {
      const n = new Int32Array(Math.max(this.pool.length * 2, this.used + PAGE));
      n.set(this.pool.subarray(0, this.used));
      this.pool = n;
    }
    const o = this.used;
    this.used += PAGE;
    this.pool.fill(this.fill, o, o + PAGE);
    this.off[p] = o;
    return o;
  }
}
