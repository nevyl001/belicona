import { quoteCart } from "@/lib/orders";
import { StoreError } from "@/lib/orders";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  try {
    const quote = await quoteCart(body.lines || [], String(body.cp || ""));
    return json(quote);
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.message, details: error.details }, error.status);
    return json({ error: "No se pudo cotizar." }, 500);
  }
}
