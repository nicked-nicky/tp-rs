/** @format */

export interface RegisterRequest {
	email: string;
	password: string;
}

export interface LoginRequest {
	email: string;
	password: string;
}

export interface UpdateUserRequest {
	blocked: boolean;
}

export interface LoginResponse {
	accessToken: string;
	refreshToken: string;
	tokenType: string;
	expiresIn: number;
}
