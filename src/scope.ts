import { z } from "zod";
import { validate, type FileCase } from "./model.ts";
export const requirement = z.object({
  text: z.string().trim().min(4).max(320),
  source: z.string().trim().min(1).max(140),
});
export function linesFrom(raw: string, source: string) {
  return raw
    .split("\f")
    .flatMap((page, i) =>
      page.split(/\r?\n/).map((text, j) => ({
        text: text.trim(),
        source:
          source.slice(0, 100) + " · pág. " + (i + 1) + " · línea " + (j + 1),
      })),
    )
    .filter((x) => x.text.length >= 4);
}
export function addRequirements(
  f: FileCase,
  entries: z.infer<typeof requirement>[],
) {
  const parsed = z.array(requirement).min(1).max(12).parse(entries);
  const requirements = [
    ...(f.requirements || []),
    ...parsed.map((x) => ({ ...x, id: crypto.randomUUID() })),
  ];
  if (requirements.length > 12)
    throw Error("Elige hasta 12 requisitos en total.");
  if (
    new Set(requirements.map((x) => x.text.toLowerCase())).size !==
    requirements.length
  )
    throw Error("Hay requisitos repetidos.");
  return validate({ ...f, requirements });
}
const stop = new Set([
  "debe",
  "para",
  "desde",
  "deben",
  "incluye",
  "cada",
  "costo",
  "esta",
  "este",
  "precio",
  "incluir",
  "todos",
  "todas",
  "proveedor",
  "oferta",
]);
function words(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/)
    .filter((x) => x.length >= 4 && !stop.has(x));
}
export function closest(text: string, lines: { ref: string; text: string }[]) {
  const keys = new Set(words(text));
  let best = 0,
    match;
  for (const line of lines) {
    const count = new Set(words(line.text).filter((x) => keys.has(x))).size;
    if (count > best) {
      best = count;
      match = { ...line, text: line.text.slice(0, 440) };
    }
  }
  return match;
}

// Solo se comparan cantidades explícitas del mismo tipo y unidad.
function quantity(text: string, type: "garantia" | "plazo" | "luminarias") {
  const pattern =
    type === "garantia"
      ? /garant[ií]a[^\d.;]{0,36}?(\d{1,4})\s*(mes(?:es)?|años?)\b/gi
      : type === "plazo"
        ? /(?:plazo|entrega|ejecuci[oó]n)[^\d.;]{0,36}?(\d{1,4})\s*d[ií]as?\b/gi
        : /(?<![\d.,])\b(\d{1,4})\s*luminarias?\b/gi;
  const hits = [...text.matchAll(pattern)];
  if (
    hits.length !== 1 ||
    /\d\s*(?:[.,/–-]|a|o)\s*\d|\b(?:sin|no|entre|hasta|aprox|desde)\b/i.test(
      text,
    )
  )
    return;
  const [, n, unit] = hits[0];
  return Number(n) * (/^año/i.test(unit || "") ? 12 : 1);
}
export function compareRequirement(
  text: string,
  lines: { ref: string; text: string }[],
) {
  for (const type of ["garantia", "plazo", "luminarias"] as const) {
    const target = quantity(text, type);
    if (!target) continue;
    const mentions = lines.filter(
      (l) =>
        l.ref.startsWith("Pág.") &&
        (type === "garantia"
          ? /garant[ií]a/i
          : type === "plazo"
            ? /plazo|entrega|ejecuci[oó]n/i
            : /luminaria/i
        ).test(l.text),
    );
    if (mentions.length !== 1) continue;
    const actual = quantity(mentions[0].text, type);
    if (actual === undefined) continue;
    const min = /m[ií]nim|al menos/i.test(text),
      max = /m[aá]xim|a lo sumo/i.test(text);
    const differs = min
      ? actual < target
      : max
        ? actual > target
        : actual !== target;
    const unit =
      type === "garantia" ? "meses" : type === "plazo" ? "días" : "luminarias";
    return {
      finding:
        (differs ? "Diferencia" : "Valor compatible") +
        " · " +
        actual +
        " " +
        unit +
        " frente a " +
        (min ? "un mínimo de " : max ? "un máximo de " : "") +
        target,
      evidence: { ref: mentions[0].ref, text: mentions[0].text.slice(0, 440) },
    };
  }
}
