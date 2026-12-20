import { z } from "zod";

const VIPPO_SANDBOX_BASE = "https://omi.vippo.mobi/v1/cobromovil/";
const VIPPO_SPEC_URL = "https://developers.vippo.mobi/openapi/vippo.yaml";
const BCV_API_URL = "https://ve.dolarapi.com/v1/dolares/oficial";

export type BcvRateResult = {
  rate: number;
  date: string;
  source: string;
  fetchedAt: number;
};

export type VippoBankEntry = [string, string];

export type VippoProbeResult = {
  mode: "production" | "sandbox";
  at: number;
  catalog: {
    code: number | null;
    http?: number;
    count?: number;
    banks?: string[];
    directory?: VippoBankEntry[];
  };
  bdv: { code: number | null; http?: number; count?: number };
  sampleCheck: { code: number | null; http?: number };
};

export type VippoValidationResult = {
  mode: "production" | "sandbox";
  matched: boolean;
  code: number | null;
  http?: number;
  diagnosis: string;
  checkedAt: string;
  reference: string;
  amountBs: string;
  bank: string;
};

let cachedRate: BcvRateResult | undefined;
let cachedProbe: VippoProbeResult | undefined;

const fetchOpts = () => ({
  redirect: "error" as const,
  signal: AbortSignal.timeout(9000),
});

export async function fetchBcvRate(
  fetcher: typeof fetch = fetch,
  force = false,
): Promise<BcvRateResult> {
  if (!force && cachedRate && Date.now() - cachedRate.fetchedAt < 15 * 60_000) {
    return cachedRate;
  }
  const res = await fetcher(BCV_API_URL, fetchOpts());
  if (!res.ok) throw Error(`No se pudo consultar la tasa BCV (HTTP ${res.status}).`);
  const data = (await res.json()) as {
    promedio?: number;
    fechaActualizacion?: string;
    nombre?: string;
  };
  const rate = Number(data?.promedio);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 1e7) {
    throw Error("La tasa BCV recibida no tiene un formato válido.");
  }
  const result: BcvRateResult = {
    rate: Math.round(rate * 10000) / 10000,
    date: String(data.fechaActualizacion || new Date().toISOString()).slice(0, 10),
    source: "BCV Oficial",
    fetchedAt: Date.now(),
  };
  cachedRate = result;
  return result;
}

async function resolveVippoCredentials(fetcher: typeof fetch) {
  const prodKey = process.env.VIPPO_API_KEY?.trim();
  const prodAccount = process.env.VIPPO_ACCOUNT?.trim();
  const prodBranch = process.env.VIPPO_BRANCH_COMMERCE?.trim();
  if (prodKey && prodAccount && prodBranch) {
    return {
      mode: "production" as const,
      base: (process.env.VIPPO_BASE_URL?.trim() || VIPPO_SANDBOX_BASE).replace(/\/?$/, "/"),
      apikey: prodKey,
      account: prodAccount,
      branchCommerce: prodBranch,
    };
  }
  const response = await fetcher(VIPPO_SPEC_URL, fetchOpts());
  if (!response.ok) throw Error("No se pudo obtener la configuración sandbox de ViPPO.");
  const yaml = await response.text();
  if (!yaml.startsWith("openapi:") || !yaml.includes("Credenciales de prueba")) {
    throw Error("El contrato público de ViPPO cambió de formato.");
  }
  const values = Object.fromEntries(
    [
      ...yaml
        .split("## Entornos")[0]
        .matchAll(/\| `(\w+)` \| `([^`\r\n]+)` \|/g),
    ].map((m) => [m[1].toLowerCase(), m[2]]),
  );
  const { apikey, account, branchcommerce } = values;
  if (!apikey || !account || !branchcommerce) {
    throw Error("No se encontraron credenciales de prueba válidas en ViPPO.");
  }
  return {
    mode: "sandbox" as const,
    base: VIPPO_SANDBOX_BASE,
    apikey,
    account,
    branchCommerce: branchcommerce,
  };
}

function parseRtnCode(data: unknown) {
  const obj = data as { rtnCode?: unknown; rtncode?: unknown } | null;
  const code = obj?.rtnCode ?? obj?.rtncode;
  if (typeof code !== "number" || !Number.isSafeInteger(code)) {
    throw Error("Respuesta sin código ViPPO.");
  }
  return code;
}

export async function probeVippo(
  fetcher: typeof fetch = fetch,
  force = false,
): Promise<VippoProbeResult> {
  if (!force && cachedProbe && Date.now() - cachedProbe.at < 30_000) {
    return cachedProbe;
  }
  const creds = await resolveVippoCredentials(fetcher);
  const headers = {
    apikey: creds.apikey,
    account: creds.account,
    "Content-Type": "application/json",
  };
  const samplePayload = {
    branchCommerce: creds.branchCommerce,
    channelCode: "API",
    issuingEntity: "0134",
    data: {
      dates: { startDate: "2026-11-01", endDate: "2026-12-31" },
      transactionType: "PM",
      customerID: "V12345678",
      customerPhone: "04141234567",
      entity: "0134",
      reference: "12345678901234",
      amount: "10.00",
    },
  };

  async function query<T extends Record<string, unknown>>(
    route: string,
    params: RequestInit,
    extract: (result: Record<string, unknown>) => T,
  ) {
    try {
      const res = await fetcher(creds.base + route, {
        ...fetchOpts(),
        headers,
        ...params,
      });
      const body = (await res.json()) as Record<string, unknown>;
      const code = parseRtnCode(body);
      if (!res.ok && code === 0) throw Error();
      return {
        code,
        http: res.status,
        ...(code === 0 ? extract((body.result as Record<string, unknown>) || {}) : {}),
      };
    } catch {
      return { code: null };
    }
  }

  const [catalog, bdv, sampleCheck] = await Promise.all([
    query("banks", {}, (result) => {
      if (!Array.isArray(result.banks)) throw Error();
      const directory = new Map<string, string>();
      for (const bank of result.banks) {
        if (typeof bank?.codigo !== "string" || !/^0\d{3}$/.test(bank.codigo)) {
          continue;
        }
        const name =
          typeof bank.nombre === "string" ? bank.nombre.trim().slice(0, 80) : "";
        directory.set(bank.codigo, name || bank.codigo);
      }
      if (!directory.size) throw Error();
      return {
        count: directory.size,
        banks: ["0102", "0105", "0134"].filter((id) => directory.has(id)),
        directory: [...directory].sort(([a], [b]) => a.localeCompare(b)),
      };
    }),
    query(
      "bdv/cuentas",
      {
        headers: {
          ...headers,
          accountMerchant: creds.account,
          branchCommerce: creds.branchCommerce,
        },
      },
      (result) => ({
        count: Array.isArray(result.cuentas) ? result.cuentas.length : 0,
      }),
    ),
    query(
      "validate_payment",
      { method: "POST", body: JSON.stringify(samplePayload) },
      () => ({}),
    ),
  ]);

  const result: VippoProbeResult = {
    mode: creds.mode,
    at: Date.now(),
    catalog,
    bdv,
    sampleCheck,
  };
  cachedProbe = result;
  return result;
}

const validatePaymentSchema = z.object({
  bank: z.string().regex(/^0\d{3}$/, "Código de banco inválido (ej. 0134)."),
  phone: z
    .string()
    .regex(/^04\d{9}$/, "Teléfono inválido (11 dígitos iniciando en 04)."),
  documentId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[VEJG]\d{5,10}$/, "Cédula o RIF inválido (ej. V12345678)."),
  reference: z
    .string()
    .trim()
    .regex(/^\d{4,20}$/, "Referencia numérica de 4 a 20 dígitos."),
  amountBs: z.number().positive().max(1e11),
  date: z.iso.date(),
});

function diagnoseVippo(code: number | null, mode: "production" | "sandbox") {
  const tag = mode === "sandbox" ? " (entorno sandbox ViPPO)" : "";
  if (code === 0) return `Referencia confirmada por ViPPO${tag}.`;
  if (code === -56) return `Referencia ya validada anteriormente${tag}.`;
  if (code === -57)
    return `Referencia no encontrada en el banco consultado${tag}. Verifica dígitos, monto y fecha.`;
  if (code === null) return "ViPPO no devolvió una respuesta válida.";
  return `ViPPO devolvió el código ${code}${tag}. Sin confirmación de abono.`;
}

export async function validatePagoMovil(
  rawInput: unknown,
  fetcher: typeof fetch = fetch,
): Promise<VippoValidationResult> {
  const input = validatePaymentSchema.parse(rawInput);
  const creds = await resolveVippoCredentials(fetcher);
  const amountBs = input.amountBs.toFixed(2);
  const payload = {
    branchCommerce: creds.branchCommerce,
    channelCode: "API",
    issuingEntity: input.bank,
    data: {
      dates: { startDate: input.date, endDate: input.date },
      transactionType: "PM",
      customerID: input.documentId,
      customerPhone: input.phone,
      entity: input.bank,
      reference: input.reference,
      amount: amountBs,
    },
  };
  const res = await fetcher(creds.base + "validate_payment", {
    ...fetchOpts(),
    method: "POST",
    headers: {
      apikey: creds.apikey,
      account: creds.account,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  let code: number | null = null;
  try {
    const body = await res.json();
    code = parseRtnCode(body);
  } catch {
    code = null;
  }
  return {
    mode: creds.mode,
    matched: code === 0,
    code,
    http: res.status,
    diagnosis: diagnoseVippo(code, creds.mode),
    checkedAt: new Date().toISOString(),
    reference: input.reference,
    amountBs,
    bank: input.bank,
  };
}
