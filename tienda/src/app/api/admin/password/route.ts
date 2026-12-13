import { NextResponse } from "next/server";
import { sessionCookie, setPasswordWithToken } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const purpose = body.purpose === "recover" ? "recover" : "activate";
  const result = await setPasswordWithToken(
    String(body.token || ""),
    purpose,
    String(body.password || ""),
    String(body.confirm || "")
  );
  if (!result.ok) return NextResponse.json({ error: result.error, reason: result.reason }, { status: 400 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(sessionCookie(result.session));
  return response;
}
