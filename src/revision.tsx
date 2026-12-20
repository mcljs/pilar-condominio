import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowLeft,
  ClipboardCheck,
  Download,
  FileDiff,
  MessagesSquare,
  ScanText,
  CheckCircle2,
  CircleDashed,
  ClipboardList,
  Sparkles,
  Send,
  FileCheck2,
  ExternalLink,
} from "lucide-react";
import {
  inspect,
  documentLines,
  record,
  readInvite,
  invitation,
  receive,
  packageTexts,
  replaceQuote,
  type Finding,
} from "./inspection.ts";
import { cases } from "./review.ts";
import { usd, total, type Quote, type FileCase, type Letter } from "./model.ts";
import { Message } from "./quote.tsx";
import { apiProviderSubmit } from "./sync.ts";
import { aiInspectOffer } from "./ai.ts";
import {
  backcheck,
  issueLetter,
  locateCitation,
  suggestedPoints,
} from "./corrections.ts";
import { letterPdf } from "./letter-pdf.ts";
import "./revision.css";
type Props = {
  f: FileCase;
  room?: string;
  store: (f: FileCase) => Promise<void>;
  open: (name: string, id?: string) => void;
};
export function ReviewLink({ f }: { f: FileCase }) {
  const q = f.quotes.find((x) => x.id === f.selected);
  if (!q) return null;
  const r = inspect(f, q);
  return (
    <Link to="/revision" className="reviewLink">
      <ClipboardCheck />
      <span>
        <b>Revisar alcance</b>
        <small>
          {q.name} · {r.pending.length} de {r.items.length} puntos pendientes.{" "}
          {r.next}
        </small>
      </span>
      <ArrowRight />
    </Link>
  );
}
function getInvitation() {
  try {
    return readInvite(location.hash.slice(1));
  } catch {
    return null;
  }
}
export function Provider() {
  const [t] = useState(getInvitation);
  const [reply, set] = useState("");
  const [sending, setSending] = useState(false);
  const [sentInfo, setSentInfo] = useState("");
  if (!t)
    return (
      <main className="narrow">
        <h1>Enlace incompleto</h1>
        <p>Solicita el enlace de revisión al equipo de la obra.</p>
      </main>
    );
  const { questions, ...ticket } = t;
  async function sendLive() {
    if (!t?.room || !reply.startsWith("{")) return;
    setSending(true);
    setSentInfo("");
    try {
      const parsed = JSON.parse(reply);
      const res = await apiProviderSubmit(t.room, parsed);
      setSentInfo(
        `Respuestas enviadas en vivo a la sala ${res.room} (v${res.version}, ${res.recorded} puntos registrados). El equipo ya puede revisarlas.`,
      );
    } catch (err) {
      setSentInfo(
        err instanceof Error
          ? err.message
          : "No se pudo enviar en línea. Devuelve el bloque de texto al equipo.",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <main className="narrow provider">
      <b>Pilar · Consulta al proveedor</b>
      <h1>{cases[t.kind].title}</h1>
      <p>
        Ronda {t.round} · Responde lo que puedas confirmar. Indica cambios de
        precio o plazo. Evita datos personales.
      </p>
      <form
        className="sheet"
        onChange={() => {
          set("");
          setSentInfo("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const answers = Object.fromEntries(
            [...new FormData(e.currentTarget)]
              .map(([k, v]) => [k, String(v).trim()] as const)
              .filter(([, v]) => v),
          );
          if (
            !Object.keys(answers).length ||
            Object.values(answers).some((x) => x.length < 3)
          )
            return set("Escribe al menos tres caracteres por respuesta.");
          set(JSON.stringify({ ...ticket, answers }));
        }}
      >
        {questions.map(([id, title, ask]) => (
          <label key={id}>
            {ask}
            <textarea
              aria-label={title}
              rows={2}
              maxLength={800}
              name={id}
              placeholder="Escribe tu respuesta…"
            />
          </label>
        ))}
        <button type="submit" className="btn green">
          Preparar respuestas <ArrowRight />
        </button>
        {reply.startsWith("{") ? (
          <>
            {t.room && (
              <>
                <button
                  type="button"
                  className="btn green"
                  disabled={sending}
                  onClick={sendLive}
                >
                  <Send size={15} />
                  {sending
                    ? "Enviando a la sala…"
                    : "Enviar directo al equipo (sala sincronizada)"}
                </button>
                {sentInfo && (
                  <p role="status" className="attention">
                    {sentInfo}
                  </p>
                )}
              </>
            )}
            <p>
              Devuelve este bloque completo a quien te envió la consulta. La
              otra persona debe importarlo y revisarlo.
            </p>
            <textarea
              aria-label="Respuestas preparadas"
              readOnly
              value={reply}
              rows={4}
            />
            <Message value={reply} />
          </>
        ) : (
          reply && <p role="alert">{reply}</p>
        )}
        <small>
          {t.room
            ? "Puedes enviar directamente a la sala sincronizada o devolver el bloque por WhatsApp."
            : "El formulario no envía ni guarda tus respuestas automáticamente. Verifica el destinatario."}
        </small>
      </form>
    </main>
  );
}
type OfferProps = Props & { q: Quote };
function Exchange({ f, q, room, store }: OfferProps) {
  const r = inspect(f, q);
  const [error, fail] = useState("");
  const [raw, set] = useState("");
  const [done, saved] = useState(false);
  const link =
    q.ticket && r.ask.length
      ? location.origin +
        "/responder#" +
        encodeURIComponent(JSON.stringify(invitation(f, q, room)))
      : "";
  async function apply(importing: boolean) {
    fail("");
    try {
      await store(
        importing
          ? receive(f, q, raw)
          : replaceQuote(f, { ...q, ticket: crypto.randomUUID() }),
      );
      if (importing) {
        set("");
        saved(true);
      }
    } catch (e) {
      fail(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Pega el bloque completo de respuestas de esta ronda.",
      );
    }
  }
  return (
    <section className="sheet">
      <h2>Consulta a {q.name}</h2>
      {done && (
        <p className="attention" role="status">
          Respuestas registradas. Vuelve a los puntos por revisar y verifica
          cada respuesta. Los importes siguen intactos.
        </p>
      )}
      <p className="pre paper">{packageTexts(f, q)["01-consulta.txt"]}</p>
      {!!r.ask.length && (
        <>
          <p>
            El formulario incluye el tipo de obra, las preguntas y un código de
            ronda. No comparte otros presupuestos, fotos ni datos de la
            comunidad.
          </p>
          {link ? (
            <>
              <a className="back" target="_blank" rel="noreferrer" href={link}>
                Abrir formulario del proveedor <ArrowRight />
              </a>
              <Message
                value={
                  packageTexts(f, q)["01-consulta.txt"] +
                  "\n\nResponde aquí y devuélvenos el bloque de respuestas:\n" +
                  link
                }
              />
            </>
          ) : (
            <button className="btn green" onClick={() => apply(false)}>
              Preparar enlace de respuesta
            </button>
          )}
          <hr />
          <label>
            Pegar respuestas del formulario
            <textarea
              rows={4}
              value={raw}
              onChange={(e) => {
                set(e.target.value);
                saved(false);
              }}
              placeholder="Pega aquí el bloque completo que te devolvió el proveedor…"
            />
          </label>
          <button
            disabled={!raw.trim()}
            className="btn"
            onClick={() => apply(true)}
          >
            Importar respuestas
          </button>
          <small>
            Si te respondió con un mensaje común, regístralo en el punto
            correspondiente. Confirma la identidad del remitente por separado.
          </small>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
function Point({ item, f, q, store }: OfferProps & { item: Finding }) {
  const [error, fail] = useState("");
  const [note, set] = useState("");
  const [busy, wait] = useState(false);
  async function save(action: "verificar" | "respuesta" | "reabrir") {
    wait(true);
    fail("");
    try {
      await store(record(f, q, item.id, action, note));
      set("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo registrar.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="point">
      <summary>
        {item.open ? <CircleDashed /> : <CheckCircle2 />}
        <span>
          {item.title}
          <small>
            {item.owner === "equipo"
              ? "Equipo responsable"
              : item.owner === "especialista"
                ? "Especialista"
                : "Proveedor"}{" "}
            · {item.finding}
            {item.change === "Cambió" ? " · Cambió" : ""}
          </small>
        </span>
        <b className={item.open ? "flag" : "flag ok"}>{item.status}</b>
      </summary>
      <div className="pointBody">
        <strong>{item.question}</strong>
        {item.evidence ? (
          <blockquote>
            <small>{item.evidence.ref}</small>
            {item.evidence.text}
          </blockquote>
        ) : (
          <p>No encontramos un detalle suficiente en el texto registrado.</p>
        )}
        {item.previous && (
          <p>
            Antes · {item.previous.status} ·{" "}
            {item.previous.evidence?.text || item.previous.finding}
          </p>
        )}
        {item.log.map((l, i) => (
          <p key={l.date + i}>
            <b>
              {l.date} · {l.action}
            </b>{" "}
            · {l.note}
          </p>
        ))}
        <label>
          {item.owner === "especialista"
            ? "Referencia del informe y profesional responsable"
            : item.open
              ? "Respuesta o respaldo de la verificación"
              : "Motivo para volver a consultar"}
          <textarea
            rows={2}
            maxLength={800}
            value={note}
            onChange={(e) => set(e.target.value)}
            placeholder="Anota la fuente y el detalle que revisaste…"
          />
        </label>
        <div className="msgButtons">
          {item.open && item.owner === "proveedor" && (
            <button
              disabled={busy}
              className="btn"
              onClick={() => save("respuesta")}
            >
              Guardar respuesta
            </button>
          )}
          {item.open && (
            <button
              disabled={busy}
              className="btn green"
              onClick={() => save("verificar")}
            >
              Marcar verificado
            </button>
          )}
          {(!item.open || item.status === "Por verificar") && (
            <button
              disabled={busy}
              className="btn"
              onClick={() => save("reabrir")}
            >
              Reabrir punto
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
function Checks(props: OfferProps) {
  const { f, q } = props;
  const r = inspect(f, q);
  const [all, show] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");
  const [aiRes, setAiRes] = useState<Awaited<
    ReturnType<typeof aiInspectOffer>
  > | null>(null);
  async function runAiCheck() {
    setAiBusy(true);
    setAiErr("");
    try {
      setAiRes(await aiInspectOffer(f, q.id));
    } catch (e) {
      setAiErr(
        e instanceof Error ? e.message : "No se pudo evaluar la oferta con IA.",
      );
    } finally {
      setAiBusy(false);
    }
  }
  return (
    <section className="sheet">
      <div className="between">
        <h2>Por revisar ({r.pending.length})</h2>
        <div className="aiActions">
          <button
            type="button"
            className="btn"
            disabled={aiBusy}
            onClick={runAiCheck}
          >
            <Sparkles size={15} />
            {aiBusy ? "Evaluando…" : "Evaluar con IA"}
          </button>
          <button className="back" onClick={() => show(!all)}>
            {all ? "Solo pendientes" : "Ver todos (" + r.items.length + ")"}
          </button>
        </div>
      </div>
      {aiErr && (
        <p role="alert" className="error">
          {aiErr}
        </p>
      )}
      {aiRes && (
        <div className="aiConfig">
          <b>
            Revisión semántica IA ({aiRes.provider} · {aiRes.model})
          </b>
          <p>{aiRes.analysis.overallVerdict}</p>
          {aiRes.analysis.hiddenRisks.length > 0 && (
            <ul>
              {aiRes.analysis.hiddenRisks.map((risk, idx) => (
                <li key={idx}>{risk}</li>
              ))}
            </ul>
          )}
          {aiRes.analysis.itemAssessments.length > 0 && (
            <details>
              <summary>
                Ver detalle por punto ({aiRes.analysis.itemAssessments.length})
              </summary>
              <div className="aiFindings">
                {aiRes.analysis.itemAssessments.map((a) => {
                  const ref = locateCitation(q, a.citation);
                  return (
                    <div className="aiFinding" key={a.id}>
                      <div className="between">
                        <b>{a.id}</b>
                        <span className="flag">{a.status}</span>
                      </div>
                      <p>{a.rationale}</p>
                      {a.citation && (
                        <small>
                          {ref ? `${ref} · ` : ""}«{a.citation}»
                        </small>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      )}
      <p>
        Abre cada punto para ver la fuente o registrar una respuesta.
        «Documentado» indica una mención en el texto. Confirma el alcance con el
        responsable.
      </p>
      {!r.pending.length && !all && (
        <p>
          Sin puntos pendientes en esta lista. Puedes revisar los documentos
          antes de presentar la obra.
        </p>
      )}
      <div>
        {(all ? r.items : r.pending).map((item) => (
          <Point key={item.id} item={item} {...props} />
        ))}
      </div>
    </section>
  );
}
function History({ f, q, open }: OfferProps) {
  const r = inspect(f, q);
  return (
    <section className="sheet">
      <h2>
        Ronda {r.round} · {usd(total(q))}
      </h2>
      <p>
        Cuando recibas una cotización corregida, reemplaza el texto o carga el
        nuevo PDF y revisa los campos. Las verificaciones anteriores quedan en
        el historial.
      </p>
      <button
        className="btn green"
        onClick={() => open("Editar presupuesto", q.id)}
      >
        <FileDiff />
        Actualizar oferta
      </button>
      {r.previousTotal !== undefined && (
        <>
          <b>
            {usd(r.previousTotal)} → {usd(total(q))} ·{" "}
            {r.items.filter((i) => i.change === "Cambió").length} cambios en la
            lista
          </b>
          {r.items.map((i) => (
            <details key={i.id}>
              <summary>
                {i.title} · {i.change}
              </summary>
              <p>Antes · {i.previous?.evidence?.text || i.previous?.finding}</p>
              <p>Ahora · {i.evidence?.text || i.finding}</p>
            </details>
          ))}
        </>
      )}
      <hr />
      <h2>Fuentes y decisiones</h2>
      {[...(q.history || []), q].map((v, index) => (
        <details key={v.ticket ?? q.id + "-" + index}>
          <summary>
            Ronda {index + 1} · {usd(total(v))} · {v.days || "—"} días
          </summary>
          {documentLines(v).map((line) => (
            <p key={line.ref}>
              <b>{line.ref}</b> · {line.text}
            </p>
          ))}
          {v.log?.map((entry, i) => (
            <p key={entry.rule + entry.date + i}>
              {entry.date} · {entry.rule} · {entry.action} · {entry.note}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
function Documents({ f, q }: OfferProps) {
  const files = packageTexts(f, q);
  const [error, fail] = useState("");
  async function download() {
    try {
      const { zipSync, strToU8 } = await import("fflate");
      const bytes = zipSync(
        Object.fromEntries(
          Object.entries(files).map(([k, v]) => [k, strToU8(v)]),
        ),
      );
      const link = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/zip" }),
      );
      link.href = url;
      link.download = "Pilar-revision.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      fail("No se pudo preparar la descarga. Vuelve a intentarlo.");
    }
  }
  return (
    <section className="sheet">
      <h2>Documentos de trabajo</h2>
      <p>
        Los cuatro primeros corresponden a {q.name}. La propuesta general
        utiliza el presupuesto elegido para calcular, de{" "}
        {f.quotes.find((x) => x.id === f.selected)?.name}. Comparte con el
        proveedor solo su consulta.
      </p>
      {Object.entries(files).map(([name, value]) => (
        <details key={name}>
          <summary>{name}</summary>
          <p className="pre paper">{value}</p>
        </details>
      ))}
      <button className="btn green" onClick={download}>
        <Download />
        Descargar revisión ZIP
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function downloadBytes(bytes: Uint8Array, name: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const url = URL.createObjectURL(
    new Blob([copy], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function LetterBackcheck({
  f,
  q,
  letter,
  store,
}: OfferProps & { letter: Letter }) {
  const check = backcheck(f, q, letter);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function downloadPdf() {
    setBusy(true);
    setError("");
    try {
      const bytes = await letterPdf(letter);
      downloadBytes(
        bytes,
        `Pilar-carta-${letter.id.slice(0, 8).toUpperCase()}-R${letter.round}.pdf`,
      );
    } catch {
      setError("No se pudo generar el PDF de la carta.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyPoint(rule: string, action: "verificar" | "reabrir") {
    setBusy(true);
    setError("");
    try {
      const note = (notes[rule] || "").trim();
      await store(record(f, q, rule, action, note));
      setNotes({ ...notes, [rule]: "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo registrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="letterBlock">
      <div className="between">
        <div>
          <h3>
            Carta {letter.id.slice(0, 8).toUpperCase()} · Ronda {letter.round} (
            {letter.date})
          </h3>
          <small>
            {check.verified} de {check.points.length} verificados · Total{" "}
            {check.originalTotal} → {check.currentTotal}
            {check.currentRound > check.round
              ? ` · Comparando con Ronda ${check.currentRound}`
              : ""}
          </small>
        </div>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={downloadPdf}
        >
          <Download size={15} />
          Descargar carta PDF
        </button>
      </div>
      <progress max={check.points.length} value={check.verified} />
      {check.points.map((pt) => (
        <details className="point" key={pt.rule}>
          <summary>
            {pt.state === "Verificado" ? <CheckCircle2 /> : <CircleDashed />}
            <span>
              #{pt.number} · {pt.title}
              <small>
                {pt.reference || pt.previous?.ref || "Sin cita inicial"}
                {pt.detail ? ` · ${pt.detail}` : ""}
              </small>
            </span>
            <b className={pt.state === "Verificado" ? "flag ok" : "flag"}>
              {pt.state}
            </b>
          </summary>
          <div className="pointBody">
            <strong>{pt.request}</strong>
            <div className="diffPair">
              <div>
                <small>Antes (Ronda {letter.round})</small>
                <p>
                  {pt.previous
                    ? `${pt.previous.ref} · ${pt.previous.text}`
                    : "Sin mención en la versión inicial."}
                </p>
              </div>
              <div>
                <small>Ahora (Ronda {check.currentRound})</small>
                <p>
                  {pt.current
                    ? `${pt.current.ref} · ${pt.current.text}`
                    : "Sin evidencia en la oferta actual."}
                </p>
              </div>
            </div>
            {pt.log.map((l, i) => (
              <p key={l.date + i}>
                <b>
                  {l.date} · {l.action}
                </b>{" "}
                · {l.note}
              </p>
            ))}
            <label>
              Respaldo de verificación
              <textarea
                rows={2}
                maxLength={800}
                value={notes[pt.rule] || ""}
                onChange={(e) =>
                  setNotes({ ...notes, [pt.rule]: e.target.value })
                }
                placeholder="Anota qué verificaste en la cotización actualizada…"
              />
            </label>
            <div className="msgButtons">
              {pt.canVerify ? (
                <button
                  type="button"
                  className="btn green"
                  disabled={busy}
                  onClick={() => verifyPoint(pt.rule, "verificar")}
                >
                  Marcar verificado
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => verifyPoint(pt.rule, "reabrir")}
                >
                  Reabrir punto
                </button>
              )}
            </div>
          </div>
        </details>
      ))}
      {check.other.length > 0 && (
        <small>
          Otros puntos aún abiertos fuera de esta carta:{" "}
          {check.other.join(" · ")}
        </small>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

function CorrectionsPanel(props: OfferProps) {
  const { f, q, store, open } = props;
  const r = inspect(f, q);
  const suggestions = suggestedPoints(f, q);
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(suggestions.map((s) => [s.rule, s.selected])),
  );
  const [requests, setRequests] = useState<Record<string, string>>(() =>
    Object.fromEntries(suggestions.map((s) => [s.rule, s.request])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const currentRoundHasLetter = !!q.letters?.some((l) => l.round === r.round);
  const letters = [...(q.letters ?? [])].reverse();

  async function emit() {
    const chosen = suggestions
      .filter((s) => selected[s.rule])
      .map((s) => ({
        rule: s.rule,
        request: (requests[s.rule] || s.request).trim(),
      }));
    if (!chosen.length) {
      setError("Selecciona al menos un punto para emitir la carta.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = issueLetter(f, q, chosen);
      await store(next);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo emitir la carta de correcciones.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet letterPanel">
      <div className="between">
        <div>
          <h2>Carta de correcciones y seguimiento</h2>
          <small>
            Emite una lista numerada fija para {q.name} (Ronda {r.round}) y
            contrasta punto por punto cuando devuelva su oferta corregida.
          </small>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => open("Editar presupuesto", q.id)}
        >
          <FileDiff size={15} />
          Importar respuesta / Actualizar
        </button>
      </div>

      {!currentRoundHasLetter && (
        <div className="letterComposer">
          <h3>Emitir carta para Ronda {r.round}</h3>
          <p>
            Marca los puntos que debe corregir o confirmar el proveedor. La
            carta PDF incluirá sus citas de página y línea y un adjunto para que
            el proveedor la verifique en{" "}
            <Link to="/prechequeo">
              Revisión previa <ExternalLink size={13} />
            </Link>
            .
          </p>
          <div className="letterChecklist">
            {suggestions.map((s) => (
              <div className="letterOption" key={s.rule}>
                <label className="checkLine">
                  <input
                    type="checkbox"
                    checked={!!selected[s.rule]}
                    onChange={(e) =>
                      setSelected({ ...selected, [s.rule]: e.target.checked })
                    }
                  />
                  <b>{s.title}</b>
                  <small>
                    · {s.finding}
                    {s.reference ? ` (${s.reference})` : ""}
                  </small>
                </label>
                {selected[s.rule] && (
                  <input
                    aria-label={`Solicitud para ${s.title}`}
                    maxLength={380}
                    value={requests[s.rule] ?? s.request}
                    onChange={(e) =>
                      setRequests({ ...requests, [s.rule]: e.target.value })
                    }
                  />
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="btn green"
            disabled={busy}
            onClick={emit}
          >
            <FileCheck2 size={16} />
            {busy
              ? "Emitiendo carta…"
              : `Emitir carta de correcciones (Ronda ${r.round})`}
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      )}

      {letters.length > 0 && (
        <>
          {!currentRoundHasLetter && <hr />}
          {letters.map((l) => (
            <LetterBackcheck key={l.id} {...props} letter={l} />
          ))}
        </>
      )}
    </section>
  );
}

const panels = [Checks, Exchange, History, Documents, CorrectionsPanel];
export function ReviewPage(props: Props) {
  const { f } = props;
  const [id, pick] = useState(
    () =>
      f.quotes.find((_, i) => location.hash === "#oferta-" + (i + 1))?.id ??
      f.selected,
  );
  const [tab, go] = useState(0);
  const q = f.quotes.find((v) => v.id === id) || f.quotes[0];
  const r = inspect(f, q);
  const Panel = panels[tab];
  return (
    <main className="reviewPage">
      <div className="guideTitle">
        <h1>¿Qué falta por aclarar?</h1>
        <p>
          {f.name} · {r.category} · Ronda {r.round}
        </p>
      </div>
      <div className="reviewGrid">
        <div className="sheet">
          <label>
            Proveedor
            <select
              value={q.id}
              onChange={(e) => {
                pick(e.target.value);
                go(0);
              }}
            >
              {f.quotes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {usd(total(v))}
                </option>
              ))}
            </select>
          </label>
          <div className="meter">
            <b>
              {r.items.length - r.pending.length} de {r.items.length}{" "}
              documentados o verificados
            </b>
            <progress
              max={r.items.length}
              value={r.items.length - r.pending.length}
            />
            <p>{r.next}</p>
          </div>
          <div className="reviewTabs">
            {[
              "Revisar puntos",
              "Consultar al proveedor",
              "Comparar versiones",
              "Documentos",
              "Carta y seguimiento",
            ].map((label, i) => {
              const Icon = [
                ScanText,
                MessagesSquare,
                FileDiff,
                ClipboardList,
                FileCheck2,
              ][i];
              return (
                <button
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <Panel key={q.id + "-" + r.round} {...props} q={q} />
      </div>
      <div className="guideActions">
        <Link className="back" to="/comparar">
          <ArrowLeft />
          Comparar ofertas
        </Link>
        <Link className="btn green next" to="/repartir">
          Continuar con {f.quotes.find((x) => x.id === f.selected)?.name}
          <ArrowRight />
        </Link>
      </div>
      <small>
        La lista orienta la revisión documental. No sustituye una inspección
        profesional ni autoriza trabajos o pagos.
      </small>
    </main>
  );
}
