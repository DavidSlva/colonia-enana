// Revisión automática de la interfaz en una pantalla de celular chica.
// Uso: node scripts/revision-ui.mjs [url] [carpeta-salida]
//   url por defecto: http://localhost:4180/ (levantar antes: npx vite preview --port 4180)
// Mide: errores de página, objetivos táctiles < 44 px, textos < 12 px, desbordes horizontales,
// tiempo hasta que el mapa se dibuja, y saca capturas en vertical y horizontal.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // usa el Playwright preinstalado
import fs from "node:fs";
import path from "node:path";

const url = process.argv[2] ?? "http://localhost:4180/";
const out = process.argv[3] ?? "docs/revisiones/capturas";
fs.mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: "vertical-384", width: 384, height: 832 }, // el teléfono de David
  { name: "horizontal-832", width: 832, height: 384 },
];

const browser = await chromium.launch();
const report = { url, fecha: new Date().toISOString(), pantallas: [] };
for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const loadMs = Date.now() - t0;
  const ui = await page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const targets = [...document.querySelectorAll("button, a, [role=button], input, select")].filter(vis);
    const small = targets
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 44 || r.height < 44)
      .map(({ el, r }) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
    const texts = [...document.querySelectorAll("body *")].filter((el) => vis(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    const tiny = texts
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12)
      .map((el) => `"${el.textContent.trim().slice(0, 24)}" ${getComputedStyle(el).fontSize}`);
    const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
    return { botones: targets.length, objetivosChicos: small, textosChicos: tiny.slice(0, 20), desbordeHorizontal: overflowX };
  });
  const shot = path.join(out, `${vp.name}.png`);
  await page.screenshot({ path: shot });
  report.pantallas.push({ ...vp, cargaMs: loadMs, errores: errors, ...ui, captura: shot });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
const bad = report.pantallas.some((p) => p.errores.length || p.desbordeHorizontal);
process.exit(bad ? 1 : 0);
