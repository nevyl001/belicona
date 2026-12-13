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

let previewCatalogSynced = false;

const PREVIEW_FLAVOR_SEEDS = [
  {
    lookupNames: ["Maracuyá Preview", "Belicona Maracuyá"],
    name: "Maracuyá Preview",
    description:
      "Destilado 100% de agave azul infusionado con pulpa natural de maracuyá. Cítrica, intensa y lista para tomar bien fría.",
    photoPath: "/productos/m1.webp",
    prefix: "PREV-MAR",
    label: "maracuyá",
  },
  {
    lookupNames: ["Belicona Pepino-Limón"],
    name: "Belicona Pepino-Limón",
    description:
      "Destilado 100% de agave azul con pepino fresco y limón natural. Refrescante, herbal y ligera desde el primer sorbo.",
    photoPath: "/productos/p2.webp",
    prefix: "PREV-PEP",
    label: "pepino-limón",
  },
  {
    lookupNames: ["Belicona Cantarito"],
    name: "Belicona Cantarito",
    description:
      "Inspirado en la tradición mexicana con pulpa de toronja, naranja y limón natural sobre destilado 100% de agave azul.",
    photoPath: "/productos/c1.webp",
    prefix: "PREV-CAN",
    label: "cantarito",
  },
  {
    lookupNames: ["Belicona Piña-Coco Edición Limitada"],
    name: "Belicona Piña-Coco Edición Limitada",
    description:
      "Edición limitada tropical con mezcla de piña madura y crema suave de coco balanceada con destilado 100% de agave azul.",
    photoPath: "/productos/pina-coco.webp",
    prefix: "PREV-PIN",
    label: "piña-coco",
  },
];

async function ensurePreviewPricingOnce(): Promise<void> {
  if (previewCatalogSynced) return;
  if (process.env.VERCEL_ENV !== "preview" && process.env.PREVIEW_MAILBOX !== "1") {
    previewCatalogSynced = true;
    return;
  }
  try {
    await query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const already = await query("SELECT 1 FROM schema_migrations WHERE id = $1", [
      "20261213_preview_all_flavors_v3",
    ]);
    if (!already.rowCount) {
      const wh = await query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana' LIMIT 1");
      const warehouseId = wh.rows[0]?.id;
      if (warehouseId) {
        for (const flavor of PREVIEW_FLAVOR_SEEDS) {
          const existing = await query<{ id: string }>(
            "SELECT id FROM articles WHERE name = ANY($1::text[]) LIMIT 1",
            [flavor.lookupNames]
          );
          let articleId = existing.rows[0]?.id;
          if (!articleId) {
            const created = await query<{ id: string }>(
              `INSERT INTO articles (name, description, photo_path, unit_kind, unit_label, status)
               VALUES ($1, $2, $3, 'lata', 'lata', 'published') RETURNING id`,
              [flavor.name, flavor.description, flavor.photoPath]
            );
            articleId = created.rows[0].id;
          } else {
            await query("UPDATE articles SET photo_path = $2 WHERE id = $1 AND status = 'published'", [
              articleId,
              flavor.photoPath,
            ]);
          }

          await query(
            `INSERT INTO inventory (article_id, warehouse_id, physical, reserved, paid_to_prepare)
             VALUES ($1, $2, 96, 0, 0)
             ON CONFLICT (article_id, warehouse_id) DO UPDATE
             SET physical = CASE
               WHEN inventory.physical > 0 THEN GREATEST(inventory.physical, inventory.reserved + inventory.paid_to_prepare + 72)
               ELSE inventory.physical
             END`,
            [articleId, warehouseId]
          );

          const packs: Array<[string, string, number, number]> = [
            [`${flavor.prefix}-6`, `Six de ${flavor.label}`, 24000, 6],
            [`${flavor.prefix}-12`, `Caja de 12 ${flavor.label}`, 45600, 12],
            [`${flavor.prefix}-24`, `Caja de 24 ${flavor.label}`, 86400, 24],
          ];
          for (const [sku, packName, price, qty] of packs) {
            const found = await query<{ id: string }>("SELECT id FROM presentations WHERE sku = $1", [sku]);
            let id = found.rows[0]?.id;
            if (!id) {
              const createdPres = await query<{ id: string }>(
                `INSERT INTO presentations (article_id, sku, name, price_cents, status)
                 VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
                [articleId, sku, packName, price]
              );
              id = createdPres.rows[0].id;
              await query(
                "INSERT INTO presentation_components (presentation_id, article_id, quantity) VALUES ($1, $2, $3)",
                [id, articleId, qty]
              );
            } else {
              await query("UPDATE presentations SET price_cents = $2 WHERE id = $1", [id, price]);
            }
          }
        }
      }
      await query("INSERT INTO schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", [
        "20261213_preview_all_flavors_v3",
      ]);
    }
    previewCatalogSynced = true;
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
