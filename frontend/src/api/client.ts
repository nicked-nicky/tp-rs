/** @format */

import type {
	LoginRequest,
	LoginResponse,
	RegisterRequest,
	UpdateUserRequest,
	User,
} from "../shared";

interface TypedResponse<T> extends Response {
	json(): Promise<T>;
}

async function readErrorMessage(
	response: Response,
	fallback: string
): Promise<string> {
	try {
		const body = (await response.clone().json()) as Record<string, unknown>;
		const candidate = body.message ?? body.error ?? body.detail;

		if (typeof candidate === "string" && candidate.trim()) {
			return candidate;
		}
	} catch {
		// The server did not return JSON — fall back to a friendly message.
	}

	return fallback;
}

export default class Api {
	private version: number;
	private accessToken?: string;
	private refreshPromise?: Promise<void>;

	constructor(v: number = 1) {
		this.version = v;
	}

	private async readCookie(name: string): Promise<string | undefined> {
		if (typeof cookieStore !== "undefined") {
			try {
				const cookie = await cookieStore.get(name);
				if (cookie?.value) return cookie.value;
			} catch {
				// Fall through to document.cookie.
			}
		}

		if (typeof document === "undefined") return undefined;

		const match = document.cookie.match(
			new RegExp(`(?:^|; )${name}=([^;]*)`)
		);
		return match ? decodeURIComponent(match[1]) : undefined;
	}

	private async writeCookie(name: string, value: string): Promise<void> {
		if (typeof cookieStore !== "undefined") {
			try {
				await cookieStore.set(name, value);
				return;
			} catch {
				// Fall through to document.cookie.
			}
		}

		if (typeof document === "undefined") return;
		document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax; Max-Age=604800`;
	}

	private async removeCookie(name: string): Promise<void> {
		if (typeof cookieStore !== "undefined") {
			try {
				await cookieStore.delete(name);
			} catch {
				// Fall through to document.cookie.
			}
		}

		if (typeof document === "undefined") return;
		document.cookie = `${name}=; Path=/; SameSite=Lax; Max-Age=0`;
	}

	private attach(url: string): string {
		return `/api/v${this.version}/` + url.replace(/^\//, "");
	}

	private async getAccessToken(): Promise<string | undefined> {
		if (this.accessToken) return this.accessToken;

		this.accessToken = await this.readCookie("accessToken");
		return this.accessToken;
	}

	private async getRefreshToken(): Promise<string | undefined> {
		return this.readCookie("refreshToken");
	}

	private async storeTokens(
		accessToken: string,
		refreshToken: string
	): Promise<void> {
		this.accessToken = accessToken;
		await this.writeCookie("accessToken", accessToken);
		await this.writeCookie("refreshToken", refreshToken);
	}

	private async clearTokens(): Promise<void> {
		this.accessToken = undefined;
		await this.removeCookie("accessToken");
		await this.removeCookie("refreshToken");
	}

	private async request<T>(
		url: string,
		init?: RequestInit,
		isProtected: boolean = false,
		canRetry: boolean = true
	): Promise<TypedResponse<T>> {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
		};

		if (isProtected) {
			const token = await this.getAccessToken();
			if (token) {
				headers["Authorization"] = `Bearer ${token}`;
			}
		}

		const response = await fetch(this.attach(url), {
			...init,
			headers: {
				...headers,
				...init?.headers,
			},
		});

		if (isProtected && response.status === 401 && canRetry) {
			try {
				await this.refresh();
			} catch {
				return response as TypedResponse<T>;
			}

			return this.request<T>(url, init, isProtected, false);
		}

		return response as TypedResponse<T>;
	}

	async register(data: RegisterRequest): Promise<void> {
		const response = await this.request("auth/register", {
			method: "POST",
			body: JSON.stringify(data),
		});

		if (!response.ok) {
			throw new Error(
				await readErrorMessage(
					response,
					`Registration failed (${response.status}). Please try again.`
				)
			);
		}
	}

	async login(data: LoginRequest): Promise<LoginResponse> {
		const response = await this.request<LoginResponse>("auth/login", {
			method: "POST",
			body: JSON.stringify(data),
		});

		if (!response.ok) {
			throw new Error(
				response.status === 401
					? "Incorrect email or password. If you're new, create an account first."
					: await readErrorMessage(
							response,
							`Sign in failed (${response.status}). Please try again.`
						)
			);
		}

		const body = await response.json();
		await this.storeTokens(body.accessToken, body.refreshToken);

		return body;
	}

	async logout(): Promise<void> {
		const refreshToken = await this.getRefreshToken();

		try {
			if (refreshToken) {
				const response = await this.request("auth/logout", {
					method: "POST",
					body: JSON.stringify({ refreshToken }),
				});

				if (!response.ok) {
					throw new Error(`Logout failed with status ${response.status}`);
				}
			}
		} finally {
			await this.clearTokens();
		}
	}

	async refresh(): Promise<void> {
		this.refreshPromise ??= this.refreshTokens().finally(() => {
			this.refreshPromise = undefined;
		});

		return this.refreshPromise;
	}

	private async refreshTokens(): Promise<void> {
		const refreshToken = await this.getRefreshToken();

		if (!refreshToken) {
			throw new Error("No refresh token is available. Please sign in again.");
		}

		const response = await this.request<LoginResponse>("auth/refresh", {
			method: "POST",
			body: JSON.stringify({ refreshToken }),
		});

		if (!response.ok) {
			await this.clearTokens();
			throw new Error(
				await readErrorMessage(
					response,
					"Your session has expired. Please sign in again."
				)
			);
		}

		const body = await response.json();
		await this.storeTokens(body.accessToken, body.refreshToken);
	}

	async me(): Promise<User> {
		const response = await this.request<User>(
			"auth/me",
			{ method: "GET" },
			true
		);

		if (!response.ok) {
			throw new Error(
				await readErrorMessage(
					response,
					"Your session has expired. Please sign in again."
				)
			);
		}

		return response.json();
	}

	async health(): Promise<boolean> {
		const response = await this.request("health", {
			method: "GET",
		});

		return response.ok;
	}

	async listUsers(): Promise<User[]> {
		const response = await this.request<User[]>(
			"admin/users",
			{ method: "GET" },
			true
		);

		if (!response.ok) {
			throw new Error(
				await readErrorMessage(
					response,
					"We couldn't load the member list. Please try again."
				)
			);
		}

		return response.json();
	}

	async updateUser(id: string, data: UpdateUserRequest): Promise<void> {
		const response = await this.request(
			`admin/users/${encodeURIComponent(id)}`,
			{
				method: "PATCH",
				body: JSON.stringify(data),
			},
			true
		);

		if (!response.ok) {
			throw new Error(
				await readErrorMessage(
					response,
					"We couldn't update that member. Please try again."
				)
			);
		}
	}
}
