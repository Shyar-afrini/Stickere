import { Body, Controller, Delete, Get, HttpCode, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";

import { JsonBodyPipe } from "@/common/json-body.pipe";
import { sendFile } from "@/common/send-file";
import { CurrentUser, type SessionUser } from "@/common/session-user";

import type { DropStickerDto, LocationDto } from "./dto/drops.dto";
import { DropsService } from "./drops.service";

/** `/api/drops`: stickers left on the map for friends. Every route needs a session. */
@Controller("api/drops")
export class DropsController {
  constructor(private readonly drops: DropsService) {}

  /** The user's own drops and their friends' (where they are; pictures open once collected). */
  @Get()
  list(@CurrentUser() user: SessionUser) {
    return this.drops.list(user.id);
  }

  @Post()
  @HttpCode(201)
  create(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: DropStickerDto) {
    return this.drops.create(user, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.drops.remove(user, id);
  }

  @Post(":id/collect")
  @HttpCode(200)
  collect(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body(JsonBodyPipe) body: LocationDto) {
    return this.drops.collect(user, id, body);
  }

  @Get(":id/image")
  async image(@CurrentUser() user: SessionUser, @Param("id") id: string, @Res({ passthrough: true }) res: Response) {
    const drop = await this.drops.image(user, id);
    return sendFile(res, new Uint8Array(drop.image), drop.mimeType, { cache: true });
  }
}
