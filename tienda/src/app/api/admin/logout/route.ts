import { NextResponse } from "next/server";
import { logout, SESSION_COOKIE } from "@/lib/auth";

export async function POST(request: Request) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`));
  await logout(match ? decodeURIComponent(match[1]) : undefined);
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ name: SESSION_COOKIE, value: "", path: "/", maxAge: 0 });
  return response;
}
