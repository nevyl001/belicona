import { withTx, query } from "./db";
import { validateClipUrl } from "./clip";
import { queueOrderEmail, storeUrl } from "./mail";
import { StoreError } from "./orders";
import { hashToken } from "./crypto";

export async function attachClipLink(orderId: string, url: string, actor: string) {
  const valid = validateClipUrl(url);
  if (!valid.ok) throw new StoreError(valid.error);
  const order = await withTx(async (client) => {
    const row = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    const current = row.rows[0];
    if (!current) throw new StoreError("Pedido no encontrado.", 404);
    if (["cancelado", "pagado"].includes(current.payment_status) || current.fulfillment_status === "enviado") {
      throw new StoreError("Este pedido ya no admite enlace de pago.");
    }
    await client.query(
      `UPDATE orders
       SET clip_url = $2,
           payment_status = CASE WHEN payment_status = 'pendiente_enlace' THEN 'pendiente_pago' ELSE payment_status END,
           updated_at = now()
       WHERE id = $1`,
      [orderId, valid.url]
    );
    return current;
  });

  const tokenRow = await query<{ access_token_hash: string }>("SELECT access_token_hash FROM orders WHERE id = $1", [orderId]);
  void tokenRow;
  void actor;
  const linkHint = `${storeUrl()}/pedido — abre el enlace seguro que recibiste por correo.`;
  await queueOrderEmail(
    orderId,
    "enlace_pago",
    order.customer_email,
    `Ya puedes pagar tu pedido ${order.folio}`,
    `Tu pedido ${order.folio} está listo para pago.\nTotal: $${(order.total_cents / 100).toFixed(2)} MXN\n\nPaga con Clip:\n${valid.url}\n\nDespués de pagar, regresa a tu pedido desde el correo anterior y sube tu comprobante.\n${linkHint}\n\nBelicona`
  );
  return { url: valid.url };
}

export async function confirmPayment(orderId: string, reference: string, actor: string) {
  const ref = reference.trim();
  if (ref.length < 3) throw new StoreError("Captura la referencia de Clip.");
  const result = await withTx(async (client) => {
    const row = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    const order = row.rows[0];
    if (!order) throw new StoreError("Pedido no encontrado.", 404);
    if (order.payment_status === "pagado") return { order, changed: false };
    if (!["en_revision", "pendiente_pago", "pendiente_enlace"].includes(order.payment_status)) {
      throw new StoreError("Este pedido no puede confirmarse en su estado actual.");
    }
    if (order.payment_status === "cancelado") throw new StoreError("El pedido está cancelado.");
    const used = await client.query("SELECT id FROM orders WHERE clip_reference = $1 AND id <> $2", [ref, orderId]);
    if (used.rowCount) throw new StoreError("Esa operación de Clip ya confirmó otro pedido.", 409);

    const warehouse = await client.query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
    const allocations = await client.query<{ article_id: string; quantity: number }>(
      "SELECT article_id, quantity FROM order_allocations WHERE order_id = $1 ORDER BY article_id",
      [orderId]
    );
    const ids = allocations.rows.map((item) => item.article_id);
    if (ids.length) {
      await client.query(
        `SELECT article_id FROM inventory
         WHERE warehouse_id = $1 AND article_id = ANY($2::uuid[])
         ORDER BY article_id FOR UPDATE`,
        [warehouse.rows[0].id, ids]
      );
    }
    for (const item of allocations.rows) {
      const updated = await client.query(
        `UPDATE inventory
         SET reserved = reserved - $3,
             paid_to_prepare = paid_to_prepare + $3,
             version = version + 1
         WHERE article_id = $1 AND warehouse_id = $2 AND reserved >= $3
         RETURNING physical`,
        [item.article_id, warehouse.rows[0].id, item.quantity]
      );
      if (!updated.rowCount) throw new StoreError("No se pudo mover la reserva de inventario.", 409);
      await client.query(
        `INSERT INTO inventory_movements (article_id, warehouse_id, kind, previous_physical, new_physical, delta, reason, actor_email)
         VALUES ($1, $2, 'pago', $3, $3, 0, $4, $5)`,
        [item.article_id, warehouse.rows[0].id, updated.rows[0].physical, `Pago ${order.folio}`, actor]
      );
    }
    try {
      await client.query(
        `UPDATE orders SET payment_status = 'pagado', clip_reference = $2, fulfillment_status = 'por_preparar', updated_at = now()
         WHERE id = $1`,
        [orderId, ref]
      );
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "23505") {
        throw new StoreError("Esa operación de Clip ya confirmó otro pedido.", 409);
      }
      throw error;
    }
    return { order, changed: true };
  });

  if (result.changed) {
    const setting = await query<{ value: string }>(
      "SELECT value FROM store_settings WHERE key = 'payment_confirmed_message'"
    );
    const template =
      setting.rows[0]?.value ||
      "¡Gracias por tu compra! Confirmamos el pago de tu pedido {folio}. Lo enviaremos en un plazo de 2 a 3 días.";
    await queueOrderEmail(
      orderId,
      "pago_confirmado",
      result.order.customer_email,
      `Pago confirmado ${result.order.folio}`,
      `${template.replaceAll("{folio}", result.order.folio)}\n\nBelicona`
    );
  }
  return { ok: true, changed: result.changed };
}

export async function cancelOrder(
  orderId: string,
  actor: string,
  verification?: { noChargeConfirmed?: boolean; linkDisabled?: boolean; uncertain?: boolean }
) {
  return withTx(async (client) => {
    const row = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    const order = row.rows[0];
    if (!order) throw new StoreError("Pedido no encontrado.", 404);
    if (order.payment_status === "cancelado") return { ok: true, released: false };
    if (order.payment_status === "pagado" || order.fulfillment_status === "enviado") {
      throw new StoreError("Un pedido pagado o enviado no se cancela desde esta acción.");
    }
    if (order.clip_url) {
      if (verification?.uncertain || !verification?.noChargeConfirmed || !verification?.linkDisabled) {
        await client.query(
          "UPDATE orders SET review_required = true, payment_status = 'requiere_revision', updated_at = now() WHERE id = $1",
          [orderId]
        );
        return { ok: true, released: false, review: true };
      }
    }
    const warehouse = await client.query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
    const allocations = await client.query<{ article_id: string; quantity: number }>(
      "SELECT article_id, quantity FROM order_allocations WHERE order_id = $1 ORDER BY article_id",
      [orderId]
    );
    const ids = allocations.rows.map((item) => item.article_id);
    if (ids.length) {
      await client.query(
        `SELECT article_id FROM inventory WHERE warehouse_id = $1 AND article_id = ANY($2::uuid[]) ORDER BY article_id FOR UPDATE`,
        [warehouse.rows[0].id, ids]
      );
    }
    for (const item of allocations.rows) {
      await client.query(
        `UPDATE inventory SET reserved = GREATEST(reserved - $3, 0), version = version + 1
         WHERE article_id = $1 AND warehouse_id = $2`,
        [item.article_id, warehouse.rows[0].id, item.quantity]
      );
      await client.query(
        `INSERT INTO inventory_movements (article_id, warehouse_id, kind, previous_physical, new_physical, delta, reason, actor_email)
         SELECT $1, $2, 'liberacion', physical, physical, 0, $3, $4
         FROM inventory WHERE article_id = $1 AND warehouse_id = $2`,
        [item.article_id, warehouse.rows[0].id, `Cancelación ${order.folio}`, actor]
      );
    }
    await client.query(
      "UPDATE orders SET payment_status = 'cancelado', fulfillment_status = 'cancelado', review_required = false, updated_at = now() WHERE id = $1",
      [orderId]
    );
    return { ok: true, released: true };
  });
}

export async function dispatchOrder(orderId: string, carrier: string, tracking: string, actor: string) {
  if (!carrier.trim()) throw new StoreError("Captura la empresa o el repartidor.");
  const result = await withTx(async (client) => {
    const row = await client.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    const order = row.rows[0];
    if (!order) throw new StoreError("Pedido no encontrado.", 404);
    if (order.fulfillment_status === "enviado") return { order, changed: false };
    if (order.payment_status !== "pagado") throw new StoreError("Solo se despacha un pedido pagado.");
    const warehouse = await client.query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
    const allocations = await client.query<{ article_id: string; quantity: number }>(
      "SELECT article_id, quantity FROM order_allocations WHERE order_id = $1 ORDER BY article_id",
      [orderId]
    );
    const ids = allocations.rows.map((item) => item.article_id);
    if (ids.length) {
      await client.query(
        `SELECT article_id FROM inventory WHERE warehouse_id = $1 AND article_id = ANY($2::uuid[]) ORDER BY article_id FOR UPDATE`,
        [warehouse.rows[0].id, ids]
      );
    }
    for (const item of allocations.rows) {
      const updated = await client.query(
        `UPDATE inventory
         SET physical = physical - $3,
             paid_to_prepare = paid_to_prepare - $3,
             version = version + 1
         WHERE article_id = $1 AND warehouse_id = $2 AND physical >= $3 AND paid_to_prepare >= $3
         RETURNING physical`,
        [item.article_id, warehouse.rows[0].id, item.quantity]
      );
      if (!updated.rowCount) throw new StoreError("No se pudo descontar el inventario del despacho.", 409);
      await client.query(
        `INSERT INTO inventory_movements (article_id, warehouse_id, kind, previous_physical, new_physical, delta, reason, actor_email)
         VALUES ($1, $2, 'despacho', $3, $4, $5, $6, $7)`,
        [
          item.article_id,
          warehouse.rows[0].id,
          updated.rows[0].physical + item.quantity,
          updated.rows[0].physical,
          -item.quantity,
          `Despacho ${order.folio}`,
          actor,
        ]
      );
    }
    await client.query(
      `UPDATE orders SET fulfillment_status = 'enviado', carrier = $2, tracking_ref = $3, updated_at = now() WHERE id = $1`,
      [orderId, carrier.trim(), tracking.trim() || null]
    );
    return { order, changed: true };
  });

  if (result.changed) {
    await queueOrderEmail(
      orderId,
      "despachado",
      result.order.customer_email,
      `Tu pedido ${result.order.folio} fue enviado`,
      `Tu pedido ${result.order.folio} salió de bodega.\nEntrega: ${carrier.trim()}${tracking.trim() ? `\nGuía o referencia: ${tracking.trim()}` : ""}\n\nBelicona`
    );
  }
  return { ok: true, changed: result.changed };
}

export async function markProofReceived(orderId: string) {
  await query(
    `UPDATE orders
     SET payment_status = 'en_revision', updated_at = now()
     WHERE id = $1 AND payment_status IN ('pendiente_pago', 'en_revision', 'pendiente_enlace')`,
    [orderId]
  );
}

export function tokenMatches(token: string, hash: string) {
  return hashToken(token) === hash;
}
