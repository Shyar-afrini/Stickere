import { Controller, Get, Header } from "@nestjs/common";

import { NoSession } from "@/common/session-user";

/** Railway's health check: answers without touching either database. */
@NoSession()
@Controller()
export class HealthController {
  @Get("health")
  @Header("content-type", "text/plain")
  check() {
    return "ok";
  }
}
