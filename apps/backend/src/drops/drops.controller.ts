import { Controller, Delete, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as drops from "@/routes/api/drops";
import * as drop from "@/routes/api/drops/[id]";
import * as collect from "@/routes/api/drops/[id]/collect";
import * as dropImage from "@/routes/api/drops/[id]/image";
import { handle } from "@/web/handle";

/** Stickers left on the map for friends. */
@Controller()
export class DropsController {
  @Get("api/drops")
  getDrops(@Req() req: Request, @Res() res: Response) {
    return handle(drops.GET, req, res);
  }

  @Post("api/drops")
  postDrops(@Req() req: Request, @Res() res: Response) {
    return handle(drops.POST, req, res);
  }

  @Delete("api/drops/:id")
  deleteDrop(@Req() req: Request, @Res() res: Response) {
    return handle(drop.DELETE, req, res);
  }

  @Post("api/drops/:id/collect")
  postCollect(@Req() req: Request, @Res() res: Response) {
    return handle(collect.POST, req, res);
  }

  @Get("api/drops/:id/image")
  getDropImage(@Req() req: Request, @Res() res: Response) {
    return handle(dropImage.GET, req, res);
  }
}
