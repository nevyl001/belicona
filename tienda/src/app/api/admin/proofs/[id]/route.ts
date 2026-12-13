import { requireAdmin } from "@/lib/http";
import { query } from "@/lib/db";
import { mimeFromPath, readPrivateFile } from "@/lib/storage";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const { id } = await context.params;
  const proof = await query<{ file_path: string; mime: string }>("SELECT file_path, mime FROM payment_proofs WHERE id = $1", [id]);
  if (!proof.rows[0]) return new Response("No encontrado", { status: 404 });
  const buffer = await readPrivateFile(proof.rows[0].file_path);
  return new Response(buffer, {
    headers: {
      "Content-Type": proof.rows[0].mime || mimeFromPath(proof.rows[0].file_path),
      "Cache-Control": "private, no-store",
    },
  });
}
