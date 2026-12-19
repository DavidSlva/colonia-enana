// Lo que no se ve al arrancar se carga con import() (tope del bundle de la pantalla: scripts/revisar-bundle.mjs).
// `perezoso(() => import("./x"))` da un módulo que se pide una sola vez: `m` es null hasta que llega, `cargar()`
// lo pide (o devuelve la misma promesa) y `precargarEnReposo` los pide uno por uno cuando el teléfono está libre,
// para que al tocar un panel ya esté y el toque no espere.

export interface Perezoso<T> {
  /** El módulo, o null si todavía no llegó. */
  m: T | null;
  /** Pide el módulo (una sola vez) y devuelve la promesa. */
  cargar(): Promise<T>;
}

export function perezoso<T>(f: () => Promise<T>): Perezoso<T> {
  let p: Promise<T> | null = null;
  const o: Perezoso<T> = {
    m: null,
    cargar: () =>
      (p ??= f().then(
        (m) => (o.m = m),
        (err) => {
          p = null; // sin red y sin caché: se reintenta en el próximo toque
          throw err;
        },
      )),
  };
  return o;
}

/**
 * Llama a `f` con el módulo ya cargado: en el acto si está, o cuando llegue. Para abrir un panel desde un toque.
 * Si no se puede cargar (sin red y sin caché), `fallo` recibe el error.
 */
export function conModulo<T>(p: Perezoso<T>, f: (m: T) => void, fallo?: (err: unknown) => void): void {
  if (p.m) return f(p.m);
  p.cargar().then(f, (err) => (fallo ? fallo(err) : console.warn("No se pudo cargar una parte de la pantalla", err)));
}

type Reposo = (cb: () => void, o?: { timeout: number }) => number;

/** Pide los módulos uno por uno cuando el teléfono está libre (requestIdleCallback, o un temporizador si no hay). */
export function precargarEnReposo(lista: Perezoso<unknown>[], esperaMs = 1500): void {
  const ric: Reposo =
    (globalThis as unknown as { requestIdleCallback?: Reposo }).requestIdleCallback ?? ((cb) => setTimeout(cb, 200) as unknown as number);
  let i = 0;
  const siguiente = () => {
    while (i < lista.length && lista[i].m) i++;
    if (i >= lista.length) return;
    const p = lista[i++];
    p.cargar().then(
      () => ric(siguiente, { timeout: 2000 }),
      () => ric(siguiente, { timeout: 2000 }),
    );
  };
  setTimeout(() => ric(siguiente, { timeout: 3000 }), esperaMs);
}
