import test from "node:test";
import assert from "node:assert/strict";
import {
  amount,
  analysis,
  extract,
  proposal,
  review,
  sample,
  suggestion,
  requestQuote,
} from "../src/review.ts";
import { breakdown, validate, equal } from "../src/model.ts";
test("Recupera tipo de reparación y número de apartamentos sin diagnosticar", () => {
  assert.deepEqual(suggestion("Somos 44 apartamentos y no sube el agua."), {
    title: "Bomba de agua",
    count: 44,
  });
  assert.equal(
    suggestion("Grietas después del sismo").title,
    "Daños por sismo",
  );
  assert.equal(suggestion("Se rompió el motor del ascensor 23").count, "");
  assert.match(requestQuote(sample(2)), /m²/);
});
test("Distingue decimales de miles en mensajes", () => {
  for (const s of ["1.200,50", "1,200.50", "1200.50", "1200,50"])
    assert.equal(amount(s), 120050);
  assert.equal(amount("1.200"), 120000);
  for (const input of ["abc", "-4", "5,5678", "2.33.44"])
    assert.throws(() => amount(input));
});
test("Detecta totales, plazos y datos por aclarar sin convertir bolívares automáticamente", () => {
  const q = extract(
    "Proveedor: Mario\nMateriales $44. Mano de obra 15,25 USD. Plazo 10 días. Total $59,25.",
  );
  assert.equal(q.price, "59.25");
  assert.equal(q.days, "10");
  assert.equal(q.labor, "15.25");
  assert.equal(q.name, "Mario");
  assert.equal(extract("Total 5500 Bs.").price, "");
  const raw = { ...sample(0).quotes[0], clarification: "" };
  assert.match(review(raw).questions[0], /traslado/);
  assert.equal(
    review({ ...raw, clarification: "Se agregan $260" }).questions.length,
    0,
  );
});
test("Compara el costo completo, conserva los centavos y muestra los faltantes", () => {
  const f = validate(sample(0));
  assert.match(analysis(f), /120 menos/);
  assert.equal(breakdown(f).rows[0].amount, 4600);
  f.selected = "a";
  assert.equal(breakdown(f).cost, 104000);
  f.quotes[0].clarification = "";
  assert.match(analysis(f), /aclarar/);
  assert.match(proposal(f), /Por confirmar/);
});
test("Con partes iguales se reparten los centavos directamente", () => {
  for (const n of [3, 7, 17, 381, 499]) {
    const f = { ...sample(0), units: equal(n) };
    const { cost, rows } = breakdown(validate(f));
    assert.equal(
      rows.reduce((a, b) => a + b.amount, 0),
      cost,
    );
    assert.ok(rows[0].amount - rows.at(-1)!.amount <= 1);
  }
});
test("Los JSON importados no admiten fotos externas ni identificadores de presupuesto duplicados", () => {
  const f = sample(1);
  f.damages[0].image = "https://invalid.example/image.jpg";
  assert.throws(() => validate(f));
  f.damages[0].image = "";
  f.quotes[0].id = "b";
  assert.throws(() => validate(f));
});
test("El borrador para vecinos no copia el chat, los reportes ni referencias privadas", () => {
  const f = sample(2);
  f.payments = [{ cents: 10, unit: "01", ref: "REF_PRIVADA", date: f.date }];
  f.damages[0].note = "INFORME_PRIVADO";
  f.notes = [
    {
      title: "CHAT_PRIVADO",
      body: "PRIVADO",
      source: "Junta",
      date: f.date,
      id: "x",
    },
  ];
  assert.doesNotMatch(proposal(f), /PRIVAD/);
});
