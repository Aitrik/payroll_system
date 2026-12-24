import { isAxiosError } from "axios";

/** Every failed request becomes one of these, so screens handle errors one way. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError(error)) {
    if (!error.response) {
      return new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.");
    }
    const body = error.response.data?.error;
    return new ApiError(error.response.status, body?.code ?? "UNKNOWN", readableMessage(body), body?.details);
  }
  return new ApiError(0, "UNKNOWN", "Something went wrong. Please try again.");
}

function readableMessage(body?: { code?: string; message?: string; details?: unknown }): string {
  // The backend answers form errors with only "Validation failed"; say which field.
  const fields = (body?.details as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors;
  const [field, messages] = Object.entries(fields ?? {})[0] ?? [];
  if (field && messages?.[0]) return `${field}: ${messages[0]}`;
  return body?.message ?? "Something went wrong. Please try again.";
}
