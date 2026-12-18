/**
 * Registro de diagnóstico del juego (lo que pidió David: "un log detallado… para ir monitoreando"). Vive en la
 * pantalla: junta las líneas que manda el worker (mensaje "diag": carga y guardado, ticks lentos con el sistema
 * culpable, cartas, cambios de era, muertes, nacimientos y llegadas, errores) y las de la pantalla (arranque y
 * versión, guardado en el dispositivo, avisos, cuadros lentos, errores no atrapados), y las guarda en el dispositivo
 * (localStorage) con tope de tamaño: al pasarlo se borran las más viejas. Menú → 🧾 Registro: copiar o descargar
 * como .txt para pegarlo en el chat.
 *
 * No toca la simulación: el núcleo no sabe que existe (sin hora real ni Math.random en core). Escribir una línea es
 * empujar a un arreglo; el guardado en el dispositivo va agrupado (como mucho una vez cada GUARDAR_MS) y al salir.
 */
import type { DiagLine } from "../core/protocol";

export type Nivel = DiagLine["n"];

export interface Linea {
  /** Hora real (ms desde 1970). */
  t: number;
  n: Nivel;
  /** De dónde viene: "juego", "sim", "guardado", "error", "pantalla"… */
  tema: string;
  texto: string;
  /** Fecha del juego, si la línea es de la simulación ("año 2, primavera, día 3"). */
  cuando?: string;
}

const CLAVE = "colonia-enana:registro";
/** Tope en caracteres del registro guardado (~200 KB: lo que cabe holgado en localStorage y en un mensaje). */
export const TOPE_CHARS = 200_000;
/** Tope en líneas (por si son muy cortas). */
export const TOPE_LINEAS = 3000;
const GUARDAR_MS = 4000;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
/** "2026-12-18 19:04:05" en la hora local del teléfono. */
export function horaLocal(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const ICONO: Record<Nivel, string> = { info: " ", aviso: "!", error: "X" };

export function formatear(l: Linea): string {
  return `${horaLocal(l.t)} ${ICONO[l.n]} [${l.tema}]${l.cuando ? ` {${l.cuando}}` : ""} ${l.texto}`;
}

interface Almacen {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** El registro: líneas en memoria, con tope, y su copia en el dispositivo. */
export class Registro {
  private lineas: string[] = [];
  private chars = 0;
  private sucio = false;
  private ult: { n: Nivel; tema: string; cuando?: string; texto: string; rep: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Contexto para la cabecera del archivo (versión, partida, pantalla). Lo llena main.ts. */
  contexto: () => Record<string, string | number | undefined> = () => ({});

  constructor(
    private almacen: Almacen | null = typeof localStorage !== "undefined" ? localStorage : null,
    private tope = TOPE_CHARS,
    private topeLineas = TOPE_LINEAS,
  ) {
    try {
      const v = this.almacen?.getItem(CLAVE);
      if (v) for (const s of v.split("\n")) if (s) this.empujar(s);
    } catch {
      /* sin almacén: el registro vive solo en memoria */
    }
  }

  get cantidad(): number {
    return this.lineas.length;
  }

  anotar(n: Nivel, tema: string, texto: string, cuando?: string, t = Date.now()): void {
    const limpio = texto.replace(/\s*\n\s*/g, " ⏎ ").trim();
    const s = formatear({ t, n, tema, texto: limpio, cuando });
    // La misma línea otra vez (sin contar la hora): se suma a la anterior.
    const u = this.ult;
    if (u && u.n === n && u.tema === tema && u.cuando === cuando && u.texto === limpio && this.lineas.length) {
      u.rep++;
      this.chars -= this.lineas[this.lineas.length - 1].length + 1;
      this.lineas.pop();
      this.empujar(formatear({ t, n, tema, cuando, texto: `${limpio} (×${u.rep})` }));
      this.programar(n === "error");
      return;
    }
    this.ult = { n, tema, cuando, texto: limpio, rep: 1 };
    this.empujar(s);
    this.programar(n === "error");
  }

  info(tema: string, texto: string, cuando?: string): void {
    this.anotar("info", tema, texto, cuando);
  }
  aviso(tema: string, texto: string, cuando?: string): void {
    this.anotar("aviso", tema, texto, cuando);
  }
  error(tema: string, texto: string, cuando?: string): void {
    this.anotar("error", tema, texto, cuando);
  }

  private empujar(s: string): void {
    this.lineas.push(s);
    this.chars += s.length + 1;
    while ((this.chars > this.tope || this.lineas.length > this.topeLineas) && this.lineas.length > 1) {
      this.chars -= this.lineas[0].length + 1;
      this.lineas.shift();
    }
  }

  private programar(ya: boolean): void {
    this.sucio = true;
    if (ya) return this.guardar();
    if (this.timer === null) this.timer = setTimeout(() => this.guardar(), GUARDAR_MS);
  }

  /** Escribe en el dispositivo si hay algo nuevo (también al salir de la app). */
  guardar(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (!this.sucio || !this.almacen) return;
    this.sucio = false;
    try {
      this.almacen.setItem(CLAVE, this.lineas.join("\n"));
    } catch {
      // Sin lugar: se queda con la mitad más nueva y lo intenta una vez más.
      this.lineas = this.lineas.slice(Math.floor(this.lineas.length / 2));
      this.chars = this.lineas.reduce((a, s) => a + s.length + 1, 0);
      try {
        this.almacen.setItem(CLAVE, this.lineas.join("\n"));
      } catch {
        /* nada que hacer: sigue en memoria */
      }
    }
  }

  /** Las últimas `n` líneas (para la vista del menú). */
  ultimas(n: number): string[] {
    return this.lineas.slice(-n);
  }

  borrar(): void {
    this.lineas = [];
    this.chars = 0;
    this.ult = null;
    this.sucio = true;
    this.guardar();
  }

  /** El archivo completo: cabecera con el contexto y todas las líneas, de la más vieja a la más nueva. */
  texto(ahora = Date.now()): string {
    const c = this.contexto();
    const cab = [
      "Colonia Enana: registro de diagnóstico",
      `Exportado: ${horaLocal(ahora)} (hora del teléfono)`,
      ...Object.entries(c)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${k}: ${v}`),
      `Líneas: ${this.lineas.length} (tope ${Math.round(this.tope / 1000)} KB; se borran las más viejas)`,
      "Marcas: ' ' información, '!' aviso, 'X' error; luego [tema] y, si es de la partida, {su fecha}. (×N) = repetida N veces seguidas.",
      "",
    ];
    return cab.join("\n") + this.lineas.join("\n") + "\n";
  }
}
