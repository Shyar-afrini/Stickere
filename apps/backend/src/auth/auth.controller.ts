import { Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as auth from "@/routes/api/auth";
import { handle } from "@/web/handle";

/** Accounts, sessions and passwords: every Better Auth route. */
@Controller()
export class AuthController {
  @Get("api/auth/*path")
  getAuth(@Req() req: Request, @Res() res: Response) {
    return handle(auth.GET, req, res);
  }

  @Post("api/auth/*path")
  postAuth(@Req() req: Request, @Res() res: Response) {
    return handle(auth.POST, req, res);
  }
}
