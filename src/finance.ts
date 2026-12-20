export type BcvRate = {
  rate: number;
  date: string;
  source: string;
  fetchedAt: number;
};

export type VippoProbe = {
  mode: "production" | "sandbox";
  at: number;
  catalog: {
    code: number | null;
    http?: number;
    count?: number;
    banks?: string[];
    directory?: [string, string][];
  };
  bdv: { code: number | null; http?: number; count?: number };
  sampleCheck: { code: number | null; http?: number };
};

export type VippoValidation = {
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

export const VENEZUELA_BANKS: [string, string][] = [
  ["0102", "Banco de Venezuela"],
  ["0104", "Venezolano de Crédito"],
  ["0105", "Mercantil"],
  ["0108", "BBVA Provincial"],
  ["0114", "Bancaribe"],
  ["0115", "Banco Exterior"],
  ["0128", "Banco Caroní"],
  ["0134", "Banesco"],
  ["0137", "Sofitasa"],
  ["0138", "Banco Plaza"],
  ["0151", "BFC Banco Fondo Común"],
  ["0156", "100% Banco"],
  ["0157", "DelSur"],
  ["0163", "Banco del Tesoro"],
  ["0166", "Banco Agrícola de Venezuela"],
  ["0168", "Bancrecer"],
  ["0169", "Mi Banco"],
  ["0171", "Banco Activo"],
  ["0172", "Bancamiga"],
  ["0174", "Banplus"],
  ["0175", "BDT Banco Digital de los Trabajadores"],
  ["0177", "BANFANB"],
  ["0191", "BNC Banco Nacional de Crédito"],
];

export function bankName(code?: string) {
  if (!code) return "";
  return VENEZUELA_BANKS.find(([c]) => c === code)?.[1] || code;
}

// Pure local formatting. Never sends credentials or OTPs to any server.
export function buildPagoMovilSms({
  sender,
  bank,
  phone,
  documentType,
  documentId,
  amount,
  owner,
  account,
}: {
  sender: "Banesco" | "Mercantil";
  bank: string;
  phone: string;
  documentType: "V" | "E" | "J" | "G";
  documentId: string;
  amount: string;
  owner?: string;
  account?: string;
}) {
  if (!/^0\d{3}$/.test(bank)) {
    throw Error("Indica los 4 dígitos del banco de destino (ej. 0102).");
  }
  if (!/^04\d{9}$/.test(phone)) {
    throw Error("El teléfono debe tener 11 dígitos e iniciar en 04.");
  }
  if (!/^\d{5,10}$/.test(documentId)) {
    throw Error("Revisa la cédula o RIF del beneficiario (solo números).");
  }
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(amount.trim())) {
    throw Error("Indica el monto en bolívares sin separador de miles (ej. 1250,50).");
  }
  const [unit, fraction = ""] = amount.trim().split(/[.,]/);
  const value = Number(unit);
  const decimal = fraction.padEnd(2, "0");
  if (value === 0 && decimal === "00") {
    throw Error("El monto en bolívares debe ser mayor que cero.");
  }
  if (sender === "Banesco") {
    return {
      to: "2846",
      text: [bank, phone, documentType, documentId, `${value},${decimal}`].join(
        " ",
      ),
    };
  }
  const cleanOwner = (owner || "").trim().toUpperCase();
  const cleanAccount = (account || "").trim().toUpperCase();
  if (!/^[VEP]\d{5,10}$/.test(cleanOwner) || !/^C[CA][12]$/.test(cleanAccount)) {
    throw Error("Para Mercantil indica tu cédula con letra (ej. V12345678) y cuenta (CC1/CA1).");
  }
  if (decimal !== "00") {
    throw Error("Mercantil Tpago por SMS requiere bolívares enteros sin decimales.");
  }
  return {
    to: "24024",
    text: [
      "Tpago",
      cleanOwner,
      cleanAccount,
      bank,
      phone,
      documentType + documentId,
      value,
    ].join(" "),
  };
}

export async function apiFetchBcvRate(force = false): Promise<BcvRate> {
  const res = await fetch(`/api/finance?action=rate${force ? "&force=1" : ""}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo consultar la tasa BCV.");
  return data as BcvRate;
}

export async function apiProbeVippo(force = false): Promise<VippoProbe> {
  const res = await fetch("/api/finance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "probe", force }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "ViPPO no respondió.");
  return data as VippoProbe;
}

export async function apiValidatePagoMovil(payload: {
  bank: string;
  phone: string;
  documentId: string;
  reference: string;
  amountBs: number;
  date: string;
}): Promise<VippoValidation> {
  const res = await fetch("/api/finance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "validate_payment", ...payload }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "No se pudo validar el Pago Móvil.");
  return data as VippoValidation;
}
