import { query } from "./db";
import { orderLines } from "./orders";

export type OrderRow = {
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
};

export async function publicOrderView(order: OrderRow) {
  const lines = await orderLines(order.id);
  const proofs = await query("SELECT id, mime, created_at FROM payment_proofs WHERE order_id = $1", [order.id]);
  const setting = await query<{ value: string }>("SELECT value FROM store_settings WHERE key = 'payment_confirmed_message'");
  return {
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
  };
}

export const ORDER_LOOKUP_MISS = "No encontramos un pedido con esos datos. Revisa tu correo y número de orden.";
