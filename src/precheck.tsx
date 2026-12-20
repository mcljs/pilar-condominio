import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  Download,
  FileCheck2,
  FileText,
  FileUp,
  ScanText,
  Sparkles,
  X,
} from "lucide-react";
import { cases } from "./review.ts";
import {
  demoText,
  makeReply,
  precheck,
  type CheckResult,
} from "./corrections.ts";
import { precheckPdf, responsePdf } from "./letter-pdf.ts";
import { readDocument } from "./quote.tsx";
import type { Letter } from "./model.ts";

function saveBlob(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const url = URL.createObjectURL(
    new Blob([copy], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function parseRef(ref?: string) {
  const m = ref?.match(/^Pág\. (\d+) · línea (\d+)$/);
  return m ? { page: Number(m[1]), line: Number(m[2]) } : null;
}

export function PrecheckPage() {
  const [kind, setKind] = useState(5);
  const [letter, setLetter] = useState<Letter>();
  const [text, setText] = useState("");
  const [result, setResult] = useState<CheckResult>();
  const [activePage, setActivePage] = useState(1);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function runCheck(raw = text, targetKind = kind, targetLetter = letter) {
    setError("");
    setNotice("");
    try {
      const r = precheck(raw, targetKind, targetLetter);
      setResult(r);
      setActivePage(1);
      setActiveLine(null);
    } catch (e) {
      setResult(undefined);
      setError(e instanceof Error ? e.message : "No se pudo revisar el texto.");
    }
  }

  async function loadPdfFile(file: File, expect: "letter" | "quote") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const doc = await readDocument(file);
      if (expect === "letter") {
        if (doc.kind !== "letter") {
          throw Error(
            "Este PDF no es una carta de correcciones generada por Pilar.",
          );
        }
        setLetter(doc.letter);
        setKind(doc.letter.kind);
        setAnswers({});
        setNotice(
          `Carta cargada: ${doc.letter.provider} · Ronda ${doc.letter.round} · ${doc.letter.points.length} puntos.`,
        );
        if (text.trim()) runCheck(text, doc.letter.kind, doc.letter);
      } else {
        if (doc.kind === "letter") {
          setLetter(doc.letter);
          setKind(doc.letter.kind);
          setAnswers({});
          setNotice(
            `Detectamos una carta de correcciones (${doc.letter.provider}, Ronda ${doc.letter.round}). Ahora carga o pega tu oferta actualizada.`,
          );
          return;
        }
        if (doc.kind === "reply") {
          throw Error(
            "Este PDF ya es un paquete de respuesta. Sube el PDF de tu cotización o pega su texto.",
          );
        }
        setText(doc.source);
        runCheck(doc.source, kind, letter);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo leer el PDF. Verifica que tenga texto seleccionable.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function downloadPrecheck() {
    if (!result) return;
    setBusy(true);
    setError("");
    try {
      const bytes = await precheckPdf(result, letter);
      saveBlob(bytes, "Pilar-revision-previa.pdf");
    } catch {
      setError("No se pudo generar el PDF de revisión previa.");
    } finally {
      setBusy(false);
    }
  }

  async function buildResponsePdf(e: FormEvent) {
    e.preventDefault();
    if (!letter) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reply = makeReply(letter, text, answers);
      const bytes = await responsePdf(letter, reply);
      saveBlob(
        bytes,
        `Pilar-respuesta-${letter.id.slice(0, 8).toUpperCase()}-R${letter.round}.pdf`,
      );
      setNotice(
        "PDF de respuesta generado con adjunto verificable. Envíalo a la comunidad para que lo importe en Actualizar oferta.",
      );
    } catch (err) {
      setError(
        err instanceof Error && err.name !== "ZodError"
          ? err.message
          : "Responde todos los puntos numerados de la carta (mínimo 3 caracteres cada uno) y carga tu cotización.",
      );
    } finally {
      setBusy(false);
    }
  }

  const currentPageObj =
    result?.pages.find((p) => p.page === activePage) || result?.pages[0];

  return (
    <main className="reviewPage precheckPage">
      <div className="caseHead">
        <Link className="back" to="/">
          <ArrowLeft />
          Inicio
        </Link>
        <i />
        <span>Revisión previa para proveedores</span>
      </div>

      <div className="guideTitle">
        <h1>Revisa tu cotización antes de enviarla</h1>
        <p>
          Verifica qué datos exige la comunidad, ubica página y línea de cada
          condición y, si recibiste una carta de correcciones, genera tu PDF de
          respuesta listo para importar.
        </p>
      </div>

      <div className="precheckSetup">
        <section className="sheet">
          <h2>1. Carta de correcciones (opcional)</h2>
          <p>
            Si la comunidad te envió una carta PDF de Pilar, cárgala aquí para
            revisar los puntos exactos que te solicitaron y preparar el paquete
            de respuesta.
          </p>
          {letter ? (
            <div className="letterBanner">
              <div>
                <b>
                  <FileCheck2 size={16} /> Carta{" "}
                  {letter.id.slice(0, 8).toUpperCase()} · Ronda {letter.round}
                </b>
                <small>
                  {letter.provider} · {cases[letter.kind].title} ·{" "}
                  {letter.points.length}{" "}
                  {letter.points.length === 1 ? "punto" : "puntos"} ·{" "}
                  {letter.date}
                </small>
              </div>
              <button
                type="button"
                className="icon"
                aria-label="Quitar carta"
                onClick={() => {
                  setLetter(undefined);
                  setAnswers({});
                  if (text.trim()) runCheck(text, kind, undefined);
                }}
              >
                <X />
              </button>
            </div>
          ) : (
            <div className="msgButtons">
              <label className="btn upload">
                <FileUp />
                Cargar carta PDF
                <input
                  aria-label="Cargar carta PDF"
                  type="file"
                  accept=".pdf,application/pdf"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void loadPdfFile(f, "letter");
                  }}
                />
              </label>
            </div>
          )}

          <label>
            Tipo de obra
            <select
              aria-label="Tipo de obra"
              value={kind}
              disabled={!!letter}
              onChange={(e) => {
                const nextKind = Number(e.target.value);
                setKind(nextKind);
                if (text.trim()) runCheck(text, nextKind, letter);
              }}
            >
              {cases.map((c, i) => (
                <option key={c.title} value={i}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="sheet">
          <h2>2. Cotización a revisar</h2>
          <div className="msgButtons">
            <label className="btn upload">
              <FileUp />
              Cargar cotización PDF
              <input
                aria-label="Cargar cotización PDF"
                type="file"
                accept=".pdf,application/pdf"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void loadPdfFile(f, "quote");
                }}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setText(demoText);
                if (!letter) setKind(5);
                runCheck(demoText, letter ? letter.kind : 5, letter);
              }}
            >
              <Sparkles size={15} />
              Probar con ejemplo
            </button>
          </div>
          <label>
            Texto de la oferta
            <textarea
              rows={6}
              maxLength={24000}
              value={text}
              placeholder="Pega aquí tu presupuesto o carga un PDF con texto seleccionable…"
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn green"
            disabled={!text.trim() || busy}
            onClick={() => runCheck()}
          >
            <ScanText size={16} />
            Ejecutar revisión previa
          </button>
        </section>
      </div>

      {notice && (
        <p role="status" className="attention">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {result && (
        <div className="precheckSplit">
          <section className="sheet docViewer">
            <div className="between">
              <h2>
                <FileText size={17} /> Documento ({result.pages.length}{" "}
                {result.pages.length === 1 ? "pág." : "págs."})
              </h2>
              {result.pages.length > 1 && (
                <div className="pageTabs">
                  {result.pages.map((p) => (
                    <button
                      key={p.page}
                      type="button"
                      className={activePage === p.page ? "btn green" : "btn"}
                      onClick={() => {
                        setActivePage(p.page);
                        setActiveLine(null);
                      }}
                    >
                      Pág. {p.page}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="docMeta">
              <span>
                Proveedor: <b>{result.fields.name || "Sin detectar"}</b>
              </span>
              <span>
                Total:{" "}
                <b>
                  {result.fields.price
                    ? `$${result.fields.price}`
                    : "Sin detectar"}
                </b>
              </span>
              <span>
                Plazo:{" "}
                <b>
                  {result.fields.days
                    ? `${result.fields.days} días`
                    : "Pendiente"}
                </b>
              </span>
            </div>
            <div className="docLines">
              {currentPageObj?.lines.map((line, idx) => {
                const lineNum = idx + 1;
                const cited = result.items.some(
                  (it) =>
                    it.evidence?.ref ===
                    `Pág. ${currentPageObj.page} · línea ${lineNum}`,
                );
                const selected = activeLine === lineNum;
                return (
                  <div
                    key={lineNum}
                    className={`docLine ${cited ? "cited" : ""} ${selected ? "selected" : ""}`}
                  >
                    <span className="lineNo">L{lineNum}</span>
                    <span>{line || " "}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sheet">
            <div className="between">
              <div>
                <h2>Resultado ({result.pending} por revisar)</h2>
                <small>
                  {result.category} · {result.items.length - result.pending} de{" "}
                  {result.items.length} puntos localizados
                </small>
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={downloadPrecheck}
              >
                <Download size={15} />
                Informe PDF
              </button>
            </div>
            <progress
              max={result.items.length}
              value={result.items.length - result.pending}
            />
            <div className="precheckList">
              {result.items.map((item) => {
                const pos = parseRef(item.evidence?.ref);
                return (
                  <article className="precheckItem" key={item.id}>
                    <div className="between">
                      <b>
                        {item.open ? (
                          <CircleDashed size={15} />
                        ) : (
                          <CheckCircle2 size={15} />
                        )}{" "}
                        {item.number ? `Carta #${item.number} · ` : ""}
                        {item.title}
                      </b>
                      <span className={item.open ? "flag" : "flag ok"}>
                        {item.finding}
                      </span>
                    </div>
                    <p>{item.question}</p>
                    {item.evidence ? (
                      <div className="citeRow">
                        {pos ? (
                          <button
                            type="button"
                            className="citeBtn"
                            onClick={() => {
                              setActivePage(pos.page);
                              setActiveLine(pos.line);
                            }}
                          >
                            {item.evidence.ref}
                          </button>
                        ) : (
                          <small>{item.evidence.ref}</small>
                        )}
                        <span>{item.evidence.text}</span>
                      </div>
                    ) : (
                      <small>Sin referencia localizada en el texto.</small>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {letter && text.trim() && (
        <section className="sheet responseSheet">
          <h2>
            3. Responder carta {letter.id.slice(0, 8).toUpperCase()} · Ronda{" "}
            {letter.round}
          </h2>
          <p>
            Explica qué ajustaste en cada punto numerado de la carta. Pilar
            generará un PDF legible con tus respuestas y el texto actualizado de
            tu oferta para que la comunidad lo importe en un clic.
          </p>
          <form onSubmit={buildResponsePdf} className="financeForm">
            {letter.points.map((pt, i) => (
              <label key={pt.rule}>
                <span>
                  <b>
                    {i + 1}. {pt.request}
                  </b>
                  {pt.reference ? ` (${pt.reference})` : ""}
                </span>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  rows={2}
                  aria-label={`Respuesta punto ${i + 1}`}
                  value={answers[pt.rule] || ""}
                  placeholder="Describe el ajuste o confirmación y dónde aparece en tu nueva cotización…"
                  onChange={(e) =>
                    setAnswers({ ...answers, [pt.rule]: e.target.value })
                  }
                />
              </label>
            ))}
            <button type="submit" className="btn green" disabled={busy}>
              <Download size={16} />
              {busy
                ? "Generando paquete…"
                : "Descargar PDF de respuesta a la carta"}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
