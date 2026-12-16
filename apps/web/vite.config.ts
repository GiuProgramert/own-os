import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import tailwindcss from "@tailwindcss/vite";

// The .env file lives at the repo root, shared with the API.
const envDir = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  // Empty prefix: load every variable, not just VITE_*. Only used here in the
  // config; the client still only sees VITE_* variables.
  const env = loadEnv(mode, envDir, "");
  const proxy = {
    "/api": {
      target: env.API_URL || "http://localhost:3000",
      changeOrigin: true,
    },
  };

  return {
    plugins: [
      // File-based routing: generates src/routeTree.gen.ts from src/routes.
      // Must come before the React plugin.
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      // Tailwind CSS v4: scans the source for classes; set up in src/index.css.
      tailwindcss(),
    ],
    envDir,
    // Use workspace packages' TypeScript source (their "@repo/source" export).
    resolve: {
      conditions: ["@repo/source", ...defaultClientConditions],
      // Same alias as "paths" in tsconfig.app.json; shadcn/ui imports use it.
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: { port: 5173, proxy },
    preview: { proxy },
  };
});
