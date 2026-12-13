import { orderByToken, orderLines } from "@/lib/orders";
import { query } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await orderByToken(token);
  if (!order) return json({ error: "Pedido no encontrado." }, 404);
  const lines = await orderLines(order.id);
  const proofs = await query("SELECT id, mime, created_at FROM payment_proofs WHERE order_id = $1", [order.id]);
  const setting = await query<{ value: string }>("SELECT value FROM store_settings WHERE key = 'payment_confirmed_message'");
  return json({
    folio: order.folio,
    paymentStatus: order.payment_status,
    fulfillmentStatus: order.fulfillment_status,
    totalCents: order.total_cents,
    subtotalCents: order.subtotal_cents,
    shippingCents: order.shipping_cents,
    clipUrl: order.clip_url,
    carrier: order.carrier,
    trackingRef: order.tracking_ref,
    customerName: order.customer_name,
    lines,
    proofs: proofs.rows,
    paidMessage:
      order.payment_status === "pagado"
        ? (setting.rows[0]?.value || "").replaceAll("{folio}", order.folio)
        : null,
  });
}
