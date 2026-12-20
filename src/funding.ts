import { breakdown, usd, type FileCase } from "./model.ts";
import { inspect } from "./inspection.ts";
const count = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);
export function funding(f: FileCase) {
  const { cost, quote: q, paid } = breakdown(f);
  if (!q) throw Error("Selecciona una cotización para preparar la ficha.");
  const r = inspect(f, q);
  const checks = [
    {
      label: "Reporte del problema",
      ready: f.damages.length > 0,
      to: "/danos",
    },
    {
      label: "Evidencia fotográfica",
      ready: f.damages.some((d) => !!d.image),
      to: "/danos",
    },
    {
      label: "Dos o más cotizaciones para comparar",
      ready: f.quotes.length >= 2,
      to: "/comparar",
    },
    {
      label: "Alcance sin observaciones abiertas",
      ready: !r.pending.length,
      to: "/revision",
    },
    { label: "Acuerdo registrado", ready: f.notes.length > 0, to: "/acuerdos" },
  ];
  const internal = r.pending.filter((x) => x.custom).length;
  const pending = r.pending.filter((x) => !x.custom).map((x) => x.title);
  if (internal)
    pending.push(count(internal, "requisito interno", "requisitos internos"));
  return {
    checks,
    resumen: [
      {
        title: "Destino de los fondos",
        body: `${f.job || r.category}. ${f.allocation === "project" ? "Presupuesto global sin reparto individual." : count(f.units.length, "vivienda registrada.", "viviendas registradas.")} ${q.days ? "Plazo indicado de " + count(q.days, "día.", "días.") : "Plazo por confirmar."}`,
      },
      {
        title: "Financiamiento por cubrir",
        body: `Presupuesto de referencia de ${usd(cost)} USD. Aportes registrados de ${usd(paid)} USD.\nSaldo pendiente de ${usd(cost - paid)} USD.${f.rate ? " Equivalente aproximado de " + (((cost - paid) * f.rate) / 100).toLocaleString("es-VE", { maximumFractionDigits: 2 }) + " Bs. a la tasa manual de " + f.rate + " Bs./USD." : ""}`,
      },
      {
        title: "Distribución del presupuesto",
        body: `Materiales ${usd(q.materials)}   /   Mano de obra ${usd(q.labor)}   /   Adicionales ${usd(q.extra || 0)}   /   Sin desglose ${usd(q.unspecified || 0)}`,
      },
      {
        title: "Respaldo del expediente",
        body: `${count(f.damages.length, "reporte", "reportes")}   /   ${count(f.damages.filter((d) => d.image).length, "foto", "fotos")}   /   ${count(f.quotes.length, "cotización", "cotizaciones")}   /   ${count(f.notes.length, "acuerdo registrado", "acuerdos registrados")}.\n${checks
          .filter((x) => !x.ready)
          .map((x) => "Por completar · " + x.label)
          .join("\n")}`,
      },
      {
        title: "Revisión de la oferta de referencia",
        body: `Ronda ${r.round} · ${count(r.pending.length, "asunto abierto", "asuntos abiertos")}. ${r.next}\n${pending.join(" · ")}`,
      },
      {
        title: "Alcance de esta ficha",
        body: "Borrador para solicitar apoyo. Los importes y respaldos son declarados por el equipo. La lista es orientativa. No acredita solvencia, seguridad de la obra, desembolso ni aprobación de crédito.",
      },
    ],
  };
}
