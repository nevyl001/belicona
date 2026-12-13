import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const email = (process.env.PREVIEW_OWNER_EMAIL || "christiancastellanosmx@gmail.com").trim().toLowerCase();
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || "") ? undefined : { rejectUnauthorized: false },
});
await client.connect();

await client.query(
  `INSERT INTO admin_permissions (email, role, status)
   VALUES ($1, 'owner', 'authorized')
   ON CONFLICT (email) DO UPDATE SET role = 'owner', updated_at = now()`,
  [email]
);

const existing = await client.query("SELECT id FROM articles WHERE name = $1", ["Maracuyá Preview"]);
let articleId = existing.rows[0]?.id;
if (!articleId) {
  const created = await client.query(
    `INSERT INTO articles (name, description, photo_path, unit_kind, unit_label, status)
     VALUES ($1, $2, $3, 'lata', 'lata', 'published') RETURNING id`,
    ["Maracuyá Preview", "Lata de maracuyá para la preview de la tienda oficial.", "/productos/m1.webp"]
  );
  articleId = created.rows[0].id;
}

const warehouse = await client.query("SELECT id FROM warehouses WHERE code = 'aldana'");
await client.query(
  `INSERT INTO inventory (article_id, warehouse_id, physical, reserved, paid_to_prepare)
   VALUES ($1, $2, 96, 0, 0)
   ON CONFLICT (article_id, warehouse_id) DO UPDATE
   SET physical = GREATEST(inventory.physical, inventory.reserved + inventory.paid_to_prepare + 72)`,
  [articleId, warehouse.rows[0].id]
);

const packs = [
  ["PREV-MAR-6", "Six de maracuyá", 24000, 6],
  ["PREV-MAR-12", "Caja de 12 maracuyá", 45600, 12],
  ["PREV-MAR-24", "Caja de 24 maracuyá", 86400, 24],
];
for (const [sku, name, price, qty] of packs) {
  const found = await client.query("SELECT id FROM presentations WHERE sku = $1", [sku]);
  let id = found.rows[0]?.id;
  if (!id) {
    const created = await client.query(
      `INSERT INTO presentations (article_id, sku, name, price_cents, status)
       VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
      [articleId, sku, name, price]
    );
    id = created.rows[0].id;
    await client.query(
      "INSERT INTO presentation_components (presentation_id, article_id, quantity) VALUES ($1, $2, $3)",
      [id, articleId, qty]
    );
  } else {
    await client.query("UPDATE presentations SET status = 'active', price_cents = $2 WHERE id = $1", [id, price]);
  }
}

await client.query(
  `INSERT INTO coverage_zones (cp, entidad, municipio, fee_cents, status, updated_by)
   VALUES ('02000', 'Ciudad de México', 'Azcapotzalco', 5000, 'activo', 'preview-seed')
   ON CONFLICT (cp) DO UPDATE SET fee_cents = 5000, status = 'activo', updated_at = now()`,
);

await client.end();
console.log("Preview sembrada para", email);
void fs;
void path;
