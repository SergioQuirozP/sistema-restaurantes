import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

test.describe("Correcciones 01: Inicio con la plata primero y números claros", () => {
  test("antes de vender, el Inicio muestra cuánto te queda por plato y el detalle por canal", async ({ page }) => {
    await entrar(page, "admin");
    await expect(page.getByRole("heading", { name: "Así te quedará la plata por cada plato que vendas" })).toBeVisible();
    await expect(page.getByText("Aún no hay")).toBeVisible();
    // Sin tarjetas de acceso a secciones: el menú ya las tiene.
    await expect(page.getByText("Tus platos, sus recetas, precios por canal")).toHaveCount(0);
    const primero = page.locator("details").first();
    await primero.locator("summary").click();
    const tabla = primero.getByRole("table");
    await expect(tabla.getByRole("columnheader", { name: "Te queda" })).toBeVisible();
    await expect(tabla.getByText("el mejor")).toBeVisible();
  });

  test("el costo de los insumos se lee por kg, litro o unidad", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/insumos");
    await expect(page.getByText(/S\/ [\d,]+\.\d{2,3} por (kg|litro|unidad)/).first()).toBeVisible();
    await expect(page.getByText(/ \/ g$/)).toHaveCount(0);
  });
});
