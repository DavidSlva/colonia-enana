import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

/** Commit y fecha de la compilación: salen en el registro de diagnóstico del juego (Menú → 🧾 Registro). */
function commit(): string {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "sin git";
  }
}

// GitHub Pages sirve el sitio en /colonia-enana/ (rutas relativas con base "./").
// bench.html es una segunda página: prueba de rendimiento para correr en el celular.
// art.html muestra el arte procedural (src/art/) para revisarlo en el teléfono.
export default defineConfig({
  base: "./",
  define: {
    __APP_COMMIT__: JSON.stringify(commit()),
    __APP_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC"),
  },
  build: {
    // Vista 3D: el motor con three (~590 KB, 150 KB comprimido) se carga con import() aparte del bundle principal.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        bench: fileURLToPath(new URL("./bench.html", import.meta.url)),
        art: fileURLToPath(new URL("./art.html", import.meta.url)),
        // sound.html: vista previa de sonidos, vibraciones, ambiente y música (src/audio/preview.ts).
        sound: fileURLToPath(new URL("./sound.html", import.meta.url)),
      },
    },
  },
});
