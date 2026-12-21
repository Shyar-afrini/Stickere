import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { unauthorized } from "@/common/api-error";
import { NO_SESSION, PUBLIC_ROUTE, type RequestWithUser } from "@/common/session-user";

import { AuthService } from "./auth.service";
import { headersOf } from "./web-request";

/**
 * Runs on every route (registered globally in `AuthModule`). Finds the signed-in user from the session cookie and
 * puts it on the request for `@CurrentUser()`. Routes without `@Public()` answer 401 UNAUTHORIZED when signed out;
 * `@NoSession()` routes skip the lookup.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(NO_SESSION, targets)) return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets);
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    req.user = await this.authService.getUser(headersOf(req));
    if (!req.user && !isPublic) throw unauthorized();
    return true;
  }
}
