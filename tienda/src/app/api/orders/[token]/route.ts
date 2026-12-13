import { orderByToken } from "@/lib/orders";
import { json } from "@/lib/http";
import { publicOrderView } from "@/lib/orderView";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await orderByToken(token);
  if (!order) return json({ error: "Pedido no encontrado." }, 404);
  return json(await publicOrderView(order));
}
