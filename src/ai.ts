import type { AiReport, FileCase } from "./model.ts";

export type AiProviderKind =
  | "gemini"
  | "openai"
  | "anthropic"
  | "gateway"
  | "compatible";

export type AiSessionConfig = {
  provider: AiProviderKind;
  apiKey: string;
  model: string;
  baseUrl: string;
};

export type AiServerStatus = {
  configured: boolean;
  provider: AiProviderKind | null;
  model: string | null;
  mode: "server" | "gateway" | "byok_only";
  supportsByok: boolean;
};

const sessionKey = "pilar-ai-session-v1";

export function loadAiConfig(): AiSessionConfig {
  try {
    const raw = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    if (raw && typeof raw === "object") {
      return {
        provider: raw.provider || "gemini",
        apiKey: raw.apiKey || "",
        model: raw.model || "",
        baseUrl: raw.baseUrl || "",
      };
    }
  } catch {
    /* ignore */
  }
  return { provider: "gemini", apiKey: "", model: "", baseUrl: "" };
}

export function saveAiConfig(cfg: AiSessionConfig) {
  try {
    if (!cfg.apiKey && !cfg.model && !cfg.baseUrl) {
      sessionStorage.removeItem(sessionKey);
    } else {
      sessionStorage.setItem(sessionKey, JSON.stringify(cfg));
    }
  } catch {
    /* ignore */
  }
}

function aiHeaders(override?: Partial<AiSessionConfig>) {
  const cfg = { ...loadAiConfig(), ...override };
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (cfg.apiKey.trim()) {
    headers["X-Pilar-AI-Key"] = cfg.apiKey.trim();
    headers["X-Pilar-AI-Provider"] = cfg.provider;
    if (cfg.model.trim()) headers["X-Pilar-AI-Model"] = cfg.model.trim();
    if (cfg.baseUrl.trim()) headers["X-Pilar-AI-Base-Url"] = cfg.baseUrl.trim();
  }
  return headers;
}

export async function fetchAiStatus(): Promise<AiServerStatus> {
  const res = await fetch("/api/ai", { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo consultar el estado de IA.");
  return data as AiServerStatus;
}

export async function aiAuditCase(
  file: FileCase,
  override?: Partial<AiSessionConfig>,
): Promise<AiReport> {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: aiHeaders(override),
    body: JSON.stringify({ action: "audit_case", file }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || "No se pudo completar el análisis IA.") as Error & {
      code?: string;
    };
    err.code = data.code;
    throw err;
  }
  return data.report as AiReport;
}

export async function aiExtractQuote(
  text: string,
  rate?: number,
  job?: string,
  override?: Partial<AiSessionConfig>,
) {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: aiHeaders(override),
    body: JSON.stringify({ action: "extract_quote", text, rate, job }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo extraer con IA.");
  return data as {
    provider: string;
    model: string;
    data: {
      name: string;
      price: string;
      materials: string;
      labor: string;
      extra: string;
      days: string;
      note: string;
      detectedCurrency: "USD" | "VES" | "Mixta" | "Desconocida";
      warnings: string[];
    };
  };
}

export async function aiInspectOffer(
  file: FileCase,
  quoteId: string,
  override?: Partial<AiSessionConfig>,
) {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: aiHeaders(override),
    body: JSON.stringify({ action: "inspect_offer", file, quoteId }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo inspeccionar con IA.");
  return data as {
    provider: string;
    model: string;
    quoteId: string;
    quoteName: string;
    round: number;
    analysis: {
      overallVerdict: string;
      hiddenRisks: string[];
      itemAssessments: Array<{
        id: string;
        status: "Cubierto" | "Parcial" | "Excluido" | "Ambiguo";
        citation?: string;
        rationale: string;
        suggestedQuestion?: string;
      }>;
    };
  };
}

export async function aiDraftProposal(
  file: FileCase,
  override?: Partial<AiSessionConfig>,
) {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: aiHeaders(override),
    body: JSON.stringify({ action: "draft_proposal", file }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo redactar con IA.");
  return data as {
    provider: string;
    model: string;
    draft: {
      communityMessage: string;
      fundingPitch: string;
      openRisks: string[];
    };
  };
}
