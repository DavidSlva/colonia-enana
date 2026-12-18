/**
 * Índice de nombres (AUD3 #5): nombres completos y nombres de pila ya usados, al día con `sim.names` sin
 * recorrerlo entero. Antes, cada colono nuevo armaba un Set con todos los nombres (O(n) por colono, O(n²)
 * al crear 10 000: 8,7 s). `sim.names` solo crece por el final; si se acorta (al cargar), se rehace.
 * No guarda estado propio de la partida: es una caché que siempre da lo mismo que recorrer la lista.
 */
export class NameIndex {
  /** Nombres completos usados alguna vez (vivos y difuntos). */
  readonly full = new Set<string>();
  /** Nombres de pila usados alguna vez (primera palabra). */
  readonly first = new Set<string>();
  private seen = 0;

  sync(names: readonly string[]): this {
    if (names.length < this.seen) {
      this.full.clear();
      this.first.clear();
      this.seen = 0;
    }
    for (let k = this.seen; k < names.length; k++) {
      const n = names[k];
      this.full.add(n);
      this.first.add(firstNameOf(n));
    }
    this.seen = names.length;
    return this;
  }
}

/** Nombre de pila ("Hilda Musgo II" → "Hilda"). */
export function firstNameOf(name: string): string {
  const k = name.indexOf(" ");
  return k < 0 ? name : name.slice(0, k);
}

const indexes = new WeakMap<readonly string[], NameIndex>();

/** Índice de la lista de nombres (uno por lista), puesto al día. */
export function nameIndex(names: readonly string[]): NameIndex {
  let ix = indexes.get(names);
  if (!ix) indexes.set(names, (ix = new NameIndex()));
  return ix.sync(names);
}
