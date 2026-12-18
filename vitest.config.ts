import { defineConfig, configDefaults } from "vitest/config";
import { BaseSequencer, type WorkspaceSpec } from "vitest/node";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Las pruebas lentas (*.slow.test.ts, p. ej. el siglo con todos los sistemas) no corren con `npm test`:
// se corren aparte con `npm run test:lento` (LENTO=1).
const lento = !!process.env.LENTO;

// Registro de pruebas (scripts/registro-pruebas.mjs): cada corrida deja su detalle en docs/registro-pruebas/
// (índice en su README.md) y compara con la anterior. REGISTRO=0 lo apaga.
const reporters = ["default", "./scripts/registro-pruebas.mjs"];

const root = path.dirname(new URL(import.meta.url).pathname);
const REPARTO_DIR = path.join(root, "node_modules/.cache/colonia-reparto");

/**
 * Orden de las lentas, para que los núcleos no queden ociosos (src/core/testing/reparto.ts):
 *  1. las partes y los archivos sin partes, de la más lenta a la más rápida según la última corrida del registro;
 *  2. al final, los principales que tienen partes (juntan sus resultados y los esperan).
 * Además anota qué archivos van en esta corrida (corrida.json), para que el principal sepa a qué parte esperar.
 */
class SecuenciaLenta extends BaseSequencer {
  async sort(files: WorkspaceSpec[]): Promise<WorkspaceSpec[]> {
    const base = await super.sort(files);
    const idOf = (f: WorkspaceSpec) => (f as unknown as { moduleId: string }).moduleId ?? (f as unknown as string[])[1];
    let last: Map<string, number> = new Map();
    try {
      const u = JSON.parse(fs.readFileSync(path.join(root, "docs/registro-pruebas/datos/ultima-lentas.json"), "utf8"));
      last = new Map((u.files ?? []).map((f: { file: string; ms: number }) => [path.join(root, f.file), f.ms]));
    } catch {
      /* sin registro: el orden de vitest */
    }
    const hasParts = (file: string) => {
      if (path.basename(path.dirname(file)) === "partes") return false;
      const b = path.basename(file).replace(/\.slow\.test\.ts$/, "");
      try {
        return fs.readdirSync(path.join(path.dirname(file), "partes")).some((n) => n.startsWith(`${b}.`));
      } catch {
        return false;
      }
    };
    const pos = new Map(base.map((f, i) => [f, i]));
    const sorted = [...base].sort((a, b) => {
      const ma = hasParts(idOf(a)) ? 1 : 0;
      const mb = hasParts(idOf(b)) ? 1 : 0;
      if (ma !== mb) return ma - mb;
      const da = last.get(idOf(a));
      const db = last.get(idOf(b));
      if (da !== undefined && db !== undefined) return db - da;
      if (da !== undefined || db !== undefined) return da === undefined ? -1 : 1; // lo nuevo (sin medida), primero
      return pos.get(a)! - pos.get(b)!;
    });
    try {
      fs.mkdirSync(REPARTO_DIR, { recursive: true });
      for (const d of fs.readdirSync(REPARTO_DIR)) if (d !== "corrida.json") fs.rmSync(path.join(REPARTO_DIR, d), { recursive: true, force: true });
      fs.writeFileSync(path.join(REPARTO_DIR, "corrida.json"), JSON.stringify({ id: `${Date.now()}-${process.pid}`, files: sorted.map(idOf) }));
    } catch {
      /* sin disco: cada principal calculará lo suyo */
    }
    return sorted;
  }
}

export default defineConfig({
  test: {
    ...(lento
      ? {
          include: ["src/**/*.slow.test.ts"],
          testTimeout: 900_000,
          sequence: { sequencer: SecuenciaLenta },
          // En una parte, los describe de las otras partes quedan vacíos (y el principal puede quedar sin pruebas propias).
          passWithNoTests: true,
        }
      : // .claude/**: las copias de trabajo de otros agentes (worktrees) viven dentro del repo y no son de esta corrida.
        { exclude: [...configDefaults.exclude, "**/*.slow.test.ts", ".claude/**"] }),
    reporters,
    // `gc()` para las pruebas de costo: recogen la basura antes de medir (AUD6A-04, obras.test.ts).
    // Las lentas usan todos los núcleos (vitest usa uno menos por defecto): son pura CPU.
    poolOptions: { forks: { execArgv: ["--expose-gc"], ...(lento ? { maxForks: os.availableParallelism(), minForks: 1 } : {}) } },
  },
});
