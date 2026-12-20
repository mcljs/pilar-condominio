import test from "node:test";
import assert from "node:assert/strict";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  validate,
  example,
  split,
  parseUnits,
  equal,
  breakdown,
  schedule,
  readTrace,
} from "../src/model.ts";
test("La demo cuadra", () => {
  const { cost, paid, percent, rows } = breakdown(validate(example()));
  assert.deepEqual(
    [cost, paid, percent, rows.length],
    [1245000, 498000, 40, 24],
  );
});
test("Los centavos se conservan con hasta 500 viviendas", () => {
  for (const k of [1, 2, 3, 19, 24, 67, 500])
    for (const n of [0, 1, 17, 505, 120047, 20000000000])
      assert.equal(
        split(n, equal(k)).reduce((a, b) => a + b.amount, 0),
        n,
      );
});
test("El residuo se asigna por mayor resto y orden estable", () => {
  assert.deepEqual(
    split(5, parseUnits("A;33,33\nB;33.33\nC;33.34")).map((r) => r.amount),
    [2, 1, 2],
  );
});
test("Rechaza sumas y formatos inválidos", () => {
  for (const input of [
    "A;99",
    "A;50\na;50",
    "A;50.001\nB;49.999",
    "A;-1\nB;101",
    "A;100\nB;0",
  ])
    assert.throws(() => parseUnits(input));
});
test("Recalcula importes al cambiar de proveedor", () => {
  const f = example();
  f.selected = "2";
  const b = breakdown(validate(f));
  assert.equal(b.cost, 1380000);
  assert.equal(b.rows[0].amount, 55200);
});
test("Impide sobreabonos y cruces con viviendas eliminadas", () => {
  const f = example();
  f.payments[0].cents = 480000;
  assert.throws(() => validate(f));
  f.payments[0].unit = "XYZ";
  assert.throws(() => validate(f));
});
test("Cada plan cubre exactamente los materiales", () => {
  for (const initial of [0, 15, 25, 40, 99, 100])
    for (const count of [1, 3, 8, 48])
      assert.equal(
        schedule(5599, { ...example().plan, initial, count }).reduce(
          (a, b) => a + b,
        ),
        5599,
      );
});
test("Importa amplitudes y rechaza series inválidas", () => {
  assert.deepEqual(readTrace("0.22\n-1.7\n0"), [0.22, -1.7, 0]);
  for (const bad of ["0", "a,b", "Infinity,1", Array(5001).fill(0).join(",")])
    assert.throws(() => readTrace(bad));
});
test("MCP lee un solo JSON por stdio y devuelve el aporte sin datos del recibo", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilar-"));
  const file = join(dir, "ejemplo.json");
  const client = new Client({ name: "prueba", version: "1" });
  try {
    await writeFile(file, JSON.stringify(example()));
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["--experimental-strip-types", resolve("mcp.ts"), file],
      }),
    );
    const { tools } = await client.listTools();
    assert.equal(tools.length, 15);
    assert.ok(tools.every((t) => t.annotations?.readOnlyHint));
    for (const [name, value] of [
      ["resumen", "12.450"],
      ["comparar_presupuestos", "Andina"],
      ["aporte", "415"],
      ["revisar_ofertas", "pendientes"],
    ]) {
      const r = await client.callTool({
        name,
        arguments: name === "aporte" ? { apartamento: "1A" } : {},
      });
      assert.ok(JSON.stringify(r.content).includes(value));
      assert.ok(!JSON.stringify(r.content).includes("Demo 1"));
    }
  } finally {
    await client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
