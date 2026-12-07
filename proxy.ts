import { NextResponse, type NextRequest } from "next/server";
import { apiRequestRefusal, browserOnlyMode } from "./src/server/desktop-access.ts";
import { REMOTE_LOGIN_PATH, remoteAuthorized, remoteToken } from "./src/server/remote-access.ts";

/** Protects API methods, including SSE and spending/settings routes. The one
 * streamed document route enforces the identical all-method request policy
 * inside its handler, avoiding Next's silently truncated Proxy body clone.
 * No public callback or worker bypass: legitimate self-HTTP still needs the capability.
 *
 * Pages: only remote access (LH_REMOTE_TOKEN, browser-only mode) gates them —
 * an unsigned-in visitor is sent to the sign-in form. Pages server-render
 * records (settings, graph), so they must not render for a stranger either. */
export function proxy(request: NextRequest) {
	const { pathname } = request.nextUrl;
	if (pathname !== "/api" && !pathname.startsWith("/api/")) {
		if (browserOnlyMode() && remoteToken() !== undefined && !remoteAuthorized(request.headers)) {
			const login = new URL(REMOTE_LOGIN_PATH, request.url);
			login.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
			return NextResponse.redirect(login, { headers: { "Cache-Control": "no-store" } });
		}
		return NextResponse.next();
	}
	const refusal = apiRequestRefusal(request);
	if (refusal) {
		return NextResponse.json(
			{ error: refusal },
			{ status: 403, headers: { "Cache-Control": "no-store" } },
		);
	}
	return NextResponse.next();
}

export const config = {
	// Keep /api itself covered; exempt only the exact streamed endpoint, not
	// the documents subtree or other plugin routes. The last entry covers
	// pages (everything but /api and build assets) for remote access.
	// Must remain static literals.
	matcher: [
		"/api",
		"/api/((?!plugins/[^/]+/documents/markdown/?$).*)",
		"/((?!api/|api$|_next/static/|_next/image|favicon\\.ico$|manifest\\.webmanifest$|app-icons/).*)",
	],
};
