import { HttpException } from "@nestjs/common";

/**
 * An API error as the app reads it: `{ "error": "<CODE>" }` with the HTTP status, plus any extra fields (for example
 * `distance` on TOO_FAR). Nest's exception filter sends the object as the body.
 */
export class ApiError extends HttpException {
  constructor(code: string, status: number, extra: Record<string, unknown> = {}) {
    super({ error: code, ...extra }, status);
  }
}

export const unauthorized = () => new ApiError("UNAUTHORIZED", 401);
export const notFound = () => new ApiError("NOT_FOUND", 404);
export const invalidRequest = () => new ApiError("INVALID_REQUEST", 400);
