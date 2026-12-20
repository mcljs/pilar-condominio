import { sample } from "./review.ts";
import { useState, type FormEvent, type ComponentProps } from "react";
import { ZodError } from "zod";
import {
  blank,
  example,
  breakdown,
  readTrace,
  today,
  usd,
  type FileCase,
  type Damage,
} from "./model.ts";

export async function compress(file: File) {
  if (
    file.size > 15e6 ||
    !["image/jpeg", "image/webp", "image/png"].includes(file.type)
  )
    throw Error("Selecciona un JPG, PNG o WebP de hasta 15 MB.");
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/jpeg", 0.83);
}
function Field({
  label,
  ...rest
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label>
      {label}
      <input required maxLength={120} {...rest} />
    </label>
  );
}
type Props = {
  f: FileCase;
  modal: { name: string; id: string };
  next: number;
  save: (f: FileCase, add?: boolean) => Promise<void>;
  close: () => void;
};
export function Forms({ f, modal: { name, id }, next, save, close }: Props) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const { rows } = breakdown(f),
    d = f.damages.find((x) => x.id === id),
    e = f.event;
  const fresh = name === "Nuevo expediente",
    payable = rows.filter((u) => u.amount > u.paid);
  const [trace, updateTrace] = useState(() => e?.trace.join(", ") ?? "");
  const blocked = name === "Registrar abono" && !payable.length;
  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = new FormData(ev.currentTarget);
      const val = (k: string) => String(data.get(k) ?? "").trim();
      const n = (k: string) => Number(val(k));
      const cents = (k: string) => Math.round(n(k) * 100);
      const title = val("title"),
        place = val("place"),
        note = val("note"),
        date = val("date"),
        source = val("source");
      const key = id || crypto.randomUUID();
      let result = { ...f };
      switch (name) {
        case "Nuevo expediente":
          result = blank(
            "EXP-" + today().slice(0, 4) + "-" + String(next).padStart(3, "0"),
            title,
            place,
            val("count") ? n("count") : undefined,
          );
          break;
        case "Editar expediente":
          result = {
            ...f,
            name: title,
            place,
            state: val("state") as FileCase["state"],
          };
          break;
        case "Registrar daño":
        case "Editar daño": {
          const file = data.get("photo") as File;
          const image = file?.size ? await compress(file) : (d?.image ?? "");
          const item = {
            id: key,
            title,
            place,
            note,
            date,
            image,
            priority: val("priority") as Damage["priority"],
          };
          result.damages = d
            ? f.damages.map((x) => (x.id === id ? item : x))
            : [item, ...f.damages];
          result.damages.sort((a, b) => b.date.localeCompare(a.date));
          break;
        }
        case "Registro sísmico":
          result.event = {
            time: val("time"),
            source,
            station: val("station"),
            magnitude: n("magnitude"),
            place,
            depth: n("depth"),
            trace: readTrace(trace),
          };
          break;
        case "Nuevo acuerdo":
          result.notes = [
            { id: key, title, body: note, date, source },
            ...f.notes,
          ];
          break;
        case "Registrar abono": {
          const unit = val("unit"),
            ref = val("ref");
          if (f.payments.some((p) => p.ref === ref && p.unit === unit))
            throw Error("Esa unidad ya tiene un abono con esta referencia.");
          result.payments = [
            { unit, ref, cents: cents("amount"), date },
            ...f.payments,
          ];
          break;
        }
        case "Configurar plan":
          result.plan = {
            provider: val("provider"),
            count: n("count"),
            initial: n("initial"),
            interval: n("interval"),
          };
          break;
        case "Anular abono":
          result.payments = f.payments.filter((_, i) => i !== Number(id));
          break;
        case "Restablecer demo":
          result = /^DEMO-0[1236]$/.test(f.id)
            ? sample(Number(f.id.slice(-1)) - 1)
            : example();
          break;
        default:
          throw Error("Acción no disponible.");
      }
      await save(result, fresh);
    } catch (err) {
      setError(
        err instanceof ZodError
          ? "Verifica los campos obligatorios, los montos y las fechas."
          : err instanceof Error
            ? err.message
            : "Revisa los datos.",
      );
      setBusy(false);
    }
  }
  const day = (
    <Field
      label="Fecha"
      type="date"
      name="date"
      max={today()}
      defaultValue={d?.date ?? today()}
    />
  );
  const number = (
    label: string,
    name: string,
    value?: number,
    min = 0,
    max = 1e8,
    step = 0.01,
  ) => (
    <Field
      label={label}
      type="number"
      name={name}
      min={min}
      max={max}
      step={step}
      required={!fresh || name !== "count"}
      defaultValue={value}
    />
  );
  return (
    <form onSubmit={submit}>
      {(fresh || name === "Editar expediente") && (
        <>
          <Field
            label="Comunidad o proyecto"
            name="title"
            defaultValue={fresh ? "" : f.name}
          />
          <Field
            label="Ubicación"
            name="place"
            defaultValue={fresh ? "" : f.place}
          />
          {fresh ? (
            <>
              {number("Viviendas", "count", undefined, 1, 500, 1)}
              <small>
                Deja la cantidad en blanco si no necesitas repartir el costo. Si
                hay viviendas, ajusta sus porcentajes antes de recaudar.
              </small>
            </>
          ) : (
            <label>
              Estado
              <select name="state" defaultValue={f.state}>
                {[
                  "En evaluación",
                  "Aprobado",
                  "En reparación",
                  "Finalizado",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      {name.endsWith("daño") && (
        <>
          <Field
            label="Daño observado"
            name="title"
            placeholder="Ej. Grieta en pared"
            defaultValue={d?.title}
          />
          <Field
            label="Ubicación"
            name="place"
            placeholder="Piso, área o apartamento"
            defaultValue={d?.place}
          />
          <div className="fields">
            <label>
              Prioridad
              <select name="priority" defaultValue={d?.priority ?? "Media"}>
                <option>Alta</option>
                <option>Media</option>
                <option>Baja</option>
              </select>
            </label>
            {day}
          </div>
          <label>
            Observaciones
            <textarea maxLength={1200} name="note" defaultValue={d?.note} />
          </label>
          <Field
            label={d?.image ? "Reemplazar foto" : "Adjuntar foto (opcional)"}
            type="file"
            name="photo"
            required={false}
            accept="image/jpeg,image/png,image/webp"
          />
          <small>
            La prioridad la asigna el equipo responsable. Este reporte no
            sustituye una inspección técnica.
          </small>
        </>
      )}
      {name === "Registro sísmico" && (
        <>
          <Field
            label="Fecha y hora de Venezuela"
            type="datetime-local"
            name="time"
            defaultValue={e?.time}
          />
          <Field
            label="Epicentro reportado"
            name="place"
            defaultValue={e?.place}
          />
          <div className="fields">
            {number("Magnitud (Mw)", "magnitude", e?.magnitude, 0, 10)}
            {number("Profundidad (km)", "depth", e?.depth, 0, 1000)}
          </div>
          <Field
            label="Fuente del registro"
            name="source"
            defaultValue={e?.source}
          />
          <Field label="Estación" name="station" defaultValue={e?.station} />
          <label>
            Amplitudes relativas (opcional)
            <textarea
              value={trace}
              onChange={(ev) => updateTrace(ev.target.value)}
              placeholder="0.02, -0.15, 0.31, 0.06"
            />
          </label>
          <small>
            Hasta 5000 muestras a intervalos iguales. Usa punto decimal y una
            columna sin cabecera o valores separados por coma.
          </small>
          <Field
            label="Cargar serie CSV o TXT"
            type="file"
            accept=".csv,.txt"
            required={false}
            onChange={async (ev) => {
              const file = ev.target.files?.[0];
              if (file) {
                if (file.size > 250000) {
                  setError("El archivo supera 250 kB.");
                  ev.target.value = "";
                  return;
                }
                updateTrace(await file.text());
                setError("");
              }
            }}
          />
        </>
      )}
      {name === "Nuevo acuerdo" && (
        <>
          <Field label="Asunto" name="title" />
          <label>
            Origen
            <select name="source">
              <option>WhatsApp</option>
              <option>Asamblea</option>
              <option>Comunidad</option>
              <option>Junta</option>
            </select>
          </label>
          {day}
          <label>
            Acuerdo o extracto autorizado
            <textarea
              required
              maxLength={3000}
              rows={5}
              name="note"
              placeholder="Pega el texto acordado, sin teléfonos ni datos privados."
            />
          </label>
        </>
      )}
      {name === "Registrar abono" &&
        (blocked ? (
          <p>
            {f.selected
              ? "Todos los aportes están cubiertos."
              : "Registra un presupuesto antes de anotar abonos."}
          </p>
        ) : (
          <>
            <label>
              {f.allocation === "project" ? "Fondo" : "Vivienda"}
              <select name="unit">
                {payable.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name} · Pendiente {usd(u.amount - u.paid)}
                  </option>
                ))}
              </select>
            </label>
            {number("Monto recibido (USD)", "amount", undefined, 0.01)}
            <Field label="Referencia o recibo" name="ref" />
            {day}
            <small>Registro manual de un pago recibido fuera de Pilar.</small>
          </>
        ))}
      {name === "Configurar plan" && (
        <>
          <Field
            label="Proveedor o escenario"
            name="provider"
            list="providers"
            defaultValue={f.plan.provider}
          />
          <datalist id="providers">
            <option value="Cashea (simulación)" />
            <option value="Plan propio" />
          </datalist>
          {number("Inicial (%)", "initial", f.plan.initial, 0, 100, 1)}
          {number("Número de cuotas", "count", f.plan.count, 1, 48, 1)}
          {number("Días entre cuotas", "interval", f.plan.interval, 1, 365, 1)}
          <small>
            Simulación sobre materiales con condiciones ingresadas por el equipo
            responsable. No constituye una oferta comercial.
          </small>
        </>
      )}
      {name === "Anular abono" && (
        <p>
          Se eliminará el abono de {usd(f.payments[+id].cents)} de la unidad{" "}
          {f.payments[+id].unit}. Esta acción no se puede deshacer.
        </p>
      )}
      {name === "Restablecer demo" && (
        <p>
          Se perderán los cambios del ejemplo ficticio. Los demás expedientes se
          conservarán.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
        {!blocked && (
          <button type="submit" className="btn green" disabled={busy}>
            {busy
              ? "Guardando…"
              : fresh
                ? "Crear expediente"
                : name.startsWith("Anular") || name.startsWith("Restablecer")
                  ? "Confirmar"
                  : "Guardar"}
          </button>
        )}
      </footer>
    </form>
  );
}
