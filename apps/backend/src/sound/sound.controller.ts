import { Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as sound from "@/routes/api/sound";
import { handle } from "@/web/handle";

/** Turns a recording into a WhatsApp sticker sound with ffmpeg. */
@Controller()
export class SoundController {
  @Post("api/sound")
  postSound(@Req() req: Request, @Res() res: Response) {
    return handle(sound.POST, req, res);
  }
}
