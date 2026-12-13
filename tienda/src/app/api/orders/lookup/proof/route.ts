import { normalizeEmail, rateLimit } from "@/lib/auth";
import { query } from "@/lib/db";
import { markProofReceived } from "@/lib/fulfillment";
import { json } from "@/lib/http";
import { ORDER_LOOKUP_MISS } from "@/lib/orderView";
import { detectMime, PROOF_MAX_BYTES, savePrivateFile } from "@/lib/storage";

export async function POST(request: Request) {
  const form = await request.formData();
  const email = normalizeEmail(String(form.get("email") || ""));
  const folio = String(form.get("folio") || "").trim().toUpperCase();
  const forwarded = request.headers.get("x-forwarded-for") || "unknown";
  const allowed = await rateLimit(`order-lookup-proof:${forwarded.split(",")[0]?.trim() || "unknown"}`, 8, 15 * 60 * 1000);
  if (!allowed) return json({ error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." }, 429);

  const row = await query<{ id: string; customer_email: string; payment_status: string }>(
    "SELECT id, customer_email, payment_status FROM orders WHERE folio = $1",
    [folio]
  );
  const order = row.rows[0];
  if (!order || normalizeEmail(order.customer_email) !== email) {
    return json({ error: ORDER_LOOKUP_MISS }, 404);
  }
  if (["cancelado", "pagado"].includes(order.payment_status)) {
    return json({ error: "Este pedido ya no recibe comprobantes." }, 400);
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return json({ error: "Adjunta un comprobante." }, 400);
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > PROOF_MAX_BYTES) return json({ error: "El archivo supera 8 MB." }, 400);
  const mime = detectMime(buffer, file.type);
  if (!mime || !["image/jpeg", "image/png", "application/pdf"].includes(mime)) {
    return json({ error: "Aceptamos JPG, PNG o PDF." }, 400);
  }
  const path = await savePrivateFile("proofs", buffer, mime);
  await query(
    "INSERT INTO payment_proofs (order_id, file_path, mime, size_bytes) VALUES ($1, $2, $3, $4)",
    [order.id, path, mime, buffer.length]
  );
  await markProofReceived(order.id);
  return json({ ok: true, status: "en_revision" });
}
