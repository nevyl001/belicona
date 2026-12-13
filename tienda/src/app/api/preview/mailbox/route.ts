import { query } from "@/lib/db";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  if (process.env.PREVIEW_MAILBOX !== "1" && !process.env.VERCEL) {
    return json({ error: "No disponible" }, 404);
  }
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  if (!process.env.PREVIEW_MAILBOX_TOKEN || token !== process.env.PREVIEW_MAILBOX_TOKEN) {
    return json({ error: "No autorizado" }, 401);
  }
  const rows = await query(
    "SELECT id, recipient, subject, body, created_at FROM preview_mailbox ORDER BY created_at DESC LIMIT 50"
  );
  return json({ messages: rows.rows });
}
