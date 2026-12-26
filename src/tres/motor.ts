/**
 * Vista 3D, tramo 2: el motor. Dibuja con Three.js (WebGL2) la foto del worker del juego (`Snapshot.tres`, con los
 * bloques de 16×16 cambiados de los niveles pedidos) y los modelos del registro (modelos/registro.ts).
 *
 * - Terreno por lotes de 32×32 casillas (lotes.ts) mallados en un worker propio (malla-worker.ts), solo de los
 *   niveles visibles y lo cercano primero: 4 mallas por lote como mucho (opaca, agua, tapa, arriba).
 * - Sombras solo cerca del centro de la vista: la cámara de la sombra es una caja de `sombraRadio` casillas que sigue
 *   al centro, y three descarta para la pasada de sombra lo que cae fuera de ella.
 * - Modelos instanciados (api.ts): un InstancedMesh por parte; en cada cuadro cada modelo emite sus instancias.
 * - Corte de maqueta: los niveles por encima del elegido se ocultan; el elegido muestra sus tapas.
 * - Cámara (control-camara.ts, camara.ts): la maneja el jugador y nada la mueve sola. Ratón (izquierdo o rueda
 *   mueven, derecho gira e inclina, rueda acerca), teclado (WASD/flechas, Q/E giran, Z/X o T/G inclinan, + / -
 *   acercan, Inicio restaura; R/F, RePág/AvPág y Mayús + rueda cambian de nivel) y táctil (un dedo mueve; dos
 *   pellizcan y giran, o inclinan si se arrastran juntos en vertical). Con una herramienta elegida, arrastrar
 *   (izquierdo o un dedo) marca un rectángulo sobre el nivel del corte, como en el 2D.
 *
 * Lo usan la pantalla del juego (src/client/vista3d.ts, con import()) y la página de prueba (tres.html, main.ts).
 */
import * as THREE from "three";
import { TICKS_PER_DAY } from "../core/calendar";
import {
  AGENT_STRIDE, A_X, A_Y, A_ACT, A_ID, A_PERSON, A_FLAGS, A_GEAR, A_MOOD, A_HUNGER, FAUNA_STRIDE, F_ID, F_SPECIES, F_X, F_Y, F_FLAGS,
  TRES_B, type Snapshot, type TresFoto,
} from "../core/protocol";
import { AJUSTES, p95, type Ajustes, type Modo3D } from "./calidad";
import { anguloATexto, anguloDePartida, anguloDeTexto, FOV, recordarPartida, type Angulo, type EstadoCamara } from "./camara";
import { ControlCamara } from "./control-camara";
import { LOTE } from "./lotes";
import type { Malla, Mapa3 } from "./malla";
import type { AMalla, DeMalla } from "./malla-worker";
import type { AnimalVista, ColonoVista, Detalle, FotoModelos, Modelo3D } from "./modelos/api";
import { MODELOS } from "./modelos/registro";
import { LUZ_ENANO } from "./modelos/comun";
import { peleaDe } from "./modelos/pelea";
import { llegadaDe } from "./modelos/llegada";
import { asaltoDe } from "./modelos/asalto";
import { cazaDe } from "./modelos/caza";
import { SonidoPelea } from "./sonido-pelea";
import type { Eco } from "./ecos";
import { CIELO_HONDO, GRAFICOS, cieloDe, lejosDe, nieblaDe, radioSombra, type Cielo, type Graficos } from "./aspecto";

export interface Toque {
  x: number;
  y: number;
  z: number;
  /** Colono tocado (id del agente), si lo hay. */
  agente: number | null;
}
export interface Rect3 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OpcionesVista {
  canvas: HTMLCanvasElement;
  modo: Modo3D;
  /** Cambios sobre los ajustes del modo (para medir por partes: ?sombras=0, ?escala=…). */
  ajustes?: Partial<Ajustes>;
  /** Manda al worker del juego (para "tres": los niveles pedidos y el centro). */
  pedir(z0: number, z1: number, cx: number, cy: number): void;
  alTocar?(t: Toque): void;
  /** true si hay una herramienta elegida: arrastrar marca un rectángulo en vez de mover la cámara. */
  herramienta?(): boolean;
  /** Color del rectángulo de la herramienta (CSS). */
  colorHerramienta?(): string;
  alPrevia?(r: Rect3 | null): void;
  alConfirmar?(r: Rect3): void;
  /** Teclado o Mayús + rueda: subir (-1) o bajar (+1) un nivel. */
  alNivel?(d: number): void;
  alPerderContexto?(veces: number): void;
  /** La cámara del 2D (centro en casillas): la vista la sigue cuando el juego la mueve y la escribe al moverse. */
  camara2D?: { get(): { cx: number; cy: number }; set(cx: number, cy: number): void };
  /** No atender el teclado (un diálogo abierto, un campo de texto). */
  tecladoOcupado?(): boolean;
  /** Z2: no mostrar el rectángulo del arrastre (la pantalla dibuja otra vista previa: mover o agrandar una zona). */
  ocultarRect?(): boolean;
  /** Celular (2026-12-24): cambió el ángulo de la cámara (para mostrar u ocultar el botón de volver a la vista). */
  alAngulo?(a: Angulo): void;
  /** Celular: el jugador volvió a la vista con dos toques de dos dedos. */
  alDobleToqueDos?(): void;
}

interface Lote3 { opaca: THREE.Mesh | null; agua: THREE.Mesh | null; tapa: THREE.Mesh | null; arriba: THREE.Mesh | null; tris: number; bytes: number }
interface ParteViva { im: THREE.InstancedMesh; ids: Int32Array; n: number; elegible: boolean; color: boolean; max: number }
interface ModeloVivo { m: Modelo3D; partes: ParteViva[] }
interface Colono3 extends ColonoVista { px: number; py: number; pz: number; tx: number; ty: number; tz: number; t0: number }
interface Animal3 extends AnimalVista { px: number; py: number; tx: number; ty: number; t0: number }

const bytesDe = (mm: Malla) => mm.pos.byteLength + mm.nor.byteLength + mm.col.byteLength + mm.idx.byteLength;

export class Vista3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  /** La cámara del jugador (control-camara.ts). `controls.target` es el punto mirado. */
  controls: ControlCamara;
  Q: Ajustes;
  modo: Modo3D;
  mapa: Mapa3 | null = null;
  corte = 0;
  ultimaFoto: Snapshot | null = null;
  tres: TresFoto | null = null;
  perdidas = 0;
  readonly medidas = { lotes: 0, msLotes: 0, msLoteMax: 0, msPrimera: 0, lotesPrimera: 0, fotos: 0, msFotoWorker: 0, msFotoWorkerMax: 0, bloques: 0, msFotoResto: 0, fotosResto: 0, msFotoRestoMax: 0 };

  private readonly o: OpcionesVista;
  private readonly mw: Worker;
  private niveles: THREE.Group[] = [];
  private readonly lotes = new Map<number, Lote3>();
  private readonly matOpaca: THREE.MeshLambertMaterial;
  private readonly matTapa: THREE.MeshLambertMaterial;
  private readonly matAgua: THREE.MeshLambertMaterial;
  private readonly hemi = new THREE.HemisphereLight(0xdfeaff, 0x4a3c30, 0.9);
  private readonly sol = new THREE.DirectionalLight(0xfff1d6, 2.2);
  private luces: THREE.PointLight[] = [];
  private modelos: ModeloVivo[] = [];
  private readonly colonos = new Map<number, Colono3>();
  private readonly animales = new Map<number, Animal3>();
  private listaColonos: Colono3[] = [];
  private listaAnimales: Animal3[] = [];
  private tick = 0;
  private corriendo = false;
  private raf = 0;
  private ultimo = performance.now();
  private readonly teclas = new Set<string>();
  private readonly cuadros: number[] = [];
  private midiendo = false;
  private primeraT0 = 0;
  private esperaPrimera = true;
  private pedido = "";
  private verKey = "";
  private ultCam2D = { cx: NaN, cy: NaN };
  /** Ciudades vecinas, parte 2: el mapa que se dibuja ("" la colonia) y el centro y corte de cada uno. */
  private mapaId = "";
  private camPorMapa = new Map<string, { cx: number; cy: number; corte: number }>();
  private readonly rect: THREE.Mesh;
  private readonly anillo: THREE.Mesh;
  private elegido: number | null = null;
  private arrastre: { x0: number; y0: number; x1: number; y1: number; id: number; sx: number; sy: number } | null = null;
  private readonly quitar: (() => void)[] = [];
  private statsT = performance.now();
  private statsN = 0;
  fps = 0;
  msRender = 0;

  constructor(o: OpcionesVista) {
    this.o = o;
    this.modo = o.modo;
    this.Q = { ...AJUSTES[o.modo], ...o.ajustes };
    const canvas = o.canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.Q.aa, powerPreference: "high-performance" });
    // Tono "neutral" (Khronos PBR Neutral): ACES apagaba y viraba los verdes, AgX los lavaba (decisiones, 2026-12-23).
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(0x9cc8e6);
    this.matOpaca = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matTapa = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matAgua = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });
    // Los colores por vértice vienen en sRGB (como los del arte 2D): se pasan a lineal en el sombreador.
    for (const m of [this.matOpaca, this.matTapa, this.matAgua])
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n\tvColor.rgb = pow(vColor.rgb, vec3(2.2));");
        if (m === this.matAgua) this.aguaViva(sh);
      };
    this.matAgua.customProgramCacheKey = () => "agua-" + this.G.aguaViva;
    this.scene.add(this.hemi, this.sol, this.sol.target);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 600);
    this.controls = new ControlCamara(this.camera, canvas);
    this.controls.alCambiarAngulo = (a) => { this.recordarAngulo(a); this.o.alAngulo?.(a); };
    this.controls.alDobleToqueDos = () => this.o.alDobleToqueDos?.();
    // Rectángulo de la herramienta y anillo del colono elegido.
    this.rect = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.35, depthWrite: false }));
    this.rect.visible = false;
    this.rect.renderOrder = 10;
    this.anillo = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    this.anillo.visible = false;
    this.scene.add(this.rect, this.anillo);
    this.aplicarCalidad();
    // Worker del mallado.
    this.mw = new Worker(new URL("./malla-worker.ts", import.meta.url), { type: "module" });
    this.mw.onmessage = (e: MessageEvent<DeMalla>) => this.deMalla(e.data);
    this.engancharEntrada();
    canvas.addEventListener("webglcontextlost", this.alPerder, false);
    this.quitar.push(() => canvas.removeEventListener("webglcontextlost", this.alPerder, false));
    this.medirTam();
  }

  private alPerder = (e: Event): void => {
    e.preventDefault();
    this.perdidas++;
    this.o.alPerderContexto?.(this.perdidas);
  };

  // --- Calidad ---

  /** Cambia el modo (alta, baja, mínima) sin rehacer el contexto (el antialias queda como se creó). */
  ponerModo(modo: Modo3D, ajustes?: Partial<Ajustes>): void {
    const detalleAntes = this.Q.detalle;
    this.modo = modo;
    this.Q = { ...AJUSTES[modo], ...this.o.ajustes, ...ajustes };
    this.aplicarCalidad();
    if (this.Q.detalle !== detalleAntes) this.mallaMsg({ t: "rehacer" });
    this.aplicarNiveles();
  }

  private aplicarCalidad(): void {
    const Q = this.Q;
    const r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio, 2) * Q.escala);
    r.shadowMap.enabled = Q.sombras;
    this.sol.castShadow = Q.sombras;
    if (Q.sombras) {
      this.sol.shadow.mapSize.set(Q.sombraMapa, Q.sombraMapa);
      this.sol.shadow.map?.dispose();
      this.sol.shadow.map = null as unknown as THREE.WebGLRenderTarget;
      this.sol.shadow.bias = -0.0008;
      this.sol.shadow.normalBias = 0.02;
    }
    this.matAgua.transparent = !Q.aguaOpaca;
    this.matAgua.opacity = Q.aguaOpaca ? 1 : 0.72;
    this.matAgua.depthWrite = Q.aguaOpaca;
    this.matAgua.needsUpdate = true;
    for (const m of [this.matOpaca, this.matTapa, this.matAgua]) m.needsUpdate = true;
    for (const l of this.luces) this.scene.remove(l);
    this.luces = [];
    for (let k = 0; k < Q.luces; k++) {
      const l = new THREE.PointLight(0xff9a50, 0, 8, 1.6);
      this.luces.push(l);
      this.scene.add(l);
    }
    this.medirTam();
    for (const lt of this.lotes.values()) for (const me of [lt.opaca, lt.arriba]) if (me) { me.castShadow = Q.sombras; me.receiveShadow = Q.sombras; }
    this.armarModelos();
    this.aplicarAspecto();
  }

  private armarModelos(): void {
    for (const mv of this.modelos) for (const p of mv.partes) { this.scene.remove(p.im); p.im.dispose(); }
    this.modelos = [];
    const det: Detalle = this.Q.detalle;
    for (const m of MODELOS) {
      const partes: ParteViva[] = [];
      for (const p of m.partes(det)) {
        const im = new THREE.InstancedMesh(p.geometria, p.material, p.max);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const color = p.colorPorInstancia !== false;
        if (color) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
        im.castShadow = !!p.sombra && this.Q.sombras;
        im.count = 0;
        im.frustumCulled = false;
        this.scene.add(im);
        partes.push({ im, ids: new Int32Array(p.max), n: 0, elegible: !!p.elegible, color, max: p.max });
      }
      this.modelos.push({ m, partes });
    }
  }

  // --- La foto ---

  /** Una foto del worker del juego (con `tres`). */
  foto(s: Snapshot): void {
    // Ciudades vecinas, parte 2 (la escena, src/core/escena): otra ciudad trae solo su mapa y su gente; lo que la
    // pantalla guarda de la colonia entre fotos (eras, criaturas, zonas) no se dibuja encima.
    if (s.mapa) s = { ...s, edades: undefined, industria: undefined, criaturas: undefined, zonas: undefined };
    this.ultimaFoto = s;
    this.tick = s.tick;
    const t = s.tres;
    if (!t) return;
    this.tres = t;
    this.medidas.fotos++;
    this.medidas.msFotoWorker += t.ms;
    this.medidas.msFotoWorkerMax = Math.max(this.medidas.msFotoWorkerMax, t.ms);
    // Sin las fotos de arranque (las que mandan niveles enteros): el costo de seguir la partida.
    if (t.bloques.length < 64) { this.medidas.fotosResto++; this.medidas.msFotoResto += t.ms; this.medidas.msFotoRestoMax = Math.max(this.medidas.msFotoRestoMax, t.ms); }
    if ((s.mapa ?? "") !== this.mapaId) this.cambiarMapa(s);
    else if (!this.mapa || this.mapa.w !== s.w || this.mapa.h !== s.h || this.mapa.d !== s.d) this.nuevoMapa(s);
    const M = this.mapa!;
    if (t.bloques.length) {
      this.medidas.bloques += t.bloques.length;
      const n = TRES_B * TRES_B, bw = Math.ceil(M.w / TRES_B), bh = Math.ceil(M.h / TRES_B);
      for (let k = 0; k < t.bloques.length; k++) {
        const b = t.bloques[k];
        const z = Math.floor(b / (bw * bh)), r = b % (bw * bh), by = Math.floor(r / bw), bx = r % bw;
        for (let yy = 0; yy < TRES_B; yy++) {
          const y = by * TRES_B + yy;
          if (y >= M.h) break;
          const x0 = bx * TRES_B, ancho = Math.min(TRES_B, M.w - x0);
          const i = (z * M.h + y) * M.w + x0, o = k * n + yy * TRES_B;
          M.tiles.set(t.tiles.subarray(o, o + ancho), i);
          M.mats.set(t.mats.subarray(o, o + ancho), i);
          M.marks.set(t.marks.subarray(o, o + ancho), i);
          // Muros de verdad (parte 1): los muros levantados (sin el arreglo, ninguno en estos bloques).
          if (t.muros) M.muro!.set(t.muros.subarray(o, o + ancho), i);
          else M.muro!.fill(0, i, i + ancho);
        }
        // Muros, parte 2: los techos releen las casas cuando cambia algo del nivel 0.
        if (z === 0) M.murosVer = (M.murosVer ?? 0) + 1;
      }
      // La copia de la pantalla se queda; al worker del mallado van los arreglos de la foto.
      const tr: Transferable[] = [t.bloques.buffer, t.tiles.buffer, t.mats.buffer, t.marks.buffer];
      if (t.muros) tr.push(t.muros.buffer);
      this.mallaMsg({ t: "bloques", ids: t.bloques, tiles: t.tiles, mats: t.mats, marks: t.marks, muros: t.muros }, tr);
    }
    this.alFotoSeres(t, performance.now());
  }

  /**
   * Ciudades vecinas, parte 2: la foto trae otro mapa (`Snapshot.mapa`: la colonia o una ciudad mirada). Cada mapa
   * recuerda su centro y su corte; uno que nunca se vio abre en su centro, en el nivel de la foto. El ángulo queda.
   * La cámara no se mueve sola: solo cambia de mapa porque el jugador entró o volvió.
   */
  private cambiarMapa(s: Snapshot): void {
    const t = this.controls.target;
    if (this.mapa) this.camPorMapa.set(this.mapaId, { cx: t.x, cy: t.z, corte: this.corte });
    this.mapaId = s.mapa ?? "";
    const c = this.camPorMapa.get(this.mapaId) ?? { cx: s.w / 2, cy: s.h / 2, corte: s.z };
    this.o.camara2D?.set(c.cx, c.cy);
    this.corte = c.corte;
    this.nuevoMapa(s);
  }

  private nuevoMapa(s: Snapshot): void {
    for (const g of this.niveles) this.scene.remove(g);
    for (const lt of this.lotes.values()) for (const me of [lt.opaca, lt.agua, lt.tapa, lt.arriba]) me?.geometry.dispose();
    this.lotes.clear();
    this.colonos.clear();
    this.animales.clear();
    const n = s.w * s.h * s.d;
    this.mapa = { w: s.w, h: s.h, d: s.d, tiles: new Uint8Array(n), mats: new Uint8Array(n), marks: new Uint8Array(n), muro: new Uint8Array(n) };
    this.niveles = Array.from({ length: s.d }, () => { const g = new THREE.Group(); this.scene.add(g); return g; });
    this.corte = Math.max(0, Math.min(s.d - 1, this.corte));
    this.mallaMsg({ t: "mapa", w: s.w, h: s.h, d: s.d, lado: LOTE });
    this.esperaPrimera = true;
    this.primeraT0 = performance.now();
    this.verKey = "";
    // Cámara sobre la colonia (o la del 2D, si la hay), con el ángulo que el jugador dejó (de esta partida o el último).
    this.controls.mapa = { w: s.w, h: s.h };
    this.ponerAnguloGuardado(s.seed);
    const c2 = this.o.camara2D?.get();
    let cx = s.w / 2, cy = s.h / 2;
    if (c2 && Number.isFinite(c2.cx)) { cx = c2.cx; cy = c2.cy; }
    else if (s.agents.length) { cx = s.agents[A_X] + 0.5; cy = s.agents[A_Y] + 0.5; }
    this.mirarA(cx, cy, this.corte);
    this.aplicarNiveles();
  }

  /** Pone el centro de la vista en (x, y) del nivel z, de una vez y sin cambiar el ángulo (al abrir un mapa). */
  mirarA(x: number, y: number, z = this.corte): void {
    this.controls.centrar(x, y, z);
    this.ultCam2D = { cx: x, cy: y };
  }

  private alFotoSeres(t: TresFoto, now: number): void {
    const ag = t.agents;
    const vistos = new Set<number>();
    for (let k = 0; k * AGENT_STRIDE < ag.length; k++) {
      const o = k * AGENT_STRIDE;
      const id = ag[o + A_ID];
      vistos.add(id);
      const x = ag[o + A_X], y = ag[o + A_Y], z = t.agentZ[k];
      let c = this.colonos.get(id);
      if (!c) {
        c = { id, person: ag[o + A_PERSON], x, y, z, yaw: 0, act: 0, flags: 0, gear: 0, mood: 0, hunger: 0, px: x, py: y, pz: z, tx: x, ty: y, tz: z, t0: now };
        this.colonos.set(id, c);
      }
      const a = Math.min(1, (now - c.t0) / 110);
      c.px += (c.tx - c.px) * a; c.py += (c.ty - c.py) * a; c.pz += (c.tz - c.pz) * a;
      if (x !== c.tx || y !== c.ty) c.yaw = Math.atan2(x - c.tx, y - c.ty);
      if (z !== c.tz) { c.px = x; c.py = y; c.pz = z; }
      c.tx = x; c.ty = y; c.tz = z; c.t0 = now;
      c.act = ag[o + A_ACT]; c.flags = ag[o + A_FLAGS]; c.person = ag[o + A_PERSON]; c.gear = ag[o + A_GEAR]; c.mood = ag[o + A_MOOD]; c.hunger = ag[o + A_HUNGER];
    }
    for (const id of this.colonos.keys()) if (!vistos.has(id)) this.colonos.delete(id);
    const vistosA = new Set<number>();
    t.fauna.forEach((f, z) => {
      for (let o = 0; o < f.length; o += FAUNA_STRIDE) {
        const id = f[o + F_ID], x = f[o + F_X], y = f[o + F_Y];
        vistosA.add(id);
        let a = this.animales.get(id);
        if (!a) { a = { id, sp: f[o + F_SPECIES], x, y, z, yaw: 0, flags: 0, px: x, py: y, tx: x, ty: y, t0: now }; this.animales.set(id, a); }
        const k = Math.min(1, (now - a.t0) / 400);
        a.px += (a.tx - a.px) * k; a.py += (a.ty - a.py) * k;
        if (x !== a.tx || y !== a.ty) a.yaw = Math.atan2(x - a.tx, y - a.ty);
        a.tx = x; a.ty = y; a.z = z; a.t0 = now; a.flags = f[o + F_FLAGS]; a.sp = f[o + F_SPECIES];
      }
    });
    for (const id of this.animales.keys()) if (!vistosA.has(id)) this.animales.delete(id);
  }

  // --- Mallado ---

  private mallaMsg(m: AMalla, tr: Transferable[] = []): void {
    this.mw.postMessage(m, tr);
  }

  private deMalla(m: DeMalla): void {
    if (m.t === "quieto") {
      if (this.esperaPrimera) {
        this.esperaPrimera = false;
        this.medidas.msPrimera = performance.now() - this.primeraT0;
        this.medidas.lotesPrimera = m.lotes;
      }
      return;
    }
    if (!this.mapa) return;
    this.medidas.lotes++;
    this.medidas.msLotes += m.ms;
    this.medidas.msLoteMax = Math.max(this.medidas.msLoteMax, m.ms);
    const old = this.lotes.get(m.id);
    if (old) for (const me of [old.opaca, old.agua, old.tapa, old.arriba]) if (me) { me.parent?.remove(me); me.geometry.dispose(); }
    const g = this.niveles[m.z];
    const Q = this.Q;
    const mk = (mm: Malla, mat: THREE.Material, sombra: boolean, tipo: string): THREE.Mesh | null => {
      if (!mm.idx.length) return null;
      const ge = new THREE.BufferGeometry();
      ge.setAttribute("position", new THREE.BufferAttribute(mm.pos, 3));
      ge.setAttribute("normal", new THREE.BufferAttribute(mm.nor, 3, true));
      ge.setAttribute("color", new THREE.BufferAttribute(mm.col, 3, true));
      ge.setIndex(new THREE.BufferAttribute(mm.idx, 1));
      ge.computeBoundingSphere();
      const me = new THREE.Mesh(ge, mat);
      me.castShadow = sombra && Q.sombras;
      me.receiveShadow = Q.sombras;
      me.matrixAutoUpdate = false;
      me.userData = { z: m.z, tipo };
      g.add(me);
      return me;
    };
    const lt: Lote3 = {
      opaca: mk(m.opaca, this.matOpaca, true, "opaca"), agua: mk(m.agua, this.matAgua, false, "agua"),
      tapa: mk(m.tapa, this.matTapa, false, "tapa"), arriba: mk(m.arriba, this.matOpaca, true, "arriba"),
      tris: (m.opaca.idx.length + m.agua.idx.length + m.tapa.idx.length + m.arriba.idx.length) / 3,
      bytes: bytesDe(m.opaca) + bytesDe(m.agua) + bytesDe(m.tapa) + bytesDe(m.arriba),
    };
    if (lt.tapa) lt.tapa.visible = m.z === this.corte;
    if (lt.arriba) lt.arriba.visible = m.z > this.corte;
    this.lotes.set(m.id, lt);
  }

  // --- Niveles ---

  get hasta(): number {
    return Math.min((this.mapa?.d ?? 1) - 1, this.corte + this.Q.debajo);
  }
  visibleZ(z: number): boolean {
    return z >= this.corte && z <= this.hasta;
  }

  /** El nivel del corte (lo que hoy hace la barra de niveles del 2D). */
  ponerCorte(z: number): void {
    if (!this.mapa) { this.corte = Math.max(0, z); return; }
    z = Math.max(0, Math.min(this.mapa.d - 1, z));
    if (z === this.corte) return;
    this.corte = z;
    this.aplicarNiveles();
  }

  private aplicarNiveles(): void {
    if (!this.mapa) return;
    for (let z = 0; z < this.mapa.d; z++) this.niveles[z].visible = this.visibleZ(z);
    for (const lt of this.lotes.values()) {
      if (lt.tapa) lt.tapa.visible = lt.tapa.userData.z === this.corte;
      if (lt.arriba) lt.arriba.visible = lt.arriba.userData.z > this.corte;
    }
    this.controls.zObjetivo = this.corte;
  }

  /** Olvida lo último pedido al worker del juego (tras apagar y prender "tres"): el próximo cuadro lo vuelve a pedir. */
  repedir(): void {
    this.pedido = "";
  }

  /** Le dice al worker del juego y al del mallado qué niveles y qué centro importan (solo si cambiaron). */
  private pedirVista(): void {
    const t = this.controls.target;
    const cx = Math.round(t.x / 8) * 8, cy = Math.round(t.z / 8) * 8;
    // Sin mapa todavía (antes de la primera foto con "tres") se pide igual: eso prende "tres" en el worker.
    const z0 = Math.max(0, this.corte - 1), z1 = this.mapa ? Math.min(this.mapa.d - 1, this.hasta + 1) : this.corte + Math.min(this.Q.debajo, 64) + 1;
    const k = `${z0}|${z1}|${cx}|${cy}`;
    if (k !== this.pedido) { this.pedido = k; this.o.pedir(z0, z1, cx, cy); }
    if (!this.mapa) return;
    const kv = `${this.corte}|${this.hasta}|${cx}|${cy}|${this.Q.detalle}`;
    if (kv !== this.verKey) { this.verKey = kv; this.mallaMsg({ t: "ver", z0: this.corte, z1: this.hasta, cx, cy, detalle: this.Q.detalle }); }
  }

  // --- Cuadro ---

  /** Prende o apaga el bucle de dibujo (apagada, no gasta nada). */
  activar(on: boolean): void {
    if (on === this.corriendo) return;
    this.corriendo = on;
    if (on) { this.ultimo = performance.now(); this.raf = requestAnimationFrame(this.cuadro); }
    else cancelAnimationFrame(this.raf);
  }

  private cuadro = (now: number): void => {
    if (!this.corriendo) return;
    this.raf = requestAnimationFrame(this.cuadro);
    const dt = Math.min(0.1, (now - this.ultimo) / 1000);
    if (this.midiendo) this.cuadros.push(now - this.ultimo);
    this.ultimo = now;
    this.dibujar(now, dt);
  };

  /** Un cuadro: cámara, niveles pedidos, seres, luces, sombras y render. */
  dibujar(now: number, dt: number): void {
    this.seguir2D(now);
    this.teclado(dt);
    this.controls.update(now, dt);
    this.escribir2D();
    this.pedirVista();
    const noche = this.luzDelDia();
    this.interpolar(now);
    this.dibujarModelos(now, noche);
    this.dibujarAmbiente(now);
    this.dibujarElegido();
    this.oirPelea(now, noche, dt);
    // Peleas, parte 6: el temblor de la pantalla se suma a la cámara solo para este dibujo (el ángulo del jugador no cambia).
    const tx = this.sonido.temblor.x, ty = this.sonido.temblor.y, tiembla = tx !== 0 || ty !== 0;
    if (tiembla) this.moverCamara(tx, ty, 1);
    const r0 = performance.now();
    this.pintar();
    if (tiembla) this.moverCamara(tx, ty, -1);
    this.msRender = this.msRender * 0.9 + (performance.now() - r0) * 0.1;
    this.statsN++;
    if (now - this.statsT > 1000) { this.fps = (this.statsN * 1000) / (now - this.statsT); this.statsN = 0; this.statsT = now; }
  }

  // --- Peleas, parte 6: sonido, vibración y temblor (src/tres/sonido-pelea.ts) ---
  private readonly sonido = new SonidoPelea();
  private readonly ecos: Eco[] = [];
  private readonly derecha = new THREE.Vector3();
  private readonly arriba = new THREE.Vector3();
  /** Junta los ecos de la pelea, la llegada, el asalto y la caza de este cuadro y los toca desde la cámara. */
  private oirPelea(now: number, noche: number, dt: number): void {
    const f = this.fotoModelos(now, noche);
    const e = this.ecos;
    e.length = 0;
    if (f) for (const fr of [peleaDe(f), llegadaDe(f), asaltoDe(f), cazaDe(f)]) for (const x of fr.ecos) e.push(x);
    const t = this.controls.target, m = this.camera.matrixWorld.elements;
    const L = Math.hypot(m[0], m[2]) || 1;
    this.sonido.cuadro(e, { X: t.x, Y: -this.corte, Z: t.z, dist: this.camera.position.distanceTo(t), derX: m[0] / L, derZ: m[2] / L }, now, dt);
  }
  /** Corre la cámara de lado y arriba (`signo` 1) o la devuelve (−1): un temblor proporcional a lo lejos que mira. */
  private moverCamara(x: number, y: number, signo: number): void {
    const k = this.camera.position.distanceTo(this.controls.target) * 0.006 * signo;
    this.derecha.setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(x * k);
    this.arriba.setFromMatrixColumn(this.camera.matrixWorld, 1).multiplyScalar(y * k);
    this.camera.position.add(this.derecha).add(this.arriba);
    this.camera.updateMatrixWorld();
  }

  /**
   * El juego movió el centro (cam.cx/cy del 2D): solo pasa cuando el jugador lo pidió ("Ver", "ir a", elegir de una
   * lista). La vista va allí en una transición corta, sin girar ni cambiar la inclinación ni la distancia.
   */
  private seguir2D(now: number): void {
    const c2 = this.o.camara2D?.get();
    if (!c2 || !Number.isFinite(c2.cx)) return;
    if (Math.abs(c2.cx - this.ultCam2D.cx) > 0.01 || Math.abs(c2.cy - this.ultCam2D.cy) > 0.01) {
      this.controls.irA(c2.cx, c2.cy, now);
      this.ultCam2D = { cx: c2.cx, cy: c2.cy };
    }
  }
  private escribir2D(): void {
    const t = this.controls.target;
    if (!this.o.camara2D) return;
    if (Math.abs(t.x - this.ultCam2D.cx) > 0.01 || Math.abs(t.z - this.ultCam2D.cy) > 0.01) {
      this.ultCam2D = { cx: t.x, cy: t.z };
      this.o.camara2D.set(t.x, t.z);
    }
  }

  private interpolar(now: number): void {
    const lc = this.listaColonos;
    lc.length = 0;
    for (const c of this.colonos.values()) {
      if (!this.visibleZ(c.tz)) continue;
      const a = Math.min(1, (now - c.t0) / 110);
      c.x = c.px + (c.tx - c.px) * a; c.y = c.py + (c.ty - c.py) * a; c.z = c.pz + (c.tz - c.pz) * a;
      lc.push(c);
    }
    const la = this.listaAnimales;
    la.length = 0;
    for (const an of this.animales.values()) {
      if (!this.visibleZ(an.z)) continue;
      const k = Math.min(1, (now - an.t0) / 400);
      an.x = an.px + (an.tx - an.px) * k; an.y = an.py + (an.ty - an.py) * k;
      la.push(an);
    }
  }

  private readonly m4 = new THREE.Matrix4();
  private readonly q4 = new THREE.Quaternion();
  private readonly v3 = new THREE.Vector3();
  private readonly s3 = new THREE.Vector3();
  private readonly eu = new THREE.Euler();
  private readonly col = new THREE.Color();
  private parteActual: ParteViva[] = [];
  private readonly emitir = (parte: number, X: number, Y: number, Z: number, giro = 0, escala: number | readonly [number, number, number] = 1, color?: number, id = -1, inclina = 0, ladea = 0): void => {
    const p = this.parteActual[parte];
    if (!p || p.n >= p.max) return;
    this.eu.set(inclina, giro, ladea, "YXZ");
    this.q4.setFromEuler(this.eu);
    this.v3.set(X, Y, Z);
    if (typeof escala === "number") this.s3.set(escala, escala, escala); else this.s3.set(escala[0], escala[1], escala[2]);
    this.m4.compose(this.v3, this.q4, this.s3);
    p.im.setMatrixAt(p.n, this.m4);
    if (p.color) { this.col.setHex(color ?? 0xffffff); p.im.setColorAt(p.n, this.col); }
    p.ids[p.n] = id;
    p.n++;
  };
  private readonly candLuces: number[] = [];

  /** Muros, parte 2: el punto mirado y la distancia, para los techos que se abren (un objeto, reusado). */
  private readonly camModelos = { x: 0, y: 0, dist: 0 };
  private fotoModelos(now: number, noche: number): FotoModelos | null {
    if (!this.ultimaFoto || !this.mapa) return null;
    const s = this.controls.s, cm = this.camModelos;
    cm.x = s.x; cm.y = s.y; cm.dist = s.dist;
    return { snap: this.ultimaFoto, tres: this.tres, mapa: this.mapa, corte: this.corte, hasta: this.hasta, colonos: this.listaColonos, animales: this.listaAnimales, ahora: now, noche, detalle: this.Q.detalle, camara: cm, elegido: this.elegido };
  }

  private dibujarModelos(now: number, noche: number): void {
    const f = this.fotoModelos(now, noche);
    const cl = this.candLuces;
    cl.length = 0;
    for (const mv of this.modelos) {
      for (const p of mv.partes) p.n = 0;
      if (f) {
        this.parteActual = mv.partes;
        try {
          mv.m.instancias(f, this.emitir);
          mv.m.luces?.(f, (X, Y, Z, r, fu) => { cl.push(X, Y, Z, r, fu); });
        } catch (e) {
          // Un modelo roto no tumba la vista: se anota una vez y se deja de dibujar.
          console.error(`vista 3D: el modelo ${mv.m.clave} falló`, e);
          mv.m.instancias = () => {};
        }
      }
      for (const p of mv.partes) {
        p.im.count = p.n;
        p.im.instanceMatrix.needsUpdate = true;
        if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true;
      }
    }
    // Luces: las más cercanas al centro de la vista.
    const t = this.controls.target;
    const n = cl.length / 5;
    const orden = Array.from({ length: n }, (_, k) => k).sort((a, b) => (cl[a * 5] - t.x) ** 2 + (cl[a * 5 + 2] - t.z) ** 2 - ((cl[b * 5] - t.x) ** 2 + (cl[b * 5 + 2] - t.z) ** 2));
    for (let k = 0; k < this.luces.length; k++) {
      const l = this.luces[k];
      if (k >= n) { l.intensity = 0; continue; }
      const o = orden[k] * 5;
      l.position.set(cl[o], cl[o + 1], cl[o + 2]);
      l.distance = cl[o + 3];
      const base = cl[o + 1] > -0.5 ? 3 + 30 * this.cieloAhora.fuego : 14;
      l.intensity = cl[o + 4] * base * (0.9 + Math.sin(now / 70 + k) * 0.1);
    }
  }

  /** El colono elegido (anillo a sus pies), o null. */
  ponerElegido(agente: number | null): void {
    this.elegido = agente;
  }
  private dibujarElegido(): void {
    const c = this.elegido === null ? undefined : this.colonos.get(this.elegido);
    if (!c || !this.visibleZ(c.tz)) { this.anillo.visible = false; return; }
    this.anillo.visible = true;
    this.anillo.position.set(c.x + 0.5, -c.z + 0.03, c.y + 0.5);
  }

  private horaDe(tk: number): number {
    const p = (tk % TICKS_PER_DAY) / TICKS_PER_DAY;
    const DAWN = 0.27, DUSK = 0.78;
    return p < 0.5 ? DAWN + (p / 0.5) * (DUSK - DAWN) : (DUSK + ((p - 0.5) / 0.5) * (1 + DAWN - DUSK)) % 1;
  }

  /** Sol, cielo, niebla y la caja de la sombra (cerca del centro de la vista). Devuelve cuánto es de noche (0..1). */
  private luzDelDia(): number {
    const f = this.horaFija ?? this.horaDe(this.tick);
    const alto = Math.sin((f - 0.25) * Math.PI * 2);
    const dia = THREE.MathUtils.smoothstep(alto, -0.15, 0.25);
    const t = this.controls.target;
    const ang = (f - 0.25) * Math.PI * 2;
    // Bajo tierra la luz es pareja (aspecto.ts, CIELO_HONDO); arriba, la de la hora.
    const C: Cielo = this.corte > 0 ? CIELO_HONDO : cieloDe(f);
    this.cieloAhora = C;
    const sol = this.sol;
    // El sol (o la luna) bajo en el alba y el ocaso: sombras largas. Sigue al centro de la vista (sombraRadio).
    const el = this.corte > 0 ? 0.8 : Math.max(0.22, Math.abs(alto));
    const dir = this.v3.set(Math.cos(ang) * 0.9, el * 1.6, 0.42).normalize();
    const cam = this.camera.position;
    const dist = cam.distanceTo(t);
    // Caja de la sombra según lo cerca que mira la cámara, con el centro pegado a la grilla de texeles (no tiembla).
    const r = this.Q.sombras ? radioSombra(dist, this.Q.sombraRadio) : 20;
    const paso = (2 * r) / Math.max(1, this.Q.sombraMapa);
    const cx = Math.round(t.x / paso) * paso, cz = Math.round(t.z / paso) * paso;
    sol.position.set(cx + dir.x * 90, t.y + dir.y * 90, cz + dir.z * 90);
    sol.target.position.set(cx, t.y, cz);
    sol.color.setHex(C.sol);
    sol.intensity = C.solI;
    this.hemi.color.setHex(C.hemiCielo);
    this.hemi.groundColor.setHex(C.hemiSuelo);
    this.hemi.intensity = C.hemiI;
    this.ponerCielo(C, dist, dir);
    if (this.Q.sombras) {
      const sc = sol.shadow.camera;
      if (sc.right !== r) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 300; sc.updateProjectionMatrix(); }
    }
    return 1 - dia;
  }

  // --- Aspecto (gráficos): cielo, niebla, agua viva, borde de los modelos, sombra de contacto y halos del fuego ---
  // Decisión "Vista 3D: gráficos" (docs/decisiones.md, 2026-12-23). Lo que entra en cada calidad: GRAFICOS (aspecto.ts).

  /**
   * Hora fija 0..1 (para capturas y la galería); null sigue al reloj de la partida. Muros, parte 5: `?demo=casas&noche=1`
   * la fija de noche (0,92) para ver las ventanas encendidas sin consola.
   */
  horaFija: number | null = typeof location !== "undefined" && /[?&]demo=casas\b/.test(location.search) && /[?&]noche=1\b/.test(location.search) ? 0.92 : null;
  G: Graficos = GRAFICOS.alta;
  cieloAhora: Cielo = cieloDe(0.5);
  private cieloMalla: THREE.Mesh | null = null;
  private readonly uCielo = { uCenit: { value: new THREE.Color() }, uHorizonte: { value: new THREE.Color() }, uSuelo: { value: new THREE.Color() } };
  private readonly uAgua = { uTiempo: { value: 0 }, uCieloA: { value: new THREE.Color() }, uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uSolCol: { value: new THREE.Color() } };
  /** Luz de borde de los modelos (color × fuerza), compartida por todos sus materiales. */
  private static readonly uBorde = { value: new THREE.Color(0, 0, 0) };
  private static bordeOn = true;
  private contacto: THREE.InstancedMesh | null = null;
  private halos: THREE.InstancedMesh | null = null;
  private static mancha: THREE.DataTexture | null = null;

  /** Mancha radial (generada aquí, sin archivos): la de la sombra de contacto y la del halo. */
  private static texMancha(): THREE.DataTexture {
    if (Vista3D.mancha) return Vista3D.mancha;
    const n = 64, d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      const v = Math.round(255 * Math.max(0, 1 - r) ** 1.6);
      d.set([v, v, v, v], (y * n + x) * 4);
    }
    const t = new THREE.DataTexture(d, n, n);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return (Vista3D.mancha = t);
  }

  /** Cambia efectos sueltos sobre los de la calidad (para medir cada uno: tres.html?graficos=…). */
  ponerGraficos(g: Partial<Graficos>): void {
    this.Gx = { ...this.Gx, ...g };
    this.aplicarAspecto();
    this.matAgua.needsUpdate = true;
  }
  private Gx: Partial<Graficos> = {};

  private aplicarAspecto(): void {
    const G = (this.G = { ...GRAFICOS[this.modo], ...this.Gx });
    // three 0.18x quitó PCFSoftShadowMap: el PCF de ahora filtra con `radius` (borde suave sin costo de VSM).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if (this.Q.sombras) { this.sol.shadow.normalBias = G.sombraSuave ? 0.035 : 0.02; this.sol.shadow.radius = G.sombraSuave ? 3 : 1; }
    // Cielo: una esfera que sigue a la cámara, con degradado del horizonte al cenit (colores tal cual, sin tono).
    if (G.cielo && !this.cieloMalla) {
      const m = new THREE.ShaderMaterial({
        uniforms: this.uCielo, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
        vertexShader: "varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
        fragmentShader: "uniform vec3 uCenit, uHorizonte, uSuelo; varying vec3 vD; void main(){ float h = normalize(vD).y;"
          + " vec3 c = h > 0.0 ? mix(uHorizonte, uCenit, pow(h, 0.6)) : mix(uHorizonte, uSuelo, clamp(-h * 4.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0); }",
      });
      this.cieloMalla = new THREE.Mesh(new THREE.SphereGeometry(250, 24, 12), m);
      this.cieloMalla.frustumCulled = false;
      // Después de lo opaco y en el fondo (z = w): solo pinta lo que quedó sin tapar (no repinta la pantalla entera).
      this.cieloMalla.renderOrder = 9;
      this.scene.add(this.cieloMalla);
    }
    if (this.cieloMalla) this.cieloMalla.visible = G.cielo;
    this.scene.fog = G.niebla ? (this.scene.fog ?? new THREE.Fog(0xffffff, 60, 200)) : null;
    // Borde: se engancha una vez en cada material opaco de los modelos.
    const cambia = Vista3D.bordeOn !== G.borde;
    Vista3D.bordeOn = G.borde;
    for (const mv of this.modelos) for (const p of mv.partes) {
      const m = p.im.material as THREE.Material;
      Vista3D.conBorde(m);
      if (cambia) m.needsUpdate = true;
    }
    // Sombra de contacto y halos: un InstancedMesh cada uno (una llamada de dibujo).
    const tex = Vista3D.texMancha();
    if (G.contacto && !this.contacto) {
      const ge = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const ma = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: tex, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      this.contacto = new THREE.InstancedMesh(ge, ma, 1500);
      this.contacto.frustumCulled = false;
      this.contacto.count = 0;
      this.scene.add(this.contacto);
    }
    if (this.contacto) this.contacto.visible = G.contacto;
    if (G.halos && !this.halos) {
      const ma = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
      this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), ma, 96);
      this.halos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(96 * 3), 3);
      this.halos.frustumCulled = false;
      this.halos.count = 0;
      this.halos.renderOrder = 5;
      this.scene.add(this.halos);
    }
    if (this.halos) this.halos.visible = G.halos;
    this.matAgua.needsUpdate = true;
  }

  /** Luz de borde (Fresnel) en un material Lambert opaco de los modelos: separa a los colonos y las cosas del suelo. */
  private static conBorde(m: THREE.Material): void {
    if (!(m instanceof THREE.MeshLambertMaterial) || m.transparent || m.userData.borde) return;
    m.userData.borde = true;
    const antes = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      antes.call(m, sh, r);
      if (!Vista3D.bordeOn) return;
      sh.uniforms.uBorde = Vista3D.uBorde;
      sh.fragmentShader = "uniform vec3 uBorde;\n" + sh.fragmentShader.replace("#include <opaque_fragment>",
        "float bordeF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n"
        + "outgoingLight += uBorde * (bordeF * bordeF * bordeF) * (diffuseColor.rgb + 0.15);\n#include <opaque_fragment>");
    };
    const clave = String(m.userData.clave ?? ""); // los materiales con su propio shader (el del enano) no comparten programa
    m.customProgramCacheKey = () => "borde" + Vista3D.bordeOn + clave;
    m.needsUpdate = true;
  }

  /** Agua del terreno: refleja el cielo al mirar de lado (Fresnel), brilla con el sol y se ondula (sin texturas). */
  private aguaViva(sh: THREE.WebGLProgramParametersWithUniforms): void {
    if (!this.G.aguaViva) return;
    Object.assign(sh.uniforms, this.uAgua);
    sh.vertexShader = "varying vec3 vMundo;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n\tvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "uniform float uTiempo; uniform vec3 uCieloA, uSolDir, uSolCol; varying vec3 vMundo;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 pa = vMundo.xz; float ta = uTiempo;
      vec3 Na = normalize(vec3(sin(pa.x * 2.3 + ta * 1.3) * 0.07 + sin(pa.y * 3.7 - ta * 0.9 + pa.x * 1.3) * 0.05, 1.0,
        cos(pa.y * 2.1 + ta * 1.1) * 0.07 + sin((pa.x + pa.y) * 4.3 + ta * 1.7) * 0.04));
      vec3 Va = normalize(cameraPosition - vMundo);
      float fa = 0.1 + 0.75 * pow(1.0 - clamp(dot(Na, Va), 0.0, 1.0), 3.0);
      float sa = pow(clamp(dot(reflect(-Va, Na), uSolDir), 0.0, 1.0), 90.0);
      outgoingLight = mix(outgoingLight, uCieloA, fa) + uSolCol * sa * 1.5;
      diffuseColor.a = mix(diffuseColor.a, 1.0, fa * 0.6);
      #include <opaque_fragment>`);
  }

  /** Colores del cielo, la niebla y el agua de este cuadro. */
  private ponerCielo(C: Cielo, dist: number, dirSol: THREE.Vector3): void {
    const G = this.G;
    (this.scene.background as THREE.Color).setHex(C.horizonte);
    if (this.cieloMalla?.visible) {
      // Sin conversión: el degradado sale con los colores tal cual (igual que la niebla, que se mezcla a la salida).
      this.uCielo.uCenit.value.setHex(C.cenit, THREE.LinearSRGBColorSpace);
      this.uCielo.uHorizonte.value.setHex(C.horizonte, THREE.LinearSRGBColorSpace);
      this.uCielo.uSuelo.value.setHex(C.hemiSuelo, THREE.LinearSRGBColorSpace).lerp(this.uCielo.uHorizonte.value, 0.5);
      this.cieloMalla.position.copy(this.camera.position);
    }
    // Tope de dibujo por calidad: la vista rasante y lejana no dibuja lotes que la niebla ya tapa.
    const far = lejosDe(dist, G.tope);
    if (Math.abs(this.camera.far - far) > 4) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      const n = nieblaDe(dist, far);
      fog.color.setHex(C.horizonte, THREE.LinearSRGBColorSpace);
      fog.near = n.cerca; fog.far = n.lejos;
    }
    this.uAgua.uCieloA.value.setHex(C.horizonte).lerp(this.cieloA.setHex(C.cenit), 0.45);
    this.uAgua.uSolDir.value.copy(dirSol);
    this.uAgua.uSolCol.value.setHex(C.sol).multiplyScalar(Math.min(1, C.solI / 2));
    if (G.borde) Vista3D.uBorde.value.setHex(C.hemiCielo).multiplyScalar(0.35 + 0.25 * C.fuego);
    // Los enanos no se apagan contra el suelo: más piso de luz y borde de noche y bajo tierra (modelos/comun.ts).
    LUZ_ENANO.value.set(0.13 + 0.03 * C.fuego, G.borde ? 0.32 + 0.25 * C.fuego : 0.25);
  }
  private readonly cieloA = new THREE.Color();

  /**
   * Posproceso (solo para medir: GRAFICOS lo deja apagado; ?graficos=posproceso en tres.html): bloom de pantalla con
   * MSAA en el búfer intermedio. Se carga con import() para que no pese en el motor.
   */
  private compo: { render(): void; setSize(w: number, h: number): void; dispose(): void } | null = null;
  private cargandoCompo = false;
  private pintar(): void {
    if (this.G.posproceso && this.compo) { this.compo.render(); return; }
    if (this.G.posproceso && !this.cargandoCompo) void this.armarCompo();
    this.renderer.render(this.scene, this.camera);
  }
  private async armarCompo(): Promise<void> {
    this.cargandoCompo = true;
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import("three/examples/jsm/postprocessing/EffectComposer.js"), import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"), import("three/examples/jsm/postprocessing/OutputPass.js"),
    ]);
    const tam = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(tam.x, tam.y, { type: THREE.HalfFloatType, samples: this.Q.aa ? 4 : 0 });
    const c = new EffectComposer(this.renderer, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(tam.x / 2, tam.y / 2), 0.35, 0.4, 0.92));
    c.addPass(new OutputPass());
    this.compo = c;
  }

  /** Sombra de contacto bajo colonos y animales, halos del fuego y el reloj del agua. */
  private dibujarAmbiente(now: number): void {
    this.uAgua.uTiempo.value = (now / 1000) % 1000;
    const ct = this.contacto;
    if (ct?.visible) {
      let n = 0;
      const put = (x: number, y: number, z: number, s: number) => {
        if (n >= ct.instanceMatrix.count) return;
        this.m4.makeScale(s, 1, s).setPosition(x + 0.5, -z + 0.02, y + 0.5);
        ct.setMatrixAt(n++, this.m4);
      };
      for (const c of this.listaColonos) put(c.x, c.y, c.tz, 0.95);
      for (const a of this.listaAnimales) put(a.x, a.y, a.z, 1.1);
      ct.count = n;
      ct.instanceMatrix.needsUpdate = true;
    }
    const h = this.halos;
    if (h?.visible) {
      const cl = this.candLuces, fu = this.cieloAhora.fuego;
      let n = 0;
      const q = this.camera.quaternion;
      for (let o = 0; o + 4 < cl.length && n < h.instanceMatrix.count; o += 5) {
        const s = cl[o + 3] * (0.35 + 0.35 * fu) * (0.95 + Math.sin(now / 90 + o) * 0.05);
        this.v3.set(cl[o], cl[o + 1] + 0.15, cl[o + 2]);
        this.s3.set(s, s, s);
        this.m4.compose(this.v3, q, this.s3);
        h.setMatrixAt(n, this.m4);
        const k = cl[o + 4] * (0.04 + 0.6 * fu);
        this.col.setRGB(1.0 * k, 0.55 * k, 0.22 * k);
        h.setColorAt(n++, this.col);
      }
      h.count = n;
      h.instanceMatrix.needsUpdate = true;
      if (h.instanceColor) h.instanceColor.needsUpdate = true;
    }
  }

  // --- Entrada ---

  private engancharEntrada(): void {
    const canvas = this.o.canvas;
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, ev: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      el.addEventListener(ev, f as EventListener, opt);
      this.quitar.push(() => el.removeEventListener(ev, f as EventListener, opt));
    };
    const ocupado = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !this.corriendo || e.ctrlKey || e.metaKey || this.o.tecladoOcupado?.() || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable));
    };
    on(window, "keydown", (e) => {
      if (ocupado(e)) return;
      const k = e.key;
      if (k === "PageUp" || k === "r" || k === "R" || k === "<") this.o.alNivel?.(-1);
      else if (k === "PageDown" || k === "f" || k === "F" || k === ">") this.o.alNivel?.(1);
      else if (k === "Home") { e.preventDefault(); this.controls.restaurar(); }
      else if (/^(w|a|s|d|q|e|z|x|t|g|\+|=|-|_|arrowup|arrowdown|arrowleft|arrowright)$/i.test(k)) { this.teclas.add(k.toLowerCase()); if (k.startsWith("Arrow")) e.preventDefault(); }
    });
    on(window, "keyup", (e) => {
      const k = e.key.toLowerCase();
      this.teclas.delete(k);
      // Con Mayús, "+" y "=" (o "-" y "_") son la misma tecla: soltar una suelta las dos.
      if (k === "+" || k === "=") { this.teclas.delete("+"); this.teclas.delete("="); }
      if (k === "-" || k === "_") { this.teclas.delete("-"); this.teclas.delete("_"); }
    });
    on(window, "blur", () => { this.teclas.clear(); this.controls.soltar(); });
    on(canvas, "wheel", (e) => {
      if (!e.shiftKey && !e.altKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.o.alNivel?.(Math.sign(e.deltaY || e.deltaX));
    }, { capture: true, passive: false });
    on(canvas, "contextmenu", (e) => e.preventDefault());
    // Herramienta: el primer botón o un dedo marcan el rectángulo (antes que el control de la cámara, en captura).
    // Un segundo dedo cancela el rectángulo y los dos pasan a mover la vista (como en el 2D).
    on(canvas, "pointerdown", (e) => {
      const a0 = this.arrastre;
      if (a0 && e.pointerId !== a0.id) {
        this.arrastre = null;
        this.rect.visible = false;
        this.o.alPrevia?.(null);
        this.controls.tomar(a0.id, a0.sx, a0.sy);
        this.abajoEn = null;
        return; // el segundo dedo sigue al control de la cámara
      }
      this.abajoEn = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (!this.o.herramienta?.() || e.button !== 0 || !e.isPrimary) return;
      const p = this.enPlano(e.clientX, e.clientY);
      if (!p) return;
      e.stopImmediatePropagation();
      try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      this.arrastre = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, id: e.pointerId, sx: e.clientX, sy: e.clientY };
      this.mostrarRect();
    }, { capture: true });
    on(canvas, "pointermove", (e) => {
      const a = this.arrastre;
      if (!a || e.pointerId !== a.id) return;
      e.stopImmediatePropagation();
      a.sx = e.clientX; a.sy = e.clientY;
      const p = this.enPlano(e.clientX, e.clientY);
      if (p && (p.x !== a.x1 || p.y !== a.y1)) { a.x1 = p.x; a.y1 = p.y; this.mostrarRect(); }
    }, { capture: true });
    const fin = (e: PointerEvent, cancelado: boolean) => {
      const a = this.arrastre;
      if (a && e.pointerId === a.id) {
        e.stopImmediatePropagation();
        this.arrastre = null;
        this.rect.visible = false;
        this.o.alPrevia?.(null);
        const toque = a.x0 === a.x1 && a.y0 === a.y1 && this.abajoEn && Math.hypot(e.clientX - this.abajoEn.x, e.clientY - this.abajoEn.y) < 8;
        if (!cancelado && !toque) this.o.alConfirmar?.({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1 });
        else if (!cancelado) this.elegir(e.clientX, e.clientY);
        return;
      }
      if (cancelado || !this.abajoEn || e.button !== 0) return;
      if (this.controls.multitoque) { this.abajoEn = null; return; } // soltar dos dedos no es un toque
      const corto = Math.hypot(e.clientX - this.abajoEn.x, e.clientY - this.abajoEn.y) <= 8;
      this.abajoEn = null;
      if (corto) this.elegir(e.clientX, e.clientY);
    };
    on(canvas, "pointerup", (e) => fin(e, false), { capture: true });
    on(canvas, "pointercancel", (e) => fin(e, true), { capture: true });
    on(window, "resize", () => this.medirTam());
  }
  private abajoEn: { x: number; y: number; t: number } | null = null;
  /** Tramo 3 (Esc en PC): cancela el rectángulo que se está marcando, sin marcar nada. true si había uno. */
  cancelarArrastre(): boolean {
    const a = this.arrastre;
    if (!a) return false;
    this.arrastre = null;
    this.abajoEn = null;
    this.rect.visible = false;
    this.o.alPrevia?.(null);
    try { this.o.canvas.releasePointerCapture(a.id); } catch { /* ya suelto */ }
    return true;
  }

  private medirTam(): void {
    const canvas = this.o.canvas;
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Teclas sostenidas: mover, girar, inclinar y acercar mientras se aprietan (y nada al soltar). */
  private teclado(dt: number): void {
    const T = this.teclas;
    if (!T.size) return;
    const c = this.controls;
    const sp = c.s.dist * 0.9 * dt;
    const der = (T.has("d") || T.has("arrowright") ? 1 : 0) - (T.has("a") || T.has("arrowleft") ? 1 : 0);
    const ade = (T.has("w") || T.has("arrowup") ? 1 : 0) - (T.has("s") || T.has("arrowdown") ? 1 : 0);
    if (der || ade) { const n = Math.hypot(der, ade); c.moverCasillas((der / n) * sp, (ade / n) * sp); }
    const giro = (T.has("q") ? 1 : 0) - (T.has("e") ? 1 : 0);
    if (giro) c.girar(giro * dt * 1.6);
    const inc = (T.has("z") || T.has("t") ? 1 : 0) - (T.has("x") || T.has("g") ? 1 : 0);
    if (inc) c.inclinar(inc * dt * 50);
    const zoom = (T.has("+") || T.has("=") ? 1 : 0) - (T.has("-") || T.has("_") ? 1 : 0);
    if (zoom) c.acercar(Math.exp(-zoom * dt * 1.5));
  }

  private readonly ray = new THREE.Raycaster();
  private ndc(cx: number, cy: number): THREE.Vector2 {
    const r = this.o.canvas.getBoundingClientRect();
    return new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }

  /** La casilla del nivel del corte bajo el punto de la pantalla (plano a media altura del nivel). */
  private enPlano(cx: number, cy: number): { x: number; y: number } | null {
    if (!this.mapa) return null;
    this.ray.setFromCamera(this.ndc(cx, cy), this.camera);
    const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), this.corte - 0.5);
    const p = this.ray.ray.intersectPlane(plano, new THREE.Vector3());
    if (!p) return null;
    return { x: Math.max(0, Math.min(this.mapa.w - 1, Math.floor(p.x))), y: Math.max(0, Math.min(this.mapa.h - 1, Math.floor(p.z))) };
  }

  private mostrarRect(): void {
    const a = this.arrastre;
    if (!a) return;
    const x0 = Math.min(a.x0, a.x1), x1 = Math.max(a.x0, a.x1), y0 = Math.min(a.y0, a.y1), y1 = Math.max(a.y0, a.y1);
    this.rect.position.set(x0, -this.corte - 0.02, y0);
    this.rect.scale.set(x1 - x0 + 1, 1.06, y1 - y0 + 1);
    (this.rect.material as THREE.MeshBasicMaterial).color.set(this.o.colorHerramienta?.() ?? "#ffd36b");
    this.rect.visible = !this.o.ocultarRect?.();
    this.o.alPrevia?.({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1 });
  }

  /** Lo que hay bajo el punto: un colono, o la casilla tocada del corte (o la de un nivel visible debajo). */
  queHay(cx: number, cy: number): Toque | null {
    if (!this.mapa) return null;
    this.ray.setFromCamera(this.ndc(cx, cy), this.camera);
    let hc: { d: number; id: number; x: number; y: number; z: number } | null = null;
    for (const mv of this.modelos)
      for (const p of mv.partes) {
        if (!p.elegible || !p.n) continue;
        p.im.computeBoundingSphere();
        const h = this.ray.intersectObject(p.im, false)[0];
        if (h && h.instanceId !== undefined && p.ids[h.instanceId] >= 0 && (!hc || h.distance < hc.d)) {
          const id = p.ids[h.instanceId];
          const c = this.colonos.get(id);
          hc = { d: h.distance, id, x: c ? Math.round(c.tx) : Math.floor(h.point.x), y: c ? Math.round(c.ty) : Math.floor(h.point.z), z: c ? c.tz : this.corte };
        }
      }
    const objs: THREE.Object3D[] = [];
    for (let z = this.corte; z <= this.hasta; z++) for (const ch of this.niveles[z].children) if (ch.visible) objs.push(ch);
    const ht = this.ray.intersectObjects(objs, false)[0];
    if (hc && (!ht || hc.d <= ht.distance + 0.3)) return { x: hc.x, y: hc.y, z: hc.z, agente: hc.id };
    if (!ht || !ht.face) return null;
    const n = ht.face.normal;
    const q = ht.point.clone().addScaledVector(n, n.y > 0.5 ? 0.02 : -0.02);
    const x = Math.floor(q.x), y = Math.floor(q.z);
    // La tapa del corte es lo macizo del propio nivel; las demás caras de arriba son el suelo del nivel de encima.
    const z = ht.object.userData.tipo === "tapa" ? ht.object.userData.z as number : Math.max(this.corte, Math.ceil(-q.y));
    if (x < 0 || y < 0 || x >= this.mapa.w || y >= this.mapa.h || z >= this.mapa.d) return null;
    return { x, y, z, agente: null };
  }

  private elegir(cx: number, cy: number): void {
    const t = this.queHay(cx, cy);
    if (t) this.o.alTocar?.(t);
  }

  // --- Medir ---

  /**
   * Mide `ms` milisegundos de los cuadros que se dibujan igual (p95 y fps). No toca la cámara: mide la vista que
   * el jugador tiene, mientras juega (antes la giraba; docs/decisiones.md, 2026-12-23 "La cámara la maneja el
   * jugador").
   */
  async medir(ms: number): Promise<{ p95: number; fps: number; cuadros: number; cubierto: number }> {
    this.cuadros.length = 0;
    this.midiendo = true;
    await new Promise((r) => setTimeout(r, ms));
    this.midiendo = false;
    const c = this.cuadros.slice(1);
    const total = c.reduce((a, b) => a + b, 0);
    return { p95: p95(c), fps: c.length ? (c.length * 1000) / total : 0, cuadros: c.length, cubierto: total };
  }

  /** Memoria de GPU estimada (MB) por partes. */
  memoria(): { terreno: number; instancias: number; marco: number; sombra: number; total: number; tris: number; lotes: number } {
    let terreno = 0, tris = 0;
    for (const b of this.lotes.values()) { terreno += b.bytes; tris += b.tris; }
    let inst = 0;
    for (const mv of this.modelos) for (const p of mv.partes) inst += p.im.instanceMatrix.array.byteLength + (p.im.instanceColor?.array.byteLength ?? 0);
    const w = this.renderer.domElement.width, h = this.renderer.domElement.height;
    const marco = w * h * 8 * (this.Q.aa ? 4 : 1) + w * h * 4;
    const sombra = this.Q.sombras ? this.Q.sombraMapa * this.Q.sombraMapa * 4 : 0;
    const MB = (b: number) => +(b / 1048576).toFixed(1);
    return { terreno: MB(terreno), instancias: MB(inst), marco: MB(marco), sombra: MB(sombra), total: MB(terreno + inst + marco + sombra), tris, lotes: this.lotes.size };
  }

  /** true cuando ya se mallaron los lotes de la primera vista. */
  get listo(): boolean {
    return !!this.mapa && !this.esperaPrimera;
  }

  // --- Cámara del jugador: botones, estado y el ángulo recordado (localStorage) ---

  /** Botones ⟲ ⟳ (±90°) y ⌂ (restaurar). */
  girar90(sentido: 1 | -1): void { this.controls.girar90(sentido); }
  restaurarVista(): void { this.controls.restaurar(); }
  /** Copia del estado de la cámara (para las pruebas y `juego()`). */
  camaraEstado(): EstadoCamara { return { ...this.controls.s }; }

  private static readonly CLAVE_ANGULO = "colonia-enana:camara3d";
  private static readonly CLAVE_PARTIDAS = "colonia-enana:camara3d-partidas";
  private guardarT = 0;
  private recordarAngulo(a: Angulo): void {
    clearTimeout(this.guardarT);
    const seed = this.ultimaFoto?.seed;
    this.guardarT = window.setTimeout(() => {
      try {
        localStorage.setItem(Vista3D.CLAVE_ANGULO, anguloATexto(a));
        if (seed !== undefined) localStorage.setItem(Vista3D.CLAVE_PARTIDAS, recordarPartida(localStorage.getItem(Vista3D.CLAVE_PARTIDAS), seed, a));
      } catch { /* sin almacenamiento: vale para esta sesión */ }
    }, 400);
  }
  private ponerAnguloGuardado(seed: number | undefined): void {
    let a: Angulo | null = null;
    try {
      if (seed !== undefined) a = anguloDePartida(localStorage.getItem(Vista3D.CLAVE_PARTIDAS), seed);
      a ??= anguloDeTexto(localStorage.getItem(Vista3D.CLAVE_ANGULO));
    } catch { /* sin almacenamiento */ }
    if (a) this.controls.ponerAngulo(a);
    this.o.alAngulo?.(this.controls.angulo());
  }

  // --- Z2 (zonas): de la pantalla al nivel del corte y del mundo a la pantalla ---

  /** La casilla del nivel del corte bajo un punto de la pantalla (px de cliente), o null. */
  casillaEn(cx: number, cy: number): { x: number; y: number } | null {
    return this.enPlano(cx, cy);
  }
  /** Dónde cae en la pantalla (px de cliente) el punto del mundo X, Y, Z; null si queda detrás de la cámara. */
  aPantalla(X: number, Y: number, Z: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(X, Y, Z).project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    const r = this.o.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  destruir(): void {
    this.activar(false);
    for (const q of this.quitar) q();
    this.controls.dispose();
    this.mw.terminate();
    for (const lt of this.lotes.values()) for (const me of [lt.opaca, lt.agua, lt.tapa, lt.arriba]) me?.geometry.dispose();
    for (const mv of this.modelos) for (const p of mv.partes) p.im.dispose();
    this.renderer.dispose();
  }
}
