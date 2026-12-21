import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";

import { CurrentUser, Public, type SessionUser } from "@/common/session-user";

import type { LinkPage } from "./link-page";
import { LinksService } from "./links.service";

/** Sends a link page as-is: its own status (404 for a link to nothing), headers and HTML. */
const send = (res: Response, page: LinkPage) => res.status(page.status).set(page.headers).send(page.html);

/** Share links: `/p/:id` (a pack), `/f/:code` (an invite), `/c/:handle` (a creator). Anyone may open them. */
@Public()
@Controller()
export class LinksController {
  constructor(private readonly links: LinksService) {}

  @Get("p/:id")
  async pack(@CurrentUser() user: SessionUser | null, @Param("id") id: string, @Res() res: Response) {
    send(res, await this.links.pack(id, user?.id ?? null));
  }

  @Get("f/:code")
  async invite(@Param("code") code: string, @Res() res: Response) {
    send(res, await this.links.invite(code));
  }

  @Get("c/:handle")
  async creator(@CurrentUser() user: SessionUser | null, @Param("handle") handle: string, @Res() res: Response) {
    send(res, await this.links.creator(handle, user?.id ?? null));
  }
}
