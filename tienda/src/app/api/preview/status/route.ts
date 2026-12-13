import { NextResponse } from "next/server";
import { isPreviewMailboxConfigured } from "@/lib/mail";

export async function GET() {
  return NextResponse.json({ enabled: isPreviewMailboxConfigured() });
}
