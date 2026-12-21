import { Module } from "@nestjs/common";

import { PacksModule } from "@/modules/packs/packs.module";
import { SocialModule } from "@/modules/social/social.module";

import { CreatorsController } from "./creators.controller";
import { CreatorsService } from "./creators.service";

/** Creator pages and Discover. */
@Module({
  imports: [SocialModule, PacksModule],
  controllers: [CreatorsController],
  providers: [CreatorsService],
  exports: [CreatorsService],
})
export class CreatorsModule {}
