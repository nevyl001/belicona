import type { PoolClient } from "pg";
import { query, withTx } from "./db";
import { hashToken, newToken, sha256 } from "./crypto";
import { lookupCoverage } from "./coverage";
import {
  FREE_SHIPPING_THRESHOLD_CENTS,
  calculateShippingCents,
  decideCoverage,
  sameEntidad,
} from "./coverageRules";
import { queueOrderEmail, storeUrl } from "./mail";

export type CartLine = { presentationId: string; quantity: number };

export type AddressInput = {
  name: string;
  email: string;
  phone: string;
  street: string;
  exterior: string;
  interior?: string;
  colonia: string;
  cp: string;
  municipio: string;
  entidad: string;
  references?: string;
};

export class StoreError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status = 400, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function canonicalCheckout(lines: CartLine[], address: AddressInput, acceptedTotal: number) {
  const normalized = [...lines]
    .map((line) => ({ presentationId: line.presentationId, quantity: line.quantity }))
    .sort((a, b) => a.presentationId.localeCompare(b.presentationId));
  return JSON.stringify({ lines: normalized, address, acceptedTotal });
}

async function nextFolio(client: PoolClient): Promise<string> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const row = await client.query<{ last_value: number }>(
    `INSERT INTO folio_counters (day, last_value) VALUES ($1, 1)
     ON CONFLICT (day) DO UPDATE SET last_value = folio_counters.last_value + 1
     RETURNING last_value`,
    [day]
  );
  return `BEL-${day}-${String(row.rows[0].last_value).padStart(4, "0")}`;
}

export async function quoteCart(lines: CartLine[], cp: string) {
  if (!Array.isArray(lines) || lines.length === 0) throw new StoreError("El carrito está vacío.");
  const coverage = await lookupCoverage(cp);
  if (coverage.kind !== "available") throw new StoreError(coverage.message, coverage.kind === "error" ? 503 : 400);
  if (typeof coverage.feeCents !== "number") throw new StoreError("Estamos por confirmar el costo de envío para tu zona", 409);

  let subtotal = 0;
  const priced = [];
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      throw new StoreError("La cantidad de una línea no es válida.");
    }
    const presentation = await query<{
      id: string;
      name: string;
      sku: string;
      price_cents: number;
      status: string;
      article_id: string | null;
    }>("SELECT id, name, sku, price_cents, status, article_id FROM presentations WHERE id = $1", [line.presentationId]);
    const item = presentation.rows[0];
    if (!item || item.status !== "active") throw new StoreError("Una presentación ya no está disponible.");
    const article = item.article_id
      ? await query<{ name: string; status: string; photo_path: string | null }>(
          "SELECT name, status, photo_path FROM articles WHERE id = $1",
          [item.article_id]
        )
      : { rows: [{ name: item.name, status: "published", photo_path: null }] };
    if (article.rows[0] && !["published", "paused"].includes(article.rows[0].status) && article.rows[0].status !== "published") {
      // paused articles stay out of catalog; checkout requires published
    }
    if (article.rows[0]?.status !== "published") throw new StoreError("Un artículo ya no está publicado.");
    const lineTotal = item.price_cents * line.quantity;
    subtotal += lineTotal;
    priced.push({
      presentationId: item.id,
      sku: item.sku,
      presentationName: item.name,
      articleName: article.rows[0]?.name || item.name,
      photoPath: article.rows[0]?.photo_path || null,
      quantity: line.quantity,
      unitPriceCents: item.price_cents,
      lineTotalCents: lineTotal,
    });
  }
  const shippingEval = calculateShippingCents({
    subtotalCents: subtotal,
    baseFeeCents: coverage.feeCents,
    cp: coverage.cp,
    entidad: coverage.entidad,
  });
  return {
    lines: priced,
    subtotalCents: subtotal,
    baseShippingCents: coverage.feeCents,
    shippingCents: shippingEval.shippingCents,
    freeShippingApplied: shippingEval.freeShippingApplied,
    freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
    totalCents: subtotal + shippingEval.shippingCents,
    coverage,
  };
}

export async function createOrder(input: {
  lines: CartLine[];
  address: AddressInput;
  idempotencyKey: string;
  acceptedTotalCents: number;
  acceptedShippingCents: number;
  quotedPrices?: Record<string, number>;
}) {
  const key = String(input.idempotencyKey || "").trim();
  if (key.length < 8) throw new StoreError("Falta la clave de la compra.");
  const address = input.address;
  if (!address?.name || !address.email || !address.phone || !address.street || !address.exterior || !address.colonia) {
    throw new StoreError("Completa los datos de entrega.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) throw new StoreError("El correo no es válido.");
  if (!/^[0-9]{5}$/.test(address.cp)) throw new StoreError("El código postal del domicilio no es válido.");

  const hash = sha256(canonicalCheckout(input.lines, address, input.acceptedTotalCents));
  const existing = await query<{ id: string; folio: string; idempotency_hash: string; access_token_hash: string }>(
    "SELECT id, folio, idempotency_hash, access_token_hash FROM orders WHERE idempotency_key = $1",
    [key]
  );
  if (existing.rows[0]) {
    if (existing.rows[0].idempotency_hash !== hash) {
      throw new StoreError("Esta compra ya se envió con datos distintos.", 409);
    }
    return { replay: true, orderId: existing.rows[0].id, folio: existing.rows[0].folio, accessToken: null as string | null };
  }

  const quote = await quoteCart(input.lines, address.cp);
  if (
    quote.totalCents !== input.acceptedTotalCents ||
    quote.shippingCents !== input.acceptedShippingCents
  ) {
    throw new StoreError("El total cambió. Revisa el nuevo importe antes de continuar.", 409, {
      code: "price_changed",
      quote,
    });
  }
  if (input.quotedPrices) {
    for (const line of quote.lines) {
      if (input.quotedPrices[line.presentationId] !== undefined && input.quotedPrices[line.presentationId] !== line.unitPriceCents) {
        throw new StoreError("El precio de un producto cambió. Revisa el nuevo total antes de continuar.", 409, {
          code: "price_changed",
          quote,
        });
      }
    }
  }

  const coverage = await lookupCoverage(address.cp);
  if (coverage.kind === "pending_fee") {
    throw new StoreError(coverage.message, 409, { code: "coverage_changed" });
  }
  if (coverage.kind !== "available") {
    throw new StoreError("La zona de envío ya no está disponible.", 409, { code: "coverage_changed" });
  }
  if (address.entidad?.trim() && !sameEntidad(address.entidad, coverage.entidad)) {
    throw new StoreError("La entidad no coincide con la zona de este código postal.");
  }

  const accessToken = newToken();

  try {
    const created = await withTx(async (client) => {
      const replay = await client.query<{ id: string; folio: string; idempotency_hash: string }>(
        "SELECT id, folio, idempotency_hash FROM orders WHERE idempotency_key = $1 FOR UPDATE",
        [key]
      );
      if (replay.rows[0]) {
        if (replay.rows[0].idempotency_hash !== hash) throw new StoreError("Esta compra ya se envió con datos distintos.", 409);
        return { id: replay.rows[0].id, folio: replay.rows[0].folio, replay: true };
      }

      const needs = new Map<string, number>();
      const lineSnapshots: Array<Record<string, unknown>> = [];

      for (const line of input.lines) {
        const presentation = await client.query<{
          id: string;
          name: string;
          sku: string;
          price_cents: number;
          status: string;
          article_id: string | null;
        }>("SELECT id, name, sku, price_cents, status, article_id FROM presentations WHERE id = $1", [line.presentationId]);
        const item = presentation.rows[0];
        if (!item || item.status !== "active") throw new StoreError("Una presentación ya no está disponible.");
        const components = await client.query<{ article_id: string; quantity: number; name: string }>(
          `SELECT c.article_id, c.quantity, a.name
           FROM presentation_components c JOIN articles a ON a.id = c.article_id
           WHERE c.presentation_id = $1`,
          [item.id]
        );
        if (!components.rowCount) throw new StoreError("La presentación no tiene composición.");
        for (const component of components.rows) {
          needs.set(component.article_id, (needs.get(component.article_id) || 0) + component.quantity * line.quantity);
        }
        const articleName = item.article_id
          ? (await client.query<{ name: string; photo_path: string | null }>("SELECT name, photo_path FROM articles WHERE id = $1", [item.article_id])).rows[0]
          : { name: item.name, photo_path: null };
        lineSnapshots.push({
          presentationId: item.id,
          articleName: articleName?.name || item.name,
          presentationName: item.name,
          sku: item.sku,
          quantity: line.quantity,
          unitPriceCents: item.price_cents,
          lineTotalCents: item.price_cents * line.quantity,
          photoPath: articleName?.photo_path || null,
          components: components.rows,
        });
      }

      const articleIds = [...needs.keys()].sort();
      const warehouse = await client.query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
      const warehouseId = warehouse.rows[0].id;

      for (const articleId of articleIds) {
        await client.query(
          `INSERT INTO inventory (article_id, warehouse_id, physical, reserved, paid_to_prepare)
           VALUES ($1, $2, 0, 0, 0)
           ON CONFLICT (article_id, warehouse_id) DO NOTHING`,
          [articleId, warehouseId]
        );
      }

      const locked = await client.query<{
        article_id: string;
        physical: number;
        reserved: number;
        paid_to_prepare: number;
      }>(
        `SELECT article_id, physical, reserved, paid_to_prepare
         FROM inventory
         WHERE warehouse_id = $1 AND article_id = ANY($2::uuid[])
         ORDER BY article_id
         FOR UPDATE`,
        [warehouseId, articleIds]
      );

      const byId = new Map(locked.rows.map((row) => [row.article_id, row]));
      for (const line of lineSnapshots) {
        const components = line.components as Array<{ article_id: string; quantity: number; name: string }>;
        for (const component of components) {
          const stock = byId.get(component.article_id);
          const available = stock ? stock.physical - stock.reserved - stock.paid_to_prepare : 0;
          const required = component.quantity * Number(line.quantity);
          const already = needs.get(component.article_id) || 0;
          if (available < already) {
            throw new StoreError(
              `No hay existencias suficientes para ${String(line.presentationName)}. Ajusta la cantidad de esa línea.`,
              409,
              { code: "insufficient", presentation: line.presentationName, article: component.name, available }
            );
          }
          void required;
        }
      }

      for (const articleId of articleIds) {
        const stock = byId.get(articleId);
        const available = stock ? stock.physical - stock.reserved - stock.paid_to_prepare : 0;
        const need = needs.get(articleId) || 0;
        if (available < need) {
          const name = (await client.query<{ name: string }>("SELECT name FROM articles WHERE id = $1", [articleId])).rows[0]?.name;
          throw new StoreError(`No hay existencias suficientes de ${name || "un artículo"}. Ajusta las cantidades.`, 409, {
            code: "insufficient",
            articleId,
          });
        }
      }

      // Revalidate prices inside the transaction
      let subtotal = 0;
      for (const line of lineSnapshots) {
        const current = await client.query<{ price_cents: number; status: string }>(
          "SELECT price_cents, status FROM presentations WHERE id = $1",
          [line.presentationId]
        );
        if (current.rows[0]?.status !== "active" || current.rows[0].price_cents !== line.unitPriceCents) {
          throw new StoreError("El precio de un producto cambió. Revisa el nuevo total antes de continuar.", 409, {
            code: "price_changed",
          });
        }
        subtotal += Number(line.lineTotalCents);
      }
      const zone = await client.query<{
        cp: string;
        entidad: string;
        municipio: string;
        fee_cents: number | null;
        status: string;
      }>(
        "SELECT cp, entidad, municipio, fee_cents, status FROM coverage_zones WHERE cp = $1 FOR SHARE",
        [address.cp]
      );
      const decision = decideCoverage(zone.rows[0]);
      if (decision.kind === "pending_fee") {
        throw new StoreError(decision.message, 409, { code: "coverage_changed" });
      }
      if (decision.kind !== "available") {
        throw new StoreError("La zona de envío ya no está disponible.", 409, { code: "coverage_changed" });
      }
      const shippingEval = calculateShippingCents({
        subtotalCents: subtotal,
        baseFeeCents: decision.feeCents,
        cp: decision.cp,
        entidad: decision.entidad,
      });
      const shipping = shippingEval.shippingCents;
      const total = subtotal + shipping;
      if (total !== input.acceptedTotalCents || shipping !== input.acceptedShippingCents) {
        throw new StoreError("El total cambió. Revisa el nuevo importe antes de continuar.", 409, {
          code: "price_changed",
          quote: {
            subtotalCents: subtotal,
            baseShippingCents: decision.feeCents,
            shippingCents: shipping,
            freeShippingApplied: shippingEval.freeShippingApplied,
            totalCents: total,
          },
        });
      }

      const folio = await nextFolio(client);
      const order = await client.query<{ id: string }>(
        `INSERT INTO orders (
          folio, access_token_hash, idempotency_key, idempotency_hash,
          customer_name, customer_email, customer_phone, street, exterior_number, interior_number,
          colonia, cp, municipio, entidad, references_text,
          subtotal_cents, shipping_cents, total_cents, snapshot
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        RETURNING id`,
        [
          folio,
          hashToken(accessToken),
          key,
          hash,
          address.name.trim(),
          address.email.trim().toLowerCase(),
          address.phone.trim(),
          address.street.trim(),
          address.exterior.trim(),
          address.interior?.trim() || null,
          address.colonia.trim(),
          address.cp,
          address.municipio.trim(),
          address.entidad.trim(),
          address.references?.trim() || null,
          subtotal,
          shipping,
          total,
          JSON.stringify({ lines: lineSnapshots, address, shipping, subtotal, total }),
        ]
      );
      const orderId = order.rows[0].id;
      for (const line of lineSnapshots) {
        await client.query(
          `INSERT INTO order_lines (
            order_id, presentation_id, article_name, presentation_name, sku, quantity,
            unit_price_cents, line_total_cents, photo_path, components
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            orderId,
            line.presentationId,
            line.articleName,
            line.presentationName,
            line.sku,
            line.quantity,
            line.unitPriceCents,
            line.lineTotalCents,
            line.photoPath,
            JSON.stringify(line.components),
          ]
        );
      }
      for (const articleId of articleIds) {
        const need = needs.get(articleId) || 0;
        await client.query(
          `UPDATE inventory
           SET reserved = reserved + $3, version = version + 1
           WHERE article_id = $1 AND warehouse_id = $2`,
          [articleId, warehouseId, need]
        );
        await client.query(
          "INSERT INTO order_allocations (order_id, article_id, quantity) VALUES ($1, $2, $3)",
          [orderId, articleId, need]
        );
        await client.query(
          `INSERT INTO inventory_movements (
            article_id, warehouse_id, kind, previous_physical, new_physical, delta, reason, actor_email
          )
          SELECT $1, $2, 'reserva', physical, physical, 0, $3, 'checkout'
          FROM inventory WHERE article_id = $1 AND warehouse_id = $2`,
          [articleId, warehouseId, `Reserva ${folio}`]
        );
      }
      return { id: orderId, folio, replay: false };
    });

    if (!created.replay) {
      await queueOrderEmail(
        created.id,
        "pedido_recibido",
        address.email.trim().toLowerCase(),
        `Recibimos tu pedido ${created.folio}`,
        `Recibimos tu pedido. Te avisaremos por correo cuando puedas pagarlo.\n\nFolio: ${created.folio}\nTotal: $${(input.acceptedTotalCents / 100).toFixed(2)} MXN\n\nConsulta tu pedido:\n${storeUrl()}/pedido/${accessToken}\n\nBelicona`
      );
    }

    return { replay: created.replay, orderId: created.id, folio: created.folio, accessToken: created.replay ? null : accessToken };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "23505") {
      const again = await query<{ id: string; folio: string; idempotency_hash: string }>(
        "SELECT id, folio, idempotency_hash FROM orders WHERE idempotency_key = $1",
        [key]
      );
      if (again.rows[0]?.idempotency_hash === hash) {
        return { replay: true, orderId: again.rows[0].id, folio: again.rows[0].folio, accessToken: null };
      }
      throw new StoreError("Esta compra ya se envió con datos distintos.", 409);
    }
    throw error;
  }
}

export async function orderByToken(token: string) {
  const row = await query<import("./orderView").OrderRow>(
    "SELECT * FROM orders WHERE access_token_hash = $1",
    [hashToken(token)]
  );
  return row.rows[0] || null;
}

export async function orderLines(orderId: string) {
  const rows = await query("SELECT * FROM order_lines WHERE order_id = $1 ORDER BY presentation_name", [orderId]);
  return rows.rows;
}

export async function packingList(orderId: string) {
  const rows = await query<{ article_id: string; quantity: number; name: string; unit_label: string }>(
    `SELECT a.article_id, a.quantity, ar.name, ar.unit_label
     FROM order_allocations a JOIN articles ar ON ar.id = a.article_id
     WHERE a.order_id = $1
     ORDER BY ar.name`,
    [orderId]
  );
  return rows.rows;
}
