import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { cases } from "./review.ts";
import { checkedLetter, type CheckResult, type Reply } from "./corrections.ts";
import type { Letter } from "./model.ts";
import { rules } from "./inspection.ts";

type Section = { label: string; description: string; source?: string };
async function render(
  title: string,
  context: string,
  intro: string,
  sections: Section[],
  letter?: Letter | Reply,
) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Pilar · " + title);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const charset = new Set(normal.getCharacterSet());
  const clean = (s: string) =>
    Array.from(s.normalize("NFC"), (x) =>
      charset.has(x.codePointAt(0)!) ? x : " ",
    ).join("");
  const ink = rgb(0.08, 0.21, 0.2),
    green = rgb(0.02, 0.42, 0.33),
    gray = rgb(0.27, 0.37, 0.36),
    pale = rgb(0.91, 0.96, 0.94);
  let page: PDFPage, y: number;
  function print(
    text: string,
    x: number,
    top: number,
    size: number,
    strong = false,
    color = ink,
  ) {
    page.drawText(clean(text), {
      x,
      y: top,
      size,
      font: strong ? bold : normal,
      color,
    });
  }
  function start() {
    page = pdf.addPage([595, 842]);
    print("Pilar", 42, 781, 25, true, green);
    print(
      letter ? "REVISIÓN DE OFERTA" : "CONTROL PREVIO",
      421,
      786,
      10,
      true,
      green,
    );
    page.drawRectangle({ x: 42, y: 762, width: 510, height: 1, color: green });
    print(
      "Revisión documental · No autoriza trabajos, cobros ni contrataciones.",
      42,
      33,
      9,
      false,
      gray,
    );
    print(String(pdf.getPageCount()), 530, 33, 10, true);
    y = 727;
  }
  function wrap(text: string, size: number, width: number) {
    let line = "";
    const lines: string[] = [];
    for (const c of clean(text.replace(/\s+/g, " "))) {
      if (normal.widthOfTextAtSize(line + c, size) > width) {
        const pos = line.lastIndexOf(" ");
        const end = pos > 0 ? pos : line.length;
        lines.push(line.slice(0, end));
        line = line.slice(end).trimStart();
      }
      line += c;
    }
    if (line) lines.push(line);
    return lines;
  }
  start();
  print(title, 42, y!, 22, true);
  y! -= 26;
  for (const l of wrap(context, 12, 505)) {
    print(l, 42, y!, 12, false, green);
    y! -= 17;
  }
  y! -= 10;
  for (const l of wrap(intro, 11, 500)) {
    print(l, 42, y!, 11, false, gray);
    y! -= 16;
  }
  y! -= 20;
  for (const [i, item] of sections.entries()) {
    const lines = wrap(item.description, 11, 448);
    const ref = wrap(item.source || "", 10, 448);
    if (y! - (lines.length + ref.length) * 16 - 52 < 60) start();
    page!.drawRectangle({
      x: 42,
      y: y! - 10,
      width: 31,
      height: 26,
      color: pale,
    });
    print(String(i + 1).padStart(2, "0"), 50, y!, 11, true, green);
    print(item.label, 88, y!, 13, true);
    y! -= 20;
    for (const l of lines) {
      print(l, 88, y!, 11);
      y! -= 16;
    }
    for (const l of ref) {
      print(l, 88, y!, 10, false, gray);
      y! -= 15;
    }
    y! -= 18;
  }
  if (letter)
    await pdf.attach(
      new TextEncoder().encode(JSON.stringify(letter)),
      letter.format === "pilar-carta-1"
        ? "pilar-carta.json"
        : "pilar-respuesta.json",
      {
        mimeType: "application/json",
        description: "Datos de la carta para la revisión previa de Pilar",
      },
    );
  return pdf.save();
}
export function letterPdf(input: Letter) {
  const letter = checkedLetter(input);
  const catalog = rules(letter.kind);
  return render(
    "Solicitud de correcciones",
    `${letter.demo ? "EJEMPLO · " : ""}${letter.provider} · ${cases[letter.kind].title} · Ronda ${letter.round} · ${letter.date}`,
    `Referencia ${letter.id.slice(0, 8).toUpperCase()}. Por favor, responda cada punto por número, indique cualquier cambio de precio o plazo y adjunte su oferta actualizada. Para revisarla antes de devolverla, cargue esta carta en https://pilar-condominio.vercel.app/prechequeo`,
    letter.points.map((p) => ({
      label: catalog.find((x) => x[0] === p.rule)![1],
      description: p.request,
      source: p.reference,
    })),
    letter,
  );
}
export function precheckPdf(r: CheckResult, letter?: Letter) {
  return render(
    "Revisión previa de cotización",
    r.category +
      " · " +
      r.pages.length +
      " pág. · " +
      r.pending +
      " puntos por revisar" +
      (letter ? " · Carta " + letter.id.slice(0, 8).toUpperCase() : ""),
    "Informe de trabajo. La detección de una mención no acredita el cumplimiento. Verifique los requisitos y consulte los puntos técnicos con el especialista.",
    r.items.map((x) => ({
      label:
        (x.number ? "Carta " + x.number + " · " : "") +
        x.title +
        " · " +
        x.finding,
      description: x.question,
      source: x.evidence
        ? x.evidence.ref + " · " + x.evidence.text
        : "Sin referencia localizada",
    })),
  );
}
export function responsePdf(letter: Letter, reply: Reply) {
  const sections = letter.points.map((p, i) => ({
    label: rules(letter.kind).find((r) => r[0] === p.rule)![1],
    description: p.request,
    source: "Respuesta · " + reply.answers[i].note,
  }));
  // El texto adjunto también debe poder leerse sin la aplicación.
  for (const [i, page] of reply.source.split("\f").entries()) {
    const chunks = page.match(/[\s\S]{1,1000}/gu) ?? [];
    chunks.forEach((text, n) =>
      sections.push({
        label: "Cotización · pág. " + (i + 1) + (n ? " (continuación)" : ""),
        description: text,
        source: "",
      }),
    );
  }
  return render(
    "Respuesta a las correcciones",
    (letter.demo ? "EJEMPLO · " : "") +
      letter.provider +
      " · Carta " +
      letter.id.slice(0, 8).toUpperCase() +
      " · Ronda " +
      letter.round,
    "Respuestas declaradas por el proveedor. Compruebe la identidad del remitente, la cotización original y los importes antes de registrar la oferta.",
    sections,
    reply,
  );
}
