import type { MetadataRoute } from "next";

/** Home-screen install (mobile port, 2026-12-07): "Add to Home Screen" on
 * iOS / Android opens LearnHarness full-screen like an app. It is not an
 * offline app — every turn needs the server and the model provider. The
 * manifest and icons are served without sign-in (see proxy.ts) so the
 * phone can read them before the remote-access cookie exists. */
export default function manifest(): MetadataRoute.Manifest {
	return {
		name: "LearnHarness",
		short_name: "LearnHarness",
		description: "An agent harness for learning.",
		start_url: "/",
		scope: "/",
		display: "standalone",
		background_color: "#141414",
		theme_color: "#141414",
		icons: [
			{ src: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png" },
			{ src: "/app-icons/icon-512.png", sizes: "512x512", type: "image/png" },
			{ src: "/app-icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
		],
	};
}
