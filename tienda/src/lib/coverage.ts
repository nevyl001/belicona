import { query } from "./db";
import {
  CP_RE,
  decideCoverage,
  isToluca,
  normalizeCp,
  validateCoverageFields,
  type CoverageDecision,
} from "./coverageRules";

export type CoverageResult =
  | { kind: "invalid"; message: string }
  | { kind: "unavailable"; message: string }
  | Extract<CoverageDecision, { kind: "pending_fee" | "available" }>
  | { kind: "error"; message: string };

export { isToluca, normalizeCp };

export async function lookupCoverage(cpRaw: unknown): Promise<CoverageResult> {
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
    return decideCoverage(row.rows[0]);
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
  return validateCoverageFields(input);
}
