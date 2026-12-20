import { funding } from "./funding.ts";
import { inspect } from "./inspection.ts";
import { analysis } from "./review.ts";
import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import {
  breakdown,
  fmt,
  schedule,
  total,
  usd,
  type FileCase,
} from "./model.ts";

export async function report(
  f: FileCase,
  resolvePhoto?: (path: string) => Promise<Uint8Array>,
  brief = false,
) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Pilar · " + f.name);
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.17, 0.2),
    green = rgb(0.02, 0.46, 0.38),
    gray = rgb(0.32, 0.4, 0.45),
    pale = rgb(0.92, 0.97, 0.96);
  const { quote, rows, cost, paid } = breakdown(f);
  let page!: PDFPage,
    y = 0;
  const supported = new Set(regular.getCharacterSet());
  const clean = (s: string) =>
    Array.from(s.normalize("NFC"), (c) =>
      supported.has(c.codePointAt(0)!) ? c : " ",
    ).join("");
  function write(
    s: string,
    x: number,
    at: number,
    size = 11,
    heavy = false,
    color = ink,
  ) {
    page.drawText(clean(s), {
      x,
      y: at,
      size,
      font: heavy ? bold : regular,
      color,
    });
  }
  function start() {
    page = pdf.addPage([595, 842]);
    y = 747;
    write("Pilar", 40, 791, 23, true, green);
    write(
      (brief ? "FICHA DE FINANCIAMIENTO" : f.id) +
        "    /    " +
        (f.demo ? "DEMOSTRACIÓN" : "EXPEDIENTE DE OBRA"),
      120,
      794,
      10,
      true,
      gray,
    );
    page.drawLine({
      start: { x: 40, y: 775 },
      end: { x: 555, y: 775 },
      color: pale,
      thickness: 2,
    });
    write(
      f.demo
        ? "Caso ficticio con imágenes y datos ilustrativos."
        : brief
          ? "Ficha de trabajo · Información declarada por la comunidad."
          : "Información aportada por la comunidad. Uso interno.",
      40,
      30,
      9,
      false,
      gray,
    );
    write("Pág. " + pdf.getPageCount(), 510, 30, 9, true, green);
  }
  function room(height: number) {
    if (y - height < 47) start();
  }
  function lines(text: string, width: number, size: number, heavy: boolean) {
    const result: string[] = [];
    for (const p of text.split(/\r?\n/)) {
      let line = "";
      for (const c of clean(p)) {
        if (
          (heavy ? bold : regular).widthOfTextAtSize(line + c, size) > width
        ) {
          const pos = line.lastIndexOf(" ");
          if (pos > 0) {
            result.push(line.slice(0, pos));
            line = line.slice(pos + 1);
          } else {
            result.push(line);
            line = "";
          }
        }
        line += c;
      }
      result.push(line);
    }
    return result;
  }
  function text(t: string, size = 11, heavy = false, color = ink, x = 40) {
    for (const line of lines(t, 555 - x, size, heavy)) {
      room(size + 5);
      write(line, x, y, size, heavy, color);
      y -= size + 5;
    }
  }
  function heading(t: string) {
    room(65);
    y -= 14;
    text(t, 16, true, green);
    y -= 7;
  }
  function row(cells: string[], head = false) {
    const positions = [46, 173, 267, 364, 463];
    const wrapped = cells.map((c, i) =>
      lines(c, (positions[i + 1] ?? 555) - positions[i] - 8, 10, head),
    );
    const height = Math.max(...wrapped.map((x) => x.length)) * 13 + 8;
    room(height);
    if (head)
      page.drawRectangle({
        x: 40,
        y: y - height + 12,
        width: 515,
        height,
        color: pale,
      });
    wrapped.forEach((cell, i) =>
      cell.forEach((line, j) =>
        write(line, positions[i], y - 2 - 13 * j, 10, head, head ? green : ink),
      ),
    );
    y -= height;
  }
  start();
  text(f.name, 24, true);
  y -= 4;
  text(
    f.place +
      "   /   " +
      (f.allocation === "project"
        ? "Fondo de obra"
        : f.units.length + " viviendas") +
      "   /   " +
      fmt(f.date) +
      "   /   " +
      f.state,
    11,
    false,
    gray,
  );
  if (brief) {
    y -= 16;
    room(76);
    page.drawRectangle({
      x: 40,
      y: y - 56,
      width: 515,
      height: 64,
      color: pale,
    });
    for (const [i, [label, value]] of [
      ["Costo de la obra", cost],
      ["Aportes registrados", paid],
      ["Por cubrir", cost - paid],
    ].entries()) {
      const x = 56 + i * 168;
      write(String(label), x, y - 10, 10, true, gray);
      write(usd(Number(value)), x, y - 36, 17, true, green);
    }
    y -= 66;
    for (const section of funding(f).resumen) {
      heading(section.title);
      text(section.body);
    }
    return new Blob([new Uint8Array(await pdf.save())], {
      type: "application/pdf",
    });
  }
  heading(f.job ?? "Resumen de la reparación");
  if (f.damages.length === 1 && !f.damages[0].image)
    text(f.damages[0].note, 11, false, gray);
  if (f.rate)
    text(
      "Tasa ingresada por la comunidad · " + f.rate + " Bs./USD",
      10,
      false,
      gray,
    );
  text(
    `Reportes · ${f.damages.length}   /   Presupuestos · ${f.quotes.length}   /   Acuerdos · ${f.notes.length}`,
  );
  text(
    "Presupuesto de referencia en USD · " +
      (quote?.name ?? "Pendiente de selección"),
    12,
    true,
  );
  y -= 9;
  row(["Costo estimado", "Recaudado", "Pendiente"], true);
  row([usd(cost), usd(paid), usd(cost - paid)]);

  const e = f.event;
  if (e) {
    heading("Registro sísmico");
    text(
      `${e.magnitude} Mw   /   ${e.depth} km de profundidad   /   ${e.time.replace("T", " ")} VET`,
      12,
      true,
    );
    text(e.place + " · Estación " + e.station + " · " + e.source);
    if (e.trace.length > 1) {
      room(75);
      const max = Math.max(...e.trace.map(Math.abs)) || 1;
      const point = (i: number) => ({
        x: 40 + (i * 515) / (e.trace.length - 1),
        y: y - 27 + (e.trace[i] * 26) / max,
      });
      for (let i = 1; i < e.trace.length; i++)
        page.drawLine({
          start: point(i - 1),
          end: point(i),
          thickness: 0.75,
          color: green,
        });
      y -= 70;
    }

    text(
      "La señal no establece la causa de los daños. Este expediente no sustituye una inspección profesional.",
      10,
      false,
      gray,
    );
  }
  heading("Presupuestos en USD");
  if (f.quotes.length > 1) {
    text(analysis(f), 11, true, green);
    y -= 6;
  }
  for (const q of f.quotes) {
    room(66);
    text(q.name + (q.id === f.selected ? "  ·  Seleccionado" : ""), 12, true);
    text(
      `${usd(total(q))}   /   Materiales ${usd(q.materials)}   /   Mano de obra ${usd(q.labor)}   /   ${q.days ? q.days + " días" : "Sin plazo"}`,
    );
    if (q.extra)
      text(
        "Precio original " +
          usd(total(q) - q.extra) +
          "  +  adicionales " +
          usd(q.extra),
        10,
        true,
        green,
      );
    if (q.unspecified)
      text("Sin desglose " + usd(q.unspecified), 10, false, gray);
    for (const rev of q.revisions ?? [])
      text(
        fmt(rev.date) +
          " · " +
          usd(rev.previous) +
          " a " +
          usd(rev.current) +
          " · " +
          rev.reason,
        10,
        false,
        gray,
      );
    if (q.clarification && !q.revisions?.length)
      text("Aclaración del proveedor · " + q.clarification, 10, false, gray);
    const r = inspect(f, q);
    text(
      `Ronda ${r.round} · ${r.pending.length} pendientes · ${r.next}`,
      11,
      true,
      green,
    );
    for (const item of r.items) {
      room(42);
      text(item.title + " · " + item.status + " · " + item.finding, 10, true);
      if (item.evidence)
        text(item.evidence.ref + " · " + item.evidence.text, 10, false, gray);
      if (item.open || item.custom) text(item.question, 10);
      for (const a of item.log)
        text(a.date + " · " + a.action + " · " + a.note, 10, false, green);
    }
    if (q.note) text(q.note, 10, false, gray);
    if (q.sourceText && !q.note)
      text(
        "Extracto de la cotización · " + q.sourceText.slice(0, 280),
        10,
        false,
        gray,
      );
    y -= 7;
  }
  if (!f.quotes.length) text("Sin propuestas registradas.");
  if (quote?.materials) {
    heading("Simulación de materiales");
    const [initial, ...instalments] = schedule(quote.materials, f.plan);
    text(
      `${f.plan.provider} · Inicial ${usd(initial)} · ${instalments.length} cuotas cada ${f.plan.interval} días`,
    );
    text(
      "Pago inicial con otros gastos · " +
        usd(cost - quote.materials + initial),
      10,
      true,
    );
    text(instalments.map((v) => usd(v)).join("  /  "), 10);
    text(
      "Escenario sin intereses ni comisiones. No constituye una oferta de crédito.",
      10,
      false,
      gray,
    );
  }
  if (f.damages.length > 1 || f.damages[0]?.image) {
    start();
    text("Daños registrados", 21, true);
    y -= 14;
    const photos = await Promise.all(
      f.damages.map(async (d) => {
        if (!d.image) return null;
        if (!d.image.startsWith("/")) return pdf.embedJpg(d.image);
        if (resolvePhoto) return pdf.embedJpg(await resolvePhoto(d.image));
        const response = await fetch(d.image);
        if (!response.ok) throw Error("Foto no disponible");
        return pdf.embedJpg(await response.arrayBuffer());
      }),
    );
    for (const [index, d] of f.damages.entries()) {
      room(104);
      const top = y;
      const img = photos[index];
      if (img) {
        const scaled = img.scaleToFit(88, 88);
        page!.drawImage(img, { x: 40, y: y + 10 - scaled.height, ...scaled });
      }
      const x = d.image ? 144 : 40;
      text(d.title, 13, true, ink, x);
      text(d.place + " · " + fmt(d.date), 10, false, gray, x);
      text("Prioridad " + d.priority.toLowerCase(), 10, true, green, x);
      const currentPage = page!;
      if (d.note) text(d.note, 11, false, ink, x);
      if (page! === currentPage && d.image) y = Math.min(top - 90, y);
      y -= 16;
    }
  }
  start();
  text(
    f.allocation === "project" ? "Fondo de obra" : "Aportes por vivienda",
    21,
    true,
  );
  text(
    "Montos en USD · " + (quote?.name ?? "Sin presupuesto"),
    11,
    false,
    gray,
  );
  y -= 18;
  if (f.allocation === "equal") {
    text(
      "Reparto estimado en partes iguales. Verificar alícuotas antes de cobrar.",
      10,
      true,
      green,
    );
    y -= 10;
  }
  const columns = [
    f.allocation === "project" ? "Fondo" : "Vivienda",
    "Porcentaje",
    "Aporte",
    "Abonado",
    "Pendiente",
  ];
  row(columns, true);
  for (const u of rows) {
    if (y < 81) {
      start();
      row(columns, true);
    }
    row([
      u.name,
      (u.bp / 100).toFixed(2) + " %",
      usd(u.amount),
      usd(u.paid),
      usd(u.amount - u.paid),
    ]);
  }
  row(["Total", "100 %", usd(cost), usd(paid), usd(cost - paid)], true);
  if (f.payments.length || f.notes.length) start();
  if (f.payments.length) {
    text("Registro de abonos", 21, true);
    y -= 14;
    for (const p of f.payments)
      text(
        `${fmt(p.date)}   /   ${p.unit}   /   ${usd(p.cents)}   /   ${p.ref}`,
      );
  }
  if (f.notes.length) {
    heading("Acuerdos de la comunidad");
    for (const n of f.notes) {
      room(64);
      text(n.title, 12, true);
      text(fmt(n.date) + " · " + n.source, 10, false, gray);
      text(n.body);
      y -= 12;
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
