import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";

import { JsonBodyPipe } from "@/common/json-body.pipe";
import { sendFile } from "@/common/send-file";
import { CurrentUser, type SessionUser } from "@/common/session-user";

import { ChallengesService } from "./challenges.service";
import type { EnterChallengeDto } from "./dto/challenges.dto";

/** `/api/challenges`: the weekly challenge. Every route needs a session. */
@Controller("api/challenges")
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  /** `?scope=friends` (the default) or `everyone` for public entries too. */
  @Get()
  state(@CurrentUser() user: SessionUser, @Query("scope") scope: unknown) {
    return this.challenges.state(user.id, scope === "everyone" ? "everyone" : "friends");
  }

  @Post("entries")
  @HttpCode(201)
  enter(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: EnterChallengeDto) {
    return this.challenges.enter(user, body);
  }

  @Delete("entries/:id")
  withdraw(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.challenges.withdraw(user, id);
  }

  /** An entry's picture, for whoever may see the entry. Entries never change, so phones may cache it. */
  @Get("entries/:id/image")
  async image(@CurrentUser() user: SessionUser, @Param("id") id: string, @Res({ passthrough: true }) res: Response) {
    const entry = await this.challenges.findVisible(id, user.id);
    return sendFile(res, new Uint8Array(entry.image), entry.mimeType, { cache: true });
  }

  @Put("entries/:id/vote")
  vote(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.challenges.vote(user, id);
  }

  @Delete("entries/:id/vote")
  unvote(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    return this.challenges.unvote(user, id);
  }
}
