import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";

import { JsonBodyPipe } from "@/common/json-body.pipe";
import { CurrentUser, type SessionUser } from "@/common/session-user";

import type { AddFriendDto, FriendActionDto, PushTokenDto, ReportDto, UpdateProfileDto } from "./dto/social.dto";
import { FriendsService } from "./friends.service";
import { ProfileService } from "./profile.service";
import { PushTokensService } from "./push-tokens.service";
import { ReportsService } from "./reports.service";

/** The signed-in user's profile, friends, reports and push tokens. Every route needs a session. */
@Controller("api")
export class SocialController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly friends: FriendsService,
    private readonly reports: ReportsService,
    private readonly pushTokens: PushTokensService,
  ) {}

  /** The handle, invite code and creator page settings (made on first use). */
  @Get("profile")
  getProfile(@CurrentUser() user: SessionUser) {
    return this.profiles.get(user);
  }

  @Put("profile")
  updateProfile(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: UpdateProfileDto) {
    return this.profiles.update(user, body);
  }

  @Get("friends")
  listFriends(@CurrentUser() user: SessionUser) {
    return this.friends.list(user);
  }

  @Post("friends")
  @HttpCode(200)
  addFriend(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: AddFriendDto) {
    return this.friends.add(user, body);
  }

  @Post("friends/:id")
  @HttpCode(200)
  friendAction(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body(JsonBodyPipe) body: FriendActionDto) {
    return this.friends.act(user, id, body);
  }

  @Post("reports")
  @HttpCode(201)
  report(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: ReportDto) {
    return this.reports.create(user, body);
  }

  @Put("push-token")
  registerPushToken(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: PushTokenDto) {
    return this.pushTokens.register(user, body);
  }

  @Delete("push-token")
  removePushToken(@CurrentUser() user: SessionUser, @Body(JsonBodyPipe) body: PushTokenDto) {
    return this.pushTokens.remove(user, body);
  }
}
