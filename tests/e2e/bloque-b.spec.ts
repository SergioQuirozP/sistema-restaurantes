import path from "node:path";
import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

test.describe("Bloque B: carta, costeo e importación", () => {
  test("Carta y Costos: una fila por plato y ficha por canal con cascada y simulador", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/costeo");
    await expect(page).toHaveURL(/\/carta$/);
    await expect(page.getByRole("heading", { name: "Carta y Costos" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Importar \/ Exportar Excel/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Hamburguesa clásica/ })).toHaveCount(1);
    await page.getByRole("link", { name: /^Hamburguesa clásica/ }).click();
    await expect(page).toHaveURL(/\/carta\/[0-9a-f-]{36}/);
    await page.getByRole("tab", { name: /Rappi/ }).click();
    await expect(page.getByText("Resumen en Rappi")).toBeVisible();
    await expect(page.getByText("= Ganancia neta real")).toBeVisible();
    await expect(page.getByText("Empaques en Rappi")).toBeVisible();
    const ganarias = page.getByText("Ganarías").locator("..");
    const antes = await ganarias.textContent();
    await page.getByLabel("Precio de prueba (S/)").fill("40");
    await expect(ganarias).not.toHaveText(antes ?? "");
  });

  test("el editor de receta recalcula el costo mientras escribes", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/carta");
    await page.getByRole("link", { name: /^Hamburguesa clásica/ }).click();
    await page.getByRole("link", { name: "Editar receta y precios" }).click();
    await expect(page).toHaveURL(/\/editar$/);
    const total = page.getByText(/^Costo total:/);
    const antes = await total.textContent();
    await page.getByLabel("Cantidad").nth(1).fill("240");
    await expect(total).not.toHaveText(antes ?? "");
    await expect(page.getByLabel("Motivo del cambio")).toBeVisible();
    await page.getByRole("button", { name: "Deshacer" }).first().click();
    await expect(total).toHaveText(antes ?? "");
  });

  test("cambiar un precio pide motivo y queda en la bitácora", async ({ page }) => {
    await entrar(page, "admin");
    const abrir = async () => {
      await page.goto("/carta");
      await page.getByRole("link", { name: /^Salchipapa clásica/ }).click();
      await page.getByRole("link", { name: "Editar receta y precios" }).click();
    };
    await abrir();
    const rappi = page.getByLabel(/^Rappi/);
    const original = await rappi.inputValue();
    const nuevo = (Number(original) + 1).toFixed(2);
    await rappi.fill(nuevo);
    await page.getByLabel("Motivo del cambio de precio").fill("Prueba automática de precio");
    await page.getByRole("button", { name: "Guardar precios" }).click();
    await expect(page.getByText(/1 precio actualizado/)).toBeVisible();
    await page.goto("/bitacora");
    await expect(page.getByText(new RegExp(`Precio de Salchipapa clásica en Rappi: S/ ${original.replace(".", "\\.")} → S/ ${nuevo.replace(".", "\\.")}`)).first()).toBeVisible();
    // Deja el precio como estaba
    await abrir();
    await page.getByLabel(/^Rappi/).fill(original);
    await page.getByLabel("Motivo del cambio de precio").fill("Vuelve al precio original");
    await page.getByRole("button", { name: "Guardar precios" }).click();
    await expect(page.getByText(/1 precio actualizado/)).toBeVisible();
  });
  test("importar: un archivo con errores muestra todos los errores y no guarda", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/importar");
    await page.locator("#archivo").setInputFiles(path.resolve("fixtures/carta-con-errores.xlsx"));
    await page.getByRole("button", { name: "Revisar archivo" }).click();
    await expect(page.getByText(/Encontramos \d+ errores\. No se guardó nada\./)).toBeVisible();
    await expect(page.getByText("Hoja Recetas, fila 14: la unidad 'kgs' no existe; usa kg")).toBeVisible();
    expect(await page.getByRole("list", { name: "Errores del archivo" }).getByRole("listitem").count()).toBeGreaterThanOrEqual(8);
  });

  test("importar: un archivo correcto muestra la vista previa con costo y food cost", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/importar");
    await page.locator("#archivo").setInputFiles(path.resolve("fixtures/carta-correcta.xlsx"));
    await page.getByRole("button", { name: "Revisar archivo" }).click();
    await expect(page.getByText("Revisa antes de guardar")).toBeVisible();
    await expect(page.getByRole("row", { name: /Pollo a la brasa 1\/4/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar y guardar" })).toBeVisible();
    // No se confirma aquí para no mezclar estos datos con el restaurante de ejemplo (la prueba unitaria cubre el guardado).
    await page.getByRole("button", { name: "Cancelar" }).click();
  });

  test("la plantilla y la exportación se descargan", async ({ page }) => {
    await entrar(page, "admin");
    const plantilla = await page.request.get("/importar/plantilla");
    expect(plantilla.status()).toBe(200);
    expect(plantilla.headers()["content-disposition"]).toContain("plantilla-luvio.xlsx");
    const exportacion = await page.request.get("/importar/exportar");
    expect(exportacion.status()).toBe(200);
  });

  test("el cajero ve la carta y marca agotado, pero no edita recetas ni precios", async ({ page }) => {
    await entrar(page, "cajero");
    await page.goto("/carta");
    await expect(page.getByRole("link", { name: "Nuevo plato" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Importar/ })).toHaveCount(0);
    const sw = page.getByRole("switch", { name: /Mazamorra morada/ });
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await page.goto("/inicio");
    await expect(page).toHaveURL(/\/mostrador/);
  });
});
