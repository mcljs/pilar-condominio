import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  readFile,
  writeFile,
  symlink,
  rm,
  copyFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { PDFDocument } from "pdf-lib";
import { unzipSync } from "fflate";
import { validate } from "../src/model.ts";
test("MCP operativo por stdio, revisión humana, lectura de PDF, persistencia y exportación", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilar-mcp-"));
  let accept = false;
  async function connect() {
    const c = new Client(
      { name: "equipo", version: "1" },
      { capabilities: { elicitation: { form: {} } } },
    );
    c.setRequestHandler(ElicitRequestSchema, async () =>
      accept
        ? { action: "accept", content: { respaldo: "Informe técnico 23" } }
        : { action: "decline" },
    );
    await c.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          "--experimental-strip-types",
          resolve("mcp.ts"),
          "--workspace",
          dir,
        ],
      }),
    );
    return c;
  }
  let client = await connect();
  async function call(
    name: string,
    args: Record<string, unknown> = {},
    error = false,
  ) {
    const r = await client.callTool({ name, arguments: args });
    const content = r.content as { text: string }[];
    assert.equal(
      Boolean(r.isError),
      error,
      name + " " + content[0].text.slice(0, 150),
    );
    return error ? content[0].text : JSON.parse(content[0].text);
  }
  try {
    assert.equal((await client.listTools()).tools.length, 32);
    assert.equal((await client.listPrompts()).prompts.length, 3);
    assert.ok(
      (await client.readResource({ uri: "pilar://guia" })).contents.length,
    );
    const initial = await call("crear_expediente", {
      nombre: "Sector Norte",
      obra: "Ascensor",
      lugar: "Caracas",
    });
    const expediente = initial.expediente;
    const doc = await PDFDocument.create();
    doc.addPage().drawText("Total $300");
    doc.addPage().drawText("No incluye programacion");
    await writeFile(join(dir, "entrada", "uno.pdf"), await doc.save());
    await symlink(
      join(dir, "entrada", "uno.pdf"),
      join(dir, "entrada", "link.pdf"),
    );
    await call("extraer_cotizacion", { archivo: "link.pdf" }, true);
    await call("extraer_cotizacion", { archivo: "../uno.pdf" }, true);
    assert.equal(
      (await call("extraer_cotizacion", { archivo: "uno.pdf" })).sugerencias
        .price,
      "300",
    );
    const args = {
      expediente,
      version: 1,
      archivo: "uno.pdf",
      proveedor: "Vertical",
      base: "300",
      materiales: "200",
      manoDeObra: "100",
      adicionales: "0",
      dias: 5,
    };
    const { oferta } = await call("guardar_cotizacion", args);
    assert.match(await call("guardar_cotizacion", args, true), /versión/);
    const source = await call("consultar_fuente", { expediente, pagina: 2 });
    assert.match(source.datos[0].text, /programacion/);
    const obs = { expediente, oferta, punto: "programacion" };
    await call("registrar_respuesta", {
      ...obs,
      version: 2,
      respuesta: "Se agrega sin costo",
    });
    const request = { ...obs, version: 3, accion: "verificar" };
    assert.equal(
      (await call("pedir_revision_humana", request)).guardado,
      false,
    );
    accept = true;
    assert.equal((await call("pedir_revision_humana", request)).version, 4);
    await client.close();
    client = await connect();
    assert.equal((await call("listar_expedientes"))[0].version, 4);
    const second = await call("guardar_cotizacion", {
      ...args,
      oferta,
      version: 4,
      adicionales: "50",
    });
    assert.equal(second.ronda, 2);
    assert.equal(
      (await call("comparar_rondas", { expediente })).datos.length,
      2,
    );
    assert.equal(
      (await call("inspeccionar_oferta", { expediente })).datos.puntos.find(
        (x: { id: string }) => x.id === "programacion",
      ).status,
      "Pendiente",
    );
    assert.equal(
      (
        await call("simular_materiales", {
          expediente,
          inicial: 50,
          cuotas: 2,
          intervaloDias: 30,
        })
      ).datos.hoyConOtrosGastos,
      "$250",
    );
    await call("definir_porcentajes", {
      expediente,
      version: 5,
      filas: "A;40\nB;60",
    });
    assert.equal(
      (await call("aporte", { expediente, apartamento: "A" })).datos.aporte,
      "$140",
    );
    for (const formato of ["json", "pdf", "revision", "ficha"]) {
      const { archivo } = await call("exportar_expediente", {
        expediente,
        version: 6,
        formato,
      });
      const bytes = await readFile(join(dir, archivo));
      if (formato === "json")
        assert.equal(
          validate(JSON.parse(bytes.toString())).quotes[0].history?.length,
          1,
        );
      if (formato === "ficha")
        assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
      if (formato === "pdf")
        assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 2);
      if (formato === "revision")
        assert.equal(Object.keys(unzipSync(bytes)).length, 5);
    }
    await copyFile("docs/ejemplo.json", join(dir, "entrada", "copia.json"));
    const copy = await call("importar_expediente", { archivo: "copia.json" });
    await call("exportar_expediente", {
      expediente: copy.expediente,
      version: 1,
      formato: "pdf",
    });
  } finally {
    await client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
