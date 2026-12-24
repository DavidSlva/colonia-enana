import { describe, expect, it } from "vitest";
import {
  acercar, anguloATexto, anguloDePartida, anguloDeTexto, DIST_MAX, DIST_MIN, GestoDosDedos, girar, girar90, inclinar,
  INCLINA_MAX, INCLINA_MIN, limitar, mover, moverCasillas, pasoViaje, POR_DEFECTO, posicion, recordarPartida, restaurar,
  TOPE_PARTIDAS, TRANSICION_MS, type EstadoCamara,
} from "./camara";
import { AJUSTES, decidir, MIN_CUADROS, medidaValida } from "./calidad";

const nueva = (o: Partial<EstadoCamara> = {}): EstadoCamara => ({ x: 64, y: 64, z: 0, ...POR_DEFECTO, ...o });
const M = { w: 128, h: 128 };

/** Dónde cae un punto del mapa en la pantalla (derecha, arriba), visto desde la cámara. */
function enPantalla(s: EstadoCamara, x: number, y: number): { der: number; arriba: number } {
  const p = posicion(s);
  const fx = p.tx - p.px, fz = p.tz - p.pz;
  const n = Math.hypot(fx, fz);
  const ad = { x: fx / n, z: fz / n }, de = { x: -ad.z, z: ad.x };
  const dx = x - p.tx, dz = y - p.tz;
  return { der: dx * de.x + dz * de.z, arriba: dx * ad.x + dz * ad.z };
}

describe("cámara 3D: límites", () => {
  it("la inclinación queda entre rasante (25°) y casi desde arriba (85°)", () => {
    const s = nueva();
    inclinar(s, 500);
    expect(s.inclina).toBe(INCLINA_MAX);
    inclinar(s, -500);
    expect(s.inclina).toBe(INCLINA_MIN);
    expect(INCLINA_MIN).toBe(25);
    expect(INCLINA_MAX).toBe(85);
  });
  it("la distancia tiene tope y piso", () => {
    const s = nueva();
    acercar(s, 1e-6);
    expect(s.dist).toBe(DIST_MIN);
    acercar(s, 1e6);
    expect(s.dist).toBe(DIST_MAX);
    acercar(s, -1); // un factor que no vale no cambia nada
    expect(s.dist).toBe(DIST_MAX);
  });
  it("el punto mirado no se va del mapa", () => {
    const s = nueva({ x: 2, y: 2 });
    mover(s, 1e5, 1e5, 800, M);
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.x).toBeLessThanOrEqual(M.w);
    expect(s.y).toBeGreaterThanOrEqual(0);
    expect(s.y).toBeLessThanOrEqual(M.h);
    moverCasillas(s, -1e5, -1e5, M);
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.y).toBeLessThanOrEqual(M.h);
    expect(limitar(nueva({ x: NaN, giro: NaN, inclina: NaN, dist: NaN }), M).dist).toBe(POR_DEFECTO.dist);
  });
  it("la cámara nunca queda dentro de la roca del corte: siempre a más de 2 casillas sobre el nivel", () => {
    for (const inc of [INCLINA_MIN, 40, 60, INCLINA_MAX])
      for (const z of [0, 3, 9]) {
        const s = nueva({ inclina: inc, dist: DIST_MIN, z });
        expect(posicion(s).py - -z).toBeGreaterThan(2);
      }
  });
  it("girar da la vuelta sin acumular", () => {
    const s = nueva();
    for (let k = 0; k < 100; k++) girar(s, 1);
    expect(s.giro).toBeGreaterThan(-Math.PI);
    expect(s.giro).toBeLessThanOrEqual(Math.PI);
  });
});

describe("cámara 3D: ángulo", () => {
  it("con giro 0 se mira al norte, como el 2D (lo de arriba del mapa queda arriba de la pantalla)", () => {
    const s = nueva();
    const p = enPantalla(s, 64, 50);
    expect(p.arriba).toBeGreaterThan(0);
    expect(Math.abs(p.der)).toBeLessThan(1e-9);
  });
  it("girar positivo mueve el mapa en el sentido del reloj (el norte va hacia la derecha)", () => {
    const s = nueva();
    girar(s, 0.3);
    expect(enPantalla(s, 64, 50).der).toBeGreaterThan(0);
  });
  it("±90° deja la vista recta y vuelve", () => {
    const s = nueva({ giro: 0.3 });
    girar90(s, 1);
    expect(s.giro).toBeCloseTo(Math.PI / 2);
    girar90(s, -1);
    expect(s.giro).toBeCloseTo(0);
    girar90(s, -1);
    expect(s.giro).toBeCloseTo(-Math.PI / 2);
  });
  it("restaurar vuelve al ángulo por defecto sin mover el centro", () => {
    const s = nueva({ x: 10, y: 20, z: 3, giro: 2, inclina: 30, dist: 90 });
    restaurar(s);
    expect(s).toEqual({ x: 10, y: 20, z: 3, ...POR_DEFECTO });
  });
  it("arrastrar mueve el suelo con el dedo y no cambia el ángulo", () => {
    const s = nueva();
    mover(s, 100, 0, 800, M); // a la derecha: se ve lo que estaba a la izquierda
    expect(s.x).toBeLessThan(64);
    expect(s.giro).toBe(POR_DEFECTO.giro);
    expect(s.inclina).toBe(POR_DEFECTO.inclina);
    expect(s.dist).toBe(POR_DEFECTO.dist);
    const t = nueva({ giro: Math.PI / 2 });
    mover(t, 0, 100, 800, M); // hacia abajo: se ve lo que estaba arriba de la pantalla (con giro 90°, el oeste)
    expect(t.x).toBeLessThan(64);
    expect(t.y).toBeCloseTo(64);
  });
});

describe("cámara 3D: recordar", () => {
  it("el ángulo va y vuelve de localStorage, dentro de los límites", () => {
    const a = { giro: 1.2345, inclina: 33.3, dist: 50 };
    expect(anguloDeTexto(anguloATexto(a))).toEqual(a);
    expect(anguloDeTexto('{"g":0,"i":1,"d":9999}')).toEqual({ giro: 0, inclina: INCLINA_MIN, dist: DIST_MAX });
    expect(anguloDeTexto("basura")).toBeNull();
    expect(anguloDeTexto(null)).toBeNull();
  });
  it("por partida, las últimas", () => {
    let t: string | null = null;
    for (let k = 0; k < TOPE_PARTIDAS + 3; k++) t = recordarPartida(t, k, { giro: 0, inclina: 30 + k, dist: 20 });
    expect(anguloDePartida(t, 0)).toBeNull();
    expect(anguloDePartida(t, TOPE_PARTIDAS + 2)!.inclina).toBe(30 + TOPE_PARTIDAS + 2);
    t = recordarPartida(t, 5, { giro: 1, inclina: 70, dist: 40 });
    expect(anguloDePartida(t, 5)).toEqual({ giro: 1, inclina: 70, dist: 40 });
    expect(anguloDePartida("{", 5)).toBeNull();
  });
});

describe("cámara 3D: ir a (pedido)", () => {
  it("llega en una transición corta y suave", () => {
    const v = { x0: 0, y0: 0, x1: 10, y1: 20, t0: 1000 };
    expect(pasoViaje(v, 1000)).toEqual({ x: 0, y: 0, fin: false });
    const m = pasoViaje(v, 1000 + TRANSICION_MS / 2);
    expect(m.x).toBeCloseTo(5);
    expect(pasoViaje(v, 1000 + TRANSICION_MS)).toEqual({ x: 10, y: 20, fin: true });
    expect(TRANSICION_MS).toBeLessThanOrEqual(400);
  });
});

describe("cámara 3D: dos dedos", () => {
  it("arrastrar los dos en vertical inclina", () => {
    const g = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    let r = g.mover({ x: 101, y: 380 }, { x: 201, y: 381 });
    expect(r.modo).toBe("inclinar");
    r = g.mover({ x: 101, y: 360 }, { x: 201, y: 360 });
    expect(r.dy).toBeLessThan(0);
    expect(r.escala).toBe(1);
  });
  it("pellizcar acerca y girar los dedos gira", () => {
    const g = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    const r = g.mover({ x: 80, y: 400 }, { x: 220, y: 400 });
    expect(r.modo).toBe("pellizco");
    expect(r.escala).toBeLessThan(1);
    const h = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    const q = h.mover({ x: 100, y: 380 }, { x: 200, y: 420 }); // en el sentido del reloj, en sentidos opuestos
    expect(q.modo).toBe("pellizco");
    expect(q.giro).toBeGreaterThan(0);
  });
  it("los dedos llegan uno por evento: el primero solo no decide", () => {
    const g = new GestoDosDedos({ x: 100, y: 300 }, { x: 200, y: 300 });
    expect(g.mover({ x: 100, y: 314 }, { x: 200, y: 300 }).modo).toBe("nada");
    expect(g.mover({ x: 100, y: 314 }, { x: 200, y: 314 }).modo).toBe("inclinar");
  });
  it("poco movimiento no decide nada", () => {
    const g = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    expect(g.mover({ x: 103, y: 402 }, { x: 198, y: 401 }).modo).toBe("nada");
  });
  it("arrastrar con dos dedos torcidos unos grados no gira; pasado el umbral gira sin salto (celular, 2026-12-24)", () => {
    const g = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    let giro = 0;
    // 100 px a la derecha con una torcida de ~4,6° (8 px de diferencia en 100): mueve, no gira.
    for (let k = 1; k <= 10; k++) giro += g.mover({ x: 100 + 10 * k, y: 400 - 0.4 * k }, { x: 200 + 10 * k, y: 400 + 0.4 * k }).giro;
    expect(giro).toBe(0);
    // Seguir torciendo hasta ~30° en total: gira lo que pasa del umbral.
    const h = new GestoDosDedos({ x: 100, y: 400 }, { x: 200, y: 400 });
    let t = 0;
    const r = 50, c = { x: 150, y: 400 };
    for (let k = 1; k <= 30; k++) {
      const a = (k * Math.PI) / 180;
      t += h.mover({ x: c.x - r * Math.cos(a), y: c.y - r * Math.sin(a) }, { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) }).giro;
    }
    expect(t).toBeCloseTo((30 * Math.PI) / 180 - GestoDosDedos.UMBRAL_GIRO, 2);
  });
});

describe("calidad: medir sin tocar la cámara", () => {
  it("una medida sin cuadros (pestaña oculta) no decide", () => {
    expect(medidaValida(0, 0, 8000)).toBe(false);
    expect(medidaValida(3, 200, 8000)).toBe(false); // pestaña oculta casi toda la prueba
    expect(medidaValida(24, 7900, 8000)).toBe(true); // equipo lento (3 fps): vale, y es el que hay que bajar
    expect(medidaValida(MIN_CUADROS, 8000, 8000)).toBe(true);
    // Lo que pasaba antes: p95 vacío = Infinity bajaba al 2D.
    expect(decidir("minima", { webgl2: true, p95: Infinity, mb: 10, perdidas: 0 })).toEqual({ modo: "2d" });
  });
  it("ninguna calidad impone el ángulo (la mínima ya no es cenital)", () => {
    for (const q of Object.values(AJUSTES)) expect("cenital" in q).toBe(false);
  });
});
