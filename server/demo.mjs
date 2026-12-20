import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve, join } from "node:path";
const root = resolve(".pilar");
await mkdir(root, { recursive: true, mode: 0o700 });
const work = await mkdtemp(join(root, "demo-"));
const client = new Client({ name: "pilar-demo", version: "0.3.0" });
async function call(name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  if (response.isError) throw Error(response.content[0].text);
  return JSON.parse(response.content[0].text);
}
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "--experimental-strip-types",
        fileURLToPath(new URL("../mcp.ts", import.meta.url)),
        "--workspace",
        work,
      ],
    }),
  );
  const { expediente, version } = await call("crear_ejemplo", {
    caso: "alumbrado",
  });
  console.log("\nPilar · Obra ficticia de alumbrado\n");
  for (const offer of (await call("comparar_presupuestos", { expediente }))
    .datos) {
    console.log(
      offer.proveedor,
      offer.total,
      "·",
      offer.pendientes,
      "pendientes",
    );
    const rounds = (
      await call("comparar_rondas", { expediente, oferta: offer.oferta })
    ).datos;
    for (const r of rounds)
      console.log(
        "  Ronda",
        r.ronda,
        r.total,
        r.cambios.map((c) => c.title).join(", "),
      );
  }
  const memo = (await call("evaluar_expediente", { expediente })).datos;
  console.log("\n" + memo.resumen[1].body);
  const analysis = (await call("inspeccionar_oferta", { expediente })).datos;
  console.log(analysis.siguiente);
  for (const item of analysis.puntos.filter((x) => x.open))
    console.log("•", item.owner, "·", item.question);
  console.log("\nBorradores para revisar. No se ha enviado ninguna solicitud.");
  for (const formato of ["ficha", "revision", "json", "pdf"]) {
    const { archivo } = await call("exportar_expediente", {
      expediente,
      version,
      formato,
    });
    console.log(join(work, archivo));
  }
} finally {
  await client.close();
}
