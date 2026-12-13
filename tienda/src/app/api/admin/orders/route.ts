import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";

const FILTERS: Record<string, string> = {
  pendientes_enlace: "payment_status = 'pendiente_enlace'",
  pendientes_pago: "payment_status IN ('pendiente_pago')",
  comprobantes: "payment_status = 'en_revision'",
  por_preparar: "payment_status = 'pagado' AND fulfillment_status = 'por_preparar'",
  enviados: "fulfillment_status = 'enviado'",
  cancelados: "payment_status = 'cancelado'",
  revision: "review_required = true OR payment_status = 'requiere_revision'",
};

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const url = new URL(request.url);
  const folio = (url.searchParams.get("folio") || "").trim();
  const filter = url.searchParams.get("filter") || "";
  const where = ["1=1"];
  const params: unknown[] = [];
  if (folio) {
    params.push(`%${folio}%`);
    where.push(`folio ILIKE $${params.length}`);
  }
  if (FILTERS[filter]) where.push(FILTERS[filter]);
  const rows = await query(
    `SELECT id, folio, payment_status, fulfillment_status, review_required, total_cents, customer_name, customer_email, created_at, clip_url
     FROM orders WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC LIMIT 100`,
    params
  );
  return json({ orders: rows.rows });
}
