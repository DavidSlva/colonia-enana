// Registro de pruebas (vitest): cada corrida de `npm test` o `npm run test:lento` deja en docs/registro-pruebas/
// un archivo legible en el celular con qué corrió, cuánto tardó cada prueba, qué falló y por qué, y en qué cambió
// respecto de la corrida anterior del mismo tipo. El índice es docs/registro-pruebas/README.md (GitHub lo muestra
// al abrir la carpeta). Nunca rompe la corrida: si algo falla aquí, avisa en una línea y sigue.
//
// Archivos:
//   README.md                 índice: lo que falla ahora y la tabla de corridas (lo último arriba)
//   corridas/<fecha>_<tipo>.md  detalle de una corrida (se guardan las últimas MAX_RUNS; las parciales, MAX_PARTIAL)
//   datos/ultima-<suite>.json   la última corrida completa de cada suite (rapidas, lentas), prueba por prueba
//   datos/historial.json        resumen de cada corrida guardada (para el índice y las comparaciones por archivo)
//   datos/pendientes-<suite>.json  las pruebas que fallaban la última vez que corrieron (npm run test:fallidas)
//
// Variables: REGISTRO=0 no escribe nada; REGISTRO_DIR cambia la carpeta (las pruebas del propio registro).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";

const MAX_RUNS = 50; // corridas guardadas en total (detalle e índice)
const MAX_PARTIAL = 10; // de ellas, como mucho estas parciales (un archivo suelto, -t, test:fallidas)
const MSG_MAX = 900;
const PISO_LISTA = 50; // en las rápidas, las pruebas de menos de esto no se listan una por una en el detalle // caracteres del mensaje de una falla
const LOG_MAX = 3000; // caracteres de consola guardados por prueba (lentas, o rápidas que fallan)
/** Cambio de tiempo que se informa: al menos 25 % y al menos este piso (ms) según la suite. */
const DELTA_PCT = 0.25;
const DELTA_FLOOR = { rapidas: 150, lentas: 5000 };

const pad = (n, w = 2) => String(n).padStart(w, "0");
const fmtMs = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const m = Math.floor(ms / 60_000);
  return `${m} min ${Math.round((ms % 60_000) / 1000)} s`;
};
const pct = (a, b) => (b > 0 ? `${a >= b ? "+" : "−"}${Math.round((Math.abs(a - b) / b) * 100)} %` : "");
const mdCell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

function git(cmd, cwd) {
  try {
    return execSync(`git ${cmd}`, { cwd, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }).toString().trim();
  } catch {
    return null;
  }
}

/** ¿Es una corrida parcial? (archivos nombrados, -t, --shard, --changed, --related). */
function partialRun(ctx) {
  const argv = process.argv.slice(2);
  const flagsWithValue = new Set(["-t", "--testNamePattern", "--reporter", "--outputFile", "--config", "-c", "--root", "-r", "--dir", "--pool", "--project", "--shard", "--maxWorkers", "--minWorkers", "--poolOptions", "--sequence", "--environment", "--mode", "--retry", "--bail", "--testTimeout"]);
  let files = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "run") continue;
    if (a.startsWith("-")) {
      if (/^--(shard|changed|related)/.test(a) || a === "-t" || a.startsWith("--testNamePattern")) return true;
      if (flagsWithValue.has(a)) i++;
      continue;
    }
    if (/vitest(\.m?js)?$/.test(a)) continue;
    files = true;
  }
  return files || !!ctx?.config?.testNamePattern;
}

function fullName(task) {
  const parts = [];
  for (let t = task; t && !t.filepath && t !== task.file; t = t.suite) parts.unshift(t.name);
  return parts.join(" > ");
}

function collectTests(file, out) {
  const walk = (t) => {
    if (t.type === "test" || t.type === "custom") out.push(t);
    else if (t.tasks) for (const c of t.tasks) walk(c);
  };
  for (const c of file.tasks ?? []) walk(c);
}

function errorText(err) {
  if (!err) return "";
  let m = String(err.message ?? err).trim();
  if (err.diff && m.length < MSG_MAX - 100) m += `\n${String(err.diff).split("\n").slice(0, 12).join("\n")}`;
  // Dónde: la primera línea de la pila que apunta a un archivo del proyecto.
  const where = String(err.stack ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => /\/src\/.*\.ts:\d+/.test(l));
  if (where) m += `\n(${where.replace(/^at\s+/, "").replace(/.*\/(src\/)/, "$1").replace(/\)$/, "")})`;
  m = m.replace(/\x1b\[[0-9;]*m/g, "");
  return m.length > MSG_MAX ? `${m.slice(0, MSG_MAX)}…` : m;
}

function readJson(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(p, v) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 0) + "\n");
}

export default class RegistroPruebas {
  onInit(ctx) {
    this.ctx = ctx;
    this.start = Date.now();
    this.logs = new Map();
  }

  onUserConsoleLog(log) {
    if (!log.taskId) return;
    const prev = this.logs.get(log.taskId) ?? "";
    if (prev.length < LOG_MAX) this.logs.set(log.taskId, prev + log.content);
  }

  onFinished(files = [], errors = []) {
    try {
      if (process.env.REGISTRO === "0" || this.ctx?.config?.watch) return;
      const out = this.write(files, errors);
      if (out) process.stdout.write(`\n📒 Registro de pruebas: ${out}\n`);
    } catch (err) {
      process.stdout.write(`\n📒 Registro de pruebas: no se pudo escribir (${err?.message ?? err}). La corrida no cambia.\n`);
    }
  }

  write(files, errors) {
    const root = this.ctx?.config?.root ?? process.cwd();
    const dir = path.resolve(root, process.env.REGISTRO_DIR ?? "docs/registro-pruebas");
    const suite = process.env.LENTO ? "lentas" : "rapidas";
    const partial = partialRun(this.ctx);
    const now = new Date();
    const id = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}_${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}_${suite}${partial ? "-parcial" : ""}`;
    const wall = Date.now() - this.start;

    // --- Lo que corrió ---
    const fileRows = [];
    const tests = [];
    for (const f of files) {
      const rel = path.relative(root, f.filepath ?? f.name ?? "").split(path.sep).join("/");
      const list = [];
      collectTests(f, list);
      const fileErr = f.result?.errors?.length ? errorText(f.result.errors[0]) : "";
      let pass = 0, fail = 0, skip = 0;
      for (const t of list) {
        const st = t.result?.state ?? (t.mode === "skip" || t.mode === "todo" ? "skip" : "skip");
        const state = st === "pass" ? "pass" : st === "fail" ? "fail" : "skip";
        if (state === "pass") pass++;
        else if (state === "fail") fail++;
        else skip++;
        const log = this.logs.get(t.id) ?? "";
        tests.push({
          file: rel,
          name: fullName(t),
          state,
          ms: Math.round(t.result?.duration ?? 0),
          error: state === "fail" ? errorText(t.result?.errors?.[0]) : undefined,
          log: log && (suite === "lentas" || state === "fail") ? (log.length > LOG_MAX ? `${log.slice(0, LOG_MAX)}…` : log).trimEnd() : undefined,
        });
      }
      fileRows.push({
        file: rel,
        ms: Math.round(f.result?.duration ?? 0),
        collectMs: Math.round(f.collectDuration ?? 0),
        pass, fail, skip,
        error: fileErr || undefined,
      });
    }
    const total = {
      files: fileRows.length,
      pass: tests.filter((t) => t.state === "pass").length,
      fail: tests.filter((t) => t.state === "fail").length + fileRows.filter((f) => f.error && f.pass + f.fail + f.skip === 0).length,
      skip: tests.filter((t) => t.state === "skip").length,
      tests: tests.length,
      errors: errors.length,
    };
    if (!files.length && !errors.length) return null;

    const commit = git("rev-parse --short HEAD", root);
    const branch = git("rev-parse --abbrev-ref HEAD", root);
    const dirtyList = git("status --porcelain", root);
    const dirty = dirtyList === null ? null : dirtyList.split("\n").filter((l) => l.trim() && !l.includes("docs/registro-pruebas/")).length;
    const subject = git("log -1 --format=%s", root);
    const cpus = os.cpus();
    const pool = this.ctx?.config?.pool ?? "?";
    const workers = this.ctx?.config?.poolOptions?.[pool]?.[pool === "threads" ? "maxThreads" : "maxForks"] ?? this.ctx?.config?.maxWorkers ?? Math.max(1, (os.availableParallelism?.() ?? cpus.length) - 1);
    const machine = `${cpus.length} núcleos (${(cpus[0]?.model ?? "?").replace(/\s+/g, " ").trim()}), Node ${process.version}, pool ${pool}, ${workers} a la vez`;

    // --- Comparación con la anterior completa de la misma suite ---
    const dataDir = path.join(dir, "datos");
    const lastPath = path.join(dataDir, `ultima-${suite}.json`);
    const prev = readJson(lastPath, null);
    const prevTests = new Map((prev?.tests ?? []).map((t) => [`${t.file} :: ${t.name}`, t]));
    const key = (t) => `${t.file} :: ${t.name}`;
    const floor = DELTA_FLOOR[suite];
    const slower = [], faster = [], newFails = [], fixed = [], added = [];
    for (const t of tests) {
      const p = prevTests.get(key(t));
      if (!p) {
        added.push(t);
        if (t.state === "fail") newFails.push(t);
        continue;
      }
      if (t.state === "fail" && p.state !== "fail") newFails.push(t);
      if (t.state === "pass" && p.state === "fail") fixed.push(t);
      if (t.state === "pass" && p.state === "pass") {
        const d = t.ms - p.ms;
        if (Math.abs(d) >= floor && Math.abs(d) >= p.ms * DELTA_PCT) (d > 0 ? slower : faster).push({ ...t, before: p.ms });
      }
    }
    const ran = new Set(tests.map(key));
    const removed = partial ? [] : (prev?.tests ?? []).filter((t) => !ran.has(key(t)));
    slower.sort((a, b) => b.ms - b.before - (a.ms - a.before));
    faster.sort((a, b) => a.ms - a.before - (b.ms - b.before));

    // --- Pendientes (lo que fallaba la última vez que corrió) ---
    const pendPath = path.join(dataDir, `pendientes-${suite}.json`);
    const pend = new Map(partial ? (readJson(pendPath, []) ?? []).map((t) => [key(t), t]) : []);
    for (const t of tests) {
      if (t.state === "fail") pend.set(key(t), { file: t.file, name: t.name, since: pend.get(key(t))?.since ?? id });
      else if (t.state === "pass") pend.delete(key(t));
    }
    for (const f of fileRows) if (f.error && f.pass + f.fail + f.skip === 0) pend.set(`${f.file} :: *`, { file: f.file, name: "*", since: pend.get(`${f.file} :: *`)?.since ?? id });
    for (const f of fileRows) if (!f.error) pend.delete(`${f.file} :: *`);
    writeJson(pendPath, [...pend.values()]);

    // --- Detalle en Markdown ---
    const L = [];
    const status = total.fail || total.errors ? "❌" : "✅";
    L.push(`# ${status} Pruebas ${suite === "lentas" ? "lentas" : "rápidas"}${partial ? " (parcial)" : ""}: ${id.slice(0, 10)} ${id.slice(11, 13)}:${id.slice(13, 15)} UTC`);
    L.push("");
    L.push(`- **Comando:** \`${(suite === "lentas" ? "LENTO=1 " : "") + "vitest " + process.argv.slice(2).filter((a) => !/vitest(\.m?js)?$/.test(a)).join(" ")}\``);
    L.push(`- **Commit:** ${commit ?? "sin git"}${branch ? ` (${branch})` : ""}${subject ? `: ${subject}` : ""}${dirty ? ` · ${dirty} archivos con cambios sin commit` : ""}`);
    L.push(`- **Máquina:** ${machine}`);
    L.push(`- **Duración total:** ${fmtMs(wall)}${prev ? ` (la anterior completa: ${fmtMs(prev.wall)}, ${pct(wall, prev.wall)})` : ""}`);
    L.push(`- **Resultado:** ${total.pass} pasan, ${total.fail} fallan, ${total.skip} saltadas, en ${total.files} archivos${total.errors ? `; ${total.errors} errores fuera de las pruebas` : ""}`);
    L.push("");
    if (total.fail || errors.length) {
      L.push("## Fallas");
      L.push("");
      for (const t of tests.filter((x) => x.state === "fail")) {
        L.push(`### ❌ ${t.name}`);
        L.push(`\`${t.file}\` · ${fmtMs(t.ms)}${newFails.includes(t) ? " · **nueva**" : pend.get(key(t))?.since && pend.get(key(t)).since !== id ? ` · falla desde ${pend.get(key(t)).since}` : ""}`);
        L.push("");
        L.push("```");
        L.push(t.error || "(sin mensaje)");
        L.push("```");
        if (t.log) L.push("", "<details><summary>Consola</summary>", "", "```", t.log, "```", "</details>");
        L.push("");
      }
      for (const f of fileRows.filter((x) => x.error)) L.push(`### ❌ El archivo \`${f.file}\` no cargó`, "", "```", f.error, "```", "");
      for (const e of errors) L.push(`### ❌ Error fuera de las pruebas`, "", "```", errorText(e), "```", "");
    }
    L.push("## Comparación con la anterior");
    L.push("");
    if (!prev) L.push("Es la primera corrida completa de esta suite en el registro.", "");
    else {
      L.push(`Contra la completa del ${prev.id.slice(0, 10)} ${prev.id.slice(11, 13)}:${prev.id.slice(13, 15)} UTC (commit ${prev.commit ?? "?"}).`);
      L.push("");
      const listOf = (title, arr, fmt) => {
        if (!arr.length) return;
        L.push(`**${title}** (${arr.length}):`);
        for (const t of arr.slice(0, 15)) L.push(`- ${fmt(t)}`);
        if (arr.length > 15) L.push(`- … y ${arr.length - 15} más`);
        L.push("");
      };
      listOf("Fallas nuevas", newFails, (t) => `${t.name} (\`${t.file}\`)`);
      listOf("Fallas arregladas", fixed, (t) => `${t.name} (\`${t.file}\`)`);
      listOf("Más lentas", slower, (t) => `${t.name}: ${fmtMs(t.before)} → ${fmtMs(t.ms)} (${pct(t.ms, t.before)})`);
      listOf("Más rápidas", faster, (t) => `${t.name}: ${fmtMs(t.before)} → ${fmtMs(t.ms)} (${pct(t.ms, t.before)})`);
      if (!partial) {
        listOf("Pruebas nuevas", added, (t) => `${t.name} (\`${t.file}\`)`);
        listOf("Pruebas que ya no están", removed, (t) => `${t.name} (\`${t.file}\`)`);
      }
      if (!newFails.length && !fixed.length && !slower.length && !faster.length) L.push(`Sin cambios notables (umbral: ±${Math.round(DELTA_PCT * 100)} % y ${fmtMs(floor)}).`, "");
    }
    L.push("## Archivos");
    L.push("");
    L.push("| Archivo | Tiempo | ✅ | ❌ | ⏭ |");
    L.push("|---|---:|---:|---:|---:|");
    const prevFiles = new Map((prev?.files ?? []).map((f) => [f.file, f]));
    for (const f of [...fileRows].sort((a, b) => b.ms - a.ms)) {
      const p = prevFiles.get(f.file);
      L.push(`| \`${f.file.replace(/^src\//, "")}\` | ${fmtMs(f.ms)}${p ? ` (${pct(f.ms, p.ms)})` : ""} | ${f.pass} | ${f.fail || ""} | ${f.skip || ""} |`);
    }
    L.push("");
    L.push(`## Pruebas (${tests.length}, de la más lenta a la más rápida)`);
    L.push("");
    const sorted = [...tests].sort((a, b) => b.ms - a.ms);
    const byFile = suite === "lentas" || tests.length <= 80;
    if (byFile) {
      for (const t of sorted) {
        const p = prevTests.get(key(t));
        L.push(`- ${t.state === "pass" ? "✅" : t.state === "fail" ? "❌" : "⏭"} ${fmtMs(t.ms)}${p && p.ms ? ` (antes ${fmtMs(p.ms)})` : ""} · ${t.name} · \`${t.file.replace(/^src\//, "")}\``);
      }
    } else {
      // Muchas: las 25 más lentas a la vista y el resto por archivo, plegado.
      for (const t of sorted.slice(0, 25)) L.push(`- ${t.state === "pass" ? "✅" : t.state === "fail" ? "❌" : "⏭"} ${fmtMs(t.ms)} · ${t.name} · \`${t.file.replace(/^src\//, "")}\``);
      L.push("");
      for (const f of [...fileRows].sort((a, b) => b.ms - a.ms)) {
        const ts = sorted.filter((t) => t.file === f.file);
        // Para no llenar el repo: las de menos de PISO_LISTA ms (y que pasan) se cuentan; sus tiempos quedan en datos/.
        const shown = ts.filter((t) => t.ms >= PISO_LISTA || t.state !== "pass");
        L.push(`<details><summary>${f.file.replace(/^src\//, "")} (${ts.length}, ${fmtMs(f.ms)})</summary>`, "");
        for (const t of shown) L.push(`- ${t.state === "pass" ? "✅" : t.state === "fail" ? "❌" : "⏭"} ${fmtMs(t.ms)} · ${mdCell(t.name)}`);
        if (shown.length < ts.length) L.push(`- y ${ts.length - shown.length} más de menos de ${PISO_LISTA} ms`);
        L.push("", "</details>");
      }
    }
    if (suite === "lentas") {
      const withLog = sorted.filter((t) => t.log && t.state !== "fail");
      if (withLog.length) {
        L.push("", "## Lo que imprimieron", "");
        for (const t of withLog) L.push(`<details><summary>${mdCell(t.name)}</summary>`, "", "```", t.log, "```", "</details>", "");
      }
    }
    const runsDir = path.join(dir, "corridas");
    fs.mkdirSync(runsDir, { recursive: true });
    const detailPath = path.join(runsDir, `${id}.md`);
    fs.writeFileSync(detailPath, L.join("\n") + "\n");

    // --- Datos para la próxima ---
    const record = {
      id, suite, partial, commit, branch, dirty, wall, total, machine,
      files: fileRows.map(({ error, ...f }) => f),
      vs: prev ? { id: prev.id, wall: prev.wall, newFails: newFails.length, fixed: fixed.length, slower: slower.length, faster: faster.length } : null,
    };
    if (!partial) writeJson(lastPath, { id, commit, wall, files: record.files, tests: tests.map(({ log, error, ...t }) => (t.state === "fail" ? { ...t, error } : t)) });
    const histPath = path.join(dataDir, "historial.json");
    let hist = readJson(histPath, []);
    if (!Array.isArray(hist)) hist = [];
    hist.unshift(record);
    // Poda: como mucho MAX_PARTIAL parciales y MAX_RUNS en total; se borra el detalle de lo que sale.
    let partials = 0;
    const keep = [];
    for (const h of hist) {
      if (h.partial && ++partials > MAX_PARTIAL) continue;
      if (keep.length >= MAX_RUNS) continue;
      keep.push(h);
    }
    const keepIds = new Set(keep.map((h) => h.id));
    for (const f of fs.readdirSync(runsDir)) if (f.endsWith(".md") && !keepIds.has(f.slice(0, -3))) fs.rmSync(path.join(runsDir, f), { force: true });
    writeJson(histPath, keep.map((h) => ({ ...h, files: h.id === id ? h.files : undefined })));

    // --- Índice ---
    const I = [];
    I.push("# Registro de pruebas");
    I.push("");
    I.push("Cada corrida de `npm test` (rápidas) y `npm run test:lento` (lentas) se anota aquí sola. Lo último va arriba; toca la fecha para ver el detalle: cada prueba con su tiempo, por qué falló y qué cambió contra la anterior. `npm run test:fallidas` repite solo lo que falla. Ver CLAUDE.md, sección Desarrollo.");
    I.push("");
    const allPend = ["rapidas", "lentas"].flatMap((s) => (readJson(path.join(dataDir, `pendientes-${s}.json`), []) ?? []).map((p) => ({ ...p, suite: s })));
    if (allPend.length) {
      I.push(`## Fallan ahora (${allPend.length})`);
      I.push("");
      for (const p of allPend.slice(0, 20)) I.push(`- ${p.suite === "lentas" ? "🐢" : "⚡"} ${p.name === "*" ? "(el archivo no carga)" : p.name} · \`${p.file.replace(/^src\//, "")}\` · desde ${p.since.slice(0, 10)}`);
      if (allPend.length > 20) I.push(`- … y ${allPend.length - 20} más`);
      I.push("");
    } else I.push("**Nada falla ahora.**", "");
    I.push("## Corridas");
    I.push("");
    I.push("| Fecha (UTC) | Tipo | Commit | ✅ / ❌ | Tiempo | vs. anterior |");
    I.push("|---|---|---|---|---:|---|");
    for (const h of keep) {
      const d = `${h.id.slice(5, 10)} ${h.id.slice(11, 13)}:${h.id.slice(13, 15)}`;
      const tipo = `${h.suite === "lentas" ? "🐢 lentas" : "⚡ rápidas"}${h.partial ? " (parcial)" : ""}`;
      const vs = h.vs
        ? [h.vs.newFails ? `${h.vs.newFails} fallas nuevas` : "", h.vs.fixed ? `${h.vs.fixed} arregladas` : "", h.partial ? "" : pct(h.wall, h.vs.wall)].filter(Boolean).join(", ")
        : "primera";
      I.push(`| [${d}](corridas/${h.id}.md) | ${tipo} | ${h.commit ?? "—"}${h.dirty ? "*" : ""} | ${h.total.pass} / ${h.total.fail ? `**${h.total.fail}**` : 0} | ${fmtMs(h.wall)} | ${vs || "—"} |`);
    }
    I.push("");
    I.push("`*` = con cambios sin commit. Tiempos medidos en la máquina de la sesión (ver «Máquina» en cada detalle): compara solo corridas de la misma máquina.");
    fs.writeFileSync(path.join(dir, "README.md"), I.join("\n") + "\n");
    return path.relative(root, detailPath).split(path.sep).join("/");
  }
}
