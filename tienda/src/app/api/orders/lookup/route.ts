import { rateLimit, normalizeEmail } from "@/lib/auth";
import { query } from "@/lib/db";
import { json } from "@/lib/http";
import { ORDER_LOOKUP_MISS, publicOrderView } from "@/lib/orderView";

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email || ""));
  const folio = String(body.folio || "").trim().toUpperCase();
  const allowed = await rateLimit(`order-lookup:${clientKey(request)}`, 8, 15 * 60 * 1000);
  if (!allowed) {
    return json({ error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." }, 429);
  }
  if (!email || !folio) return json({ error: ORDER_LOOKUP_MISS }, 404);

  const row = await query<{
    id: string;
    folio: string;
    payment_status: string;
    fulfillment_status: string;
    total_cents: number;
    subtotal_cents: number;
    shipping_cents: number;
    clip_url: string | null;
    carrier: string | null;
    tracking_ref: string | null;
    customer_name: string;
    customer_email: string;
    created_at: string;
    colonia: string;
    cp: string;
    municipio: string;
    entidad: string;
  }>(
    `SELECT id, folio, payment_status, fulfillment_status, total_cents, subtotal_cents, shipping_cents,
            clip_url, carrier, tracking_ref, customer_name, customer_email, created_at, colonia, cp, municipio, entidad
     FROM orders WHERE folio = $1`,
    [folio]
  );
  const order = row.rows[0];
  if (!order || normalizeEmail(order.customer_email) !== email) {
    return json({ error: ORDER_LOOKUP_MISS }, 404);
  }
  return json(await publicOrderView(order));
}
