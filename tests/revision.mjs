import { chromium, expect } from "@playwright/test";
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { unzipSync } from "fflate";
const browser = await chromium.launch({ channel: "chrome" });
const base = process.env.URL || "http://127.0.0.1:5193";
const out = process.env.OUT || (await mkdtemp(join(tmpdir(), "revision-")));
const page = await browser.newPage({ viewport: { width: 1390, height: 960 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const link = (name) => page.getByRole("link", { name }).first().click();
const fits = async (p) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
page.setDefaultTimeout(7000);
try {
  await page.goto(base);
  await page.getByRole("button", { name: /Bomba de agua/ }).click();
  await link(/Revisar alcance/);
  await expect(page.locator(".point")).toHaveCount(4);
  await page.screenshot({ path: join(out, "Revision.png"), fullPage: true });
  await click("Consultar al proveedor");
  await click("Preparar enlace de respuesta");
  const url = await page
    .getByRole("link", { name: /Abrir formulario/ })
    .getAttribute("href");
  expect(decodeURIComponent(url)).not.toMatch(/Hidro|Cedros|920/);
  const provider = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  provider.on("pageerror", (e) => errors.push(e.message));
  await provider.goto(url);
  await provider.getByLabel("Vigencia").fill("Precio válido por 30 días");
  await provider.getByRole("button", { name: "Preparar respuestas" }).click();
  const response = await provider
    .getByLabel("Respuestas preparadas")
    .inputValue();
  await fits(provider);
  await provider.close();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByLabel("Pegar respuestas del formulario").fill(response);
  await click("Importar respuestas");
  await expect(page.getByRole("status").first()).toContainText(
    "Respuestas registradas",
  );
  await fits(page);
  await click("Revisar puntos");
  const vig = page.locator(".point").filter({ hasText: "Vigencia" });
  await vig.locator("summary").click();
  await expect(vig).toContainText("Precio válido por 30 días");
  await fits(page);
  await vig.locator("textarea").fill("Correo del proveedor recibido");
  await vig.getByRole("button", { name: "Marcar verificado" }).click();
  await expect(page.locator(".point")).toHaveCount(3);
  await page.reload();
  await click("Ver todos (10)");
  await expect(vig.locator(".flag")).toContainText("Verificado");
  await click("Comparar versiones");
  await click("Actualizar oferta");
  await page
    .locator("dialog textarea")
    .first()
    .fill("Total $920. Incluye pruebas. Vigencia 30 días.");
  await click("Guardar presupuesto");
  await expect(page.locator(".reviewPage")).toContainText("Ronda 2");
  await fits(page);
  await click("Documentos");
  const pending = page.waitForEvent("download");
  await click("Descargar revisión ZIP");
  const files = unzipSync(await readFile(await (await pending).path()));
  expect(Object.keys(files)).toHaveLength(5);
  expect(Buffer.from(files["01-consulta.txt"]).toString()).not.toContain(
    "Hidro Norte",
  );
  await link(/Comparar ofertas/);
  await page.getByText(/Requisitos de la obra/).click();
  await page.getByLabel("Acuerdo o pliego").fill("Garantía mínima de 6 meses");
  await page.locator(".criteriaLines input").check();
  await click("Añadir a la revisión (1)");
  await page.getByText(/Comparar partida por partida/).click();
  await expect(page.locator(".scopeTable tbody tr")).toHaveCount(11);
  await fits(page);
  await page.locator(".scopeTable a").first().click();
  await expect(page.locator(".reviewGrid select")).toHaveValue("a");
  await expect(
    page.locator(".point").filter({ hasText: "Garantía mínima" }),
  ).toHaveCount(1);
  await link("Pilar");
  await page.getByRole("button", { name: /Alumbrado de una calle/ }).click();
  await link("Planificar fondos");
  await expect(page.locator(".unitTotal").first()).toContainText("$840");
  await link("Pilar");
  await page
    .getByLabel("Describe el problema")
    .fill("Reponer el alumbrado de la calle");
  await click("Continuar");
  await page.getByLabel("Comunidad o proyecto").fill("Calle Sur");
  await click("Preparar presupuestos");
  await click("Añadir presupuesto");
  await page.locator("input[name=name]").fill("Instalaciones");
  await page.locator("input[name=price]").fill("480");
  await click("Guardar presupuesto");
  await link(/Revisar alcance/);
  await expect(page.locator(".reviewPage")).toContainText("Protecciones");
  await link(/Continuar con/);
  await expect(page.locator(".unitTotal").first()).toContainText("$480");
  await click("Preparar propuesta");
  await expect(page.locator("textarea")).toHaveValue(/sin reparto individual/);
  const pdf = page.waitForEvent("download");
  await click("Descargar ficha PDF");
  await (await pdf).saveAs(join(out, "Ficha-global.pdf"));
  await expect(page.locator('a[href*="/vecino#"]')).toHaveCount(0);
  await fits(page);
  expect(errors).toEqual([]);
  console.log(
    "Revisión, respuesta externa, rondas y fondo global correctos",
    out,
  );
} finally {
  await browser.close();
}
