import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

test.describe("Mostrador: caja, pedido, cocina y cierre", () => {
  test("cajero abre caja, cobra en efectivo con vuelto y cierra cuadrando", async ({ page }) => {
    await entrar(page, "cajero");
    await expect(page).toHaveURL(/mostrador\/pedido/);
    await page.goto("/mostrador/caja");
    if (await page.getByRole("button", { name: "Abrir caja" }).isVisible()) {
      await page.getByLabel("Monto inicial (S/)").fill("100");
      await page.getByRole("button", { name: "Abrir caja" }).click();
    }
    await expect(page.getByText("Efectivo en caja")).toBeVisible();

    await page.goto("/mostrador/pedido?canal=para_llevar");
    await page.getByRole("button", { name: /^Inca Kola 500 ml/ }).click();
    await page.getByRole("button", { name: /^Inca Kola 500 ml/ }).click();
    await expect(page.getByLabel(/Agregar uno de Inca Kola/)).toBeVisible();
    await page.getByPlaceholder(/A nombre de/).fill("Pepe");
    await page.getByRole("button", { name: /^Cobrar S\// }).click();
    const hoja = page.getByRole("dialog");
    // Repaso del pedido antes de cobrar.
    await expect(hoja.getByText(/Para llevar · Pepe/)).toBeVisible();
    await hoja.getByRole("button", { name: "Está bien, cobrar" }).click();
    // Datos para que el cliente pague por Yape.
    await hoja.getByRole("radio", { name: /Yape/ }).click();
    await expect(hoja.getByText(/Yape al 987 654 321/)).toBeVisible();
    await hoja.getByRole("radio", { name: /Efectivo/ }).click();
    await hoja.getByLabel("Recibe (S/)").fill("20");
    await expect(hoja.getByText(/Vuelto: S\/ 11\.00/)).toBeVisible();
    await hoja.getByRole("button", { name: /Confirmar cobro/ }).click();
    await expect(page.getByText(/cobrado: S\/ 9\.00\. Vuelto: S\/ 11\.00/)).toBeVisible();

    await page.goto("/mostrador/caja");
    await expect(page.getByText(/Inca Kola|Para llevar/).first()).toBeVisible();
    await page.getByRole("button", { name: "Cerrar caja y cuadrar" }).click();
    const cierre = page.getByRole("dialog");
    const esperado = await cierre.getByLabel("Contado").first().getAttribute("placeholder");
    await cierre.getByLabel("Contado").first().fill(esperado!);
    await expect(cierre.getByText("Cuadra", { exact: true }).first()).toBeVisible();
    await cierre.getByRole("button", { name: /Cerrar caja e imprimir/ }).click();
    await expect(page.getByRole("button", { name: "Abrir caja" })).toBeVisible();
  });

  test("cocina entra directo a sus comandas y no ve la caja", async ({ page }) => {
    await entrar(page, "cocina");
    await expect(page).toHaveURL(/mostrador\/cocina/);
    await expect(page.getByRole("heading", { name: "Pendientes" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Caja" })).toHaveCount(0);
  });
});