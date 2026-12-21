import { Module } from "@nestjs/common";

import { DatabaseModule } from "@/database/database.module";
import { AuthModule } from "@/modules/auth/auth.module";
import { BackupModule } from "@/modules/backup/backup.module";
import { ChallengesModule } from "@/modules/challenges/challenges.module";
import { CreatorsModule } from "@/modules/creators/creators.module";
import { DropsModule } from "@/modules/drops/drops.module";
import { HealthModule } from "@/modules/health/health.module";
import { LinksModule } from "@/modules/links/links.module";
import { PacksModule } from "@/modules/packs/packs.module";
import { SocialModule } from "@/modules/social/social.module";
import { SoundModule } from "@/modules/sound/sound.module";

/**
 * The whole API. `DatabaseModule` and `AuthModule` are global (database clients, the session guard); every other
 * module is one feature with its controller, service and DTOs under `src/modules/<feature>`.
 */
@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    HealthModule,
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
