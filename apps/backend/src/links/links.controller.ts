import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as packLink from "@/routes/p/[id]";
import * as inviteLink from "@/routes/f/[code]";
import * as creatorLink from "@/routes/c/[handle]";
import { handle } from "@/web/handle";

/** The web pages a pack, invite or creator link opens without the app. */
@Controller()
export class LinksController {
  @Get("p/:id")
  getPackLink(@Req() req: Request, @Res() res: Response) {
    return handle(packLink.GET, req, res);
  }

  @Get("f/:code")
  getInviteLink(@Req() req: Request, @Res() res: Response) {
    return handle(inviteLink.GET, req, res);
  }

  @Get("c/:handle")
  getCreatorLink(@Req() req: Request, @Res() res: Response) {
    return handle(creatorLink.GET, req, res);
  }
}
