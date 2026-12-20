import type { IncomingMessage, ServerResponse } from "node:http";
import { ZodError } from "zod";

export async function readJson(req: IncomingMessage, maxBytes = 4_500_000) {
  if ("body" in req && req.body !== undefined) {
    if (typeof req.body === "string") return JSON.parse(req.body);
    return req.body;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error("Cuerpo de solicitud demasiado grande.");
      (err as Error & { status?: number }).status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function queryParam(req: IncomingMessage, key: string) {
  const url = new URL(req.url || "/", "http://localhost");
  return url.searchParams.get(key) ?? undefined;
}

export function errorPayload(err: unknown) {
  if (err instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: "Datos inválidos.",
        details: err.issues.map((i) => i.message).slice(0, 3),
      },
    };
  }
  if (err instanceof SyntaxError) {
    return { status: 400, body: { error: "JSON mal formado." } };
  }
  const status =
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 400;
  const latest =
    typeof err === "object" && err !== null && "latest" in err
      ? (err as { latest?: unknown }).latest
      : undefined;
  const message =
    err instanceof Error && err.message
      ? err.message
      : "No se pudo completar la operación.";
  return { status, body: { error: message, ...(latest ? { latest } : {}) } };
}
