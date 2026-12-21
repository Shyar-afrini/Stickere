import { Controller, Delete, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as backup from "@/routes/api/backup";
import * as backupItem from "@/routes/api/backup/[id]";
import { handle } from "@/web/handle";

/** The signed-in user's `.backup` files. */
@Controller()
export class BackupController {
  @Get("api/backup")
  getBackup(@Req() req: Request, @Res() res: Response) {
    return handle(backup.GET, req, res);
  }

  @Post("api/backup")
  postBackup(@Req() req: Request, @Res() res: Response) {
    return handle(backup.POST, req, res);
  }

  @Get("api/backup/:id")
  getBackupItem(@Req() req: Request, @Res() res: Response) {
    return handle(backupItem.GET, req, res);
  }

  @Delete("api/backup/:id")
  deleteBackupItem(@Req() req: Request, @Res() res: Response) {
    return handle(backupItem.DELETE, req, res);
  }
}
