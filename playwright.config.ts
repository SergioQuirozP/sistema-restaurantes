import { defineConfig } from "@playwright/test";

/** Pruebas de punta a punta. Usan la base local (PGlite) y el servidor de desarrollo. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".cache/playwright-resultados",
  timeout: 60_000,
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE ?? "http://localhost:3000",
    locale: "es-PE",
    timezoneId: "America/Lima",
    trace: "off",
  },
  webServer: {
    command: "npx next dev -p 3000",
    url: "http://localhost:3000/ingresar",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
