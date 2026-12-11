import { expect, test } from "@playwright/test";
import { abrirSesion, credencial, elegirPersona, entrar } from "./ayuda";

test.describe("Bloque A: ingreso, roles, configuración y bitácora", () => {
  test("sin sesión, todo lleva a Ingresar", async ({ page }) => {
    await page.goto("/costeo");
    await expect(page).toHaveURL(/\/ingresar/);
  });

  test("PIN incorrecto avisa cuántos intentos quedan", async ({ page }) => {
    await abrirSesion(page, "cajero");
    const c = credencial("cajero");
    await elegirPersona(page, c.nombre, c.pin === "0000" ? "1111" : "0000");
    await expect(page.getByText(/PIN incorrecto\. Te quedan \d intentos?\./)).toBeVisible();
    for (const d of c.pin) await page.keyboard.press(d);
    await page.waitForURL(/mostrador\/pedido/);
  });

  test("el mozo entra directo a Mesas, solo ve el Mostrador y no puede entrar por la dirección", async ({ page }) => {
    await entrar(page, "mozo");
    await expect(page).toHaveURL(/mostrador\/pedido\?canal=mesas/);
    const menu = page.getByRole("navigation").first();
    await expect(menu.getByRole("link", { name: "Mostrador", exact: true })).toBeVisible();
    for (const n of ["Inicio", "Carta y Costos", "Despensa", "Calendario", "Configuración"]) {
      await expect(menu.getByRole("link", { name: n, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole("link", { name: "Caja" })).toHaveCount(0);
    await page.goto("/configuracion");
    await expect(page).toHaveURL(/\/mostrador/);
    await page.goto("/mostrador/caja");
    await expect(page).toHaveURL(/\/mostrador\/pedido/);
  });

  test("el menú del admin tiene exactamente 6 apartados", async ({ page }) => {
    await entrar(page, "admin");
    const menu = page.getByRole("navigation").first();
    for (const n of ["Inicio", "Mostrador", "Carta y Costos", "Despensa", "Calendario", "Configuración"]) {
      await expect(menu.getByRole("link", { name: n, exact: true })).toBeVisible();
    }
    for (const n of ["Costeo", "Insumos", "Sub-recetas", "Proveedores", "Importar Excel", "Bitácora"]) {
      await expect(menu.getByRole("link", { name: n, exact: true })).toHaveCount(0);
    }
  });

  test("Cambiar de usuario siempre está a la mano y vuelve a ¿Quién eres?", async ({ page }) => {
    await entrar(page, "cajero");
    await page.getByRole("button", { name: "Cambiar de usuario" }).first().click();
    await expect(page).toHaveURL(/quien-eres/);
  });

  test("tras 5 minutos sin uso vuelve a pedir el PIN", async ({ page }) => {
    await page.clock.install();
    await entrar(page, "cajero");
    await page.clock.fastForward("05:30");
    await page.waitForURL(/quien-eres\?inactivo=1/, { timeout: 20_000 });
    await expect(page.getByText(/Pasaron 5 minutos sin actividad/)).toBeVisible();
  });

  test("el admin cambia la comisión de Rappi y queda en la bitácora en palabras simples", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/configuracion?seccion=canales");
    const fila = page.getByRole("listitem").filter({ hasText: /^Rappi/ }).first();
    await fila.getByRole("button", { name: "Editar" }).click();
    const campo = page.locator("#canales-comision_pct");
    const actual = Number(await campo.inputValue());
    const nuevo = actual >= 40 ? 30 : actual + 1;
    await campo.fill(String(nuevo));
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible();

    await page.goto("/bitacora?tabla=canales");
    await expect(page.getByText(new RegExp(`Rappi: comisión ${actual} % → ${nuevo} %`)).first()).toBeVisible();
    await expect(page.getByText("Rosa Chávez · Admin").first()).toBeVisible();
  });

  test("autorización del admin: pide el PIN de un admin y dice quién autorizó", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/configuracion?seccion=personas");
    await page.getByRole("button", { name: "Probar autorización del admin" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo).toContainText("Necesita autorización del admin");
    for (const d of credencial("admin").pin) await page.keyboard.press(d);
    await expect(page.getByText(/Autorizado por Rosa Chávez/)).toBeVisible();
    await page.goto("/bitacora?accion=autorizacion_admin");
    await expect(page.getByText(/Rosa Chávez autorizó con su PIN/).first()).toBeVisible();
  });

  test("validación en español: el RUC debe tener 11 dígitos", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/configuracion?seccion=local");
    await page.locator("#restaurante-ruc").fill("12345");
    await page.getByRole("button", { name: "Guardar cambios" }).first().click();
    await expect(page.getByText("El RUC debe tener 11 dígitos.")).toBeVisible();
  });

  test("agregar una mesa y moverla con el teclado", async ({ page }) => {
    await entrar(page, "admin");
    await page.goto("/configuracion?seccion=mesas");
    const numero = `P${Date.now() % 10000}`;
    await page.getByRole("button", { name: "Agregar mesa" }).click();
    await page.locator("#m-num").fill(numero);
    await page.locator("#m-cap").fill("2");
    await page.getByRole("button", { name: "Agregar mesa" }).last().click();
    await expect(page.getByText("Mesa agregada.")).toBeVisible();
    const mesa = page.getByRole("button", { name: `Mesa ${numero}, 2 personas` });
    await mesa.focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.getByRole("button", { name: `Mesa ${numero}, 2 personas` })).toBeVisible();
  });
});
