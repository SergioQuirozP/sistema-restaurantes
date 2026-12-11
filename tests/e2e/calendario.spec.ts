import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

test.describe("Calendario: mes, semana y agendar", () => {
  test("el admin agenda una entrega, la ve en el mes y en la semana, y la cancela", async ({ page }) => {
    await entrar(page, "admin");
    await page.getByRole("navigation").first().getByRole("link", { name: "Calendario", exact: true }).click();
    await expect(page).toHaveURL(/\/calendario/);
    await expect(page.getByRole("heading", { name: "Calendario", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Esta semana" })).toBeVisible();

    const titulo = `Entrega de prueba ${Date.now() % 10000}`;
    await page.getByRole("button", { name: "Agendar" }).first().click();
    const hoja = page.getByRole("dialog");
    await hoja.getByText("Entrega de insumos").click();
    await hoja.getByLabel("Título").fill(titulo);
    await hoja.getByLabel("Desde").fill("10:00");
    await hoja.getByLabel("Hasta").fill("10:30");
    await hoja.getByLabel("Proveedor", { exact: true }).selectOption({ label: "Avícola del Norte" });
    await hoja.getByRole("button", { name: "Agendar" }).click();
    await expect(page.getByText("Evento agendado.")).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(titulo) }).first()).toBeVisible();

    await page.getByRole("link", { name: "Semana", exact: true }).click();
    await expect(page).toHaveURL(/vista=semana/);
    const evento = page.getByRole("button", { name: new RegExp(titulo) }).first();
    await expect(evento).toBeVisible();
    await evento.click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar evento" }).click();
    await page.getByRole("button", { name: "Sí, cancelar evento" }).click();
    await expect(page.getByText("Evento cancelado.")).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(titulo) })).toHaveCount(0);

    await page.goto("/bitacora?tabla=eventos");
    await expect(page.getByText(new RegExp(titulo)).first()).toBeVisible();
  });

  test("el mozo no ve el calendario", async ({ page }) => {
    await entrar(page, "mozo");
    await page.goto("/calendario");
    await expect(page).not.toHaveURL(/\/calendario/);
  });
});