import { inspectToken } from "@/lib/auth";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  const purpose = url.searchParams.get("purpose") === "recover" ? "recover" : "activate";
  const result = await inspectToken(token, purpose);
  return json(result);
}
