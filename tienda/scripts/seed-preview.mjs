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

const warehouse = await client.query("SELECT id FROM warehouses WHERE code = 'aldana'");
const warehouseId = warehouse.rows[0].id;

const flavors = [
  {
    lookupNames: ["Maracuyá Preview", "Belicona Maracuyá"],
    name: "Maracuyá Preview",
    description: "Destilado 100% de agave azul infusionado con pulpa natural de maracuyá. Cítrica, intensa y lista para tomar bien fría.",
    photoPath: "/productos/m1.webp",
    prefix: "PREV-MAR",
    label: "maracuyá",
  },
  {
    lookupNames: ["Belicona Pepino-Limón"],
    name: "Belicona Pepino-Limón",
    description: "Destilado 100% de agave azul con pepino fresco y limón natural. Refrescante, herbal y ligera desde el primer sorbo.",
    photoPath: "/productos/p2.webp",
    prefix: "PREV-PEP",
    label: "pepino-limón",
  },
  {
    lookupNames: ["Belicona Cantarito"],
    name: "Belicona Cantarito",
    description: "Inspirado en la tradición mexicana con pulpa de toronja, naranja y limón natural sobre destilado 100% de agave azul.",
    photoPath: "/productos/c1.webp",
    prefix: "PREV-CAN",
    label: "cantarito",
  },
  {
    lookupNames: ["Belicona Piña-Coco Edición Limitada"],
    name: "Belicona Piña-Coco Edición Limitada",
    description: "Edición limitada tropical con mezcla de piña madura y crema suave de coco balanceada con destilado 100% de agave azul.",
    photoPath: "/productos/pina-coco.webp",
    prefix: "PREV-PIN",
    label: "piña-coco",
  },
];

for (const flavor of flavors) {
  const existing = await client.query(
    "SELECT id FROM articles WHERE name = ANY($1::text[]) LIMIT 1",
    [flavor.lookupNames]
  );
  let articleId = existing.rows[0]?.id;
  if (!articleId) {
    const created = await client.query(
      `INSERT INTO articles (name, description, photo_path, unit_kind, unit_label, status)
       VALUES ($1, $2, $3, 'lata', 'lata', 'published') RETURNING id`,
      [flavor.name, flavor.description, flavor.photoPath]
    );
    articleId = created.rows[0].id;
  } else {
    await client.query(
      "UPDATE articles SET status = 'published', photo_path = $2 WHERE id = $1",
      [articleId, flavor.photoPath]
    );
  }

  await client.query(
    `INSERT INTO inventory (article_id, warehouse_id, physical, reserved, paid_to_prepare)
     VALUES ($1, $2, 96, 0, 0)
     ON CONFLICT (article_id, warehouse_id) DO UPDATE
     SET physical = GREATEST(inventory.physical, inventory.reserved + inventory.paid_to_prepare + 72)`,
    [articleId, warehouseId]
  );

  const packs = [
    [`${flavor.prefix}-6`, `Six de ${flavor.label}`, 24000, 6],
    [`${flavor.prefix}-12`, `Caja de 12 ${flavor.label}`, 45600, 12],
    [`${flavor.prefix}-24`, `Caja de 24 ${flavor.label}`, 86400, 24],
  ];

  for (const [sku, packName, price, qty] of packs) {
    const found = await client.query("SELECT id FROM presentations WHERE sku = $1", [sku]);
    let id = found.rows[0]?.id;
    if (!id) {
      const created = await client.query(
        `INSERT INTO presentations (article_id, sku, name, price_cents, status)
         VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
        [articleId, sku, packName, price]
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
}

await client.query(
  `INSERT INTO coverage_zones (cp, entidad, municipio, fee_cents, status, updated_by)
   VALUES ('02000', 'Ciudad de México', 'Azcapotzalco', 5000, 'activo', 'preview-seed')
   ON CONFLICT (cp) DO UPDATE SET fee_cents = 5000, status = 'activo', updated_at = now()`
);

await client.end();
console.log("Preview sembrada para", email);
