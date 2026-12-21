import { Controller, Get, Header } from "@nestjs/common";

/** Railway's health check: answers without touching either database. */
@Controller()
export class HealthController {
  @Get("health")
  @Header("content-type", "text/plain")
  check() {
    return "ok";
  }
}
