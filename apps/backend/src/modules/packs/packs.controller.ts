import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Res } from "@nestjs/common";
import type { Response } from "express";

import { JsonBodyPipe } from "@/common/json-body.pipe";
import { sendFile } from "@/common/send-file";
import { CurrentUser, Public, type SessionUser } from "@/common/session-user";

import type { AddStickerDto, PackSettingsDto } from "./dto/packs.dto";
import { PacksService } from "./packs.service";

/** `/api/packs`: shared packs, their stickers and saves. */
@Controller("api/packs")
export class PacksController {
  constructor(private readonly packs: PacksService) {}

  /** Packs the signed-in user shared, and the ones their friends shared. */
  @Get()
  async list(@CurrentUser() user: SessionUser) {
    return { packs: await this.packs.packsFor(user.id) };
  }

  @Post()
  @HttpCode(201)
  create(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: PackSettingsDto) {
    return this.packs.create(user, body);
  }

  /** One shared pack and its stickers (no file bytes). Public packs answer without signing in. */
  @Public()
  @Get(":id")
  async get(@CurrentUser() user: SessionUser | null, @Param("id") id: string) {
    const pack = await this.packs.findVisible(id, user?.id ?? null);
    return { pack: await this.packs.detail(pack, user?.id ?? null) };
  }

  @Patch(":id")
  update(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body(JsonBodyPipe) body: PackSettingsDto) {
    return this.packs.update(user, id, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.packs.remove(user, id);
  }

  @Post(":id/saves")
  @HttpCode(200)
  save(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.packs.save(user, id);
  }

  @Post(":id/stickers")
  @HttpCode(201)
  addSticker(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body(JsonBodyPipe) body: AddStickerDto) {
    return this.packs.addSticker(user, id, body);
  }

  @Delete(":id/stickers/:stickerId")
  removeSticker(@CurrentUser() user: SessionUser, @Param("id") id: string, @Param("stickerId") stickerId: string) {
    return this.packs.removeSticker(user, id, stickerId);
  }

  /** A sticker's picture, for whoever can see its pack. */
  @Public()
  @Get(":id/stickers/:stickerId/image")
  async image(
    @CurrentUser() user: SessionUser | null,
    @Param("id") id: string,
    @Param("stickerId") stickerId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.packs.stickerFile(user?.id ?? null, id, stickerId, "image");
    return sendFile(res, file.data, file.mimeType, { cache: true, isPublic: file.isPublic });
  }

  /** A sticker's sound (Ogg Opus), for whoever can see its pack. */
  @Public()
  @Get(":id/stickers/:stickerId/sound")
  async sound(
    @CurrentUser() user: SessionUser | null,
    @Param("id") id: string,
    @Param("stickerId") stickerId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.packs.stickerFile(user?.id ?? null, id, stickerId, "sound");
    return sendFile(res, file.data, file.mimeType, { cache: true, isPublic: file.isPublic });
  }
}
