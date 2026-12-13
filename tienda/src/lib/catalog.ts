import { query } from "./db";

export type CatalogPresentation = {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  available: number;
  soldOut: boolean;
};

export type CatalogArticle = {
  id: string;
  name: string;
  description: string;
  photoPath: string | null;
  unitLabel: string;
  presentations: CatalogPresentation[];
};

export async function presentationAvailability(presentationId: string): Promise<number> {
  const components = await query<{ article_id: string; quantity: number }>(
    "SELECT article_id, quantity FROM presentation_components WHERE presentation_id = $1",
    [presentationId]
  );
  if (!components.rowCount) return 0;
  let available = Number.POSITIVE_INFINITY;
  for (const component of components.rows) {
    const stock = await query<{ physical: number; reserved: number; paid_to_prepare: number }>(
      `SELECT i.physical, i.reserved, i.paid_to_prepare
       FROM inventory i
       JOIN warehouses w ON w.id = i.warehouse_id
       WHERE i.article_id = $1 AND w.code = 'aldana'`,
      [component.article_id]
    );
    const row = stock.rows[0];
    const units = row ? row.physical - row.reserved - row.paid_to_prepare : 0;
    available = Math.min(available, Math.floor(Math.max(units, 0) / component.quantity));
  }
  return Number.isFinite(available) ? available : 0;
}

let previewPricingSynced = false;

async function ensurePreviewPricingOnce(): Promise<void> {
  if (previewPricingSynced) return;
  if (process.env.VERCEL_ENV !== "preview" && process.env.PREVIEW_MAILBOX !== "1") {
    previewPricingSynced = true;
    return;
  }
  try {
    await query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const already = await query("SELECT 1 FROM schema_migrations WHERE id = $1", [
      "20261213_preview_pricing_240",
    ]);
    if (!already.rowCount) {
      await query("UPDATE presentations SET price_cents = 24000 WHERE sku = 'PREV-MAR-6' AND price_cents = 18000");
      await query("UPDATE presentations SET price_cents = 45600 WHERE sku = 'PREV-MAR-12' AND price_cents = 34000");
      await query("UPDATE presentations SET price_cents = 86400 WHERE sku = 'PREV-MAR-24' AND price_cents = 64000");
      await query(
        `UPDATE inventory i
         SET physical = GREATEST(i.physical, i.reserved + i.paid_to_prepare + 72)
         FROM articles a, warehouses w
         WHERE i.article_id = a.id
           AND i.warehouse_id = w.id
           AND w.code = 'aldana'
           AND a.name = 'Maracuyá Preview'
           AND i.physical > 0`
      );
      await query(
        "INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING",
        ["20261213_preview_pricing_240"]
      );
    }
    previewPricingSynced = true;
  } catch {
    // Allow retry on transient DB error
  }
}

export async function publicCatalog(): Promise<CatalogArticle[]> {
  await ensurePreviewPricingOnce();
  const articles = await query<{
    id: string;
    name: string;
    description: string;
    photo_path: string | null;
    unit_label: string;
  }>(
    `SELECT id, name, description, photo_path, unit_label
     FROM articles
     WHERE status = 'published'
     ORDER BY name`
  );
  const result: CatalogArticle[] = [];
  for (const article of articles.rows) {
    const presentations = await query<{ id: string; sku: string; name: string; price_cents: number }>(
      `SELECT DISTINCT p.id, p.sku, p.name, p.price_cents
       FROM presentations p
       JOIN presentation_components c ON c.presentation_id = p.id
       WHERE p.status = 'active'
         AND (
           p.article_id = $1
           OR c.article_id = $1
         )
       ORDER BY p.price_cents, p.name`,
      [article.id]
    );
    const mapped: CatalogPresentation[] = [];
    for (const presentation of presentations.rows) {
      const available = await presentationAvailability(presentation.id);
      mapped.push({
        id: presentation.id,
        sku: presentation.sku,
        name: presentation.name,
        priceCents: presentation.price_cents,
        available,
        soldOut: available < 1,
      });
    }
    if (mapped.length) {
      result.push({
        id: article.id,
        name: article.name,
        description: article.description,
        photoPath: article.photo_path,
        unitLabel: article.unit_label,
        presentations: mapped,
      });
    }
  }
  return result;
}

export function publicPhotoUrl(photoPath: string | null): string | null {
  if (!photoPath) return null;
  if (photoPath.startsWith("/")) return photoPath;
  return `/api/media/${photoPath.split("/").map(encodeURIComponent).join("/")}`;
}
