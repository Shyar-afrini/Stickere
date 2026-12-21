import { Controller, Delete, Get, Post, Put, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as profile from "@/routes/api/profile";
import * as friends from "@/routes/api/friends";
import * as friend from "@/routes/api/friends/[id]";
import * as reports from "@/routes/api/reports";
import * as pushToken from "@/routes/api/push-token";
import { handle } from "@/web/handle";

/** Profiles, friends, blocking, reports and push tokens. */
@Controller()
export class SocialController {
  @Get("api/profile")
  getProfile(@Req() req: Request, @Res() res: Response) {
    return handle(profile.GET, req, res);
  }

  @Put("api/profile")
  putProfile(@Req() req: Request, @Res() res: Response) {
    return handle(profile.PUT, req, res);
  }

  @Get("api/friends")
  getFriends(@Req() req: Request, @Res() res: Response) {
    return handle(friends.GET, req, res);
  }

  @Post("api/friends")
  postFriends(@Req() req: Request, @Res() res: Response) {
    return handle(friends.POST, req, res);
  }

  @Post("api/friends/:id")
  postFriend(@Req() req: Request, @Res() res: Response) {
    return handle(friend.POST, req, res);
  }

  @Post("api/reports")
  postReports(@Req() req: Request, @Res() res: Response) {
    return handle(reports.POST, req, res);
  }

  @Put("api/push-token")
  putPushToken(@Req() req: Request, @Res() res: Response) {
    return handle(pushToken.PUT, req, res);
  }

  @Delete("api/push-token")
  deletePushToken(@Req() req: Request, @Res() res: Response) {
    return handle(pushToken.DELETE, req, res);
  }
}
