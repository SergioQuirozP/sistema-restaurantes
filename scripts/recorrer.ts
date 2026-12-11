/**
 * Recorre pantallas como un rol y toma capturas en 1440, 1024 y 390 px.
 * Lee las credenciales de ejemplo de CREDENCIALES-TEMPORALES.txt (local, no se sube).
 * Uso: npx tsx scripts/recorrer.ts --rol admin --rutas /inicio,/costeo [--anchos 1440,390] [--salida docs/capturas]
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split("--")
    .filter(Boolean)
    .map((p) => {
      const [k, ...v] = p.trim().split(" ");
      return [k, v.join(" ")];
    }),
) as Record<string, string>;

const BASE = args.base || "http://localhost:3000";
const rol = args.rol || "admin";
const rutas = (args.rutas || "/inicio").split(",");
const anchos = (args.anchos || "1440,1024,390").split(",").map(Number);
const salida = path.resolve(args.salida || "docs/capturas");

function credencial(clave: string) {
  const txt = fs.readFileSync(path.resolve(args.credenciales || "CREDENCIALES-TEMPORALES.txt"), "utf8");
  const linea = txt.split(/\r?\n/).find((l) => l.startsWith(clave + " ") || l.startsWith(clave + "\t"));
  if (!linea) throw new Error(`No encontré la clave ${clave} en CREDENCIALES-TEMPORALES.txt`);
  const correo = /correo:\s*(\S+)/.exec(linea)![1];
  const contrasena = /contraseña:\s*(\S+)/.exec(linea)![1];
  const pin = /PIN:\s*(\d{4})/.exec(linea)![1];
  const nombre = linea.slice(clave.length).trim().split(/\s{2,}/)[0];
  return { correo, contrasena, pin, nombre };
}

export async function entrar(page: Page, clave: string) {
  const c = credencial(clave);
  await page.goto(`${BASE}/ingresar`);
  await page.getByLabel("Correo").fill(c.correo);
  await page.getByLabel("Contraseña").fill(c.contrasena);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/quien-eres|restaurantes/);
  if (page.url().includes("/restaurantes")) {
    await page.getByRole("button", { name: /Restaurante Demo(?! 2)/ }).first().click();
    await page.waitForURL(/quien-eres/);
  }
  await page.getByRole("button", { name: new RegExp(c.nombre) }).first().click();
  for (const d of c.pin) await page.keyboard.press(d);
  await page.waitForURL(/inicio|mostrador|carta/);
}

async function main() {
  fs.mkdirSync(salida, { recursive: true });
  const navegador = await chromium.launch();
  const ctx = await navegador.newContext({ viewport: { width: anchos[0], height: 900 }, locale: "es-PE", timezoneId: "America/Lima" });
  const page = await ctx.newPage();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errores.push(`${page.url()}: ${m.text()}`);
  });
  await entrar(page, rol);
  for (let ruta of rutas) {
    // "/lista>/prefijo/" abre la lista y sigue el primer enlace que empiece con el prefijo.
    if (ruta.includes(">")) {
      const [lista, prefijo] = ruta.split(">");
      await page.goto(`${BASE}${lista}`, { waitUntil: "networkidle" });
      const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") ?? ""));
      const destino = hrefs.find((h) => h.startsWith(prefijo) && !/\/(nuevo|nueva)$/.test(h));
      if (!destino) {
        console.log(`sin enlace para ${ruta}`);
        continue;
      }
      ruta = destino;
    }
    for (const ancho of anchos) {
      await page.setViewportSize({ width: ancho, height: ancho < 600 ? 844 : 900 });
      await page.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);
      const nombre = `${rol}${ruta.replace(/[/?=&]+/g, "_")}-${ancho}.png`;
      await page.screenshot({ path: path.join(salida, nombre), fullPage: true });
      console.log(`captura ${nombre}`);
    }
  }
  await navegador.close();
  if (errores.length) {
    console.log("ERRORES EN CONSOLA:");
    for (const e of [...new Set(errores)]) console.log(" - " + e);
  }
}

if (process.argv[1]?.includes("recorrer")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
