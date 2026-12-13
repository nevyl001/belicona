import { NextResponse } from "next/server";
import { currentAdmin, SESSION_COOKIE } from "./auth";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function requireAdmin(request: Request) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`));
  const token = match ? decodeURIComponent(match[1]) : null;
  const admin = await currentAdmin(token);
  if (!admin) return { admin: null, response: json({ error: "No autorizado" }, 401) };
  return { admin, response: null };
}
