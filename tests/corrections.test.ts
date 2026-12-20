import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../src/review.ts";
import { inspect, record } from "../src/inspection.ts";
import {
  backcheck,
  checkedLetter,
  checkReply,
  demoText,
  issueLetter,
  locateCitation,
  makeReply,
  precheck,
  saveReply,
  suggestedPoints,
} from "../src/corrections.ts";
import { letterPdf, precheckPdf, responsePdf } from "../src/letter-pdf.ts";

async function readPdfAttachment(bytes: Uint8Array, name: string) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdf.getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const doc = await task.promise;
    const attachments = await doc.getAttachments();
    const entry =
      attachments instanceof Map
        ? attachments.get(name)
        : (attachments as Record<string, { content?: Uint8Array | null }> | null)?.[name];
    assert.ok(entry, `Attachment ${name} must exist in PDF`);
    const content = entry.content ?? (await doc.getAttachmentContent(name));
    assert.ok(content, `Attachment ${name} must have content`);
    return JSON.parse(new TextDecoder().decode(content));
  } finally {
    await task.destroy();
  }
}

test("numeric requirement comparison distinguishes 6 meses vs minimum 12 meses", () => {
  const f = sample(5);
  const norte = f.quotes.find((q) => q.id === "norte")!;
  const sur = f.quotes.find((q) => q.id === "sur")!;
  const reqId = f.requirements![0].id;

  const norteItem = inspect(f, norte).items.find((x) => x.id === reqId)!;
  const surItem = inspect(f, sur).items.find((x) => x.id === reqId)!;

  assert.match(norteItem.finding, /Diferencia · 6 meses frente a un mínimo de 12/);
  assert.match(surItem.finding, /Valor compatible · 12 meses frente a un mínimo de 12/);
});

test("full CrossBeam loop: issue letter PDF -> precheck -> response PDF -> import -> backcheck & verify", async () => {
  const f = sample(5);
  const sur = f.quotes.find((q) => q.id === "sur")!;
  const pts = suggestedPoints(f, sur).filter((p) => p.selected);
  assert.ok(pts.some((p) => p.rule === "vigencia"));

  // 1. Issue formal correction letter for Round 1
  const withLetter = issueLetter(
    f,
    sur,
    pts.map((p) => ({ rule: p.rule, request: p.request })),
  );
  const q1 = withLetter.quotes.find((q) => q.id === "sur")!;
  assert.equal(q1.letters?.length, 1);
  const letter = q1.letters![0];

  // Duplicate letter for the same round is rejected
  assert.throws(() =>
    issueLetter(withLetter, q1, [{ rule: "vigencia", request: "¿Vigencia?" }]),
  );

  // 2. Render Correction Letter PDF and round-trip embedded pilar-carta.json
  const cartaBytes = await letterPdf(letter);
  const extractedLetter = checkedLetter(
    await readPdfAttachment(cartaBytes, "pilar-carta.json"),
  );
  assert.equal(extractedLetter.id, letter.id);
  assert.equal(extractedLetter.round, 1);

  // 3. Supplier runs precheck against the extracted letter
  const updatedSource =
    sur.sourceText! + "\nVigencia de la oferta: 30 días calendario.";
  const pre = precheck(updatedSource, extractedLetter.kind, extractedLetter);
  assert.equal(pre.items[0].number, 1);
  assert.equal(pre.items[0].id, "vigencia");
  assert.equal(pre.items[0].finding, "Mencionado");
  assert.match(pre.items[0].evidence?.ref || "", /^Pág\. 1 · línea 3$/);

  const prePdfBytes = await precheckPdf(pre, extractedLetter);
  assert.ok(prePdfBytes.byteLength > 1000);

  // 4. Supplier generates Response PDF with embedded pilar-respuesta.json
  const reply = makeReply(extractedLetter, updatedSource, {
    vigencia: "Confirmamos vigencia de 30 días en línea 3 de la nueva oferta.",
  });
  const respBytes = await responsePdf(extractedLetter, reply);
  const extractedReply = checkReply(
    await readPdfAttachment(respBytes, "pilar-respuesta.json"),
    q1,
  );
  assert.equal(extractedReply.id, letter.id);

  // 5. Community imports Response PDF -> bumps to Round 2 + records answers
  const afterImport = saveReply(
    withLetter,
    { ...q1, sourceText: extractedReply.source },
    extractedReply,
  );
  const q2 = afterImport.quotes.find((q) => q.id === "sur")!;
  assert.equal(q2.history?.length, 1);

  // 6. Back-check compares Round 1 letter against Round 2 revised offer
  const checkBefore = backcheck(afterImport, q2, letter);
  assert.equal(checkBefore.round, 1);
  assert.equal(checkBefore.currentRound, 2);
  assert.equal(checkBefore.verified, 0);
  assert.equal(checkBefore.points[0].state, "Por verificar");
  assert.match(checkBefore.points[0].current?.ref || "", /^Pág\. 1 · línea 3$/);

  // 7. Reviewer marks the point verified
  const verifiedCase = record(
    afterImport,
    q2,
    "vigencia",
    "verificar",
    "Verificado en Pág. 1 línea 3 del PDF actualizado.",
  );
  const qVerified = verifiedCase.quotes.find((q) => q.id === "sur")!;
  const checkAfter = backcheck(verifiedCase, qVerified, letter);
  assert.equal(checkAfter.verified, 1);
  assert.equal(checkAfter.points[0].state, "Verificado");

  // 8. Demo text precheck and citation locator work
  const demoCheck = precheck(demoText, 5);
  assert.equal(demoCheck.pages.length, 2);
  assert.equal(
    locateCitation(q2, "Vigencia de la oferta: 30 días"),
    "Pág. 1 · línea 3",
  );
});
