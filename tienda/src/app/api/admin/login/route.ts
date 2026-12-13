import { NextResponse } from "next/server";
import { login, sessionCookie } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const result = await login(String(body.email || ""), String(body.password || ""));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(sessionCookie(result.session));
  return response;
}
