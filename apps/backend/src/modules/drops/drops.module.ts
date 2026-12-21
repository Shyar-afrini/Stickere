import { Module } from "@nestjs/common";

import { PushModule } from "@/modules/push/push.module";
import { SocialModule } from "@/modules/social/social.module";

import { DropsController } from "./drops.controller";
import { DropsService } from "./drops.service";

/** Sticker drops on the map, for friends to collect in person. */
@Module({
  imports: [SocialModule, PushModule],
  controllers: [DropsController],
  providers: [DropsService],
})
export class DropsModule {}
