import { chromium } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const folder = await mkdtemp(join(tmpdir(), "video-pilar-"));
const size = { width: 1536, height: 1080 };
const b = await chromium.launch({ channel: "chrome" });
const page = await b.newPage({
  viewport: size,
  recordVideo: { dir: folder, size },
});
const url = process.env.URL || "http://127.0.0.1:5193";
const wait = (ms) => page.waitForTimeout(ms);
const video = page.video();
try {
  await page.goto(url, { waitUntil: "networkidle" });
  const offset = (await page.evaluate(() => performance.now())) / 1000;
  await page.evaluate(() => {
    document.getElementById("root").style.zoom = "0.91";
    const caption = document.createElement("div");
    caption.id = "demo-caption";
    caption.style.cssText =
      'pointer-events:none;position:fixed;bottom:0;left:0;right:0;height:81px;background:#092e31;color:white;z-index:9999;padding:0 44px;font:500 23px "Inter Variable";display:flex;align-items:center;gap:24px;letter-spacing:-.3px;box-shadow:0 0 25px #18384820';
    document.body.append(caption);
    const cursor = document.createElement("div");
    cursor.id = "cursor";
    cursor.style.cssText =
      "opacity:0;position:fixed;pointer-events:none;background:#0b977a53;border:2px solid #0b977a;border-radius:50%;height:32px;width:32px;z-index:99999;transition:all .48s ease-in-out;left:600px;top:390px";
    document.body.append(cursor);
  });
  const cap = (title, sub) =>
    page.evaluate(
      ([title, sub]) => {
        const c = document.querySelector("#demo-caption");
        document.body.append(c);
        const label = document.createElement("b");
        label.style.cssText =
          "font-size:16px;letter-spacing:1.4px;text-transform:uppercase;color:#79e6c3;border-right:1px solid #4f7772;padding-right:24px";
        label.textContent = title;
        c.replaceChildren(label, sub);
      },
      [title, sub],
    );
  const click = async (loc) => {
    const box = await loc.boundingBox();
    await page.evaluate(
      ({ x, y, width, height }) =>
        Object.assign(document.querySelector("#cursor").style, {
          opacity: "1",
          left: x + width / 2 - 16 + "px",
          top: y + height / 2 - 16 + "px",
        }),
      box,
    );
    await wait(660);
    await loc.click();
    await wait(170);
    await page.evaluate(
      () => (document.querySelector("#cursor").style.opacity = "0"),
    );
  };
  await cap(
    "Pilar",
    "La bomba del edificio falló. ¿Cuál presupuesto conviene y cuánto paga cada vecino?",
  );
  await wait(4200);
  await page
    .locator(".composer textarea")
    .pressSequentially("La bomba se dañó y 20 apartamentos están sin agua.", {
      delay: 40,
    });
  await cap(
    "01 / Problema",
    "La junta empieza con el mensaje de un vecino. Veamos el ejemplo de la bomba.",
  );
  await wait(3200);
  await click(page.locator(".exampleCard").first());
  await cap(
    "02 / Comparación",
    "Dos ofertas. Una parece más barata, pero deja fuera el traslado y la instalación.",
  );
  await wait(4100);
  await click(page.getByText("Ver cambios del precio"));
  await cap(
    "03 / Aclaración",
    "Al sumar USD 260 de adicionales, la oferta de USD 780 sube a USD 1.040.",
  );
  await wait(4400);
  await click(page.getByText("Ver cambios del precio"));
  await cap(
    "04 / Decisión",
    "La segunda cuesta USD 920 con ambos servicios. El edificio ahorra USD 120.",
  );
  await wait(3900);
  await click(page.getByText("Calcular aportes"));
  await cap(
    "05 / Aportes",
    "En partes iguales son USD 46 por apartamento. La junta puede cargar las alícuotas reales.",
  );
  await wait(4400);
  await click(page.getByText("Ver calendario de cuotas"));
  await cap(
    "06 / Simulación",
    "Si se financian los materiales, el edificio pagaría USD 518 al inicio y tres cuotas de USD 134.",
  );
  await wait(4900);
  await click(page.getByText("Ver calendario de cuotas"));
  await click(page.getByText("Preparar propuesta"));
  await cap(
    "07 / Asamblea",
    "La junta revisa el mensaje de WhatsApp y guarda el expediente para sus archivos.",
  );
  await wait(4100);
  const pending = page.waitForEvent("download");
  await click(page.getByText("Descargar expediente PDF"));
  await pending;
  await wait(1300);
  const dest = await page
    .getByText("Probar enlace de vecino")
    .getAttribute("href");
  await page.evaluate((url) => {
    history.pushState({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, dest);
  await page
    .getByText("Calcula tu aporte", { exact: true })
    .waitFor({ timeout: 2500 })
    .catch(async () => {
      await page.evaluate((url) => {
        const frame = document.createElement("iframe");
        frame.style.cssText =
          "position:fixed;inset:0;width:100%;height:100%;border:0;background:white;z-index:30";
        frame.src = url;
        document.body.append(frame);
      }, dest);
    });
  await cap(
    "08 / Vecino",
    "El vecino abre el enlace sin registrarse. La calculadora no comparte los abonos de otros.",
  );
  await wait(2600);
  const input = (await page.locator("iframe").count())
    ? page.frameLocator("iframe").locator("input")
    : page.locator("input");
  await input.fill("4,5");
  await cap(
    "08 / Vecino",
    "Con una alícuota del 4,5 %, le corresponderían USD 41,40.",
  );
  await wait(3900);
  await cap("Pilar", "Prueba el ejemplo en pilar-condominio.vercel.app");
  await wait(3200);
  await page.close();
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-ss",
    String(offset),
    "-i",
    await video.path(),
    "-c:v",
    "libx264",
    "-crf",
    "17",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "docs/Pilar-demo.mp4",
  ]);
} finally {
  await b.close();
}
