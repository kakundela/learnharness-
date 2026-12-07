/**
 * Remote access (LH_REMOTE_TOKEN): an access token for browser-only mode
 * when the server listens beyond loopback (phones over LAN / Tailscale).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy.ts";
import { apiRequestRefusal } from "../src/server/desktop-access.ts";
import {
	REMOTE_COOKIE,
	remoteAPIRefusal,
	remoteAuthorized,
	remoteSessionValue,
	remoteTokenMatches,
	remoteTokenProblem,
} from "../src/server/remote-access.ts";

const token = "t0k3n-abcdefghijklmnopqrstuvwxyz";
const env = { LH_REMOTE_TOKEN: token };

function withEnv<T>(values: Record<string, string | undefined>, run: () => T): T {
	const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
	for (const [key, value] of Object.entries(values)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
	try {
		return run();
	} finally {
		for (const [key, value] of Object.entries(saved)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	}
}

const browserRemote = { LH_DESKTOP_SERVER: undefined, LH_DESKTOP_API_SECRET: undefined, LH_ALLOWED_HOSTS: undefined, LH_REMOTE_TOKEN: token };
const sessionCookie = `${REMOTE_COOKIE}=${remoteSessionValue(token)}`;

describe("remote access token", () => {
	it("is off by default: every request is authorized", () => {
		assert.equal(remoteAuthorized(new Headers(), {}), true);
		assert.equal(remoteAPIRefusal(new Request("http://100.64.0.1:3000/api/chats"), {}), undefined);
	});

	it("accepts the session cookie or a bearer token, nothing else", () => {
		assert.equal(remoteAuthorized(new Headers(), env), false);
		assert.equal(remoteAuthorized(new Headers({ cookie: `other=1; ${sessionCookie}` }), env), true);
		assert.equal(remoteAuthorized(new Headers({ authorization: `Bearer ${token}` }), env), true);
		assert.equal(remoteAuthorized(new Headers({ cookie: `${REMOTE_COOKIE}=${token}` }), env), false, "raw token is not a session");
		assert.equal(remoteAuthorized(new Headers({ authorization: "Bearer wrong" }), env), false);
	});

	it("the cookie is not the token and changes with it", () => {
		assert.notEqual(remoteSessionValue(token), token);
		assert.notEqual(remoteSessionValue(token), remoteSessionValue(`${token}x`));
	});

	it("fails closed on a too-short token", () => {
		const short = { LH_REMOTE_TOKEN: "short" };
		assert.match(remoteTokenProblem(short) ?? "", /at least/);
		assert.equal(remoteTokenMatches("short", short), false);
		assert.equal(remoteAuthorized(new Headers({ authorization: "Bearer short" }), short), false);
	});

	it("exempts only the sign-in route", () => {
		assert.equal(remoteAPIRefusal(new Request("http://100.64.0.1:3000/api/remote-login", { method: "POST" }), env), undefined);
		assert.ok(remoteAPIRefusal(new Request("http://100.64.0.1:3000/api/remote-login-x"), env));
		assert.ok(remoteAPIRefusal(new Request("http://100.64.0.1:3000/api/chats"), env));
	});

	it("applies in browser-only mode, never to the desktop shell", () => {
		const request = new Request("http://100.64.0.1:3000/api/chats");
		assert.ok(apiRequestRefusal(request, { LH_REMOTE_TOKEN: token }));
		const secret = "a".repeat(64);
		const desktop = new Request("http://127.0.0.1:3000/api/chats", { headers: { "x-learnharness-desktop": secret } });
		assert.equal(apiRequestRefusal(desktop, { LH_DESKTOP_SERVER: "1", LH_DESKTOP_API_SECRET: secret, LH_REMOTE_TOKEN: token }), undefined);
	});
});

describe("proxy with remote access", () => {
	it("redirects signed-out page visits to the sign-in form, keeping the target", () => {
		withEnv(browserRemote, () => {
			const response = proxy(new NextRequest("http://100.64.0.1:3000/chat/abc?x=1"));
			assert.equal(response.status, 307);
			const location = new URL(response.headers.get("location")!);
			assert.equal(location.pathname, "/api/remote-login");
			assert.equal(location.searchParams.get("next"), "/chat/abc?x=1");
		});
	});

	it("lets signed-in pages and API calls through", () => {
		withEnv(browserRemote, () => {
			assert.equal(proxy(new NextRequest("http://100.64.0.1:3000/", { headers: { cookie: sessionCookie } })).headers.get("x-middleware-next"), "1");
			const api = proxy(new NextRequest("http://100.64.0.1:3000/api/chats", { method: "POST", headers: { cookie: sessionCookie, origin: "http://100.64.0.1:3000", "sec-fetch-site": "same-origin" } }));
			assert.equal(api.headers.get("x-middleware-next"), "1");
		});
	});

	it("refuses signed-out API calls", () => {
		withEnv(browserRemote, () => {
			assert.equal(proxy(new NextRequest("http://100.64.0.1:3000/api/settings")).status, 403);
		});
	});

	it("leaves pages alone when remote access is off", () => {
		withEnv({ ...browserRemote, LH_REMOTE_TOKEN: undefined }, () => {
			assert.equal(proxy(new NextRequest("http://localhost:3000/chat/abc")).headers.get("x-middleware-next"), "1");
		});
	});
});

describe("HTTPS front proxy on the same host (tailscale serve)", () => {
	const host = "mypc.tail1234.ts.net";
	const post = (origin: string) => new Request(`http://${host}/api/chats`, {
		method: "POST",
		headers: { host, origin, "sec-fetch-site": "same-origin", authorization: `Bearer ${token}` },
	});
	it("accepts https://<same host> only with remote access on", () => {
		const remote = { LH_ALLOWED_HOSTS: host, LH_REMOTE_TOKEN: token };
		assert.equal(apiRequestRefusal(post(`https://${host}`), remote), undefined);
		assert.ok(apiRequestRefusal(post(`https://${host}`), { LH_ALLOWED_HOSTS: host }));
	});
	it("still refuses other origins", () => {
		const remote = { LH_ALLOWED_HOSTS: host, LH_REMOTE_TOKEN: token };
		assert.ok(apiRequestRefusal(post("https://evil.example"), remote));
		assert.ok(apiRequestRefusal(post(`https://${host}.evil.example`), remote));
	});
});
