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
      page
        .split(/\r?\n/)
        .map((text, j) => ({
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
