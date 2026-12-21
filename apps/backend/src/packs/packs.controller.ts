import { Controller, Delete, Get, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as packs from "@/routes/api/packs";
import * as pack from "@/routes/api/packs/[id]";
import * as saves from "@/routes/api/packs/[id]/saves";
import * as stickers from "@/routes/api/packs/[id]/stickers";
import * as sticker from "@/routes/api/packs/[id]/stickers/[stickerId]";
import * as stickerImage from "@/routes/api/packs/[id]/stickers/[stickerId]/image";
import * as stickerSound from "@/routes/api/packs/[id]/stickers/[stickerId]/sound";
import { handle } from "@/web/handle";

/** Shared packs, their stickers, and saves. */
@Controller()
export class PacksController {
  @Get("api/packs")
  getPacks(@Req() req: Request, @Res() res: Response) {
    return handle(packs.GET, req, res);
  }

  @Post("api/packs")
  postPacks(@Req() req: Request, @Res() res: Response) {
    return handle(packs.POST, req, res);
  }

  @Get("api/packs/:id")
  getPack(@Req() req: Request, @Res() res: Response) {
    return handle(pack.GET, req, res);
  }

  @Patch("api/packs/:id")
  patchPack(@Req() req: Request, @Res() res: Response) {
    return handle(pack.PATCH, req, res);
  }

  @Delete("api/packs/:id")
  deletePack(@Req() req: Request, @Res() res: Response) {
    return handle(pack.DELETE, req, res);
  }

  @Post("api/packs/:id/saves")
  postSaves(@Req() req: Request, @Res() res: Response) {
    return handle(saves.POST, req, res);
  }

  @Post("api/packs/:id/stickers")
  postStickers(@Req() req: Request, @Res() res: Response) {
    return handle(stickers.POST, req, res);
  }

  @Delete("api/packs/:id/stickers/:stickerId")
  deleteSticker(@Req() req: Request, @Res() res: Response) {
    return handle(sticker.DELETE, req, res);
  }

  @Get("api/packs/:id/stickers/:stickerId/image")
  getStickerImage(@Req() req: Request, @Res() res: Response) {
    return handle(stickerImage.GET, req, res);
  }

  @Get("api/packs/:id/stickers/:stickerId/sound")
  getStickerSound(@Req() req: Request, @Res() res: Response) {
    return handle(stickerSound.GET, req, res);
  }
}
