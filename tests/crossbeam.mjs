import { chromium, expect } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.env.URL || "http://127.0.0.1:5193";
const out = await mkdtemp(join(tmpdir(), "pilar-crossbeam-"));
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];

try {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 920 },
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push("C: " + e.message));
  page.setDefaultTimeout(12000);

  // 1. Open Alumbrado demo and verify numeric comparison (6 meses vs min 12)
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Alumbrado de una calle/ }).click();
  await page.getByText(/Comparar partida por partida/).click();
  await expect(page.locator(".scopeTable")).toContainText("Diferencia · 6 meses");

  // 2. Open Review -> Carta y seguimiento for Red Solar -> emit letter & download PDF
  await page.getByRole("link", { name: /Revisar alcance/ }).first().click();
  await page.getByRole("button", { name: "Carta y seguimiento" }).click();
  await page
    .getByRole("button", { name: /Emitir carta de correcciones/ })
    .click();
  const dlCarta = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar carta PDF" }).click();
  const cartaPath = join(out, "carta.pdf");
  await (await dlCarta).saveAs(cartaPath);

  // 3. Supplier opens /prechequeo in a separate context, uploads Carta PDF, checks quote, and downloads Response PDF
  const supplierCtx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const supplier = await supplierCtx.newPage();
  supplier.on("pageerror", (e) => errors.push("S: " + e.message));
  supplier.setDefaultTimeout(12000);

  await supplier.goto(base + "/prechequeo", { waitUntil: "networkidle" });
  await supplier.getByLabel("Cargar carta PDF").setInputFiles(cartaPath);
  await expect(supplier.locator(".letterBanner")).toContainText("Red Solar");

  await supplier
    .getByLabel("Texto de la oferta")
    .fill(
      "Materiales $840. Mano de obra $300. Total USD 1.140. Plazo de 7 días.\n8 luminarias de 50 W. Incluye instalación en altura. Garantía de 12 meses. IVA incluido.\nVigencia de la oferta: 30 días calendario.",
    );
  await supplier
    .getByRole("button", { name: "Ejecutar revisión previa" })
    .click();
  await expect(supplier.locator(".precheckList")).toContainText("Carta #1");
  await supplier.locator(".citeBtn").first().click();
  await expect(supplier.locator(".docLine.selected")).toHaveCount(1);

  await supplier
    .getByLabel("Respuesta punto 1")
    .fill("Confirmamos vigencia de 30 días en línea 3 de nuestra oferta.");
  const dlResp = supplier.waitForEvent("download");
  await supplier
    .getByRole("button", { name: "Descargar PDF de respuesta a la carta" })
    .click();
  const respPath = join(out, "respuesta.pdf");
  await (await dlResp).saveAs(respPath);
  await supplierCtx.close();

  // 4. Community imports Response PDF into QuoteForm -> saves Round 2 -> verifies Back-check
  await page
    .getByRole("button", { name: /Importar respuesta \/ Actualizar/ })
    .click();
  await page.locator("dialog input[type=file]").setInputFiles(respPath);
  await expect(page.locator("dialog")).toContainText("Respuesta a la carta · Ronda 1");
  await page.getByRole("button", { name: "Guardar presupuesto" }).click();
  await expect(page.locator(".reviewPage")).toContainText("Ronda 2");

  // Open Back-check tab & verify point #1
  await page.getByRole("button", { name: "Carta y seguimiento" }).click();
  const pt = page.locator(".letterBlock .point").first();
  await expect(pt).toContainText("Por verificar");
  await pt.locator("summary").click();
  await expect(pt).toContainText("Confirmamos vigencia de 30 días");
  await pt.locator("textarea").fill("Verificado en PDF adjunto Pág. 1 línea 3");
  await pt.getByRole("button", { name: "Marcar verificado" }).click();
  await expect(page.locator(".letterBlock")).toContainText("1 de 1 verificados");

  // Check mobile fit on /prechequeo
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/prechequeo", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Probar con ejemplo" }).click();
  await expect(page.locator(".docLines")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  await ctx.close();
  expect(errors).toEqual([]);
  console.log("Ciclo CrossBeam completo (Carta PDF, Prechequeo, Respuesta PDF y Back-check) correcto", base);
} finally {
  await browser.close();
}
