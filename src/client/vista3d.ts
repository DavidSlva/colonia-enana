/**
 * Vista 3D en el juego (tramo 2, 2026-12-23): lo que va en el bundle de la pantalla. Elige la calidad (prueba de
 * 8 s al abrir y otra a los 5 minutos, src/tres/calidad.ts), carga el motor con import() (three nunca entra en el
 * bundle principal: scripts/revisar-bundle.mjs) y lo conecta con la pantalla del juego (main.ts) por `Juego`.
 * Los paneles, cartas, Pendientes y tarjetas siguen siendo los mismos: el 3D solo cambia el mapa.
 *
 * El ajuste del menú (Sonido y avisos → Vista: Auto / 3D alta / 3D baja / 2D) se guarda en localStorage.
 *
 * La cámara la maneja el jugador (2026-12-23): la prueba mide la vista que tiene, sin girarla ni moverla, y los
 * botones ⟲ ⌂ ⟳ (#cam3d) giran ±90° y restauran la vista.
 *
 * Celular (2026-12-24, decisión "El celular sin botones de cámara"): ⟲ y ⟳ no están (girar es torcer dos dedos) y ⌂
 * es una brújula que sale solo cuando la vista no es la de siempre, encima de la barra de niveles; dos toques con dos
 * dedos hacen lo mismo.
 */
import type { Snapshot, ToSim } from "../core/protocol";
import {
  decidir, medidaValida, modoDe, modoInicial, NOMBRE_MODO, NOMBRE_PREFERENCIA, PREFERENCIAS, PRUEBA_MS, REINTENTO_MS, REPRUEBA_MS,
  type Medida, type Modo, type Modo3D, type Preferencia,
} from "../tres/calidad";
import type { Rect3, Toque, Vista3D } from "../tres/motor";
import { normalizarGiro, POR_DEFECTO, type Angulo } from "../tres/camara";

/** El celular: sin botones de cámara (la misma consulta que style.css). */
export const MOVIL = "(pointer: coarse) and (max-width: 1199px)";

/** La vista no es la de siempre: girada, inclinada o muy lejos o muy cerca (entonces sale la brújula en el celular). */
export function fueraDeVista(a: Angulo): boolean {
  return Math.abs(normalizarGiro(a.giro - POR_DEFECTO.giro)) > 0.03 || Math.abs(a.inclina - POR_DEFECTO.inclina) > 1.5
    || a.dist > POR_DEFECTO.dist * 2 || a.dist < POR_DEFECTO.dist / 2;
}

export interface Juego {
  canvas2D: HTMLCanvasElement;
  canvas3D: HTMLCanvasElement;
  send(m: ToSim): void;
  viewZ(): number;
  setZ(z: number): void;
  tocar(t: Toque): void;
  herramienta(): boolean;
  colorHerramienta(): string;
  previa(r: Rect3 | null): void;
  confirmar(r: Rect3): void;
  cam: { cx: number; cy: number };
  seleccionado(): number | null;
  aviso(texto: string): void;
  info(texto: string): void;
  toast(texto: string): void;
  /** Se cambió a 3D o a 2D (para volver a dibujar el 2D). */
  cambio(activa3D: boolean): void;
  /** Z2: no mostrar el rectángulo del arrastre (mover o agrandar una zona dibuja su propia vista previa). */
  ocultarRect?(): boolean;
}

const CLAVE = "colonia-enana:vista";
const leerPref = (): Preferencia => {
  try {
    const v = localStorage.getItem(CLAVE);
    return (PREFERENCIAS as readonly string[]).includes(v ?? "") ? (v as Preferencia) : "auto";
  } catch {
    return "auto";
  }
};

function hayWebgl2(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

export class Vista3DJuego {
  pref: Preferencia = leerPref();
  modo: Modo = "2d";
  /** Lo que se decidió y por qué (lo muestra el menú). */
  porque = "";
  private motor: Vista3D | null = null;
  private cargando: Promise<Vista3D | null> | null = null;
  private ultima: Snapshot | null = null;
  private probando = false;
  private reprueba = 0;
  private readonly webgl2 = hayWebgl2();
  private readonly tactil = matchMedia("(pointer: coarse)").matches;
  private perdidas = 0;
  private arrancado = false;
  private readonly movil = typeof matchMedia === "function" ? matchMedia(MOVIL) : null;

  constructor(private readonly j: Juego) {
    this.engancharMenu();
    this.engancharBotones();
  }

  /** Botones de la cámara 3D: girar ±90° y restaurar la vista. */
  private engancharBotones(): void {
    const on = (id: string, f: (v: Vista3D) => void) => document.getElementById(id)?.addEventListener("click", () => { if (this.motor && this.activa) f(this.motor); });
    on("cam-izq", (v) => v.girar90(-1));
    on("cam-der", (v) => v.girar90(1));
    on("cam-casa", (v) => v.restaurarVista());
    addEventListener("resize", () => this.ubicarBotones());
    this.movil?.addEventListener?.("change", () => this.ubicarBotones());
  }

  /** El ángulo cambió: la brújula del celular aparece fuera de la vista de siempre y su aguja sigue el giro. */
  private angulo(a: Angulo): void {
    const b = document.getElementById("cam3d"), casa = document.getElementById("cam-casa");
    if (!b || !casa) return;
    const fuera = fueraDeVista(a);
    if (b.classList.contains("fuera") !== fuera) { b.classList.toggle("fuera", fuera); this.ubicarBotones(); }
    // La aguja apunta al norte del mapa: con la cámara girada `giro`, el norte queda girado `giro` en el sentido del reloj.
    casa.style.setProperty("--giro", `${(a.giro * 180) / Math.PI}deg`);
  }

  /**
   * Los botones van en columna a la izquierda de la barra de niveles, a la altura de su borde de arriba: sin taparla
   * ni tapar los encargos (arriba) ni el registro (abajo a la izquierda).
   */
  private ubicarBotones(): void {
    const b = document.getElementById("cam3d"), z = document.getElementById("zbar");
    if (!b || !z || b.hidden) return;
    const r = z.getBoundingClientRect();
    if (!r.height) return;
    if (this.movil?.matches) {
      // Celular: la brújula sola, centrada sobre la barra de niveles.
      const h = b.getBoundingClientRect().height || 44, w = b.getBoundingClientRect().width || 44;
      b.style.top = `${Math.round(r.top - h - 8)}px`;
      b.style.right = `${Math.round(innerWidth - r.right + (r.width - w) / 2)}px`;
      return;
    }
    b.style.top = `${Math.round(r.top)}px`;
    b.style.right = `${Math.round(innerWidth - r.left + 8)}px`;
  }

  /** true si el mapa se dibuja en 3D (el 2D no dibuja). */
  get activa(): boolean {
    return this.modo !== "2d" && !!this.motor;
  }

  /** Cada foto del worker. La primera arranca la elección de la calidad. */
  foto(s: Snapshot): void {
    this.ultima = s;
    if (!this.arrancado) { this.arrancado = true; void this.arrancar(); }
    if (this.motor && this.modo !== "2d") {
      this.motor.ponerElegido(this.j.seleccionado());
      this.motor.foto(s);
    }
  }

  /** La barra de niveles cambió el nivel visible. */
  corte(z: number): void {
    this.motor?.ponerCorte(z);
  }

  private async cargar(modo: Modo3D): Promise<Vista3D | null> {
    if (this.motor) { this.motor.ponerModo(modo); return this.motor; }
    this.cargando ??= import("../tres/motor").then((m) => {
      const v = new m.Vista3D({
        canvas: this.j.canvas3D,
        modo,
        pedir: (z0, z1, cx, cy) => this.j.send({ type: "tres", on: true, z0, z1, cx, cy }),
        alTocar: (t) => this.j.tocar(t),
        herramienta: () => this.j.herramienta(),
        colorHerramienta: () => this.j.colorHerramienta(),
        alPrevia: (r) => this.j.previa(r),
        alConfirmar: (r) => this.j.confirmar(r),
        alNivel: (d) => this.j.setZ(this.j.viewZ() + d),
        alPerderContexto: (n) => this.contextoPerdido(n),
        camara2D: { get: () => this.j.cam, set: (cx, cy) => { this.j.cam.cx = cx; this.j.cam.cy = cy; } },
        tecladoOcupado: () => !!document.querySelector("dialog[open]:not(.columna)"), // tramo 3: la columna no para el mapa
        ocultarRect: () => !!this.j.ocultarRect?.(),
        alAngulo: (a) => this.angulo(a),
        alDobleToqueDos: () => this.j.toast("Vista de siempre."),
      });
      v.corte = this.j.viewZ();
      this.motor = v;
      return v;
    }).catch((e) => {
      this.j.aviso(`Vista 3D: no se pudo cargar el motor (${String(e)}); queda el 2D.`);
      return null;
    });
    const v = await this.cargando;
    v?.ponerModo(modo);
    return v;
  }

  private mostrar(modo: Modo): void {
    const antes = this.activa;
    this.modo = modo;
    const en3D = modo !== "2d" && !!this.motor;
    this.j.canvas3D.hidden = !en3D;
    this.j.canvas2D.style.visibility = en3D ? "hidden" : "";
    const botones = document.getElementById("cam3d");
    if (botones) { botones.hidden = !en3D; this.ubicarBotones(); }
    this.motor?.activar(en3D);
    if (en3D) {
      this.motor!.ponerCorte(this.j.viewZ());
      this.motor!.repedir(); // el próximo cuadro prende "tres" en el worker con los niveles visibles
      if (this.ultima) this.motor!.foto(this.ultima);
    } else this.j.send({ type: "tres", on: false });
    if (antes !== en3D) this.j.cambio(en3D);
    this.pintarMenu();
  }

  private async arrancar(): Promise<void> {
    clearTimeout(this.reprueba);
    if (this.pref !== "auto") {
      const m = modoDe(this.pref, this.webgl2);
      this.porque = m === "2d" && this.pref !== "2d" ? "este navegador no tiene WebGL2" : "elegida a mano";
      if (m === "2d") return this.mostrar("2d");
      const v = await this.cargar(m);
      this.mostrar(v ? m : "2d");
      return;
    }
    const inicial = modoInicial(this.tactil, this.webgl2);
    if (inicial === "2d") {
      this.porque = "este navegador no tiene WebGL2";
      this.j.info("Vista: 2D (sin WebGL2).");
      return this.mostrar("2d");
    }
    await this.probar(inicial);
  }

  /**
   * Prueba `modo` (8 s), decide y, si hace falta, prueba el siguiente. Mide la vista que el jugador tiene, mientras
   * juega: no mueve ni gira la cámara. Si la medida no valió (pestaña oculta: no se dibujó), lo intenta más tarde.
   */
  private async probar(modo: Modo3D): Promise<void> {
    const v = await this.cargar(modo);
    if (!v) return this.mostrar("2d");
    this.mostrar(modo);
    this.probando = true;
    const t0 = performance.now();
    while (!v.listo && performance.now() - t0 < 15_000) await new Promise((r) => setTimeout(r, 100));
    const r = await v.medir(PRUEBA_MS);
    this.probando = false;
    if (this.pref !== "auto") return; // se cambió a mano mientras tanto
    if (!medidaValida(r.cuadros, r.cubierto, PRUEBA_MS)) {
      clearTimeout(this.reprueba);
      this.reprueba = window.setTimeout(() => void this.probar(modo), REINTENTO_MS);
      return;
    }
    const nav = navigator as Navigator & { deviceMemory?: number };
    const med: Medida = { webgl2: true, p95: r.p95, mb: v.memoria().total, memoria: nav.deviceMemory, perdidas: this.perdidas };
    const d = decidir(modo, med);
    const txt = `${NOMBRE_MODO[modo]}: cuadro p95 ${r.p95.toFixed(1)} ms (${r.fps.toFixed(0)} fps), ${med.mb} MB de GPU`
      + `${med.memoria !== undefined ? `, ${med.memoria} GB de memoria` : ""}`;
    if ("probar" in d) {
      this.j.info(`Vista 3D: ${txt} → no alcanza, pruebo ${NOMBRE_MODO[d.probar]}.`);
      return this.probar(d.probar);
    }
    this.porque = `${txt}`;
    this.j.info(`Vista 3D: ${txt} → ${NOMBRE_MODO[d.modo]}.`);
    if (d.modo === "2d") this.j.toast("Este equipo no alcanza para el 3D: queda la vista 2D (Menú → Sonido y avisos → Vista).");
    else if (d.modo !== modo) v.ponerModo(d.modo); // p. ej. la baja justa queda en mínima sin volver a probar
    this.mostrar(d.modo);
    // Se vuelve a medir a los 5 minutos de juego (el calor baja la frecuencia de los teléfonos); solo baja.
    if (d.modo !== "2d") this.reprueba = window.setTimeout(() => void this.probar(d.modo as Modo3D), REPRUEBA_MS);
  }

  private contextoPerdido(n: number): void {
    this.perdidas = n;
    this.j.aviso(`Vista 3D: se perdió el contexto WebGL (${n} en esta sesión).`);
    if (n >= 2 && this.pref === "auto" && !this.probando) {
      this.porque = "el contexto WebGL se perdió dos veces";
      clearTimeout(this.reprueba);
      this.j.toast("La vista 3D se cayó dos veces: vuelvo a la vista 2D.");
      this.mostrar("2d");
    }
  }

  // --- Menú: Vista (Auto / 3D alta / 3D baja / 2D) ---

  private boton(): HTMLButtonElement | null {
    return document.getElementById("o-vista") as HTMLButtonElement | null;
  }
  private engancharMenu(): void {
    const b = this.boton();
    if (!b) return;
    b.addEventListener("click", () => {
      const i = PREFERENCIAS.indexOf(this.pref);
      this.pref = PREFERENCIAS[(i + 1) % PREFERENCIAS.length];
      try { localStorage.setItem(CLAVE, this.pref); } catch { /* sin almacenamiento: vale para esta sesión */ }
      this.j.info(`Vista: ${NOMBRE_PREFERENCIA[this.pref]} (a mano).`);
      void this.arrancar();
    });
    this.pintarMenu();
  }
  private pintarMenu(): void {
    const b = this.boton();
    if (!b) return;
    b.innerHTML = `Vista <b>${NOMBRE_PREFERENCIA[this.pref]}</b>`;
    const info = document.getElementById("o-vista-info");
    if (info) info.textContent = `Ahora: ${NOMBRE_MODO[this.modo]}${this.porque ? ` (${this.porque})` : ""}. Auto mide 8 s al abrir y otra vez a los 5 minutos, sin mover la cámara.`;
  }

  /** Z2: el motor, si el mapa se dibuja en 3D (para proyectar las zonas y su ✓ ✕). */
  get vista(): Vista3D | null {
    return this.activa ? this.motor : null;
  }
}
