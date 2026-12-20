import {
  blank,
  breakdown,
  total,
  today,
  usd,
  type FileCase,
  type Quote,
} from "./model.ts";
export const cases = [
  {
    title: "Bomba de agua",
    text: "La bomba dejó de funcionar y 20 apartamentos están sin agua.",
    scope: "suministro de la bomba, instalación, traslado, pruebas y garantía",
    item: "el traslado y la instalación",
    items: [780, 260, 920, 670],
    providers: ["Hidro Norte", "Bombas del Valle"],
    place: "Cuarto de bombas",
  },
  {
    title: "Ascensor",
    text: "El ascensor se detiene entre pisos. El técnico propone cambiar la tarjeta de control.",
    scope:
      "repuestos, instalación, pruebas de seguridad y garantía por escrito",
    item: "la programación y las pruebas",
    items: [1450, 380, 1650, 1200],
    providers: ["Elevación Central", "Vertical Sur"],
    place: "Ascensor principal",
  },
  {
    title: "Filtración en el techo",
    text: "La lluvia se filtra en los apartamentos del último piso. Hay que impermeabilizar la azotea.",
    scope:
      "superficie en m², preparación, impermeabilización, retiro de residuos y garantía",
    item: "el retiro del revestimiento anterior",
    items: [2100, 550, 2400, 1700],
    providers: ["Techos Capital", "Cumbre Obras"],
    place: "Azotea",
  },
  {
    title: "Daños por sismo",
    scope:
      "inspección de un profesional competente, informe técnico y alcance de cualquier obra posterior",
  },
  {
    title: "Otra reparación",
    scope: "materiales, mano de obra, transporte, pruebas y garantía",
  },
  {
    title: "Alumbrado",
    scope:
      "cantidad de luminarias, instalación, protecciones, pruebas y garantía",
  },
  {
    title: "Drenajes y tuberías",
    scope:
      "longitud, materiales, excavación, restitución de superficies y pruebas",
  },
] as const;
export function identify(text: string) {
  const t = text.toLowerCase();
  if (/s[ií]sm|terremoto|tembl[oó]r/.test(t)) return 3;
  if (/bomba|hidroneum|sin agua|no (?:llega|sube) el agua/.test(t)) return 0;
  if (/ascensor|elevador/.test(t)) return 1;
  if (/filtra|azotea|impermeab|gotera|techo/.test(t)) return 2;
  if (/alumbrado|luminaria|farol|electricidad|eléctric/.test(t)) return 5;
  if (/drenaje|alcantarill|tuber[ií]a|aguas servidas|cloaca/.test(t)) return 6;
  return 4;
}
export function suggestion(text: string) {
  const i = identify(text);
  const n = text.match(
    /\b(\d{1,3})\s*(?:apartamentos|aptos|viviendas|familias|casas)\b/i,
  );
  return {
    title:
      i === 4
        ? text
            .split(/[\n.!?]/)[0]
            .trim()
            .slice(0, 75)
        : cases[i].title,
    count: n && +n[1] > 0 && +n[1] <= 500 ? +n[1] : "",
  };
}
function lighting(): FileCase {
  const f = blank("DEMO-06", "Sector Los Naranjos", "Calle 3, Maracay");
  const date = today();
  const first: Quote = {
    id: "norte",
    name: "Luz del Norte",
    materials: 80000,
    labor: 20000,
    days: 5,
    note: "",
    sourceText:
      "Total USD 1.000. Materiales $800. Mano de obra $200.\n8 luminarias LED de 50 W. No incluye instalación en altura.\nGarantía de 6 meses. Vigencia 15 días. IVA incluido.",
    log: [
      {
        rule: "instalacion",
        kind: 5,
        action: "respuesta",
        date,
        note: "La instalación en altura cuesta $180 adicionales. Enviaremos la oferta corregida.",
      },
    ],
  };
  const revised: Quote = {
    ...first,
    extra: 18000,
    log: [],
    sourceText: first.sourceText!.replace(
      "No incluye instalación en altura.",
      "Incluye instalación en altura por $180 adicionales al precio base.",
    ),
    history: [{ ...first, saved: date }],
    revisions: [
      {
        previous: 100000,
        current: 118000,
        reason: "Se agregó instalación en altura",
        date,
      },
    ],
  };
  return {
    ...f,
    demo: true,
    job: "Alumbrado de la calle",
    damages: [
      {
        id: "1",
        date,
        priority: "Alta",
        title: "Ocho luminarias sin servicio",
        place: f.place,
        note: "Necesitamos reponer ocho luminarias en la calle y comparar el costo instalado.",
        image: "",
      },
    ],
    notes: [
      {
        id: "1",
        source: "Reunión",
        date,
        title: "Alcance acordado",
        body: "Solicitar ocho luminarias de 50 W, con garantía mínima de doce meses.",
      },
    ],
    requirements: [
      {
        id: crypto.randomUUID(),
        text: "Garantía mínima de 12 meses",
        source: "Acuerdo de la reunión · punto 1",
      },
    ],
    quotes: [
      revised,
      {
        id: "sur",
        name: "Red Solar",
        days: 7,
        materials: 84000,
        labor: 30000,
        sourceText:
          "Materiales $840. Mano de obra $300. Total USD 1.140. Plazo de 7 días.\n8 luminarias de 50 W. Incluye instalación en altura. Garantía de 12 meses. IVA incluido.",
        note: "",
      },
    ],
    selected: "sur",
    payments: [
      { unit: "Proyecto", cents: 30000, ref: "Fondo de prueba", date },
    ],
    milestones: [
      {
        id: "m1",
        title: "Anticipo y compra de 8 luminarias LED 50 W",
        percent: 40,
        status: "En curso",
        note: "Sujeto a confirmar vigencia de la oferta y completar fondos.",
      },
      {
        id: "m2",
        title: "Instalación en altura y revisión de protecciones",
        percent: 40,
        status: "Pendiente",
        note: "Requiere constancia técnica de pruebas eléctricas.",
      },
      {
        id: "m3",
        title: "Pruebas nocturnas, foto final y entrega",
        percent: 20,
        status: "Pendiente",
      },
    ],
  };
}
export function sample(index: number): FileCase {
  if (index === 5) return lighting();
  const info = cases[index];
  if (!info || !("items" in info)) throw Error("Caso no disponible");
  const [base, fee, all, parts] = info.items;
  const f = blank(
    "DEMO-0" + (index + 1),
    "Residencias Los Cedros",
    "Caracas",
    20,
  );
  const first = `No incluye ${info.item}. El proveedor confirmó ${usd(fee * 100)} adicionales. Garantía de 3 meses.`;
  const second = `Incluye ${info.item}. Garantía de 6 meses por escrito.`;
  return {
    ...f,
    demo: true,
    job: info.title,
    damages: [
      {
        id: "1",
        title: info.title,
        place: info.place,
        note: info.text,
        priority: "Alta",
        date: today(),
        image: "",
      },
    ],
    quotes: [
      {
        id: "a",
        name: info.providers[0],
        materials: base * 100,
        labor: 0,
        extra: fee * 100,
        revisions: [
          {
            date: today(),
            previous: base * 100,
            current: (base + fee) * 100,
            reason: "Confirmación de costos adicionales por el proveedor",
          },
        ],
        days: 3,
        sourceText: `Proveedor: ${info.providers[0]}\nTotal: ${usd(base * 100)}. Plazo de 3 días. No incluye ${info.item}. Garantía de 3 meses.`,
        note: first,
        clarification: `El costo de ${info.item} ya figura en adicionales.`,
      },
      {
        id: "b",
        name: info.providers[1],
        materials: parts * 100,
        labor: (all - parts) * 100,
        days: 4,
        sourceText: `Proveedor: ${info.providers[1]}\nTotal: ${usd(all * 100)}. Materiales: ${usd(parts * 100)}. Mano de obra: ${usd((all - parts) * 100)}. Plazo de 4 días. ${second}`,
        note: second,
      },
    ],
    selected: "b",
  };
}
export function requestQuote(f: FileCase) {
  const kind = identify(f.job + " " + (f.damages[0]?.note ?? ""));
  return `Hola. Escribimos en nombre de ${f.name}. Solicitamos una cotización para ${f.job || "una reparación"} en ${f.place}.\n\nPor favor detallen ${cases[kind].scope}. Indiquen el total, la moneda, los impuestos, qué queda fuera, el plazo de entrega y la vigencia de la oferta. Gracias.`;
}
export function amount(raw: string) {
  let s = raw.trim().replace(/\s/g, "");
  if (!s) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replaceAll(".", "");
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replaceAll(",", "");
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(s))
    throw Error("Revisa el monto «" + raw + "». Usa hasta dos decimales.");
  return Math.round(Number(s.replace(",", ".")) * 100);
}
export function extract(raw: string) {
  const bs = /\b(?:bs\b|ves\b|bol[ií]vares)/i.test(raw);
  function find(pattern: string) {
    if (bs) return "";
    const value = raw.match(
      new RegExp(
        "(?:^|\\b)(?:" +
          pattern +
          ")\\s*(?:de|es|por)?\\s*[:=\\-]?\\s*(?:US\\$|USD|\\$)?\\s*(\\d[\\d.,]*)(?!\\d)",
        "i",
      ),
    )?.[1];
    try {
      return value ? String(amount(value.replace(/[.,]+$/, "")) / 100) : "";
    } catch {
      return "";
    }
  }
  const name =
    raw
      .match(/(?:empresa|proveedor|contratista)\s*[:\-]\s*([^\n,;|]+)/i)?.[1]
      ?.trim()
      .slice(0, 120) ?? "";
  const materials = find("materiales|repuestos|equipos"),
    labor = find("mano de obra|instalación|instalacion");
  const price = find(
    "precio total|total(?: a pagar)?|importe final|monto total|cotización|presupuesto",
  );
  const days =
    raw.match(
      /(?:plazo|entrega|ejecuci[oó]n)\s*[:=]?\s*(?:de|en)?\s*(\d{1,4})\s*d[ií]as?/i,
    )?.[1] ??
    raw
      .split(/\n|[.;!?](?:\s|$)/)
      .filter((x) => !/vigencia|v[aá]lid[ao]|garant[ií]a/i.test(x))
      .join(" ")
      .match(/\b(\d{1,4})\s*d[ií]as?\b/i)?.[1] ??
    "";
  return {
    name,
    materials,
    labor,
    price,
    days,
    extra: find("adicionales|costo adicional|extra"),
    bs,
  };
}
export const exclusion = (s: string) =>
  s
    .split(/\n|[.;!?](?:\s|$)/)
    .find((x) =>
      /\b(no (?:incluye|cubre|contempla)|exclu(?:ye|ido|ida)|aparte|sin (?:instalaci[oó]n|garant[ií]a|traslado|iva)|por cuenta del cliente|no incluido)\b/i.test(
        x,
      ),
    )
    ?.trim();
export function review(q: Quote) {
  const text = (q.sourceText ?? "") + "\n" + q.note;
  const gap = exclusion(text);
  const questions: string[] = [];
  if (gap && !(q.clarification && q.extra))
    questions.push(
      `En la oferta dice «${gap.slice(0, 190)}». ¿Cuánto costaría incluirlo?`,
    );
  if (q.unspecified)
    questions.push("¿Cuánto corresponde a materiales y cuánto a mano de obra?");
  if (!q.days) questions.push("¿Cuál es el plazo de ejecución en días?");
  if (!/garant[ií]a/i.test(text + " " + (q.clarification ?? "")))
    questions.push("¿Qué cubre la garantía y por cuánto tiempo?");
  return { gap, questions };
}
export function analysis(f: FileCase) {
  const sorted = [...f.quotes].sort((a, b) => total(a) - total(b));
  const [low, other] = sorted;
  const gaps = sorted.filter((q) => review(q).questions.length);
  if (!low)
    return "Pide el mismo alcance a todos los proveedores para poder comparar.";
  if (!other)
    return gaps.length
      ? "Hay información por confirmar. Revisa el alcance antes de decidir."
      : "Ya tienes una oferta. Puedes pedir otra o calcular los aportes con esta.";
  if (gaps.length)
    return `Hay datos por aclarar en ${gaps.length} de ${sorted.length} ofertas. El menor total conocido es ${usd(total(low))}, pero podría cambiar.`;
  const diff = total(other) - total(low);
  if (!diff)
    return "Las dos ofertas de menor costo empatan. Revisa garantías, alcance y plazos.";
  return `${low.name} cuesta ${usd(diff)} menos que ${other.name} al sumar los adicionales.${f.allocation === "equal" ? " Son " + usd(Math.round(diff / f.units.length)) + " menos por vivienda en promedio." : ""}`;
}
export function proposal(f: FileCase, check = true) {
  const { quote, cost, paid } = breakdown(f);
  if (!quote) throw Error("Selecciona una oferta.");
  return `${f.demo ? "[Ejemplo ficticio] " : ""}Propuesta de obra para ${f.name}\n${f.job || f.damages[0]?.title || "Reparación de áreas comunes"}\n\n${f.quotes.map((q) => `${q.id === f.selected ? "→ " : ""}${q.name} · ${usd(total(q))} USD${q.extra ? " (incluye " + usd(q.extra) + " adicionales)" : ""}${q.days ? " · " + q.days + " días" : ""}`).join("\n")}\n\nPropuesta para discutir: ${quote.name} por ${usd(cost)} USD. ${f.allocation === "equal" ? "Estimación en partes iguales para " + f.units.length + " viviendas: " + usd(Math.round(cost / f.units.length)) + " en promedio. Confirmen los porcentajes acordados antes de cobrar." : f.allocation === "project" ? `Presupuesto global sin reparto individual. Aportes registrados de ${usd(paid)} y saldo pendiente de ${usd(cost - paid)}.` : "El aporte depende del porcentaje asignado a cada vivienda."}${check && review(quote).questions.length ? "\nPor confirmar con el proveedor antes de aprobar la obra. Consulta las preguntas pendientes con el equipo responsable." : ""}\n\nBorrador para revisión. No es una orden de cobro. No implica aprobación de la obra.`;
}
