/** @format */

import { useEffect, useState } from "react";
import { api } from "../api";
import { Alert, Badge, Button, PageHeader } from "../components/ui";
import type { User } from "../shared";
import { getErrorMessage } from "../utils";

interface AdminPageProps {
	currentUser: User;
}

export function AdminPage({ currentUser }: AdminPageProps) {
	const [users, setUsers] = useState<User[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		let cancelled = false;

		api
			.listUsers()
			.then((list) => {
				if (!cancelled) setUsers(list);
			})
			.catch((loadError: unknown) => {
				if (!cancelled) {
					setError(getErrorMessage(loadError, "Could not load users."));
				}
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	function reloadUsers() {
		setLoading(true);
		setError(null);
		setReloadKey((key) => key + 1);
	}

	async function toggleBlocked(target: User) {
		if (pendingId !== null) return;

		const blocked = !target.blocked;
		setPendingId(target.id);
		setError(null);

		try {
			await api.updateUser(target.id, { blocked });
			setUsers((current) =>
				current.map((item) =>
					item.id === target.id ? { ...item, blocked } : item
				)
			);
		} catch (updateError) {
			setError(
				getErrorMessage(updateError, "Could not update that user. Please try again.")
			);
		} finally {
			setPendingId(null);
		}
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Admin"
				description="Admin-only area. List users and block or unblock their access."
				action={
					<Button
						variant="secondary"
						onClick={reloadUsers}
						disabled={loading}>
						{loading ? "Loading…" : "Reload users"}
					</Button>
				}
			/>

			{error && <Alert tone="error">{error}</Alert>}

			{loading && users.length === 0 ? (
				<p className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 shadow-sm">
					Loading users…
				</p>
			) : !error && users.length === 0 ? (
				<p className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 shadow-sm">
					No users found.
				</p>
			) : users.length > 0 ? (
				<ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
					{users.map((item) => {
						const isSelf = item.id === currentUser.id;
						const isPending = pendingId === item.id;

						return (
							<li
								key={item.id}
								className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
								<div className="min-w-0">
									<p className="truncate text-sm font-medium text-zinc-900">
										{item.email}
									</p>
									<p className="mt-0.5 truncate font-mono text-xs text-zinc-400">
										{item.id}
									</p>
									<div className="mt-2 flex flex-wrap items-center gap-1.5">
										<Badge tone={item.isAdmin ? "info" : "neutral"}>
											{item.isAdmin ? "Admin" : "User"}
										</Badge>
										<Badge tone={item.blocked ? "danger" : "success"}>
											{item.blocked ? "Blocked" : "Active"}
										</Badge>
										{isSelf && <Badge>You</Badge>}
									</div>
								</div>

								{isSelf ? (
									<span className="text-xs text-zinc-400">
										You can&apos;t block your own account.
									</span>
								) : (
									<Button
										variant="secondary"
										className="self-start sm:self-auto"
										disabled={pendingId !== null}
										onClick={() => void toggleBlocked(item)}>
										{isPending
											? "Saving…"
											: item.blocked
												? "Unblock"
												: "Block"}
									</Button>
								)}
							</li>
						);
					})}
				</ul>
			) : null}
		</div>
	);
}
