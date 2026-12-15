import { expect, test } from "@playwright/test";
import { entrar } from "./ayuda";

// Corre al final: simula un día, recorre todo y lo quita para dejar la base como estaba.
test.describe("Listo para demos: simular un día en operación", () => {
  test("un clic carga ventas, caja, mesas y cocina; se cobra con factura y se quita la simulación", async ({ page }) => {
    test.setTimeout(120_000);
    await entrar(page, "admin");
    await page.getByRole("button", { name: /Simular día en operación|Simular de nuevo/ }).click();
    await expect(page.getByText(/Listo: 28 ventas cobradas, 3 mesas ocupadas/)).toBeVisible({ timeout: 30_000 });

    // Inicio con datos reales del día.
    await page.goto("/inicio");
    await expect(page.getByText("Lo más vendido")).toBeVisible();
    await expect(page.getByText("Abierta", { exact: false }).first()).toBeVisible();

    // Análisis del negocio: resultados del mes, mapa de calor e ingeniería de menú con 4 semanas de historial.
    await page.getByRole("link", { name: "Análisis del negocio" }).click();
    await expect(page.getByRole("heading", { name: /Resultados de / })).toBeVisible();
    await expect(page.getByRole("table", { name: /Estado de resultados/ })).toBeVisible();
    await expect(page.getByText("Punto de equilibrio")).toBeVisible();
    await expect(page.getByText("Tu día más flojo")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tus estrellas" })).toBeVisible();
    await expect(page.getByText("Hora fuerte").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Se venden poco y dejan poco" })).toBeVisible();

    // Pagos a proveedores al crédito (uno vencido) en Proveedores.
    await page.goto("/proveedores");
    await expect(page.getByRole("heading", { name: "Por pagar" })).toBeVisible();
    await expect(page.getByText(/Vencido hace 2 días/)).toBeVisible();

    // Tareas de apertura: baños para rehacer, con la nota del encargado.
    await page.goto("/mostrador/tareas");
    await expect(page.getByText(/de \d+ tareas listas/)).toBeVisible();
    await expect(page.getByText(/Rehacer.*papel toalla/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar" }).first()).toBeVisible();

    // Caja abierta con S/ 150 y el resumen para WhatsApp.
    await page.goto("/mostrador/caja");
    await expect(page.getByText("Empezó con S/ 150.00")).toBeVisible();
    await expect(page.getByText("1 mesa pidió la cuenta")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Platos vendidos en el turno" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Enviar por WhatsApp/ })).toHaveAttribute("href", /wa\.me\/\?text=.*Ventas%20totales/);

    // Cocina: una pendiente y una en preparación.
    await page.goto("/mostrador/cocina");
    await expect(page.getByText(/Pendiente/).first()).toBeVisible();
    await expect(page.getByText(/En preparación/).first()).toBeVisible();

    // Mesas: 3 ocupadas con su tiempo.
    await page.goto("/mostrador/pedido?canal=mesas");
    await expect(page.getByText(/Ocupada · /)).toHaveCount(2);
    await expect(page.getByText(/Pidió la cuenta · /)).toHaveCount(1);

    // Cobro con factura.
    await page.goto("/mostrador/pedido?canal=para_llevar");
    await expect(page.getByText("La caja está cerrada.")).toHaveCount(0);
    await page.getByRole("button", { name: /^Inca Kola 500 ml/ }).click();
    await page.getByRole("button", { name: /^Cobrar S\// }).click();
    const hoja = page.getByRole("dialog");
    await hoja.getByRole("button", { name: "Está bien, cobrar" }).click();
    await hoja.getByRole("radio", { name: "Factura" }).click();
    await hoja.getByLabel("RUC").fill("20601234567");
    await hoja.getByLabel("Razón social").fill("Inversiones Sabor SAC");
    await hoja.getByRole("button", { name: /Confirmar cobro/ }).click();
    await expect(page.getByText(/cobrado: S\/ 4\.50/)).toBeVisible();
    const ticket = await page.getByRole("link", { name: "Imprimir ticket" }).getAttribute("href");
    await page.goto(ticket!);
    await expect(page.getByText("FACTURA", { exact: true })).toBeVisible();
    await expect(page.getByText("RUC: 20601234567")).toBeVisible();

    // Quitar la simulación deja la caja cerrada otra vez.
    await page.goto("/inicio");
    await page.getByRole("button", { name: "Quitar simulación" }).click();
    await expect(page.getByRole("button", { name: "Simular día en operación" })).toBeVisible({ timeout: 30_000 });
    await page.goto("/mostrador/caja");
    await expect(page.getByRole("button", { name: "Abrir caja" })).toBeVisible();
  });

  test("Carta muestra los canales en alerta y Despensa el stock y la compra", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/carta");
    await expect(page.getByText(/canales? en alerta|en alerta$/).first()).toBeVisible();
    await page.goto("/insumos");
    await expect(page.getByRole("columnheader", { name: "Stock actual" })).toBeVisible();
    await page.getByRole("button", { name: "Registrar compra" }).click();
    await expect(page.getByRole("dialog").getByLabel("Insumo")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.goto("/proveedores");
    await expect(page.getByRole("link", { name: "Pedir por WhatsApp" }).first()).toHaveAttribute("href", /wa\.me\/51\d{9}\?text=Hola/);
  });
});
