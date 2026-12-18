/**
 * Compresión DEFLATE cruda (RFC 1951) en TypeScript puro, sincrónica y determinista, para el guardado v5 (AUD4-05).
 *
 * Por qué aquí y no `CompressionStream("deflate-raw")`: guardar y cargar son sincrónicos en el núcleo (el worker y las
 * pruebas llaman `saveSim`/`loadSim` sin esperar), y la salida tiene que ser la misma byte a byte en cualquier motor
 * (guardar y seguir se compara así). El formato es el estándar: lo que escribe `deflateRaw` lo lee
 * `DecompressionStream("deflate-raw")` o zlib, y `inflateRaw` lee lo que escriben ellos (bloques guardados, fijos o
 * dinámicos), así que se puede cambiar el compresor sin cambiar el formato.
 *
 * El compresor usa LZ77 con cadenas de hash y códigos de Huffman dinámicos por bloque.
 */

/** Compresor intercambiable (el guardado usa `DEFLATE_CODEC`). */
export interface SaveCodec {
  compress(data: Uint8Array): Uint8Array;
  decompress(data: Uint8Array): Uint8Array;
}

export const DEFLATE_CODEC: SaveCodec = { compress: deflateRaw, decompress: inflateRaw };

// ------------------------------------------------------------------ tablas comunes

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
/** Orden de las longitudes del código de longitudes (RFC 1951, 3.2.7). */
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Código de longitud (0..28) de una coincidencia de 3..258 bytes. */
const LEN_CODE = new Uint8Array(259);
for (let c = 0; c < 29; c++) for (let l = LEN_BASE[c]; l < (c === 28 ? 259 : LEN_BASE[c + 1]); l++) LEN_CODE[l] = c;
LEN_CODE[258] = 28;

function distCode(d: number): number {
  let c = 0;
  while (c < 29 && DIST_BASE[c + 1] <= d) c++;
  return c;
}

// ------------------------------------------------------------------ compresor

const WINDOW = 32768;
const HASH_BITS = 15;
const MAX_CHAIN = 48;
const MIN_MATCH = 3;
const MAX_MATCH = 258;
/** Símbolos por bloque (cada bloque lleva sus propios códigos de Huffman). */
const BLOCK_SYMBOLS = 1 << 16;

class BitWriter {
  buf = new Uint8Array(1 << 16);
  len = 0;
  private acc = 0;
  private n = 0;
  bits(v: number, n: number): void {
    this.acc |= v << this.n;
    this.n += n;
    while (this.n >= 8) {
      this.byte(this.acc & 255);
      this.acc >>>= 8;
      this.n -= 8;
    }
  }
  /** Código de Huffman `code` de `n` bits (se escribe desde el bit más alto). */
  code(code: number, n: number): void {
    let r = 0;
    for (let k = 0; k < n; k++) r = (r << 1) | ((code >>> k) & 1);
    this.bits(r, n);
  }
  private byte(b: number): void {
    if (this.len === this.buf.length) {
      const nb = new Uint8Array(this.buf.length * 2);
      nb.set(this.buf);
      this.buf = nb;
    }
    this.buf[this.len++] = b;
  }
  finish(): Uint8Array {
    if (this.n > 0) this.bits(0, 8 - this.n);
    return this.buf.slice(0, this.len);
  }
}

/**
 * Longitudes de un código de Huffman para las frecuencias dadas, de a lo sumo `maxBits` bits. Determinista: los
 * empates se rompen por símbolo. Si el árbol pasa del tope, se aplanan las frecuencias y se vuelve a probar.
 */
function codeLengths(freq: ArrayLike<number>, maxBits: number): Uint8Array {
  const n = freq.length;
  const out = new Uint8Array(n);
  const used: number[] = [];
  for (let s = 0; s < n; s++) if (freq[s] > 0) used.push(s);
  if (used.length === 0) return out;
  if (used.length === 1) {
    out[used[0]] = 1;
    return out;
  }
  let f = used.map((s) => freq[s]);
  for (;;) {
    // Huffman clásico con dos colas (hojas ordenadas y nodos internos en orden de creación).
    const m = used.length;
    const order = used.map((_, k) => k).sort((a, b) => f[a] - f[b] || used[a] - used[b]);
    const w = new Float64Array(2 * m);
    const parent = new Int32Array(2 * m).fill(-1);
    for (let k = 0; k < m; k++) w[k] = f[order[k]];
    let leaf = 0;
    let node = m;
    let made = m;
    const take = () => (leaf < m && (node >= made || w[leaf] <= w[node]) ? leaf++ : node++);
    while (made < 2 * m - 1) {
      const a = take();
      const b = take();
      w[made] = w[a] + w[b];
      parent[a] = parent[b] = made;
      made++;
    }
    const depth = new Int32Array(2 * m);
    let over = false;
    for (let k = 2 * m - 3; k >= 0; k--) depth[k] = depth[parent[k]] + 1;
    for (let k = 0; k < m; k++) {
      if (depth[k] > maxBits) over = true;
      out[used[order[k]]] = depth[k];
    }
    if (!over) return out;
    f = f.map((x) => (x >> 1) | 1);
  }
}

/** Códigos canónicos (RFC 1951, 3.2.2) a partir de las longitudes. */
function canonical(lens: Uint8Array): Uint16Array {
  const count = new Uint16Array(16);
  for (const l of lens) count[l]++;
  count[0] = 0;
  const next = new Uint16Array(16);
  let code = 0;
  for (let b = 1; b < 16; b++) {
    code = (code + count[b - 1]) << 1;
    next[b] = code;
  }
  const out = new Uint16Array(lens.length);
  for (let s = 0; s < lens.length; s++) if (lens[s]) out[s] = next[lens[s]]++;
  return out;
}

/** Comprime `data` en DEFLATE crudo. */
export function deflateRaw(data: Uint8Array): Uint8Array {
  const n = data.length;
  const head = new Int32Array(1 << HASH_BITS).fill(-1);
  const prev = new Int32Array(WINDOW);
  const hashAt = (p: number) => (((data[p] << 10) ^ (data[p + 1] << 5) ^ data[p + 2]) * 0x9e3779b1) >>> (32 - HASH_BITS);
  const insert = (p: number) => {
    if (p + MIN_MATCH > n) return;
    const h = hashAt(p);
    prev[p & (WINDOW - 1)] = head[h];
    head[h] = p;
  };
  const out = new BitWriter();
  // Símbolos del bloque: literal (0..255) o coincidencia (256 + largo, con la distancia aparte).
  const sym = new Uint16Array(BLOCK_SYMBOLS);
  const dist = new Uint16Array(BLOCK_SYMBOLS);
  let ns = 0;
  const flush = (last: boolean) => {
    writeBlock(out, sym, dist, ns, last);
    ns = 0;
  };
  let p = 0;
  while (p < n) {
    let bestLen = 0;
    let bestDist = 0;
    if (p + MIN_MATCH <= n) {
      let cand = head[hashAt(p)];
      const limit = Math.min(MAX_MATCH, n - p);
      for (let chain = 0; cand >= 0 && p - cand <= WINDOW && chain < MAX_CHAIN; chain++) {
        if (data[cand + bestLen] === data[p + bestLen]) {
          let l = 0;
          while (l < limit && data[cand + l] === data[p + l]) l++;
          if (l > bestLen) {
            bestLen = l;
            bestDist = p - cand;
            if (l === limit) break;
          }
        }
        const nx = prev[cand & (WINDOW - 1)];
        if (nx >= cand) break;
        cand = nx;
      }
    }
    if (bestLen >= MIN_MATCH) {
      sym[ns] = 256 + bestLen;
      dist[ns++] = bestDist;
      for (let k = 0; k < bestLen; k++) insert(p + k);
      p += bestLen;
    } else {
      sym[ns] = data[p];
      dist[ns++] = 0;
      insert(p);
      p++;
    }
    if (ns === BLOCK_SYMBOLS) flush(p >= n);
  }
  if (ns > 0 || n === 0) flush(true);
  return out.finish();
}

function writeBlock(out: BitWriter, sym: Uint16Array, dist: Uint16Array, ns: number, last: boolean): void {
  const lf = new Uint32Array(286);
  const df = new Uint32Array(30);
  for (let k = 0; k < ns; k++) {
    const s = sym[k];
    if (s < 256) lf[s]++;
    else {
      lf[257 + LEN_CODE[s - 256]]++;
      df[distCode(dist[k])]++;
    }
  }
  lf[256] = 1;
  const ll = codeLengths(lf, 15);
  const dl = codeLengths(df, 15);
  let hlit = 286;
  while (hlit > 257 && ll[hlit - 1] === 0) hlit--;
  let hdist = 30;
  while (hdist > 1 && dl[hdist - 1] === 0) hdist--;
  // Longitudes de los dos códigos seguidas, con repeticiones (16, 17, 18).
  const all = new Uint8Array(hlit + hdist);
  all.set(ll.subarray(0, hlit));
  all.set(dl.subarray(0, hdist), hlit);
  const rle: number[] = [];
  for (let k = 0; k < all.length; ) {
    const v = all[k];
    let r = 1;
    while (k + r < all.length && all[k + r] === v) r++;
    let left = r;
    if (v === 0) {
      while (left >= 11) {
        const t = Math.min(138, left);
        rle.push(18, t - 11);
        left -= t;
      }
      if (left >= 3) {
        rle.push(17, left - 3);
        left = 0;
      }
    } else {
      rle.push(v, 0);
      left--;
      while (left >= 3) {
        const t = Math.min(6, left);
        rle.push(16, t - 3);
        left -= t;
      }
    }
    while (left-- > 0) rle.push(v, 0);
    k += r;
  }
  const cf = new Uint32Array(19);
  for (let k = 0; k < rle.length; k += 2) cf[rle[k]]++;
  const cl = codeLengths(cf, 7);
  let hclen = 19;
  while (hclen > 4 && cl[CL_ORDER[hclen - 1]] === 0) hclen--;
  const lc = canonical(ll);
  const dc = canonical(dl);
  const cc = canonical(cl);

  out.bits(last ? 1 : 0, 1);
  out.bits(2, 2); // dinámico
  out.bits(hlit - 257, 5);
  out.bits(hdist - 1, 5);
  out.bits(hclen - 4, 4);
  for (let k = 0; k < hclen; k++) out.bits(cl[CL_ORDER[k]], 3);
  for (let k = 0; k < rle.length; k += 2) {
    const s = rle[k];
    out.code(cc[s], cl[s]);
    if (s === 16) out.bits(rle[k + 1], 2);
    else if (s === 17) out.bits(rle[k + 1], 3);
    else if (s === 18) out.bits(rle[k + 1], 7);
  }
  for (let k = 0; k < ns; k++) {
    const s = sym[k];
    if (s < 256) out.code(lc[s], ll[s]);
    else {
      const len = s - 256;
      const c = LEN_CODE[len];
      out.code(lc[257 + c], ll[257 + c]);
      if (LEN_EXTRA[c]) out.bits(len - LEN_BASE[c], LEN_EXTRA[c]);
      const d = dist[k];
      const e = distCode(d);
      out.code(dc[e], dl[e]);
      if (DIST_EXTRA[e]) out.bits(d - DIST_BASE[e], DIST_EXTRA[e]);
    }
  }
  out.code(lc[256], ll[256]);
}

// ------------------------------------------------------------------ descompresor

/** Tabla de decodificación: por longitud, cuántos códigos; y los símbolos en orden canónico. */
interface Huff {
  count: Uint16Array;
  symbol: Uint16Array;
}

function buildHuff(lens: ArrayLike<number>, n: number): Huff {
  const count = new Uint16Array(16);
  for (let s = 0; s < n; s++) count[lens[s]]++;
  count[0] = 0;
  const offs = new Uint16Array(16);
  for (let b = 1; b < 16; b++) offs[b] = offs[b - 1] + count[b - 1];
  const symbol = new Uint16Array(n);
  for (let s = 0; s < n; s++) if (lens[s]) symbol[offs[lens[s]]++] = s;
  return { count, symbol };
}

let FIXED_L: Huff | null = null;
let FIXED_D: Huff | null = null;

/** Descomprime DEFLATE crudo (bloques guardados, fijos y dinámicos). Lanza Error si los datos están dañados. */
export function inflateRaw(src: Uint8Array): Uint8Array {
  let pos = 0;
  let acc = 0;
  let nbits = 0;
  const need = (n: number) => {
    while (nbits < n) {
      if (pos >= src.length) throw new Error("datos comprimidos incompletos");
      acc |= src[pos++] << nbits;
      nbits += 8;
    }
  };
  const bits = (n: number) => {
    if (n === 0) return 0;
    need(n);
    const v = acc & ((1 << n) - 1);
    acc >>>= n;
    nbits -= n;
    return v;
  };
  const decode = (h: Huff) => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len < 16; len++) {
      code |= bits(1);
      const c = h.count[len];
      if (code - first < c) return h.symbol[index + code - first];
      index += c;
      first = (first + c) << 1;
      code <<= 1;
    }
    throw new Error("código de Huffman inválido");
  };
  let out = new Uint8Array(Math.max(1024, src.length * 4));
  let o = 0;
  const grow = (k: number) => {
    if (o + k <= out.length) return;
    let size = out.length * 2;
    while (size < o + k) size *= 2;
    const nb = new Uint8Array(size);
    nb.set(out.subarray(0, o));
    out = nb;
  };
  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      acc = 0;
      nbits = 0;
      if (pos + 4 > src.length) throw new Error("bloque guardado incompleto");
      const len = src[pos] | (src[pos + 1] << 8);
      const nlen = src[pos + 2] | (src[pos + 3] << 8);
      pos += 4;
      if ((len ^ 0xffff) !== nlen || pos + len > src.length) throw new Error("bloque guardado dañado");
      grow(len);
      out.set(src.subarray(pos, pos + len), o);
      o += len;
      pos += len;
      continue;
    }
    let lh: Huff;
    let dh: Huff;
    if (type === 1) {
      if (!FIXED_L) {
        const l = new Uint8Array(288);
        l.fill(8, 0, 144);
        l.fill(9, 144, 256);
        l.fill(7, 256, 280);
        l.fill(8, 280, 288);
        FIXED_L = buildHuff(l, 288);
        FIXED_D = buildHuff(new Uint8Array(30).fill(5), 30);
      }
      lh = FIXED_L;
      dh = FIXED_D!;
    } else if (type === 2) {
      const hlit = bits(5) + 257;
      const hdist = bits(5) + 1;
      const hclen = bits(4) + 4;
      const cl = new Uint8Array(19);
      for (let k = 0; k < hclen; k++) cl[CL_ORDER[k]] = bits(3);
      const ch = buildHuff(cl, 19);
      const lens = new Uint8Array(hlit + hdist);
      for (let k = 0; k < hlit + hdist; ) {
        const s = decode(ch);
        if (s < 16) lens[k++] = s;
        else {
          let v = 0;
          let r: number;
          if (s === 16) {
            if (k === 0) throw new Error("repetición sin longitud previa");
            v = lens[k - 1];
            r = 3 + bits(2);
          } else if (s === 17) r = 3 + bits(3);
          else r = 11 + bits(7);
          if (k + r > lens.length) throw new Error("longitudes de más");
          lens.fill(v, k, k + r);
          k += r;
        }
      }
      lh = buildHuff(lens.subarray(0, hlit), hlit);
      dh = buildHuff(lens.subarray(hlit), hdist);
    } else throw new Error("tipo de bloque inválido");
    for (;;) {
      const s = decode(lh);
      if (s < 256) {
        grow(1);
        out[o++] = s;
      } else if (s === 256) break;
      else {
        const c = s - 257;
        if (c >= 29) throw new Error("largo inválido");
        const len = LEN_BASE[c] + bits(LEN_EXTRA[c]);
        const e = decode(dh);
        if (e >= 30) throw new Error("distancia inválida");
        const d = DIST_BASE[e] + bits(DIST_EXTRA[e]);
        if (d > o) throw new Error("distancia fuera de los datos");
        grow(len);
        for (let k = 0; k < len; k++, o++) out[o] = out[o - d];
      }
    }
  }
  return out.slice(0, o);
}
