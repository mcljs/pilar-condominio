import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileUp, Plus, Trash2 } from "lucide-react";
import { addRequirements, linesFrom } from "./scope.ts";
import { inspect } from "./inspection.ts";
import { readBudget } from "./quote.tsx";
import { total, usd, type FileCase } from "./model.ts";
type Props = { f: FileCase; store: (value: FileCase) => Promise<void> };
function Custom({ f, store }: Props) {
  const [source, setSource] = useState("");
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const checked = new Set(selected);
  const lines = linesFrom(text, source || "Acuerdo");
  async function apply(id?: string) {
    fail("");
    wait(true);
    try {
      if (id) {
        if (
          !window.confirm(
            "¿Retirar este requisito de la revisión de todas las ofertas?",
          )
        )
          return;
        await store({
          ...f,
          requirements: f.requirements?.filter((x) => x.id !== id),
        });
      } else {
        const picked = lines.filter((x) => checked.has(x.source));
        await store(addRequirements(f, picked));
        setText("");
        setSource("");
        setSelected([]);
      }
    } catch (e) {
      fail(
        e instanceof Error && e.name !== "ZodError"
          ? e.message
          : "Selecciona entre 1 y 12 líneas de hasta 320 caracteres.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="criteria">
      {f.requirements?.map((x) => (
        <div className="between" key={x.id}>
          <span>
            {x.text}
            <small>{x.source}</small>
          </span>
          <button
            className="icon"
            disabled={busy}
            aria-label={"Retirar " + x.text}
            onClick={() => apply(x.id)}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <p>
        Pilar busca palabras en común con cada oferta. Tú decides si la oferta
        cumple. Estos requisitos son internos y no se envían al proveedor.
      </p>
      <label>
        Acuerdo o pliego
        <textarea
          rows={3}
          value={text}
          maxLength={24000}
          placeholder="Una condición por línea. Ej. Entregar 8 luminarias de 50 W."
          onChange={(e) => {
            setText(e.target.value);
            setSelected([]);
            setSource("");
          }}
        />
      </label>
      <label className="btn upload">
        <FileUp />
        Leer pliego PDF
        <input
          disabled={busy}
          aria-label="Leer pliego PDF"
          type="file"
          accept=".pdf"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            wait(true);
            fail("");
            try {
              setText(await readBudget(file));
              setSource(file.name);
              setSelected([]);
            } catch {
              fail(
                "Usa un PDF con texto de hasta 20 páginas y 10 MB o pega las condiciones.",
              );
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {!!lines.length && (
        <>
          <b>Selecciona las condiciones que quieras revisar</b>
          <div className="criteriaLines">
            {lines.map((x) => (
              <label key={x.source} className="checkLine">
                <input
                  type="checkbox"
                  disabled={x.text.length > 320}
                  checked={checked.has(x.source)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, x.source]
                        : selected.filter((s) => s !== x.source),
                    )
                  }
                />
                <span>
                  {x.text}
                  <small>
                    {x.source}
                    {x.text.length > 320
                      ? " · Divide la línea en partes de hasta 320 caracteres"
                      : ""}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <button
            className="btn green"
            disabled={!selected.length || busy}
            onClick={() => apply()}
          >
            <Plus />
            Añadir a la revisión ({selected.length})
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
export function ScopePanel({ f, store }: Props) {
  const matrix = f.quotes.map((q) => inspect(f, q));
  return (
    <>
      <details className="brief">
        <summary>
          Requisitos de la obra{" "}
          {f.requirements?.length
            ? "(" + f.requirements.length + ")"
            : "· Añadir pliego o acuerdo"}
        </summary>
        <Custom f={f} store={store} />
      </details>
      {matrix.length > 1 && (
        <details className="brief scopeTable">
          <summary>
            Comparar partida por partida · {matrix.length} ofertas
          </summary>
          <p>
            Abre el nombre del proveedor para revisar su oferta. Una mención en
            el texto puede necesitar confirmación.
          </p>
          <div className="overflow">
            <table>
              <thead>
                <tr>
                  <th>Alcance</th>
                  {f.quotes.map((q, i) => (
                    <th key={q.id}>
                      <Link to="/revision" hash={"oferta-" + (i + 1)}>
                        {q.name} ↗
                      </Link>
                      <small>
                        {usd(total(q))} · {matrix[i].pending.length} pendientes
                      </small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix[0].items.map((point, i) => (
                  <tr key={point.id}>
                    <th>{point.title}</th>
                    {matrix.map((r, j) => {
                      const x = r.items[i];
                      return (
                        <td key={f.quotes[j].id}>
                          <b className={x.open ? "attentionText" : ""}>
                            {x.status === "Pendiente" ? x.finding : x.status}
                          </b>
                          {x.evidence && (
                            <small>
                              {x.evidence.text} · {x.evidence.ref}
                            </small>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
