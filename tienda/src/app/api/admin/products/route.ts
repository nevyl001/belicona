import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";
import { detectMime, PHOTO_MAX_BYTES, savePrivateFile } from "@/lib/storage";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const articles = await query("SELECT * FROM articles WHERE status <> 'archived' ORDER BY updated_at DESC");
  const presentations = await query(
    `SELECT p.*, coalesce(json_agg(json_build_object('articleId', c.article_id, 'quantity', c.quantity)) FILTER (WHERE c.article_id IS NOT NULL), '[]') AS components
     FROM presentations p
     LEFT JOIN presentation_components c ON c.presentation_id = p.id
     WHERE p.status <> 'archived'
     GROUP BY p.id
     ORDER BY p.updated_at DESC`
  );
  return json({ articles: articles.rows, presentations: presentations.rows });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const name = String(form.get("name") || "").trim();
    const description = String(form.get("description") || "").trim();
    const unitKind = String(form.get("unitKind") || "lata") === "pieza" ? "pieza" : "lata";
    if (name.length < 2) return json({ error: "El nombre es obligatorio." }, 400);
    let photoPath: string | null = null;
    const file = form.get("photo");
    if (file && typeof file !== "string") {
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.length > PHOTO_MAX_BYTES) return json({ error: "La foto supera 6 MB." }, 400);
      const mime = detectMime(buffer, file.type);
      if (!mime || mime === "application/pdf") return json({ error: "La foto debe ser JPG, PNG o WEBP." }, 400);
      photoPath = await savePrivateFile("photos", buffer, mime);
    }
    const created = await query(
      `INSERT INTO articles (name, description, photo_path, unit_kind, unit_label, status)
       VALUES ($1, $2, $3, $4, $5, 'draft') RETURNING *`,
      [name, description, photoPath, unitKind, unitKind === "pieza" ? "pieza" : "lata"]
    );
    const article = created.rows[0];
    const warehouse = await query<{ id: string }>("SELECT id FROM warehouses WHERE code = 'aldana'");
    await query(
      `INSERT INTO inventory (article_id, warehouse_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [article.id, warehouse.rows[0].id]
    );
    return json({ article });
  }
  return json({ error: "Envía el artículo como formulario." }, 400);
}
