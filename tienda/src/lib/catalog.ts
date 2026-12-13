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

export async function publicCatalog(): Promise<CatalogArticle[]> {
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
