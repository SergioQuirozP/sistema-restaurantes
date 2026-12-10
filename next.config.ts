import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres local para desarrollo), postgres.js y exceljs se cargan solo en el servidor.
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
};

export default nextConfig;
