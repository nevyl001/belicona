import { lookupCoverage } from "@/lib/coverage";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const result = await lookupCoverage(body.cp);
  const status = result.kind === "error" ? 503 : 200;
  const response = json(result, status);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
