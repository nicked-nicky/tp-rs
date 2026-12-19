/** @format */

import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "../api";
import { Alert, Button, Field } from "../components/ui";
import type { User } from "../shared";
import { getErrorMessage } from "../utils";

interface AuthPageProps {
	mode: "login" | "register";
	onAuthenticated: (user: User) => void;
}

export function AuthPage({ mode, onAuthenticated }: AuthPageProps) {
	const isRegister = mode === "register";

	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting) return;

		const trimmedEmail = email.trim();

		if (!trimmedEmail) {
			setError("Email is required.");
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
			setError("Enter a valid email address.");
			return;
		}
		if (!password) {
			setError("Password is required.");
			return;
		}
		if (isRegister && password.length < 8) {
			setError("Password must be at least 8 characters.");
			return;
		}
		if (isRegister && password !== confirmPassword) {
			setError("Passwords do not match.");
			return;
		}

		setError(null);
		setSubmitting(true);

		try {
			if (isRegister) {
				await api.register({ email: trimmedEmail, password });
			}

			await api.login({ email: trimmedEmail, password });
			const user = await api.me();
			onAuthenticated(user);
		} catch (submitError) {
			setError(
				getErrorMessage(
					submitError,
					isRegister
						? "Could not create your account. Please try again."
						: "Could not sign you in. Please try again."
				)
			);
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
			<div className="w-full max-w-sm">
				<div className="mb-8 text-center">
					<p className="text-sm font-semibold tracking-tight text-zinc-900">
						App Template
					</p>
					<h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900">
						{isRegister ? "Create an account" : "Welcome back"}
					</h1>
					<p className="mt-1 text-sm text-zinc-500">
						{isRegister
							? "Enter your details to get started."
							: "Sign in to continue."}
					</p>
				</div>

				<form
					noValidate
					onSubmit={handleSubmit}
					className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
					{error && <Alert tone="error">{error}</Alert>}

					<Field
						id="email"
						name="email"
						type="email"
						label="Email"
						autoComplete="email"
						autoCapitalize="none"
						spellCheck={false}
						placeholder="you@example.com"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
					/>

					<Field
						id="password"
						name="password"
						type="password"
						label="Password"
						autoComplete={isRegister ? "new-password" : "current-password"}
						placeholder="••••••••"
						hint={isRegister ? "At least 8 characters." : undefined}
						value={password}
						onChange={(event) => setPassword(event.target.value)}
					/>

					{isRegister && (
						<Field
							id="confirmPassword"
							name="confirmPassword"
							type="password"
							label="Confirm password"
							autoComplete="new-password"
							placeholder="••••••••"
							value={confirmPassword}
							onChange={(event) => setConfirmPassword(event.target.value)}
						/>
					)}

					<Button type="submit" disabled={submitting} className="w-full">
						{submitting
							? isRegister
								? "Creating account…"
								: "Signing in…"
							: isRegister
								? "Create account"
								: "Sign in"}
					</Button>
				</form>

				<p className="mt-5 text-center text-sm text-zinc-500">
					{isRegister ? "Already have an account? " : "New here? "}
					<a
						href={isRegister ? "/login" : "/register"}
						className="font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600">
						{isRegister ? "Sign in" : "Create an account"}
					</a>
				</p>
			</div>
		</main>
	);
}
