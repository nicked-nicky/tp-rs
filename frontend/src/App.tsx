/** @format */

import { useEffect, useState } from "react";
import { api } from "./api";
import { Layout } from "./components/Layout";
import { usePathRoute } from "./hooks/usePathRoute";
import { AdminPage } from "./pages/AdminPage";
import { AuthPage } from "./pages/AuthPage";
import { GeneralPage } from "./pages/GeneralPage";
import type { User } from "./shared";

function App() {
	const { path, navigate } = usePathRoute();
	const [user, setUser] = useState<User | null>(null);
	const [booted, setBooted] = useState(false);
	const [signingOut, setSigningOut] = useState(false);

	// Restore the session on load (uses GET /auth/me, with automatic token refresh).
	useEffect(() => {
		api
			.me()
			.then(setUser)
			.catch(() => {
				// No active session — the auth page is shown below.
			})
			.finally(() => setBooted(true));
	}, []);

	let redirect: string | null = null;

	if (booted) {
		if (!user) {
			if (path !== "/login" && path !== "/register") redirect = "/login";
		} else if (path !== "/general" && !(path === "/admin" && user.isAdmin)) {
			redirect = "/general";
		}
	}

	useEffect(() => {
		if (redirect) navigate(redirect, true);
	}, [redirect, navigate]);

	async function handleSignOut() {
		if (signingOut) return;
		setSigningOut(true);

		try {
			await api.logout();
		} catch {
			// Local tokens are cleared by the API client even if this request fails.
		} finally {
			setUser(null);
			setSigningOut(false);
			navigate("/login", true);
		}
	}

	if (!booted) {
		return (
			<div className="grid min-h-dvh place-items-center text-sm text-zinc-500">
				Loading…
			</div>
		);
	}

	if (!user) {
		const mode = path === "/register" ? "register" : "login";
		return <AuthPage key={mode} mode={mode} onAuthenticated={setUser} />;
	}

	const currentPage = path === "/admin" && user.isAdmin ? "/admin" : "/general";

	return (
		<Layout
			user={user}
			currentPath={currentPage}
			signingOut={signingOut}
			onSignOut={() => void handleSignOut()}>
			{currentPage === "/admin" ? (
				<AdminPage currentUser={user} />
			) : (
				<GeneralPage user={user} onUserChange={setUser} />
			)}
		</Layout>
	);
}

export default App;
