import type { IncomingMessage, ServerResponse } from "node:http";
import {
  fetchBcvRate,
  probeVippo,
  validatePagoMovil,
} from "../server/finance.ts";
import { errorPayload, queryParam, readJson, sendJson } from "../server/http.ts";

export default async function financeHandler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (req.headers["sec-fetch-site"] === "cross-site") {
    return sendJson(res, 403, { error: "Origen no permitido." });
  }
  try {
    if (req.method === "GET") {
      const action = queryParam(req, "action") || "rate";
      const force = queryParam(req, "force") === "1";
      if (action === "rate") {
        const rate = await fetchBcvRate(fetch, force);
        return sendJson(res, 200, rate);
      }
      if (action === "banks") {
        const probe = await probeVippo(fetch, force);
        return sendJson(res, 200, {
          mode: probe.mode,
          at: probe.at,
          catalog: probe.catalog,
        });
      }
      return sendJson(res, 400, { error: "Consulta financiera desconocida." });
    }
    if (req.method === "POST") {
      const body = (await readJson(req, 100_000)) as Record<string, unknown>;
      const action = String(body.action || "");
      if (action === "probe") {
        const probe = await probeVippo(fetch, Boolean(body.force));
        return sendJson(res, 200, probe);
      }
      if (action === "validate_payment") {
        const result = await validatePagoMovil(
          {
            bank: String(body.bank || ""),
            phone: String(body.phone || ""),
            documentId: String(body.documentId || ""),
            reference: String(body.reference || ""),
            amountBs: Number(body.amountBs),
            date: String(body.date || ""),
          },
          fetch,
        );
        return sendJson(res, 200, result);
      }
      return sendJson(res, 400, { error: "Acción financiera desconocida." });
    }
    return sendJson(res, 405, { error: "Método no permitido." });
  } catch (err) {
    const { status, body } = errorPayload(err);
    return sendJson(res, status, body);
  }
}
