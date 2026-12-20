import {
  letterSchema,
  today,
  total,
  usd,
  type Letter,
  type FileCase,
  type Quote,
} from "./model.ts";
import { amount, cases, extract } from "./review.ts";
import {
  category,
  documentLines,
  inspect,
  record,
  replaceQuote,
  rules,
  scan,
} from "./inspection.ts";

export function checkedLetter(input: unknown) {
  const letter = letterSchema.parse(input);
  const valid = new Set(
    rules(letter.kind)
      .filter((r) => !r[4])
      .map((r) => r[0]),
  );
  for (const point of letter.points) {
    if (!valid.delete(point.rule))
      throw Error("La carta contiene puntos repetidos o incompatibles.");
  }
  return letter;
}

export function suggestedPoints(f: FileCase, q: Quote) {
  return inspect(f, q)
    .items.filter((x) => x.owner === "proveedor")
    .map((x) => ({
      rule: x.id,
      title: x.title,
      request: x.question,
      reference: x.evidence?.ref.startsWith("Pág.")
        ? x.evidence.ref
        : undefined,
      selected: x.open && x.status !== "Por verificar",
      status: x.status,
      finding: x.finding,
    }));
}

export function issueLetter(
  f: FileCase,
  q: Quote,
  points: { rule: string; request: string }[],
) {
  const r = inspect(f, q);
  if (q.letters?.some((x) => x.round === r.round))
    throw Error("Ya se guardó una carta para esta versión.");
  const suggestions = suggestedPoints(f, q);
  const letter = checkedLetter({
    format: "pilar-carta-1",
    id: crypto.randomUUID(),
    date: today(),
    provider: q.name,
    kind: r.kind,
    round: r.round,
    demo: f.demo,
    points: points.map((p) => ({
      rule: p.rule,
      request: p.request,
      reference: suggestions.find((x) => x.rule === p.rule)?.reference,
    })),
  });
  // Si el revisor pide aclarar una mención, el punto vuelve a estar abierto.
  let next = f;
  for (const point of letter.points) {
    const item = r.items.find((x) => x.id === point.rule)!;
    if (!item.open || item.status === "Por verificar") {
      next = record(
        next,
        next.quotes.find((x) => x.id === q.id)!,
        point.rule,
        "reabrir",
        "Aclaración solicitada en la carta de la ronda " + r.round,
      );
    }
  }
  const changed = next.quotes.find((x) => x.id === q.id)!;
  return replaceQuote(next, {
    ...changed,
    letters: [...(q.letters ?? []), letter],
  });
}
export function backcheck(f: FileCase, q: Quote, letter: Letter) {
  const current = inspect(f, q);
  const then = [...(q.history ?? []), q][letter.round - 1];
  if (!then) throw Error("La versión de origen no está disponible.");
  const original = scan(then, letter.kind, []);
  const same = category(f) === letter.kind;
  const points = letter.points.map((p, i) => {
    const before = original.find((x) => x.id === p.rule);
    const now = same ? current.items.find((x) => x.id === p.rule) : undefined;
    const changed =
      !!now &&
      (before?.evidence?.text !== now.evidence?.text ||
        before?.finding !== now.finding);
    const state = !now
      ? "Cambió el tipo de obra"
      : now.status === "Verificado"
        ? "Verificado"
        : now.status === "Por verificar"
          ? "Por verificar"
          : !now.evidence
            ? "Sin evidencia"
            : changed
              ? "Revisar cambio"
              : letter.round === current.round
                ? "Esperando respuesta"
                : "Sin cambio";
    return {
      ...p,
      number: i + 1,
      title: before?.title || p.rule,
      state,
      previous: before?.evidence,
      current: now?.evidence,
      detail: now?.finding,
      log: now?.log ?? [],
      canVerify: !!now?.open,
    };
  });
  const ids = new Set(points.map((x) => x.rule));
  return {
    letter: letter.id,
    round: letter.round,
    currentRound: current.round,
    originalTotal: usd(total(then)),
    currentTotal: usd(total(q)),
    verified: points.filter((x) => x.state === "Verificado").length,
    points,
    other: current.pending.filter((x) => !ids.has(x.id)).map((x) => x.title),
  };
}

export const demoText =
  "Proveedor: Luz del Norte\nMateriales USD 800. Mano de obra USD 200.\nTotal USD 1.000. Plazo 5 días.\f8 luminarias LED de 50 W.\nNo incluye instalación en altura.\nGarantía de 6 meses. IVA incluido.";
export function precheck(raw: string, kind: number, letter?: Letter) {
  if (!raw.trim() || raw.length > 24000 || raw.split("\f").length > 20)
    throw Error("Usa entre 1 y 24.000 caracteres y hasta 20 páginas.");
  if (!cases[kind] || (letter && letter.kind !== kind))
    throw Error("Tipo de obra incompatible.");
  const fields = extract(raw);
  const materials = amount(fields.materials),
    labor = amount(fields.labor),
    base = amount(fields.price);
  const q: Quote = {
    id: "precheck",
    name: fields.name || "Proveedor",
    materials,
    labor,
    unspecified: Math.max(0, base - materials - labor),
    days: Number(fields.days),
    note: "",
    sourceText: raw,
  };
  const items = scan(q, kind, [])
    .map((item) => {
      let finding = item.finding;
      const source =
        item.id === "plazo"
          ? /plazo|entrega|ejecuci[oó]n/i
          : item.id === "importe"
            ? /\btotal\b|importe final/i
            : item.id === "desglose"
              ? /materiales|mano de obra|repuestos/i
              : null;
      const line = source && documentLines(q).find((l) => source.test(l.text));
      if (
        item.id === "desglose" &&
        (!fields.labor ||
          !fields.materials ||
          (base && materials + labor !== base))
      )
        finding = "Revisar desglose";
      if (item.id === "importe") {
        if (!fields.price)
          finding = fields.bs ? "Verificar moneda" : "Falta total";
        else if (base < materials + labor)
          finding = "Desglose superior al total";
        else if (!/USD|\$|d[oó]lares/i.test(raw)) finding = "Confirmar moneda";
      }
      const index = letter?.points.findIndex((p) => p.rule === item.id) ?? -1;
      return {
        id: item.id,
        title: item.title,
        owner: item.owner,
        question: index >= 0 ? letter!.points[index].request : item.question,
        number: index >= 0 ? index + 1 : null,
        finding,
        open: finding !== "Mencionado",
        evidence: line
          ? { ref: line.ref, text: line.text.slice(0, 440) }
          : item.evidence,
      };
    })
    .sort(
      (a, b) =>
        (a.number ?? 999) - (b.number ?? 999) ||
        Number(b.open) - Number(a.open),
    );
  const pages = raw
    .split("\f")
    .map((text, i) => ({
      page: i + 1,
      text,
      lines: text.split(/\r?\n/),
      points: items
        .filter((x) => x.evidence?.ref.startsWith("Pág. " + (i + 1) + " ·"))
        .map((x) => x.id),
    }));
  return {
    items,
    pages,
    fields,
    pending: items.filter((x) => x.open).length,
    category: cases[kind].title,
  };
}
export type CheckResult = ReturnType<typeof precheck>;
export function locateCitation(q: Quote, citation?: string) {
  if (!citation || citation.trim().length < 5) return;
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  return documentLines(q).find((line) =>
    normalize(line.text).includes(normalize(citation)),
  )?.ref;
}

import { z } from "zod";
import { saveOffer } from "./inspection.ts";
const replySchema = z.object({
  format: z.literal("pilar-respuesta-1"),
  id: z.uuid(),
  round: z.int().positive(),
  source: z.string().min(1).max(24000),
  answers: z
    .array(
      z.object({
        rule: z.string().min(1).max(120),
        note: z.string().trim().min(3).max(500),
      }),
    )
    .min(1)
    .max(15),
});
export type Reply = z.infer<typeof replySchema>;
export function makeReply(
  letter: Letter,
  source: string,
  answers: Record<string, string>,
) {
  return replySchema.parse({
    format: "pilar-respuesta-1",
    id: letter.id,
    round: letter.round,
    source,
    answers: letter.points.map((p) => ({
      rule: p.rule,
      note: answers[p.rule],
    })),
  });
}
export function checkReply(input: unknown, q?: Quote) {
  const reply = replySchema.parse(input);
  const letter = q?.letters?.find((l) => l.id === reply.id);
  if (
    !letter ||
    !q ||
    letter.round !== reply.round ||
    letter.round !== (q.history?.length ?? 0) + 1
  )
    throw Error(
      "Esta respuesta no corresponde a una carta de la ronda actual de esta oferta.",
    );
  if (
    reply.answers.length !== letter.points.length ||
    reply.answers.some((a, i) => a.rule !== letter.points[i].rule)
  )
    throw Error("La respuesta no coincide con los puntos de la carta.");
  return reply;
}
export function saveReply(f: FileCase, q: Quote, input: Reply) {
  const old = f.quotes.find((x) => x.id === q.id);
  const reply = checkReply(input, old);
  const letter = old!.letters!.find((l) => l.id === reply.id)!;
  if (category(f) !== letter.kind)
    throw Error("El alcance de la obra cambió. Revisa la carta.");
  if (q.sourceText !== reply.source)
    throw Error("El texto de la respuesta cambió. Vuelve a importar el PDF.");
  let next = saveOffer(f, q);
  for (const a of reply.answers) {
    let current = next.quotes.find((x) => x.id === q.id)!;
    const item = inspect(next, current).items.find((x) => x.id === a.rule)!;
    if (
      item.log.at(-1)?.action === "respuesta" &&
      item.log.at(-1)?.note === a.note
    )
      continue;
    if (!item.open) {
      next = record(
        next,
        current,
        a.rule,
        "reabrir",
        "Nueva respuesta del proveedor",
      );
      current = next.quotes.find((x) => x.id === q.id)!;
    }
    next = record(next, current, a.rule, "respuesta", a.note);
  }
  return next;
}
