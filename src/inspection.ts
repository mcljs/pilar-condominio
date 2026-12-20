import { closest, compareRequirement } from "./scope.ts";
import { z } from "zod";
import {
  total,
  usd,
  today,
  validate,
  type Quote,
  type FileCase,
} from "./model.ts";
import { identify, cases, extract, amount, proposal } from "./review.ts";
type Rule = [string, string, string, RegExp, ("especialista" | "equipo")?];
const install: Rule = [
  "instalacion",
  "Instalación",
  "¿Incluye la instalación completa y sus accesorios?",
  /instala|montaje/i,
];
const tests: Rule = [
  "prueba",
  "Pruebas",
  "¿Qué pruebas de funcionamiento y entrega incluye el precio?",
  /prueba|puesta en marcha|ensayo/i,
];
const transport: Rule = [
  "traslado",
  "Traslado",
  "¿Incluye flete y traslado hasta el sitio?",
  /traslado|transporte|flete/i,
];
const specific: Rule[][] = [
  [
    [
      "equipo",
      "Equipo",
      "¿Qué marca, modelo y capacidad tiene la bomba?",
      /modelo|capacidad|\d\s*hp\b/i,
    ],
    install,
    transport,
    tests,
  ],
  [
    [
      "repuesto",
      "Repuestos",
      "¿Qué repuestos y referencias se incluyen?",
      /repuesto|tarjeta|pieza/i,
    ],
    install,
    [
      "programacion",
      "Programación",
      "¿Incluye la programación del equipo?",
      /programaci[oó]n|configuraci[oó]n/i,
    ],
    [
      "seguridad",
      "Seguridad del ascensor",
      "Solicitar al técnico responsable la constancia de pruebas y su informe de entrega.",
      /prueba|seguridad|constancia/i,
      "especialista",
    ],
  ],
  [
    [
      "area",
      "Superficie",
      "¿Cuántos m² cubre el presupuesto?",
      /\d\s*(?:m²|m2|metros cuadrados)/i,
    ],
    [
      "preparacion",
      "Preparación",
      "¿Cómo se preparará la superficie?",
      /prepara|limpieza|nivelaci/i,
    ],
    [
      "capa",
      "Impermeabilización",
      "¿Qué material y cuántas capas van a aplicar?",
      /manto|membrana|capa|impermeabilizante/i,
    ],
    [
      "retiro",
      "Retiro",
      "¿Incluye retirar y disponer los residuos?",
      /retiro|residuos|escombros/i,
    ],
  ],
  [
    [
      "informe",
      "Informe técnico",
      "Solicitar una inspección y un informe firmado que delimite los trabajos y las restricciones.",
      /inspecci[oó]n|profesional|informe/i,
      "especialista",
    ],
    [
      "alcance",
      "Alcance",
      "¿Qué trabajos cubre la oferta y cuáles dependen del informe técnico?",
      /alcance|partidas|trabajos/i,
    ],
  ],
  [transport, tests],
  [
    [
      "luces",
      "Luminarias",
      "¿Cuántas luminarias se incluyen y de qué potencia?",
      /\d+\s*luminarias|\d+\s*w\b/i,
    ],
    install,
    [
      "proteccion",
      "Protecciones",
      "Pedir al profesional responsable evidencia de las protecciones y las pruebas eléctricas.",
      /protecci[oó]n|protecciones|puesta a tierra/i,
      "especialista",
    ],
  ],
  [
    [
      "metros",
      "Longitud",
      "¿Cuántos metros de tubería se incluyen y de qué diámetro?",
      /\d\s*(?:m\b|metros)|di[aá]metro/i,
    ],
    [
      "excavacion",
      "Excavación",
      "¿El monto incluye la excavación?",
      /excava|zanja/i,
    ],
    [
      "restitucion",
      "Restitución",
      "¿Quién repone las superficies afectadas y a qué costo?",
      /restitu|reposici[oó]n|relleno/i,
    ],
    tests,
  ],
];
const common: Rule[] = [
  [
    "desglose",
    "Desglose",
    "¿Puede separar materiales y mano de obra del precio base?",
    /materiales|repuestos|mano de obra/i,
  ],
  [
    "plazo",
    "Plazo de ejecución",
    "¿En cuántos días entregan el trabajo?",
    /plazo|ejecuci[oó]n|entrega|\d+\s*d[ií]as/i,
  ],
  [
    "garantia",
    "Garantía",
    "¿Qué cubre la garantía y por cuánto tiempo?",
    /garant[ií]a/i,
  ],
  [
    "impuestos",
    "Impuestos",
    "¿El precio final incluye los impuestos aplicables?",
    /\biva\b|impuesto/i,
  ],
  [
    "vigencia",
    "Vigencia",
    "¿Hasta cuándo mantienen el precio?",
    /vigencia|v[aá]lid[oa]|vence|validez/i,
  ],
  [
    "importe",
    "Importe registrado",
    "Conciliar el total del documento, la moneda y el precio base registrado.",
    /\btotal\b|importe final|monto total/i,
    "equipo",
  ],
];
export function rules(kind: number) {
  return [...specific[kind], ...common];
}
export function category(f: FileCase) {
  const t = [f.job, ...f.damages.map((d) => d.title + " " + d.note)].join(" ");
  return f.event || /estructural|grieta.{0,30}(columna|viga)/i.test(t)
    ? 3
    : identify(t);
}
export function documentLines(q: Quote) {
  const lines = (q.sourceText || "")
    .split("\f")
    .flatMap((p, i) =>
      p
        .split(/\r?\n/)
        .map((text, j) => ({ ref: `Pág. ${i + 1} · línea ${j + 1}`, text })),
    );
  return [
    ...lines,
    { ref: "Notas", text: q.note },
    { ref: "Aclaración", text: q.clarification || "" },
  ].filter((x) => x.text.trim());
}
const excluded =
  /\b(?:no\s+(?:se\s+)?(?:inclu|contempla|cubre|aplica)|sin\s+|exclu|aparte|a cargo del cliente|por cuenta|adicional|no\s+ofrece)/i;
export function scan(
  q: Quote,
  kind: number,
  requirements: FileCase["requirements"],
) {
  const fragments = documentLines(q).flatMap(({ ref, text }) =>
    text
      .split(/[;!?]|[.](?:\s|$)|,\s*(?=no |sin |incluye )/i)
      .map((t) => ({ ref, text: t.trim() })),
  );
  const original = extract(q.sourceText || "");
  const extra: Rule[] = (requirements || []).map((x) => [
    x.id,
    x.text,
    "Coteja este requisito con la oferta. Fuente: " + x.source,
    /$^/,
    "equipo",
  ]);
  return [...rules(kind), ...extra].map(([id, title, question, re, owner]) => {
    const matches = fragments.filter((x) => re.test(x.text));
    const negative = matches.find((x) => excluded.test(x.text));
    const hit = negative || matches[0];
    let evidence = hit
      ? { ref: hit.ref, text: hit.text.slice(0, 440) }
      : undefined;
    let finding = negative
      ? "Excluido o adicional"
      : hit
        ? "Mencionado"
        : "Sin detalle";
    if (id === "desglose") {
      finding = q.unspecified ? "Desglose incompleto" : "Mencionado";
      evidence = {
        ref: "Importes registrados",
        text: `Materiales ${usd(q.materials)} · Mano de obra ${usd(q.labor)} · Sin desglose ${usd(q.unspecified || 0)}`,
      };
    }
    if (id === "plazo") {
      finding = !q.days
        ? "Sin plazo"
        : original.days && +original.days !== q.days
          ? "Plazos distintos"
          : negative
            ? "Revisar plazo"
            : "Mencionado";
      if (!hit && q.days)
        evidence = { ref: "Plazo registrado", text: q.days + " días" };
    }
    if (id === "importe") {
      const base = total(q) - (q.extra || 0);
      finding = original.bs
        ? "Revisar moneda"
        : original.price && amount(original.price) !== base
          ? "Totales distintos"
          : !original.price
            ? "Cotejar precio base"
            : "Mencionado";
      if (!hit) evidence = { ref: "Precio base registrado", text: usd(base) };
    }
    if (
      id === "garantia" &&
      hit &&
      !negative &&
      !/\d+\s*(mes|año|d[ií]a|semana)/i.test(hit.text)
    )
      finding = "Duración pendiente";
    if (
      id === "impuestos" &&
      hit &&
      !negative &&
      !/inclu|exent|con iva/i.test(hit.text)
    )
      finding = "Confirmar impuestos";
    if (id === "vigencia" && hit && !negative && !/\d/.test(hit.text))
      finding = "Fecha pendiente";
    if (
      id === "vigencia" &&
      matches.some((x) => /sin vigencia|vencid/i.test(x.text))
    )
      finding = "Revisar vigencia";
    if (owner === "especialista") finding = "Revisión técnica";
    if (owner === "equipo" && id !== "importe") {
      evidence = closest(title, fragments);
      const numeric = compareRequirement(title, fragments);
      if (numeric) evidence = numeric.evidence;
      finding =
        numeric?.finding ??
        (evidence ? "Coincidencia por revisar" : "Sin referencia encontrada");
    }
    const log = (q.log ?? []).filter((x) => x.kind === kind && x.rule === id);
    const last = log.at(-1);
    const status =
      last?.action === "verificar"
        ? "Verificado"
        : last?.action === "respuesta"
          ? "Por verificar"
          : last?.action === "reabrir"
            ? "Reabierto"
            : finding === "Mencionado"
              ? "Documentado"
              : "Pendiente";
    return {
      id,
      title,
      question,
      evidence,
      finding,
      custom: owner === "equipo" && id !== "importe",
      owner: owner || "proveedor",
      status,
      log,
      open: status !== "Documentado" && status !== "Verificado",
    };
  });
}
type Scanned = ReturnType<typeof scan>[number];
function needsCheck(old: Scanned | undefined, item: Scanned) {
  return (
    old &&
    item.status === "Documentado" &&
    (old.open ||
      old.status === "Verificado" ||
      old.finding !== item.finding ||
      old.evidence?.text !== item.evidence?.text)
  );
}
export function inspect(f: FileCase, q: Quote) {
  const kind = category(f);
  const prev = q.history?.at(-1);
  let before: ReturnType<typeof scan> = [];
  for (const prior of q.history ?? []) {
    const list = scan(prior, kind, f.requirements);
    for (const [i, item] of list.entries()) {
      if (needsCheck(before[i], item)) {
        item.status = "Por verificar";
        item.open = true;
      }
    }
    before = list;
  }
  const items = scan(q, kind, f.requirements).map((x, i) => {
    const old = before[i];
    const changed =
      old &&
      (old.finding !== x.finding || old.evidence?.text !== x.evidence?.text);
    const recheck = needsCheck(old, x);
    return {
      ...x,
      status: recheck ? "Por verificar" : x.status,
      open: !!recheck || x.open,
      change: !old
        ? undefined
        : changed
          ? "Cambió"
          : old.status === "Verificado" && x.open
            ? "Revisar de nuevo"
            : "Sin cambios",
      previous: old && {
        evidence: old.evidence,
        finding: old.finding,
        status: old.status,
        log: old.log,
      },
    };
  });
  const pending = items.filter((x) => x.open);
  const ask = pending.filter(
    (x) => x.owner === "proveedor" && x.status !== "Por verificar",
  );
  const technical = pending.filter((x) => x.owner === "especialista");
  const next = technical.length
    ? "Solicita revisión profesional."
    : pending.some((x) => x.status === "Por verificar")
      ? "Revisa la nueva evidencia."
      : ask.length
        ? "Pide los datos que faltan al proveedor."
        : pending.length
          ? "Coteja la oferta con el expediente."
          : "Prepara la propuesta para discusión.";
  return {
    kind,
    category: cases[kind].title,
    round: (q.history?.length || 0) + 1,
    previousTotal: prev ? total(prev) : undefined,
    items,
    pending,
    ask,
    technical,
    next,
  };
}
export type Finding = ReturnType<typeof inspect>["items"][number];
export function replaceQuote(f: FileCase, q: Quote) {
  return validate({
    ...f,
    quotes: f.quotes.map((x) => (x.id === q.id ? q : x)),
  });
}
export function saveOffer(f: FileCase, next: Quote) {
  const old = f.quotes.find((x) => x.id === next.id);
  if (!old)
    return validate({
      ...f,
      quotes: [...f.quotes, { ...next, ticket: crypto.randomUUID() }],
      selected: f.selected || next.id,
    });
  const { history = [], revisions = [], letters, ...snapshot } = old;
  const fields = [
    "name",
    "materials",
    "labor",
    "days",
    "extra",
    "unspecified",
    "sourceText",
    "note",
    "clarification",
  ] as const;
  if (!fields.some((k) => (old[k] || "") !== (next[k] || ""))) return f;
  const date = today();
  return replaceQuote(f, {
    ...next,
    letters,
    ticket: crypto.randomUUID(),
    log: [],
    history: [...history, { ...snapshot, saved: date }],
    revisions:
      total(old) === total(next) && old.clarification === next.clarification
        ? revisions
        : [
            {
              id: crypto.randomUUID(),
              date,
              previous: total(old),
              current: total(next),
              reason: next.clarification || "Oferta actualizada",
            },
            ...revisions,
          ],
  });
}
type Action = NonNullable<Quote["log"]>[number]["action"];
export function record(
  f: FileCase,
  q: Quote,
  rule: string,
  action: Action,
  note: string,
) {
  const { items, kind } = inspect(f, q);
  const item = items.find((x) => x.id === rule);
  if (!item) throw Error("Observación desconocida.");
  if (
    action === "reabrir"
      ? item.open && item.status !== "Por verificar"
      : !item.open
  )
    throw Error("La observación cambió. Revisa su estado.");
  if (action === "respuesta" && item.owner !== "proveedor")
    throw Error("Este punto requiere revisión del equipo.");
  if (note.trim().length < 3 || note.length > 800)
    throw Error("Indica el respaldo de la decisión en 3 a 800 caracteres.");
  return replaceQuote(f, {
    ...q,
    log: [
      ...(q.log ?? []),
      { kind, rule, action, note: note.trim(), date: today() },
    ],
  });
}
const ticket = z.object({
  ticket: z.uuid(),
  kind: z.int().min(0).max(6),
  round: z.int().positive(),
  ids: z.array(z.string().max(40)).min(1).max(20),
  room: z
    .string()
    .regex(/^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    .optional(),
});
export function invitation(f: FileCase, q: Quote, room?: string) {
  const { kind, round, ask } = inspect(f, q);
  return ticket.parse({
    ticket: q.ticket,
    kind,
    round,
    ids: ask.map((x) => x.id),
    ...(room ? { room } : {}),
  });
}
export function readInvite(hash: string) {
  if (hash.length > 2400) throw Error();
  const t = ticket.parse(JSON.parse(decodeURIComponent(hash)));
  const ids = new Set(t.ids);
  const questions = rules(t.kind).filter(
    ([id, , , , owner]) => !owner && ids.has(id),
  );
  if (questions.length !== t.ids.length) throw Error();
  return { ...t, questions };
}
export function receive(f: FileCase, q: Quote, raw: string) {
  if (raw.length > 30000) throw Error("Respuesta demasiado larga.");
  const data = ticket
    .extend({
      answers: z.record(z.string(), z.string().trim().min(3).max(800)),
    })
    .parse(JSON.parse(raw));
  const current = invitation(f, q);
  if (
    current.ticket !== data.ticket ||
    current.kind !== data.kind ||
    current.round !== data.round
  )
    throw Error("La respuesta corresponde a otra oferta o ronda.");
  const entries = Object.entries(data.answers);
  const sent = new Set(data.ids),
    allowed = new Set(current.ids);
  if (
    !entries.length ||
    entries.some(([id]) => !allowed.has(id) || !sent.has(id))
  )
    throw Error("Hay respuestas duplicadas o puntos que ya cambiaron.");
  for (const [rule, note] of entries)
    f = record(
      f,
      f.quotes.find((x) => x.id === q.id)!,
      rule,
      "respuesta",
      note,
    );
  return f;
}
export function packageTexts(f: FileCase, q: Quote) {
  const r = inspect(f, q);
  const label = `${f.demo ? "[Ejemplo ficticio] " : ""}${q.name} · ${r.category} · Ronda ${r.round}`;
  const letter =
    label +
    "\n\n" +
    (r.ask.length
      ? "Por favor aclaren estos puntos e indiquen si cambia el total o el plazo.\n\n" +
        r.ask.map((x) => `[${x.id}] ${x.question}`).join("\n") +
        "\n\nGracias. Esta consulta no autoriza trabajos."
      : "Sin consultas abiertas para el proveedor.");
  const tech =
    label +
    "\n\n" +
    (r.technical.map((x) => x.question).join("\n") ||
      "Sin solicitudes técnicas pendientes en esta lista.") +
    "\nEste control documental no certifica la seguridad de la obra.";
  const report = [
    label,
    `Total ${usd(total(q))} USD · ${r.pending.length} pendientes. ${r.next}`,
    ...r.items.map((x) =>
      [
        `${x.title} · ${x.status} · ${x.finding}`,
        x.question,
        x.evidence && `${x.evidence.ref} · ${x.evidence.text}`,
        ...x.log.map((a) => a.date + " · " + a.action + " · " + a.note),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n\n");
  return {
    "01-consulta.txt": letter,
    "02-alcance-tecnico.txt": tech,
    "03-revision.txt": report,
    "04-observaciones.json": JSON.stringify(
      {
        demo: f.demo,
        proveedor: q.name,
        ronda: r.round,
        observaciones: r.items,
      },
      null,
      2,
    ),
    "05-propuesta.txt": draft(f),
  };
}
export function draft(f: FileCase) {
  const q = f.quotes.find((x) => x.id === f.selected)!;
  const { pending } = inspect(f, q);
  return (
    proposal(f, false) +
    (pending.length
      ? "\n\nFalta revisar en la oferta elegida: " +
        pending
          .map((x) => (x.custom ? "requisito interno" : x.title.toLowerCase()))
          .join(", ") +
        "."
      : "")
  );
}
