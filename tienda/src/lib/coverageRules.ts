export const CP_RE = /^[0-9]{5}$/;
export const FREE_SHIPPING_THRESHOLD_CENTS = 150000; // $1,500.00 MXN

export const PENDING_FEE_MESSAGE = "Estamos por confirmar el costo de envío para tu zona";
export const UNAVAILABLE_MESSAGE = "Todavía no contamos con envío a este código postal";

export function isCdmxCoverage(cp: string, entidad?: string | null): boolean {
  const cleanCp = normalizeCp(cp);
  if (CP_RE.test(cleanCp)) {
    const numeric = Number(cleanCp);
    if (numeric >= 1000 && numeric <= 16999) return true;
  }
  if (entidad && canonicalEntidad(entidad) === "ciudad de mexico") {
    return true;
  }
  return false;
}

export function calculateShippingCents(params: {
  subtotalCents: number;
  baseFeeCents: number;
  cp: string;
  entidad?: string | null;
}): { shippingCents: number; freeShippingApplied: boolean } {
  const qualifies =
    params.subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS &&
    isCdmxCoverage(params.cp, params.entidad);
  return {
    shippingCents: qualifies ? 0 : params.baseFeeCents,
    freeShippingApplied: qualifies,
  };
}

export function normalizeCp(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return String(value ?? "").trim();
  if (typeof value === "number") return "";
  return value.trim();
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function canonicalEntidad(value: string): string {
  const key = fold(value);
  if (["cdmx", "ciudaddemexico", "distritofederal", "df", "mexicodf", "mexicocity"].includes(key)) {
    return "ciudad de mexico";
  }
  if (["edomex", "estadodemexico", "mexico", "estadodemex"].includes(key)) {
    return "estado de mexico";
  }
  return key;
}

export function sameEntidad(a: string, b: string): boolean {
  return canonicalEntidad(a) === canonicalEntidad(b);
}

export function entidadSearchTerms(value: string): string[] {
  const canonical = canonicalEntidad(value);
  if (canonical === "ciudad de mexico") {
    return ["CDMX", "Ciudad de México", "Ciudad de Mexico", "Distrito Federal", "DF"];
  }
  if (canonical === "estado de mexico") {
    return ["Estado de México", "Estado de Mexico", "Edomex", "Edo. Mex.", "México"];
  }
  return [value];
}

export function isToluca(municipio: string, entidad: string): boolean {
  const m = fold(municipio);
  return m.includes("toluca") || (canonicalEntidad(entidad) === "estado de mexico" && m === "toluca");
}

export function readStoredFee(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return null;
  return amount;
}

export type FeeParse =
  | { ok: true; empty: true; cents: null }
  | { ok: true; empty: false; cents: number }
  | { ok: false; error: string };

export function parseFeeInput(fee: unknown, feeCents: unknown): FeeParse {
  const feeMissing = fee === undefined || fee === null || (typeof fee === "string" && fee.trim() === "");
  const centsMissing = feeCents === undefined || feeCents === null || feeCents === "";

  if (feeMissing && centsMissing) return { ok: true, empty: true, cents: null };

  if (!feeMissing) {
    const raw = String(fee).trim().replace(/\$/g, "").replace(/,/g, "");
    if (raw === "") return { ok: true, empty: true, cents: null };
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { ok: false, error: "La tarifa no es válida." };
    return { ok: true, empty: false, cents: Math.round(Number(raw) * 100) };
  }

  if (typeof feeCents === "string" && feeCents.trim() === "") return { ok: true, empty: true, cents: null };
  const cents = Number(feeCents);
  if (!Number.isInteger(cents) || cents < 0) return { ok: false, error: "La tarifa no es válida." };
  return { ok: true, empty: false, cents };
}

export function resolveFeeForSave(input: {
  status: string;
  feeMode?: string;
  fee: unknown;
  feeCents: unknown;
}): { fee: number | null } | { error: string } {
  const parsed = parseFeeInput(input.fee, input.feeCents);
  if (!parsed.ok) return { error: parsed.error };

  const mode = String(input.feeMode || "").trim();

  if (input.status === "activo") {
    if (mode === "gratis") return { fee: 0 };
    if (mode === "cobrar") {
      if (parsed.empty) return { error: "Indica el importe de envío. Un campo vacío no se guarda como cero." };
      if (parsed.cents <= 0) return { error: "El importe de envío debe ser mayor a cero. Para envío gratis elige Envío gratis." };
      return { fee: parsed.cents };
    }
    if (mode) return { error: "Elige Cobrar envío o Envío gratis para activar la zona." };
    if (parsed.empty) return { error: "Para activar la zona elige Cobrar envío o Envío gratis." };
    if (parsed.cents === 0) return { fee: 0 };
    if (parsed.cents > 0) return { fee: parsed.cents };
    return { error: "La tarifa no es válida." };
  }

  if (mode === "gratis") return { fee: 0 };
  if (mode === "cobrar") {
    if (parsed.empty) return { error: "Indica el importe de envío. Un campo vacío no se guarda como cero." };
    if (parsed.cents <= 0) return { error: "El importe de envío debe ser mayor a cero. Para envío gratis elige Envío gratis." };
    return { fee: parsed.cents };
  }
  if (parsed.empty) return { fee: null };
  return { fee: parsed.cents };
}

export type CoverageZone = {
  cp: string;
  entidad: string;
  municipio: string;
  fee_cents: number | string | null;
  status: string;
};

export type CoverageDecision =
  | { kind: "unavailable"; message: string }
  | {
      kind: "pending_fee";
      message: string;
      cp: string;
      zone: string;
      entidad: string;
      municipio: string;
    }
  | {
      kind: "available";
      message: string;
      cp: string;
      zone: string;
      feeCents: number;
      entidad: string;
      municipio: string;
    };

export function decideCoverage(zone: CoverageZone | undefined): CoverageDecision {
  if (!zone || zone.status !== "activo" || isToluca(zone.municipio, zone.entidad)) {
    return { kind: "unavailable", message: UNAVAILABLE_MESSAGE };
  }
  const fee = readStoredFee(zone.fee_cents);
  if (fee === null) {
    return {
      kind: "pending_fee",
      message: PENDING_FEE_MESSAGE,
      cp: zone.cp,
      zone: `${zone.municipio}, ${zone.entidad}`,
      entidad: zone.entidad,
      municipio: zone.municipio,
    };
  }
  if (fee < 0) return { kind: "unavailable", message: UNAVAILABLE_MESSAGE };
  return {
    kind: "available",
    message: "¡Sí contamos con envío en tu zona! Realiza tu compra.",
    cp: zone.cp,
    zone: `${zone.municipio}, ${zone.entidad}`,
    feeCents: fee,
    entidad: zone.entidad,
    municipio: zone.municipio,
  };
}

export function feeNeedsDefinition(status: string, feeCents: unknown): boolean {
  return status === "activo" && readStoredFee(feeCents) === null;
}

export function validateCoverageFields(input: {
  cp: string;
  entidad: string;
  municipio: string;
  status: string;
}): string | null {
  if (!CP_RE.test(input.cp)) return "El código postal debe tener 5 dígitos.";
  if (!input.entidad.trim() || !input.municipio.trim()) return "Captura entidad y alcaldía o municipio.";
  if (!["pendiente", "activo", "pausado"].includes(input.status)) return "Estado de cobertura inválido.";
  if (isToluca(input.municipio, input.entidad) && input.status === "activo") {
    return "Toluca queda excluida de la cobertura comercial.";
  }
  return null;
}
