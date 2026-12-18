import { defineConfig, configDefaults } from "vitest/config";

// Las pruebas lentas (*.slow.test.ts, p. ej. el siglo con todos los sistemas) no corren con `npm test`:
// se corren aparte con `npm run test:lento` (LENTO=1).
const lento = !!process.env.LENTO;

export default defineConfig({
  test: lento
    ? { include: ["src/**/*.slow.test.ts"], testTimeout: 900_000 }
    : { exclude: [...configDefaults.exclude, "**/*.slow.test.ts"] },
});
