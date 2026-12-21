import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { NoSession } from "@/common/session-user";

import { AuthService } from "./auth.service";
import { sendWebResponse, toWebRequest } from "./web-request";

/** `/api/auth/*`: every Better Auth route (sign-up, sign-in, sessions, passwords, account deletion). */
@NoSession()
@Controller("api/auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get("*path")
  get(@Req() req: Request, @Res() res: Response) {
    return this.forward(req, res);
  }

  @Post("*path")
  post(@Req() req: Request, @Res() res: Response) {
    return this.forward(req, res);
  }

  private async forward(req: Request, res: Response) {
    await sendWebResponse(res, await this.authService.handle(toWebRequest(req)));
  }
}
