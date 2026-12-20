import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Copy,
  HandCoins,
  Landmark,
  MapPin,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  ThumbsUp,
  Check,
} from "lucide-react";
import {
  breakdown,
  fmt,
  today,
  total,
  usd,
  type FileCase,
} from "./model.ts";
import { inspect } from "./inspection.ts";
import {
  apiFetchPublicCampaign,
  apiSubmitPublicPledge,
  apiSubmitPublicVote,
} from "./sync.ts";
import {
  apiFetchBcvRate,
  bankName,
  buildPagoMovilSms,
  VENEZUELA_BANKS,
} from "./finance.ts";
import type { PublicCampaignView } from "../server/sync-store.ts";

function localCampaignView(f: FileCase): PublicCampaignView {
  const { cost, paid, percent } = breakdown(f);
  const votes = f.votes ?? [];
  const quorum =
    f.publicCampaign?.quorum ||
    (f.allocation === "project" ? 5 : Math.max(1, Math.ceil(f.units.length / 2)));
  return {
    room: "LOCAL",
    version: 1,
    updatedAt: new Date().toISOString(),
    demo: f.demo,
    name: f.name,
    job: f.job,
    place: f.place,
    date: f.date,
    state: f.state,
    allocation: f.allocation,
    unitCount: f.allocation === "project" ? 0 : f.units.length,
    headline: f.publicCampaign?.headline || f.job || f.name,
    story:
      f.publicCampaign?.story ||
      f.damages[0]?.note ||
      `Proyecto comunitario en ${f.place} con presupuesto verificado y rendición de cuentas abierta.`,
    quorum,
    damages: f.damages,
    quotes: f.quotes.map((q) => {
      const r = inspect(f, q);
      return {
        id: q.id,
        name: q.name,
        total: total(q),
        materials: q.materials,
        labor: q.labor,
        extra: q.extra || 0,
        days: q.days,
        selected: q.id === f.selected,
        pendingCount: r.pending.length,
        round: r.round,
      };
    }),
    funding: {
      cost,
      paid,
      remaining: Math.max(0, cost - paid),
      percent,
      rate: f.rate,
      rateSource: f.rateSource,
      rateDate: f.rateDate,
      collectionAccount: f.collectionAccount,
      pendingPledges: (f.pledges ?? []).filter((p) => p.status === "Pendiente")
        .length,
    },
    votes: {
      total: votes.length,
      approved: votes.filter((v) => v.decision === "Aprueba").length,
      observations: votes.filter((v) => v.decision === "Observación").length,
      against: votes.filter((v) => v.decision === "En contra").length,
      quorum,
      recent: votes.slice(0, 20),
    },
    milestones: f.milestones ?? [],
  };
}

export function CampaignPage({ f }: { f: FileCase }) {
  const roomParam = new URLSearchParams(location.search)
    .get("sala")
    ?.trim()
    .toUpperCase();
  const isRemote = Boolean(roomParam && /^PIL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(roomParam));

  const [view, setView] = useState<PublicCampaignView | null>(() =>
    isRemote ? null : localCampaignView(f),
  );
  const [loading, setLoading] = useState(isRemote);
  const [error, setError] = useState("");
  const [liveRate, setLiveRate] = useState<number | undefined>();

  // Vote form state
  const [voter, setVoter] = useState("");
  const [decision, setDecision] = useState<"Aprueba" | "Observación" | "En contra">(
    "Aprueba",
  );
  const [voteComment, setVoteComment] = useState("");
  const [voteBusy, setVoteBusy] = useState(false);
  const [voteMsg, setVoteMsg] = useState("");

  // Pledge form state
  const [contributor, setContributor] = useState("");
  const [pledgeUsd, setPledgeUsd] = useState("");
  const [pledgeBank, setPledgeBank] = useState("0134");
  const [pledgeRef, setPledgeRef] = useState("");
  const [pledgeDate, setPledgeDate] = useState(today());
  const [pledgeBusy, setPledgeBusy] = useState(false);
  const [pledgeMsg, setPledgeMsg] = useState("");

  // SMS draft state
  const [smsSender, setSmsSender] = useState<"Banesco" | "Mercantil">("Banesco");
  const [smsOwner, setSmsOwner] = useState("");
  const [smsAcc, setSmsAcc] = useState("CC1");
  const [smsBs, setSmsBs] = useState("");
  const [smsDraft, setSmsDraft] = useState<{ to: string; text: string } | null>(
    null,
  );
  const [smsErr, setSmsErr] = useState("");
  const [copiedSms, setCopiedSms] = useState(false);

  useEffect(() => {
    if (!isRemote) {
      setView(localCampaignView(f));
      setLoading(false);
      return;
    }
    let alive = true;
    const load = async () => {
      try {
        const data = await apiFetchPublicCampaign(roomParam!);
        if (alive) {
          setView(data);
          setError("");
          setLoading(false);
        }
      } catch (e) {
        if (alive) {
          setError(
            e instanceof Error
              ? e.message
              : "No se pudo cargar la página pública de la obra.",
          );
          setLoading(false);
        }
      }
    };
    void load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [isRemote, roomParam, f]);

  async function refreshBcv() {
    try {
      const r = await apiFetchBcvRate(false);
      setLiveRate(r.rate);
    } catch {
      /* optional */
    }
  }

  async function handleVote(e: FormEvent) {
    e.preventDefault();
    if (!isRemote || !roomParam) {
      setVoteMsg("Activa una sala sincronizada y publica la página en Propuesta para recibir votos en vivo.");
      return;
    }
    setVoteBusy(true);
    setVoteMsg("");
    try {
      const updated = await apiSubmitPublicVote(roomParam, {
        voter: voter.trim(),
        decision,
        comment: voteComment.trim() || undefined,
      });
      setView(updated);
      setVoter("");
      setVoteComment("");
      setVoteMsg("Respaldo registrado en vivo en el expediente.");
    } catch (err) {
      setVoteMsg(
        err instanceof Error ? err.message : "No se pudo registrar el voto.",
      );
    } finally {
      setVoteBusy(false);
    }
  }

  async function handlePledge(e: FormEvent) {
    e.preventDefault();
    if (!isRemote || !roomParam) {
      setPledgeMsg("Activa una sala sincronizada y publica la página en Propuesta para recibir reportes de aportes en vivo.");
      return;
    }
    const usdNum = Number(pledgeUsd.replace(",", "."));
    if (!(usdNum > 0)) {
      setPledgeMsg("Indica un monto válido en USD.");
      return;
    }
    const activeRate = liveRate || view?.funding.rate;
    const cents = Math.round(usdNum * 100);
    setPledgeBusy(true);
    setPledgeMsg("");
    try {
      const res = await apiSubmitPublicPledge(roomParam, {
        contributor: contributor.trim(),
        cents,
        amountBs: activeRate ? Math.round(usdNum * activeRate * 100) / 100 : undefined,
        bank: pledgeBank,
        ref: pledgeRef.trim(),
        date: pledgeDate,
      });
      setView(res.campaign);
      setContributor("");
      setPledgeUsd("");
      setPledgeRef("");
      setPledgeMsg(
        "Aporte reportado. Quedó pendiente de verificación por la tesorería (vía ViPPO) antes de sumarse al saldo.",
      );
    } catch (err) {
      setPledgeMsg(
        err instanceof Error ? err.message : "No se pudo reportar el aporte.",
      );
    } finally {
      setPledgeBusy(false);
    }
  }

  function makeSms(e: FormEvent) {
    e.preventDefault();
    setSmsErr("");
    setSmsDraft(null);
    const acc = view?.funding.collectionAccount;
    if (!acc) return setSmsErr("La comunidad aún no configuró su cuenta Pago Móvil.");
    try {
      setSmsDraft(
        buildPagoMovilSms({
          sender: smsSender,
          bank: acc.bank,
          phone: acc.phone,
          documentType: acc.documentType,
          documentId: acc.documentId,
          amount: smsBs,
          owner: smsOwner,
          account: smsAcc,
        }),
      );
    } catch (err) {
      setSmsErr(err instanceof Error ? err.message : "Revisa los datos del SMS.");
    }
  }

  if (loading) {
    return (
      <main className="narrow">
        <p>Cargando transparencia de la obra…</p>
      </main>
    );
  }
  if (error || !view) {
    return (
      <main className="narrow">
        <h1>Página pública no disponible</h1>
        <p className="error" role="alert">
          {error || "Solicita el enlace vigente al equipo de la obra."}
        </p>
        <Link className="btn" to="/">
          Ir al inicio de Pilar
        </Link>
      </main>
    );
  }

  const rate = liveRate || view.funding.rate;
  const quorumPct = Math.min(
    100,
    Math.round((view.votes.approved / Math.max(1, view.votes.quorum)) * 100),
  );
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);

  return (
    <main className="reviewPage campaignPage">
      <div className="caseHead">
        <Link className="back" to={isRemote ? "/" : "/propuesta"}>
          <ArrowLeft />
          {isRemote ? "Pilar" : "Volver a propuesta"}
        </Link>
        <i />
        <span>Transparencia y financiamiento · {view.name}</span>
        {view.demo && <span className="mode">Ejemplo</span>}
      </div>

      {!isRemote && (
        <p className="attention">
          Vista previa local. Activa <b>Colaborar</b> y habilita la página
          pública en <b>Propuesta</b> para compartir este enlace en vivo con
          vecinos, donantes o entes financiadores.
        </p>
      )}

      <section className="sheet campaignHero">
        <div className="between">
          <span className="riskBadge risk-bajo">
            <ShieldCheck size={14} /> {view.state}
          </span>
          <small>
            {isRemote ? `Sala pública ${view.room} · v${view.version}` : "Vista previa"}
          </small>
        </div>
        <h1>{view.headline}</h1>
        <p className="campaignStory">{view.story}</p>
        <div className="docMeta">
          <span>
            <MapPin size={14} /> {view.place}
          </span>
          <span>
            <Building2 size={14} />{" "}
            {view.allocation === "project"
              ? "Fondo comunitario global"
              : `${view.unitCount} viviendas`}
          </span>
          <span>
            <CalendarDays size={14} /> {fmt(view.date)}
          </span>
        </div>

        <div className="thermometer">
          <div className="balance">
            <div>
              <small>Recaudado verificado</small>
              <strong>{usd(view.funding.paid)}</strong>
            </div>
            <div>
              <small>Meta de la obra</small>
              <strong>{usd(view.funding.cost)}</strong>
            </div>
            <div>
              <small>Por cubrir</small>
              <strong>{usd(view.funding.remaining)}</strong>
            </div>
          </div>
          <progress max={view.funding.cost || 1} value={view.funding.paid} />
          <div className="between">
            <small>
              <b>{view.funding.percent}% cubierto</b>
              {view.funding.pendingPledges > 0
                ? ` · ${view.funding.pendingPledges} aportes reportados por verificar`
                : ""}
            </small>
            {rate ? (
              <small>
                Faltan ≈ Bs.{" "}
                {((view.funding.remaining * rate) / 100).toLocaleString("es-VE", {
                  maximumFractionDigits: 2,
                })}{" "}
                (Tasa {rate} Bs./USD)
              </small>
            ) : (
              <button type="button" className="back" onClick={refreshBcv}>
                <RefreshCw size={13} /> Ver equivalente BCV
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="precheckSplit">
        {/* Left: Evidence + Quotes + Milestones */}
        <div className="letterPanel">
          <section className="sheet">
            <h2>Presupuestos comparados ({view.quotes.length})</h2>
            <p>
              Transparencia del costo estimado antes de ejecutar. La oferta
              marcada es la referencia actual de la comunidad.
            </p>
            <div className="precheckList">
              {view.quotes.map((q) => (
                <article
                  key={q.id}
                  className={q.selected ? "precheckItem pickedQuote" : "precheckItem"}
                >
                  <div className="between">
                    <b>
                      {q.selected ? "★ " : ""}
                      {q.name}
                    </b>
                    <strong>{usd(q.total)} USD</strong>
                  </div>
                  <small>
                    Materiales {usd(q.materials)} · Mano de obra {usd(q.labor)}
                    {q.extra ? ` · Adicionales ${usd(q.extra)}` : ""} ·{" "}
                    {q.days ? `${q.days} días` : "Plazo pendiente"} · Ronda{" "}
                    {q.round}
                  </small>
                  <small>
                    {q.pendingCount === 0
                      ? "Alcance revisado sin puntos abiertos"
                      : `${q.pendingCount} puntos en revisión documental`}
                  </small>
                </article>
              ))}
            </div>
          </section>

          {view.damages.length > 0 && (
            <section className="sheet">
              <h2>Evidencia registrada ({view.damages.length})</h2>
              <div className="precheckList">
                {view.damages.map((d) => (
                  <article className="precheckItem" key={d.id}>
                    <div className="between">
                      <b>{d.title}</b>
                      <span className="flag">{d.priority}</span>
                    </div>
                    <small>
                      {d.place} · {fmt(d.date)}
                    </small>
                    {d.note && <p>{d.note}</p>}
                    {d.image && (
                      <img className="photo" src={d.image} alt={d.title} />
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="sheet">
            <h2>Rendición de cuentas por hitos</h2>
            {view.milestones.length ? (
              <div className="precheckList">
                {view.milestones.map((m) => (
                  <article className="precheckItem" key={m.id}>
                    <div className="between">
                      <b>
                        {m.status === "Completado" ? (
                          <CheckCircle2 size={15} />
                        ) : m.status === "En curso" ? (
                          <Clock3 size={15} />
                        ) : (
                          <CircleDashed size={15} />
                        )}{" "}
                        {m.title}
                      </b>
                      <span
                        className={m.status === "Completado" ? "flag ok" : "flag"}
                      >
                        {m.status} · {m.percent}%
                      </span>
                    </div>
                    {m.note && <p>{m.note}</p>}
                    {m.date && <small>Fecha: {fmt(m.date)}</small>}
                    {m.photo && (
                      <img
                        className="photo"
                        src={m.photo}
                        alt={`Evidencia de ${m.title}`}
                      />
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p>El equipo aún no ha publicado los hitos de ejecución.</p>
            )}
          </section>
        </div>

        {/* Right: Support (Pledge + Pago Movil) & Community Voting */}
        <div className="letterPanel">
          <section className="sheet">
            <h2>
              <HandCoins size={18} /> Apoyar esta obra
            </h2>
            {view.funding.collectionAccount ? (
              <div className="accountSummary">
                <b>
                  <Landmark size={14} /> Pago Móvil ·{" "}
                  {view.funding.collectionAccount.holder}
                </b>
                <p>
                  {view.funding.collectionAccount.bank} ·{" "}
                  {bankName(view.funding.collectionAccount.bank)}
                  <br />
                  Tel: {view.funding.collectionAccount.phone} ·{" "}
                  {view.funding.collectionAccount.documentType}-
                  {view.funding.collectionAccount.documentId}
                </p>
              </div>
            ) : (
              <small>
                Solicita al equipo los datos bancarios vigentes o espera a que
                publiquen la cuenta Pago Móvil de la obra.
              </small>
            )}

            {view.funding.collectionAccount && (
              <details>
                <summary>
                  <MessageSquareText size={14} /> Preparar SMS bancario real
                  (Banesco / Mercantil)
                </summary>
                <form onSubmit={makeSms} className="financeForm">
                  <div className="fields">
                    <label>
                      Banco emisor
                      <select
                        value={smsSender}
                        onChange={(e) => {
                          setSmsSender(e.target.value as "Banesco" | "Mercantil");
                          setSmsDraft(null);
                        }}
                      >
                        <option value="Banesco">Banesco (2846)</option>
                        <option value="Mercantil">Mercantil (24024)</option>
                      </select>
                    </label>
                    <label>
                      Monto en Bs.
                      <input
                        required
                        inputMode="decimal"
                        placeholder={smsSender === "Mercantil" ? "1500" : "1500,00"}
                        value={smsBs}
                        onChange={(e) => setSmsBs(e.target.value)}
                      />
                    </label>
                  </div>
                  {smsSender === "Mercantil" && (
                    <div className="fields">
                      <label>
                        Tu cédula
                        <input
                          required
                          placeholder="V12345678"
                          value={smsOwner}
                          onChange={(e) => setSmsOwner(e.target.value)}
                        />
                      </label>
                      <label>
                        Cuenta
                        <select
                          value={smsAcc}
                          onChange={(e) => setSmsAcc(e.target.value)}
                        >
                          <option value="CC1">CC1</option>
                          <option value="CC2">CC2</option>
                          <option value="CA1">CA1</option>
                          <option value="CA2">CA2</option>
                        </select>
                      </label>
                    </div>
                  )}
                  <button type="submit" className="btn">
                    Generar borrador SMS
                  </button>
                  {smsErr && (
                    <p role="alert" className="error">
                      {smsErr}
                    </p>
                  )}
                  {smsDraft && (
                    <div className="smsPreview">
                      <b>SMS al {smsDraft.to}</b>
                      <code>{smsDraft.text}</code>
                      <div className="msgButtons">
                        <button
                          type="button"
                          className="btn"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(smsDraft.text);
                              setCopiedSms(true);
                              setTimeout(() => setCopiedSms(false), 2000);
                            } catch {
                              /* ignore */
                            }
                          }}
                        >
                          {copiedSms ? <Check size={14} /> : <Copy size={14} />}
                          {copiedSms ? "Copiado" : "Copiar"}
                        </button>
                        <a
                          className="btn green"
                          href={`sms:${smsDraft.to}${ios ? "&" : "?"}body=${encodeURIComponent(smsDraft.text)}`}
                        >
                          Abrir Mensajes
                        </a>
                      </div>
                    </div>
                  )}
                </form>
              </details>
            )}

            <hr />
            <h3>Reportar aporte o comprobante</h3>
            <small>
              Tu reporte queda en espera hasta que la tesorería verifique la
              referencia bancaria (vía ViPPO o estado de cuenta).
            </small>
            <form onSubmit={handlePledge} className="financeForm">
              <label>
                Nombre o vivienda aportante
                <input
                  required
                  maxLength={80}
                  placeholder="Ej. Apto 2B · Carlos o Aporte solidario"
                  value={contributor}
                  onChange={(e) => setContributor(e.target.value)}
                />
              </label>
              <div className="fields">
                <label>
                  Monto (USD)
                  <input
                    required
                    inputMode="decimal"
                    placeholder="25.00"
                    value={pledgeUsd}
                    onChange={(e) => setPledgeUsd(e.target.value)}
                  />
                </label>
                <label>
                  Banco origen
                  <select
                    value={pledgeBank}
                    onChange={(e) => setPledgeBank(e.target.value)}
                  >
                    {VENEZUELA_BANKS.map(([code, name]) => (
                      <option key={code} value={code}>
                        {code} · {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="fields">
                <label>
                  Referencia bancaria
                  <input
                    required
                    maxLength={60}
                    placeholder="Ej. 00987654"
                    value={pledgeRef}
                    onChange={(e) => setPledgeRef(e.target.value)}
                  />
                </label>
                <label>
                  Fecha
                  <input
                    required
                    type="date"
                    max={today()}
                    value={pledgeDate}
                    onChange={(e) => setPledgeDate(e.target.value)}
                  />
                </label>
              </div>
              <button
                type="submit"
                className="btn green"
                disabled={pledgeBusy}
              >
                {pledgeBusy ? "Enviando reporte…" : "Reportar aporte para verificación"}
              </button>
              {pledgeMsg && (
                <p role="status" className="attention">
                  {pledgeMsg}
                </p>
              )}
            </form>
          </section>

          <section className="sheet">
            <h2>
              <ThumbsUp size={17} /> Respaldo comunitario y quórum
            </h2>
            <div className="between">
              <b>
                {view.votes.approved} de {view.votes.quorum} respaldos para
                quórum ({quorumPct}%)
              </b>
              <small>
                {view.votes.observations} observaciones · {view.votes.against} en
                contra
              </small>
            </div>
            <progress max={view.votes.quorum} value={view.votes.approved} />

            <form onSubmit={handleVote} className="financeForm">
              <div className="fields">
                <label>
                  Tu nombre o vivienda
                  <input
                    required
                    maxLength={80}
                    placeholder="Ej. Casa 14 · María"
                    value={voter}
                    onChange={(e) => setVoter(e.target.value)}
                  />
                </label>
                <label>
                  Posición
                  <select
                    value={decision}
                    onChange={(e) =>
                      setDecision(
                        e.target.value as "Aprueba" | "Observación" | "En contra",
                      )
                    }
                  >
                    <option value="Aprueba">Aprueba la propuesta</option>
                    <option value="Observación">Tiene observación</option>
                    <option value="En contra">No aprueba</option>
                  </select>
                </label>
              </div>
              <label>
                Comentario breve (opcional)
                <input
                  maxLength={400}
                  placeholder="Ej. De acuerdo con Red Solar por la garantía de 12 meses"
                  value={voteComment}
                  onChange={(e) => setVoteComment(e.target.value)}
                />
              </label>
              <button type="submit" className="btn" disabled={voteBusy}>
                {voteBusy ? "Registrando…" : "Registrar respaldo comunitario"}
              </button>
              {voteMsg && (
                <p role="status" className="attention">
                  {voteMsg}
                </p>
              )}
            </form>

            {view.votes.recent.length > 0 && (
              <div className="activityList">
                {view.votes.recent.map((v) => (
                  <div className="activityRow" key={v.id}>
                    <b>
                      {v.voter} · {v.decision}
                    </b>
                    {v.comment && <span>{v.comment}</span>}
                    <small>{fmt(v.date)}</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
