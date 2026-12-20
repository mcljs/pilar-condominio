import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ArrowRight, Download } from "lucide-react";
import { funding } from "./funding.ts";
import { breakdown, usd, type FileCase } from "./model.ts";
export function FundingCard({ f }: { f: FileCase }) {
  const { checks } = funding(f),
    { cost, paid } = breakdown(f);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  async function download() {
    wait(true);
    fail(false);
    try {
      const { report } = await import("./report.ts");
      const url = URL.createObjectURL(await report(f, undefined, true));
      const a = document.createElement("a");
      a.href = url;
      a.download = "Pilar-ficha-de-obra.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h2>Ficha para solicitar apoyo</h2>
      <p>
        Faltan <b>{usd(cost - paid)} USD</b> para cubrir la obra. Revisa los
        respaldos antes de presentar la solicitud.
      </p>
      <details>
        <summary>
          Revisar respaldos · {checks.filter((c) => c.ready).length} de{" "}
          {checks.length}
        </summary>
        {checks.map((c) => (
          <Link className="calcLine" to={c.to} key={c.to}>
            {c.label}
            {c.ready ? <Check size={16} /> : <ArrowRight size={16} />}
          </Link>
        ))}
        <small>Lista orientativa. Cada entidad define sus requisitos.</small>
      </details>
      <button className="btn green" onClick={download} disabled={busy}>
        <Download />
        {busy ? "Preparando…" : "Descargar ficha PDF"}
      </button>
      {error && (
        <p role="alert">No se pudo generar la ficha. Vuelve a intentarlo.</p>
      )}
      <small>
        Incluye nombre de la comunidad, obra, ubicación, montos globales y
        pendientes. Omite fotos, datos por vivienda y recibos.
      </small>
    </>
  );
}
