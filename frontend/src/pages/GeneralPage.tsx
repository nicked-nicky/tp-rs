/** @format */

import { useEffect, useState } from "react";
import { api } from "../api";
import { Alert, Badge, Button, PageHeader } from "../components/ui";
import type { User } from "../shared";
import { getErrorMessage } from "../utils";

interface GeneralPageProps {
	user: User;
	onUserChange: (user: User) => void;
}

type Health = "checking" | "online" | "offline";

interface Notice {
	tone: "success" | "error";
	text: string;
}

export function GeneralPage({ user, onUserChange }: GeneralPageProps) {
	const [health, setHealth] = useState<Health>("checking");
	const [healthKey, setHealthKey] = useState(0);

	const [reloadingProfile, setReloadingProfile] = useState(false);
	const [profileNotice, setProfileNotice] = useState<Notice | null>(null);

	const [refreshing, setRefreshing] = useState(false);
	const [refreshNotice, setRefreshNotice] = useState<Notice | null>(null);

	useEffect(() => {
		let cancelled = false;

		api
			.health()
			.then((ok) => {
				if (!cancelled) setHealth(ok ? "online" : "offline");
			})
			.catch(() => {
				if (!cancelled) setHealth("offline");
			});

		return () => {
			cancelled = true;
		};
	}, [healthKey]);

	function checkHealth() {
		setHealth("checking");
		setHealthKey((key) => key + 1);
	}

	async function reloadProfile() {
		if (reloadingProfile) return;
		setReloadingProfile(true);
		setProfileNotice(null);

		try {
			const latest = await api.me();
			onUserChange(latest);
			setProfileNotice({
				tone: "success",
				text: "Profile reloaded from the API.",
			});
		} catch (profileError) {
			setProfileNotice({
				tone: "error",
				text: getErrorMessage(profileError, "Could not reload your profile."),
			});
		} finally {
			setReloadingProfile(false);
		}
	}

	async function refreshSession() {
		if (refreshing) return;
		setRefreshing(true);
		setRefreshNotice(null);

		try {
			await api.refresh();
			setRefreshNotice({ tone: "success", text: "Session refreshed." });
		} catch (refreshError) {
			setRefreshNotice({
				tone: "error",
				text: getErrorMessage(refreshError, "Could not refresh the session."),
			});
		} finally {
			setRefreshing(false);
		}
	}

	const healthLabel =
		health === "online" ? "Online" : health === "offline" ? "Offline" : "Checking…";
	const healthDot =
		health === "online"
			? "bg-emerald-500"
			: health === "offline"
				? "bg-red-500"
				: "animate-pulse bg-zinc-300";

	return (
		<div className="space-y-6">
			<PageHeader
				title="General"
				description="A blank page for your app, with one example of each signed-in API method."
			/>

			<div className="grid gap-4 md:grid-cols-2">
				<section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
					<div className="flex items-start justify-between gap-3">
						<div>
							<h2 className="text-sm font-semibold text-zinc-900">
								Current user
							</h2>
							<p className="mt-0.5 font-mono text-xs text-zinc-400">
								GET /api/v1/auth/me
							</p>
						</div>
						<Button
							variant="secondary"
							onClick={() => void reloadProfile()}
							disabled={reloadingProfile}>
							{reloadingProfile ? "Loading…" : "Reload"}
						</Button>
					</div>

					<dl className="mt-5 space-y-3 text-sm">
						<div className="flex items-center justify-between gap-4">
							<dt className="shrink-0 text-zinc-500">Email</dt>
							<dd className="min-w-0 truncate font-medium text-zinc-900">
								{user.email}
							</dd>
						</div>
						<div className="flex items-center justify-between gap-4">
							<dt className="shrink-0 text-zinc-500">User ID</dt>
							<dd className="min-w-0 truncate font-mono text-xs text-zinc-700">
								{user.id}
							</dd>
						</div>
						<div className="flex items-center justify-between gap-4">
							<dt className="text-zinc-500">Role</dt>
							<dd>
								<Badge tone={user.isAdmin ? "info" : "neutral"}>
									{user.isAdmin ? "Admin" : "User"}
								</Badge>
							</dd>
						</div>
						<div className="flex items-center justify-between gap-4">
							<dt className="text-zinc-500">Status</dt>
							<dd>
								<Badge tone={user.blocked ? "danger" : "success"}>
									{user.blocked ? "Blocked" : "Active"}
								</Badge>
							</dd>
						</div>
					</dl>

					{profileNotice && (
						<div className="mt-4">
							<Alert tone={profileNotice.tone}>{profileNotice.text}</Alert>
						</div>
					)}
				</section>

				<section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
					<div className="flex items-start justify-between gap-3">
						<div>
							<h2 className="text-sm font-semibold text-zinc-900">API health</h2>
							<p className="mt-0.5 font-mono text-xs text-zinc-400">
								GET /api/v1/health
							</p>
						</div>
						<Button
							variant="secondary"
							onClick={checkHealth}
							disabled={health === "checking"}>
							{health === "checking" ? "Checking…" : "Check health"}
						</Button>
					</div>

					<div
						role="status"
						className="mt-5 flex items-center gap-2 text-sm font-medium text-zinc-900">
						<span
							aria-hidden="true"
							className={`size-2 rounded-full ${healthDot}`}
						/>
						{healthLabel}
					</div>
					<p className="mt-2 text-xs leading-relaxed text-zinc-500">
						Returns 200 when the backend at http://localhost:3000 is reachable.
					</p>
				</section>

				<section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm md:col-span-2">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div>
							<h2 className="text-sm font-semibold text-zinc-900">Session</h2>
							<p className="mt-0.5 font-mono text-xs text-zinc-400">
								POST /api/v1/auth/refresh
							</p>
						</div>
						<Button
							variant="secondary"
							onClick={() => void refreshSession()}
							disabled={refreshing}>
							{refreshing ? "Refreshing…" : "Refresh session"}
						</Button>
					</div>

					<p className="mt-4 text-sm leading-relaxed text-zinc-600">
						Exchanges the stored refresh token for a new token pair. Protected
						requests also do this automatically after a 401 response.
					</p>
					<p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
						Signing out in the header calls POST /api/v1/auth/logout, clears the
						local tokens, and returns you to the auth page.
					</p>

					{refreshNotice && (
						<div className="mt-4">
							<Alert tone={refreshNotice.tone}>{refreshNotice.text}</Alert>
						</div>
					)}
				</section>
			</div>
		</div>
	);
}
