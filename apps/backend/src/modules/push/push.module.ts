import { Module } from "@nestjs/common";

import { PushService } from "./push.service";

/** Push notifications to people's phones (Expo push service). */
@Module({ providers: [PushService], exports: [PushService] })
export class PushModule {}
