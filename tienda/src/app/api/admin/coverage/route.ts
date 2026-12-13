import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";
import { validateCoverageInput } from "@/lib/coverage";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const rows = await query(
    `SELECT * FROM coverage_zones
     WHERE ($1 = '' OR cp LIKE $2 OR municipio ILIKE $3 OR entidad ILIKE $3)
     ORDER BY cp`,
    [q, `${q}%`, `%${q}%`]
  );
  return json({ zones: rows.rows });
}

function feeFromBody(body: Record<string, unknown>): number | null | undefined {
  if (body.feeCents === null || body.fee === "" || body.fee === null) return null;
  if (body.feeCents !== undefined) {
    const value = Number(body.feeCents);
    if (!Number.isInteger(value) || value < 0) return undefined;
    return value;
  }
  if (typeof body.fee === "string" && body.fee.trim() !== "") {
    const pesos = Number(body.fee);
    if (!Number.isFinite(pesos) || pesos < 0) return undefined;
    return Math.round(pesos * 100);
  }
  return null;
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const cp = String(body.cp || "").trim();
  const entidad = String(body.entidad || "").trim();
  const municipio = String(body.municipio || "").trim();
  const status = String(body.status || "pendiente");
  const fee = feeFromBody(body);
  if (fee === undefined) return json({ error: "La tarifa no es válida." }, 400);
  const error = validateCoverageInput({ cp, entidad, municipio, fee: fee === null ? null : String(fee), status });
  if (error) return json({ error }, 400);
  try {
    const saved = await query(
      `INSERT INTO coverage_zones (cp, entidad, municipio, fee_cents, status, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (cp) DO UPDATE SET
         entidad = EXCLUDED.entidad,
         municipio = EXCLUDED.municipio,
         fee_cents = EXCLUDED.fee_cents,
         status = EXCLUDED.status,
         updated_at = now(),
         updated_by = EXCLUDED.updated_by
       RETURNING *`,
      [cp, entidad, municipio, fee, status, auth.admin.email]
    );
    return json({ zone: saved.rows[0] });
  } catch {
    return json({ error: "No se pudo guardar la zona." }, 400);
  }
}
