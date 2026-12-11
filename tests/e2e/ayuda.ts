import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

/** Lee una persona de CREDENCIALES-TEMPORALES.txt (lo genera `npm run db:reset`). */
export function credencial(clave: string) {
  const txt = fs.readFileSync(path.resolve("CREDENCIALES-TEMPORALES.txt"), "utf8");
  const linea = txt.split(/\r?\n/).find((l) => l.startsWith(clave + " ") || l.startsWith(clave + "\t"));
  if (!linea) throw new Error(`No encontré la clave ${clave} en CREDENCIALES-TEMPORALES.txt`);
  return {
    correo: /correo:\s*(\S+)/.exec(linea)![1],
    contrasena: /contraseña:\s*(\S+)/.exec(linea)![1],
    pin: /PIN:\s*(\d{4})/.exec(linea)![1],
    nombre: linea.slice(clave.length).trim().split(/\s{2,}/)[0],
  };
}

export async function abrirSesion(page: Page, clave: string) {
  const c = credencial(clave);
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(c.correo);
  await page.getByLabel("Contraseña").fill(c.contrasena);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL(/quien-eres|restaurantes/);
  if (page.url().includes("/restaurantes")) {
    await page.getByRole("button", { name: /Restaurante Demo(?! 2)/ }).first().click();
    await page.waitForURL(/quien-eres/);
  }
  return c;
}

export async function elegirPersona(page: Page, nombre: string, pin: string) {
  await page.getByRole("button", { name: new RegExp(nombre) }).first().click();
  for (const d of pin) await page.keyboard.press(d);
}

export async function entrar(page: Page, clave: string) {
  const c = await abrirSesion(page, clave);
  await elegirPersona(page, c.nombre, c.pin);
  // Cada rol entra directo a lo suyo: admin al Inicio, cajero y mozo al Mostrador, cocina a Cocina.
  await page.waitForURL(/inicio|mostrador|carta/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  if (page.url().includes("/inicio")) await expect(page.getByRole("heading", { level: 1 })).toContainText("Hola");
  return c;
}
