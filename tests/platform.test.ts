import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sample } from "../src/review.ts";
import { invitation, replaceQuote } from "../src/inspection.ts";
import {
  createRoom,
  getDriver,
  heartbeatRoom,
  pushRoom,
  readPublicCampaign,
  readRoom,
  submitProviderAnswers,
  submitPublicPledge,
  submitPublicVote,
  SyncError,
} from "../server/sync-store.ts";
import { minutesPdf } from "../src/letter-pdf.ts";
import {
  AiError,
  runAuditCase,
  runDraftProposal,
  runExtractQuote,
  runInspectOffer,
} from "../server/ai-engine.ts";
import { fetchBcvRate, validatePagoMovil } from "../server/finance.ts";
import { buildPagoMovilSms } from "../src/finance.ts";

test("sync room supports CAS optimistic concurrency, read-only viewer, presence, and direct provider submission", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilar-sync-test-"));
  const driver = getDriver(dir);
  const baseFile = sample(0);
  const ticket = crypto.randomUUID();
  const withTicket = replaceQuote(baseFile, { ...baseFile.quotes[1], ticket });

  const created = await createRoom(
    { file: withTicket, author: "María", role: "Coordinación", memberId: "m-maria" },
    driver,
  );
  assert.match(created.room, /^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(created.version, 1);
  assert.equal(created.access, "editor");

  // Viewer token can read but cannot write
  const viewerRead = await readRoom(
    { room: created.room, token: created.viewerToken },
    driver,
  );
  assert.equal(viewerRead.unchanged, false);
  assert.equal(viewerRead.access, "viewer");
  await assert.rejects(
    () =>
      pushRoom(
        {
          room: created.room,
          token: created.viewerToken,
          baseVersion: 1,
          file: withTicket,
          author: "Visitante",
        },
        driver,
      ),
    (err: unknown) => err instanceof SyncError && err.status === 403,
  );

  // Presence heartbeat adds second member
  const beat = await heartbeatRoom(
    {
      room: created.room,
      token: created.token,
      memberId: "m-carlos",
      author: "Carlos",
      role: "Revisión",
      page: "/revision",
    },
    driver,
  );
  assert.equal(beat.members.length, 2);

  // Editor push bumps version to 2
  const updatedFile = {
    ...withTicket,
    notes: [
      {
        id: "sync-note-1",
        title: "Acuerdo sincronizado",
        body: "Aprobado pedir garantía por escrito.",
        date: "2026-12-19",
        source: "Junta",
      },
    ],
  };
  const v2 = await pushRoom(
    {
      room: created.room,
      token: created.token,
      baseVersion: 1,
      file: updatedFile,
      author: "Carlos",
      role: "Revisión",
      summary: "Registró acuerdo",
      memberId: "m-carlos",
    },
    driver,
  );
  assert.equal(v2.version, 2);
  assert.equal(v2.activity[0].author, "Carlos");

  // Stale baseVersion=1 triggers 409 conflict with latest snapshot
  await assert.rejects(
    () =>
      pushRoom(
        {
          room: created.room,
          token: created.token,
          baseVersion: 1,
          file: withTicket,
          author: "María",
        },
        driver,
      ),
    (err: unknown) =>
      err instanceof SyncError &&
      err.status === 409 &&
      err.latest?.version === 2,
  );

  // Direct provider submission works without write token, verified by ticket
  const inv = invitation(updatedFile, updatedFile.quotes[1], created.room);
  const sub = await submitProviderAnswers(
    {
      room: created.room,
      payload: {
        ticket: inv.ticket,
        kind: inv.kind,
        round: inv.round,
        ids: inv.ids,
        answers: { vigencia: "Oferta válida por 20 días calendario" },
      },
    },
    driver,
  );
  assert.equal(sub.ok, true);
  assert.equal(sub.version, 3);
  assert.equal(sub.recorded, 1);

  const afterProvider = await readRoom(
    { room: created.room, token: created.token },
    driver,
  );
  assert.equal(afterProvider.unchanged, false);
  if (!afterProvider.unchanged) {
    assert.equal(afterProvider.version, 3);
    assert.equal(afterProvider.activity[0].role, "Proveedor");
    const log = afterProvider.file.quotes[1].log || [];
    assert.equal(log.at(-1)?.rule, "vigencia");
  }
});

test("autonomous AI engine supports Gemini, OpenAI, Anthropic, and validates structured JSON outputs", async () => {
  const f = sample(5);

  // 1. Audit case via Gemini
  const mockGemini: typeof fetch = async (url) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com/);
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary:
                      "Red Solar ofrece mejor relación costo-garantía que Luz del Norte tras el ajuste de altura.",
                    riskLevel: "Medio",
                    findings: [
                      {
                        title: "Protecciones eléctricas pendientes",
                        severity: "alta",
                        detail:
                          "Ninguna oferta adjunta evidencia de puesta a tierra ni pruebas firmadas.",
                        quoteName: "Red Solar",
                      },
                    ],
                    questions: [
                      {
                        provider: "Red Solar",
                        question: "¿Hasta qué fecha mantienen el precio de $1.140?",
                      },
                    ],
                    recommendation:
                      "Confirmar vigencia con Red Solar y solicitar inspección eléctrica antes de ejecutar.",
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const report = await runAuditCase(
    f,
    { provider: "gemini", apiKey: "AIzaTestKey123456" },
    mockGemini,
  );
  assert.equal(report.provider, "gemini");
  assert.equal(report.riskLevel, "Medio");
  assert.equal(report.findings.length, 1);

  // 2. Extract quote via OpenAI
  const mockOpenAi: typeof fetch = async (url) => {
    assert.match(String(url), /api\.openai\.com/);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                name: "Electro Sur",
                price: "1150",
                materials: "800",
                labor: "350",
                extra: "",
                days: "6",
                note: "Incluye instalación y garantía de 12 meses.",
                detectedCurrency: "USD",
                warnings: ["No indica vigencia de la oferta."],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const extracted = await runExtractQuote(
    { text: "Electro Sur: Total $1150, materiales $800, mano de obra $350, 6 días." },
    { provider: "openai", apiKey: "sk-test-123456" },
    mockOpenAi,
  );
  assert.equal(extracted.data.name, "Electro Sur");
  assert.equal(extracted.data.price, "1150");

  // 3. Inspect offer & draft proposal via Anthropic
  const mockAnthropic: typeof fetch = async (url) => {
    assert.match(String(url), /api\.anthropic\.com/);
    return new Response(
      JSON.stringify({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              overallVerdict: "Oferta completa en garantía e instalación; falta vigencia.",
              hiddenRisks: ["Sin fecha límite de validez del presupuesto."],
              itemAssessments: [
                {
                  id: "vigencia",
                  status: "Ambiguo",
                  rationale: "El documento no indica fecha de vencimiento.",
                  suggestedQuestion: "¿Cuántos días mantiene vigente el monto?",
                },
              ],
            }),
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };
  const inspected = await runInspectOffer(
    { file: f, quoteId: "sur" },
    { provider: "anthropic", apiKey: "sk-ant-test-123" },
    mockAnthropic,
  );
  assert.equal(inspected.provider, "anthropic");
  assert.equal(inspected.analysis.itemAssessments[0].status, "Ambiguo");

  // 4. Draft proposal via compatible endpoint
  const mockCompat: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                communityMessage:
                  "Vecinos, comparamos dos ofertas para el alumbrado. Red Solar ofrece $1.140 con 12 meses de garantía.",
                fundingPitch:
                  "Proyecto comunitario de restitución de 8 luminarias LED por $1.140 USD con $300 recaudados y brecha de $840.",
                openRisks: ["Confirmar vigencia de oferta", "Revisión técnica eléctrica"],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  const drafted = await runDraftProposal(
    f,
    {
      provider: "compatible",
      apiKey: "or-test-key",
      baseUrl: "https://openrouter.ai/api/v1",
    },
    mockCompat,
  );
  assert.match(drafted.draft.communityMessage, /Red Solar/);

  // 5. Gateway verification required returns clear actionable error
  const mockGateway403: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          type: "customer_verification_required",
          message: "Add card",
        },
      }),
      { status: 403 },
    );
  await assert.rejects(
    () =>
      runAuditCase(
        f,
        { provider: "gateway", apiKey: "vck_test" },
        mockGateway403,
      ),
    (err: unknown) =>
      err instanceof AiError && err.code === "gateway_verification_required",
  );
});

test("Venezuelan financial integration formats Banesco/Mercantil SMS and validates BCV + ViPPO responses", async () => {
  const banesco = buildPagoMovilSms({
    sender: "Banesco",
    bank: "0102",
    phone: "04141234567",
    documentType: "J",
    documentId: "301234567",
    amount: "1520,50",
  });
  assert.equal(banesco.to, "2846");
  assert.equal(banesco.text, "0102 04141234567 J 301234567 1520,50");

  const mercantil = buildPagoMovilSms({
    sender: "Mercantil",
    bank: "0134",
    phone: "04129876543",
    documentType: "V",
    documentId: "12345678",
    amount: "850",
    owner: "V20111222",
    account: "CC1",
  });
  assert.equal(mercantil.to, "24024");
  assert.equal(mercantil.text, "Tpago V20111222 CC1 0134 04129876543 V12345678 850");

  assert.throws(() =>
    buildPagoMovilSms({
      sender: "Mercantil",
      bank: "0134",
      phone: "04129876543",
      documentType: "V",
      documentId: "12345678",
      amount: "850,50",
      owner: "V20111222",
      account: "CC1",
    }),
  );

  const bcv = await fetchBcvRate(
    async () =>
      new Response(
        JSON.stringify({
          promedio: 940.7704,
          fechaActualizacion: "2026-12-18T00:00:00-04:00",
        }),
        { status: 200 },
      ),
    true,
  );
  assert.equal(bcv.rate, 940.7704);
  assert.equal(bcv.date, "2026-12-18");

  const vippoMock: typeof fetch = async (url) => {
    const s = String(url);
    if (s.includes("vippo.yaml")) {
      return new Response(
        "openapi: 3.0.3\nCredenciales de prueba\n| `apiKey` | `k1` |\n| `account` | `a1` |\n| `branchCommerce` | `b1` |\n## Entornos",
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ rtnCode: 0 }), { status: 200 });
  };
  const checked = await validatePagoMovil(
    {
      bank: "0134",
      phone: "04141234567",
      documentId: "V12345678",
      reference: "1234567890",
      amountBs: 1500,
      date: "2026-12-19",
    },
    vippoMock,
  );
  assert.equal(checked.matched, true);
  assert.equal(checked.mode, "sandbox");
  assert.equal(checked.code, 0);
});

test("public campaign fails closed until enabled, hides private receipts, accepts votes and pending pledges, and exports minutes PDF", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pilar-campaign-test-"));
  const driver = getDriver(dir);
  const f = sample(5);

  const created = await createRoom(
    { file: f, author: "Junta", role: "Coordinación" },
    driver,
  );

  // Disabled by default -> 404
  await assert.rejects(
    () => readPublicCampaign(created.room, driver),
    (err: unknown) => err instanceof SyncError && err.status === 404,
  );

  // Enable public campaign
  const enabledFile = {
    ...f,
    publicCampaign: {
      enabled: true,
      headline: "Alumbrado Calle 3 · Campaña transparente",
      story: "Ocho luminarias LED 50 W con garantía de 12 meses.",
      quorum: 3,
    },
  };
  await pushRoom(
    {
      room: created.room,
      token: created.token,
      baseVersion: 1,
      file: enabledFile,
      author: "Junta",
      summary: "Habilitó página pública",
    },
    driver,
  );

  const pub = await readPublicCampaign(created.room, driver);
  assert.equal(pub.funding.paid, 30000);
  assert.equal(pub.funding.remaining, 84000);
  assert.equal(pub.milestones.length, 3);
  // Private payment reference ("Fondo de prueba") must NOT leak in public payload
  assert.equal(JSON.stringify(pub).includes("Fondo de prueba"), false);

  // Submit public vote
  const afterVote = await submitPublicVote(
    {
      room: created.room,
      vote: {
        voter: "Casa 12 · Luis",
        decision: "Aprueba",
        comment: "Excelente comparación de ofertas.",
      },
    },
    driver,
  );
  assert.equal(afterVote.votes.approved, 1);

  // Duplicate voter rejected
  await assert.rejects(
    () =>
      submitPublicVote(
        {
          room: created.room,
          vote: { voter: "Casa 12 · Luis", decision: "Aprueba" },
        },
        driver,
      ),
    (err: unknown) => err instanceof SyncError && err.status === 409,
  );

  // Submit public pledge (remains pending, does NOT auto-credit paid balance!)
  const pledged = await submitPublicPledge(
    {
      room: created.room,
      pledge: {
        contributor: "Vecino solidario",
        cents: 5000,
        bank: "0134",
        ref: "99887766",
        date: "2026-12-20",
      },
    },
    driver,
  );
  assert.equal(pledged.ok, true);
  assert.equal(pledged.campaign.funding.paid, 30000);
  assert.equal(pledged.campaign.funding.pendingPledges, 1);

  // Minutes PDF generates cleanly
  const roomState = await readRoom(
    { room: created.room, token: created.token },
    driver,
  );
  assert.equal(roomState.unchanged, false);
  if (!roomState.unchanged) {
    const pdfBytes = await minutesPdf(roomState.file);
    assert.ok(pdfBytes.byteLength > 1000);
  }
});
