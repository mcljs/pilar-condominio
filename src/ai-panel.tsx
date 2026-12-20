import { useEffect, useState } from "react";
import {
  Sparkles,
  Settings2,
  AlertTriangle,
  Copy,
  Check,
  BookmarkPlus,
} from "lucide-react";
import { today, type FileCase } from "./model.ts";
import {
  aiAuditCase,
  fetchAiStatus,
  loadAiConfig,
  saveAiConfig,
  type AiProviderKind,
  type AiServerStatus,
  type AiSessionConfig,
} from "./ai.ts";

type Props = {
  f: FileCase;
  store: (next: FileCase) => Promise<void>;
};

const providerLabels: Record<AiProviderKind, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  gateway: "Vercel AI Gateway",
  compatible: "Compatible OpenAI (OpenRouter / Groq / Ollama)",
};

const modelPlaceholders: Record<AiProviderKind, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5",
  gateway: "google/gemini-2.5-flash",
  compatible: "llama-3.3-70b-versatile",
};

export function AiPanel({ f, store }: Props) {
  const [status, setStatus] = useState<AiServerStatus | null>(null);
  const [cfg, setCfg] = useState<AiSessionConfig>(loadAiConfig);
  const [showConfig, setShowConfig] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  useEffect(() => {
    fetchAiStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const report = f.aiReport;

  function updateCfg(patch: Partial<AiSessionConfig>) {
    const next = { ...cfg, ...patch };
    setCfg(next);
    saveAiConfig(next);
  }

  async function runAudit() {
    setBusy(true);
    setError("");
    setSavedNote(false);
    try {
      const nextReport = await aiAuditCase(f, cfg);
      await store({ ...f, aiReport: nextReport });
    } catch (e) {
      const err = e as Error & { code?: string };
      setError(err.message || "No se pudo ejecutar el análisis con IA.");
      if (
        err.code === "missing_key" ||
        err.code === "gateway_verification_required"
      ) {
        setShowConfig(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveToNotes() {
    if (!report) return;
    const body = [
      `Auditoría IA (${report.provider} · ${report.model}) · Riesgo ${report.riskLevel}`,
      report.summary,
      "",
      ...report.findings.map(
        (x) =>
          `- [${x.severity.toUpperCase()}] ${x.title}${x.quoteName ? ` (${x.quoteName})` : ""}: ${x.detail}`,
      ),
      "",
      "Recomendación: " + report.recommendation,
    ]
      .join("\n")
      .slice(0, 2950);
    await store({
      ...f,
      notes: [
        {
          id: crypto.randomUUID(),
          title: `Auditoría IA · Riesgo ${report.riskLevel}`,
          body,
          date: today(),
          source: "IA Pilar",
        },
        ...f.notes,
      ],
    });
    setSavedNote(true);
  }

  async function copyQuestions() {
    if (!report?.questions.length) return;
    const text = report.questions
      .map((q) => `[${q.provider}] ${q.question}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  const activeLabel = cfg.apiKey
    ? `Tu clave (${providerLabels[cfg.provider]})`
    : status?.configured && status.provider
      ? `${providerLabels[status.provider]} · ${status.model}`
      : "Requiere clave IA";

  return (
    <section className="sheet aiPanel">
      <div className="between">
        <div>
          <h2>
            <Sparkles size={18} /> Análisis autónomo con IA
          </h2>
          <small>
            Motor activo: <b>{activeLabel}</b> · Separa hechos citados de
            decisiones humanas.
          </small>
        </div>
        <div className="aiActions">
          <button
            type="button"
            className="btn"
            onClick={() => setShowConfig(!showConfig)}
          >
            <Settings2 size={15} />
            Configurar IA
          </button>
          <button
            type="button"
            className="btn green"
            disabled={busy || !f.quotes.length}
            onClick={runAudit}
          >
            <Sparkles size={15} />
            {busy ? "Analizando…" : report ? "Reauditar con IA" : "Auditar expediente"}
          </button>
        </div>
      </div>

      {showConfig && (
        <div className="aiConfig">
          <p>
            Usa el proveedor configurado en Vercel o ingresa una clave personal
            de sesión (se guarda solo en esta pestaña y nunca se almacena en el
            servidor).
          </p>
          <div className="fields">
            <label>
              Proveedor de IA
              <select
                value={cfg.provider}
                onChange={(e) =>
                  updateCfg({ provider: e.target.value as AiProviderKind })
                }
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="compatible">OpenRouter / Groq / Compatible</option>
              </select>
            </label>
            <label>
              Modelo (opcional)
              <input
                value={cfg.model}
                placeholder={modelPlaceholders[cfg.provider]}
                onChange={(e) => updateCfg({ model: e.target.value })}
              />
            </label>
          </div>
          {cfg.provider === "compatible" && (
            <label>
              URL base OpenAI-compatible
              <input
                value={cfg.baseUrl}
                placeholder="https://openrouter.ai/api/v1"
                onChange={(e) => updateCfg({ baseUrl: e.target.value })}
              />
            </label>
          )}
          <label>
            Clave API de sesión (BYOK, opcional si el servidor ya tiene clave)
            <input
              type="password"
              autoComplete="off"
              value={cfg.apiKey}
              placeholder="AIza… / sk-… / sk-ant-…"
              onChange={(e) => updateCfg({ apiKey: e.target.value })}
            />
          </label>
          {cfg.apiKey && (
            <button
              type="button"
              className="back"
              onClick={() =>
                updateCfg({ apiKey: "", model: "", baseUrl: "" })
              }
            >
              Borrar clave de esta sesión
            </button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {report ? (
        <div className="aiReport">
          <div className="between">
            <span className={`riskBadge risk-${report.riskLevel.toLowerCase()}`}>
              <AlertTriangle size={14} /> Riesgo {report.riskLevel}
            </span>
            <small>
              {report.provider} · {report.model} ·{" "}
              {new Date(report.generatedAt).toLocaleString("es-VE", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          </div>
          <p className="aiSummary">{report.summary}</p>
          {report.findings.length > 0 && (
            <div className="aiFindings">
              {report.findings.map((item, idx) => (
                <div className="aiFinding" key={item.title + idx}>
                  <div className="between">
                    <b>
                      {item.title}
                      {item.quoteName ? ` · ${item.quoteName}` : ""}
                    </b>
                    <span className={`sev sev-${item.severity}`}>
                      {item.severity}
                    </span>
                  </div>
                  <p>{item.detail}</p>
                </div>
              ))}
            </div>
          )}
          {report.questions.length > 0 && (
            <div className="aiQuestions">
              <div className="between">
                <h4>Preguntas sugeridas por el modelo</h4>
                <button type="button" className="back" onClick={copyQuestions}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "Copiadas" : "Copiar preguntas"}
                </button>
              </div>
              <ul>
                {report.questions.map((q, i) => (
                  <li key={q.provider + i}>
                    <b>{q.provider}:</b> {q.question}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="attention">
            <b>Siguiente paso sugerido:</b> {report.recommendation}
          </div>
          <div className="msgButtons">
            <button
              type="button"
              className="btn"
              disabled={savedNote}
              onClick={saveToNotes}
            >
              <BookmarkPlus size={15} />
              {savedNote
                ? "Guardado en acuerdos"
                : "Guardar auditoría en acuerdos"}
            </button>
          </div>
        </div>
      ) : (
        <p className="hint">
          Evalúa automáticamente costos ocultos, exclusiones implícitas,
          contradicciones entre montos y texto, y prepara preguntas específicas
          por proveedor usando un modelo de IA real.
        </p>
      )}
    </section>
  );
}
