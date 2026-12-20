import { useRef, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Link,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { get, set } from "idb-keyval";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  LayoutDashboard,
  TriangleAlert,
  Activity,
  MessagesSquare,
  Calculator,
  FileText,
  Wallet,
  HandCoins,
  Plus,
  Download,
  FolderOpen,
  MapPin,
  Building2,
  CalendarDays,
  PanelLeft,
  Menu,
  X,
  Settings,
  CircleHelp,
  Check,
  Pencil,
  Bell,
  ImageOff,
  Search,
  Banknote,
  FileDown,
  FileJson,
  Clock3,
  MessageCircle,
  Layers3,
  ArrowUpRight,
  Cloud,
  type LucideIcon,
} from "lucide-react";
import {
  breakdown,
  example,
  fmt,
  usd,
  validate,
  total,
  schedule,
  type FileCase,
  type Damage,
} from "./model.ts";
import { Forms } from "./forms.tsx";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./extensions.css";
import { Guide, Files, Allocations, paths } from "./guide.tsx";
import { QuoteForm, Message } from "./quote.tsx";
import { packageTexts } from "./inspection.ts";
import { requestQuote } from "./review.ts";
import {
  apiCreateRoom,
  apiFetchRoom,
  apiHeartbeat,
  apiPushRoom,
  loadBindings,
  loadProfile,
  readUrlJoin,
  saveBindings,
  saveProfile,
  type ActivityEntry,
  type MemberPresence,
  type RoomBinding,
  type SyncConflict,
  type SyncProfile,
} from "./sync.ts";
import { SyncPanel } from "./sync-panel.tsx";
import { FinancePanel } from "./finance-panel.tsx";
import { GovernancePanel, PendingPledgesPanel } from "./governance.tsx";

const links = [
  ["/panel", "Resumen", LayoutDashboard],
  ["/danos", "Daños", TriangleAlert],
  ["/sismo", "Registro sísmico", Activity],
  ["/acuerdos", "Acuerdos", MessagesSquare],
  ["/presupuestos", "Presupuestos", FileText],
  ["/alicuotas", "Alícuotas", Calculator],
  ["/recaudacion", "Recaudación", Wallet],
  ["/financiamiento", "Financiamiento", HandCoins],
] as const;
const mainActions: Record<string, string> = {
  "/panel": "Registrar daño",
  "/danos": "Registrar daño",
  "/sismo": "Registro sísmico",
  "/acuerdos": "Nuevo acuerdo",
  "/presupuestos": "Nuevo presupuesto",
  "/alicuotas": "Editar alícuotas",
  "/recaudacion": "Registrar abono",
  "/financiamiento": "Configurar plan",
};
const root = createRootRoute({ component: App });
const router = createRouter({
  routeTree: root.addChildren(
    [...paths, ...links.map((x) => x[0])].map((path) =>
      createRoute({ getParentRoute: () => root, path }),
    ),
  ),
  scrollRestoration: true,
  defaultNotFoundComponent: () => null,
});
const initial = { files: [example()], index: 0 };
const storage = "pilar-v1";
let failed = false;
async function load() {
  try {
    return (await get<typeof initial>(storage)) ?? initial;
  } catch {
    failed = true;
    return initial;
  }
}
const saved = await load();
type Open = (modal: string, id?: string) => void;
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Cerrar" className="icon" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function App() {
  const [db, setDb] = useState(saved);
  const f = db.files[db.index];
  const [modal, show] = useState({ name: "", id: "" });
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobile, toggleMenu] = useState(false);
  const [small, collapse] = useState(false);
  const [bindings, setBindings] = useState<Record<string, RoomBinding>>(
    loadBindings,
  );
  const [profile, setProfile] = useState<SyncProfile>(loadProfile);
  const [members, setMembers] = useState<MemberPresence[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [syncState, setSyncState] = useState<
    "local" | "syncing" | "synced" | "offline" | "conflict"
  >("local");
  const [conflict, setConflict] = useState<SyncConflict | null>(null);
  const path = useLocation({ select: (s) => s.pathname });
  const navigate = useNavigate();
  const page = links.find(([url]) => url === path) ?? links[0];
  const current = page[0];
  const binding = bindings[f.id];
  const dbRef = useRef(db);
  dbRef.current = db;
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;
  const { quote, cost, paid, rows, percent } = breakdown(f);
  const open: Open = (name, id = "") => {
    toggleMenu(false);
    show({ name, id });
  };
  const close = () => show({ name: "", id: "" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function toast(message: string) {
    notify(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 3500);
  }
  function updateBindings(next: Record<string, RoomBinding>) {
    bindingsRef.current = next;
    setBindings(next);
    saveBindings(next);
  }
  function updateProfile(next: SyncProfile) {
    setProfile(next);
    saveProfile(next);
  }
  async function persist(next: typeof db, message: string, home = false) {
    try {
      await set(storage, next);
    } catch {
      throw Error(
        "No se pudo guardar. Verifica el espacio y el permiso de almacenamiento local.",
      );
    }
    dbRef.current = next;
    setDb(next);
    close();
    if (message) toast(message);
    if (home) navigate({ to: "/panel" });
  }
  async function applyRemoteFile(
    remoteFile: FileCase,
    nextBinding: RoomBinding,
    remoteMembers: MemberPresence[],
    remoteActivity: ActivityEntry[],
    switchToIt = false,
  ) {
    const file = validate(remoteFile);
    const cur = dbRef.current;
    const idx = cur.files.findIndex((x) => x.id === file.id);
    const files = [...cur.files];
    if (idx === -1) files.push(file);
    else files[idx] = file;
    const nextDb = {
      files,
      index: switchToIt ? (idx === -1 ? files.length - 1 : idx) : cur.index,
    };
    await set(storage, nextDb);
    dbRef.current = nextDb;
    setDb(nextDb);
    updateBindings({ ...bindingsRef.current, [file.id]: nextBinding });
    setMembers(remoteMembers);
    setActivity(remoteActivity);
    setSyncState("synced");
    setConflict(null);
  }
  async function pushIfSynced(file: FileCase, summary: string) {
    const b = bindingsRef.current[file.id];
    if (!b || b.access !== "editor") return;
    setSyncState("syncing");
    try {
      const pushed = await apiPushRoom({
        binding: b,
        file,
        profile,
        summary,
        page: path,
      });
      updateBindings({
        ...bindingsRef.current,
        [file.id]: {
          ...b,
          version: pushed.version,
          updatedAt: pushed.updatedAt,
          storage: pushed.storage,
        },
      });
      setMembers(pushed.members);
      setActivity(pushed.activity);
      setSyncState("synced");
      setConflict(null);
    } catch (err) {
      const e = err as Error & { conflict?: SyncConflict };
      if (e.conflict) {
        setConflict(e.conflict);
        setSyncState("conflict");
        toast("Otra persona guardó una versión más reciente.");
      } else {
        setSyncState("offline");
        toast("Guardado localmente (pendiente de sincronizar).");
      }
    }
  }
  async function save(value: FileCase, add = false) {
    const file = validate(value);
    await persist(
      {
        files: add
          ? [...db.files, file]
          : db.files.map((v, i) => (i === db.index ? file : v)),
        index: add ? db.files.length : db.index,
      },
      add ? "Expediente creado" : "Cambios guardados",
      add,
    );
    if (!add) await pushIfSynced(file, `Actualizó ${page[1].toLowerCase()}`);
  }
  async function saveGuide(item: FileCase) {
    const file = validate(item);
    const index = db.files.findIndex((x) => x.id === file.id);
    const files = [...db.files];
    if (index === -1) files.push(file);
    else files[index] = file;
    await persist(
      { files, index: index === -1 ? files.length - 1 : index },
      "",
    );
    await pushIfSynced(file, "Actualizó el expediente");
  }
  async function shareCurrentRoom() {
    const created = await apiCreateRoom(f, profile);
    const nextBinding: RoomBinding = {
      room: created.room,
      token: created.token,
      viewerToken: created.viewerToken,
      version: created.version,
      access: created.access,
      updatedAt: created.updatedAt,
      storage: created.storage,
    };
    updateBindings({ ...bindingsRef.current, [f.id]: nextBinding });
    setMembers(created.members);
    setActivity(created.activity);
    setSyncState("synced");
    setConflict(null);
    toast(`Sala ${created.room} activada`);
  }
  async function joinRoomByCreds(room: string, token: string) {
    const fetched = await apiFetchRoom(room, token);
    if (fetched.unchanged) return;
    const nextBinding: RoomBinding = {
      room: fetched.room,
      token,
      version: fetched.version,
      access: fetched.access,
      updatedAt: fetched.updatedAt,
      storage: fetched.storage,
    };
    await applyRemoteFile(
      fetched.file,
      nextBinding,
      fetched.members,
      fetched.activity,
      true,
    );
    toast(`Conectado a la sala ${fetched.room} (v${fetched.version})`);
  }
  async function pullCurrentRoom() {
    const b = bindingsRef.current[f.id];
    if (!b) return;
    setSyncState("syncing");
    const fetched = await apiFetchRoom(b.room, b.token);
    if (!fetched.unchanged) {
      await applyRemoteFile(
        fetched.file,
        {
          ...b,
          version: fetched.version,
          updatedAt: fetched.updatedAt,
          access: fetched.access,
          storage: fetched.storage,
        },
        fetched.members,
        fetched.activity,
      );
      toast(`Sincronizado · v${fetched.version}`);
    } else {
      setMembers(fetched.members);
      setActivity(fetched.activity);
      setSyncState("synced");
    }
  }
  function leaveCurrentRoom() {
    const next = { ...bindingsRef.current };
    delete next[f.id];
    updateBindings(next);
    setMembers([]);
    setActivity([]);
    setSyncState("local");
    setConflict(null);
    toast("Sala desvinculada. Tu copia local sigue intacta.");
  }
  useEffect(() => {
    const urlJoin = readUrlJoin();
    if (!urlJoin) return;
    history.replaceState(null, "", location.pathname);
    joinRoomByCreds(urlJoin.room, urlJoin.token).catch((err) => {
      toast(
        err instanceof Error
          ? err.message
          : "No se pudo abrir la sala compartida.",
      );
    });
  }, []);
  useEffect(() => {
    if (!binding) {
      setMembers([]);
      setActivity([]);
      setSyncState("local");
      setConflict(null);
      return;
    }
    let alive = true;
    const poll = async () => {
      if (!alive || document.visibilityState === "hidden") return;
      const currentBinding = bindingsRef.current[f.id];
      if (!currentBinding) return;
      try {
        const res = await apiFetchRoom(
          currentBinding.room,
          currentBinding.token,
          currentBinding.version,
        );
        if (!alive) return;
        if (!res.unchanged && res.version > currentBinding.version) {
          await applyRemoteFile(
            res.file,
            {
              ...currentBinding,
              version: res.version,
              updatedAt: res.updatedAt,
              access: res.access,
              storage: res.storage,
            },
            res.members,
            res.activity,
          );
          const last = res.activity[0];
          toast(
            last
              ? `${last.author}: ${last.summary} (v${res.version})`
              : `Actualizado a v${res.version}`,
          );
        } else {
          setMembers(res.members);
          setActivity(res.activity);
          setSyncState((s) => (s === "conflict" ? s : "synced"));
        }
      } catch {
        if (alive) setSyncState("offline");
      }
    };
    const beat = async () => {
      if (!alive || document.visibilityState === "hidden") return;
      const currentBinding = bindingsRef.current[f.id];
      if (!currentBinding) return;
      const res = await apiHeartbeat({
        binding: currentBinding,
        profile,
        page: path,
      }).catch(() => null);
      if (alive && res) setMembers(res.members);
    };
    void poll();
    void beat();
    const pollId = setInterval(() => void poll(), 4000);
    const beatId = setInterval(() => void beat(), 25000);
    return () => {
      alive = false;
      clearInterval(pollId);
      clearInterval(beatId);
    };
  }, [f.id, binding?.room, binding?.token, profile.name, profile.role, path]);
  const action = mainActions[current];
  const selected = f.damages.find((x) => x.id === modal.id);
  const isEdit =
    action === "Editar alícuotas" ||
    action === "Configurar plan" ||
    (action === "Registro sísmico" && f.event);
  const risk = f.damages.filter((x) => x.priority === "Alta").length;
  async function exportPdf() {
    setBusy(true);
    try {
      const { report } = await import("./report.ts");
      download(await report(f), f.id + ".pdf");
      close();
      toast("Expediente PDF generado");
    } catch {
      close();
      toast("No se pudo generar el PDF. Revisa las imágenes.");
    } finally {
      setBusy(false);
    }
  }
  const share = `${f.demo ? "[Demostración] " : ""}${f.name} · ${f.id}\n${f.damages.length} daños registrados. ${quote ? "Presupuesto de referencia de " + quote.name + " por " + usd(cost) + " USD. Recaudado " + usd(paid) + " USD." : "Sin presupuesto seleccionado."}\n${f.notes[0]?.title ?? ""}`;
  const nav = (start: number, end: number) =>
    links.slice(start, end).map(([url, title, Icon]) => (
      <Link
        key={url}
        to={url}
        onClick={() => toggleMenu(false)}
        className={current === url ? "nav active" : "nav"}
      >
        <Icon />
        {title}
        {title === "Daños" && <span className="count">{f.damages.length}</span>}
      </Link>
    ));
  return (
    <>
      {paths.includes(path) ? (
        <>
          {conflict && (
            <div className="conflictBanner wrap" role="alert">
              <span>{conflict.message}</span>
              <button
                className="btn green"
                onClick={() =>
                  binding &&
                  applyRemoteFile(
                    conflict.latest.file,
                    {
                      ...binding,
                      version: conflict.latest.version,
                      updatedAt: conflict.latest.updatedAt,
                    },
                    members,
                    conflict.latest.activity,
                  )
                }
              >
                Cargar versión v{conflict.latest.version}
              </button>
            </div>
          )}
          <Guide
            f={f}
            files={db.files}
            store={saveGuide}
            open={open}
            path={path}
            busy={busy}
            exportPdf={exportPdf}
            binding={binding}
            onlineCount={members.length}
          />
        </>
      ) : (
        <div
          className={`app ${mobile ? "mobile" : ""} ${small ? "small" : ""}`}
        >
          {mobile && (
            <button
              className="shade"
              aria-label="Cerrar menú"
              onClick={() => toggleMenu(false)}
            />
          )}
          <aside>
            <Link to="/" className="brand" onClick={() => toggleMenu(false)}>
              <img src="/logo.svg" alt="" />
              Pilar
            </Link>
            <button className="switch" onClick={() => open("Mis expedientes")}>
              <span className="square">
                <Building2 />
              </span>
              <span>
                <b>{f.name.replace(/^Residencias /i, "Res. ")}</b>
                <small>{f.id}</small>
              </span>
              <ChevronsUpDown size={16} />
            </button>
            <nav>
              <h4>Expediente</h4>
              {nav(0, 4)}
              <h4>Finanzas</h4>
              {nav(4, 8)}
            </nav>
            <div className="foot">
              <button
                className="nav"
                onClick={() => open("Colaboración en equipo")}
              >
                <Cloud />
                {binding ? `Sala v${binding.version}` : "Colaborar"}
              </button>
              <button className="nav" onClick={() => open("Configuración")}>
                <Settings />
                Configuración
              </button>
              <button className="nav" onClick={() => open("Centro de ayuda")}>
                <CircleHelp />
                Centro de ayuda
              </button>
              <button className="user" onClick={() => open("Espacio local")}>
                <span className="avatar">{f.demo ? "DE" : "JC"}</span>
                <span>
                  <b>{f.demo ? "Demostración" : "Equipo local"}</b>
                  <small>Gestión de obras</small>
                </span>
                <ChevronDown size={16} />
              </button>
            </div>
          </aside>
          <main>
            <div className="bar">
              <button
                aria-label="Alternar panel"
                className="icon desktop"
                onClick={() => collapse(!small)}
              >
                <PanelLeft />
              </button>
              <button
                className="icon mobileOnly"
                aria-label="Menú"
                onClick={() => toggleMenu(true)}
              >
                <Menu />
              </button>
              <i />
              <button
                className="plain crumb"
                onClick={() => open("Mis expedientes")}
              >
                Expedientes
              </button>
              <ChevronRight size={15} color="#97a19f" />
              <Link to="/" className="brand compact">
                <img src="/logo.svg" alt="" />
                Pilar
              </Link>
              <span className="current">
                {current === "/panel" ? "Resumen" : page[1]}
              </span>
              <div className="push" />
              <button
                className="mode"
                onClick={() => open("Colaboración en equipo")}
              >
                <span />
                {binding
                  ? `Sala v${binding.version}${members.length > 1 ? ` · ${members.length}` : ""}`
                  : f.demo
                    ? "Modo demo"
                    : "Modo local"}
              </button>
              <button
                aria-label="Notificaciones"
                className="icon bell"
                onClick={() => open("Notificaciones")}
              >
                <Bell />
                {risk > 0 && <em />}
              </button>
            </div>
            <div className="content">
              <Link className="back" to="/comparar">
                <ArrowRight /> Volver a la guía de presupuestos y aportes
              </Link>
              <div className="heading">
                <h1>
                  {current === "/panel" ? "Resumen del expediente" : page[1]}
                </h1>
                <div className="actions">
                  <button
                    className="btn"
                    onClick={() => open("Exportar expediente")}
                  >
                    <Download />
                    Exportar<span> expediente</span>
                  </button>
                  <button className="btn green" onClick={() => open(action)}>
                    {isEdit ? <Pencil /> : <Plus />}
                    {action === "Registro sísmico"
                      ? f.event
                        ? "Editar registro"
                        : "Añadir registro"
                      : action}
                  </button>
                </div>
              </div>
              {conflict && (
                <div className="conflictBanner" role="alert">
                  <span>{conflict.message}</span>
                  <button
                    className="btn green"
                    onClick={() =>
                      binding &&
                      applyRemoteFile(
                        conflict.latest.file,
                        {
                          ...binding,
                          version: conflict.latest.version,
                          updatedAt: conflict.latest.updatedAt,
                        },
                        members,
                        conflict.latest.activity,
                      )
                    }
                  >
                    Cargar versión v{conflict.latest.version}
                  </button>
                </div>
              )}
              {failed && (
                <p className="error">
                  El almacenamiento local no está disponible.
                </p>
              )}
              {current === "/panel" && (
                <>
                  <section
                    className={"hero " + (f.event && f.demo ? "" : "custom")}
                  >
                    <div className="heroContent">
                      <div className="status">
                        <span />
                        {f.state}
                      </div>
                      <h2>{f.name}</h2>
                      <div className="meta">
                        <span>
                          <MapPin />
                          {f.place}
                        </span>
                        <i />
                        <span>
                          <Building2 />
                          {f.allocation === "project"
                            ? "Presupuesto global"
                            : f.units.length + " viviendas"}
                        </span>
                        <i />
                        <span>
                          <CalendarDays />
                          {fmt(f.date)}
                        </span>
                      </div>
                    </div>
                    <button
                      className="heroEdit"
                      aria-label="Editar expediente"
                      onClick={() => open("Editar expediente")}
                    >
                      <Pencil />
                    </button>
                  </section>
                  <section className="stats">
                    <Stat
                      to="/danos"
                      title="Daños registrados"
                      value={String(f.damages.length)}
                      icon={TriangleAlert}
                      color="orange"
                    />
                    <Stat
                      to="/presupuestos"
                      title="Presupuestos"
                      value={String(f.quotes.length)}
                      icon={FileText}
                      color="blue"
                    />
                    <Stat
                      to="/alicuotas"
                      title="Costo estimado"
                      value={usd(cost)}
                      icon={Banknote}
                      color="purple"
                    />
                    <Stat
                      to="/recaudacion"
                      title="Recaudado"
                      value={usd(paid)}
                      icon={Wallet}
                      color="mint"
                      percent={percent}
                    />
                  </section>
                  <div className="grid">
                    <section className="panel">
                      <Title
                        title="Daños recientes"
                        to="/danos"
                        link="Ver todos"
                      />
                      <DamageList items={f.damages.slice(0, 4)} open={open} />
                    </section>
                    {f.event || !f.job || f.job.includes("sismo") ? (
                      <section className="panel">
                        <Title
                          title="Registro sísmico"
                          to="/sismo"
                          link="Ver detalle"
                        />
                        <Seismic f={f} />
                      </section>
                    ) : (
                      <section className="panel">
                        <Title title="Próximos pasos" />
                        <div className="pad">
                          <Link className="back" to="/comparar">
                            Comparar presupuestos <ArrowRight />
                          </Link>
                          <hr />
                          <Link className="back" to="/acuerdos">
                            Registrar un acuerdo <ArrowRight />
                          </Link>
                          <hr />
                          <Link className="back" to="/recaudacion">
                            Revisar abonos <ArrowRight />
                          </Link>
                        </div>
                      </section>
                    )}
                  </div>
                </>
              )}
              {current === "/danos" && <Damages f={f} open={open} />}
              {current === "/sismo" && (
                <section className="panel">
                  <Title title="Evento asociado" />
                  <Seismic f={f} detail />
                  <p className="hint">
                    El registro es contextual. La causa de los daños y la
                    seguridad del inmueble requieren evaluación profesional.
                  </p>
                </section>
              )}
              {current === "/acuerdos" && (
                <>
                  <section className="panel">
                    <Title title="Bitácora de la obra" />
                    <div className="pad">
                      <button
                        className="btn"
                        onClick={() => open("Compartir resumen")}
                      >
                        <MessageCircle />
                        Compartir por WhatsApp
                      </button>
                      {f.notes.map((n) => (
                        <article key={n.id}>
                          <small>
                            {fmt(n.date)} · {n.source}
                          </small>
                          <h3>{n.title}</h3>
                          <p className="pre">{n.body}</p>
                        </article>
                      ))}
                      {!f.notes.length && (
                        <Empty text="Registra una decisión o pega un extracto de WhatsApp con autorización." />
                      )}
                    </div>
                  </section>
                  <GovernancePanel f={f} save={(next) => save(next)} />
                </>
              )}
              {current === "/presupuestos" && (
                <section className="panel">
                  <Title title="Comparar propuestas" />
                  {!!f.selected && (
                    <Link to="/revision" className="btn">
                      Revisar alcance y versiones
                    </Link>
                  )}
                  <p className="hint">
                    Compara el alcance antes de elegir. La propuesta de
                    referencia determina el costo de la obra.
                  </p>
                  <div className="quotes">
                    {f.quotes.map((q) => (
                      <div
                        className={
                          q.id === f.selected ? "quote chosen" : "quote"
                        }
                        key={q.id}
                      >
                        <div className="between">
                          <h3>{q.name}</h3>
                          <button
                            aria-label={"Editar " + q.name}
                            className="icon"
                            onClick={() => open("Editar presupuesto", q.id)}
                          >
                            <Pencil />
                          </button>
                        </div>
                        <strong>{usd(total(q))}</strong>
                        <small>
                          {q.days
                            ? q.days + " días de ejecución"
                            : "Plazo por confirmar"}
                        </small>
                        <hr />
                        <Pair title="Materiales" value={usd(q.materials)} />
                        <Pair title="Mano de obra" value={usd(q.labor)} />
                        {!!q.extra && (
                          <Pair title="Adicionales" value={usd(q.extra)} />
                        )}
                        {!!q.unspecified && (
                          <Pair
                            title="Sin desglose"
                            value={usd(q.unspecified)}
                          />
                        )}
                        <Pair
                          title="Sobre el menor total"
                          value={usd(
                            total(q) - Math.min(...f.quotes.map(total)),
                          )}
                        />
                        <p>{q.note}</p>
                        <button
                          className="btn"
                          disabled={q.id === f.selected}
                          onClick={() =>
                            save({ ...f, selected: q.id }).catch((e) =>
                              toast(e.message),
                            )
                          }
                        >
                          {q.id === f.selected ? (
                            <>
                              <Check />
                              Seleccionado
                            </>
                          ) : (
                            "Usar presupuesto"
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                  {!quote && (
                    <Empty text="Añade un presupuesto para iniciar la comparación." />
                  )}
                </section>
              )}
              {(current === "/alicuotas" || current === "/recaudacion") && (
                <>
                  <section className="panel pad">
                    {f.allocation === "equal" && (
                      <p className="attention">
                        Reparto provisional en partes iguales. Verifica las
                        alícuotas antes de cobrar.
                      </p>
                    )}
                    <div className="balance">
                      {[
                        ["Presupuesto", usd(cost)],
                        ["Recaudado", usd(paid)],
                        ["Por recaudar", usd(cost - paid)],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <small>{k}</small>
                          <strong>{v}</strong>
                        </div>
                      ))}
                    </div>
                    <progress max={cost || 1} value={paid} />
                    <small>
                      {percent}% recaudado · {quote?.name ?? "Sin presupuesto"}{" "}
                      · USD
                    </small>
                  </section>
                  {current === "/recaudacion" && (
                    <>
                      <section className="panel">
                        <Title title="Abonos registrados" />
                        <div className="pad">
                          {f.payments.map((p, i) => (
                            <div
                              className="payment"
                              key={JSON.stringify([p.unit, p.ref])}
                            >
                              <div>
                                <b>
                                  {p.unit}
                                  {p.verified === "vippo_live" && (
                                    <span className="payBadge">ViPPO</span>
                                  )}
                                  {p.verified === "vippo_sandbox" && (
                                    <span className="payBadge sandbox">
                                      Sandbox ViPPO
                                    </span>
                                  )}
                                </b>
                                <small>
                                  {fmt(p.date)} · {p.ref}
                                  {p.amountBs
                                    ? ` · Bs. ${p.amountBs.toLocaleString("es-VE", { maximumFractionDigits: 2 })}`
                                    : ""}
                                </small>
                              </div>
                              <b>{usd(p.cents)}</b>
                              <button
                                className="icon"
                                aria-label="Anular abono"
                                onClick={() => open("Anular abono", String(i))}
                              >
                                <X />
                              </button>
                            </div>
                          ))}
                          {!paid && (
                            <Empty text="Aún no se han registrado abonos." />
                          )}
                        </div>
                      </section>
                      <PendingPledgesPanel f={f} save={(next) => save(next)} />
                      <FinancePanel f={f} save={(next) => save(next)} />
                    </>
                  )}
                  <section className="panel">
                    <Title
                      title={
                        f.allocation === "project"
                          ? "Fondo de obra"
                          : "Distribución por vivienda"
                      }
                    />
                    <div className="overflow">
                      <table>
                        <thead>
                          <tr>
                            {[
                              f.allocation === "project" ? "Fondo" : "Vivienda",
                              f.allocation === "project"
                                ? "Porcentaje"
                                : "Alícuota",
                              "Aporte",
                              "Abonado",
                              "Pendiente",
                            ].map((x) => (
                              <th key={x}>{x}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((u) => (
                            <tr key={u.name}>
                              <td>{u.name}</td>
                              <td>{(u.bp / 100).toFixed(2)} %</td>
                              <td>{usd(u.amount)}</td>
                              <td>{usd(u.paid)}</td>
                              <td>{usd(u.amount - u.paid)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
              {current === "/financiamiento" && (
                <>
                  <section className="panel">
                    <Title title="Simulador de materiales" />
                    <div className="pad">
                      {quote ? (
                        <>
                          <small>{quote.name} · Materiales</small>
                          <strong>{usd(quote.materials)} USD</strong>
                          {f.rate && (
                            <small>
                              ≈ Bs.{" "}
                              {(
                                (quote.materials * f.rate) /
                                100
                              ).toLocaleString("es-VE", {
                                maximumFractionDigits: 2,
                              })}{" "}
                              ({f.rateSource || "Tasa"} {f.rate} Bs./USD)
                            </small>
                          )}
                          <p>
                            {f.plan.provider} · Inicial del {f.plan.initial}% y{" "}
                            {f.plan.count} cuotas cada {f.plan.interval} días.
                          </p>
                          {schedule(quote.materials, f.plan).map((x, i) => (
                            <Pair
                              key={i ? i * f.plan.interval : "inicial"}
                              title={
                                i
                                  ? "Cuota " + i + " · Día " + i * f.plan.interval
                                  : "Inicial"
                              }
                              value={
                                usd(x) +
                                (f.rate
                                  ? ` (Bs. ${((x * f.rate) / 100).toLocaleString("es-VE", { maximumFractionDigits: 2 })})`
                                  : "")
                              }
                            />
                          ))}
                          <hr />
                          <Pair
                            title="Otros gastos por separado"
                            value={usd(cost - quote.materials)}
                          />
                          <Pair title="Costo total" value={usd(cost)} />
                        </>
                      ) : (
                        <Empty text="Añade un presupuesto para simular las cuotas." />
                      )}
                      <p className="info">
                        Simulación sin intereses ni comisiones. Las condiciones
                        son editables y no representan una oferta de Cashea u
                        otra entidad. Pilar no tramita créditos ni mueve dinero.
                      </p>
                    </div>
                  </section>
                  <FinancePanel
                    f={f}
                    save={(next) => save(next)}
                    showValidation={false}
                  />
                </>
              )}
            </div>
          </main>
        </div>
      )}
      {modal.name && (
        <Modal key={modal.name + modal.id} title={modal.name} close={close}>
          {modal.name === "Colaboración en equipo" ? (
            <SyncPanel
              f={f}
              binding={binding}
              profile={profile}
              members={members}
              activity={activity}
              syncState={syncState}
              onSaveProfile={updateProfile}
              onShare={shareCurrentRoom}
              onJoin={joinRoomByCreds}
              onPull={pullCurrentRoom}
              onLeave={leaveCurrentRoom}
            />
          ) : modal.name === "Mis obras" ? (
            <Files files={db.files} store={saveGuide} open={open} />
          ) : modal.name === "Editar alícuotas" ? (
            <Allocations f={f} save={saveGuide} close={close} />
          ) : modal.name.endsWith("presupuesto") &&
            modal.name !== "Solicitar presupuesto" ? (
            <QuoteForm f={f} id={modal.id} save={saveGuide} close={close} />
          ) : modal.name === "Solicitar presupuesto" ||
            modal.name === "Preguntas al proveedor" ? (
            <Supplier f={f} id={modal.id} open={open} />
          ) : modal.name === "Mis expedientes" ? (
            <div className="pad">
              {db.files.map((file, i) => (
                <button
                  className="option"
                  key={file.id}
                  onClick={() =>
                    persist(
                      { ...db, index: i },
                      "Expediente abierto",
                      true,
                    ).catch((e) => {
                      close();
                      toast(e.message);
                    })
                  }
                >
                  <FolderOpen />
                  <span>
                    {file.name}
                    <small>
                      {file.id} · {file.demo ? "Demo" : file.place}
                    </small>
                  </span>
                  {i === db.index && <Check />}
                </button>
              ))}
              <button
                className="btn green"
                onClick={() => open("Nuevo expediente")}
              >
                <Plus />
                Nuevo expediente
              </button>
            </div>
          ) : modal.name === "Exportar expediente" ? (
            <div className="pad">
              <button className="option" disabled={busy} onClick={exportPdf}>
                <FileDown />
                <span>
                  {busy ? "Generando…" : "Descargar PDF"}
                  <small>
                    Resumen, fotos, registro, costos, aportes y acuerdos.
                  </small>
                </span>
              </button>
              <button
                className="option"
                onClick={() => {
                  download(
                    new Blob([JSON.stringify(f)], { type: "application/json" }),
                    f.id + ".json",
                  );
                  close();
                }}
              >
                <FileJson />
                <span>
                  Descargar JSON
                  <small>
                    Datos completos para consultar con el MCP local.
                  </small>
                </span>
              </button>
              <button
                className="option"
                onClick={() => open("Compartir resumen")}
              >
                <MessageCircle />
                Compartir resumen
              </button>
              <p>Revisa la información privada antes de compartirla.</p>
            </div>
          ) : modal.name === "Compartir resumen" ? (
            <div className="pad">
              <p className="pre">{share}</p>
              <a
                className="btn green"
                target="_blank"
                rel="noreferrer"
                href={"https://wa.me/?text=" + encodeURIComponent(share)}
              >
                Abrir WhatsApp <ArrowUpRight />
              </a>
            </div>
          ) : modal.name === "Configuración" ? (
            <div className="pad">
              <button
                className="option"
                onClick={() => open("Editar expediente")}
              >
                <Pencil />
                Editar expediente
              </button>
              <button
                className="option"
                onClick={() => open("Mis expedientes")}
              >
                <FolderOpen />
                Cambiar o crear expediente
              </button>
              {f.demo && !f.id.startsWith("COPIA-") && (
                <button
                  className="option"
                  onClick={() => open("Restablecer demo")}
                >
                  Restablecer demo
                </button>
              )}
            </div>
          ) : modal.name === "Notificaciones" ? (
            <div className="pad">
              <p>
                {risk} daños de prioridad alta.{" "}
                {risk ? "Coordina su revisión con personal calificado." : ""}
              </p>
              <Link to="/danos" onClick={close} className="btn">
                Revisar daños
              </Link>
              <p>Faltan {usd(cost - paid)} por recaudar.</p>
              <Link to="/recaudacion" onClick={close} className="btn">
                Ver abonos
              </Link>
            </div>
          ) : ["Centro de ayuda", "Espacio local"].includes(modal.name) ? (
            <div className="pad">
              <h3>Cómo usar Pilar</h3>
              <p>
                1. Describe la obra o elige un ejemplo. Puedes adjuntar una
                foto. Deja las viviendas en blanco para usar un fondo global.
              </p>
              <p>
                2. Pide precios con el mensaje preparado por Pilar. Pega las
                respuestas o carga un PDF con texto y revisa los datos
                sugeridos. En Revisar alcance puedes enviar preguntas, registrar
                respuestas y revisar nuevas versiones.
              </p>
              <p>
                3. Elige una oferta, calcula los aportes y comparte la
                propuesta. En Expediente completo puedes adjuntar datos
                sísmicos, registrar abonos y guardar acuerdos.
              </p>
              <p className="info">
                Puedes trabajar localmente en este navegador o activar una sala
                sincronizada en la nube (Colaborar) para editar en equipo con
                control de versiones, auditar ofertas con modelos de IA y
                consultar tasa BCV, SMS Pago Móvil y validación bancaria ViPPO.
              </p>
              <button
                className="btn green"
                onClick={() => open("Nuevo expediente")}
              >
                Crear expediente
              </button>
            </div>
          ) : selected && modal.name === "Detalle del daño" ? (
            <div className="pad">
              {selected.image && (
                <img
                  className="photo"
                  src={selected.image}
                  alt={selected.title}
                />
              )}
              <h3>{selected.title}</h3>
              <small>
                {selected.place} · {fmt(selected.date)} · Prioridad{" "}
                {selected.priority.toLowerCase()}
              </small>
              <p>{selected.note}</p>
              <button
                className="btn"
                onClick={() => open("Editar daño", selected.id)}
              >
                <Pencil />
                Editar daño
              </button>
            </div>
          ) : (
            <Forms
              f={f}
              modal={modal}
              next={db.files.length + 1}
              save={save}
              close={close}
            />
          )}
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
function Stat({
  to,
  title,
  value,
  icon: Icon,
  color,
  percent,
}: {
  to: string;
  title: string;
  value: string;
  icon: LucideIcon;
  color: string;
  percent?: number;
}) {
  return (
    <Link to={to} className="stat">
      <span className={"statIcon " + color}>
        <Icon />
      </span>
      <div>
        <small>{title}</small>
        <div className="num">
          {value}
          {percent !== undefined && <span>{percent}%</span>}
        </div>
      </div>
    </Link>
  );
}
function Title({
  title,
  to,
  link,
}: {
  title: string;
  to?: string;
  link?: string;
}) {
  return (
    <div className="title">
      <h2>{title}</h2>
      {to && (
        <Link to={to}>
          {link}
          <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
function Pair({ title, value }: { title: string; value: string }) {
  return (
    <div className="pair">
      <span>{title}</span>
      <b>{value}</b>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <p className="empty">{text}</p>;
}
function Damages({ f, open }: { f: FileCase; open: Open }) {
  const [filter, change] = useState(""),
    [search, find] = useState("");
  return (
    <section className="panel">
      <div className="filters">
        <label className="search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Buscar daño"
            placeholder="Buscar daño o ubicación"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <select
          aria-label="Prioridad"
          value={filter}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">Todas las prioridades</option>
          {["Alta", "Media", "Baja"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <DamageList
        items={f.damages.filter(
          (d) =>
            (!filter || d.priority === filter) &&
            (d.title + " " + d.place)
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
        )}
        open={open}
      />
    </section>
  );
}
function DamageList({ items, open }: { items: Damage[]; open: Open }) {
  return (
    <div className="list">
      {items.map((d) => (
        <button
          key={d.id}
          className="damage"
          onClick={() => open("Detalle del daño", d.id)}
        >
          {d.image ? (
            <img src={d.image} alt="" />
          ) : (
            <span className="fallback">
              <ImageOff />
            </span>
          )}
          <span className="dText">
            <b>{d.title}</b>
            <small>{d.place}</small>
          </span>
          <span className={"tag " + d.priority}>
            <em />
            {d.priority}
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
      {!items.length && <Empty text="No hay daños para mostrar." />}
    </div>
  );
}
function Seismic({ f, detail = false }: { f: FileCase; detail?: boolean }) {
  const e = f.event;
  if (!e) return <Empty text="Aún no hay un evento asociado." />;
  const max = Math.max(...e.trace.map(Math.abs)) || 1;
  return (
    <div className="seismic">
      <div className="seisTop">
        <div>
          <strong>
            {e.magnitude.toFixed(1).replace(".", ",")} <span>Mw</span>
          </strong>
          <small>Magnitud</small>
        </div>
        <span className="source">
          <Activity size={15} />
          {e.source}
        </span>
      </div>
      {e.trace.length > 0 ? (
        <svg
          className={detail ? "wave big" : "wave"}
          viewBox="0 0 640 120"
          preserveAspectRatio="none"
          role="img"
          aria-label="Sismograma de amplitud relativa"
        >
          <path
            d={e.trace
              .map(
                (v, i) =>
                  `${i ? "L" : "M"}${(640 * i) / (e.trace.length - 1)} ${60 - (v / max) * 57}`,
              )
              .join(" ")}
            vectorEffect="non-scaling-stroke"
            stroke="#09977d"
            fill="none"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <Empty text="Sin muestras de amplitud." />
      )}
      <div className="seisData">
        <div>
          <MapPin />
          {e.place}
        </div>
        <div>
          <Layers3 />
          {e.depth} km de profundidad
        </div>
        <div>
          <Clock3 />
          {fmt(e.time.slice(0, 10))} · {e.time.slice(11, 16)} (VET)
        </div>
        {detail && (
          <div>
            <Activity />
            Estación {e.station} · {e.trace.length} muestras
          </div>
        )}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />,
);

function Supplier({ f, id, open }: { f: FileCase; id: string; open: Open }) {
  const q = f.quotes.find((x) => x.id === id);
  const text = q ? packageTexts(f, q)["01-consulta.txt"] : requestQuote(f);
  const [message, edit] = useState(text);
  return (
    <div className="pad">
      <label>
        Revisa el mensaje antes de enviarlo
        <textarea
          rows={9}
          value={message}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <Message value={message} />
      {q && (
        <button
          className="btn"
          onClick={() => open("Editar presupuesto", q.id)}
        >
          Registrar respuesta
        </button>
      )}
    </div>
  );
}
