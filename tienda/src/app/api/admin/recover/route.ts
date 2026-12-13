import { NextResponse } from "next/server";
import { requestRecovery } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const message = await requestRecovery(String(body.email || ""));
  return NextResponse.json({ ok: true, message });
}
