import { Module } from "@nestjs/common";

import { PushModule } from "@/modules/push/push.module";

import { FriendsGraphService } from "./friends-graph.service";
import { FriendsService } from "./friends.service";
import { ProfileService } from "./profile.service";
import { PushTokensService } from "./push-tokens.service";
import { ReportsService } from "./reports.service";
import { SocialController } from "./social.controller";

/** Profiles, friends, blocks, reports and push tokens. Exports the friends graph for every area that shares. */
@Module({
  imports: [PushModule],
  controllers: [SocialController],
  providers: [FriendsGraphService, ProfileService, FriendsService, ReportsService, PushTokensService],
  exports: [FriendsGraphService],
})
export class SocialModule {}
