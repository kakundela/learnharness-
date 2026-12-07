import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Remote access (mobile port, 2026-12-07). Browser-only mode trusts whoever
 * can reach the port; that is fine on loopback but not once the server
 * listens on a LAN or Tailscale address for a phone. Setting
 * LH_REMOTE_TOKEN turns on a single shared access token: every page and API
 * request must then carry the session cookie that /api/remote-login sets
 * after the token is entered once, or an `Authorization: Bearer <token>`
 * header (scripts, the native shell's first request).
 *
 * The cookie holds an HMAC of the token, never the token itself, so a
 * leaked cookie does not reveal it and changing the token signs every
 * device out. Unset (the default) changes nothing. The desktop shell keeps
 * its own per-launch secret and never reaches this code.
 */

export const REMOTE_COOKIE = "lh_remote";
export const REMOTE_LOGIN_PATH = "/api/remote-login";
/** Shortest token accepted: a short one could be guessed online. */
export const REMOTE_TOKEN_MIN_LENGTH = 24;

type Env = Record<string, string | undefined>;

/** The configured token, `undefined` when remote access is off. */
export function remoteToken(env: Env = process.env): string | undefined {
	const token = env.LH_REMOTE_TOKEN?.trim();
	return token ? token : undefined;
}

/** A configured but too-short token fails closed: nothing is served. */
export function remoteTokenProblem(env: Env = process.env): string | undefined {
	const token = remoteToken(env);
	if (token !== undefined && token.length < REMOTE_TOKEN_MIN_LENGTH) {
		return `LH_REMOTE_TOKEN must be at least ${REMOTE_TOKEN_MIN_LENGTH} characters.`;
	}
}

/** The cookie value for a token: HMAC, so the cookie is not the token. */
export function remoteSessionValue(token: string): string {
	return createHmac("sha256", token).update("learnharness-remote-session-v1").digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	return left.length === right.length && timingSafeEqual(left, right);
}

/** True when the token typed or sent matches the configured one. */
export function remoteTokenMatches(supplied: string, env: Env = process.env): boolean {
	const token = remoteToken(env);
	if (!token || remoteTokenProblem(env)) return false;
	return safeEqual(supplied.trim(), token);
}

function cookieValue(header: string | null, name: string): string | undefined {
	if (!header) return;
	for (const part of header.split(";")) {
		const eq = part.indexOf("=");
		if (eq < 0) continue;
		if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
	}
}

/** Whether this request may proceed. Always true when remote access is off. */
export function remoteAuthorized(headers: Headers, env: Env = process.env): boolean {
	const token = remoteToken(env);
	if (token === undefined) return true;
	if (remoteTokenProblem(env)) return false;
	const bearer = headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
	if (bearer && safeEqual(bearer.trim(), token)) return true;
	const cookie = cookieValue(headers.get("cookie"), REMOTE_COOKIE);
	return cookie !== undefined && safeEqual(cookie, remoteSessionValue(token));
}

/** The API refusal for remote access, if any. The login route is exempt. */
export function remoteAPIRefusal(request: Request, env: Env = process.env): string | undefined {
	if (remoteToken(env) === undefined) return;
	const problem = remoteTokenProblem(env);
	if (problem) return problem;
	let pathname: string;
	try {
		pathname = new URL(request.url).pathname.replace(/\/+$/, "");
	} catch {
		return "Sign in required.";
	}
	if (pathname === REMOTE_LOGIN_PATH) return;
	if (!remoteAuthorized(request.headers, env)) return "Sign in required. Open LearnHarness in the browser and enter the access token.";
}
