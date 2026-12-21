import { Module } from "@nestjs/common";

import { PushModule } from "@/modules/push/push.module";
import { SocialModule } from "@/modules/social/social.module";

import { PacksController } from "./packs.controller";
import { PacksService } from "./packs.service";

/** Shared packs: friends only by default, optionally public and listed in Discover. */
@Module({
  imports: [SocialModule, PushModule],
  controllers: [PacksController],
  providers: [PacksService],
  exports: [PacksService],
})
export class PacksModule {}
