import { saveOffer } from "./inspection.ts";
import { useState, type FormEvent } from "react";
import {
  Upload,
  Check,
  ScanText,
  Copy,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { amount, extract, exclusion } from "./review.ts";
import { usd, total, type FileCase, type Quote } from "./model.ts";
import { aiExtractQuote } from "./ai.ts";
import {
  checkReply,
  saveReply,
  checkedLetter,
  type Reply,
} from "./corrections.ts";
export async function readDocument(file: File) {
  if (file.size > 10e6) throw Error("Elige un PDF de hasta 10 MB.");
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
  });
  task.onPassword = () => {
    void task.destroy();
  };
  try {
    const doc = await task.promise;
    if (doc.numPages > 20)
      throw Error("Elige una cotización de hasta 20 páginas.");
    const attachments = await doc.getAttachments();
    for (const key of ["pilar-carta.json", "pilar-respuesta.json"] as const) {
      const entry =
        attachments instanceof Map
          ? attachments.get(key)
          : (
              attachments as Record<
                string,
                { content?: Uint8Array | null }
              > | null
            )?.[key];
      if (!entry) continue;
      const data = entry.content ?? (await doc.getAttachmentContent(key));
      if (!data) continue;
      if (data.length > 180000) throw Error("El adjunto supera el límite.");
      const input = JSON.parse(new TextDecoder().decode(data));
      if (key === "pilar-carta.json") {
        return { kind: "letter" as const, letter: checkedLetter(input) };
      }
      return { kind: "reply" as const, input: input as unknown };
    }
    const lines = await Promise.all(
      Array.from({ length: doc.numPages }, async (_, n) => {
        const i = n + 1;
        const page = await doc.getPage(i);
        const text = await page.getTextContent();
        return text.items
          .map((s) => ("str" in s ? s.str + (s.hasEOL ? "\n" : " ") : ""))
          .join("")
          .trim();
      }),
    );
    const source = lines.join("\f");
    if (!source.trim())
      throw Error("Este PDF parece escaneado. Escribe los montos manualmente.");
    if (source.length > 24000)
      throw Error(
        "El documento es muy extenso. Pega solo el texto de la cotización.",
      );
    return { kind: "text" as const, source };
  } finally {
    await task.destroy();
  }
}
export async function readBudget(file: File) {
  const doc = await readDocument(file);
  if (doc.kind !== "text")
    throw Error(
      "El archivo debe ser una cotización o un pliego, no una carta de Pilar.",
    );
  return doc.source;
}
export function Message({
  value,
  label = "Abrir WhatsApp",
}: {
  value: string;
  label?: string;
}) {
  const [feedback, set] = useState("");
  return (
    <div className="msgButtons">
      <button
        type="button"
        className="btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            set("Copiado");
          } catch {
            set("Selecciona y copia el texto");
          }
          setTimeout(() => set(""), 2500);
        }}
      >
        <Copy />
        {feedback || "Copiar texto"}
      </button>
      <a
        className="btn green"
        target="_blank"
        rel="noreferrer"
        href={"https://wa.me/?text=" + encodeURIComponent(value)}
      >
        <MessageCircle />
        {label}
      </a>
    </div>
  );
}
const digits = (n?: number) => (n ? String(n / 100) : "");
export function QuoteForm({
  f,
  id,
  save,
  close,
}: {
  f: FileCase;
  id: string;
  save: (value: FileCase) => Promise<void>;
  close: () => void;
}) {
  const q = f.quotes.find((x) => x.id === id);
  const [reply, setReply] = useState<Reply>();
  const [source, setSource] = useState(q?.sourceText ?? "");
  const [v, set] = useState({
    name: q?.name ?? "",
    price: digits(total(q) - (q?.extra || 0)),
    materials: digits(q?.materials),
    labor: digits(q?.labor),
    extra: digits(q?.extra),
    days: q?.days ? String(q.days) : "",
  });
  const [note, setNote] = useState(q?.note ?? ""),
    [response, setResponse] = useState(q?.clarification ?? "");
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [hint, say] = useState("");
  function read(text: string, fallback = "") {
    const { bs, ...found } = extract(text);
    set({ ...found, name: found.name || fallback, extra: "" });
    say(
      bs
        ? "Detecté bolívares. Ingresa los importes ya convertidos a USD."
        : "Revisa los campos sugeridos y añade por separado cualquier extra confirmado.",
    );
    fail("");
  }
  async function readWithAi() {
    if (!source.trim()) return;
    wait(true);
    fail("");
    try {
      const res = await aiExtractQuote(source, f.rate, f.job);
      const d = res.data;
      set({
        name: d.name || v.name,
        price: d.price || v.price,
        materials: d.materials || v.materials,
        labor: d.labor || v.labor,
        extra: d.extra || v.extra,
        days: d.days || v.days,
      });
      if (d.note) setNote(d.note);
      const warn = d.warnings.length ? " · " + d.warnings.join(" ") : "";
      say(
        `Sugerido por IA (${res.model}, moneda ${d.detectedCurrency}). Revisa los importes antes de guardar.${warn}`,
      );
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "No se pudo extraer con IA. Usa Extraer datos o llena los campos manualmente.",
      );
    } finally {
      wait(false);
    }
  }
  const field = (key: keyof typeof v, label: string, required = false) => (
    <label>
      {label}
      <input
        name={key}
        required={required}
        value={v[key]}
        inputMode={
          key === "name" ? "text" : key === "days" ? "numeric" : "decimal"
        }
        maxLength={key === "name" ? 120 : 15}
        placeholder={
          key === "name"
            ? "Nombre del proveedor"
            : key === "days"
              ? "Sin confirmar"
              : "0,00"
        }
        onChange={(ev) => set({ ...v, [key]: ev.target.value })}
      />
    </label>
  );
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    wait(true);
    fail("");
    try {
      const materials = amount(v.materials),
        labor = amount(v.labor),
        extra = amount(v.extra),
        base = v.price ? amount(v.price) : materials + labor;
      if (!base || !v.name.trim())
        throw Error("Indica el proveedor y el precio base o su desglose.");
      if (base < materials + labor)
        throw Error(
          "Los materiales y la mano de obra superan el precio base. Corrige los importes antes de guardar.",
        );
      if (v.days && !/^[1-9]\d{0,3}$/.test(v.days))
        throw Error("Indica el plazo en días enteros o déjalo vacío.");
      const item: Quote = {
        id: q?.id ?? crypto.randomUUID(),
        name: v.name,
        materials,
        labor,
        extra,
        unspecified: base - materials - labor,
        sourceText: source,
        days: Number(v.days),
        note,
        clarification: response.trim(),
      };
      await save(reply ? saveReply(f, item, reply) : saveOffer(f, item));
    } catch (e) {
      fail(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Revisa los campos y los límites de los montos.",
      );
      wait(false);
    }
  }
  const gap = exclusion(source + "\n" + note);
  let preview = 0;
  try {
    preview =
      (amount(v.price) || amount(v.materials) + amount(v.labor)) +
      amount(v.extra);
  } catch {}
  return (
    <form onSubmit={submit} className="quote-form">
      <label>
        Texto del presupuesto (opcional)
        <textarea
          rows={4}
          maxLength={24000}
          value={source}
          readOnly={!!reply}
          onChange={(e) => {
            setSource(e.target.value);
            say("");
          }}
          placeholder={
            "Pega el mensaje de WhatsApp o carga un PDF.\nProveedor: Hidro Norte\nMateriales $600. Mano de obra $180. Plazo 3 días."
          }
        />
      </label>
      {q && q.sourceText !== source && (
        <p className="attention">
          Este cambio abre otra ronda. Revisa el precio, las notas, los
          adicionales y la respuesta anterior antes de guardar. El historial
          conserva la versión previa.
        </p>
      )}
      <div className="msgButtons">
        <label className="btn upload">
          <Upload />
          Cargar PDF
          <input
            aria-label="Cargar PDF"
            disabled={busy}
            type="file"
            accept=".pdf,application/pdf"
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              if (!file) return;
              ev.target.value = "";
              wait(true);
              fail("");
              try {
                const doc = await readDocument(file);
                if (doc.kind === "letter")
                  throw Error(
                    "Abre esta carta en Revisión previa e importa aquí el PDF de respuesta.",
                  );
                const response =
                  doc.kind === "reply" ? checkReply(doc.input, q) : undefined;
                const t = doc.kind === "text" ? doc.source : response!.source;
                setReply(response);
                setSource(t);
                setNote("");
                setResponse("");
                read(t, q?.name);
              } catch (e) {
                fail(
                  e instanceof Error &&
                    /^(El|Esta|La respuesta|Abre)/.test(e.message)
                    ? e.message
                    : "No se pudo leer el PDF. Pega el texto o escribe los montos.",
                );
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={!source.trim() || busy}
          onClick={() => read(source)}
        >
          <ScanText />
          Extraer datos
        </button>
        <button
          type="button"
          className="btn"
          disabled={!source.trim() || busy}
          onClick={readWithAi}
        >
          <Sparkles />
          Extraer con IA
        </button>
      </div>
      <small>
        {hint ||
          "También puedes llenar los campos directamente. Los importes se registran en USD."}
      </small>
      {reply && (
        <div className="attention">
          <b>Respuesta a la carta · Ronda {reply.round}</b>
          <p>
            Datos del adjunto. Confirma que el texto y los montos coinciden con
            la oferta original. Revisa los adicionales por separado. Las
            respuestas quedan por verificar.
          </p>
          {reply.answers.map((a, i) => (
            <p key={a.rule}>
              {i + 1}. {a.note}
            </p>
          ))}
          <button
            type="button"
            className="back"
            onClick={() => setReply(undefined)}
          >
            Descartar respuestas y editar texto
          </button>
        </div>
      )}
      {field("name", "Proveedor", true)}
      <div className="fields">
        {field("price", "Precio base (USD)")}
        {field("days", "Plazo en días")}
      </div>
      <div className="fields">
        {field("materials", "Materiales (USD)")}
        {field("labor", "Mano de obra (USD)")}
      </div>
      <small>
        Si solo tienes el total, escríbelo en precio base. Si tienes el
        desglose, Pilar sumará ambas partes.
      </small>
      <label>
        Alcance, exclusiones y garantía
        <textarea
          value={note}
          maxLength={1200}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {gap && (
        <p className="attention">
          Revisa esta condición del proveedor <b>«{gap.slice(0, 250)}»</b>.
          Confirma si implica un gasto adicional.
        </p>
      )}
      {field("extra", "Costos adicionales fuera del precio base (USD)")}
      <label>
        Respuesta del proveedor (opcional)
        <textarea
          placeholder="¿Qué aclaró sobre los faltantes?"
          maxLength={800}
          value={response}
          onChange={(e) => setResponse(e.target.value)}
        />
      </label>
      <div className="between">
        <b>Total para comparar</b>
        <strong>{usd(preview)}</strong>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <footer>
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
        <button type="submit" className="btn green" disabled={busy}>
          <Check />
          {busy ? "Procesando…" : "Guardar presupuesto"}
        </button>
      </footer>
    </form>
  );
}
