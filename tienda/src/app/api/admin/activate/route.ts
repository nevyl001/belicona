import { NextResponse } from "next/server";
import { requestActivation } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const message = await requestActivation(String(body.email || ""));
  return NextResponse.json({ ok: true, message });
}
