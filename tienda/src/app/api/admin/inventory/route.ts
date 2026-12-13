import { requireAdmin, json } from "@/lib/http";
import { query, withTx } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const rows = await query(
    `SELECT a.id, a.name, a.unit_label, a.status, w.name AS warehouse, w.code,
            coalesce(i.physical, 0) AS physical,
            coalesce(i.reserved, 0) AS reserved,
            coalesce(i.paid_to_prepare, 0) AS paid_to_prepare,
            coalesce(i.physical, 0) - coalesce(i.reserved, 0) - coalesce(i.paid_to_prepare, 0) AS available,
            coalesce(i.version, 0) AS version
     FROM articles a
     CROSS JOIN warehouses w
     LEFT JOIN inventory i ON i.article_id = a.id AND i.warehouse_id = w.id
     WHERE a.status <> 'archived' AND w.code = 'aldana'
     ORDER BY a.name`
  );
  const movements = await query(
    `SELECT m.*, a.name FROM inventory_movements m JOIN articles a ON a.id = m.article_id
     ORDER BY m.created_at DESC LIMIT 40`
  );
  return json({ rows: rows.rows, movements: movements.rows });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const articleId = String(body.articleId || "");
  const kind = String(body.kind || "");
  const reason = String(body.reason || "").trim();
  const expectedVersion = Number(body.expectedVersion);
  const quantity = Number(body.quantity);
  if (!articleId || !["entrada", "merma", "correccion"].includes(kind)) return json({ error: "Movimiento inválido." }, 400);
  if (!reason) return json({ error: "El motivo es obligatorio." }, 400);
  if (!Number.isInteger(quantity) || quantity < 0) return json({ error: "La cantidad debe ser un entero." }, 400);

  try {
    const result = await withTx(async (client) => {
      const warehouse = await client.query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
      await client.query(
        `INSERT INTO inventory (article_id, warehouse_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [articleId, warehouse.rows[0].id]
      );
      const current = await client.query<{
        physical: number;
        reserved: number;
        paid_to_prepare: number;
        version: number;
      }>(
        "SELECT physical, reserved, paid_to_prepare, version FROM inventory WHERE article_id = $1 AND warehouse_id = $2 FOR UPDATE",
        [articleId, warehouse.rows[0].id]
      );
      const stock = current.rows[0];
      if (stock.version !== expectedVersion) {
        return {
          conflict: true,
          current: {
            physical: stock.physical,
            reserved: stock.reserved,
            paidToPrepare: stock.paid_to_prepare,
            available: stock.physical - stock.reserved - stock.paid_to_prepare,
            version: stock.version,
          },
        };
      }
      let next = stock.physical;
      if (kind === "entrada") next = stock.physical + quantity;
      if (kind === "merma") next = stock.physical - quantity;
      if (kind === "correccion") next = quantity;
      if (next < 0) throw Object.assign(new Error("La merma supera el físico."), { status: 400 });
      const committed = stock.reserved + stock.paid_to_prepare;
      if (next < committed) {
        const folios = await client.query<{ folio: string }>(
          `SELECT DISTINCT o.folio
           FROM order_allocations a
           JOIN orders o ON o.id = a.order_id
           WHERE a.article_id = $1
             AND o.payment_status NOT IN ('cancelado')
             AND o.fulfillment_status <> 'enviado'
           ORDER BY o.folio`,
          [articleId]
        );
        return { review: true, folios: folios.rows.map((item) => item.folio), committed, next };
      }
      await client.query(
        "UPDATE inventory SET physical = $3, version = version + 1 WHERE article_id = $1 AND warehouse_id = $2",
        [articleId, warehouse.rows[0].id, next]
      );
      await client.query(
        `INSERT INTO inventory_movements (article_id, warehouse_id, kind, previous_physical, new_physical, delta, reason, actor_email)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [articleId, warehouse.rows[0].id, kind, stock.physical, next, next - stock.physical, reason, auth.admin!.email]
      );
      return {
        ok: true,
        previous: stock.physical,
        next,
        delta: next - stock.physical,
        version: stock.version + 1,
      };
    });
    if ("conflict" in result && result.conflict) return json({ error: "El saldo cambió mientras editabas.", ...result }, 409);
    if ("review" in result && result.review) {
      return json({ error: "El conteo queda por debajo de las unidades comprometidas. Revisa los folios.", ...result }, 409);
    }
    return json(result);
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number((error as { status: number }).status) : 400;
    return json({ error: error instanceof Error ? error.message : "No se pudo registrar el movimiento." }, status);
  }
}
