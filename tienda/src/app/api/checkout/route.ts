import { createOrder, StoreError } from "@/lib/orders";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  try {
    const result = await createOrder({
      lines: body.lines || [],
      address: body.address,
      idempotencyKey: String(body.idempotencyKey || ""),
      acceptedTotalCents: Number(body.acceptedTotalCents),
      acceptedShippingCents: Number(body.acceptedShippingCents),
      quotedPrices: body.quotedPrices,
    });
    return json(result);
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.message, details: error.details }, error.status);
    console.error(error);
    return json({ error: "No se pudo crear el pedido." }, 500);
  }
}
