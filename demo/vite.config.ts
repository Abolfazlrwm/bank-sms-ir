import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages serves the demo from /bank-sms-ir/; Vercel and `vite dev` from /.
  base: process.env.DEMO_BASE ?? "/",
  resolve: {
    alias: { "bank-sms-ir": fileURLToPath(new URL("../js/src/index.ts", import.meta.url)) },
  },
  server: { fs: { allow: [".."] } },
  build: { outDir: "dist", emptyOutDir: true, target: "es2022" },
});
