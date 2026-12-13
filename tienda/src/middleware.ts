import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/admin")) return NextResponse.next();
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/crear-contrasena") ||
    pathname.startsWith("/admin/restablecer")
  ) {
    return NextResponse.next();
  }
  if (!request.cookies.get("belicona_admin")?.value) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*"] };
