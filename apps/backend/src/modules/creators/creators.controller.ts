import { Controller, Get, Param } from "@nestjs/common";

import { CurrentUser, Public, type SessionUser } from "@/common/session-user";

import { CreatorsService } from "./creators.service";

/** Creator pages and Discover. Both answer signed out too, with what anyone may see. */
@Controller("api")
export class CreatorsController {
  constructor(private readonly creators: CreatorsService) {}

  @Public()
  @Get("creators/:handle")
  page(@CurrentUser() user: SessionUser | null, @Param("handle") handle: string) {
    return this.creators.page(handle, user?.id ?? null);
  }

  /** Public packs their creators chose to show in Discover, the most saved first. */
  @Public()
  @Get("discover")
  discover(@CurrentUser() user: SessionUser | null) {
    return this.creators.discover(user?.id ?? null);
  }
}
