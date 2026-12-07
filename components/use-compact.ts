"use client";

import { useSyncExternalStore } from "react";

/** Phone-sized viewport (mobile port, 2026-12-07). Below this width the
 * sidebar becomes an overlay drawer and floating panels become sheets.
 * Mirrors the `compact:` Tailwind variant in app/globals.css — keep the
 * two numbers in sync. Tablets (≥768px) keep the desktop layout. */
export const COMPACT_MAX_WIDTH = 767;
const QUERY = `(max-width: ${COMPACT_MAX_WIDTH}px)`;

// Test DOMs (linkedom) have no matchMedia: treat them as a wide viewport.
const hasMatchMedia = () => typeof window.matchMedia === "function";

function subscribe(onChange: () => void): () => void {
	if (!hasMatchMedia()) return () => {};
	const media = window.matchMedia(QUERY);
	media.addEventListener("change", onChange);
	return () => media.removeEventListener("change", onChange);
}

/** True on a phone-sized viewport. Always false on the server and on the
 * hydration render, so server and client first frames agree. */
export function useCompact(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => hasMatchMedia() && window.matchMedia(QUERY).matches,
		() => false,
	);
}
