/**
 * CAVA-02 (ficha 16b, 2026-12-24): Mover una sala que la colonia va a cavar sola. ↔ Mover en su tarjeta → el próximo
 * toque en el mapa pide la prueba al núcleo (query "cava_mover", no cambia la partida) → el fantasma de la sala en ese
 * sitio (se suma a `Snapshot.obras`: el mismo hueco punteado de las obras solas, en 2D y 3D) y una tira con lo que dice
 * el núcleo: "Aquí sí: …" con ✓ Abrir aquí y ✕ Cancelar, o "Aquí no: …" (otro toque prueba otro sitio). Confirmar es
 * la orden `{type:"obra", act:"mover"}` de siempre. Botones de 44 px. Pequeño: va en el bundle de la pantalla.
 */
import type { CavaPreviaMsg, Snapshot, ToSim } from "../core/protocol";
import { CAVA2 } from "../content/cava";

/** Estado de la obra fantasma (ObraEstado.Fantasma de systems/obras.ts). */
const FANTASMA = 0;

export class CavaMover {
  /** Casilla de la sala que se mueve (null: no se está moviendo nada). */
  private pos: number | null = null;
  private to = -1;
  private previa: CavaPreviaMsg | null = null;
  private tira: HTMLDivElement | null = null;

  constructor(
    private readonly send: (m: ToSim) => void,
    private readonly toast: (t: string) => void,
    private readonly cambio: () => void,
  ) {}

  activo(): boolean {
    return this.pos !== null;
  }

  /** ↔ Mover de la tarjeta: espera el toque de destino. */
  empezar(pos: number, ayuda?: string): void {
    this.pos = pos;
    this.previa = null;
    this.toast(ayuda ?? "↔ Toca dónde abrir la sala (junto a lo ya cavado).");
  }

  /** Un toque en el mapa mientras se mueve (`to` −1: fuera del mapa, no hace nada). */
  tocar(to: number): void {
    if (this.pos === null || to < 0) return;
    this.to = to;
    this.send({ type: "query", what: "cava_mover", pos: this.pos, to });
  }

  /** La respuesta del núcleo: el fantasma y la tira. */
  alPrevia(m: CavaPreviaMsg): void {
    if (this.pos === null || m.pos !== this.pos || m.to !== this.to) return;
    this.previa = m.ok ? m : null;
    this.mostrar(m);
    this.cambio();
  }

  /** Suma el fantasma de la prueba a las obras del nivel de la foto (antes de dibujar). */
  inyectar(s: Snapshot): void {
    const p = this.previa;
    if (!p) return;
    let base = s.obras ?? new Int16Array(0);
    if (s.z === p.antesZ && p.antes.length) {
      // El fantasma de donde está hoy se esconde: se ve solo dónde quedaría.
      const fuera = new Set<number>();
      for (let j = 0; j < p.antes.length; j += 2) fuera.add(p.antes[j] * 65536 + p.antes[j + 1]);
      const keep: number[] = [];
      for (let k = 0; k + 3 < base.length; k += 4) if (!fuera.has(base[k] * 65536 + base[k + 1])) keep.push(base[k], base[k + 1], base[k + 2], base[k + 3]);
      base = Int16Array.from(keep);
      s.obras = base;
    }
    if (s.z !== p.z) return;
    const out = new Int16Array(base.length + (p.celdas.length / 2) * 4);
    out.set(base);
    let k = base.length;
    for (let j = 0; j < p.celdas.length; j += 2) {
      out[k++] = p.celdas[j];
      out[k++] = p.celdas[j + 1];
      out[k++] = 0; // forma 0: el hueco por cavar
      out[k++] = FANTASMA;
    }
    s.obras = out;
  }

  /** Cierra sin mover. */
  cancelar(): void {
    this.pos = null;
    this.previa = null;
    if (this.tira) this.tira.hidden = true;
    this.cambio();
  }

  private confirmar(): void {
    const p = this.previa;
    const pos = this.pos;
    this.cancelar();
    if (!p || pos === null) return;
    this.send({ type: "obra", pos, act: "mover", to: p.to });
  }

  private mostrar(m: CavaPreviaMsg): void {
    let t = this.tira;
    if (!t) {
      t = document.createElement("div");
      t.id = "cava-mover";
      t.setAttribute("role", "alertdialog");
      t.innerHTML = `<p></p><div class="tip-btns"><button type="button" data-cm="no">${CAVA2.cancelar}</button><button type="button" data-cm="si">${CAVA2.abrir}</button></div>`;
      t.addEventListener("click", (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cm]");
        if (!b) return;
        if (b.dataset.cm === "si") this.confirmar();
        else this.cancelar();
      });
      document.body.appendChild(t);
      this.tira = t;
    }
    t.querySelector("p")!.textContent = m.ok ? m.texto : `${m.texto} Toca otro sitio.`;
    const si = t.querySelector<HTMLButtonElement>('[data-cm="si"]')!;
    si.hidden = !m.ok;
    t.classList.toggle("no", !m.ok);
    t.hidden = false;
  }
}
