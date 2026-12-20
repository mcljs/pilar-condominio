import type { IncomingMessage, ServerResponse } from "node:http";
import {
  aiStatus,
  runAuditCase,
  runDraftProposal,
  runExtractQuote,
  runInspectOffer,
  type AiConfigOverride,
  type AiProviderKind,
} from "../server/ai-engine.ts";
import { errorPayload, readJson, sendJson } from "../server/http.ts";

const allowedProviders = new Set<AiProviderKind>([
  "gemini",
  "openai",
  "anthropic",
  "gateway",
  "compatible",
]);

function readOverride(req: IncomingMessage): AiConfigOverride | undefined {
  const apiKey = String(req.headers["x-pilar-ai-key"] || "").trim();
  const rawProvider = String(req.headers["x-pilar-ai-provider"] || "").trim();
  const model = String(req.headers["x-pilar-ai-model"] || "").trim();
  const baseUrl = String(req.headers["x-pilar-ai-base-url"] || "").trim();
  const oidcToken = String(req.headers["x-vercel-oidc-token"] || "").trim();
  const provider = allowedProviders.has(rawProvider as AiProviderKind)
    ? (rawProvider as AiProviderKind)
    : undefined;
  if (!apiKey && !model && !provider && !baseUrl && !oidcToken) return undefined;
  return {
    apiKey: apiKey || undefined,
    provider,
    model: model || undefined,
    baseUrl: baseUrl || undefined,
    oidcToken: oidcToken || undefined,
  };
}

export default async function aiHandler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (req.headers["sec-fetch-site"] === "cross-site") {
    return sendJson(res, 403, { error: "Origen no permitido." });
  }
  try {
    if (req.method === "GET") {
      const oidcToken = String(req.headers["x-vercel-oidc-token"] || "").trim();
      return sendJson(res, 200, aiStatus(oidcToken || undefined));
    }
    if (req.method === "POST") {
      const body = (await readJson(req, 2_000_000)) as Record<string, unknown>;
      const action = String(body.action || "");
      const override = readOverride(req);
      if (action === "audit_case") {
        const report = await runAuditCase(body.file, override);
        return sendJson(res, 200, { report });
      }
      if (action === "extract_quote") {
        const extracted = await runExtractQuote(
          {
            text: String(body.text || ""),
            rate: typeof body.rate === "number" ? body.rate : undefined,
            job: typeof body.job === "string" ? body.job : undefined,
          },
          override,
        );
        return sendJson(res, 200, extracted);
      }
      if (action === "inspect_offer") {
        const result = await runInspectOffer(
          {
            file: body.file,
            quoteId: typeof body.quoteId === "string" ? body.quoteId : undefined,
          },
          override,
        );
        return sendJson(res, 200, result);
      }
      if (action === "draft_proposal") {
        const result = await runDraftProposal(body.file, override);
        return sendJson(res, 200, result);
      }
      return sendJson(res, 400, { error: "Acción de IA desconocida." });
    }
    return sendJson(res, 405, { error: "Método no permitido." });
  } catch (err) {
    const { status, body } = errorPayload(err);
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : undefined;
    return sendJson(res, status, { ...body, ...(code ? { code } : {}) });
  }
}
