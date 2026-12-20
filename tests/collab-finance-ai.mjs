import { chromium, expect } from "@playwright/test";

const base = process.env.URL || "http://127.0.0.1:5193";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];

try {
  // User A creates a synced room from Alumbrado demo
  const ctxA = await browser.newContext({
    viewport: { width: 1360, height: 920 },
  });
  const pageA = await ctxA.newPage();
  pageA.on("pageerror", (e) => errors.push("A: " + e.message));
  pageA.setDefaultTimeout(12000);

  await pageA.goto(base, { waitUntil: "networkidle" });
  await pageA.getByRole("button", { name: /Alumbrado de una calle/ }).click();
  await expect(pageA.locator(".aiPanel")).toContainText("Análisis autónomo con IA");

  // Open AI config drawer and verify BYOK controls render cleanly
  await pageA.getByRole("button", { name: "Configurar IA" }).click();
  await expect(pageA.getByLabel(/Proveedor de IA/)).toBeVisible();
  await pageA.getByRole("button", { name: "Configurar IA" }).click();

  // Create synced room
  await pageA.getByRole("button", { name: /Colaborar/ }).click();
  await pageA.getByLabel("Tu nombre en el equipo").fill("Ana · Junta");
  await pageA.getByRole("button", { name: "Guardar identidad" }).click();
  await pageA
    .getByRole("button", { name: "Activar colaboración sincronizada" })
    .click();
  const inviteInput = pageA.getByLabel("Enlace de invitación", { exact: true });
  await expect(inviteInput).toBeVisible();
  const inviteUrl = await inviteInput.inputValue();
  expect(inviteUrl).toContain("?sala=PIL-");
  expect(inviteUrl).toContain("#k=");
  await pageA.getByRole("button", { name: "Cerrar" }).click();

  // User B joins the same synced room in a separate isolated browser context
  const ctxB = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const pageB = await ctxB.newPage();
  pageB.on("pageerror", (e) => errors.push("B: " + e.message));
  pageB.setDefaultTimeout(12000);

  await pageB.goto(inviteUrl, { waitUntil: "networkidle" });
  await expect(pageB.getByRole("button", { name: /Sala v1/ })).toBeVisible();

  // User B switches selected quote -> pushes v2
  await pageB.getByRole("button", { name: "Elegir este presupuesto" }).first().click();
  await expect(pageB.getByRole("button", { name: /Sala v2/ })).toBeVisible();

  // User A automatically receives v2 via live polling
  await expect(pageA.getByRole("button", { name: /Sala v2/ })).toBeVisible({
    timeout: 12000,
  });

  // Live direct provider submission into the synced room (v2 -> v3)
  await pageA.getByRole("link", { name: /Revisar alcance/ }).first().click();
  await pageA.getByRole("button", { name: "Consultar al proveedor" }).click();
  await pageA.getByRole("button", { name: "Preparar enlace de respuesta" }).click();
  const supplierUrl = await pageA
    .getByRole("link", { name: /Abrir formulario/ })
    .getAttribute("href");
  expect(decodeURIComponent(supplierUrl)).toContain('"room":"PIL-');

  const ctxP = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const pageP = await ctxP.newPage();
  pageP.on("pageerror", (e) => errors.push("P: " + e.message));
  await pageP.goto(supplierUrl, { waitUntil: "networkidle" });
  await pageP.getByLabel("Instalación").fill("Incluye grúa, fijaciones y cableado completo.");
  await pageP.getByRole("button", { name: "Preparar respuestas" }).click();
  await pageP
    .getByRole("button", { name: /Enviar directo al equipo/ })
    .click();
  await expect(pageP.getByRole("status").first()).toContainText(
    "Respuestas enviadas en vivo",
  );
  await ctxP.close();

  // User A sees room bumped to v4 automatically with supplier answer
  await expect(pageA.getByRole("button", { name: /Sala v4/ })).toBeVisible({
    timeout: 12000,
  });

  // Financial integration: Live BCV rate + Pago Móvil SMS + Live ViPPO API
  await pageA.getByRole("link", { name: /Continuar con/ }).click();
  await pageA.getByRole("button", { name: /Consultar tasa BCV en vivo/ }).click();
  await expect(pageA.locator(".splitGrid")).toContainText("BCV Oficial", {
    timeout: 12000,
  });

  await pageA.goto(base + "/recaudacion", { waitUntil: "networkidle" });
  await pageA.getByLabel("Teléfono afiliado").fill("04141234567");
  await pageA.getByLabel("RIF o Cédula (solo números)").fill("301234567");
  await pageA.getByRole("button", { name: "Guardar cuenta Pago Móvil" }).click();
  await expect(pageA.locator(".accountSummary")).toContainText("04141234567");

  // Prepare real Banesco 2846 SMS draft
  await pageA.getByRole("button", { name: "Preparar borrador SMS" }).click();
  await expect(pageA.locator(".smsPreview")).toContainText("Enviar SMS al 2846");
  await expect(pageA.locator(".smsPreview code")).toContainText("04141234567 J 301234567");

  // Probe live ViPPO API
  await pageA.getByRole("button", { name: "Probar API ViPPO" }).click();
  await expect(pageA.locator(".vippoStatus")).toContainText("bancos venezolanos", {
    timeout: 15000,
  });

  await ctxB.close();
  await ctxA.close();
  expect(errors).toEqual([]);
  console.log("Sincronización en vivo, proveedor directo, BCV, SMS, ViPPO e IA correctos", base);
} finally {
  await browser.close();
}
