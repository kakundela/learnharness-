"use client";

import type { ComponentProps } from "react";

/** The core and controlled plugin pickers share the very same trigger renderer. */
export function ModelPickerPill({ children, ...props }: ComponentProps<"button">) {
	return <button type="button" {...props}
		className="flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card/85 px-2.5 py-1 font-ui text-xs shadow-lg backdrop-blur transition-colors hover:border-border hover:bg-muted">
		<span className="text-card-foreground"><span className="block truncate compact:max-w-[9.5rem]">{children}</span></span>
		<span aria-hidden className="text-xs text-muted-foreground">▾</span>
	</button>;
}
