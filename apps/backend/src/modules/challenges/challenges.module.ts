import { Module } from "@nestjs/common";

import { PushModule } from "@/modules/push/push.module";
import { SocialModule } from "@/modules/social/social.module";

import { ChallengesController } from "./challenges.controller";
import { ChallengesService } from "./challenges.service";

/** The weekly sticker challenge with friends (and optionally everyone). */
@Module({
  imports: [SocialModule, PushModule],
  controllers: [ChallengesController],
  providers: [ChallengesService],
})
export class ChallengesModule {}
