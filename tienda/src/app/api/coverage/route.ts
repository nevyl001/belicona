import { lookupCoverage } from "@/lib/coverage";
import { json } from "@/lib/http";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const result = await lookupCoverage(String(body.cp || ""));
  const status = result.kind === "error" ? 503 : 200;
  return json(result, status);
}
