import { Module } from "@nestjs/common";

import { CreatorsModule } from "@/modules/creators/creators.module";
import { PacksModule } from "@/modules/packs/packs.module";

import { LinksController } from "./links.controller";
import { LinksService } from "./links.service";

/** The web pages behind share links, for people without the app. */
@Module({
  imports: [PacksModule, CreatorsModule],
  controllers: [LinksController],
  providers: [LinksService],
})
export class LinksModule {}
