import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

test.describe("Correcciones 01: Inicio con la plata primero y números claros", () => {
  test("el Inicio saluda y muestra lo esencial: ventas, ganancia real, caja, metas y top", async ({ page }) => {
    await entrar(page, "admin");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Hola, Rosa");
    for (const t of ["Ingresos", "Ganancia neta real", "Pedidos", "Caja", "Platos activos", "Metas del mes"]) {
      await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText("Food cost promedio")).toHaveCount(0);
    await page.getByRole("link", { name: "Esta semana" }).click();
    await expect(page).toHaveURL(/periodo=semana/);
  });
  test("el costo de los insumos se lee por kg, litro o unidad", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/insumos");
    await expect(page.getByText(/S\/ [\d,]+\.\d{2,3} por (kg|litro|unidad)/).first()).toBeVisible();
    await expect(page.getByText(/ \/ g$/)).toHaveCount(0);
  });
});
