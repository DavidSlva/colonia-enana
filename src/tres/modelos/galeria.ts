/**
 * Vista 3D, modelos: la galería (`tres.html?galeria=1`). Pone cada muestra del inventario (inventario.ts) en su casilla,
 * por grupos en filas, con su nombre encima, y la dibuja con un motor mínimo que cumple el contrato de api.ts (un
 * InstancedMesh por parte, `instancias` en cada cuadro, las luces que piden las hogueras y las piezas fundidas en una
 * malla). Sirve para revisar los modelos y medirlos; no es el motor del juego.
 *
 * Parámetros: `detalle=alto|bajo|minimo`, `grupo=N` (mirar ese grupo), `colonos=N` (N colonos en cuadrícula, para
 * medir), `nombres=0` (sin rótulos), `noche=1`.
 */
import { cieloDe } from "../aspecto";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Armador, Detalle, Emitir, Modelo3D } from "./api";
import { MODELOS, PIEZAS } from "./modelos";
import { ranurasGrandes } from "./criaturas";
import { Escena, GRUPOS, MUESTRAS } from "./inventario";
import { trisDe } from "./geo";
import { LUZ_ENANO, ruidoCasilla } from "./comun";

const qs = new URLSearchParams(location.search);
document.querySelectorAll<HTMLElement>(".barra, #ayuda, #stats, #panel, #bench").forEach((el) => (el.style.display = "none"));
const movil = matchMedia("(pointer: coarse)").matches;
const DETALLE = ((qs.get("detalle") ?? (movil ? "bajo" : "alto")) as Detalle);
const COLONOS = Math.max(0, Math.min(5000, Number(qs.get("colonos") ?? 0) | 0));
const NOMBRES = qs.get("nombres") !== "0";
// 8e (C6): la galería muestra muchas Grandes a la vez (en la partida hay una): una ranura por muestra.
ranurasGrandes(MUESTRAS.filter((m) => (m.ancho ?? 1) > 1).length + 1);

// ------------------------------------------------------------------ la escena de muestras
const POR_FILA = 12, PASO = 2;
interface Sitio { x: number; y: number; nombre: string; estado: string; grupo: number }
const sitios: Sitio[] = [];
let filas = 0;
const gruposY: number[] = [];
for (let g = 0; g < GRUPOS.length; g++) {
  const ms = MUESTRAS.filter((m) => m.grupo === GRUPOS[g]);
  gruposY.push(filas * 3 + 2);
  // 8e (C6): las muestras anchas (las Grandes) ocupan su lado: la fila sigue por ancho y su alto crece.
  let col = 0, fila = 0, altoFila = 1;
  ms.forEach((m) => {
    const a = m.ancho ?? 1;
    const paso = a > 1 ? a + 1 : PASO;
    if (col + paso > POR_FILA * PASO) { col = 0; fila += altoFila; altoFila = 1; }
    altoFila = Math.max(altoFila, a > 1 ? Math.ceil((a + 2) / 3) : 1);
    sitios.push({ x: 2 + col + (a > 1 ? Math.floor(a / 2) : 0), y: (filas + fila) * 3 + 2 + (a > 1 ? Math.floor(a / 2) : 0), nombre: m.nombre, estado: m.estado, grupo: g });
    col += paso;
  });
  filas += fila + altoFila + 1;
}
const lado = Math.max(2 + POR_FILA * PASO + 2, COLONOS ? Math.ceil(Math.sqrt(COLONOS)) * 2 + 4 : 0);
const alto = Math.max(filas * 3 + 4, COLONOS ? Math.ceil(Math.sqrt(COLONOS)) * 2 + 4 : 0);
const esc = new Escena(lado, alto);
if (COLONOS) {
  const n = Math.ceil(Math.sqrt(COLONOS));
  for (let i = 0; i < COLONOS; i++) esc.colono(2 + (i % n) * 2, 2 + Math.floor(i / n) * 2, { act: i % 4, gear: (i % 5) + 1, flags: i % 7 === 0 ? 0x4000 : 0, yaw: i * 0.7 });
} else {
  let k = 0;
  for (const m of MUESTRAS) {
    const s = sitios[k++];
    m.poner(esc, s.x, s.y);
  }
}

// ------------------------------------------------------------------ three
const medidas: Record<string, unknown> = { trisPiezas: 0 };
const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DETALLE === "alto", powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * (DETALLE === "alto" ? 1 : 0.75));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = DETALLE === "alto";
const scene = new THREE.Scene();
const noche = qs.get("noche") === "1";
// La luz de la hora del motor (aspecto.ts): mediodía o medianoche.
const cielo = cieloDe(noche ? 0.02 : 0.5);
LUZ_ENANO.value.set(0.13 + 0.03 * cielo.fuego, 0.32 + 0.25 * cielo.fuego); // como en el motor
scene.background = new THREE.Color(cielo.horizonte);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.2, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
scene.add(new THREE.HemisphereLight(cielo.hemiCielo, cielo.hemiSuelo, cielo.hemiI));
const sol = new THREE.DirectionalLight(cielo.sol, cielo.solI);
sol.position.set(lado * 0.3 - 20, 40, alto * 0.3 - 10);
sol.target.position.set(lado / 2, 0, alto / 2);
if (renderer.shadowMap.enabled) {
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  const r = Math.max(lado, alto) * 0.6;
  Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 150 });
  sol.shadow.bias = -0.0008;
}
scene.add(sol, sol.target);

// Piso: una losa por casilla con su variación (como el terreno, en barato).
{
  const n = lado * alto;
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < lado; x++) {
      const i = y * lado + x;
      m4.makeTranslation(x, 0, y);
      im.setMatrixAt(i, m4);
      const v = 0.85 + ruidoCasilla(x, y, 1) * 0.15;
      c.setRGB(0.42 * v, 0.38 * v, 0.33 * v, THREE.SRGBColorSpace);
      im.setColorAt(i, c);
    }
  im.receiveShadow = true;
  scene.add(im);
}

// Piezas fundidas (como las fundiría el mallador) y el agua de mentira de las cuencas.
{
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  const c3 = new THREE.Color();
  const a: Armador = {
    quad(px, py, pz, ux, uy, uz, vx, vy, vz, nx, ny, nz, cs) {
      const P = [[px, py, pz], [px + ux, py + uy, pz + uz], [px + ux + vx, py + uy + vy, pz + uz + vz], [px + vx, py + vy, pz + vz]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...P[k]);
        nor.push(nx, ny, nz);
        c3.setRGB(cs[k * 3] / 255, cs[k * 3 + 1] / 255, cs[k * 3 + 2] / 255, THREE.SRGBColorSpace);
        col.push(c3.r, c3.g, c3.b);
      }
    },
    caja(x0, y0, z0, x1, y1, z1, c, caras = 31, oscuro = 0.8) {
      const top = [...c, ...c, ...c, ...c], s = c.map((v) => v * oscuro);
      const lado1 = [...s, ...c, ...c, ...s], ladoV = [...s, ...s, ...c, ...c];
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      if (caras & 1) a.quad(x0, y1, z0, 0, 0, dz, dx, 0, 0, 0, 1, 0, top);
      if (caras & 2) a.quad(x0, y0, z0, 0, 0, dz, 0, dy, 0, -1, 0, 0, ladoV);
      if (caras & 4) a.quad(x1, y0, z0, 0, dy, 0, 0, 0, dz, 1, 0, 0, lado1);
      if (caras & 8) a.quad(x0, y0, z0, 0, dy, 0, dx, 0, 0, 0, 0, -1, lado1);
      if (caras & 16) a.quad(x0, y0, z1, dx, 0, 0, 0, dy, 0, 0, 0, 1, ladoV);
    },
  };
  const m = esc.mapa;
  const agua: THREE.Vector3[] = [];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x, tile = m.tiles[i];
      if (tile === 5) agua.push(new THREE.Vector3(x + 0.5, 0.82, y + 0.5));
      for (const p of PIEZAS) {
        if (!p.tiles.includes(tile)) continue;
        if (p.mallar({ m, x, y, z: 0, i, tile, mat: m.mats[i], mark: m.marks[i], piso: 0, ruido: (k) => ruidoCasilla(x, y, k + 100), detalle: DETALLE }, a)) break;
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const me = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  me.castShadow = me.receiveShadow = true;
  scene.add(me);
  for (const v of agua) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1, 0.82, 1).translate(0, -0.41, 0), new THREE.MeshLambertMaterial({ color: 0x3c78be, transparent: true, opacity: 0.7, depthWrite: false }));
    w.position.copy(v);
    scene.add(w);
  }
  medidas.trisPiezas = pos.length / 9;
}

// ------------------------------------------------------------------ el motor mínimo
interface Vivo { m: Modelo3D; ims: THREE.InstancedMesh[]; n: number[]; usadas: Set<number> }
const vivos: Vivo[] = [];
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), c3 = new THREE.Color();
for (const m of MODELOS) {
  const ps = m.partes(DETALLE);
  const ims = ps.map((p) => {
    const im = new THREE.InstancedMesh(p.geometria, p.material, p.max);
    im.count = 0;
    im.frustumCulled = false;
    im.castShadow = !!p.sombra && renderer.shadowMap.enabled;
    im.receiveShadow = renderer.shadowMap.enabled && !(p.material as THREE.Material).transparent;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(im);
    return im;
  });
  vivos.push({ m, ims, n: ps.map(() => 0), usadas: new Set() });
}
const luces: THREE.PointLight[] = [];
for (let k = 0; k < (DETALLE === "alto" ? 8 : 2); k++) {
  const l = new THREE.PointLight(0xff9a50, 0, 6, 1.5);
  luces.push(l);
  scene.add(l);
}

const ahora0 = performance.now();
let ms = 0, cuadros = 0, msEmitir = 0;
function cuadro(): void {
  const now = performance.now() - ahora0 + 1000;
  const f = esc.foto(now, DETALLE);
  const t0 = performance.now();
  for (const v of vivos) {
    v.n.fill(0);
    v.usadas.clear();
    const emitir: Emitir = (parte, X, Y, Z, giro = 0, escala = 1, color, _id, inclina = 0) => {
      const im = v.ims[parte];
      if (!im) return;
      const i = v.n[parte];
      if (i >= im.instanceMatrix.count) return;
      e.set(inclina, giro, 0, "YXZ");
      q.setFromEuler(e);
      p3.set(X, Y, Z);
      if (typeof escala === "number") s3.set(escala, escala, escala);
      else s3.set(escala[0], escala[1], escala[2]);
      m4.compose(p3, q, s3);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, color === undefined ? c3.setRGB(1, 1, 1) : c3.setHex(color, THREE.SRGBColorSpace));
      v.n[parte] = i + 1;
      v.usadas.add(parte);
    };
    v.m.instancias(f, emitir);
    v.ims.forEach((im, k) => {
      im.count = v.n[k];
      im.visible = v.n[k] > 0;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  }
  // Luces: las más cercanas a la vista.
  const pedidas: [number, number, number, number, number][] = [];
  for (const v of vivos) v.m.luces?.(f, (X, Y, Z, r, fuerza) => pedidas.push([X, Y, Z, r, fuerza]));
  const tc = controls.target;
  pedidas.sort((a, b) => Math.hypot(a[0] - tc.x, a[2] - tc.z) - Math.hypot(b[0] - tc.x, b[2] - tc.z));
  luces.forEach((l, k) => {
    const p = pedidas[k];
    l.intensity = p ? p[4] * 3 : 0;
    if (p) { l.position.set(p[0], p[1], p[2]); l.distance = p[3]; }
  });
  msEmitir += performance.now() - t0;
  controls.update();
  renderer.render(scene, camera);
  cuadros++;
  rotulos();
}

// ------------------------------------------------------------------ rótulos y medidas
const capa = document.createElement("div");
capa.style.cssText = "position:fixed;inset:0;pointer-events:none;font:12px system-ui,sans-serif;color:#f2e3c6";
document.body.appendChild(capa);
const els = NOMBRES && !COLONOS ? sitios.map((s) => {
  const d = document.createElement("div");
  d.style.cssText = "position:absolute;transform:translate(-50%,-100%);background:rgba(20,16,12,.72);padding:2px 5px;border-radius:5px;white-space:nowrap;text-align:center;line-height:1.2";
  d.innerHTML = `<b>${s.nombre}</b>${s.estado ? `<br><span style="opacity:.75">${s.estado}</span>` : ""}`;
  capa.appendChild(d);
  return d;
}) : [];
const v3 = new THREE.Vector3();
function rotulos(): void {
  const w = innerWidth, h = innerHeight;
  sitios.forEach((s, k) => {
    const d = els[k];
    if (!d) return;
    const ok = camera.position.distanceTo(v3.set(s.x + 0.5, 1.25, s.y + 0.5)) < 22;
    v3.project(camera);
    if (!ok || v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { d.style.display = "none"; return; }
    d.style.display = "";
    d.style.left = `${((v3.x + 1) / 2) * w}px`;
    d.style.top = `${((1 - v3.y) / 2) * h}px`;
  });
}

const hud = document.createElement("pre");
hud.style.cssText = "position:fixed;left:8px;bottom:8px;margin:0;font:" + (innerWidth < 600 ? 10 : 12) + "px ui-monospace,monospace;background:rgba(20,16,12,.8);color:#f2e3c6;padding:6px 8px;border-radius:8px;max-width:calc(100% - 16px);white-space:pre-wrap";
document.body.appendChild(hud);
const titulo = document.createElement("div");
titulo.style.cssText = "position:fixed;left:8px;top:8px;font:600 15px system-ui,sans-serif;background:rgba(20,16,12,.85);color:#f2e3c6;padding:8px 12px;border-radius:10px;display:flex;gap:6px;flex-wrap:wrap;max-width:calc(100% - 16px)";
document.body.appendChild(titulo);
GRUPOS.forEach((g, i) => {
  const b = document.createElement("button");
  b.textContent = g;
  b.style.cssText = "min-height:44px;min-width:44px;border:0;border-radius:8px;background:#3a3024;color:#f2e3c6;font:13px system-ui;padding:0 10px;cursor:pointer";
  b.onclick = () => irA(i);
  titulo.appendChild(b);
});

function triangulos(): string {
  const filas: string[] = [];
  let total = 0;
  for (const v of vivos) {
    let t = 0;
    v.ims.forEach((im) => { if (im.visible) t += trisDe(im.geometry) * im.count; });
    total += t;
    filas.push(`${v.m.clave}: ${t}`);
  }
  return `detalle ${DETALLE} · triángulos de modelos ${total} (+ piezas ${medidas.trisPiezas}) · llamadas ${renderer.info.render.calls}\n${filas.join(" · ")}`;
}

function irA(g: number): void {
  const y = gruposY[g] ?? 2;
  const ancho = Math.min(POR_FILA * PASO, innerWidth < innerHeight ? 8 : 24);
  controls.target.set(2 + ancho / 2, 0.3, y + 1.5);
  camera.position.set(2 + ancho / 2, ancho * 0.45 + 3, y + 1.5 + ancho * 0.55 + 3);
}
irA(Number(qs.get("grupo") ?? 0));
if (COLONOS) {
  const n = Math.ceil(Math.sqrt(COLONOS)) * 2;
  controls.target.set(n / 2 + 2, 0, n / 2 + 2);
  camera.position.set(n / 2 + 2, n * 0.7, n * 1.25 + 2);
}

let ultimo = performance.now();
function bucle(): void {
  const t = performance.now();
  ms += t - ultimo;
  ultimo = t;
  cuadro();
  if (cuadros % 10 === 0) {
    hud.textContent = `${(1000 / (ms / 10)).toFixed(1)} fps · emitir ${(msEmitir / 10).toFixed(2)} ms/cuadro · ${triangulos()}`;
    medidas.fps = 1000 / (ms / 10);
    medidas.msEmitir = msEmitir / 10;
    medidas.calls = renderer.info.render.calls;
    medidas.tris = renderer.info.render.triangles;
    ms = 0;
    msEmitir = 0;
  }
  requestAnimationFrame(bucle);
}
addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
requestAnimationFrame(bucle);

/** Medidas por modelo (triángulos por parte en alto y bajo) para las pruebas y la tabla. */
function porModelo(): Record<string, { alto: number; bajo: number; partes: number }> {
  const out: Record<string, { alto: number; bajo: number; partes: number }> = {};
  for (const m of MODELOS) {
    const a = m.partes("alto"), b = m.partes("bajo");
    out[m.clave] = { alto: a.reduce((s, p) => s + trisDe(p.geometria), 0), bajo: b.reduce((s, p) => s + trisDe(p.geometria), 0), partes: a.length };
  }
  return out;
}
/** Mira de cerca un trozo de fila: centro (x, y) y ancho en casillas. */
function mirar(x: number, y: number, ancho: number): void {
  if (camera.aspect < 1) ancho *= 1.15 / camera.aspect; // en vertical el ancho visible es poco
  controls.target.set(x, 0.35, y + 0.5);
  camera.position.set(x, ancho * 0.62 + 1.5, y + 0.5 + ancho * 0.55 + 1.2);
}
(window as unknown as { galeria: unknown }).galeria = { camera, controls, medidas, irA, mirar, porModelo, grupos: GRUPOS, renderer, sitios };
