/**
 * Prototipo 3D (tres.html): la misma simulación (el worker del juego, con el mensaje "tres") dibujada con Three.js
 * (WebGL2). Es para medir y decidir (docs/decisiones.md, "2026-12-23 · Propuesta: pasar a 3D"), no la migración.
 *
 * - Terreno: bloques de 16×16×1 mallados por caras visibles (malla.ts), color por vértice según material, con
 *   sombra de esquina; solo se rehacen los bloques que el worker dice que cambiaron (y sus vecinos).
 * - Corte de maqueta: los niveles por encima del elegido se ocultan; el elegido muestra las "tapas" de lo macizo.
 * - Colonos, animales y hogueras con InstancedMesh; los colonos se interpolan entre fotos.
 * - Calidad "alta" (PC con GPU) y "baja" (celular: menos niveles, sin sombras, menos resolución y menos luces).
 *
 * Parámetros: ?calidad=alta|baja, ?seed=N, ?noche=1, ?bench=1, ?colonos=N (colonos de mentira para medir),
 * ?nivel=N (corte inicial), ?cam=x,y,z,tx,ty,tz.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TICKS_PER_DAY } from "../core/calendar";
import {
  AGENT_STRIDE, A_X, A_Y, A_ACT, A_ID, A_PERSON, A_FLAGS, FLAG_CHILD, FLAG_ELDER, FAUNA_STRIDE, F_ID, F_SPECIES, F_X, F_Y,
  F_FLAGS, FA_YOUNG, HEARTH_LIT, HEARTH_DOZING, HEARTH_R_SHIFT, BASE_TPS, TRES_B,
  type FromSim, type Snapshot, type ToSim, type TileMsg, type PersonMsg,
} from "../core/protocol";
import { dwarfLook } from "../art/dwarf";
import { tileCardHtml } from "../client/place-ui";
import { mallarBloque, bytesDe, trisDe, type Mapa3, type Malla } from "./malla";

const qs = new URLSearchParams(location.search);
const movil = matchMedia("(pointer: coarse)").matches;
const CALIDAD = (qs.get("calidad") ?? (movil ? "baja" : "alta")) === "baja" ? "baja" : "alta";
const Q: { pr: number; sombras: boolean; luces: number; debajo: number; aa: boolean; sombraMapa: number } = CALIDAD === "alta"
  ? { pr: Math.min(devicePixelRatio, 2), sombras: true, luces: 8, debajo: 99, aa: true, sombraMapa: 2048 }
  : { pr: Math.min(devicePixelRatio, 2) * 0.5, sombras: false, luces: 2, debajo: 2, aa: false, sombraMapa: 0 };
// Para medir por partes: ?sombras=0|1, ?aa=0|1, ?escala=0.5 (resolución) y ?debajo=N (niveles visibles bajo el corte).
if (qs.has("sombras")) Q.sombras = qs.get("sombras") === "1";
if (qs.has("aa")) Q.aa = qs.get("aa") === "1";
if (qs.has("escala")) Q.pr = Math.min(devicePixelRatio, 2) * Number(qs.get("escala"));
if (qs.has("debajo")) Q.debajo = Number(qs.get("debajo")) | 0;
if (Q.sombras && !Q.sombraMapa) Q.sombraMapa = 2048;
const BENCH = qs.has("bench");
const FALSOS = Math.max(0, Math.min(5000, Number(qs.get("colonos") ?? 0) | 0));

// --- Three ---
const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: "high-performance" });
renderer.setPixelRatio(Q.pr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = Q.sombras;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene();
const CIELO_DIA = new THREE.Color(0x9cc8e6), CIELO_NOCHE = new THREE.Color(0x0b1020);
scene.background = CIELO_DIA.clone();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.3, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.screenSpacePanning = false;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4;
controls.maxDistance = 260;
// PC: izquierdo mueve, derecho gira, rueda acerca. Táctil: un dedo mueve, dos dedos pellizcan y giran.
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

const hemi = new THREE.HemisphereLight(0xdfeaff, 0x4a3c30, 0.9);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xfff1d6, 2.2);
sol.castShadow = Q.sombras;
if (Q.sombras) {
  sol.shadow.mapSize.set(Q.sombraMapa, Q.sombraMapa);
  sol.shadow.bias = -0.0008;
  sol.shadow.normalBias = 0.02;
}
scene.add(sol, sol.target);

const matOpaca = new THREE.MeshLambertMaterial({ vertexColors: true });
const matTapa = new THREE.MeshLambertMaterial({ vertexColors: true });
const matAgua = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });
// Los colores por vértice vienen en sRGB (como los del arte 2D): se pasan a lineal en el sombreador.
for (const m of [matOpaca, matTapa, matAgua])
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n\tvColor.rgb = pow(vColor.rgb, vec3(2.2));");
  };

// --- Estado del mapa ---
let mapa: Mapa3 | null = null;
let bw = 0, bh = 0;
let niveles: THREE.Group[] = [];
interface Bloque { opaca: THREE.Mesh | null; agua: THREE.Mesh | null; tapa: THREE.Mesh | null; arriba: THREE.Mesh | null; tris: number; bytes: number }
const bloques = new Map<number, Bloque>();
const sucios = new Set<number>();
let corte = Number(qs.get("nivel") ?? 0) | 0;
let tick = 0;

function geom(m: Malla): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(m.nor, 3, true));
  g.setAttribute("color", new THREE.BufferAttribute(m.col, 3, true));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  g.computeBoundingSphere();
  return g;
}

function quitar(me: THREE.Mesh | null): void {
  if (!me) return;
  me.parent?.remove(me);
  me.geometry.dispose();
}

const medidas = { mallados: 0, msMalla: 0, msMax: 0, msPrimera: 0, bloquesPrimera: 0, msFotoWorker: 0, msFotoWorkerMax: 0, fotos: 0 };

function mallar(b: number): void {
  if (!mapa) return;
  const z = Math.floor(b / (bw * bh)), by = Math.floor((b % (bw * bh)) / bw), bx = b % bw;
  const t0 = performance.now();
  const r = mallarBloque(mapa, bx, by, z);
  const ms = performance.now() - t0;
  medidas.mallados++; medidas.msMalla += ms; medidas.msMax = Math.max(medidas.msMax, ms);
  const old = bloques.get(b);
  if (old) { quitar(old.opaca); quitar(old.agua); quitar(old.tapa); quitar(old.arriba); }
  const g = niveles[z];
  const mk = (mm: Malla, mat: THREE.Material, sombra: boolean) => {
    if (!mm.idx.length) return null;
    const me = new THREE.Mesh(geom(mm), mat);
    me.castShadow = sombra && Q.sombras;
    me.receiveShadow = Q.sombras;
    me.matrixAutoUpdate = false;
    me.userData.z = z;
    g.add(me);
    return me;
  };
  const opaca = mk(r.opaca, matOpaca, true), agua = mk(r.agua, matAgua, false), tapa = mk(r.tapa, matTapa, false);
  const arriba = mk(r.arriba, matOpaca, true);
  if (tapa) tapa.visible = z === corte;
  if (arriba) arriba.visible = z > corte;
  bloques.set(b, { opaca, agua, tapa, arriba, tris: trisDe(r), bytes: bytesDe(r.opaca) + bytesDe(r.agua) + bytesDe(r.tapa) + bytesDe(r.arriba) });
}

function ensuciar(b: number): void {
  const z = Math.floor(b / (bw * bh)), by = Math.floor((b % (bw * bh)) / bw), bx = b % bw;
  sucios.add(b);
  if (bx > 0) sucios.add(b - 1);
  if (bx < bw - 1) sucios.add(b + 1);
  if (by > 0) sucios.add(b - bw);
  if (by < bh - 1) sucios.add(b + bw);
  if (z > 0) sucios.add(b - bw * bh);
  if (z < mapa!.d - 1) sucios.add(b + bw * bh);
}

function aplicarNiveles(): void {
  if (!mapa) return;
  for (let z = 0; z < mapa.d; z++) niveles[z].visible = z >= corte && z <= corte + Q.debajo;
  for (const bl of bloques.values()) {
    if (bl.tapa) bl.tapa.visible = bl.tapa.userData.z === corte;
    if (bl.arriba) bl.arriba.visible = bl.arriba.userData.z > corte;
  }
  hud.nivel.textContent = corte === 0 ? "Nivel 0 · superficie" : `Nivel ${corte} · ${corte} bajo tierra`;
  objetivoY = -corte;
}

// --- Colonos, animales y hogueras ---
const MAXC = 512 + FALSOS;
const geoCuerpo = new THREE.CylinderGeometry(0.2, 0.27, 0.46, 7).translate(0, 0.37, 0);
const geoPiernas = new THREE.BoxGeometry(0.3, 0.16, 0.2).translate(0, 0.08, 0);
const geoCabeza = new THREE.IcosahedronGeometry(0.17, 0).translate(0, 0.72, 0);
const geoBarba = new THREE.ConeGeometry(0.15, 0.3, 6).rotateX(Math.PI).translate(0, 0.58, 0.1);
const geoGorro = new THREE.ConeGeometry(0.19, 0.3, 7).translate(0, 0.92, 0);
const matPersona = new THREE.MeshLambertMaterial({ color: 0xffffff });
const partes = [geoCuerpo, geoPiernas, geoCabeza, geoBarba, geoGorro].map((g) => {
  const im = new THREE.InstancedMesh(g, matPersona, MAXC);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.castShadow = Q.sombras;
  im.count = 0;
  im.frustumCulled = false;
  scene.add(im);
  return im;
});
const [imCuerpo, imPiernas, imCabeza, imBarba, imGorro] = partes;

interface Colono { id: number; person: number; act: number; flags: number; px: number; py: number; pz: number; tx: number; ty: number; tz: number; t0: number; yaw: number; vivo: number }
const colonos = new Map<number, Colono>();
const porInstancia: number[] = [];
const looks = new Map<number, { cuerpo: THREE.Color; piel: THREE.Color; pelo: THREE.Color; gorro: THREE.Color; sinGorro: boolean }>();
function lookDe(person: number) {
  let l = looks.get(person);
  if (!l) {
    const d = dwarfLook(person);
    const c = (r: readonly number[]) => new THREE.Color(r[0] / 255, r[1] / 255, r[2] / 255);
    l = { cuerpo: c(d.tunic), piel: c(d.skin), pelo: c(d.hair), gorro: c(d.hat), sinGorro: d.hatStyle === 2 };
    looks.set(person, l);
  }
  return l;
}
const CANAS = new THREE.Color(0xd8d4cc), BOTAS = new THREE.Color(0x4a3426);

const ESPECIES = [
  { c: 0xb88a5a, s: [0.32, 0.36, 0.6] }, // corzuelo
  { c: 0x5a4030, s: [0.38, 0.32, 0.62] }, // hozador
  { c: 0x8a8a90, s: [0.34, 0.36, 0.7] }, // garrón
  { c: 0x3a3048, s: [0.2, 0.14, 0.2] }, // tragaluz
  { c: 0xe0d6c0, s: [0.5, 0.5, 0.8] }, // lanudo
];
const MAXF = 256;
const imAnimal = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAXF);
const imCabezaA = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAXF);
for (const im of [imAnimal, imCabezaA]) { im.count = 0; im.frustumCulled = false; im.castShadow = Q.sombras; scene.add(im); }
interface Animal { sp: number; z: number; px: number; pz: number; tx: number; tz: number; t0: number; yaw: number; joven: boolean; vivo: number }
const animales = new Map<number, Animal>();

const imLlama = new THREE.InstancedMesh(new THREE.ConeGeometry(0.24, 0.75, 7).translate(0, 0.37, 0), new THREE.MeshBasicMaterial({ color: 0xff6a18, transparent: true, opacity: 0.7, depthWrite: false }), 128);
const imBrasa = new THREE.InstancedMesh(new THREE.ConeGeometry(0.15, 0.5, 6).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ color: 0xffd060 }), 128);
for (const im of [imLlama, imBrasa]) { im.count = 0; im.frustumCulled = false; scene.add(im); }
let hogueras: { x: number; y: number; z: number; st: number }[] = [];
const luces: THREE.PointLight[] = [];
for (let k = 0; k < Q.luces; k++) {
  const l = new THREE.PointLight(0xff9a50, 0, 8, 1.6);
  luces.push(l);
  scene.add(l);
}

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eY = new THREE.Euler();

function visibleZ(z: number): boolean {
  return z >= corte && z <= corte + Q.debajo;
}

function dibujarColonos(now: number): void {
  let n = 0;
  porInstancia.length = 0;
  for (const c of colonos.values()) {
    const tz = c.tz;
    if (!visibleZ(tz)) continue;
    const a = Math.min(1, (now - c.t0) / 110);
    const x = c.px + (c.tx - c.px) * a, y = c.py + (c.ty - c.py) * a, zz = c.pz + (c.tz - c.pz) * a;
    const nino = (c.flags & FLAG_CHILD) !== 0, viejo = (c.flags & FLAG_ELDER) !== 0;
    const s = nino ? 0.7 : 1;
    const duerme = c.act === 4, muerto = c.act === 5;
    const bob = c.act === 2 ? Math.abs(Math.sin(now / 160 + c.id)) * 0.06 : c.act === 1 ? Math.abs(Math.sin(now / 110 + c.id)) * 0.04 : 0;
    eY.set(duerme || muerto ? -Math.PI / 2 : 0, c.yaw, 0, "YXZ");
    q4.setFromEuler(eY);
    v3.set(x + 0.5, -zz + bob + (duerme || muerto ? 0.12 : 0), y + 0.5);
    s3.set(s, s, s);
    m4.compose(v3, q4, s3);
    const l = lookDe(c.person);
    imCuerpo.setMatrixAt(n, m4); imCuerpo.setColorAt(n, l.cuerpo);
    imPiernas.setMatrixAt(n, m4); imPiernas.setColorAt(n, BOTAS);
    imCabeza.setMatrixAt(n, m4); imCabeza.setColorAt(n, l.piel);
    if (nino) { s3.set(0, 0, 0); m4.compose(v3, q4, s3); }
    imBarba.setMatrixAt(n, m4); imBarba.setColorAt(n, viejo ? CANAS : l.pelo);
    if (!nino && l.sinGorro) { s3.set(0, 0, 0); m4.compose(v3, q4, s3); } else if (nino) { s3.set(s, s, s); m4.compose(v3, q4, s3); }
    imGorro.setMatrixAt(n, m4); imGorro.setColorAt(n, l.gorro);
    porInstancia[n] = c.id;
    n++;
    if (n >= MAXC) break;
  }
  for (const im of partes) {
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

const colA = new THREE.Color();
function dibujarAnimales(now: number): void {
  let n = 0;
  for (const a of animales.values()) {
    if (!visibleZ(a.z) || n >= MAXF) continue;
    const t = Math.min(1, (now - a.t0) / 400);
    const x = a.px + (a.tx - a.px) * t, y = a.pz + (a.tz - a.pz) * t;
    const e = ESPECIES[a.sp] ?? ESPECIES[0];
    const k = a.joven ? 0.6 : 1;
    q4.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a.yaw);
    const sx = e.s[0] * k, sy = e.s[1] * k, sz = e.s[2] * k;
    v3.set(x + 0.5, -a.z + 0.18 * k, y + 0.5);
    s3.set(sx, sy, sz);
    m4.compose(v3, q4, s3);
    imAnimal.setMatrixAt(n, m4);
    colA.setHex(e.c);
    imAnimal.setColorAt(n, colA);
    const off = new THREE.Vector3(0, sy + 0.12 * k, sz * 0.55).applyQuaternion(q4);
    v3.add(off);
    s3.set(sx * 0.6, sy * 0.6, sz * 0.4);
    m4.compose(v3, q4, s3);
    imCabezaA.setMatrixAt(n, m4);
    colA.multiplyScalar(0.8);
    imCabezaA.setColorAt(n, colA);
    n++;
  }
  for (const im of [imAnimal, imCabezaA]) {
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

function dibujarHogueras(now: number, noche: number): void {
  let n = 0;
  const vis = hogueras.filter((h) => visibleZ(h.z));
  for (const h of vis) {
    const lit = (h.st & HEARTH_LIT) !== 0, doz = (h.st & HEARTH_DOZING) !== 0;
    if (!lit) continue;
    const f = doz ? 0.4 : 0.85 + Math.sin(now / 90 + h.x * 3) * 0.12 + Math.sin(now / 37 + h.y) * 0.06;
    q4.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, now / 400 + h.x);
    v3.set(h.x + 0.5, -h.z + 0.08, h.y + 0.5);
    s3.set(1, f, 1);
    m4.compose(v3, q4, s3);
    imLlama.setMatrixAt(n, m4);
    v3.y += 0.02;
    s3.set(1.1, f * 0.95, 1.1);
    m4.compose(v3, q4, s3);
    imBrasa.setMatrixAt(n, m4);
    n++;
  }
  imLlama.count = imBrasa.count = n;
  imLlama.instanceMatrix.needsUpdate = imBrasa.instanceMatrix.needsUpdate = true;
  // Luces: las hogueras encendidas más cerca del centro de la vista.
  const t = controls.target;
  const lit = vis.filter((h) => h.st & HEARTH_LIT).sort((a, b) => (a.x - t.x) ** 2 + (a.y - t.z) ** 2 - ((b.x - t.x) ** 2 + (b.y - t.z) ** 2));
  for (let k = 0; k < luces.length; k++) {
    const l = luces[k], h = lit[k];
    if (!h) { l.intensity = 0; continue; }
    const doz = (h.st & HEARTH_DOZING) !== 0;
    const r = Math.max(3, h.st >> HEARTH_R_SHIFT);
    l.position.set(h.x + 0.5, -h.z + 0.7, h.y + 0.5);
    l.distance = r * 2.2;
    const base = h.z === 0 ? 3 + 22 * noche : 12;
    l.intensity = (doz ? 0.35 : 1) * base * (0.9 + Math.sin(now / 70 + k) * 0.1);
  }
}

// --- Día y noche (como render.ts: la primera mitad del día va del alba al ocaso) ---
function horaDe(tk: number): number {
  const p = (tk % TICKS_PER_DAY) / TICKS_PER_DAY;
  const DAWN = 0.27, DUSK = 0.78;
  return p < 0.5 ? DAWN + (p / 0.5) * (DUSK - DAWN) : (DUSK + ((p - 0.5) / 0.5) * (1 + DAWN - DUSK)) % 1;
}
function luzDelDia(): number {
  const f = horaDe(tick);
  const alto = Math.sin((f - 0.25) * Math.PI * 2); // 1 a mediodía, -1 a medianoche
  const dia = THREE.MathUtils.smoothstep(alto, -0.15, 0.25);
  const cx = (mapa?.w ?? 128) / 2, cz = (mapa?.h ?? 128) / 2;
  const ang = (f - 0.25) * Math.PI * 2;
  const el = Math.max(0.25, Math.abs(alto));
  sol.position.set(cx + Math.cos(ang) * 90, 30 + el * 110, cz + 50);
  sol.target.position.set(cx, -corte, cz);
  // Bajo tierra el corte es una maqueta: se ve con luz aunque arriba sea de noche (el cielo sí cambia).
  const luz = corte > 0 ? Math.max(dia, 0.8) : dia;
  sol.intensity = 0.2 + 2.15 * luz;
  sol.color.setRGB(1, 0.78 + 0.2 * luz, 0.62 + 0.35 * luz).lerp(new THREE.Color(0x8fa6d8), 1 - luz);
  hemi.intensity = 0.12 + 0.83 * luz;
  (scene.background as THREE.Color).copy(CIELO_NOCHE).lerp(CIELO_DIA, dia);
  if (Q.sombras) {
    const sc = sol.shadow.camera;
    const r = Math.max(mapa?.w ?? 128, mapa?.h ?? 128) * 0.75;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 400;
    sc.updateProjectionMatrix();
  }
  return 1 - dia;
}

// --- Worker ---
const worker = new Worker(new URL("../client/worker.ts", import.meta.url), { type: "module" });
const send = (m: ToSim) => worker.postMessage(m);
let ultimaFoto: Snapshot | null = null;
let primera = true;

worker.onmessage = (e: MessageEvent<FromSim>) => {
  const msg = e.data;
  if (msg.type === "snapshot") onFoto(msg);
  else if (msg.type === "tile") mostrarCasilla(msg);
  else if (msg.type === "person") mostrarPersona(msg);
};

function onFoto(s: Snapshot): void {
  ultimaFoto = s;
  tick = s.tick;
  // El prototipo no muestra cartas: si la partida se pausó sola, sigue (las cartas vencen con su opción por defecto).
  if (s.paused && !pausa && !BENCH) send({ type: "pause", paused: false });
  if (s.ticksPerSecond !== BASE_TPS * vel && !s.fastForward) send({ type: "speed", ticksPerSecond: BASE_TPS * vel });
  hud.fecha.textContent = `día ${Math.floor(s.tick / TICKS_PER_DAY) + 1} · ${s.alive} colonos${s.paused ? " · en pausa" : ""}`;
  const t = s.tres;
  if (!t) return;
  medidas.fotos++;
  medidas.msFotoWorker += t.ms;
  medidas.msFotoWorkerMax = Math.max(medidas.msFotoWorkerMax, t.ms);
  if (!mapa) {
    mapa = { w: s.w, h: s.h, d: s.d, tiles: new Uint8Array(s.w * s.h * s.d), mats: new Uint8Array(s.w * s.h * s.d), marks: new Uint8Array(s.w * s.h * s.d) };
    bw = Math.ceil(s.w / TRES_B); bh = Math.ceil(s.h / TRES_B);
    niveles = Array.from({ length: s.d }, () => { const g = new THREE.Group(); scene.add(g); return g; });
    corte = Math.max(0, Math.min(s.d - 1, corte));
    if (!qs.has("cam")) {
      // Cámara sobre el primer colono.
      let cx = s.w / 2, cy = s.h / 2;
      if (s.agents.length) { cx = s.agents[A_X]; cy = s.agents[A_Y]; }
      controls.target.set(cx, -corte, cy);
      camera.position.set(cx + 18, -corte + 22, cy + 26);
    }
  }
  const n = TRES_B * TRES_B;
  for (let k = 0; k < t.bloques.length; k++) {
    const b = t.bloques[k];
    const z = Math.floor(b / (bw * bh)), by = Math.floor((b % (bw * bh)) / bw), bx = b % bw;
    for (let yy = 0; yy < TRES_B; yy++) {
      const y = by * TRES_B + yy;
      if (y >= mapa.h) break;
      for (let xx = 0; xx < TRES_B; xx++) {
        const x = bx * TRES_B + xx;
        if (x >= mapa.w) break;
        const i = (z * mapa.h + y) * mapa.w + x, o = k * n + yy * TRES_B + xx;
        mapa.tiles[i] = t.tiles[o]; mapa.mats[i] = t.mats[o]; mapa.marks[i] = t.marks[o];
      }
    }
    ensuciar(b);
  }
  if (primera && t.bloques.length) {
    primera = false;
    const t0 = performance.now();
    medidas.bloquesPrimera = sucios.size;
    for (const b of sucios) mallar(b);
    sucios.clear();
    medidas.msPrimera = performance.now() - t0;
    aplicarNiveles();
  }
  if (qs.has("cavar") && !cavado && s.agents.length) cavar(s.agents[A_X], s.agents[A_Y]);
  // Colonos.
  const now = performance.now();
  const ag = s.agents;
  const vistos = new Set<number>();
  for (let k = 0; k * AGENT_STRIDE < ag.length; k++) {
    const o = k * AGENT_STRIDE;
    const id = ag[o + A_ID];
    vistos.add(id);
    const x = ag[o + A_X], y = ag[o + A_Y], z = t.agentZ[k];
    let c = colonos.get(id);
    if (!c) { c = { id, person: ag[o + A_PERSON], act: 0, flags: 0, px: x, py: y, pz: z, tx: x, ty: y, tz: z, t0: now, yaw: 0, vivo: 0 }; colonos.set(id, c); }
    const a = Math.min(1, (now - c.t0) / 110);
    c.px = c.px + (c.tx - c.px) * a; c.py = c.py + (c.ty - c.py) * a; c.pz = c.pz + (c.tz - c.pz) * a;
    if (x !== c.tx || y !== c.ty) c.yaw = Math.atan2(x - c.tx, y - c.ty);
    if (z !== c.tz) { c.px = x; c.py = y; c.pz = z; }
    c.tx = x; c.ty = y; c.tz = z; c.t0 = now;
    c.act = ag[o + A_ACT]; c.flags = ag[o + A_FLAGS]; c.person = ag[o + A_PERSON];
  }
  for (const id of colonos.keys()) if (!vistos.has(id) && id >= 0) colonos.delete(id);
  // Animales.
  const vistosA = new Set<number>();
  t.fauna.forEach((f, z) => {
    for (let o = 0; o < f.length; o += FAUNA_STRIDE) {
      const id = f[o + F_ID], x = f[o + F_X], y = f[o + F_Y];
      vistosA.add(id);
      let a = animales.get(id);
      if (!a) { a = { sp: f[o + F_SPECIES], z, px: x, pz: y, tx: x, tz: y, t0: now, yaw: 0, joven: false, vivo: 0 }; animales.set(id, a); }
      const k = Math.min(1, (now - a.t0) / 400);
      a.px += (a.tx - a.px) * k; a.pz += (a.tz - a.pz) * k;
      if (x !== a.tx || y !== a.tz) a.yaw = Math.atan2(x - a.tx, y - a.tz);
      a.tx = x; a.tz = y; a.z = z; a.t0 = now; a.joven = (f[o + F_FLAGS] & FA_YOUNG) !== 0; a.sp = f[o + F_SPECIES];
    }
  });
  for (const id of animales.keys()) if (!vistosA.has(id)) animales.delete(id);
  hogueras = [];
  t.hearths.forEach((h, z) => { for (let o = 0; o < h.length; o += 3) hogueras.push({ x: h[o], y: h[o + 1], z, st: h[o + 2] }); });
}

// ?cavar=1 (para las capturas): una escalera hasta el nivel 3 y una sala en cada nivel, a 8× la velocidad.
let cavado = false;
function cavar(x0: number, y0: number): void {
  if (!mapa) return;
  cavado = true;
  // Un lugar sin agua debajo cerca del primer colono.
  const M = mapa;
  const seco = (sx: number, sy: number) => {
    if (sx + 15 >= M.w || sy - 4 < 0 || sy + 4 >= M.h || M.tiles[sy * M.w + sx] !== 0) return false;
    for (let z = 1; z <= 3; z++) for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 1; x <= sx + 15; x++) if (M.tiles[(z * M.h + y) * M.w + x] === 5) return false;
    return true;
  };
  let sx = x0 + 4, sy = y0;
  busca: for (let r = 3; r < 40; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) if (seco(x0 + dx, y0 + dy)) { sx = x0 + dx; sy = y0 + dy; break busca; }
  for (let z = 0; z <= 3; z++) send({ type: "designate", x0: sx, y0: sy, x1: sx, y1: sy, z, mark: 2 });
  for (let z = 1; z <= 3; z++) send({ type: "designate", x0: sx + 1, y0: sy - 3, x1: sx + 8, y1: sy + 3, z, mark: 1 });
  send({ type: "designate", x0: sx + 9, y0: sy - 1, x1: sx + 14, y1: sy + 1, z: 1, mark: 1 });
  vel = 8;
  $("vel").textContent = "8×";
}

// Colonos de mentira para medir la escala (?colonos=N): caminan en círculos sobre la superficie.
function falsos(now: number): void {
  if (!FALSOS || !mapa) return;
  for (let k = 0; k < FALSOS; k++) {
    const id = -1 - k;
    let c = colonos.get(id);
    const a = now / 3000 + k;
    const r = 6 + (k % 40);
    const x = Math.round(mapa.w / 2 + Math.cos(a + k) * r), y = Math.round(mapa.h / 2 + Math.sin(a + k) * r);
    if (!c) { c = { id, person: k * 7 + 3, act: 1, flags: k % 9 === 0 ? FLAG_CHILD : 0, px: x, py: y, pz: 0, tx: x, ty: y, tz: 0, t0: now, yaw: 0, vivo: 0 }; colonos.set(id, c); }
    c.px = c.tx; c.py = c.ty; c.tx = x; c.ty = y; c.t0 = now;
  }
}

// --- Interfaz ---
const $ = (id: string) => document.getElementById(id)!;
const hud = { nivel: $("nivel"), fecha: $("fecha"), stats: $("stats"), panel: $("panel"), panelIn: $("panel-in"), bench: $("bench") };
$("arriba").onclick = () => cambiarNivel(-1);
$("abajo").onclick = () => cambiarNivel(1);
$("cerrar").onclick = () => cerrarPanel();
let pausa = false;
$("pausa").onclick = () => { pausa = !pausa; send({ type: "pause", paused: pausa }); $("pausa").textContent = pausa ? "▶" : "⏸"; };
let vel = 1;
$("vel").onclick = () => { vel = vel === 1 ? 3 : vel === 3 ? 8 : 1; send({ type: "speed", ticksPerSecond: BASE_TPS * vel }); $("vel").textContent = `${vel}×`; };
$("calidad").textContent = CALIDAD === "alta" ? "Calidad alta" : "Calidad baja";
$("calidad").onclick = () => { qs.set("calidad", CALIDAD === "alta" ? "baja" : "alta"); location.search = qs.toString(); };

function cambiarNivel(d: number): void {
  if (!mapa) return;
  const z = Math.max(0, Math.min(mapa.d - 1, corte + d));
  if (z === corte) return;
  corte = z;
  aplicarNiveles();
  send({ type: "view", z });
}
let objetivoY = -corte;

function cerrarPanel(): void {
  hud.panel.hidden = true;
  if (inspeccion !== null) send({ type: "inspect", agent: null });
  inspeccion = null;
}
let inspeccion: number | null = null;
function mostrarCasilla(t: TileMsg): void {
  hud.panelIn.innerHTML = tileCardHtml(t);
  hud.panel.hidden = false;
}
function mostrarPersona(p: PersonMsg): void {
  if (p.agent !== inspeccion) return;
  const c = p.card;
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const hab = c.skills.slice().sort((a, b) => b.level - a.level).slice(0, 3).map((s) => `${esc(s.label)} ${s.level}`).join(" · ");
  hud.panelIn.innerHTML = `<h2>${esc(c.name)}</h2><p class="card-meta">${c.age} años · ${esc(c.moodLabel)}</p>`
    + `<p class="card-text">${esc(p.task)}</p>${hab ? `<p class="card-text">${hab}</p>` : ""}`
    + (c.reasons.length ? `<p class="card-text">${c.reasons.slice(0, 3).map((r) => esc(String((r as { label?: string }).label ?? ""))).join(" · ")}</p>` : "");
  hud.panel.hidden = false;
}

// Teclado: WASD/flechas mueven, Q/E giran, R/F o AvPág/RePág cambian de nivel; Mayús + rueda también.
const teclas = new Set<string>();
addEventListener("keydown", (e) => {
  if (e.key === "PageUp" || e.key === "r" || e.key === "R" || e.key === "<") cambiarNivel(-1);
  else if (e.key === "PageDown" || e.key === "f" || e.key === "F" || e.key === ">") cambiarNivel(1);
  else if (e.key === "Escape") cerrarPanel();
  else if (e.key === " ") $("pausa").click();
  else teclas.add(e.key.toLowerCase());
});
addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase()));
canvas.addEventListener("wheel", (e) => {
  if (!e.shiftKey && !e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  cambiarNivel(Math.sign(e.deltaY || e.deltaX));
}, { capture: true, passive: false });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

function teclado(dt: number): void {
  const fw = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0).normalize();
  const rt = new THREE.Vector3().crossVectors(fw, THREE.Object3D.DEFAULT_UP);
  const sp = camera.position.distanceTo(controls.target) * 0.9 * dt;
  const mv = new THREE.Vector3();
  if (teclas.has("w") || teclas.has("arrowup")) mv.add(fw);
  if (teclas.has("s") || teclas.has("arrowdown")) mv.sub(fw);
  if (teclas.has("d") || teclas.has("arrowright")) mv.add(rt);
  if (teclas.has("a") || teclas.has("arrowleft")) mv.sub(rt);
  if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); camera.position.add(mv); controls.target.add(mv); }
  const giro = (teclas.has("q") ? 1 : 0) - (teclas.has("e") ? 1 : 0);
  if (giro) {
    const off = camera.position.clone().sub(controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, giro * dt * 1.6);
    camera.position.copy(controls.target).add(off);
  }
}

// Clic (o toque corto) en casilla o colono: la misma tarjeta que el juego (query "tile") o la ficha ("inspect").
const ray = new THREE.Raycaster();
let abajoEn: { x: number; y: number } | null = null;
canvas.addEventListener("pointerdown", (e) => { abajoEn = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", (e) => {
  if (!abajoEn || Math.hypot(e.clientX - abajoEn.x, e.clientY - abajoEn.y) > 6 || e.button !== 0) return;
  abajoEn = null;
  elegir(e.clientX, e.clientY);
});
function elegir(cx: number, cy: number): void {
  if (!mapa) return;
  const p = new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(p, camera);
  // La esfera de un InstancedMesh se calcula una vez: se rehace porque los colonos se mueven.
  imCuerpo.computeBoundingSphere(); imCabeza.computeBoundingSphere();
  const hc = ray.intersectObjects([imCuerpo, imCabeza], false)[0];
  const objs: THREE.Object3D[] = [];
  for (let z = corte; z < mapa.d && z <= corte + Q.debajo; z++) for (const ch of niveles[z].children) if ((ch as THREE.Mesh).visible) objs.push(ch);
  const ht = ray.intersectObjects(objs, false)[0];
  if (hc && hc.instanceId !== undefined && (!ht || hc.distance <= ht.distance + 0.3)) {
    const id = porInstancia[hc.instanceId];
    if (id >= 0) { inspeccion = id; send({ type: "inspect", agent: id }); }
    return;
  }
  if (!ht || !ht.face) return;
  const n = ht.face.normal;
  const q = ht.point.clone().addScaledVector(n, n.y > 0.5 ? 0.02 : -0.02);
  const x = Math.floor(q.x), y = Math.floor(q.z), z = Math.ceil(-q.y);
  if (x < 0 || y < 0 || z < 0 || x >= mapa.w || y >= mapa.h || z >= mapa.d) return;
  if (inspeccion !== null) { send({ type: "inspect", agent: null }); inspeccion = null; }
  send({ type: "query", what: "tile", x, y, z });
}

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// --- Bucle ---
let ultimo = performance.now();
let cuadros = 0, tCuadros = performance.now(), fps = 0, msRender = 0;
let auto: ((now: number) => void) | null = null;
function cuadro(): void {
  requestAnimationFrame(cuadro);
  const now = performance.now();
  const dt = Math.min(0.1, (now - ultimo) / 1000);
  ultimo = now;
  teclado(dt);
  // El centro de la vista baja o sube con el corte.
  if (Math.abs(controls.target.y - objetivoY) > 0.01) {
    const d = (objetivoY - controls.target.y) * Math.min(1, dt * 8);
    controls.target.y += d;
    camera.position.y += d;
  }
  auto?.(now);
  controls.update();
  // Los bloques cambiados, con presupuesto por cuadro.
  if (sucios.size && mapa) {
    const t0 = performance.now();
    for (const b of sucios) {
      sucios.delete(b);
      mallar(b);
      if (performance.now() - t0 > 6) break;
    }
  }
  falsos(now);
  const noche = luzDelDia();
  dibujarColonos(now);
  dibujarAnimales(now);
  dibujarHogueras(now, noche);
  const r0 = performance.now();
  renderer.render(scene, camera);
  msRender = msRender * 0.9 + (performance.now() - r0) * 0.1;
  cuadros++;
  if (now - tCuadros > 1000) {
    fps = (cuadros * 1000) / (now - tCuadros);
    cuadros = 0; tCuadros = now;
    const i = renderer.info.render;
    hud.stats.textContent = `${fps.toFixed(0)} fps · ${(i.triangles / 1000).toFixed(0)} k triángulos · ${i.calls} llamadas · ${msRender.toFixed(1)} ms`;
  }
}

// --- Arranque ---
if (qs.has("cam")) {
  const c = (qs.get("cam") ?? "").split(",").map(Number);
  if (c.length === 6) { camera.position.set(c[0], c[1], c[2]); controls.target.set(c[3], c[4], c[5]); }
}
send({ type: "new", seed: Number(qs.get("seed") ?? 2026) >>> 0 });
if (qs.has("noche")) send({ type: "demo_vista", night: true });
send({ type: "tres", on: true });
if (!BENCH) send({ type: "pause", paused: false });
requestAnimationFrame(cuadro);

// --- ?bench=1: medidas para docs/decisiones.md ---
function esperar(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
async function medirFps(ms: number): Promise<{ fps: number; msCuadro: number; msRender: number; tris: number; calls: number }> {
  const t0 = performance.now();
  const n0 = renderer.info.render.frame;
  let peor = 0, prev = t0;
  const r0 = msRender;
  await new Promise<void>((res) => {
    const f = () => {
      const now = performance.now();
      peor = Math.max(peor, now - prev);
      prev = now;
      if (now - t0 >= ms) res(); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const frames = renderer.info.render.frame - n0;
  const el = performance.now() - t0;
  void r0;
  return { fps: +(frames * 1000 / el).toFixed(1), msCuadro: +(el / Math.max(1, frames)).toFixed(1), msRender: +msRender.toFixed(1), tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
}
function memoriaGpu(): Record<string, number> {
  let terreno = 0, tris = 0, nb = 0;
  for (const b of bloques.values()) { terreno += b.bytes; tris += b.tris; nb++; }
  let inst = 0;
  for (const im of [...partes, imAnimal, imCabezaA, imLlama, imBrasa]) inst += im.instanceMatrix.array.byteLength + (im.instanceColor?.array.byteLength ?? 0);
  const w = renderer.domElement.width, h = renderer.domElement.height;
  const marco = w * h * 8 * (Q.aa ? 4 : 1) + w * h * 4; // color + profundidad (MSAA ×4) + el lienzo
  const sombra = Q.sombras ? Q.sombraMapa * Q.sombraMapa * 4 : 0;
  const MB = (b: number) => +(b / 1048576).toFixed(1);
  return { bloquesConMalla: nb, triangulosTerreno: tris, mbTerreno: MB(terreno), mbInstancias: MB(inst), mbMarco: MB(marco), mbSombra: MB(sombra), mbTotal: MB(terreno + inst + marco + sombra), lienzo: w * 10000 + h };
}
async function bench(): Promise<void> {
  hud.bench.hidden = false;
  hud.bench.textContent = "Midiendo…";
  while (primera) await esperar(100);
  await esperar(1500);
  const out: Record<string, unknown> = { calidad: CALIDAD, sombras: Q.sombras, aa: Q.aa, debajo: Q.debajo, ventana: `${innerWidth}×${innerHeight}`, dpr: devicePixelRatio, pixelRatio: Q.pr, colonosFalsos: FALSOS };
  const gl = renderer.getContext();
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  out.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  out.webgl2 = renderer.capabilities.isWebGL2;
  out.mapa = `${mapa!.w}×${mapa!.h}×${mapa!.d}`;
  out.mallaPrimera = { bloques: medidas.bloquesPrimera, ms: +medidas.msPrimera.toFixed(1) };
  // Un bloque (el del primer colono, superficie) 50 veces, y el mapa entero otra vez.
  const c0 = [...colonos.values()].find((c) => c.id >= 0);
  const bx = Math.floor((c0?.tx ?? 64) / TRES_B), by = Math.floor((c0?.ty ?? 64) / TRES_B);
  const t0 = performance.now();
  for (let k = 0; k < 50; k++) mallarBloque(mapa!, bx, by, 0);
  out.msBloqueSuperficie = +((performance.now() - t0) / 50).toFixed(3);
  const t1 = performance.now();
  for (let k = 0; k < 50; k++) mallarBloque(mapa!, bx, by, 3);
  out.msBloqueHondo = +((performance.now() - t1) / 50).toFixed(3);
  const t2 = performance.now();
  for (let z = 0; z < mapa!.d; z++) for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) mallarBloque(mapa!, x, y, z);
  out.msMapaEntero = +(performance.now() - t2).toFixed(1);
  out.memoria = memoriaGpu();
  out.fotoWorker = { msMedia: +(medidas.msFotoWorker / Math.max(1, medidas.fotos)).toFixed(2), msMax: +medidas.msFotoWorkerMax.toFixed(2) };
  // FPS con la cámara girando: superficie y corte a nivel 3.
  const cen = controls.target.clone();
  const giro = (now: number) => {
    const a = now / 4000;
    camera.position.set(cen.x + Math.cos(a) * 34, controls.target.y + 26, cen.z + Math.sin(a) * 34);
  };
  send({ type: "pause", paused: false });
  auto = giro;
  for (const z of [0, 3]) {
    corte = z; aplicarNiveles();
    await esperar(800);
    out[`nivel${z}`] = await medirFps(5000);
  }
  auto = null;
  corte = 0; aplicarNiveles();
  hud.bench.textContent = JSON.stringify(out, null, 1);
  (window as unknown as { __bench: unknown }).__bench = out;
}
if (BENCH) void bench();
(window as unknown as { tres: unknown }).tres = { camera, controls, renderer, scene, get foto() { return ultimaFoto; }, get mapa() { return mapa; },
  /** Para las capturas: acerca la cámara al primer colono del nivel visible (o a la primera hoguera con `hoguera`). */
  mirar(d = 6, alto = 4, hoguera = false) {
    const h = hogueras.find((k) => visibleZ(k.z));
    const c = [...colonos.values()].find((k) => k.id >= 0 && visibleZ(k.tz));
    const p = hoguera && h ? { x: h.x, y: h.y, z: h.z } : c ? { x: c.tx, y: c.ty, z: c.tz } : null;
    if (!p) return false;
    controls.target.set(p.x + 0.5, -p.z, p.y + 0.5);
    camera.position.set(p.x + 0.5 + d, -p.z + alto, p.y + 0.5 + d * 0.8);
    objetivoY = -p.z;
    return true;
  }, cambiarNivel, medidas, memoriaGpu };
