import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Check,
  Plus,
  Paperclip,
  FolderOpen,
  CircleHelp,
  LockKeyhole,
  Pencil,
  Lightbulb,
  Download,
  ExternalLink,
  ListChecks,
  MessageCircle,
  FileText,
  Building2,
  X,
  Calculator,
  FileUp,
  Cloud,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  blank,
  breakdown,
  fmt,
  usd,
  today,
  total,
  schedule,
  validate,
  parseUnits,
  type FileCase,
  type Quote,
} from "./model.ts";
import {
  cases,
  sample,
  suggestion,
  identify,
  requestQuote,
  analysis,
} from "./review.ts";
import { compress } from "./forms.tsx";
import { Message } from "./quote.tsx";
import "./guide.css";
import { ScopePanel } from "./scope-panel.tsx";
import { FundingCard } from "./funding-card.tsx";
import { draft, inspect } from "./inspection.ts";
import { ReviewPage, Provider, ReviewLink } from "./revision.tsx";
import { PrecheckPage } from "./precheck.tsx";
import { CampaignPage } from "./campaign.tsx";
import { PublicCampaignCard } from "./governance.tsx";
import { AiPanel } from "./ai-panel.tsx";
import { aiDraftProposal } from "./ai.ts";
import { apiFetchBcvRate } from "./finance.ts";
import type { RoomBinding } from "./sync.ts";
export const paths = [
  "/",
  "/comparar",
  "/repartir",
  "/propuesta",
  "/vecino",
  "/revision",
  "/responder",
  "/prechequeo",
  "/obra",
];
type Open = (name: string, id?: string) => void;
type Props = {
  f: FileCase;
  files: FileCase[];
  open: Open;
  store: (value: FileCase) => Promise<void>;
  path: string;
  exportPdf: () => Promise<void>;
  busy: boolean;
  binding?: RoomBinding;
  onlineCount?: number;
};
const reason = (e: unknown) =>
  e instanceof Error && e.name !== "ZodError"
    ? e.message
    : "Verifica los datos del expediente.";
function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/logo.svg" alt="" />
      Pilar
    </Link>
  );
}
function Nav({
  open,
  binding,
  onlineCount,
}: {
  open: Open;
  binding?: RoomBinding;
  onlineCount?: number;
}) {
  return (
    <header className="guideNav">
      <div className="wrap">
        <Brand />
        <div className="push" />
        <button
          className={binding ? "syncBadge live" : "syncBadge"}
          onClick={() => open("Colaboración en equipo")}
        >
          <Cloud />
          <span className="hideSm">
            {binding
              ? `Sala v${binding.version}${onlineCount && onlineCount > 1 ? ` · ${onlineCount}` : ""}`
              : "Colaborar"}
          </span>
        </button>
        <i />
        <button onClick={() => open("Mis obras")}>
          <FolderOpen />
          Mis obras
        </button>
        <i />
        <button aria-label="Ayuda" onClick={() => open("Centro de ayuda")}>
          <CircleHelp />
          <span>Ayuda</span>
        </button>
      </div>
    </header>
  );
}
export function Start({ files, store }: Props) {
  const navigate = useNavigate();
  const [msg, write] = useState(""),
    [photo, setPhoto] = useState(""),
    [loading, wait] = useState(false),
    [error, fail] = useState(""),
    [details, toggle] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const data = suggestion(msg);
  const recent = files.filter((x) => !x.demo);
  async function begin(file: FileCase) {
    wait(true);
    fail("");
    try {
      await store(file);
      await navigate({ to: "/comparar" });
    } catch (e) {
      fail(reason(e));
    } finally {
      wait(false);
    }
  }
  async function create(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fields = new FormData(ev.currentTarget);
    const val = (k: string) => String(fields.get(k) ?? "").trim();
    if (!val("job") || !val("name")) {
      fail("Revisa el nombre y la reparación.");
      return;
    }
    const item = blank(
      "PIL-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      val("name"),
      val("place") || "Área común",
      val("units") ? Number(val("units")) : undefined,
    );
    item.job = val("job");
    item.damages = [
      {
        id: crypto.randomUUID(),
        title: item.job,
        place: item.place,
        note: msg.trim(),
        image: photo,
        priority: identify(msg) === 3 ? "Alta" : "Media",
        date: today(),
      },
    ];
    await begin(item);
  }
  if (details)
    return (
      <section className="narrow">
        <button
          className="back"
          onClick={() => {
            toggle(false);
            fail("");
          }}
        >
          <ArrowLeft />
          Editar descripción
        </button>
        <h1>Identifica la obra</h1>
        <p>Confirma estos datos para preparar la solicitud de presupuesto.</p>
        <form className="sheet" onSubmit={create}>
          <div className="introNote">
            {photo && <img src={photo} alt="Evidencia adjunta" />}
            <span>{msg}</span>
          </div>
          <label>
            ¿Qué trabajo se necesita?
            <input
              autoFocus
              required
              name="job"
              maxLength={120}
              defaultValue={data.title}
            />
          </label>
          <label>
            Comunidad o proyecto
            <input
              required
              name="name"
              placeholder="Ej. Sector Las Palmas"
              maxLength={120}
            />
          </label>
          <div className="fields">
            <label>
              Viviendas (opcional)
              <input
                name="units"
                type="number"
                min="1"
                max="500"
                defaultValue={data.count}
                placeholder="Ej. 20"
              />
            </label>
            <label>
              Ubicación de la falla (opcional)
              <input
                name="place"
                maxLength={120}
                placeholder="Ej. Calle 3, zona norte"
              />
            </label>
          </div>
          {identify(msg) === 3 && (
            <p className="attention">
              Solicita una inspección profesional. Podrás anexar el registro
              sísmico en el expediente.
            </p>
          )}
          <small>
            Deja las viviendas en blanco para trabajar con un presupuesto
            global. Si indicas una cantidad, podrás estimar los aportes y
            ajustar los porcentajes después.
          </small>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button type="submit" disabled={loading} className="btn green next">
            Preparar presupuestos <ArrowRight />
          </button>
        </form>
      </section>
    );
  return (
    <div className="home wrap">
      <section className="welcome">
        <div className="lead">
          <h1>
            ¿Qué obra necesita
            <br />
            <span>tu comunidad?</span>
          </h1>
          <p>
            Describe la obra o pega un mensaje de WhatsApp. Compara
            presupuestos, aclara lo que falta con cada proveedor y prepara una
            propuesta.
          </p>
          <div className="composer">
            <textarea
              aria-label="Describe el problema"
              ref={input}
              value={msg}
              maxLength={1200}
              placeholder="Ej. Necesitamos reparar el alumbrado de la calle…"
              onChange={(ev) => {
                write(ev.target.value);
                fail("");
              }}
            />
            <div className="between">
              {photo ? (
                <button className="attached" onClick={() => setPhoto("")}>
                  <img src={photo} alt="" />
                  Quitar foto <X size={15} />
                </button>
              ) : (
                <label className="upload attach">
                  <Paperclip />
                  Adjuntar foto
                  <input
                    aria-label="Adjuntar foto"
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    onChange={async (ev) => {
                      const file = ev.target.files?.[0];
                      if (!file) return;
                      wait(true);
                      try {
                        setPhoto(await compress(file));
                        fail("");
                      } catch {
                        fail("Usa una foto JPG, PNG o WebP de hasta 15 MB.");
                      } finally {
                        wait(false);
                      }
                    }}
                  />
                </label>
              )}
              <button
                disabled={loading}
                className="btn green"
                onClick={() => {
                  if (!msg.trim()) {
                    fail(
                      "Escribe qué ocurrió o prueba uno de los ejemplos de abajo.",
                    );
                    input.current?.focus();
                    return;
                  }
                  toggle(true);
                  fail("");
                  window.scrollTo(0, 0);
                }}
              >
                Continuar <ArrowRight />
              </button>
            </div>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : (
            <small className="local">
              <LockKeyhole />
              Tus datos se guardan en este navegador.
            </small>
          )}
        </div>
      </section>
      <section className="examples">
        <h2>Prueba con un ejemplo</h2>
        <p>Explora una obra con presupuestos ya cargados.</p>
        <button
          className="lightingDemo"
          disabled={loading}
          onClick={() =>
            begin(files.find((x) => x.id === "DEMO-06") ?? sample(5))
          }
        >
          <Lightbulb />
          <span>
            <b>Alumbrado de una calle</b>
            <small>
              Compara dos versiones de una oferta y prepara una solicitud de
              apoyo.
            </small>
          </span>
          <ArrowRight />
        </button>
        <div className="exampleGrid">
          {cases.slice(0, 3).map((c, i) => (
            <button
              className="exampleCard"
              key={c.title}
              disabled={loading}
              onClick={() => {
                const item = sample(i);
                void begin(files.find((x) => x.id === item.id) ?? item);
              }}
            >
              <img alt="" src={`/caso${i}.jpg`} />
              <span>
                <b>{c.title}</b>
                <small>
                  {
                    [
                      "Sin agua en 20 viviendas",
                      "Cambio de tarjeta",
                      "Impermeabilización",
                    ][i]
                  }
                </small>
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
        <Link className="resume precheckLink" to="/prechequeo">
          <FileText />
          ¿Eres proveedor? Revisa tu cotización o responde una carta de
          correcciones
          <ChevronRight />
        </Link>
      </section>
      {!!recent.length && (
        <section className="examples">
          <h2>Continúa tu obra</h2>
          {[...recent]
            .reverse()
            .slice(0, 3)
            .map((x) => (
              <button className="resume" key={x.id} onClick={() => begin(x)}>
                <Building2 />
                {x.name} · {x.job || x.id}
                <ChevronRight />
              </button>
            ))}
        </section>
      )}
    </div>
  );
}
export function Files({
  files,
  store,
  open,
}: {
  files: FileCase[];
  store: Props["store"];
  open: Open;
}) {
  const navigate = useNavigate();
  const [error, fail] = useState("");
  async function go(f: FileCase) {
    try {
      await store(f);
      await navigate({ to: f.job ? "/comparar" : "/panel" });
    } catch (e) {
      fail(reason(e));
    }
  }
  return (
    <div className="pad">
      <small>
        Guardadas en este navegador. Los ejemplos se identifican como demo.
      </small>
      {[...files].reverse().map((x) => (
        <button className="option" key={x.id} onClick={() => go(x)}>
          <FolderOpen />
          <span>
            {x.job || x.name}
            <small>
              {x.demo ? "Demo · " : ""}
              {x.job ? x.name : x.id} · {fmt(x.date)}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      <button
        className="btn green"
        onClick={() => {
          open("");
          navigate({ to: "/" });
        }}
      >
        <Plus />
        Nueva obra
      </button>
      <label className="btn upload">
        <FileUp />
        Importar copia JSON
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 50e6) throw Error("El archivo supera 50 MB.");
              const item = validate(JSON.parse(await file.text()));
              item.id = "COPIA-" + crypto.randomUUID().slice(0, 8);
              await go(item);
            } catch {
              fail(
                "No se pudo leer esta copia. Elige un JSON exportado por Pilar de hasta 50 MB.",
              );
            }
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
function Steps({ f, path }: { f: FileCase; path: string }) {
  const step = paths.indexOf(path);
  return (
    <>
      <div className="caseHead">
        <Link className="back" to="/">
          <ArrowLeft />
          Inicio
        </Link>
        <i />
        <span>{f.job || f.name}</span>
        {f.demo && <span className="mode">Ejemplo</span>}
        <div className="push" />
        <Link to="/panel" className="panelLink">
          <FolderOpen />
          Expediente completo
        </Link>
      </div>
      <div className="steps">
        {[
          "Presupuestos",
          f.allocation === "project" ? "Fondos" : "Aportes",
          "Propuesta",
        ].map((s, i) => {
          const content = (
            <>
              <span>{i + 1 < step ? <Check size={16} /> : i + 1}</span>
              {s}
            </>
          );
          return i > 0 && !f.selected ? (
            <div key={s}>{content}</div>
          ) : (
            <Link
              key={s}
              className={i + 1 === step ? "now" : i + 1 < step ? "done" : ""}
              to={paths[i + 1]}
            >
              {content}
            </Link>
          );
        })}
      </div>
    </>
  );
}
function Intro({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="guideTitle">
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}
function Offer({
  q,
  f,
  open,
  choose,
}: {
  q: Quote;
  f: FileCase;
  open: Open;
  choose: (id: string) => void;
}) {
  const { ask: questions } = inspect(f, q);
  const selected = f.selected === q.id;
  return (
    <section className={"sheet offer " + (selected ? "picked" : "")}>
      <div className="between">
        <h2>{q.name}</h2>
        <button
          className="icon"
          aria-label={"Editar " + q.name}
          onClick={() => open("Editar presupuesto", q.id)}
        >
          <Pencil />
        </button>
      </div>
      <div className="sum">
        {usd(total(q))}{" "}
        <small>USD · {q.days ? q.days + " días" : "Plazo pendiente"}</small>
      </div>
      <div className="calcLine">
        <span>Precio original</span>
        <b>{usd(total(q) - (q.extra ?? 0))}</b>
      </div>
      <div className="calcLine">
        <span>Adicionales confirmados</span>
        <b>{q.extra ? "+" + usd(q.extra) : "—"}</b>
      </div>
      {q.note && <p>{q.note}</p>}
      {q.sourceText && (
        <details>
          <summary>Ver texto de origen</summary>
          <p className="pre">{q.sourceText}</p>
        </details>
      )}
      {q.revisions?.length ? (
        <details>
          <summary>Ver cambios del precio</summary>
          {q.revisions.map((r) => (
            <p
              key={r.id ?? [r.date, r.previous, r.current, r.reason].join("-")}
            >
              {fmt(r.date)} · {usd(r.previous)} → {usd(r.current)}
              <br />
              {r.reason}
            </p>
          ))}
        </details>
      ) : (
        q.clarification && (
          <small>Respuesta registrada · {q.clarification}</small>
        )
      )}
      {!!questions.length && (
        <button
          className="ask"
          onClick={() => open("Preguntas al proveedor", q.id)}
        >
          <MessageCircle />
          {questions.length === 1
            ? "1 consulta al proveedor"
            : questions.length + " consultas al proveedor"}
          <ChevronRight />
        </button>
      )}
      <button
        className={"btn selectOffer " + (selected ? "selected" : "")}
        disabled={selected}
        onClick={() => choose(q.id)}
      >
        {selected ? (
          <>
            <Check />
            Elegido para calcular
          </>
        ) : (
          "Elegir este presupuesto"
        )}
      </button>
    </section>
  );
}
function Compare({ f, open, store }: Props) {
  const [error, fail] = useState("");
  async function select(id: string) {
    try {
      await store({ ...f, selected: id });
      fail("");
    } catch (e) {
      fail(reason(e));
    }
  }
  return (
    <>
      <Intro
        title={
          f.quotes.length
            ? "¿Qué presupuesto conviene?"
            : "Consigue tu primer presupuesto"
        }
      >
        {f.name} ·{" "}
        {f.allocation === "project"
          ? "Presupuesto global"
          : f.units.length + " viviendas"}{" "}
        · {f.place}
      </Intro>
      {f.damages[0] && (
        <details className="brief">
          <summary>Ver el problema reportado</summary>
          <p>{f.damages[0].note || f.damages[0].title}</p>
          {f.damages[0].image && (
            <img
              className="photo"
              src={f.damages[0].image}
              alt="Foto del reporte"
            />
          )}
          <button
            className="back"
            onClick={() => open("Editar daño", f.damages[0].id)}
          >
            Editar reporte
          </button>
        </details>
      )}
      {identify(f.job || "") === 3 && (
        <div className="attention">
          La seguridad del inmueble requiere inspección profesional.{" "}
          <Link to="/sismo">Adjuntar registro sísmico →</Link>
        </div>
      )}
      <ScopePanel f={f} store={store} />
      {f.quotes.length ? (
        <>
          <div className="insight">
            <Lightbulb />
            <div>
              <b>{analysis(f)}</b>
              <p>
                El precio puede cambiar si falta una partida. Revisa el alcance
                antes de decidir.
              </p>
            </div>
          </div>
          <ReviewLink f={f} />
          <AiPanel f={f} store={store} />
          <div className="offerGrid">
            {f.quotes.map((q) => (
              <Offer key={q.id} {...{ q, f, open }} choose={select} />
            ))}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="guideActions">
            <button className="btn" onClick={() => open("Nuevo presupuesto")}>
              <Plus />
              Añadir presupuesto
            </button>
            <button
              className="back"
              onClick={() => open("Solicitar presupuesto")}
            >
              Pedir otra oferta
            </button>
            <Link className="btn green next" to="/repartir">
              {f.allocation === "project"
                ? "Planificar fondos"
                : "Calcular aportes"}{" "}
              <ArrowRight />
            </Link>
          </div>
        </>
      ) : (
        <div className="sheet firstOffer">
          <h2>¿Ya tienes una cotización?</h2>
          <p>
            Pega el mensaje del proveedor, sube un PDF con texto o indica los
            montos.
          </p>
          <button
            className="btn green"
            onClick={() => open("Nuevo presupuesto")}
          >
            <Plus />
            Añadir presupuesto
          </button>
          <hr />
          <h2>¿Todavía no tienes precios?</h2>
          <p>
            Preparamos esta solicitud para enviarla a varios proveedores y
            comparar sus respuestas.
          </p>
          <p className="pre paper">{requestQuote(f)}</p>
          <Message value={requestQuote(f)} />
        </div>
      )}
    </>
  );
}
export function Allocations({
  f,
  save,
  close,
}: {
  f: FileCase;
  save: Props["store"];
  close: () => void;
}) {
  const [rows, set] = useState(() =>
    f.units.map((u) => ({
      key: u.name,
      name: u.name,
      pct: String(u.bp / 100),
    })),
  );
  const [error, fail] = useState("");
  const sum =
    rows.reduce(
      (a, r) => a + Math.round(Number(r.pct.replace(",", ".")) * 100),
      0,
    ) / 100;
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (rows.some((u) => /[;\n]/.test(u.name + u.pct)))
        throw Error("Revisa los nombres y porcentajes.");
      const units = parseUnits(
        rows.map((r) => r.name + ";" + r.pct).join("\n"),
      );
      await save({ ...f, units, allocation: "document" });
    } catch (e) {
      fail(reason(e));
    }
  }
  return (
    <form onSubmit={submit}>
      <p>
        Copia los porcentajes acordados para la obra. La suma debe ser 100 %.
      </p>
      <details>
        <summary>Pegar una lista desde Excel</summary>
        <textarea
          aria-label="Lista de alícuotas"
          placeholder={"1A;40\n1B;60"}
          onChange={(ev) => {
            const t = ev.target.value.trim();
            if (t)
              set(
                t
                  .split("\n")
                  .slice(0, 501)
                  .map((x) => {
                    const [name, pct] = x.split(/[;\t]/);
                    return {
                      key: crypto.randomUUID(),
                      name,
                      pct: pct?.replace("%", "") ?? "",
                    };
                  }),
              );
          }}
        />
      </details>
      <div className="unitEditor">
        {rows.map((r, i) => (
          <div key={r.key}>
            {(["name", "pct"] as const).map((k) => (
              <label key={k}>
                {k === "name" ? "Vivienda" : "Porcentaje (%)"}
                <input
                  required
                  aria-label={
                    (k === "name" ? "Vivienda " : "Porcentaje ") + (i + 1)
                  }
                  value={r[k]}
                  onChange={(e) =>
                    set(
                      rows.map((u, j) =>
                        j === i ? { ...r, [k]: e.target.value } : u,
                      ),
                    )
                  }
                />
              </label>
            ))}
            <button
              className="icon"
              type="button"
              aria-label={"Quitar fila " + (i + 1)}
              onClick={() => set(rows.filter((_, j) => j !== i))}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <div className="between">
        <button
          className="back"
          type="button"
          onClick={() =>
            set([...rows, { key: crypto.randomUUID(), name: "", pct: "" }])
          }
        >
          + Agregar vivienda
        </button>
        <b>Total {Number.isFinite(sum) ? sum.toFixed(2) : "—"} %</b>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
        <button type="submit" className="btn green">
          Guardar alícuotas
        </button>
      </footer>
    </form>
  );
}
function Split({ f, open, store }: Props) {
  const { quote, cost, rows } = breakdown(f);
  const [unit, pick] = useState(""),
    [rate, set] = useState(String(f.rate ?? "")),
    [rateMeta, setRateMeta] = useState(
      f.rateSource ? `${f.rateSource}${f.rateDate ? ` (${f.rateDate})` : ""}` : "",
    ),
    [loadingRate, setLoadingRate] = useState(false),
    [error, fail] = useState("");
  const u = rows.find((x) => x.name === unit) ?? rows[0];
  const navigate = useNavigate();
  const fx = Number(rate.replace(",", "."));
  async function loadBcv() {
    setLoadingRate(true);
    fail("");
    try {
      const r = await apiFetchBcvRate(true);
      set(String(r.rate));
      setRateMeta(`${r.source} (${r.date})`);
      await store({ ...f, rate: r.rate, rateSource: r.source, rateDate: r.date });
    } catch (e) {
      fail(e instanceof Error ? e.message : "No se pudo consultar la tasa BCV.");
    } finally {
      setLoadingRate(false);
    }
  }
  async function next() {
    if (rate && (!(fx > 0) || fx > 1e7)) {
      fail("Revisa la tasa ingresada.");
      return;
    }
    try {
      await store({
        ...f,
        rate: fx || undefined,
        ...(fx && fx === f.rate
          ? { rateSource: f.rateSource, rateDate: f.rateDate }
          : { rateSource: fx ? "Manual" : undefined, rateDate: undefined }),
      });
      await navigate({ to: "/propuesta" });
    } catch (e) {
      fail(reason(e));
    }
  }
  if (!quote) return null;
  const installments = schedule(quote.materials, f.plan);
  return (
    <>
      <Intro
        title={
          f.allocation === "project"
            ? "¿Qué fondos necesita la obra?"
            : "¿Cuánto aporta cada vivienda?"
        }
      >
        {quote.name} · {usd(cost)} en total{" "}
        {f.allocation !== "project" && "para " + rows.length + " viviendas"}.
      </Intro>
      <div className="splitGrid">
        <section className="sheet">
          {f.allocation === "project" ? (
            <>
              <h2>Presupuesto global</h2>
              <p>
                Sin reparto individual. Puedes registrar el dinero recibido en
                el fondo de la obra y consultar cuánto falta.
              </p>
              <button className="back" onClick={() => open("Editar alícuotas")}>
                Distribuir por porcentajes
              </button>
            </>
          ) : (
            <>
              <h2>Reparto del costo</h2>
              <p>
                {f.allocation === "equal"
                  ? "Estimación en partes iguales. Antes de cobrar, confirma los porcentajes de propiedad de cada vivienda."
                  : "Cada vivienda aporta según su alícuota, el porcentaje que le corresponde del total."}
              </p>
              <button className="back" onClick={() => open("Editar alícuotas")}>
                <Pencil />
                {f.allocation === "equal"
                  ? "Usar los porcentajes de la comunidad"
                  : "Editar porcentajes"}
              </button>
              <label>
                Vivienda
                <select value={u.name} onChange={(e) => pick(e.target.value)}>
                  {rows.map((r) => (
                    <option key={r.name}>{r.name}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="unitTotal">
            <small>
              {f.allocation === "project" ? (
                "Total de la obra"
              ) : (
                <>
                  {usd(cost)}{" "}
                  {f.allocation === "equal"
                    ? "÷ " + rows.length + " viviendas"
                    : "× " + u.bp / 100 + " %"}
                </>
              )}
            </small>
            <strong>
              {usd(u.amount)} <span>USD</span>
            </strong>
            {fx > 0 && Number.isFinite(fx) && (
              <p>
                ≈ Bs.{" "}
                {((u.amount * fx) / 100).toLocaleString("es-VE", {
                  maximumFractionDigits: 2,
                })}
              </p>
            )}{" "}
            {!!u.paid && (
              <small>
                Abonado {usd(u.paid)} · Pendiente {usd(u.amount - u.paid)}
              </small>
            )}
          </div>
          <label>
            Tasa de referencia en Bs. por USD (opcional)
            <input
              inputMode="decimal"
              placeholder="Ingresa la tasa acordada"
              value={rate}
              onChange={(e) => {
                set(e.target.value);
                setRateMeta("");
              }}
            />
          </label>
          <div className="between">
            <button
              type="button"
              className="back"
              disabled={loadingRate}
              onClick={loadBcv}
            >
              <RefreshCw size={14} />
              {loadingRate ? "Consultando BCV…" : "Consultar tasa BCV en vivo"}
            </button>
            {rateMeta && <small>{rateMeta}</small>}
          </div>
          <Link className="back" to="/alicuotas">
            {f.allocation === "project"
              ? "Ver fondo de obra"
              : "Ver todas las viviendas"}{" "}
            <ArrowRight />
          </Link>
        </section>
        <section className="sheet">
          <h2>¿Y si compran a cuotas?</h2>
          <p>
            Simula financiar solo los materiales. Los demás gastos se suman al
            primer pago de la obra.
          </p>
          {quote.materials ? (
            <>
              <div className="calcLine">
                Materiales<b>{usd(quote.materials)}</b>
              </div>
              <div className="calcLine">
                Otros gastos<b>{usd(cost - quote.materials)}</b>
              </div>
              <div className="unitTotal">
                <small>Pago inicial de la obra</small>
                <strong>{usd(cost - quote.materials + installments[0])}</strong>
                <p>
                  Luego {f.plan.count} cuotas cada {f.plan.interval} días.
                </p>
              </div>
              <details>
                <summary>Ver calendario de cuotas</summary>
                {installments.slice(1).map((v, i) => (
                  <div key={i * f.plan.interval} className="calcLine">
                    Día {(i + 1) * f.plan.interval}
                    <b>{usd(v)}</b>
                  </div>
                ))}
              </details>
              <button className="back" onClick={() => open("Configurar plan")}>
                <Pencil />
                {f.plan.provider} · Ajustar plan
              </button>
              <small>
                Simulación sin intereses ni comisiones. El titular debe
                confirmar condiciones y disponibilidad con el comercio.
              </small>
              <a
                className="back"
                href="https://www.cashea.app/tiendas"
                target="_blank"
                rel="noreferrer"
              >
                Buscar comercios en Cashea <ExternalLink />
              </a>
            </>
          ) : (
            <p className="attention">
              Pide al proveedor que separe el costo de los materiales antes de
              simular cuotas.
            </p>
          )}
        </section>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="guideActions">
        <Link className="back" to="/comparar">
          <ArrowLeft />
          Presupuestos
        </Link>
        <button className="btn green next" onClick={next}>
          Preparar propuesta <ArrowRight />
        </button>
      </div>
    </>
  );
}
function Final({ f, open, exportPdf, busy, binding, store }: Props) {
  const { cost } = breakdown(f);
  const [text, set] = useState(() => draft(f));
  const [pitch, setPitch] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");
  const url = `${location.origin}/vecino#${cost}/${f.units.length}/${f.rate ?? 0}/${f.demo ? 1 : 0}`;
  const [link, include] = useState(f.allocation !== "project");
  async function draftWithAi() {
    setAiBusy(true);
    setAiErr("");
    try {
      const res = await aiDraftProposal(f);
      set(res.draft.communityMessage);
      setPitch(res.draft.fundingPitch);
    } catch (e) {
      setAiErr(
        e instanceof Error ? e.message : "No se pudo redactar con IA.",
      );
    } finally {
      setAiBusy(false);
    }
  }
  return (
    <>
      <Intro title="Tu propuesta para la comunidad">
        Revisa el borrador. Solo se comparte lo que decidas enviar.
      </Intro>
      <ReviewLink f={f} />
      <div className="splitGrid">
        <section className="sheet">
          <div className="between">
            <h2>Mensaje para los vecinos</h2>
            <button
              type="button"
              className="btn"
              disabled={aiBusy}
              onClick={draftWithAi}
            >
              <Sparkles size={15} />
              {aiBusy ? "Redactando…" : "Redactar con IA"}
            </button>
          </div>
          {aiErr && (
            <p role="alert" className="error">
              {aiErr}
            </p>
          )}
          <textarea
            aria-label="Mensaje para los vecinos"
            rows={12}
            value={text}
            onChange={(e) => set(e.target.value)}
          />
          {pitch && (
            <details open>
              <summary>Nota ejecutiva para solicitud de financiamiento (IA)</summary>
              <p className="pre paper">{pitch}</p>
            </details>
          )}
          {f.allocation !== "project" && (
            <>
              <label className="checkLine">
                <input
                  type="checkbox"
                  checked={link}
                  onChange={(e) => include(e.target.checked)}
                />
                Incluir calculadora para cada vecino
              </label>
              <small>
                El enlace lleva el monto, la tasa opcional y el número de
                viviendas. No contiene fotos, nombres ni abonos. Es una copia
                estática.
              </small>
            </>
          )}
          {link && (
            <a className="back" target="_blank" rel="noreferrer" href={url}>
              <Calculator />
              Probar enlace de vecino <ExternalLink />
            </a>
          )}
          <Message
            value={
              text + (link ? "\n\nCalcula tu aporte estimado aquí: " + url : "")
            }
          />
        </section>
        <section className="sheet">
          <FundingCard f={f} />
          <hr />
          <PublicCampaignCard
            f={f}
            binding={binding}
            store={store}
            open={open}
          />
          <hr />
          <h2>Expediente interno</h2>
          <p>
            Guarda la comparación, los reportes y el desglose financiero. El PDF
            incluye abonos y referencias privadas.
          </p>
          <button className="btn green" disabled={busy} onClick={exportPdf}>
            <Download />
            {busy ? "Generando…" : "Descargar expediente PDF"}
          </button>
          <button className="back" onClick={() => open("Exportar expediente")}>
            Guardar copia de respaldo
          </button>
          <hr />
          <h2>Después del acuerdo</h2>
          <p>
            Registra lo acordado y lleva el control de los pagos recibidos por
            fuera de Pilar.
          </p>
          <Link className="back" to="/acuerdos">
            <ListChecks />
            Guardar acuerdos
          </Link>
          <Link className="back" to="/recaudacion">
            <FileText />
            Registrar abonos
          </Link>
          <Link className="back" to="/panel">
            <FolderOpen />
            Ver expediente completo
          </Link>
        </section>
      </div>
      <Link className="back bottomBack" to="/repartir">
        <ArrowLeft />
        Revisar fondos
      </Link>
    </>
  );
}
function readLink() {
  const [cost, count, rate, demo] = location.hash
    .slice(1)
    .split("/")
    .map(Number);

  if (
    !Number.isSafeInteger(cost) ||
    cost < 1 ||
    cost > 4e10 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 500 ||
    !(rate >= 0 && rate <= 1e7) ||
    ![0, 1].includes(demo)
  )
    return null;
  return { cost, count, rate, demo };
}
function Neighbor() {
  const values = readLink();
  const [pct, change] = useState("");
  const v = Number(pct.replace(",", "."));
  if (!values)
    return (
      <p className="error">
        El enlace está incompleto. Solicita otro al equipo responsable.
      </p>
    );
  const { cost, count, rate, demo } = values;
  const contribution = Math.round(pct ? (cost * v) / 100 : cost / count);
  return (
    <div className="narrow">
      <Brand />
      <Intro title="Calcula tu aporte">
        {demo ? "Ejemplo ficticio · " : ""}Presupuesto de {usd(cost)} para{" "}
        {count} viviendas.
      </Intro>
      <section className="sheet">
        <label>
          Tu alícuota (%)
          <input
            inputMode="decimal"
            value={pct}
            placeholder="Ej. 4,25"
            onChange={(e) => change(e.target.value)}
          />
        </label>
        {pct && (!(v > 0) || v > 100) ? (
          <p role="alert">Indica un porcentaje mayor que 0 y hasta 100.</p>
        ) : (
          <div className="unitTotal">
            <small>
              {pct ? "Según tu porcentaje" : "Estimación en partes iguales"}
            </small>
            <strong>{usd(contribution)} USD</strong>
            {rate > 0 && (
              <p>
                ≈ Bs. {((contribution * rate) / 100).toLocaleString("es-VE")} ·
                Tasa {rate} Bs./USD
              </p>
            )}
          </div>
        )}
        <p>
          Usa el porcentaje que figura en el acuerdo de tu comunidad. No se
          descuentan abonos. Puede haber diferencias de un centavo por redondeo.
        </p>
        <small>
          Los valores vienen del enlace y pueden modificarse. Confirma el monto
          vigente con tu comunidad antes de pagar. Pilar no cobra dinero.
        </small>
      </section>
    </div>
  );
}
export function Guide(props: Props) {
  const { path, f, open, binding, onlineCount } = props;
  if (path === "/responder")
    return (
      <div className="guide">
        <Provider />
      </div>
    );
  if (path === "/vecino")
    return (
      <div className="guide">
        <Neighbor />
      </div>
    );
  return (
    <div className="guide">
      <Nav open={open} binding={binding} onlineCount={onlineCount} />
      {path === "/" ? (
        <Start {...props} />
      ) : path === "/prechequeo" ? (
        <div className="journey wrap">
          <PrecheckPage />
        </div>
      ) : path === "/obra" ? (
        <div className="journey wrap">
          <CampaignPage f={f} />
        </div>
      ) : (
        <div className="journey wrap">
          <Steps path={path === "/revision" ? "/comparar" : path} f={f} />
          {path === "/revision" && f.selected ? (
            <ReviewPage key={f.id} {...props} room={binding?.room} />
          ) : path === "/comparar" || !f.selected ? (
            <Compare {...props} />
          ) : path === "/repartir" ? (
            <Split {...props} />
          ) : (
            <Final {...props} />
          )}
        </div>
      )}
    </div>
  );
}
