import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as creator from "@/routes/api/creators/[handle]";
import * as discover from "@/routes/api/discover";
import { handle } from "@/web/handle";

/** Creator pages and Discover. */
@Controller()
export class CreatorsController {
  @Get("api/creators/:handle")
  getCreator(@Req() req: Request, @Res() res: Response) {
    return handle(creator.GET, req, res);
  }

  @Get("api/discover")
  getDiscover(@Req() req: Request, @Res() res: Response) {
    return handle(discover.GET, req, res);
  }
}
