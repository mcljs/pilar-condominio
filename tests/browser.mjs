import { chromium, expect } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const out = process.env.OUT || (await mkdtemp(join(tmpdir(), "pilar-")));
const base = process.env.URL || "http://127.0.0.1:5193";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 970 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = (name, value) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const nav = async (href) => {
    await page.locator('nav a[href="' + href + '"]').click();
    await page.waitForURL(base + href);
  };
  const save = async () => {
    await click("Guardar");
    await expect(page.locator("dialog")).toHaveCount(0);
  };
  await page.goto(base + "/panel", { waitUntil: "networkidle" });
  await expect(
    page.getByRole("heading", { name: "Residencias El Ávila" }),
  ).toBeVisible();
  await page.screenshot({ path: join(out, "Panel.png"), fullPage: true });
  await page.getByText("Exportar expediente").click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: /Descargar PDF/ }).click();
  await (await pending).saveAs(join(out, "Sismo.pdf"));
  await nav("/presupuestos");
  await page.locator(".quote").nth(1).getByText("Usar presupuesto").click();
  await expect(page.locator(".chosen")).toContainText("Obras del Este");
  await nav("/alicuotas");
  await expect(page.locator("tbody tr").first()).toContainText("552");
  await nav("/financiamiento");
  await click("Configurar plan");
  await field("Número de cuotas", "5");
  await save();
  await expect(page.locator(".panel")).toContainText("Cuota 5");
  await click("Expedientes");
  await click("Nuevo expediente");
  await field("Comunidad o proyecto", "Vista verde");
  await field("Ubicación", "Caracas");
  await field("Viviendas", "2");
  await click("Crear expediente");
  await expect(page.locator(".hero")).toContainText("Vista verde");
  await click("Registrar daño");
  await field("Daño observado", "Fisura");
  await field("Ubicación", "Patio");
  await page.locator("input[type=file]").setInputFiles("public/d0.jpg");
  await save();
  await page.reload();
  await expect(page.locator(".damage")).toContainText("Fisura");
  await nav("/sismo");
  await click("Añadir registro");
  await field("Fecha y hora de Venezuela", "2026-11-15T14:32");
  await field("Epicentro reportado", "Valencia");
  await field("Magnitud (Mw)", "4.3");
  await field("Profundidad (km)", "20");
  await field("Fuente del registro", "Ensayo");
  await field("Estación", "ABC");
  await page.locator("input[type=file]").setInputFiles({
    name: "registro.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("0.1\n0.2\n-0.5"),
  });
  await save();
  await expect(page.locator(".seisData")).toContainText("3 muestras");
  await nav("/acuerdos");
  await click("Nuevo acuerdo");
  await field("Asunto", "Reunión");
  await page.locator("textarea").fill("Convocar a los vecinos");
  await save();
  await nav("/presupuestos");
  await click("Nuevo presupuesto");
  await field("Proveedor", "Obras");
  await field("Materiales (USD)", "100");
  await field("Mano de obra (USD)", "50");
  await field("Plazo en días", "4");
  await click("Guardar presupuesto");
  await nav("/alicuotas");
  await click("Editar alícuotas");
  await page.locator("summary").first().click();
  await page.locator("textarea").fill("A;40\nB;59");
  await click("Guardar alícuotas");
  await expect(page.getByRole("alert")).toContainText("100 %");
  await page.locator("textarea").fill("A;40\nB;60");
  await click("Guardar alícuotas");
  await nav("/recaudacion");
  await click("Registrar abono");
  await field("Monto recibido (USD)", "61");
  await field("Referencia o recibo", "T1");
  await click("Guardar");
  await expect(page.getByRole("alert")).toContainText("superan");
  await field("Monto recibido (USD)", "50");
  await save();
  await expect(page.locator(".balance")).toContainText("$100");
  await page.reload();
  await expect(page.locator(".payment")).toContainText("T1");
  await click("Anular abono");
  await click("Confirmar");
  await expect(page.locator(".payment")).toHaveCount(0);
  await click("Expedientes");
  await page.getByText("Residencias El Ávila").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Menú");
  await nav("/danos");
  await expect(page.locator(".damage")).toHaveCount(6);
  await page.getByLabel("Prioridad", { exact: true }).selectOption("Alta");
  await expect(page.locator(".damage")).toHaveCount(3);
  for (const href of [
    "/panel",
    "/presupuestos",
    "/financiamiento",
    "/recaudacion",
    "/alicuotas",
    "/sismo",
    "/acuerdos",
  ]) {
    await click("Menú");
    await nav(href);
    await expect(page.locator("main h1")).toBeVisible();
    if (await page.evaluate(() => document.body.scrollWidth > innerWidth))
      throw Error("Ancho en " + href);
  }
  expect(errors).toEqual([]);
  console.log("Recorrido correcto", base, out);
} finally {
  await browser.close();
}
