import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";
import { packingList } from "@/lib/orders";
import { attachClipLink, cancelOrder, confirmPayment, dispatchOrder } from "@/lib/fulfillment";
import { retryOrderEmails } from "@/lib/mail";
import { StoreError } from "@/lib/orders";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const { id } = await context.params;
  const order = await query("SELECT * FROM orders WHERE id = $1", [id]);
  if (!order.rows[0]) return json({ error: "Pedido no encontrado." }, 404);
  const lines = await query("SELECT * FROM order_lines WHERE order_id = $1", [id]);
  const proofs = await query("SELECT id, mime, size_bytes, created_at FROM payment_proofs WHERE order_id = $1 ORDER BY created_at", [id]);
  const emails = await query(
    "SELECT id, kind, status, attempts, last_error, created_at FROM email_outbox WHERE order_id = $1 ORDER BY created_at",
    [id]
  );
  return json({
    order: order.rows[0],
    lines: lines.rows,
    packing: await packingList(id),
    proofs: proofs.rows,
    emails: emails.rows,
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  try {
    if (body.action === "clip") return json(await attachClipLink(id, String(body.url || ""), auth.admin.email));
    if (body.action === "confirm") return json(await confirmPayment(id, String(body.reference || ""), auth.admin.email));
    if (body.action === "cancel") {
      return json(
        await cancelOrder(id, auth.admin.email, {
          noChargeConfirmed: Boolean(body.noChargeConfirmed),
          linkDisabled: Boolean(body.linkDisabled),
          uncertain: Boolean(body.uncertain),
        })
      );
    }
    if (body.action === "dispatch") {
      return json(await dispatchOrder(id, String(body.carrier || ""), String(body.tracking || ""), auth.admin.email));
    }
    if (body.action === "retry-email") return json({ sent: await retryOrderEmails(id, body.kind ? String(body.kind) : undefined) });
    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.message, details: error.details }, error.status);
    throw error;
  }
}
