import { Module } from "@nestjs/common";

import { SoundController } from "./sound.controller";
import { SoundService } from "./sound.service";

/** Encodes voice recordings into WhatsApp sticker sounds with ffmpeg. */
@Module({
  controllers: [SoundController],
  providers: [SoundService],
})
export class SoundModule {}
