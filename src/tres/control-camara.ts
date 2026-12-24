/**
 * Vista 3D: el control de la cámara (2026-12-23). Reemplaza a OrbitControls: nada se mueve solo (sin inercia ni
 * deriva al soltar, sin giros automáticos) y el jugador maneja centro, giro, inclinación y distancia. La lógica pura
 * está en camara.ts; aquí van los eventos y la cámara de three.
 *
 * - PC: izquierdo o rueda (botón del medio) arrastran = mover; derecho arrastrar = girar (horizontal) e inclinar
 *   (vertical); rueda = acercar; teclado (lo lee el motor): WASD/flechas, Q/E, Z/X o T/G, + / -, Inicio.
 * - Celular: un dedo mueve; dos dedos pellizcan y giran, o inclinan si se arrastran juntos en vertical; dos toques
 *   seguidos con dos dedos vuelven a la vista de siempre (2026-12-24: reemplaza al botón ⌂ en el celular).
 *   Un dedo no mueve la vista hasta pasar `HOLGURA` px (lo de menos es un toque a una casilla, como en el 2D); el giro
 *   con dos dedos tiene su propio umbral (`GestoDosDedos.UMBRAL_GIRO`) para que arrastrar no gire sin querer.
 * Con una herramienta, el motor toma el primer botón o el primer dedo antes que este control (en captura).
 */
import * as THREE from "three";
import {
  acercar, GestoDosDedos, GIRO_POR_PX, girar, girar90, inclinar, INCLINA_POR_PX, limitar, mover, moverCasillas, pasoViaje,
  POR_DEFECTO, posicion, restaurar, type Angulo, type EstadoCamara, type TamMapa, type Viaje,
} from "./camara";

interface Dedo { x: number; y: number }

/** Px que puede moverse un dedo (o el ratón) sin mover la vista: sigue siendo un toque (el motor usa la misma cifra). */
export const HOLGURA = 8;
/** Un toque con dos dedos dura menos que esto (ms) y no pasa el umbral del gesto. */
export const TOQUE_DOS_MS = 300;
/** Entre dos toques con dos dedos, como mucho (ms), para que cuenten como doble toque. */
export const DOBLE_TOQUE_MS = 450;

export class ControlCamara {
  readonly s: EstadoCamara = { x: 64, y: 64, z: 0, ...POR_DEFECTO };
  /** El punto mirado en coordenadas de three (lo leen el sol, las luces y lo que se pide al worker). */
  readonly target = new THREE.Vector3(64, 0, 64);
  mapa: TamMapa | null = null;
  /** Nivel del corte: `s.z` va hacia él en unos cuadros (el ángulo no cambia). */
  zObjetivo = 0;
  /** Hubo dos dedos desde que se apoyó el primero (el soltar no es un toque). */
  multitoque = false;
  /** Se llama cuando el jugador cambió el ángulo (para recordarlo). */
  alCambiarAngulo: ((a: Angulo) => void) | null = null;
  /** Se llama tras el doble toque con dos dedos (ya restaurada la vista). */
  alDobleToqueDos: (() => void) | null = null;
  /** El primer dedo ya pasó la holgura (mueve la vista). */
  private libre = false;
  private inicio: Dedo = { x: 0, y: 0 };
  private dosDesde = 0;
  private ultimoToqueDos = -1e9;
  private readonly dedos = new Map<number, Dedo>();
  private gesto: GestoDosDedos | null = null;
  private boton = -1;
  private viaje: Viaje | null = null;
  private readonly quitar: (() => void)[] = [];

  constructor(public camera: THREE.PerspectiveCamera, private readonly el: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(ev: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      el.addEventListener(ev, f as EventListener, opt);
      this.quitar.push(() => el.removeEventListener(ev, f as EventListener, opt));
    };
    on("pointerdown", (e) => this.abajo(e));
    on("pointermove", (e) => this.movio(e));
    on("pointerup", (e) => this.arriba(e));
    on("pointercancel", (e) => this.arriba(e));
    on("lostpointercapture", (e) => this.arriba(e));
    on("wheel", (e) => {
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.acercar(Math.exp(Math.max(-200, Math.min(200, d)) * 0.0015));
    }, { passive: false });
    this.aplicar();
  }

  private alto(): number {
    return this.el.clientHeight || innerHeight;
  }

  /** Un dedo o botón que el motor no tomó (o que soltó una herramienta). */
  tomar(id: number, x: number, y: number, boton = 0): void {
    this.dedos.set(id, { x, y });
    if (this.dedos.size === 1) { this.boton = boton; this.multitoque = false; this.libre = false; this.inicio = { x, y }; }
    if (this.dedos.size === 2) {
      const [a, b] = [...this.dedos.values()];
      this.gesto = new GestoDosDedos(a, b);
      this.multitoque = true;
      this.dosDesde = performance.now();
    }
    this.viaje = null; // tocar corta un "ir a" en curso
  }

  private abajo(e: PointerEvent): void {
    if (this.dedos.size >= 2 && e.pointerType === "touch") return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    this.tomar(e.pointerId, e.clientX, e.clientY, e.button);
  }

  private movio(e: PointerEvent): void {
    const d = this.dedos.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!dx && !dy) return;
    if (this.dedos.size >= 2 && this.gesto) {
      d.x = e.clientX; d.y = e.clientY;
      const [a, b] = [...this.dedos.values()];
      const r = this.gesto.mover(a, b);
      // Como los mapas del teléfono: los dos dedos hacia arriba inclinan hacia rasante; hacia abajo, hacia la vista desde arriba.
      if (r.modo === "inclinar") this.cambiarAngulo(() => inclinar(this.s, r.dy * INCLINA_POR_PX));
      else if (r.modo === "pellizco") {
        mover(this.s, r.dx, r.dy, this.alto(), this.mapa);
        this.cambiarAngulo(() => { acercar(this.s, r.escala); girar(this.s, r.giro); }); // el mapa gira con los dedos
      }
      this.aplicar();
      return;
    }
    if (!this.libre) {
      // Holgura: hasta HOLGURA px es un toque; al pasarla, la vista recupera lo que el dedo ya se movió (d no cambió).
      if (Math.hypot(e.clientX - this.inicio.x, e.clientY - this.inicio.y) <= HOLGURA) return;
      this.libre = true;
    }
    d.x = e.clientX; d.y = e.clientY;
    if (this.boton === 2) this.cambiarAngulo(() => { girar(this.s, -dx * GIRO_POR_PX); inclinar(this.s, dy * INCLINA_POR_PX); });
    else mover(this.s, dx, dy, this.alto(), this.mapa);
    this.aplicar();
  }

  private arriba(e: PointerEvent): void {
    if (!this.dedos.delete(e.pointerId)) return;
    if (this.dedos.size === 1 && this.gesto) this.toqueDos(this.gesto.modo === "nada", e.type === "pointerup");
    if (this.dedos.size < 2) this.gesto = null;
    // El dedo que queda tras dos no mueve la vista de golpe: vuelve a contar la holgura desde donde está.
    if (this.dedos.size === 1) { const [d] = [...this.dedos.values()]; this.inicio = { ...d }; this.libre = false; }
    if (this.dedos.size === 0) this.boton = -1;
    // Sin inercia: al soltar, la vista queda donde está.
  }

  /** Terminó un gesto de dos dedos: si fue un toque corto y quieto, cuenta para el doble toque (restaurar la vista). */
  private toqueDos(quieto: boolean, soltado: boolean, ahora = performance.now()): void {
    if (!quieto || !soltado || ahora - this.dosDesde > TOQUE_DOS_MS) { this.ultimoToqueDos = -1e9; return; }
    if (ahora - this.ultimoToqueDos <= DOBLE_TOQUE_MS) {
      this.ultimoToqueDos = -1e9;
      this.restaurar();
      this.alDobleToqueDos?.();
    } else this.ultimoToqueDos = ahora;
  }

  /** Suelta todo (al perder el foco o al tomar una herramienta). */
  soltar(): void {
    this.dedos.clear();
    this.gesto = null;
    this.boton = -1;
  }

  private cambiarAngulo(f: () => void): void {
    const a = { giro: this.s.giro, inclina: this.s.inclina, dist: this.s.dist };
    f();
    if (a.giro !== this.s.giro || a.inclina !== this.s.inclina || a.dist !== this.s.dist) this.alCambiarAngulo?.({ giro: this.s.giro, inclina: this.s.inclina, dist: this.s.dist });
  }

  // --- Lo que piden el teclado y los botones ---

  acercar(f: number): void { this.cambiarAngulo(() => acercar(this.s, f)); this.aplicar(); }
  girar(d: number): void { this.cambiarAngulo(() => girar(this.s, d)); this.aplicar(); }
  girar90(sentido: 1 | -1): void { this.cambiarAngulo(() => girar90(this.s, sentido)); this.aplicar(); }
  inclinar(g: number): void { this.cambiarAngulo(() => inclinar(this.s, g)); this.aplicar(); }
  restaurar(): void { this.cambiarAngulo(() => restaurar(this.s)); this.aplicar(); }
  moverCasillas(der: number, ade: number): void { moverCasillas(this.s, der, ade, this.mapa); this.viaje = null; this.aplicar(); }
  ponerAngulo(a: Angulo): void { this.s.giro = a.giro; this.s.inclina = a.inclina; this.s.dist = a.dist; limitar(this.s, this.mapa); this.aplicar(); }
  angulo(): Angulo { return { giro: this.s.giro, inclina: this.s.inclina, dist: this.s.dist }; }

  /** Pone el centro de una vez (al abrir un mapa). */
  centrar(x: number, y: number, z: number): void {
    this.viaje = null;
    this.s.x = x; this.s.y = y; this.s.z = z; this.zObjetivo = z;
    limitar(this.s, this.mapa);
    this.aplicar();
  }
  /** "Ver"/"ir a" que pidió el jugador: solo el centro, con una transición corta. */
  irA(x: number, y: number, ahora = performance.now()): void {
    this.viaje = { x0: this.s.x, y0: this.s.y, x1: x, y1: y, t0: ahora };
  }

  /** Un cuadro: la transición pedida y el paso de nivel. true si algo cambió. */
  update(ahora = performance.now(), dt = 1 / 60): boolean {
    let cambio = false;
    if (this.viaje) {
      const p = pasoViaje(this.viaje, ahora);
      this.s.x = p.x; this.s.y = p.y;
      if (p.fin) this.viaje = null;
      limitar(this.s, this.mapa);
      cambio = true;
    }
    if (Math.abs(this.s.z - this.zObjetivo) > 0.005) {
      this.s.z += (this.zObjetivo - this.s.z) * Math.min(1, dt * 10);
      if (Math.abs(this.s.z - this.zObjetivo) <= 0.005) this.s.z = this.zObjetivo;
      cambio = true;
    }
    this.aplicar();
    return cambio;
  }

  /** Lleva el estado a la cámara de three. */
  aplicar(): void {
    const p = posicion(this.s);
    this.camera.position.set(p.px, p.py, p.pz);
    this.target.set(p.tx, p.ty, p.tz);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  dispose(): void {
    for (const q of this.quitar) q();
    this.quitar.length = 0;
  }
}
