// npm run test:fallidas [rapidas|lentas]: repite solo las pruebas que fallaban la última vez que corrieron, según el
// registro de pruebas (docs/registro-pruebas/datos/pendientes-<suite>.json, que escribe scripts/registro-pruebas.mjs).
// Sin argumento repite las de las dos suites (primero las rápidas). Lo que pase sale de la lista de pendientes.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.resolve(root, process.env.REGISTRO_DIR ?? "docs/registro-pruebas", "datos");
const want = process.argv[2];
const suites = want ? [want === "lento" ? "lentas" : want] : ["rapidas", "lentas"];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let ran = 0;
let status = 0;
for (const suite of suites) {
  let pend = [];
  try {
    pend = JSON.parse(fs.readFileSync(path.join(dir, `pendientes-${suite}.json`), "utf8"));
  } catch {
    /* sin registro todavía */
  }
  if (!pend.length) {
    console.log(`Nada pendiente en las ${suite === "lentas" ? "lentas" : "rápidas"}.`);
    continue;
  }
  const files = [...new Set(pend.map((p) => p.file))];
  const names = pend.filter((p) => p.name !== "*").map((p) => esc(p.name.split(" > ").join(" ")));
  const whole = pend.some((p) => p.name === "*");
  const args = ["vitest", "run", ...files];
  // -t compara con el nombre completo (archivo, describe y prueba, separados por espacios): se ancla al final.
  if (names.length && !whole) args.push("-t", `(?:${names.join("|")})$`);
  console.log(`Repitiendo ${pend.length} ${suite === "lentas" ? "lentas" : "rápidas"} que fallaban:\n${pend.map((p) => `  · ${p.name} (${p.file})`).join("\n")}\n`);
  const r = spawnSync("npx", args, { cwd: root, stdio: "inherit", env: { ...process.env, ...(suite === "lentas" ? { LENTO: "1" } : {}) } });
  ran++;
  if (r.status) status = r.status;
}
if (!ran) console.log("El registro no tiene pruebas que fallen (ver docs/registro-pruebas/README.md).");
process.exit(status);
