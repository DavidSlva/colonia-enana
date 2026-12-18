/**
 * Utilidades de color sin DOM: empaquetado RGBA, mezcla, HSL y contraste WCAG.
 * Todo es determinista y puede correr en Node (pruebas) o en el navegador.
 */
export type RGB = readonly [number, number, number];

/** Empaqueta un color en un entero RGBA little-endian (el formato de ImageData sobre Uint32Array). */
export function pack(c: RGB, a = 255): number {
  return ((a << 24) | (clamp255(c[2]) << 16) | (clamp255(c[1]) << 8) | clamp255(c[0])) >>> 0;
}

export function unpack(p: number): [number, number, number, number] {
  return [p & 255, (p >>> 8) & 255, (p >>> 16) & 255, p >>> 24];
}

export function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function hex(h: string): RGB {
  const s = h.replace("#", "");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

export function toHex(c: RGB): string {
  return "#" + c.map((v) => clamp255(v).toString(16).padStart(2, "0")).join("");
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Multiplica el brillo (k < 1 oscurece, k > 1 aclara). */
export function scale(c: RGB, k: number): RGB {
  return [clamp255(c[0] * k), clamp255(c[1] * k), clamp255(c[2] * k)];
}

export function rgbToHsl(c: RGB): [number, number, number] {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [clamp255((r + m) * 255), clamp255((g + m) * 255), clamp255((b + m) * 255)];
}

/** Desplaza tono (grados), saturación (factor) y luminosidad (factor). */
export function shift(c: RGB, dh: number, ks: number, kl: number): RGB {
  const [h, s, l] = rgbToHsl(c);
  return hslToRgb(h + dh, s * ks, l * kl);
}

/** Luminancia relativa WCAG 2.x. */
export function luminance(c: RGB): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}

/** Razón de contraste WCAG (1 a 21). Texto normal ≥ 4,5; gráficos y texto grande ≥ 3. */
export function contrast(a: RGB, b: RGB): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Gris por luminancia: sirve para revisar que la lectura funcione solo por valor (prueba en escala de grises). */
export function gray(c: RGB): RGB {
  const v = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return [v, v, v];
}

/**
 * Simulación aproximada de daltonismo (Machado et al. 2009, severidad 1).
 * Solo para la página de vista previa: no se usa en el juego.
 */
export function simulateCVD(c: RGB, kind: "protan" | "deutan" | "tritan"): RGB {
  const M: Record<string, number[]> = {
    protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  };
  const m = M[kind];
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  const enc = (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  };
  const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
  return [enc(m[0] * r + m[1] * g + m[2] * b), enc(m[3] * r + m[4] * g + m[5] * b), enc(m[6] * r + m[7] * g + m[8] * b)];
}
