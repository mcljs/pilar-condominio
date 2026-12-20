import { useState, type FormEvent } from "react";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  Users,
  Link2,
  Eye,
  LogOut,
  Check,
} from "lucide-react";
import type { FileCase } from "./model.ts";
import {
  parseInviteInput,
  roomLink,
  type ActivityEntry,
  type MemberPresence,
  type RoomBinding,
  type SyncProfile,
  type SyncRole,
} from "./sync.ts";
import { Message } from "./quote.tsx";

type Props = {
  f: FileCase;
  binding?: RoomBinding;
  profile: SyncProfile;
  members: MemberPresence[];
  activity: ActivityEntry[];
  syncState: "local" | "syncing" | "synced" | "offline" | "conflict";
  onSaveProfile: (p: SyncProfile) => void;
  onShare: () => Promise<void>;
  onJoin: (room: string, token: string) => Promise<void>;
  onPull: () => Promise<void>;
  onLeave: () => void;
};

function fmtTime(iso: string) {
  try {
    return new Date(iso).toLocaleString("es-VE", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function SyncPanel({
  f,
  binding,
  profile,
  members,
  activity,
  syncState,
  onSaveProfile,
  onShare,
  onJoin,
  onPull,
  onLeave,
}: Props) {
  const [name, setName] = useState(profile.name);
  const [role, setRole] = useState<SyncRole>(profile.role);
  const [joinUrl, setJoinUrl] = useState("");
  const [joinKey, setJoinKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedProfile, setSavedProfile] = useState(false);

  function saveIdentity(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Indica tu nombre o cargo.");
    onSaveProfile({ ...profile, name: name.trim(), role });
    setSavedProfile(true);
    setError("");
    setTimeout(() => setSavedProfile(false), 2000);
  }

  async function handleShare() {
    setBusy(true);
    setError("");
    try {
      if (name.trim() && (name.trim() !== profile.name || role !== profile.role)) {
        onSaveProfile({ ...profile, name: name.trim(), role });
      }
      await onShare();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo activar la sala.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const parsed = parseInviteInput(joinUrl, joinKey);
      if (name.trim() && (name.trim() !== profile.name || role !== profile.role)) {
        onSaveProfile({ ...profile, name: name.trim(), role });
      }
      await onJoin(parsed.room, parsed.token);
      setJoinUrl("");
      setJoinKey("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo unir a la sala.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePull() {
    setBusy(true);
    setError("");
    try {
      await onPull();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la sala.",
      );
    } finally {
      setBusy(false);
    }
  }

  const editorUrl = binding ? roomLink(binding.room, binding.token) : "";
  const viewerUrl =
    binding?.viewerToken ? roomLink(binding.room, binding.viewerToken) : "";

  return (
    <div className="pad syncPanel">
      <form className="syncIdentity" onSubmit={saveIdentity}>
        <div className="fields">
          <label>
            Tu nombre en el equipo
            <input
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Ana · Junta"
            />
          </label>
          <label>
            Rol
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as SyncRole)}
            >
              <option value="Coordinación">Coordinación</option>
              <option value="Revisión">Revisión</option>
              <option value="Vecino">Vecino</option>
            </select>
          </label>
        </div>
        <button type="submit" className="btn">
          {savedProfile ? (
            <>
              <Check size={16} /> Identidad guardada
            </>
          ) : (
            "Guardar identidad"
          )}
        </button>
      </form>

      <hr />

      {binding ? (
        <div className="syncActive">
          <div className="between">
            <div>
              <strong>
                <Cloud size={17} /> Sala {binding.room} · v{binding.version}
              </strong>
              <small>
                {binding.access === "editor"
                  ? "Acceso de edición"
                  : "Solo lectura"}{" "}
                ·{" "}
                {binding.storage === "vercel-blob"
                  ? "Nube (Vercel Blob)"
                  : "Servidor local"}{" "}
                · Estado:{" "}
                {syncState === "synced"
                  ? "Al día"
                  : syncState === "syncing"
                    ? "Sincronizando…"
                    : syncState === "conflict"
                      ? "Conflicto detectado"
                      : "Sin conexión"}
              </small>
            </div>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={handlePull}
            >
              <RefreshCw size={15} />
              Actualizar
            </button>
          </div>

          <div className="syncBox">
            <h4>
              <Users size={15} /> Conectados ({members.length})
            </h4>
            {members.length ? (
              <div className="chipList">
                {members.map((m) => (
                  <span className="chip" key={m.id}>
                    <i />
                    {m.name} · {m.role}
                  </span>
                ))}
              </div>
            ) : (
              <small>Solo tú en este momento.</small>
            )}
          </div>

          {binding.access === "editor" && (
            <div className="syncBox">
              <h4>
                <Link2 size={15} /> Invitar al equipo (edición en vivo)
              </h4>
              <p>
                Quien abra este enlace podrá ver y editar «{f.name}» en tiempo
                real con control de versiones. Los proveedores en{" "}
                <b>Revisar alcance</b> también podrán enviar sus respuestas
                directamente a esta sala.
              </p>
              <input
                aria-label="Enlace de invitación"
                readOnly
                value={editorUrl}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Message
                value={`Únete a la sala de obra «${f.name}» en Pilar (${binding.room}):\n${editorUrl}`}
                label="Invitar por WhatsApp"
              />
            </div>
          )}

          {viewerUrl && (
            <details className="syncBox">
              <summary>
                <Eye size={15} /> Enlace de solo lectura (observadores /
                vecinos)
              </summary>
              <input
                aria-label="Enlace de solo lectura"
                readOnly
                value={viewerUrl}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Message
                value={`Consulta el avance en vivo de «${f.name}» (solo lectura):\n${viewerUrl}`}
                label="Compartir lectura"
              />
            </details>
          )}

          {activity.length > 0 && (
            <details className="syncBox" open>
              <summary>Historial de cambios ({activity.length})</summary>
              <div className="activityList">
                {activity.slice(0, 12).map((a) => (
                  <div key={a.version + a.at} className="activityRow">
                    <b>
                      v{a.version} · {a.author} ({a.role})
                    </b>
                    <span>{a.summary}</span>
                    <small>{fmtTime(a.at)}</small>
                  </div>
                ))}
              </div>
            </details>
          )}

          <button type="button" className="btn" onClick={onLeave}>
            <LogOut size={15} />
            Desvincular este navegador (mantener copia local)
          </button>
        </div>
      ) : (
        <div className="syncBox">
          <h3>
            <CloudOff size={17} /> Expediente solo en este navegador
          </h3>
          <p>
            Activa una sala sincronizada para que varias personas de la
            comunidad editen «{f.name}» al mismo tiempo desde teléfonos o
            computadoras, con historial de versiones, presencia en vivo y
            recepción directa de respuestas de proveedores.
          </p>
          <button
            type="button"
            className="btn green"
            disabled={busy}
            onClick={handleShare}
          >
            <Cloud size={16} />
            {busy ? "Creando sala…" : "Activar colaboración sincronizada"}
          </button>
        </div>
      )}

      <hr />

      <form className="syncBox" onSubmit={handleJoin}>
        <h3>Unirse a una sala existente</h3>
        <label>
          Pegar enlace o código de sala
          <input
            value={joinUrl}
            onChange={(e) => setJoinUrl(e.target.value)}
            placeholder="https://…/comparar?sala=PIL-…#k=… o PIL-ABCD-1234"
          />
        </label>
        {joinUrl.trim() && !joinUrl.includes("k=") && (
          <label>
            Clave de acceso
            <input
              value={joinKey}
              onChange={(e) => setJoinKey(e.target.value)}
              placeholder="Pega la clave de la sala"
            />
          </label>
        )}
        <button
          type="submit"
          className="btn"
          disabled={busy || !joinUrl.trim()}
        >
          {busy ? "Conectando…" : "Unirse a la sala"}
        </button>
      </form>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
