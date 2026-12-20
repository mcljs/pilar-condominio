import type { IncomingMessage, ServerResponse } from "node:http";
import {
  createRoom,
  heartbeatRoom,
  pushRoom,
  readRoom,
  submitProviderAnswers,
} from "../server/sync-store.ts";
import { errorPayload, queryParam, readJson, sendJson } from "../server/http.ts";

export default async function syncHandler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (req.headers["sec-fetch-site"] === "cross-site") {
    return sendJson(res, 403, { error: "Origen no permitido." });
  }
  try {
    if (req.method === "GET") {
      const room = queryParam(req, "room") || "";
      const token =
        String(req.headers["x-pilar-token"] || "") ||
        queryParam(req, "token") ||
        "";
      const sinceRaw = queryParam(req, "since");
      const since = sinceRaw ? Number(sinceRaw) : undefined;
      const result = await readRoom({
        room,
        token,
        since: Number.isInteger(since) && since! > 0 ? since : undefined,
      });
      return sendJson(res, 200, result);
    }
    if (req.method === "POST") {
      const body = (await readJson(req)) as Record<string, unknown>;
      const action = String(body.action || "");
      const headerToken = String(req.headers["x-pilar-token"] || "");
      const token = headerToken || String(body.token || "");
      if (action === "create") {
        const created = await createRoom({
          file: body.file,
          author: String(body.author || "Coordinación"),
          role: body.role as "Coordinación" | "Revisión" | "Vecino" | undefined,
          memberId: body.memberId ? String(body.memberId) : undefined,
        });
        return sendJson(res, 201, created);
      }
      if (action === "push") {
        const pushed = await pushRoom({
          room: String(body.room || ""),
          token,
          baseVersion: Number(body.baseVersion),
          file: body.file,
          author: String(body.author || "Equipo"),
          role: body.role as "Coordinación" | "Revisión" | "Vecino" | undefined,
          summary: body.summary ? String(body.summary) : undefined,
          memberId: body.memberId ? String(body.memberId) : undefined,
          page: body.page ? String(body.page) : undefined,
        });
        return sendJson(res, 200, pushed);
      }
      if (action === "heartbeat") {
        const beat = await heartbeatRoom({
          room: String(body.room || ""),
          token,
          memberId: String(body.memberId || ""),
          author: String(body.author || "Miembro"),
          role: body.role as "Coordinación" | "Revisión" | "Vecino" | undefined,
          page: body.page ? String(body.page) : undefined,
        });
        return sendJson(res, 200, beat);
      }
      if (action === "provider_submit") {
        const submitted = await submitProviderAnswers({
          room: String(body.room || ""),
          payload: body.payload as {
            ticket: string;
            kind: number;
            round: number;
            ids: string[];
            answers: Record<string, string>;
          },
        });
        return sendJson(res, 200, submitted);
      }
      return sendJson(res, 400, { error: "Acción de sincronización desconocida." });
    }
    return sendJson(res, 405, { error: "Método no permitido." });
  } catch (err) {
    const { status, body } = errorPayload(err);
    return sendJson(res, status, body);
  }
}
