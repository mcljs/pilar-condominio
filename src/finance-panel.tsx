import { useState, type FormEvent } from "react";
import {
  Landmark,
  RefreshCw,
  ShieldCheck,
  MessageSquareText,
  Copy,
  Check,
  Save,
} from "lucide-react";
import {
  breakdown,
  today,
  usd,
  type CollectionAccount,
  type FileCase,
} from "./model.ts";
import {
  apiFetchBcvRate,
  apiProbeVippo,
  apiValidatePagoMovil,
  bankName,
  buildPagoMovilSms,
  VENEZUELA_BANKS,
  type VippoProbe,
  type VippoValidation,
} from "./finance.ts";

export function BcvRateControl({
  f,
  onApply,
}: {
  f: FileCase;
  onApply: (rate: number, source: string, date: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function loadRate() {
    setBusy(true);
    setError("");
    try {
      const r = await apiFetchBcvRate(true);
      await onApply(r.rate, r.source, r.date);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo consultar el BCV.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="bcvBar">
      <div>
        <small>
          {f.rate
            ? `Tasa activa: ${f.rate.toLocaleString("es-VE", { maximumFractionDigits: 4 })} Bs./USD${f.rateSource ? ` · ${f.rateSource}` : ""}${f.rateDate ? ` (${f.rateDate})` : ""}`
            : "Sin tasa BCV aplicada todavía"}
        </small>
      </div>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={loadRate}
      >
        <RefreshCw size={15} />
        {busy ? "Consultando BCV…" : "Tasa BCV en vivo"}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

export function FinancePanel({
  f,
  save,
  showValidation = true,
}: {
  f: FileCase;
  save: (next: FileCase) => Promise<void>;
  showValidation?: boolean;
}) {
  const { rows } = breakdown(f);
  const payable = rows.filter((u) => u.amount > u.paid);

  // Account config state
  const acc = f.collectionAccount;
  const [editingAcc, setEditingAcc] = useState(!acc);
  const [accBank, setAccBank] = useState(acc?.bank || "0102");
  const [accPhone, setAccPhone] = useState(acc?.phone || "");
  const [accDocType, setAccDocType] = useState<CollectionAccount["documentType"]>(
    acc?.documentType || "J",
  );
  const [accDocId, setAccDocId] = useState(acc?.documentId || "");
  const [accHolder, setAccHolder] = useState(acc?.holder || f.name);
  const [accMsg, setAccMsg] = useState("");

  // ViPPO probe state
  const [probe, setProbe] = useState<VippoProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState("");

  // ViPPO validate payment state
  const [valUnit, setValUnit] = useState(payable[0]?.name || rows[0]?.name || "");
  const [valBank, setValBank] = useState("0134");
  const [valPhone, setValPhone] = useState("");
  const [valDoc, setValDoc] = useState("");
  const [valRef, setValRef] = useState("");
  const [valAmountBs, setValAmountBs] = useState("");
  const [valDate, setValDate] = useState(today());
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<VippoValidation | null>(null);
  const [valError, setValError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordedMsg, setRecordedMsg] = useState("");

  // Pago Movil SMS state
  const [smsSender, setSmsSender] = useState<"Banesco" | "Mercantil">("Banesco");
  const [smsUnit, setSmsUnit] = useState(payable[0]?.name || rows[0]?.name || "");
  const [smsOwner, setSmsOwner] = useState("");
  const [smsAccount, setSmsAccount] = useState("CC1");
  const [smsDraft, setSmsDraft] = useState<{ to: string; text: string } | null>(
    null,
  );
  const [smsError, setSmsError] = useState("");
  const [copiedSms, setCopiedSms] = useState(false);

  const banks = probe?.catalog.directory?.length
    ? probe.catalog.directory
    : VENEZUELA_BANKS;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);

  async function saveAccount(e: FormEvent) {
    e.preventDefault();
    setAccMsg("");
    try {
      await save({
        ...f,
        collectionAccount: {
          bank: accBank,
          phone: accPhone.trim(),
          documentType: accDocType,
          documentId: accDocId.trim(),
          holder: accHolder.trim(),
        },
      });
      setEditingAcc(false);
      setAccMsg("Cuenta receptora guardada en el expediente.");
    } catch (err) {
      setAccMsg(
        err instanceof Error
          ? err.message
          : "Revisa los datos de Pago Móvil (banco 4 dígitos, teléfono 04XX…, RIF/cédula).",
      );
    }
  }

  async function runProbe() {
    setProbing(true);
    setProbeError("");
    try {
      setProbe(await apiProbeVippo(true));
    } catch (err) {
      setProbeError(
        err instanceof Error ? err.message : "No se pudo consultar ViPPO.",
      );
    } finally {
      setProbing(false);
    }
  }

  async function runValidate(e: FormEvent) {
    e.preventDefault();
    setValidating(true);
    setValError("");
    setValidation(null);
    setRecordedMsg("");
    try {
      const amountBs = Number(valAmountBs.replace(",", "."));
      if (!(amountBs > 0)) throw Error("Indica un monto válido en bolívares.");
      const res = await apiValidatePagoMovil({
        bank: valBank,
        phone: valPhone.trim(),
        documentId: valDoc.trim().toUpperCase(),
        reference: valRef.trim(),
        amountBs,
        date: valDate,
      });
      setValidation(res);
    } catch (err) {
      setValError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar la referencia.",
      );
    } finally {
      setValidating(false);
    }
  }

  async function recordValidatedPayment() {
    if (!validation) return;
    if (!f.rate) {
      setValError(
        "Consulta primero la tasa BCV en vivo para convertir bolívares a USD.",
      );
      return;
    }
    const targetUnit = valUnit || payable[0]?.name;
    if (!targetUnit) {
      setValError("No hay aportes pendientes para acreditar.");
      return;
    }
    const bs = Number(validation.amountBs);
    const cents = Math.round((bs / f.rate) * 100);
    if (cents <= 0) {
      setValError("El monto equivalente en USD debe ser mayor a $0,01.");
      return;
    }
    setRecording(true);
    setValError("");
    try {
      await save({
        ...f,
        payments: [
          {
            unit: targetUnit,
            cents,
            date: valDate,
            ref: `PM-${validation.reference}`,
            channel: "Pago Móvil",
            verified:
              validation.mode === "production" && validation.matched
                ? "vippo_live"
                : validation.mode === "sandbox"
                  ? "vippo_sandbox"
                  : "manual",
            bank: validation.bank,
            amountBs: bs,
            verificationNote: `${validation.diagnosis} (HTTP ${validation.http ?? "?"} · Código ${validation.code ?? "?"})`,
          },
          ...f.payments,
        ],
      });
      setRecordedMsg(
        `Abono de ${usd(cents)} (Bs. ${bs.toLocaleString("es-VE")}) registrado para ${targetUnit}.`,
      );
    } catch (err) {
      setValError(
        err instanceof Error ? err.message : "No se pudo registrar el abono.",
      );
    } finally {
      setRecording(false);
    }
  }

  function makeSms(e: FormEvent) {
    e.preventDefault();
    setSmsError("");
    setSmsDraft(null);
    if (!acc) {
      setSmsError("Configura primero la cuenta receptora de Pago Móvil.");
      return;
    }
    if (!f.rate) {
      setSmsError("Aplica primero la tasa BCV en vivo para calcular el monto en bolívares.");
      return;
    }
    const target = rows.find((r) => r.name === smsUnit) || rows[0];
    if (!target) return;
    const pendingUsdCents = Math.max(0, target.amount - target.paid);
    if (!pendingUsdCents) {
      setSmsError("Esa unidad no tiene saldo pendiente.");
      return;
    }
    const rawBs = (pendingUsdCents / 100) * f.rate;
    const amountStr =
      smsSender === "Mercantil"
        ? String(Math.ceil(rawBs))
        : rawBs.toFixed(2).replace(".", ",");
    try {
      setSmsDraft(
        buildPagoMovilSms({
          sender: smsSender,
          bank: acc.bank,
          phone: acc.phone,
          documentType: acc.documentType,
          documentId: acc.documentId,
          amount: amountStr,
          owner: smsOwner,
          account: smsAccount,
        }),
      );
    } catch (err) {
      setSmsError(
        err instanceof Error ? err.message : "No se pudo armar el SMS.",
      );
    }
  }

  return (
    <section className="financeCard">
      <div className="head">
        <h2>
          <Landmark size={18} /> Integración financiera venezolana · BCV, ViPPO y
          Pago Móvil
        </h2>
      </div>
      <div className="pad">
        <BcvRateControl
          f={f}
          onApply={async (rate, rateSource, rateDate) => {
            await save({ ...f, rate, rateSource, rateDate });
          }}
        />

        <hr />

        <div className="financeGrid">
          {/* 1. Cuenta receptora + SMS bancario */}
          <div className="financeBox">
            <div className="between">
              <h3>Cuenta receptora de Pago Móvil</h3>
              {acc && !editingAcc && (
                <button
                  type="button"
                  className="back"
                  onClick={() => setEditingAcc(true)}
                >
                  Editar cuenta
                </button>
              )}
            </div>
            {editingAcc ? (
              <form onSubmit={saveAccount} className="financeForm">
                <label>
                  Titular (comunidad o cuenta recaudadora)
                  <input
                    required
                    value={accHolder}
                    maxLength={120}
                    onChange={(e) => setAccHolder(e.target.value)}
                  />
                </label>
                <label>
                  Banco receptor
                  <select
                    value={accBank}
                    onChange={(e) => setAccBank(e.target.value)}
                  >
                    {banks.map(([code, name]) => (
                      <option key={code} value={code}>
                        {code} · {name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="fields">
                  <label>
                    Teléfono afiliado
                    <input
                      required
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="04141234567"
                      value={accPhone}
                      onChange={(e) => setAccPhone(e.target.value)}
                    />
                  </label>
                  <label>
                    Tipo
                    <select
                      value={accDocType}
                      onChange={(e) =>
                        setAccDocType(
                          e.target.value as CollectionAccount["documentType"],
                        )
                      }
                    >
                      <option value="J">J</option>
                      <option value="V">V</option>
                      <option value="E">E</option>
                      <option value="G">G</option>
                    </select>
                  </label>
                </div>
                <label>
                  RIF o Cédula (solo números)
                  <input
                    required
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="301234567"
                    value={accDocId}
                    onChange={(e) => setAccDocId(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn green">
                  <Save size={15} /> Guardar cuenta Pago Móvil
                </button>
              </form>
            ) : (
              acc && (
                <div className="accountSummary">
                  <b>{acc.holder}</b>
                  <p>
                    {acc.bank} · {bankName(acc.bank)}
                    <br />
                    Tel: {acc.phone} · {acc.documentType}-{acc.documentId}
                  </p>
                </div>
              )
            )}
            {accMsg && <small>{accMsg}</small>}

            {acc && (
              <form onSubmit={makeSms} className="financeForm">
                <hr />
                <h4>
                  <MessageSquareText size={15} /> Pago Móvil por SMS bancario
                  real
                </h4>
                <small>
                  Genera el borrador oficial para Banesco (2846) o Mercantil
                  (24024) usando la tasa BCV activa. Funciona incluso sin datos
                  móviles.
                </small>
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
                      <option value="Banesco">Banesco (SMS 2846)</option>
                      <option value="Mercantil">Mercantil (SMS 24024)</option>
                    </select>
                  </label>
                  <label>
                    {f.allocation === "project" ? "Fondo" : "Vivienda"}
                    <select
                      value={smsUnit}
                      onChange={(e) => {
                        setSmsUnit(e.target.value);
                        setSmsDraft(null);
                      }}
                    >
                      {rows.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name} · Pendiente {usd(Math.max(0, r.amount - r.paid))}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {smsSender === "Mercantil" && (
                  <div className="fields">
                    <label>
                      Tu cédula con letra
                      <input
                        required
                        placeholder="V12345678"
                        maxLength={11}
                        value={smsOwner}
                        onChange={(e) => setSmsOwner(e.target.value)}
                      />
                    </label>
                    <label>
                      Cuenta a debitar
                      <select
                        value={smsAccount}
                        onChange={(e) => setSmsAccount(e.target.value)}
                      >
                        <option value="CC1">CC1 · Corriente 1</option>
                        <option value="CC2">CC2 · Corriente 2</option>
                        <option value="CA1">CA1 · Ahorro 1</option>
                        <option value="CA2">CA2 · Ahorro 2</option>
                      </select>
                    </label>
                  </div>
                )}
                <button type="submit" className="btn">
                  Preparar borrador SMS
                </button>
                {smsError && (
                  <p role="alert" className="error">
                    {smsError}
                  </p>
                )}
                {smsDraft && (
                  <div className="smsPreview">
                    <b>Enviar SMS al {smsDraft.to}</b>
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
                        {copiedSms ? "Copiado" : "Copiar SMS"}
                      </button>
                      <a
                        className="btn green"
                        href={
                          "sms:" +
                          smsDraft.to +
                          (ios ? "&" : "?") +
                          "body=" +
                          encodeURIComponent(smsDraft.text)
                        }
                      >
                        <MessageSquareText size={15} /> Abrir Mensajes
                      </a>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          {/* 2. API ViPPO Cobro Movil */}
          {showValidation && (
            <div className="financeBox">
              <div className="between">
                <h3>
                  <ShieldCheck size={16} /> Validación bancaria vía API ViPPO
                </h3>
                <button
                  type="button"
                  className="btn"
                  disabled={probing}
                  onClick={runProbe}
                >
                  <RefreshCw size={14} />
                  {probing ? "Consultando…" : "Probar API ViPPO"}
                </button>
              </div>
              <small>
                Conecta en vivo con ViPPO Cobro Móvil para el catálogo bancario
                venezolano y la validación de referencias de Pago Móvil (usa
                credenciales comerciales si están en Vercel o el sandbox oficial
                público).
              </small>
              {probeError && (
                <p role="alert" className="error">
                  {probeError}
                </p>
              )}
              {probe && (
                <div className="vippoStatus">
                  <b>
                    Conexión activa ·{" "}
                    {probe.mode === "production"
                      ? "Modo producción comercial"
                      : "Sandbox oficial ViPPO"}
                  </b>
                  <small>
                    Catálogo: {probe.catalog.count ?? 0} bancos venezolanos
                    (HTTP {probe.catalog.http ?? "?"}) · BDV cuentas:{" "}
                    {probe.bdv.count ?? "—"} · Prueba validate_payment: código{" "}
                    {probe.sampleCheck.code ?? "—"}
                  </small>
                </div>
              )}

              <form onSubmit={runValidate} className="financeForm">
                <h4>Validar referencia de Pago Móvil</h4>
                <div className="fields">
                  <label>
                    {f.allocation === "project" ? "Fondo" : "Vivienda"}
                    <select
                      value={valUnit}
                      onChange={(e) => setValUnit(e.target.value)}
                    >
                      {rows.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name} · Pendiente {usd(Math.max(0, r.amount - r.paid))}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Banco emisor
                    <select
                      value={valBank}
                      onChange={(e) => setValBank(e.target.value)}
                    >
                      {banks.map(([code, name]) => (
                        <option key={code} value={code}>
                          {code} · {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="fields">
                  <label>
                    Teléfono pagador
                    <input
                      required
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="04141234567"
                      value={valPhone}
                      onChange={(e) => setValPhone(e.target.value)}
                    />
                  </label>
                  <label>
                    Cédula / RIF pagador
                    <input
                      required
                      maxLength={11}
                      placeholder="V12345678"
                      value={valDoc}
                      onChange={(e) => setValDoc(e.target.value)}
                    />
                  </label>
                </div>
                <div className="fields">
                  <label>
                    Referencia bancaria
                    <input
                      required
                      inputMode="numeric"
                      maxLength={20}
                      placeholder="1234567890"
                      value={valRef}
                      onChange={(e) => setValRef(e.target.value)}
                    />
                  </label>
                  <label>
                    Monto en Bs.
                    <input
                      required
                      inputMode="decimal"
                      placeholder="1500,00"
                      value={valAmountBs}
                      onChange={(e) => setValAmountBs(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Fecha del Pago Móvil
                  <input
                    required
                    type="date"
                    max={today()}
                    value={valDate}
                    onChange={(e) => setValDate(e.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="btn green"
                  disabled={validating}
                >
                  <ShieldCheck size={15} />
                  {validating
                    ? "Validando en ViPPO…"
                    : "Validar referencia en ViPPO"}
                </button>
              </form>

              {valError && (
                <p role="alert" className="error">
                  {valError}
                </p>
              )}

              {validation && (
                <div
                  className={
                    validation.matched ? "vippoStatus ok" : "attention"
                  }
                >
                  <b>{validation.diagnosis}</b>
                  <small>
                    HTTP {validation.http ?? "?"} · Código{" "}
                    {validation.code ?? "?"} · Ref {validation.reference} · Bs.{" "}
                    {Number(validation.amountBs).toLocaleString("es-VE", {
                      minimumFractionDigits: 2,
                    })}
                    {f.rate
                      ? ` ≈ ${usd(Math.round((Number(validation.amountBs) / f.rate) * 100))} USD`
                      : ""}
                  </small>
                  {payable.length > 0 && (
                    <button
                      type="button"
                      className="btn"
                      disabled={recording}
                      onClick={recordValidatedPayment}
                    >
                      {recording
                        ? "Registrando…"
                        : validation.matched
                          ? "Acreditar abono verificado"
                          : "Registrar abono con nota de consulta ViPPO"}
                    </button>
                  )}
                </div>
              )}

              {recordedMsg && (
                <p role="status" className="vippoStatus ok">
                  {recordedMsg}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
