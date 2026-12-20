import { z } from "zod";
const label = z.string().trim().min(1).max(120);
const money = z.int().min(0).max(10_000_000_000);
const date = z.iso.date();
const unit = z.object({ name: label, bp: z.int().min(1).max(10000) });
export const letterSchema = z.object({
  format: z.literal("pilar-carta-1"),
  id: z.uuid(),
  date,
  round: z.int().positive(),
  kind: z.int().min(0).max(6),
  provider: label,
  demo: z.boolean(),
  points: z
    .array(
      z.object({
        rule: label,
        request: z.string().trim().min(5).max(380),
        reference: z
          .string()
          .regex(/^Pág\. \d+ · línea \d+$/)
          .optional(),
      }),
    )
    .min(1)
    .max(15),
});
export type Letter = z.infer<typeof letterSchema>;
const offer = z.object({
  id: label,
  name: label,
  materials: money,
  labor: money,
  extra: money.optional(),
  unspecified: money.optional(),
  sourceText: z.string().max(24000).optional(),
  clarification: z.string().max(800).optional(),
  days: z.int().nonnegative().max(9999),
  note: z.string().max(1200),
  ticket: z.uuid().optional(),
  log: z
    .array(
      z.object({
        kind: z.int().min(0).max(6),
        rule: label,
        action: z.enum(["respuesta", "verificar", "reabrir"]),
        note: z.string().trim().min(3).max(800),
        date,
      }),
    )
    .optional(),
});
export const caseSchema = z.object({
  id: label,
  demo: z.boolean(),
  job: label.optional(),
  requirements: z
    .array(
      z.object({
        id: z.uuid(),
        text: z.string().trim().min(4).max(320),
        source: z.string().trim().min(1).max(140),
      }),
    )
    .max(12)
    .optional(),
  rate: z.number().positive().max(1e7).optional(),
  rateSource: label.optional(),
  rateDate: label.optional(),
  collectionAccount: z
    .object({
      bank: z.string().regex(/^0\d{3}$/),
      phone: z.string().regex(/^04\d{9}$/),
      documentType: z.enum(["V", "E", "J", "G"]),
      documentId: z.string().regex(/^\d{5,10}$/),
      holder: label,
    })
    .optional(),
  aiReport: z
    .object({
      generatedAt: label,
      provider: label,
      model: label,
      summary: z.string().trim().min(1).max(1600),
      riskLevel: z.enum(["Bajo", "Medio", "Alto"]),
      findings: z
        .array(
          z.object({
            title: label,
            severity: z.enum(["alta", "media", "baja"]),
            detail: z.string().trim().min(1).max(800),
            quoteName: label.optional(),
          }),
        )
        .max(20),
      questions: z
        .array(
          z.object({
            provider: label,
            question: z.string().trim().min(1).max(400),
          }),
        )
        .max(20),
      recommendation: z.string().trim().min(1).max(1200),
    })
    .optional(),
  publicCampaign: z
    .object({
      enabled: z.boolean(),
      headline: z.string().trim().min(4).max(160).optional(),
      story: z.string().trim().max(1200).optional(),
      quorum: z.int().min(1).max(500).optional(),
    })
    .optional(),
  votes: z
    .array(
      z.object({
        id: label,
        voter: label,
        unit: label.optional(),
        decision: z.enum(["Aprueba", "Observación", "En contra"]),
        comment: z.string().max(400).optional(),
        date,
      }),
    )
    .max(500)
    .optional(),
  pledges: z
    .array(
      z.object({
        id: label,
        contributor: label,
        unit: label.optional(),
        cents: money.positive(),
        amountBs: z.number().positive().max(1e12).optional(),
        bank: z
          .string()
          .regex(/^0\d{3}$/)
          .optional(),
        ref: label,
        date,
        status: z.enum(["Pendiente", "Aprobado", "Rechazado"]),
        vippoNote: z.string().max(400).optional(),
        reviewedBy: label.optional(),
      }),
    )
    .max(500)
    .optional(),
  milestones: z
    .array(
      z.object({
        id: label,
        title: label,
        percent: z.int().min(0).max(100),
        status: z.enum(["Pendiente", "En curso", "Completado"]),
        date: date.optional(),
        note: z.string().max(800).optional(),
        photo: z
          .string()
          .regex(/^(?:\/d[0-5]\.jpg|data:image\/jpeg;base64,[\w+/=]+|)$/)
          .optional(),
      }),
    )
    .max(20)
    .optional(),
  allocation: z.enum(["equal", "document", "project"]).optional(),
  name: label,
  place: label,
  date,
  state: z.enum(["En evaluación", "Aprobado", "En reparación", "Finalizado"]),
  damages: z.array(
    z.object({
      id: label,
      title: label,
      place: label,
      priority: z.enum(["Alta", "Media", "Baja"]),
      note: z.string().max(1200),
      image: z
        .string()
        .regex(/^(?:\/d[0-5]\.jpg|data:image\/jpeg;base64,[\w+/=]+|)$/),
      date,
    }),
  ),
  event: z
    .object({
      magnitude: z.number().min(0).max(10),
      depth: z.number().min(0).max(1000),
      time: label,
      place: label,
      source: label,
      trace: z.array(z.number()).max(5000),
      station: label,
    })
    .nullable(),
  quotes: z.array(
    z.object({
      ...offer.shape,
      letters: z.array(letterSchema).max(100).optional(),
      history: z.array(offer.extend({ saved: date })).optional(),
      revisions: z
        .array(
          z.object({
            date,
            id: label.optional(),
            previous: z.int().nonnegative(),
            current: z.int().nonnegative(),
            reason: z.string().max(800),
          }),
        )
        .optional(),
    }),
  ),
  selected: z.string(),
  units: z.array(unit).min(1).max(500),
  payments: z.array(
    z.object({
      unit: label,
      cents: money.positive(),
      date,
      ref: label,
      channel: z
        .enum(["Manual", "Pago Móvil", "Transferencia", "Efectivo"])
        .optional(),
      verified: z.enum(["manual", "vippo_sandbox", "vippo_live"]).optional(),
      bank: z
        .string()
        .regex(/^0\d{3}$/)
        .optional(),
      amountBs: z.number().positive().max(1e12).optional(),
      verificationNote: z.string().max(400).optional(),
    }),
  ),
  notes: z.array(
    z.object({
      id: label,
      title: label,
      body: z.string().trim().min(1).max(3000),
      date,
      source: label,
    }),
  ),
  plan: z.object({
    provider: label,
    initial: z.int().min(0).max(100),
    count: z.int().min(1).max(48),
    interval: z.int().min(1).max(365),
  }),
});
export type FileCase = z.infer<typeof caseSchema>;
export type Damage = FileCase["damages"][number];
export type Quote = FileCase["quotes"][number];
export type Payment = FileCase["payments"][number];
export type CollectionAccount = NonNullable<FileCase["collectionAccount"]>;
export type AiReport = NonNullable<FileCase["aiReport"]>;
export type Vote = NonNullable<FileCase["votes"]>[number];
export type Pledge = NonNullable<FileCase["pledges"]>[number];
export type Milestone = NonNullable<FileCase["milestones"]>[number];
export const total = (q?: Quote) =>
  q ? q.labor + q.materials + (q.extra ?? 0) + (q.unspecified ?? 0) : 0;
export const usd = (n: number) =>
  "$" +
  (n / 100).toLocaleString("es-VE", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const today = () =>
  new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
export const fmt = (s: string) =>
  new Date(s + "T12:00:00")
    .toLocaleDateString("es-VE", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replaceAll(" de ", " ")
    .replace(".", "");
export function equal(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 500)
    throw Error("Indica entre 1 y 500 apartamentos.");
  return Array.from({ length: count }, (_, i) => ({
    name: String(i + 1).padStart(2, "0"),
    bp: Math.floor(10000 / count) + Number(i < 10000 % count),
  }));
}
export function parseUnits(text: string) {
  const rows = text
    .trim()
    .split(/\n/)
    .map((row) => {
      const [name, value, ...extra] = row.split(";");
      if (
        !name?.trim() ||
        !/^\d{1,3}([.,]\d{1,2})?$/.test(value?.trim()) ||
        extra.length
      )
        throw Error("Usa una línea por apartamento con el formato 1A;4,25");
      return {
        name: name.trim(),
        bp: Math.round(Number(value.replace(",", ".")) * 100),
      };
    });
  if (
    rows.length > 500 ||
    rows.some((r) => !r.bp) ||
    new Set(rows.map((r) => r.name.toUpperCase())).size !== rows.length
  )
    throw Error("Usa hasta 500 nombres únicos y porcentajes positivos.");
  if (rows.reduce((s, r) => s + r.bp, 0) !== 10000)
    throw Error("Las alícuotas deben sumar exactamente 100 %.");
  return rows;
}
export function split(cents: number, units: FileCase["units"]) {
  if (
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    units.reduce((s, x) => s + x.bp, 0) !== 10000
  )
    throw Error("Revisa el monto y las alícuotas.");
  const shares = units.map((u, i) => ({
    i,
    amount: Math.floor((cents * u.bp) / 10000),
    rest: (cents * u.bp) % 10000,
  }));
  const missing = cents - shares.reduce((a, b) => a + b.amount, 0);
  for (const x of [...shares].sort((a, b) => b.rest - a.rest).slice(0, missing))
    x.amount++;
  return shares.map(({ i, amount }) => ({ ...units[i], amount }));
}
export function breakdown(f: FileCase) {
  const quote = f.quotes.find((x) => x.id === f.selected);
  const cost = total(quote),
    paid = f.payments.reduce((a, b) => a + b.cents, 0);
  const rows = split(cost, f.units).map((u, i) => ({
    ...u,
    amount:
      f.allocation === "equal"
        ? Math.floor(cost / f.units.length) + Number(i < cost % f.units.length)
        : u.amount,
    paid: f.payments.reduce((a, b) => (b.unit === u.name ? a + b.cents : a), 0),
  }));
  return {
    quote,
    cost,
    paid,
    rows,
    percent: cost ? Math.round((paid / cost) * 1000) / 10 : 0,
  };
}
export function validate(value: unknown) {
  const f = caseSchema.parse(value);
  const { quote, rows } = breakdown(f);
  for (const q of f.quotes) {
    const rounds = new Set<number>();
    for (const l of q.letters ?? []) {
      if (
        l.round > (q.history?.length ?? 0) + 1 ||
        rounds.has(l.round) ||
        new Set(l.points.map((p) => p.rule)).size !== l.points.length
      )
        throw Error("Revisa las cartas y sus rondas.");
      rounds.add(l.round);
    }
  }
  if (
    f.allocation === "project" &&
    (f.units.length !== 1 || f.units[0].name !== "Proyecto")
  )
    throw Error("Revisa el fondo del proyecto.");
  if (
    f.allocation === "equal" &&
    f.units.some(
      (u, i) =>
        u.bp !==
        Math.floor(10000 / f.units.length) + Number(i < 10000 % f.units.length),
    )
  )
    throw Error("Verifica el reparto en partes iguales.");
  for (const list of [f.damages, f.quotes, f.notes, f.requirements ?? []])
    if (new Set(list.map((x) => x.id)).size !== list.length)
      throw Error("Identificadores repetidos.");
  if (!f.quotes.length && f.selected)
    throw Error("Falta el presupuesto seleccionado.");
  if ((f.quotes.length && !quote) || f.quotes.some((q) => !total(q)))
    throw Error("Selecciona un presupuesto con un monto positivo.");
  if (
    new Set(rows.map((x) => x.name)).size !== rows.length ||
    f.payments.some((p) => !rows.some((x) => x.name === p.unit))
  )
    throw Error("Revisa los apartamentos y sus abonos.");
  if (rows.some((x) => x.paid > x.amount))
    throw Error(
      "Un apartamento tiene abonos que superan su aporte con este cambio. Revisa la recaudación.",
    );
  return f;
}
export function schedule(amount: number, p: FileCase["plan"]) {
  const initial = Math.round((amount * p.initial) / 100);
  const rest = amount - initial;
  return [
    initial,
    ...Array.from(
      { length: p.count },
      (_, i) => Math.floor(rest / p.count) + Number(i < rest % p.count),
    ),
  ];
}
export function readTrace(text: string) {
  if (!text.trim()) return [];
  const samples = text
    .trim()
    .split(/[\n;,\s]+/)
    .map(Number);
  if (
    samples.length < 2 ||
    samples.length > 5000 ||
    samples.some((s) => !Number.isFinite(s))
  )
    throw Error(
      "Usa de 2 a 5000 amplitudes numéricas, con punto decimal y separadas por coma o salto de línea.",
    );
  return samples;
}
export function blank(
  id: string,
  name: string,
  place: string,
  count?: number,
): FileCase {
  return {
    id,
    name,
    place,
    date: today(),
    demo: false,
    state: "En evaluación",
    damages: [],
    event: null,
    quotes: [],
    selected: "",
    allocation: count === undefined ? "project" : "equal",
    units:
      count === undefined ? [{ name: "Proyecto", bp: 10000 }] : equal(count),
    payments: [],
    notes: [],
    plan: { provider: "Plan propio", initial: 40, count: 3, interval: 14 },
  };
}
export function example(): FileCase {
  let seed = 37;
  const trace = Array.from({ length: 640 }, (_, i) => {
    seed = (seed * 16807) % 2147483647;
    const bump = (x: number, width: number) =>
      Math.exp(-Math.abs(i - x) / width);
    return +(
      (seed / 1073741824 - 1) *
      (0.035 +
        0.36 * bump(95, 16) +
        1.16 * bump(226, 38) +
        0.5 * bump(331, 35) +
        0.22 * bump(447, 29) +
        0.09 * bump(546, 22))
    ).toFixed(4);
  });
  const units = Array.from({ length: 24 }, (_, i) => ({
    name: `${Math.floor(i / 4) + 1}${"ABCD"[i % 4]}`,
    bp: [400, 420, 430, 416][i % 4] + Number(i % 4 === 3 && i < 16),
  }));
  const damages: Damage[] = [
    [
      "Grieta en columna",
      "Planta baja · Pasillo principal",
      "Alta",
      "Fisura diagonal visible junto a la ventana. Solicitar inspección profesional.",
    ],
    [
      "Desprendimiento de fachada",
      "Piso 3 · Balcón exterior",
      "Alta",
      "Se observa mampostería expuesta.",
    ],
    [
      "Fractura en el piso",
      "Planta baja · Vestíbulo",
      "Media",
      "Dos piezas de terrazo levantadas.",
    ],
    [
      "Vidrio agrietado",
      "Piso 2 · Ventana del pasillo",
      "Media",
      "Grieta desde el borde superior.",
    ],
    [
      "Fuga en tubería",
      "Sótano · Cuarto de bombas",
      "Alta",
      "Goteo en la unión del tubo.",
    ],
    [
      "Desgaste de escalón",
      "Piso 1 · Escalera norte",
      "Baja",
      "Falta parte del borde del escalón.",
    ],
  ].map(([title, place, priority, note], i) => ({
    title,
    place,
    priority: priority as Damage["priority"],
    note,
    id: String(i),
    date: "2026-12-" + (18 - Math.floor(i / 2)),
    image: `/d${i}.jpg`,
  }));
  return {
    ...blank("EXP-2026-001", "Residencias El Ávila", "Chacao, Caracas", 24),
    demo: true,
    allocation: "document",
    date: "2026-12-15",
    damages,
    units,
    event: {
      magnitude: 5.2,
      depth: 12,
      time: "2026-12-15T08:42",
      place: "Noreste de Caracas",
      source: "Señal simulada",
      trace,
      station: "CCS-01",
    },
    quotes: [
      {
        id: "1",
        name: "Constructora Andina",
        materials: 840000,
        labor: 405000,
        days: 21,
        note: "Seis reparaciones, retiro de escombros y garantía de 6 meses.",
      },
      {
        id: "2",
        name: "Obras del Este",
        materials: 950000,
        labor: 430000,
        days: 18,
        note: "Incluye retiro de escombros y garantía de 12 meses.",
      },
      {
        id: "3",
        name: "Soluciones Miranda",
        materials: 800000,
        labor: 390000,
        days: 30,
        note: "No incluye retiro de escombros ni sustitución del vidrio.",
      },
    ],
    selected: "1",
    payments: units.slice(0, 12).map((u, i) => ({
      unit: u.name,
      cents: 41500,
      date: "2026-12-19",
      ref: "Demo " + (i + 1),
    })),
    notes: [
      {
        id: "n1",
        title: "Solicitud de inspección",
        date: "2026-12-18",
        source: "WhatsApp",
        body: "La junta acordó pedir una evaluación profesional antes de autorizar la obra.",
      },
      {
        id: "n2",
        title: "Comparación de propuestas",
        date: "2026-12-17",
        source: "Asamblea",
        body: "Se solicitaron tres cotizaciones con desglose de materiales y mano de obra.",
      },
    ],
  };
}
