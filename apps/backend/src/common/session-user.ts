import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

/** The signed-in person behind a request (from the session cookie), as the API uses them. */
export type SessionUser = { id: string; name: string; createdAt: Date };

export type RequestWithUser = Request & { user?: SessionUser | null };

/** Routes anyone may call, signed in or not (`@CurrentUser()` is then null when signed out). */
export const PUBLIC_ROUTE = "publicRoute";
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

/** The signed-in user that `SessionGuard` found: always set on a route without `@Public()`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<RequestWithUser>().user ?? null,
);

/** Routes that never look at the session at all (the auth routes themselves, the health check). */
export const NO_SESSION = "noSession";
export const NoSession = () => SetMetadata(NO_SESSION, true);
