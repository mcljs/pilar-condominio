import test from "node:test";
import assert from "node:assert/strict";
import { sample, extract } from "../src/review.ts";
import { validate, blank } from "../src/model.ts";
import {
  inspect,
  record,
  saveOffer,
  receive,
  invitation,
  readInvite,
  packageTexts,
  draft,
} from "../src/inspection.ts";

test("Cada exclusión conserva su propia fuente y decisión", () => {
  let f = sample(0);
  const first = f.quotes[0];
  first.sourceText = "Total $780\f\nNo incluye traslado ni instalación.";
  first.clarification = "Solo confirmaron el flete.";
  const point = (id: string) =>
    inspect(f, f.quotes[0]).items.find((i) => i.id === id)!;
  assert.equal(point("traslado").evidence?.ref, "Pág. 2 · línea 2");
  f = record(f, first, "traslado", "respuesta", "Cuesta 20 dólares");
  assert.equal(point("traslado").status, "Por verificar");
  f = record(f, f.quotes[0], "traslado", "verificar", "Confirmación en correo");
  assert.equal(point("instalacion").status, "Pendiente");
  assert.equal(point("traslado").status, "Verificado");
  f = record(f, f.quotes[0], "traslado", "reabrir", "Nueva condición");
  assert.equal(point("traslado").status, "Reabierto");
  assert.equal(point("traslado").log.length, 3);
  assert.throws(() => record(f, f.quotes[0], "traslado", "verificar", " "));
});
test("Segunda ronda invalida decisiones, muestra diferencias y conserva el original", () => {
  let f = sample(0);
  f = record(f, f.quotes[0], "traslado", "verificar", "Incluido en el extra");
  const q = f.quotes[0];
  f = saveOffer(f, {
    ...q,
    note: "",
    clarification: "",
    sourceText: "Total $780. Incluye traslado. Sin instalación.",
  });
  const r = inspect(f, f.quotes[0]);
  assert.equal(r.round, 2);
  assert.equal(
    r.items.find((x) => x.id === "traslado")?.status,
    "Por verificar",
  );
  assert.equal(
    r.items.find((x) => x.id === "traslado")?.previous?.status,
    "Verificado",
  );
  assert.equal(f.quotes[0].history?.[0].sourceText, q.sourceText);
  assert.ok(r.pending.some((x) => x.id === "instalacion"));
  assert.equal(saveOffer(f, f.quotes[0]), f);
});
test("La invitación excluye precios y terceros. No se acepta otra ronda ni una respuesta repetida", () => {
  let f = sample(0);
  const q = f.quotes[1];
  q.ticket = crypto.randomUUID();
  const t = invitation(f, q);
  assert.doesNotMatch(JSON.stringify(t), /Cedros|920|Norte|Valle/);
  assert.equal(
    readInvite(encodeURIComponent(JSON.stringify(t))).questions.length,
    t.ids.length,
  );
  const raw = JSON.stringify({ ...t, answers: { vigencia: "30 días" } });
  const changed = saveOffer(f, { ...q, days: 9 });
  assert.throws(() => receive(changed, changed.quotes[1], raw));
  assert.throws(() =>
    receive(f, q, JSON.stringify({ ...t, answers: { importe: "hack" } })),
  );
  f = receive(f, q, raw);
  assert.throws(() => receive(f, f.quotes[1], raw));
  assert.match(draft(f), /vigencia/);
  assert.doesNotMatch(packageTexts(f, q)["01-consulta.txt"], /Norte|780/);
});
test("Los puntos técnicos se separan y un fondo global no implica reparto individual", () => {
  const f = blank("x", "Sector", "Caracas");
  f.job = "Alumbrado";
  const file = saveOffer(f, sample(1).quotes[0]);
  const q = file.quotes[0];
  const r = inspect(file, q);
  assert.equal(r.technical[0].id, "proteccion");
  assert.throws(() => record(file, q, "proteccion", "respuesta", "listo"));
  assert.match(draft(file), /sin reparto individual/);
  assert.throws(() => validate({ ...file, units: [{ name: "A", bp: 10000 }] }));
  assert.equal(extract("Vigencia 15 días. Plazo 3 días.").days, "3");
  assert.equal(
    inspect({ ...file, job: "Drenajes" }, q).category,
    "Drenajes y tuberías",
  );
  assert.equal(inspect({ ...file, job: "Grietas en columna" }, q).kind, 3);
});

import { addRequirements, linesFrom } from "../src/scope.ts";
import { funding } from "../src/funding.ts";
test("Contrasta un pliego privado con todas las ofertas sin enviar condiciones internas", () => {
  const entries = linesFrom(
    "Encabezado\fGarantía de seis meses PRIVADA",
    "pliego.pdf",
  );
  assert.match(entries[1].source, /pág. 2/);
  const f = addRequirements(sample(0), [entries[1]]);
  for (const q of f.quotes) {
    const r = inspect(f, q);
    assert.equal(r.items.at(-1)?.open, true);
    assert.match(r.items.at(-1)?.evidence?.text ?? "", /Garantía/);
    assert.equal(r.items.at(-1)?.owner, "equipo");
    assert.doesNotMatch(packageTexts(f, q)["01-consulta.txt"], /PRIVADA/);
  }
  assert.throws(() => addRequirements(f, [entries[1]]));
  assert.doesNotMatch(draft(f), /PRIVADA/);
  assert.doesNotMatch(JSON.stringify(funding(f)), /PRIVADA/);
});
test("La ficha calcula el saldo sin divulgar pagos, nombres de proveedores o textos de acuerdos", () => {
  const f = sample(0);
  f.payments = [{ unit: "01", cents: 1000, date: f.date, ref: "privada" }];
  f.notes = [
    {
      id: "a",
      source: "acuerdo",
      title: "reserva",
      body: "secreto",
      date: f.date,
    },
  ];
  const view = JSON.stringify(funding(validate(f)));
  assert.match(view, /910/);
  assert.doesNotMatch(view, /privada|secreto|Hidro Norte|Bombas del Valle/);
});
test("Una corrección no verificada sigue pendiente en rondas posteriores", () => {
  let f = sample(0);
  f = saveOffer(f, {
    ...f.quotes[1],
    sourceText: "Incluye pruebas. Total $920.",
  });
  f = saveOffer(f, { ...f.quotes[1], days: 8 });
  assert.equal(
    inspect(f, f.quotes[1]).items.find((i) => i.id === "prueba")?.status,
    "Por verificar",
  );
});
