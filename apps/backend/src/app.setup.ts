import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import express, { type NextFunction, type Request, type Response } from "express";

import { MAX_IMAGE_BODY_BYTES } from "@/common/image-upload";
import { MAX_STICKER_BODY_BYTES } from "@/modules/packs/packs.service";
import { MAX_BACKUP_BYTES } from "@stickere/shared/backup/format";
import { MAX_SOUND_UPLOAD_BYTES } from "@stickere/shared/sound/format";

/**
 * The most each part of the API reads. A body over its limit is refused before it is read, from its Content-Length
 * when it has one. Anything not listed is JSON (the largest is a shared sticker with its sound).
 */
const BODY_LIMITS: [path: string, bytes: number][] = [
  ["/api/backup", MAX_BACKUP_BYTES],
  ["/api/sound", MAX_SOUND_UPLOAD_BYTES],
  ["/api/challenges/entries", MAX_IMAGE_BODY_BYTES],
  ["/api/drops", MAX_IMAGE_BODY_BYTES],
];

const tooLarge = (res: Response) => res.status(413).json({ error: "TOO_LARGE" });

const limitFor = (path: string) =>
  BODY_LIMITS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1] ?? MAX_STICKER_BODY_BYTES;

const parsers = new Map<number, ReturnType<typeof express.raw>>();
const parserFor = (limit: number) => {
  if (!parsers.has(limit)) parsers.set(limit, express.raw({ type: () => true, limit }));
  return parsers.get(limit)!;
};

/**
 * Reads every body as bytes, up to its part of the API's limit. A declared Content-Length over the limit is answered
 * at once, without waiting for the bytes, and the connection is closed so they aren't read either.
 */
function rawBody(req: Request, res: Response, next: NextFunction) {
  const limit = limitFor(req.path);
  if (Number(req.headers["content-length"] ?? 0) > limit) {
    res.setHeader("connection", "close");
    tooLarge(res);
    return;
  }
  parserFor(limit)(req, res, next);
}

/**
 * Settings shared by the server and the tests. Create the app with `{ bodyParser: false }`, then call this.
 * - Every body arrives as raw bytes (`common/raw-body.ts`): `.backup` files and sounds are binary, JSON is read with
 *   `JsonBodyPipe`, and Better Auth gets the bytes it was sent.
 * - A body over its limit answers 413 `{ "error": "TOO_LARGE" }`.
 * - Railway's edge terminates https: trust its X-Forwarded-* headers for the request's protocol and address.
 * - Railway sends SIGTERM when the service sleeps or is redeployed: finish open requests, then exit cleanly.
 */
export function configureApp(app: INestApplication) {
  const server = app as NestExpressApplication;
  server.set("trust proxy", true);
  server.use(rawBody);
  server.use((error: { type?: string }, _req: Request, res: Response, next: NextFunction) => {
    // A body without a Content-Length that turned out too large.
    if (error?.type === "entity.too.large") tooLarge(res);
    else next(error);
  });
  server.enableShutdownHooks();
  return app;
}
