// Fase 6g, tramo 2: la pantalla de la elaboración (repisa, piezas, encargo) se carga con import() aparte,
// por el tope del bundle de la pantalla (scripts/revisar-bundle.mjs). Hasta que llega, sus tarjetas no se dibujan.
type ElabUi = typeof import("./elab-ui");
export let elabUi: ElabUi | null = null;
let cargando: Promise<ElabUi> | null = null;
export function cargarElabUi(): Promise<ElabUi> {
  return (cargando ??= import("./elab-ui").then((m) => (elabUi = m)));
}
