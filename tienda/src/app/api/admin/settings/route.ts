import { requireAdmin, json } from "@/lib/http";
import { query } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const row = await query("SELECT value FROM store_settings WHERE key = 'payment_confirmed_message'");
  return json({ paymentConfirmedMessage: row.rows[0]?.value || "" });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.admin) return auth.response;
  const body = await request.json().catch(() => ({}));
  const value = String(body.paymentConfirmedMessage || "").trim();
  if (value.length < 10) return json({ error: "El mensaje es demasiado corto." }, 400);
  await query(
    `INSERT INTO store_settings (key, value) VALUES ('payment_confirmed_message', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [value]
  );
  return json({ ok: true });
}
