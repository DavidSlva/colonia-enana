/**
 * Vista previa del arte (art.html): escena de ejemplo a zoom de teléfono, casillas, bordes, profundidad,
 * enanos por actividad, íconos, marcas, estaciones, noche, tokens de interfaz con contraste y simulación de daltonismo.
 */
import { Tile } from "../core/map";
import { Activity } from "../core/agents";
import {
  type RGB, type TileAtlas, type IconName, type MarkName, Kind, KIND_COUNT, KIND_NAMES, VARIANTS, UI, CONTRAST_RULES, Season,
  buildAtlas, buildIconAtlas, DwarfCache, terrainPalette, kindOf, tileMask, variantOf, flatColor, ambient, dwarfLook,
  contrast, hex, toHex, gray, simulateCVD, ICON_NAMES, MARK_NAMES, ICON_SIZE, iconSprite, spriteCanvas,
  dwarfSprite, paintTile, toImageData, type AnyCanvas, Hand, HAND_COUNT, HAND_NAMES,
  HUERTO_SIZE, camaSprite, cultivoSprite, malezaSprite, mohoSprite, mosquillaSprite, huertoIconSprite, semilleroSprite,
  HUERTO_ICON_NAMES, type Sprite,
} from "./index";

const app = document.getElementById("app")!;
const DPR = Math.min(3, window.devicePixelRatio || 1);
/** Escala entera de píxeles del arte a píxeles del dispositivo para un tamaño de casilla CSS deseado. */
const intScale = (cssTile: number) => Math.max(1, Math.round((cssTile * DPR) / 12));

function section(title: string, note?: string): HTMLElement {
  const h = document.createElement("h2");
  h.textContent = title;
  app.appendChild(h);
  if (note) {
    const p = document.createElement("p");
    p.textContent = note;
    app.appendChild(p);
  }
  const div = document.createElement("div");
  app.appendChild(div);
  return div;
}

/** Lienzo con tamaño en píxeles de dispositivo y tamaño CSS correspondiente. */
function makeCanvas(devW: number, devH: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = devW;
  c.height = devH;
  c.style.width = `${devW / DPR}px`;
  c.style.height = `${devH / DPR}px`;
  return c;
}

function blitScaled(src: AnyCanvas, k: number, label?: string): HTMLElement {
  const c = makeCanvas(src.width * k, src.height * k);
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  const cell = document.createElement("div");
  cell.className = "cell";
  cell.appendChild(c);
  if (label) cell.append(label);
  return cell;
}

// ------------------------------------------------------------------------------------------------
// Escena de ejemplo

const LAYOUT = [
  "ssssssss########",
  "ssss..ss###oo###",
  "ss......##o..f##",
  "s....X.......ff#",
  "s.FFF.........f#",
  "s.FFF....##...##",
  "ss......###o..##",
  "#~~~....##oo..##",
  "#~~~~.........##",
  "##~~~...#.....##",
  "###.....##...###",
  "###...######.###",
  "####.########ff#",
  "################",
];
const CH: Record<string, Tile> = { "#": Tile.Rock, s: Tile.Soil, o: Tile.Ore, f: Tile.Fungus, "~": Tile.Water, ".": Tile.Open, F: Tile.Farm, X: Tile.Stair };
const SW = LAYOUT[0].length, SH = LAYOUT.length;
// Superficie: el mismo lugar con césped y algunas rocas sueltas.
const SURFACE_LAYOUT = LAYOUT.map((r, y) => [...r].map((ch, x) => (/[#so]/.test(ch) ? ((x * 7 + y * 13) % 9 === 0 ? "#" : ".") : ch === "f" ? "." : ch)).join(""));

interface Who { x: number; y: number; seed: number; act: number; drafted?: boolean; flip?: boolean; icon?: IconName; selected?: boolean }
const PEOPLE: Who[] = [
  { x: 4, y: 3, seed: 11, act: Activity.Idle, icon: "moodGood" },
  { x: 7, y: 2, seed: 23, act: Activity.Walking },
  { x: 11, y: 2, seed: 37, act: Activity.Working, flip: true },
  { x: 6, y: 4, seed: 41, act: Activity.Eating, icon: "moodOk" },
  { x: 6, y: 9, seed: 53, act: Activity.Sleeping, icon: "sleep" },
  { x: 12, y: 4, seed: 67, act: Activity.Idle, drafted: true, selected: true },
  { x: 11, y: 8, seed: 71, act: Activity.Walking, icon: "moodLow" },
  { x: 5, y: 10, seed: 83, act: Activity.Idle, icon: "alert" },
  { x: 12, y: 10, seed: 97, act: Activity.Dead },
];
const MARKS: { x: number; y: number; m: MarkName }[] = [
  { x: 8, y: 9, m: "dig" }, { x: 8, y: 10, m: "dig" }, { x: 9, y: 10, m: "dig" }, { x: 9, y: 5, m: "dig" }, { x: 10, y: 5, m: "dig" },
  { x: 4, y: 11, m: "stair" },
];

const dwarves = new DwarfCache();
const icons = buildIconAtlas();

interface SceneOpts {
  z: number;
  surface?: boolean;
  season?: Season;
  dayFrac?: number;
  frame?: number;
  post?: (c: RGB) => RGB;
  far?: boolean;
}

function renderScene(c: HTMLCanvasElement, k: number, o: SceneOpts): void {
  const layout = o.surface ? SURFACE_LAYOUT : LAYOUT;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  const atlas: TileAtlas = buildAtlas(12, terrainPalette({ z: o.surface ? 0 : o.z, maxZ: 9, season: o.season }));
  const z = o.surface ? 0 : o.z;
  const tileAt = (x: number, y: number) => (x < 0 || y < 0 || x >= SW || y >= SH ? -1 : CH[layout[y][x]]);
  const T = 12 * k;
  const frame = o.frame ?? 0;
  if (o.far) {
    // Zoom lejano: color plano por casilla y enanos como puntos del color de su sombrero.
    for (let y = 0; y < SH; y++)
      for (let x = 0; x < SW; x++) {
        g.fillStyle = toHex(flatColor(atlas.palette, kindOf(tileAt(x, y), z)));
        g.fillRect(x * k * 3, y * k * 3, k * 3, k * 3);
      }
    for (const p of PEOPLE) {
      g.fillStyle = "#15100c";
      g.fillRect(p.x * k * 3 - k, p.y * k * 3 - k, k * 5, k * 5);
      g.fillStyle = toHex(p.act === Activity.Dead ? [120, 120, 120] : dwarfLook(p.seed).hat);
      g.fillRect(p.x * k * 3, p.y * k * 3, k * 3, k * 3);
    }
    return;
  }
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const kind = kindOf(tileAt(x, y), z);
      const v = kind === Kind.Water ? frame % VARIANTS : variantOf(x, y, z);
      const r = atlas.rect(kind, tileMask(tileAt, x, y, z), v);
      g.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, x * T, y * T, T, T);
    }
  if (!o.surface) {
    for (const m of MARKS) {
      const r = atlas.mark(m.m);
      g.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, m.x * T, m.y * T, T, T);
    }
    // Flechas de escalera conectada.
    const st = icons.rect("down");
    g.drawImage(icons.canvas, st.x, st.y, st.w, st.h, 5 * T + 6 * k, 3 * T + 4 * k, 7 * k, 7 * k);
  }
  // Luz del día (solo superficie): multiplicar; los enanos se dibujan después con medio tinte para seguir legibles.
  const amb = o.surface && o.dayFrac !== undefined ? ambient(o.dayFrac) : null;
  if (amb && amb.k > 0) {
    g.globalCompositeOperation = "multiply";
    g.fillStyle = toHex(amb.color);
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "source-over";
  }
  for (const p of PEOPLE) {
    if (o.surface && p.act === Activity.Dead) continue;
    const sheet = dwarves.get(p.seed);
    const r = sheet.rect(p.act, frame, p.drafted);
    const px = p.x * T, py = p.y * T;
    if (p.selected) {
      g.strokeStyle = UI.select;
      g.lineWidth = Math.max(2, k);
      g.beginPath();
      g.ellipse(px + T / 2, py + T - 1.5 * k, T * 0.48, T * 0.2, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // Sombra de contacto: separa al enano del suelo incluso en escala de grises.
    g.fillStyle = "rgba(0,0,0,.45)";
    g.beginPath();
    g.ellipse(px + T / 2, py + T - 1.5 * k, T * 0.36, T * 0.12, 0, 0, Math.PI * 2);
    g.fill();
    if (p.flip) {
      g.save();
      g.translate(px + T, py);
      g.scale(-1, 1);
      g.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, 0, 0, T, T);
      g.restore();
    } else g.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, px, py, T, T);
    if (p.icon) {
      const ir = icons.rect(p.icon);
      g.drawImage(icons.canvas, ir.x, ir.y, ir.w, ir.h, px + 1.5 * k, py - 8 * k, ICON_SIZE * k, ICON_SIZE * k);
    }
  }
  if (amb && amb.k > 0) {
    g.globalCompositeOperation = "multiply";
    g.globalAlpha = 0.35;
    g.fillStyle = toHex(amb.color);
    g.fillRect(0, 0, c.width, c.height);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
  if (o.post) {
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const [r, gg, b] = o.post([d[i], d[i + 1], d[i + 2]]);
      d[i] = r; d[i + 1] = gg; d[i + 2] = b;
    }
    g.putImageData(img, 0, 0);
  }
}

function sceneCanvas(k: number, o: SceneOpts): HTMLCanvasElement {
  const c = makeCanvas(SW * 12 * k, SH * 12 * k);
  renderScene(c, k, o);
  return c;
}

{
  const k = intScale(24);
  const el = section(
    "Escena a zoom de teléfono",
    `Casilla de ${((12 * k) / DPR).toFixed(1)} px CSS (escala entera ×${k}). Paredes con labio y cara frontal, sombra sobre el suelo, roca interior apagada, mineral y hongos con silueta propia. Enanos: pose = actividad; sombrero = identidad; casco y escudo = reclutado.`,
  );
  const tabs = document.createElement("div");
  tabs.className = "tabs";
  el.appendChild(tabs);
  const holder = document.createElement("div");
  el.appendChild(holder);
  let mode = "cueva";
  let frame = 0;
  const modes: Record<string, (f: number) => SceneOpts> = {
    cueva: (f) => ({ z: 2, frame: f }),
    honda: (f) => ({ z: 8, frame: f }),
    superficie: (f) => ({ z: 0, surface: true, season: Season.Summer, frame: f }),
    noche: (f) => ({ z: 0, surface: true, season: Season.Autumn, dayFrac: 0.05, frame: f }),
    lejos: () => ({ z: 2, far: true }),
  };
  const cv = makeCanvas(SW * 12 * k, SH * 12 * k);
  holder.appendChild(cv);
  const draw = () => {
    const g = cv.getContext("2d")!;
    g.clearRect(0, 0, cv.width, cv.height);
    renderScene(cv, k, modes[mode](frame));
  };
  for (const m of Object.keys(modes)) {
    const b = document.createElement("button");
    b.textContent = m;
    if (m === mode) b.className = "on";
    b.onclick = () => {
      mode = m;
      for (const x of Array.from(tabs.children)) x.className = x === b ? "on" : "";
      draw();
    };
    tabs.appendChild(b);
  }
  draw();
  if (!new URLSearchParams(location.search).has("still"))
    setInterval(() => {
      frame = (frame + 1) % 4;
      draw();
    }, 300);
}

// ------------------------------------------------------------------------------------------------
// Casillas sueltas

{
  const el = section("Casillas y variantes", "Cada tipo con sus 4 variantes, a 1× (tamaño real del arte) y a ×4. El huerto usa la variante como etapa de crecimiento; el agua, como cuadro de animación.");
  const pal = terrainPalette({ z: 2, maxZ: 9 });
  for (let kind = 1; kind < KIND_COUNT; kind++) {
    const row = document.createElement("div");
    row.className = "row";
    row.style.marginBottom = "6px";
    const lab = document.createElement("div");
    lab.style.cssText = "width:64px;font-size:13px";
    lab.textContent = KIND_NAMES[kind];
    row.appendChild(lab);
    const isWall = kind >= Kind.Rock && kind <= Kind.Fungus;
    for (let v = 0; v < VARIANTS; v++) {
      const sp = paintTile(kind as Kind, isWall ? 15 : 0, v, 12, kind === Kind.Grass ? terrainPalette({ z: 0 }) : pal);
      row.appendChild(blitScaled(spriteCanvas(sp), intScale(36)));
    }
    const one = paintTile(kind as Kind, isWall ? 15 : 0, 0, 12, kind === Kind.Grass ? terrainPalette({ z: 0 }) : pal);
    row.appendChild(blitScaled(spriteCanvas(one), 1, "1×"));
    el.appendChild(row);
  }
}

// ------------------------------------------------------------------------------------------------
// Bordes

{
  const el = section("Bordes automáticos (máscara de 4 bits)", "Fila 1: roca según qué lados dan al aire (N=1, E=2, S=4, O=8). Fila 2: suelo según qué lados tienen pared (sombra). Fila 3: agua y su orilla.");
  const pal = terrainPalette({ z: 2, maxZ: 9 });
  for (const kind of [Kind.Rock, Kind.Floor, Kind.Water]) {
    const row = document.createElement("div");
    row.className = "row";
    row.style.marginBottom = "6px";
    for (let m = 0; m < 16; m++) row.appendChild(blitScaled(spriteCanvas(paintTile(kind, m, 1, 12, pal)), intScale(20), String(m)));
    el.appendChild(row);
  }
}

// ------------------------------------------------------------------------------------------------
// Profundidad

{
  const el = section("Profundidad", "La misma roca, mineral, hongos y suelo del nivel 0 (superficie) al 9. Abajo es más frío y oscuro; lo valioso pierde la mitad del tinte para seguir brillando.");
  const row = document.createElement("div");
  row.className = "row";
  for (let z = 0; z <= 9; z++) {
    const pal = terrainPalette({ z, maxZ: 9 });
    const strip = document.createElement("canvas");
    strip.width = 12;
    strip.height = 48;
    const g = strip.getContext("2d")!;
    [Kind.Rock, Kind.Ore, Kind.Fungus, z === 0 ? Kind.Grass : Kind.Floor].forEach((kind, i) => {
      const sp = paintTile(kind, kind === Kind.Floor || kind === Kind.Grass ? 0 : 15, 1, 12, pal);
      g.putImageData(toImageData(sp), 0, i * 12);
    });
    row.appendChild(blitScaled(strip, intScale(22), `z${z}`));
  }
  el.appendChild(row);
}

// ------------------------------------------------------------------------------------------------
// Enanos

{
  const el = section("Enanos", "Ocho personas (semillas): quieto, camina, pica, come (dos cuadros cada uno), duerme, muerto y reclutado. Cada uno se reconoce por sombrero (color y forma) y barba; la actividad, por la pose.");
  const k = intScale(29);
  const seeds = [11, 23, 37, 41, 53, 67, 71, 83];
  const cols: [number, number, boolean][] = [
    [Activity.Idle, 0, false], [Activity.Walking, 0, false], [Activity.Walking, 1, false], [Activity.Working, 0, false], [Activity.Working, 1, false],
    [Activity.Eating, 0, false], [Activity.Eating, 1, false], [Activity.Sleeping, 0, false], [Activity.Dead, 0, false], [Activity.Idle, 0, true],
  ];
  const sheet = document.createElement("canvas");
  sheet.width = cols.length * 13 + 1;
  sheet.height = seeds.length * 13 + 1;
  const g = sheet.getContext("2d")!;
  g.fillStyle = "#332a22";
  g.fillRect(0, 0, sheet.width, sheet.height);
  seeds.forEach((s, j) => cols.forEach(([a, f, d], i) => g.drawImage(spriteCanvas(dwarfSprite(s, a, f, { drafted: d })), 1 + i * 13, 1 + j * 13)));
  el.appendChild(blitScaled(sheet, k, "quieto · camina ×2 · pica ×2 · come ×2 · duerme · muerto · reclutado"));
}

{
  // F3-VIDA-02: etapas de la vida. Por fila: niño, adulto y anciano de la misma persona; a la derecha, en gris.
  const el = section("Etapas de la vida", "Niño: 7 px de alto en vez de 11, cabeza grande, sin barba y con gorrito de su color. Anciano: pelo y barba canosos. Debe leerse también en gris.");
  const k = intScale(29);
  const seeds = [11, 23, 37, 41];
  const acts = [Activity.Idle, Activity.Walking, Activity.Working];
  const sheet = document.createElement("canvas");
  sheet.width = (acts.length * 3 * 2) * 13 + 1;
  sheet.height = seeds.length * 13 + 1;
  const g = sheet.getContext("2d")!;
  g.fillStyle = "#332a22";
  g.fillRect(0, 0, sheet.width, sheet.height);
  const half = acts.length * 3;
  seeds.forEach((s, j) =>
    [0, 1, 2].forEach((stage, si) =>
      acts.forEach((a, ai) => {
        const i = si * acts.length + ai;
        const sp = dwarfSprite(s, a, 0, { stage });
        g.drawImage(spriteCanvas(sp), 1 + i * 13, 1 + j * 13);
        sp.map((c) => { const v = Math.round(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]); return [v, v, v]; });
        g.drawImage(spriteCanvas(sp), 1 + (half + i) * 13, 1 + j * 13);
      }),
    ),
  );
  el.appendChild(blitScaled(sheet, k, "niño · adulto · anciano (quieto, camina, pica) · lo mismo en gris"));
}

{
  // Fase 6e (cimiento 19): lo que llevan en la mano según el trabajo y lo que sabe cada persona (src/client/hand.ts).
  const el = section(
    "Lo que llevan en la mano",
    "Una fila por mano: pica ×2, camina ×2, quieto, y a la derecha a la escala del mapa (casilla de 24 px) y en gris. Cargar inclina el cuerpo y lleva el bulto a la espalda.",
  );
  el.id = "manos";
  const k = intScale(29);
  const seed = 23;
  const cols: [number, number][] = [[Activity.Working, 0], [Activity.Working, 1], [Activity.Walking, 0], [Activity.Walking, 1], [Activity.Idle, 0]];
  for (let h = 1; h < HAND_COUNT; h++) {
    const sheet = document.createElement("canvas");
    sheet.width = (cols.length * 2) * 13 + 1;
    sheet.height = 14;
    const g = sheet.getContext("2d")!;
    g.fillStyle = "#332a22";
    g.fillRect(0, 0, sheet.width, sheet.height);
    cols.forEach(([a, f], i) => {
      const sp = dwarfSprite(seed, a, f, { hand: h as Hand });
      g.drawImage(spriteCanvas(sp), 1 + i * 13, 1);
      sp.map((c) => { const v = Math.round(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]); return [v, v, v]; });
      g.drawImage(spriteCanvas(sp), 1 + (cols.length + i) * 13, 1);
    });
    const name = document.createElement("p");
    name.textContent = `${h} · ${HAND_NAMES[h]}`;
    el.appendChild(name);
    const row = document.createElement("div");
    row.className = "row";
    row.appendChild(blitScaled(sheet, k));
    row.appendChild(blitScaled(sheet, intScale(24)));
    el.appendChild(row);
  }
  // REV6A-08: los pares que se confunden, lado a lado, en gris y a la escala del mapa (casilla de 24 px): quieto y
  // picando. Cada uno debe distinguirse por la forma, sin leer.
  const pares: [string, Hand[]][] = [
    ["picos: lasca · pulido", [Hand.PickStone, Hand.PickPolished]],
    ["lanzas: lasca · endurecida · palo", [Hand.Spear, Hand.SpearHard, Hand.SpearWood]],
    ["arpones: hueso · con cuerda", [Hand.Harpoon, Hand.HarpoonCord]],
  ];
  const t = document.createElement("p");
  t.textContent = "En gris a 24 px, por pares (quieto · pica · camina):";
  el.appendChild(t);
  for (const [label, hs] of pares) {
    const sheet = document.createElement("canvas");
    sheet.width = hs.length * 3 * 13 + (hs.length - 1) * 6 + 1;
    sheet.height = 14;
    const g = sheet.getContext("2d")!;
    g.fillStyle = "#555";
    g.fillRect(0, 0, sheet.width, sheet.height);
    hs.forEach((h, j) => {
      ([[Activity.Idle, 0], [Activity.Working, 0], [Activity.Walking, 0]] as [number, number][]).forEach(([a, f], i) => {
        const sp = dwarfSprite(seed, a, f, { hand: h });
        sp.map((c) => { const v = Math.round(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]); return [v, v, v]; });
        g.drawImage(spriteCanvas(sp), 1 + (j * 3 + i) * 13 + j * 6, 1);
      });
    });
    const name = document.createElement("p");
    name.textContent = label;
    el.appendChild(name);
    const row = document.createElement("div");
    row.className = "row manos-gris";
    row.appendChild(blitScaled(sheet, intScale(24)));
    el.appendChild(row);
  }
}

// ------------------------------------------------------------------------------------------------
// Íconos y marcas

{
  const el = section("Íconos y marcas", "Cada estado tiene forma propia. Ánimo: cara + color (no solo color). Marcas: patrón + esquinas.");
  const row = document.createElement("div");
  row.className = "row";
  for (const n of ICON_NAMES) row.appendChild(blitScaled(spriteCanvas(iconSprite(n)), intScale(27), n));
  el.appendChild(row);
  const row2 = document.createElement("div");
  row2.className = "row";
  row2.style.marginTop = "8px";
  const atlas = buildAtlas(12, terrainPalette({ z: 2, maxZ: 9 }));
  for (const m of MARK_NAMES) {
    const c = document.createElement("canvas");
    c.width = 12;
    c.height = 12;
    const g = c.getContext("2d")!;
    const fr = atlas.rect(Kind.Floor, 0, 1), mr = atlas.mark(m);
    g.drawImage(atlas.canvas, fr.x, fr.y, 12, 12, 0, 0, 12, 12);
    g.drawImage(atlas.canvas, mr.x, mr.y, 12, 12, 0, 0, 12, 12);
    row2.appendChild(blitScaled(c, intScale(36), m));
  }
  el.appendChild(row2);
}

// ------------------------------------------------------------------------------------------------
// Huertos vivos (fase 6f)

/** Un bancal armado por capas (cama, cultivo, maleza, pestes), como lo dibuja render.ts. */
function bancalCanvas(layers: Sprite[]): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = HUERTO_SIZE;
  c.height = HUERTO_SIZE;
  const g = c.getContext("2d")!;
  for (const l of layers) g.drawImage(spriteCanvas(l), 0, 0);
  return c;
}

{
  const el = section(
    "Huertos vivos (fase 6f)",
    "Fila 1: cama fresca, gastada y sin cama. Fila 2: las cinco etapas del bollo y de la barba, la oreja y la luz fría maduras. Fila 3: maleza (poca y mucha), moho (señal y brote), mosquilla (señal en dos cuadros y brote). Fila 4: íconos de lo que falta y semillero vacío, a medias y lleno.",
  );
  const k = intScale(36);
  const rows: [string, HTMLCanvasElement | AnyCanvas][][] = [
    [0, 1, 2].map((b) => [["cama fresca", "gastada", "sin cama"][b], bancalCanvas([camaSprite(b, 0)])]),
    [
      ...[1, 2, 3, 4, 5].map((st): [string, HTMLCanvasElement] => [`bollo ${st}`, bancalCanvas([camaSprite(0, st), cultivoSprite(0, st, st)])]),
      ...[1, 2, 3].map((cr): [string, HTMLCanvasElement] => [["barba", "oreja", "luz fría"][cr - 1], bancalCanvas([camaSprite(0, cr), cultivoSprite(cr, 4, cr)])]),
    ],
    [
      ["maleza", bancalCanvas([camaSprite(0, 1), cultivoSprite(0, 3, 1), malezaSprite(1)])],
      ["mucha maleza", bancalCanvas([camaSprite(0, 2), cultivoSprite(0, 3, 2), malezaSprite(2)])],
      ["moho señal", bancalCanvas([camaSprite(1, 1), cultivoSprite(0, 3, 1), mohoSprite(false)])],
      ["moho brote", bancalCanvas([camaSprite(1, 2), cultivoSprite(0, 3, 2), mohoSprite(true)])],
      ["mosquilla 1", bancalCanvas([camaSprite(0, 3), cultivoSprite(0, 3, 3), mosquillaSprite(false, 0)])],
      ["mosquilla 2", bancalCanvas([camaSprite(0, 3), cultivoSprite(0, 3, 3), mosquillaSprite(false, 1)])],
      ["mosquilla brote", bancalCanvas([camaSprite(0, 4), cultivoSprite(0, 3, 4), mosquillaSprite(true, 0)])],
    ],
    [
      ...HUERTO_ICON_NAMES.map((n): [string, AnyCanvas] => [n, spriteCanvas(huertoIconSprite(n))]),
      ...[0, 1, 2].map((f): [string, AnyCanvas] => [["semillero vacío", "a medias", "lleno"][f], spriteCanvas(semilleroSprite(f))]),
    ],
  ];
  rows.forEach((r, n) => {
    const row = document.createElement("div");
    row.className = "row";
    if (n > 0) row.style.marginTop = "8px";
    for (const [label, cv] of r) row.appendChild(blitScaled(cv, n === 3 ? intScale(27) : k, label));
    el.appendChild(row);
  });
}

// ------------------------------------------------------------------------------------------------
// Estaciones y luz

{
  const el = section("Estaciones y luz del día (solo superficie)", "Bajo tierra no hay ciclo de día ni estaciones: la cueva es estable. Arriba cambia el césped y un tinte multiplicativo marca la hora.");
  const row = document.createElement("div");
  row.className = "row";
  const names = ["primavera", "verano", "otoño", "invierno"];
  for (let s = 0; s < 4; s++) {
    const c = document.createElement("canvas");
    c.width = 36;
    c.height = 24;
    const g = c.getContext("2d")!;
    const pal = terrainPalette({ z: 0, season: s as Season });
    for (let i = 0; i < 6; i++) {
      const sp = paintTile(Kind.Grass, 0, i % 4, 12, pal);
      g.putImageData(toImageData(sp), (i % 3) * 12, Math.floor(i / 3) * 12);
    }
    row.appendChild(blitScaled(c, intScale(24), names[s]));
  }
  el.appendChild(row);
  const row2 = document.createElement("div");
  row2.className = "row";
  row2.style.marginTop = "8px";
  for (const [t, label] of [[0.05, "noche"], [0.27, "alba"], [0.5, "día"], [0.78, "ocaso"]] as [number, string][]) {
    const a = ambient(t);
    const sw = document.createElement("div");
    sw.className = "cell";
    const box = document.createElement("div");
    box.style.cssText = `width:72px;height:28px;border-radius:6px;background:${toHex(a.color)};border:1px solid #4a3d30`;
    sw.append(box, label);
    row2.appendChild(sw);
  }
  el.appendChild(row2);
}

// ------------------------------------------------------------------------------------------------
// Tokens y contraste

{
  const el = section("Tokens de interfaz y contraste", "Texto ≥ 4,5:1; íconos, marcas y estados ≥ 3:1 (WCAG 2.1, criterios 1.4.3 y 1.4.11).");
  const grid = document.createElement("div");
  grid.className = "sw";
  for (const r of CONTRAST_RULES) {
    const ratio = contrast(hex(UI[r.fg]), hex(UI[r.bg]));
    const a = document.createElement("div");
    a.innerHTML = `<span class="chip" style="background:${UI[r.fg]}"></span><span style="background:${UI[r.bg]};color:${UI[r.fg]};padding:2px 6px;border-radius:4px">${r.fg}</span> sobre ${r.bg} · ${r.use}`;
    const b = document.createElement("div");
    b.className = ratio >= r.min ? "ok" : "bad";
    b.textContent = `${ratio.toFixed(1)}:1 ${ratio >= r.min ? "✓" : "✗"} (mín ${r.min})`;
    grid.append(a, b);
  }
  el.appendChild(grid);
}

// ------------------------------------------------------------------------------------------------
// Daltonismo y escala de grises

{
  const el = section("Prueba de daltonismo y de valor", "La escena en gris (¿se lee solo por luz y forma?) y simulando deuteranopía, protanopía y tritanopía.");
  const row = document.createElement("div");
  row.className = "row";
  const k = intScale(12);
  const variants: [string, (c: RGB) => RGB][] = [
    ["gris", gray], ["deuteran", (c) => simulateCVD(c, "deutan")], ["protan", (c) => simulateCVD(c, "protan")], ["tritan", (c) => simulateCVD(c, "tritan")],
  ];
  for (const [name, f] of variants) {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.append(sceneCanvas(k, { z: 2, post: f }), name);
    row.appendChild(cell);
  }
  el.appendChild(row);
}

(window as unknown as { artReady: boolean }).artReady = true;
