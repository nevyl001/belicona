import { query } from "./db";

export type CoverageResult =
  | { kind: "invalid"; message: string }
  | { kind: "unavailable"; message: string }
  | {
      kind: "available";
      message: string;
      cp: string;
      zone: string;
      feeCents: number;
      entidad: string;
      municipio: string;
    }
  | { kind: "error"; message: string };

const CP_RE = /^[0-9]{5}$/;

export function normalizeCp(value: string): string {
  return String(value ?? "").trim();
}

export function isToluca(municipio: string, entidad: string): boolean {
  const m = municipio.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const e = entidad.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  return m.includes("toluca") || (e.includes("mexico") && m === "toluca");
}

export async function lookupCoverage(cpRaw: string): Promise<CoverageResult> {
  const cp = normalizeCp(cpRaw);
  if (!CP_RE.test(cp)) {
    return { kind: "invalid", message: "Escribe un código postal de 5 dígitos." };
  }
  try {
    const row = await query<{
      cp: string;
      entidad: string;
      municipio: string;
      fee_cents: number | null;
      status: string;
    }>("SELECT cp, entidad, municipio, fee_cents, status FROM coverage_zones WHERE cp = $1", [cp]);
    const zone = row.rows[0];
    if (!zone || zone.status !== "activo" || zone.fee_cents === null || isToluca(zone.municipio, zone.entidad)) {
      return { kind: "unavailable", message: "Todavía no contamos con envío a este código postal" };
    }
    return {
      kind: "available",
      message: "¡Sí contamos con envío en tu zona! Realiza tu compra.",
      cp: zone.cp,
      zone: `${zone.municipio}, ${zone.entidad}`,
      feeCents: zone.fee_cents,
      entidad: zone.entidad,
      municipio: zone.municipio,
    };
  } catch {
    return { kind: "error", message: "No pudimos consultar la cobertura. Intenta de nuevo." };
  }
}

export function validateCoverageInput(input: {
  cp: string;
  entidad: string;
  municipio: string;
  fee: string | null;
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
