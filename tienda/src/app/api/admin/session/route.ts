import { requireAdmin, json } from "@/lib/http";

export async function GET(request: Request) {
  const { admin, response } = await requireAdmin(request);
  if (!admin) return response;
  return json({ email: admin.email, role: admin.role });
}
