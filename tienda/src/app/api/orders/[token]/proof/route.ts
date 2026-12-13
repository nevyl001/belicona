import { orderByToken } from "@/lib/orders";
import { query } from "@/lib/db";
import { detectMime, PROOF_MAX_BYTES, savePrivateFile } from "@/lib/storage";
import { markProofReceived } from "@/lib/fulfillment";
import { json } from "@/lib/http";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await orderByToken(token);
  if (!order) return json({ error: "Pedido no encontrado." }, 404);
  if (["cancelado", "pagado"].includes(order.payment_status)) {
    return json({ error: "Este pedido ya no recibe comprobantes." }, 400);
  }
  const form = await request.formData();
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
