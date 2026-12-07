/**
 * Remote-access sign-in (mobile port, 2026-12-07). Only active when
 * LH_REMOTE_TOKEN is set (see src/server/remote-access.ts).
 *
 *   GET  → a self-contained sign-in form (no app shell: the shell's own
 *          requests would all be refused before sign-in).
 *   POST → form field `token`; on a match sets the HttpOnly session cookie
 *          and redirects to `next` (same-origin paths only).
 *
 * The browser API checks (Host, cross-site writes) still apply first via
 * the proxy, so a foreign page cannot post here.
 */

import {
	REMOTE_COOKIE,
	remoteSessionValue,
	remoteToken,
	remoteTokenMatches,
	remoteTokenProblem,
} from "@/src/server";

export const dynamic = "force-dynamic";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Only same-origin absolute paths; anything else lands on the home page. */
function safeNext(value: FormDataEntryValue | string | null): string {
	const next = typeof value === "string" ? value : "";
	return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function page(next: string, message?: string, status = 200): Response {
	const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>Sign in · LearnHarness</title>
<style>
	:root { color-scheme: dark light; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
	body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #141414; color: #e8e8e8;
		padding: env(safe-area-inset-top) 16px env(safe-area-inset-bottom); box-sizing: border-box; }
	form { width: min(100%, 22rem); display: grid; gap: 12px; }
	h1 { font-size: 1.25rem; margin: 0 0 4px; font-weight: 600; }
	p { margin: 0; font-size: .8rem; opacity: .7; line-height: 1.5; }
	input { font: inherit; font-size: 16px; padding: 12px; border-radius: 10px; border: 1px solid #444; background: #1f1f1f; color: #e8e8e8; }
	button { font: inherit; font-size: 15px; padding: 12px; border-radius: 10px; border: 0; background: #e8e8e8; color: #141414; cursor: pointer; }
	.error { color: #f87171; opacity: 1; }
	@media (prefers-color-scheme: light) {
		body { background: #f7f7f5; color: #1a1a1a; }
		input { background: #fff; color: #1a1a1a; border-color: #ccc; }
		button { background: #1a1a1a; color: #f7f7f5; }
		.error { color: #dc2626; }
	}
</style>
</head>
<body>
<form method="post" action="/api/remote-login">
	<h1>LearnHarness</h1>
	<p>Enter the access token set in <code>LH_REMOTE_TOKEN</code> on the computer running LearnHarness.</p>
	${message ? `<p class="error" role="alert">${escapeHtml(message)}</p>` : ""}
	<input type="password" name="token" autocomplete="current-password" autofocus required aria-label="Access token" placeholder="Access token">
	<input type="hidden" name="next" value="${escapeHtml(next)}">
	<button type="submit">Sign in</button>
</form>
</body>
</html>`;
	return new Response(html, {
		status,
		headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY" },
	});
}

export async function GET(request: Request) {
	if (remoteToken() === undefined) return Response.redirect(new URL("/", request.url), 303);
	const problem = remoteTokenProblem();
	return page(safeNext(new URL(request.url).searchParams.get("next")), problem, problem ? 500 : 200);
}

export async function POST(request: Request) {
	const token = remoteToken();
	if (token === undefined) return Response.redirect(new URL("/", request.url), 303);
	const problem = remoteTokenProblem();
	if (problem) return page("/", problem, 500);
	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return page("/", "Could not read the form.", 400);
	}
	const next = safeNext(form.get("next"));
	const supplied = form.get("token");
	if (typeof supplied !== "string" || !remoteTokenMatches(supplied)) {
		// Slow down guessing; a long random token is the real defense.
		await new Promise((resolve) => setTimeout(resolve, 800));
		return page(next, "That token is not right.", 401);
	}
	const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
	return new Response(null, {
		status: 303,
		headers: {
			Location: next,
			"Cache-Control": "no-store",
			"Set-Cookie": `${REMOTE_COOKIE}=${remoteSessionValue(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ONE_YEAR}${secure}`,
		},
	});
}
