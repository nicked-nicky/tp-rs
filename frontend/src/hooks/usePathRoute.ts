/** @format */

import { useCallback, useEffect, useState } from "react";

function normalizePath(value: string): string {
	const clean = value.split(/[?#]/, 1)[0] || "/";
	const withSlash = clean.startsWith("/") ? clean : `/${clean}`;
	return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

function readPath(): string {
	return normalizePath(window.location.pathname);
}

export function usePathRoute() {
	const [path, setPath] = useState(readPath);

	useEffect(() => {
		const handlePopState = () => setPath(readPath());
		window.addEventListener("popstate", handlePopState);
		return () => window.removeEventListener("popstate", handlePopState);
	}, []);

	const navigate = useCallback((next: string, replace = false) => {
		const normalized = normalizePath(next);

		if (window.location.pathname === normalized) {
			setPath(normalized);
			return;
		}

		if (replace) {
			window.history.replaceState(null, "", normalized);
		} else {
			window.history.pushState(null, "", normalized);
		}
		setPath(normalized);
	}, []);

	// Let plain <a href="/..."> links navigate client-side without a reload.
	useEffect(() => {
		const handleClick = (event: MouseEvent) => {
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey
			) {
				return;
			}

			const target = event.target;
			if (!(target instanceof Element)) return;

			const anchor = target.closest("a");
			if (!(anchor instanceof HTMLAnchorElement)) return;
			if (anchor.target && anchor.target !== "_self") return;
			if (anchor.hasAttribute("download")) return;

			const url = new URL(anchor.href, window.location.href);
			if (url.origin !== window.location.origin) return;
			if (url.pathname === window.location.pathname && url.hash) return;

			event.preventDefault();
			navigate(url.pathname);
		};

		document.addEventListener("click", handleClick);
		return () => document.removeEventListener("click", handleClick);
	}, [navigate]);

	return { path, navigate };
}
