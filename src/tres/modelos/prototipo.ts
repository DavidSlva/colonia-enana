/**
 * Vista 3D: los modelos del prototipo (colonos, animales y hogueras) escritos con el contrato de api.ts. El motor
 * los usa mientras la rama de modelos no traiga los suyos con la misma `clave` (registro.ts).
 */
import * as THREE from "three";
import { FLAG_CHILD, FLAG_ELDER, FA_YOUNG, HEARTH_LIT, HEARTH_DOZING, HEARTH_R_SHIFT } from "../../core/protocol";
import { dwarfLook } from "../../art/dwarf";
import type { Detalle, Emitir, FotoModelos, Modelo3D, ParteModelo } from "./api";

const blanco = () => new THREE.MeshLambertMaterial({ color: 0xffffff });
const hex = (c: readonly number[]) => (c[0] << 16) | (c[1] << 8) | c[2];

const looks = new Map<number, { cuerpo: number; piel: number; pelo: number; gorro: number; sinGorro: boolean }>();
function lookDe(person: number) {
  let l = looks.get(person);
  if (!l) {
    const d = dwarfLook(person);
    l = { cuerpo: hex(d.tunic), piel: hex(d.skin), pelo: hex(d.hair), gorro: hex(d.hat), sinGorro: d.hatStyle === 2 };
    looks.set(person, l);
  }
  return l;
}
const CANAS = 0xd8d4cc, BOTAS = 0x4a3426;
const ACT_TRABAJA = 2, ACT_CAMINA = 1, ACT_DUERME = 4, ACT_MUERTO = 5;

/** Colono low-poly: cuerpo, piernas, cabeza, barba y gorro (5 llamadas para todos). En "minimo", sin barba ni gorro. */
export const colono: Modelo3D = {
  clave: "colono",
  partes(detalle: Detalle): ParteModelo[] {
    const mat = blanco();
    const p = (g: THREE.BufferGeometry): ParteModelo => ({ geometria: g, material: mat, max: 1024, sombra: true, elegible: true });
    const seg = detalle === "alto" ? 7 : 5;
    const partes = [
      p(new THREE.CylinderGeometry(0.2, 0.27, 0.46, seg).translate(0, 0.37, 0)),
      p(new THREE.BoxGeometry(0.3, 0.16, 0.2).translate(0, 0.08, 0)),
      p(new THREE.IcosahedronGeometry(0.17, 0).translate(0, 0.72, 0)),
    ];
    if (detalle !== "minimo")
      partes.push(
        p(new THREE.ConeGeometry(0.15, 0.3, 6).rotateX(Math.PI).translate(0, 0.58, 0.1)),
        p(new THREE.ConeGeometry(0.19, 0.3, seg).translate(0, 0.92, 0)),
      );
    return partes;
  },
  instancias(f: FotoModelos, emitir: Emitir): void {
    const conCara = f.detalle !== "minimo";
    for (const c of f.colonos) {
      const nino = (c.flags & FLAG_CHILD) !== 0, viejo = (c.flags & FLAG_ELDER) !== 0;
      const s = nino ? 0.7 : 1;
      const acostado = c.act === ACT_DUERME || c.act === ACT_MUERTO;
      const bob = c.act === ACT_TRABAJA ? Math.abs(Math.sin(f.ahora / 160 + c.id)) * 0.06 : c.act === ACT_CAMINA ? Math.abs(Math.sin(f.ahora / 110 + c.id)) * 0.04 : 0;
      const X = c.x + 0.5, Y = -c.z + bob + (acostado ? 0.12 : 0), Z = c.y + 0.5;
      const inc = acostado ? -Math.PI / 2 : 0;
      const l = lookDe(c.person);
      emitir(0, X, Y, Z, c.yaw, s, l.cuerpo, c.id, inc);
      emitir(1, X, Y, Z, c.yaw, s, BOTAS, c.id, inc);
      emitir(2, X, Y, Z, c.yaw, s, l.piel, c.id, inc);
      if (!conCara) continue;
      if (!nino) emitir(3, X, Y, Z, c.yaw, s, viejo ? CANAS : l.pelo, c.id, inc);
      if (nino || !l.sinGorro) emitir(4, X, Y, Z, c.yaw, s, l.gorro, c.id, inc);
    }
  },
};

const ESPECIES = [
  { c: 0xb88a5a, s: [0.32, 0.36, 0.6] }, // corzuelo
  { c: 0x5a4030, s: [0.38, 0.32, 0.62] }, // hozador
  { c: 0x8a8a90, s: [0.34, 0.36, 0.7] }, // garrón
  { c: 0x3a3048, s: [0.2, 0.14, 0.2] }, // tragaluz
  { c: 0xe0d6c0, s: [0.5, 0.5, 0.8] }, // lanudo
];
const oscurece = (c: number, k: number) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

/** Animal: cuerpo y cabeza en cajas, del color y la talla de la especie. */
export const animal: Modelo3D = {
  clave: "animal",
  partes(): ParteModelo[] {
    const mat = blanco();
    return [
      { geometria: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material: mat, max: 512, sombra: true },
      { geometria: new THREE.BoxGeometry(1, 1, 1), material: mat, max: 512, sombra: true },
    ];
  },
  instancias(f: FotoModelos, emitir: Emitir): void {
    for (const a of f.animales) {
      const e = ESPECIES[a.sp] ?? ESPECIES[0];
      const k = a.flags & FA_YOUNG ? 0.6 : 1;
      const sx = e.s[0] * k, sy = e.s[1] * k, sz = e.s[2] * k;
      const X = a.x + 0.5, Y = -a.z + 0.18 * k, Z = a.y + 0.5;
      emitir(0, X, Y, Z, a.yaw, [sx, sy, sz], e.c);
      const off = sz * 0.55;
      emitir(1, X + Math.sin(a.yaw) * off, Y + sy + 0.12 * k, Z + Math.cos(a.yaw) * off, a.yaw, [sx * 0.6, sy * 0.6, sz * 0.4], oscurece(e.c, 0.8) >>> 0);
    }
  },
};

/** Hoguera encendida: llama y brasa animadas, y su luz (el aro de piedras va fundido en el terreno). */
export const hoguera: Modelo3D = {
  clave: "hoguera",
  partes(): ParteModelo[] {
    return [
      { geometria: new THREE.ConeGeometry(0.24, 0.75, 7).translate(0, 0.37, 0), material: new THREE.MeshBasicMaterial({ color: 0xff6a18, transparent: true, opacity: 0.7, depthWrite: false }), max: 256, colorPorInstancia: false },
      { geometria: new THREE.ConeGeometry(0.15, 0.5, 6).translate(0, 0.25, 0), material: new THREE.MeshBasicMaterial({ color: 0xffd060 }), max: 256, colorPorInstancia: false },
    ];
  },
  instancias(f: FotoModelos, emitir: Emitir): void {
    const t = f.tres;
    if (!t) return;
    for (let z = f.corte; z <= f.hasta && z < t.hearths.length; z++) {
      const h = t.hearths[z];
      for (let o = 0; o < h.length; o += 3) {
        const x = h[o], y = h[o + 1], st = h[o + 2];
        if (!(st & HEARTH_LIT)) continue;
        const doz = (st & HEARTH_DOZING) !== 0;
        const fl = doz ? 0.4 : 0.85 + Math.sin(f.ahora / 90 + x * 3) * 0.12 + Math.sin(f.ahora / 37 + y) * 0.06;
        const giro = f.ahora / 400 + x;
        emitir(0, x + 0.5, -z + 0.08, y + 0.5, giro, [1, fl, 1]);
        emitir(1, x + 0.5, -z + 0.1, y + 0.5, giro, [1.1, fl * 0.95, 1.1]);
      }
    }
  },
  luces(f, luz): void {
    const t = f.tres;
    if (!t) return;
    for (let z = f.corte; z <= f.hasta && z < t.hearths.length; z++) {
      const h = t.hearths[z];
      for (let o = 0; o < h.length; o += 3) {
        const st = h[o + 2];
        if (!(st & HEARTH_LIT)) continue;
        luz(h[o] + 0.5, -z + 0.7, h[o + 1] + 0.5, Math.max(3, st >> HEARTH_R_SHIFT) * 2.2, st & HEARTH_DOZING ? 0.35 : 1);
      }
    }
  },
};

export const MODELOS_PROTOTIPO: Modelo3D[] = [colono, animal, hoguera];
