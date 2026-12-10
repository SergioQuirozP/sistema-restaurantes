import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "."), "server-only": path.resolve(import.meta.dirname, "tests/unit/ayuda/vacio.ts") },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 180_000,
    pool: "forks",
    server: { deps: { external: [/@electric-sql\/pglite/] } },
    env: {
      DATABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      SESSION_SECRET: "prueba-secreta-solo-para-tests-0123456789",
    },
  },
});

