import { requireAdmin, json } from "@/lib/http";
import { query, withTx } from "@/lib/db";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sku = String(body.sku || "").trim().toUpperCase();
  const name = String(body.name || "").trim();
  const priceCents = Number(body.priceCents);
  const articleId = body.articleId ? String(body.articleId) : null;
  const components = Array.isArray(body.components) ? body.components : [];
  if (!sku || !name) return json({ error: "SKU y nombre son obligatorios." }, 400);
  if (!Number.isInteger(priceCents) || priceCents < 0) return json({ error: "El precio debe estar en centavos enteros." }, 400);
  if (!components.length) return json({ error: "Define la composición de la presentación." }, 400);
  for (const component of components) {
    if (!component.articleId || !Number.isInteger(component.quantity) || component.quantity < 1) {
      return json({ error: "Cada componente necesita artículo y cantidad entera." }, 400);
    }
  }
  try {
    const created = await withTx(async (client) => {
      const row = await client.query(
        `INSERT INTO presentations (article_id, sku, name, price_cents, status)
         VALUES ($1, $2, $3, $4, 'draft') RETURNING *`,
        [articleId, sku, name, priceCents]
      );
      for (const component of components) {
        await client.query(
          "INSERT INTO presentation_components (presentation_id, article_id, quantity) VALUES ($1, $2, $3)",
          [row.rows[0].id, component.articleId, component.quantity]
        );
      }
      return row.rows[0];
    });
    return json({ presentation: created });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "23505") {
      return json({ error: "Ese SKU ya existe." }, 409);
    }
    throw error;
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return json({ error: "Falta la presentación." }, 400);
  if (body.priceCents !== undefined && (!Number.isInteger(body.priceCents) || body.priceCents < 0)) {
    return json({ error: "El precio debe estar en centavos enteros." }, 400);
  }
  if (body.status && !["draft", "active", "paused", "archived"].includes(body.status)) {
    return json({ error: "Estado inválido." }, 400);
  }
  const updated = await query(
    `UPDATE presentations
     SET price_cents = COALESCE($2, price_cents),
         name = COALESCE($3, name),
         status = COALESCE($4, status),
         updated_at = now()
     WHERE id = $1 RETURNING *`,
    [id, body.priceCents ?? null, body.name ?? null, body.status ?? null]
  );
  if (!updated.rowCount) return json({ error: "Presentación no encontrada." }, 404);
  return json({ presentation: updated.rows[0] });
}
