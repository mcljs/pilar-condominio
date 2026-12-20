import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const sections = readFileSync("docs/POSTULACION-MINCYT.md", "utf8")
  .split("---")[0]
  .split("\n## ")
  .slice(2);
const url = "https://pilar-condominio.vercel.app";
const fields = sections
  .map((section, i) => {
    const [title, t] = section.trim().split("\n\n");
    const limit = [null, 1000, 1000, 1000, 500, 1000][i];
    if (limit) assert.ok(t.length <= limit);
    return `<article><header><b>${title}</b><small>${t.length}${limit ? " / " + limit : ""}</small><button>Copiar</button></header><p>${t}</p></article>`;
  })
  .join("");
const html = `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pilar · Registro de proyecto</title><style>body{background:#f4f7f7;color:#193239;font:16px/1.6 system-ui;margin:auto;max-width:840px;padding:24px}h1{letter-spacing:-1px;line-height:1.2}header{display:flex;align-items:center;gap:14px}small{margin-left:auto;color:#5c7476}article{background:white;padding:22px;border:1px solid #dfebea;border-radius:14px;margin:16px 0}p{white-space:pre-wrap;margin-bottom:0}a{color:#087960;font-weight:600}button{border:0;border-radius:7px;padding:10px 15px;color:white;background:#087960;cursor:pointer;font-weight:bold}aside{border-left:4px solid #087960;padding-left:15px;margin:20px 0}</style><body><h1>Pilar · Registro de proyecto</h1><a href="${url}" target="_blank">Probar la demo</a>　 <a href="https://movimientodesarrolladores.mincyt.gob.ve/" target="_blank">Abrir registro del Mincyt ↗</a><aside>Selecciona <strong>Desarrollo de Software</strong> y <strong>Producto Mínimo Viable</strong>. Confirma si participas individualmente o en grupo. Completa las horas y los meses reales de desarrollo. El formulario muestra un máximo de 12 meses.</aside>${fields}<script>for(const b of document.querySelectorAll('button'))b.onclick=async()=>{const p=b.closest('article').querySelector('p');try{await navigator.clipboard.writeText(p.textContent);b.textContent='Copiado'}catch{const r=document.createRange();r.selectNodeContents(p);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='Usa ⌘C o Ctrl+C'}setTimeout(()=>b.textContent='Copiar',2700)}</script></body></html>`;
writeFileSync("docs/Registro-Mincyt.html", html);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto(pathToFileURL(resolve("docs/Registro-Mincyt.html")).href);
assert.equal(await page.locator("button").count(), 6);
const screenshot = readFileSync("docs/Pilar.png").toString("base64");
const logo = readFileSync("public/logo.svg", "utf8");
await page.setContent(
  `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Pilar · Propuesta de piloto</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;padding:41px 52px;color:#162e35;font:15px/1.44 Arial}header,footer{display:flex;align-items:center;gap:9px}header b{font-size:32px;letter-spacing:-1px}header span{margin-left:auto;color:#0c715e;font-weight:bold;letter-spacing:1px;font-size:12px}h1{font-size:34px;line-height:1.09;letter-spacing:-1.35px;max-width:620px;margin:23px 0 11px}p{margin:0;color:#40565c}img{width:100%;display:block;border:1px solid #dce5e5;border-radius:12px;margin:21px 0 0}figcaption{font-size:12px;color:#63777b;margin-top:6px}section{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin:20px 0}h2{font-size:18px;letter-spacing:-.3px;margin:0 0 5px}section p{font-size:14px}footer{border-top:1px solid #b4cfca;padding-top:14px;justify-content:space-between;font-size:14px;color:#587070}a{font-weight:bold;color:#0a745e;text-decoration:none}
</style></head><body>
<header>${logo}<b>Pilar</b><span>DESARROLLO DE SOFTWARE　 /　 MVP</span></header>
<h1>¿Cuánto falta para ejecutar la obra?</h1>
<p>Pilar compara cotizaciones con el alcance acordado, organiza respuestas de proveedores y prepara una ficha de financiamiento con el costo, los fondos reunidos y los puntos pendientes.</p>
<img src="data:image/png;base64,${screenshot}"><figcaption>MVP disponible en móvil y escritorio. Los cuatro casos de inicio usan datos ficticios.</figcaption>
<section><div><h2>Ocho luminarias para una calle</h2><p>Una oferta de USD 1.000 sube a USD 1.180 al sumar la instalación en altura. La alternativa cuesta USD 1.140. Con USD 300 reunidos, la comunidad documenta una brecha de USD 840 e identifica las condiciones por confirmar.</p></div><div><h2>Qué financiaría el piloto</h2><p>Proponemos 12 semanas para incorporar cuentas, permisos y trazabilidad, y probar el flujo con tres comunidades por convocar. La meta es reducir en 30 % el tiempo de preparación, con repartos que coincidan al centavo con cada presupuesto.</p></div></section>
<footer><a href="${url}">Probar Pilar　↗　pilar-condominio.vercel.app</a><span>Venezuela　 /　 Diciembre de 2026</span></footer>
</body></html>`,
  { waitUntil: "networkidle" },
);
await page.pdf({
  path: "docs/Pilar-propuesta.pdf",
  preferCSSPageSize: true,
  printBackground: true,
});
await browser.close();
