import { rmSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173 },
  build: { outDir: "dist", sourcemap: false },
  plugins: [
    {
      name: "omit-design-samples",
      apply: "build",
      closeBundle() {
        // Las muestras de diseño quedan en el repo (public/muestras) para revisarlas,
        // pero no se publican con el sitio.
        rmSync("dist/muestras", { recursive: true, force: true });
      },
    },
  ],
});
