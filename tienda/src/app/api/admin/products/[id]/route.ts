import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";
import { detectMime, PHOTO_MAX_BYTES, savePrivateFile } from "@/lib/storage";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const { id } = await context.params;
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("photo");
    if (!file || typeof file === "string") return json({ error: "Falta la foto." }, 400);
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > PHOTO_MAX_BYTES) return json({ error: "La foto supera 6 MB." }, 400);
    const mime = detectMime(buffer, file.type);
    if (!mime || mime === "application/pdf") return json({ error: "La foto debe ser JPG, PNG o WEBP." }, 400);
    const photoPath = await savePrivateFile("photos", buffer, mime);
    const updated = await query("UPDATE articles SET photo_path = $2, updated_at = now() WHERE id = $1 RETURNING *", [id, photoPath]);
    return json({ article: updated.rows[0] });
  }
  const body = await request.json().catch(() => ({}));
  const fields: string[] = [];
  const values: unknown[] = [id];
  for (const [key, column] of [
    ["name", "name"],
    ["description", "description"],
    ["status", "status"],
  ] as const) {
    if (body[key] !== undefined) {
      values.push(body[key]);
      fields.push(`${column} = $${values.length}`);
    }
  }
  if (body.status && !["draft", "published", "paused", "archived"].includes(body.status)) {
    return json({ error: "Estado inválido." }, 400);
  }
  if (!fields.length) return json({ error: "Nada que actualizar." }, 400);
  const updated = await query(
    `UPDATE articles SET ${fields.join(", ")}, updated_at = now() WHERE id = $1 RETURNING *`,
    values
  );
  if (!updated.rowCount) return json({ error: "Artículo no encontrado." }, 404);
  return json({ article: updated.rows[0] });
}
