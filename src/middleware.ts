import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth/server";

let cachedMiddleware:
  | ((request: NextRequest) => Promise<NextResponse<unknown>>)
  | null = null;

function getAuthMiddleware() {
  if (!cachedMiddleware) {
    cachedMiddleware = getAuth().middleware({
      loginUrl: "/auth/sign-in",
      publicRoutes: [
        "/auth/sign-in",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/view",
        "/api/public/unlock",
        "/api/public/lock",
        "/api/public/bookings",
        "/api/health",
        "/manifest.webmanifest",
        "/sw.js",
        "/offline.html",
        "/favicon.svg",
        "/icons",
      ],
    });
  }
  return cachedMiddleware;
}

export default async function middleware(request: NextRequest) {
  const response = await getAuthMiddleware()(request);
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/") &&
    !pathname.startsWith("/api/auth") &&
    pathname !== "/api/health" &&
    response.status >= 300 &&
    response.status < 400
  ) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
