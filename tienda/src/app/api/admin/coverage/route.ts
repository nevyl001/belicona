import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";
import { validateCoverageInput } from "@/lib/coverage";
import { entidadSearchTerms, normalizeCp, resolveFeeForSave } from "@/lib/coverageRules";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const terms = q ? entidadSearchTerms(q) : [];
  const rows = await query(
    `SELECT cp, entidad, municipio, fee_cents, status, updated_at, updated_by FROM coverage_zones
     WHERE (
       $1 = ''
       OR cp LIKE $2
       OR municipio ILIKE $3
       OR entidad ILIKE $3
       OR entidad ILIKE ANY($4::text[])
     )
     ORDER BY cp`,
    [q, `${q}%`, `%${q}%`, terms.map((term) => `%${term}%`)]
  );
  const response = json({
    zones: rows.rows.map((zone) => ({
      ...zone,
      cp: String(zone.cp),
      fee_cents: zone.fee_cents === null || zone.fee_cents === undefined ? null : Number(zone.fee_cents),
    })),
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const cp = normalizeCp(typeof body.cp === "string" ? body.cp : "");
  const entidad = String(body.entidad || "").trim();
  const municipio = String(body.municipio || "").trim();
  const status = String(body.status || "pendiente");
  const error = validateCoverageInput({ cp, entidad, municipio, fee: null, status });
  if (error) return json({ error }, 400);

  const resolved = resolveFeeForSave({
    status,
    feeMode: typeof body.feeMode === "string" ? body.feeMode : "",
    fee: body.fee,
    feeCents: body.feeCents,
  });
  if ("error" in resolved) return json({ error: resolved.error }, 400);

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
       RETURNING cp, entidad, municipio, fee_cents, status, updated_at, updated_by`,
      [cp, entidad, municipio, resolved.fee, status, auth.admin.email]
    );
    const zone = saved.rows[0];
    const response = json({
      zone: {
        ...zone,
        cp: String(zone.cp),
        fee_cents: zone.fee_cents === null || zone.fee_cents === undefined ? null : Number(zone.fee_cents),
      },
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return json({ error: "No se pudo guardar la zona." }, 400);
  }
}
