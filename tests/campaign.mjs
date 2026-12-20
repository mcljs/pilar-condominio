import { chromium, expect } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.env.URL || "http://127.0.0.1:5193";
const out = await mkdtemp(join(tmpdir(), "pilar-campaign-"));
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];

try {
  // 1. Coordinator activates synced room & publishes public campaign page in /propuesta
  const coordCtx = await browser.newContext({
    viewport: { width: 1360, height: 920 },
  });
  const coord = await coordCtx.newPage();
  coord.on("pageerror", (e) => errors.push("C: " + e.message));
  coord.setDefaultTimeout(12000);

  await coord.goto(base, { waitUntil: "networkidle" });
  await coord.getByRole("button", { name: /Alumbrado de una calle/ }).click();

  await coord.getByRole("button", { name: /Colaborar/ }).click();
  await coord
    .getByRole("button", { name: "Activar colaboración sincronizada" })
    .click();
  await expect(
    coord.getByLabel("Enlace de invitación", { exact: true }),
  ).toBeVisible();
  await coord.getByRole("button", { name: "Cerrar" }).click();

  await coord.getByRole("link", { name: /Propuesta/ }).first().click();
  await coord.getByRole("button", { name: /Habilitar página pública/ }).click();
  const publicInput = coord.getByLabel("Enlace público de la obra");
  await expect(publicInput).toBeVisible();
  const publicUrl = await publicInput.inputValue();
  expect(publicUrl).toContain("/obra?sala=PIL-");

  // Download Acta PDF
  const dlActa = coord.waitForEvent("download");
  await coord.getByRole("button", { name: /Acta de aprobación PDF/ }).click();
  await (await dlActa).saveAs(join(out, "Acta.pdf"));

  // 2. Neighbor / donor opens /obra?sala=... in isolated context (no auth token)
  const donorCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const donor = await donorCtx.newPage();
  donor.on("pageerror", (e) => errors.push("D: " + e.message));
  donor.setDefaultTimeout(12000);

  await donor.goto(publicUrl, { waitUntil: "networkidle" });
  await expect(donor.locator(".thermometer")).toContainText("$300");
  await expect(donor.locator(".thermometer")).toContainText("$1.140");
  expect(
    await donor.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);

  // Donor registers approval vote
  await donor.getByLabel("Tu nombre o vivienda").fill("Casa 7 · Elena");
  await donor.getByLabel("Comentario breve (opcional)").fill("De acuerdo con Red Solar");
  await donor
    .getByRole("button", { name: "Registrar respaldo comunitario" })
    .click();
  await expect(donor.getByRole("status").first()).toContainText(
    "Respaldo registrado en vivo",
  );
  await expect(donor.locator(".campaignPage")).toContainText("1 de 5 respaldos");

  // Donor reports a $100 contribution (pending treasurer verification)
  await donor
    .getByLabel("Nombre o vivienda aportante")
    .fill("Casa 7 · Aporte solidario");
  await donor.getByLabel("Monto (USD)").fill("100");
  await donor.getByLabel("Referencia bancaria").fill("99887766");
  await donor
    .getByRole("button", { name: "Reportar aporte para verificación" })
    .click();
  await expect(donor.locator(".campaignPage")).toContainText(
    "Aporte reportado",
  );
  await donorCtx.close();

  // 3. Coordinator sees the pending pledge in /recaudacion and approves it -> balance rises $300 -> $400
  await coord.goto(base + "/recaudacion", { waitUntil: "networkidle" });
  await expect(coord.locator(".financeCard").first()).toContainText("99887766", {
    timeout: 12000,
  });
  await coord.getByRole("button", { name: /Aprobar y acreditar/ }).click();
  await expect(coord.locator(".balance")).toContainText("$400");

  // 4. Coordinator sees the vote and milestones in /acuerdos
  await coord.goto(base + "/acuerdos", { waitUntil: "networkidle" });
  await expect(coord.locator(".financeCard")).toContainText("Casa 7 · Elena");
  await expect(coord.locator(".financeCard")).toContainText("Anticipo y compra");

  await coordCtx.close();
  expect(errors).toEqual([]);
  console.log("Página pública /obra, votación, reporte/aprobación de aportes, hitos y Acta PDF correctos", base);
} finally {
  await browser.close();
}
