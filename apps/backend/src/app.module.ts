import { Module } from "@nestjs/common";

import { AuthModule } from "@/auth/auth.module";
import { BackupModule } from "@/backup/backup.module";
import { SoundModule } from "@/sound/sound.module";
import { SocialModule } from "@/social/social.module";
import { PacksModule } from "@/packs/packs.module";
import { ChallengesModule } from "@/challenges/challenges.module";
import { DropsModule } from "@/drops/drops.module";
import { CreatorsModule } from "@/creators/creators.module";
import { LinksModule } from "@/links/links.module";
import { HealthModule } from "@/health/health.module";

/** The whole API: one module per area. Each controller maps its URLs to the handlers in `src/routes`. */
@Module({
  imports: [
    HealthModule,
    AuthModule,
    BackupModule,
    SoundModule,
    SocialModule,
    PacksModule,
    ChallengesModule,
    DropsModule,
    CreatorsModule,
    LinksModule,
  ],
})
export class AppModule {}
