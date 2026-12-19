/** @format */

import type { ReactNode } from "react";
import type { User } from "../shared";
import { Button } from "./ui";

interface LayoutProps {
	user: User;
	currentPath: string;
	signingOut: boolean;
	onSignOut: () => void;
	children: ReactNode;
}

export function Layout({
	user,
	currentPath,
	signingOut,
	onSignOut,
	children,
}: LayoutProps) {
	const links = [
		{ href: "/general", label: "General", active: currentPath === "/general" },
		...(user.isAdmin
			? [{ href: "/admin", label: "Admin", active: currentPath === "/admin" }]
			: []),
	];

	return (
		<div className="min-h-dvh">
			<header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur">
				<div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
					<div className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:gap-x-7">
						<a
							href="/general"
							className="shrink-0 text-sm font-semibold tracking-tight text-zinc-900">
							App Template
						</a>
						<nav aria-label="Main navigation" className="flex items-center gap-1">
							{links.map((link) => (
								<a
									key={link.href}
									href={link.href}
									aria-current={link.active ? "page" : undefined}
									className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
										link.active
											? "bg-zinc-100 text-zinc-900"
											: "text-zinc-500 hover:text-zinc-900"
									}`}>
									{link.label}
								</a>
							))}
						</nav>
					</div>

					<div className="flex items-center gap-3">
						<span className="hidden max-w-48 truncate text-sm text-zinc-500 md:inline">
							{user.email}
						</span>
						<Button
							variant="secondary"
							onClick={onSignOut}
							disabled={signingOut}>
							{signingOut ? "Signing out…" : "Sign out"}
						</Button>
					</div>
				</div>
			</header>

			<main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
				{children}
			</main>
		</div>
	);
}
