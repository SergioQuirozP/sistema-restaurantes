/** Genera public/iconos/icono-192.png e icono-512.png a partir de icono.svg. Uso: npx tsx scripts/iconos.ts */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

async function main() {
  const svg = fs.readFileSync(path.resolve("public/iconos/icono.svg"), "utf8");
  const navegador = await chromium.launch();
  for (const lado of [192, 512]) {
    const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } });
    const datos = Buffer.from(svg).toString("base64");
    await pagina.setContent(
      `<html><body style="margin:0;background:#f1f8fe"><img src="data:image/svg+xml;base64,${datos}" style="width:${lado}px;height:${lado}px;display:block"></body></html>`,
    );
    await pagina.screenshot({ path: path.resolve(`public/iconos/icono-${lado}.png`) });
    await pagina.close();
  }
  await navegador.close();
  console.log("Listo: icono-192.png e icono-512.png");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
