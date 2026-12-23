import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

/**
 * Prototipo 3D (tres.html, src/tres/): se compila aparte del juego para que three y lo que comparte con la pantalla no
 * cambien cómo se parte el bundle de index.html (scripts/revisar-bundle.mjs). Sale en dist/tres/.
 */
export default defineConfig({
  base: "./",
  define: { __APP_COMMIT__: JSON.stringify("tres"), __APP_BUILD__: JSON.stringify("") },
  publicDir: false,
  build: {
    outDir: "dist/tres",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: { tres: fileURLToPath(new URL("./tres.html", import.meta.url)) },
      // three en su propio archivo, para medir cuánto pesa (docs/decisiones.md, 2026-12-23).
      output: { manualChunks: (id) => (id.includes("node_modules/three") ? "three" : undefined) },
    },
  },
});
