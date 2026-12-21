import { Controller, Delete, Get, HttpCode, Param, Post, Req, Res, StreamableFile } from "@nestjs/common";
import type { Request, Response } from "express";

import { bodyBytes } from "@/common/raw-body";
import { CurrentUser, type SessionUser } from "@/common/session-user";

import { BackupService } from "./backup.service";

/** `/api/backup`: the signed-in user's online backups. The upload body is the `.backup` file itself. */
@Controller("api/backup")
export class BackupController {
  constructor(private readonly backups: BackupService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.backups.list(user);
  }

  @Post()
  @HttpCode(201)
  upload(@CurrentUser() user: SessionUser, @Req() req: Request) {
    return this.backups.upload(user, bodyBytes(req));
  }

  @Get(":id")
  async download(
    @CurrentUser() user: SessionUser,
    @Param("id") id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.backups.download(user, id);
    res.setHeader("content-disposition", `attachment; filename="${file.fileName}"`);
    return new StreamableFile(file.data, { type: "application/octet-stream", length: file.data.length });
  }

  @Delete(":id")
  remove(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.backups.remove(user, id);
  }
}
