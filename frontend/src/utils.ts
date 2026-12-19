/** @format */

export function getErrorMessage(error: unknown, fallback: string): string {
	if (error instanceof Error && error.message) {
		if (error.message === "Failed to fetch" || error.message === "Load failed") {
			return "Could not reach the API. Make sure the backend is running.";
		}

		return error.message;
	}

	return fallback;
}
