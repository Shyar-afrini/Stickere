import { Controller, Delete, Get, Post, Put, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import * as challenges from "@/routes/api/challenges";
import * as entries from "@/routes/api/challenges/entries";
import * as entry from "@/routes/api/challenges/entries/[id]";
import * as entryImage from "@/routes/api/challenges/entries/[id]/image";
import * as vote from "@/routes/api/challenges/entries/[id]/vote";
import { handle } from "@/web/handle";

/** The weekly challenge: entries, votes and their images. */
@Controller()
export class ChallengesController {
  @Get("api/challenges")
  getChallenges(@Req() req: Request, @Res() res: Response) {
    return handle(challenges.GET, req, res);
  }

  @Post("api/challenges/entries")
  postEntries(@Req() req: Request, @Res() res: Response) {
    return handle(entries.POST, req, res);
  }

  @Delete("api/challenges/entries/:id")
  deleteEntry(@Req() req: Request, @Res() res: Response) {
    return handle(entry.DELETE, req, res);
  }

  @Get("api/challenges/entries/:id/image")
  getEntryImage(@Req() req: Request, @Res() res: Response) {
    return handle(entryImage.GET, req, res);
  }

  @Put("api/challenges/entries/:id/vote")
  putVote(@Req() req: Request, @Res() res: Response) {
    return handle(vote.PUT, req, res);
  }

  @Delete("api/challenges/entries/:id/vote")
  deleteVote(@Req() req: Request, @Res() res: Response) {
    return handle(vote.DELETE, req, res);
  }
}
