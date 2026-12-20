import { chromium, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { join } from "node:path";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
const out = process.env.OUT || (await mkdtemp(join(tmpdir(), "pilar-")));
const base = process.env.URL || "http://127.0.0.1:5193";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
page.setDefaultTimeout(5500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const btn = (name) => page.getByRole("button", { name }).first().click();
const link = (name) => page.getByRole("link", { name }).first().click();
const field = (name, text) => page.getByLabel(name, { exact: true }).fill(text);
const snap = async (name) => {
  await page.waitForTimeout(240);
  await page.screenshot({ path: join(out, name + ".png"), fullPage: true });
};
try {
  await page.goto(base, { waitUntil: "networkidle" });
  await snap("Pilar");
  await btn(/Bomba de agua/);
  await expect(page.locator(".insight")).toContainText("$120 menos");
  await snap("Comparar");
  await btn(/Elegir este presupuesto/);
  await link(/Calcular aportes/);
  await expect(page.locator(".unitTotal").first()).toContainText("$52");
  await link(/Presupuestos/);
  await btn(/Elegir este presupuesto/);
  await link(/Calcular aportes/);
  await expect(page.locator(".unitTotal").first()).toContainText("$46");
  await page.locator("input[inputmode=decimal]").fill("105");
  await snap("Aportes");
  await btn(/Preparar propuesta/);
  await page.waitForURL("**/propuesta");
  await snap("Propuesta");
  const next = await page.locator('a[href*="/vecino#"]').getAttribute("href");
  expect(next).toBe(base + "/vecino#92000/20/105/1");
  const resident = await browser.newPage({
    viewport: { width: 375, height: 810 },
  });
  await resident.goto(next);
  await expect(resident.locator(".unitTotal")).toContainText("$46");
  await resident.locator("input").fill("4,5");
  await expect(resident.locator(".unitTotal")).toContainText("$41,40");
  await resident.close();
  const pending = page.waitForEvent("download");
  await btn(/Descargar expediente PDF/);
  await (await pending).saveAs(join(out, "Pilar-expediente.pdf"));
  await link("Pilar");
  await page.setViewportSize({ width: 390, height: 844 });
  await field(
    "Describe el problema",
    "La bomba se rompió en un edificio de 8 apartamentos",
  );
  await page.locator("input[type=file]").setInputFiles("public/d4.jpg");
  await expect(page.getByText("Quitar foto")).toBeVisible();
  await btn("Continuar");
  await expect(page.locator("input[name=units]")).toHaveValue("8");
  await field("Comunidad o proyecto", "Las Palmas");
  await btn("Preparar presupuestos");
  await expect(page.locator(".paper")).toContainText("suministro de la bomba");
  await btn(/Añadir presupuesto/);
  await page
    .locator("dialog textarea")
    .first()
    .fill(
      "Proveedor: Agua Uno\nMateriales USD 1.200,50\nMano de obra $300,50\nTotal $1.501\nNo incluye traslado. Plazo 3 días. Garantía 1 año.",
    );
  await btn("Extraer datos");
  await expect(page.locator("input[name=price]")).toHaveValue("1501");
  await btn("Guardar presupuesto");
  await btn(/consultas al proveedor/);
  await expect(page.locator("dialog textarea")).toHaveValue(/flete y traslado/);
  await btn("Registrar respuesta");
  await field("Costos adicionales fuera del precio base (USD)", "99");
  await page
    .locator("dialog textarea")
    .last()
    .fill("Traslado confirmado en $99");
  await btn("Guardar presupuesto");
  await expect(page.locator(".sum")).toContainText("$1.600");
  await btn(/Añadir presupuesto/);
  const doc = await PDFDocument.create();
  const sheet = doc.addPage();
  [
    "Proveedor: Andes",
    "Total USD 1.200",
    "Materiales $900",
    "Mano de obra $300",
    "Plazo 5 días",
    "Garantía 6 meses",
  ].forEach((text, i) => sheet.drawText(text, { x: 50, y: 750 - i * 40 }));
  await page.locator("dialog input[type=file]").setInputFiles({
    name: "oferta.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  });
  await expect(page.locator("input[name=price]")).toHaveValue("1200", {
    timeout: 18000,
  });
  await expect(page.locator("input[name=name]")).toHaveValue("Andes");
  await btn("Guardar presupuesto");
  await expect(page.locator(".insight")).toContainText("$400 menos");
  await page.reload();
  await expect(page.locator(".insight")).toContainText("$400 menos");
  await btn("Elegir este presupuesto");
  await link("Calcular aportes");
  await expect(page.locator(".unitTotal").first()).toContainText("$150");
  await btn(/Usar los porcentajes/);
  await page.locator("summary").last().click();
  await page.locator("dialog textarea").fill("PB;60\n1A;40");
  await btn("Guardar alícuotas");
  await expect(page.locator(".unitTotal").first()).toContainText("$720");
  await btn("Preparar propuesta");
  await expect(page.locator("textarea")).toHaveValue(/Andes/);
  await link("Pilar");
  for (const title of [/Ascensor/, /Filtración/]) {
    await btn(title);
    await expect(page.locator(".offer")).toHaveCount(2);
    for (const step of ["Presupuestos", "Aportes", "Propuesta"]) {
      await link(step);
      await expect(page.locator(".steps .now")).toContainText(step);
      if (
        await page.evaluate(
          () => document.body.scrollWidth > innerWidth + 1 || scrollY > 20,
        )
      )
        throw Error("Dimensiones " + step);
    }
    await link("Pilar");
  }
  await btn("Mis obras");
  await page
    .locator("dialog")
    .getByRole("button", { name: /Las Palmas/ })
    .click();
  await expect(page.locator(".guideTitle")).toContainText("Las Palmas");
  expect(errors).toEqual([]);
  console.log("Guía, PDF, enlace y revisión de ofertas correctos", base, out);
} catch (e) {
  console.log(
    errors,
    await page
      .locator("body")
      .innerText()
      .then((t) => t.slice(-650)),
  );
  throw e;
} finally {
  await browser.close();
}
