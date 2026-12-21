import { Controller, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { bodyBytes } from "@/common/raw-body";
import { sendFile } from "@/common/send-file";
import { SOUND_MIME_TYPE } from "@stickere/shared/sound/format";

import { SoundService } from "./sound.service";

/**
 * `POST /api/sound`: the body is a recording in any format ffmpeg reads. Optional query `start` (ms) trims a longer
 * voice note. Answers the Opus bytes, with the sound's length in the `X-Sound-Duration-Ms` header. Needs a session.
 */
@Controller("api/sound")
export class SoundController {
  constructor(private readonly sounds: SoundService) {}

  @Post()
  @HttpCode(200)
  async encode(@Req() req: Request, @Query("start") start: unknown, @Res({ passthrough: true }) res: Response) {
    const { sound, durationMs } = await this.sounds.encode(bodyBytes(req), Math.max(0, Number(start) || 0));
    res.setHeader("X-Sound-Duration-Ms", String(durationMs));
    return sendFile(res, sound, SOUND_MIME_TYPE, { cache: false });
  }
}
