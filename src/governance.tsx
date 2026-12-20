import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  CheckCircle2,
  CircleDashed,
  Clock3,
  Download,
  ExternalLink,
  Globe,
  Plus,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  breakdown,
  fmt,
  today,
  usd,
  type FileCase,
  type Milestone,
  type Pledge,
} from "./model.ts";
import { compress } from "./forms.tsx";
import { Message } from "./quote.tsx";
import { minutesPdf } from "./letter-pdf.ts";
import type { RoomBinding } from "./sync.ts";

function downloadPdf(bytes: Uint8Array, filename: string) {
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

export function PublicCampaignCard({
  f,
  binding,
  store,
  open,
}: {
  f: FileCase;
  binding?: RoomBinding;
  store: (next: FileCase) => Promise<void>;
  open: (name: string, id?: string) => void;
}) {
  const cfg = f.publicCampaign;
  const [headline, setHeadline] = useState(cfg?.headline || f.job || f.name);
  const [story, setStory] = useState(cfg?.story || f.damages[0]?.note || "");
  const [quorum, setQuorum] = useState(
    String(
      cfg?.quorum ||
        (f.allocation === "project" ? 5 : Math.max(1, Math.ceil(f.units.length / 2))),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const publicUrl = binding
    ? `${location.origin}/obra?sala=${encodeURIComponent(binding.room)}`
    : "";

  async function togglePublish(enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      const qNum = Math.max(1, Math.min(500, Math.round(Number(quorum) || 5)));
      await store({
        ...f,
        publicCampaign: {
          enabled,
          headline: headline.trim().slice(0, 160) || f.job || f.name,
          story: story.trim().slice(0, 1200),
          quorum: qNum,
        },
      });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar la página pública.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function downloadActa() {
    setBusy(true);
    setError("");
    try {
      const bytes = await minutesPdf(f);
      downloadPdf(bytes, `Pilar-acta-${f.id}.pdf`);
    } catch {
      setError("No se pudo generar el acta PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="letterPanel">
      <h2>
        <Globe size={18} /> Página pública de apoyo y transparencia
      </h2>
      <p>
        Comparte una página verificable donde vecinos, donantes o instituciones
        vean el avance de recaudación en vivo, registren su respaldo comunitario
        y reporten comprobantes de aporte sin exponer recibos privados.
      </p>
      <div className="financeForm">
        <label>
          Título público de la obra
          <input
            maxLength={160}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
          />
        </label>
        <div className="fields">
          <label>
            Resumen público (contexto y destino de fondos)
            <input
              maxLength={320}
              value={story}
              onChange={(e) => setStory(e.target.value)}
            />
          </label>
          <label>
            Quórum de respaldo
            <input
              type="number"
              min={1}
              max={500}
              value={quorum}
              onChange={(e) => setQuorum(e.target.value)}
            />
          </label>
        </div>
        <div className="msgButtons">
          {cfg?.enabled ? (
            <>
              <button
                type="button"
                className="btn green"
                disabled={busy}
                onClick={() => togglePublish(true)}
              >
                Guardar cambios públicos
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => togglePublish(false)}
              >
                Desactivar página pública
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn green"
              disabled={busy}
              onClick={() => togglePublish(true)}
            >
              <Globe size={15} /> Habilitar página pública
            </button>
          )}
          <Link className="btn" to="/obra">
            Vista previa <ExternalLink size={14} />
          </Link>
        </div>
      </div>

      {cfg?.enabled && !binding && (
        <div className="attention">
          Para que cualquier persona abra el enlace desde su teléfono, activa
          primero una sala sincronizada.{" "}
          <button
            type="button"
            className="back"
            onClick={() => open("Colaboración en equipo")}
          >
            Activar sala ahora →
          </button>
        </div>
      )}

      {cfg?.enabled && binding && (
        <div className="syncBox">
          <small>Enlace público en vivo (sin clave de escritura):</small>
          <input
            aria-label="Enlace público de la obra"
            readOnly
            value={publicUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
          <a
            className="back"
            target="_blank"
            rel="noreferrer"
            href={publicUrl}
          >
            Abrir página pública en vivo <ExternalLink size={14} />
          </a>
          <Message
            value={`Conoce y apoya el proyecto «${headline}» (${f.name}). Presupuesto verificado y avance en vivo:\n${publicUrl}`}
            label="Compartir campaña"
          />
        </div>
      )}

      <hr />
      <div className="between">
        <small>
          Respaldo comunitario: {(f.votes ?? []).filter((v) => v.decision === "Aprueba").length}{" "}
          aprobaciones · {(f.milestones ?? []).length} hitos definidos
        </small>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={downloadActa}
        >
          <Download size={15} /> Acta de aprobación PDF
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}

export function PendingPledgesPanel({
  f,
  save,
}: {
  f: FileCase;
  save: (next: FileCase) => Promise<void>;
}) {
  const pledges = f.pledges ?? [];
  const pending = pledges.filter((p) => p.status === "Pendiente");
  const { rows } = breakdown(f);
  const [unitById, setUnitById] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!pledges.length) return null;

  async function decide(p: Pledge, approve: boolean) {
    setBusy(true);
    setError("");
    try {
      const targetUnit =
        unitById[p.id] ||
        p.unit ||
        rows.find((r) => r.amount > r.paid)?.name ||
        rows[0]?.name;
      const nextPledges = pledges.map((x) =>
        x.id === p.id
          ? {
              ...x,
              status: approve ? ("Aprobado" as const) : ("Rechazado" as const),
              reviewedBy: "Tesorería",
            }
          : x,
      );
      if (approve) {
        if (!targetUnit) throw Error("No hay unidad o fondo disponible.");
        await save({
          ...f,
          pledges: nextPledges,
          payments: [
            {
              unit: targetUnit,
              cents: p.cents,
              date: p.date,
              ref: p.ref,
              channel: "Pago Móvil",
              verified: "manual",
              ...(p.bank ? { bank: p.bank } : {}),
              ...(p.amountBs ? { amountBs: p.amountBs } : {}),
              verificationNote: `Aporte reportado por ${p.contributor} y aprobado por tesorería.`,
            },
            ...f.payments,
          ],
        });
      } else {
        await save({ ...f, pledges: nextPledges });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo procesar el aporte reportado.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="financeCard">
      <div className="head">
        <h2>Aportes reportados desde la página pública ({pending.length} pendientes)</h2>
      </div>
      <div className="pad">
        <div className="precheckList">
          {pledges.map((p) => (
            <article className="precheckItem" key={p.id}>
              <div className="between">
                <b>
                  {p.contributor} · {usd(p.cents)}
                </b>
                <span className={p.status === "Aprobado" ? "flag ok" : "flag"}>
                  {p.status}
                </span>
              </div>
              <small>
                Ref. {p.ref} · {fmt(p.date)}
                {p.bank ? ` · Banco ${p.bank}` : ""}
                {p.amountBs
                  ? ` · Bs. ${p.amountBs.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`
                  : ""}
              </small>
              {p.status === "Pendiente" && (
                <div className="msgButtons">
                  {f.allocation !== "project" && (
                    <select
                      aria-label={`Asignar unidad a ${p.ref}`}
                      value={
                        unitById[p.id] ||
                        p.unit ||
                        rows.find((r) => r.amount > r.paid)?.name ||
                        rows[0]?.name ||
                        ""
                      }
                      onChange={(e) =>
                        setUnitById({ ...unitById, [p.id]: e.target.value })
                      }
                    >
                      {rows.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.name} · Pendiente {usd(Math.max(0, r.amount - r.paid))}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="btn green"
                    disabled={busy}
                    onClick={() => decide(p, true)}
                  >
                    <Check size={15} /> Aprobar y acreditar
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => decide(p, false)}
                  >
                    <X size={15} /> Rechazar
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

export function GovernancePanel({
  f,
  save,
}: {
  f: FileCase;
  save: (next: FileCase) => Promise<void>;
}) {
  const votes = f.votes ?? [];
  const milestones = f.milestones ?? [];
  const [title, setTitle] = useState("");
  const [percent, setPercent] = useState("25");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addMilestone(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError("");
    try {
      const m: Milestone = {
        id: crypto.randomUUID(),
        title: title.trim(),
        percent: Math.max(0, Math.min(100, Math.round(Number(percent) || 0))),
        status: "Pendiente",
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await save({ ...f, milestones: [...milestones, m] });
      setTitle("");
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el hito.");
    } finally {
      setBusy(false);
    }
  }

  async function updateMilestone(
    id: string,
    patch: Partial<Milestone>,
  ) {
    setBusy(true);
    setError("");
    try {
      await save({
        ...f,
        milestones: milestones.map((m) =>
          m.id === id
            ? {
                ...m,
                ...patch,
                date:
                  patch.status === "Completado" ? today() : patch.date ?? m.date,
              }
            : m,
        ),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar el hito.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function downloadActa() {
    setBusy(true);
    try {
      downloadPdf(await minutesPdf(f), `Pilar-acta-${f.id}.pdf`);
    } catch {
      setError("No se pudo generar el acta PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="financeCard">
      <div className="head">
        <h2>
          <ThumbsUp size={17} /> Votación comunitaria y rendición de cuentas por
          hitos
        </h2>
      </div>
      <div className="pad">
        <div className="financeGrid">
          <div className="financeBox">
            <div className="between">
              <h3>Respaldos registrados ({votes.length})</h3>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={downloadActa}
              >
                <Download size={14} /> Acta PDF
              </button>
            </div>
            <small>
              Aprueban: {votes.filter((v) => v.decision === "Aprueba").length} ·
              Observaciones:{" "}
              {votes.filter((v) => v.decision === "Observación").length} · En
              contra: {votes.filter((v) => v.decision === "En contra").length}
            </small>
            {votes.length ? (
              <div className="activityList">
                {votes.map((v) => (
                  <div className="activityRow" key={v.id}>
                    <b>
                      {v.voter} · {v.decision}
                    </b>
                    {v.comment && <span>{v.comment}</span>}
                    <small>{fmt(v.date)}</small>
                  </div>
                ))}
              </div>
            ) : (
              <small>
                Aún no hay votos. Comparte la página pública de la obra para
                recolectar respaldos en vivo.
              </small>
            )}
          </div>

          <div className="financeBox">
            <h3>Hitos de ejecución y cierre (Antes / Después)</h3>
            {milestones.map((m) => (
              <div className="precheckItem" key={m.id}>
                <div className="between">
                  <b>
                    {m.status === "Completado" ? (
                      <CheckCircle2 size={14} />
                    ) : m.status === "En curso" ? (
                      <Clock3 size={14} />
                    ) : (
                      <CircleDashed size={14} />
                    )}{" "}
                    {m.title} ({m.percent}%)
                  </b>
                  <select
                    aria-label={`Estado de ${m.title}`}
                    value={m.status}
                    disabled={busy}
                    onChange={(e) =>
                      updateMilestone(m.id, {
                        status: e.target.value as Milestone["status"],
                      })
                    }
                  >
                    <option value="Pendiente">Pendiente</option>
                    <option value="En curso">En curso</option>
                    <option value="Completado">Completado</option>
                  </select>
                </div>
                {m.note && <small>{m.note}</small>}
                {m.photo && (
                  <img className="photo" src={m.photo} alt={m.title} />
                )}
                <label className="btn upload">
                  {m.photo ? "Cambiar foto de avance" : "Subir foto de avance / después"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        const photo = await compress(file);
                        await updateMilestone(m.id, { photo });
                      } catch {
                        setError("Usa una foto JPG, PNG o WebP de hasta 15 MB.");
                      }
                    }}
                  />
                </label>
              </div>
            ))}

            <form onSubmit={addMilestone} className="financeForm">
              <div className="fields">
                <label>
                  Nuevo hito de obra
                  <input
                    required
                    maxLength={120}
                    placeholder="Ej. Entrega final y pruebas"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  Peso (%)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                  />
                </label>
              </div>
              <label>
                Criterio de cierre (opcional)
                <input
                  maxLength={300}
                  placeholder="Ej. Foto nocturna y factura sellada"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button type="submit" className="btn" disabled={busy}>
                <Plus size={15} /> Añadir hito
              </button>
            </form>
          </div>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
