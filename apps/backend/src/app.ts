import { Hono } from "hono";

import * as auth from "@/routes/api/auth";
import * as backup from "@/routes/api/backup";
import * as backupItem from "@/routes/api/backup/[id]";
import * as challenges from "@/routes/api/challenges";
import * as challengeEntries from "@/routes/api/challenges/entries";
import * as challengeEntry from "@/routes/api/challenges/entries/[id]";
import * as challengeEntryImage from "@/routes/api/challenges/entries/[id]/image";
import * as challengeEntryVote from "@/routes/api/challenges/entries/[id]/vote";
import * as creator from "@/routes/api/creators/[handle]";
import * as discover from "@/routes/api/discover";
import * as drops from "@/routes/api/drops";
import * as drop from "@/routes/api/drops/[id]";
import * as dropCollect from "@/routes/api/drops/[id]/collect";
import * as dropImage from "@/routes/api/drops/[id]/image";
import * as friends from "@/routes/api/friends";
import * as friend from "@/routes/api/friends/[id]";
import * as packs from "@/routes/api/packs";
import * as pack from "@/routes/api/packs/[id]";
import * as packSaves from "@/routes/api/packs/[id]/saves";
import * as packStickers from "@/routes/api/packs/[id]/stickers";
import * as packSticker from "@/routes/api/packs/[id]/stickers/[stickerId]";
import * as packStickerImage from "@/routes/api/packs/[id]/stickers/[stickerId]/image";
import * as packStickerSound from "@/routes/api/packs/[id]/stickers/[stickerId]/sound";
import * as profile from "@/routes/api/profile";
import * as pushToken from "@/routes/api/push-token";
import * as reports from "@/routes/api/reports";
import * as sound from "@/routes/api/sound";
import * as creatorLink from "@/routes/c/[handle]";
import * as inviteLink from "@/routes/f/[code]";
import * as packLink from "@/routes/p/[id]";

/**
 * A route module: one web-standard handler per HTTP method it answers, `(request, params) => Response`.
 * The modules in `src/routes` mirror the URL (`routes/api/packs/[id].ts` is `/api/packs/:id`) and know nothing
 * about the server around them, so the tests call them directly.
 */
type Handler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;
type RouteModule = Partial<Record<(typeof METHODS)[number], Handler>>;

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

/** Every URL the server answers, and the module that answers it. */
const ROUTES: [path: string, route: RouteModule][] = [
  ["/api/auth/*", auth],
  ["/api/backup", backup],
  ["/api/backup/:id", backupItem],
  ["/api/challenges", challenges],
  ["/api/challenges/entries", challengeEntries],
  ["/api/challenges/entries/:id", challengeEntry],
  ["/api/challenges/entries/:id/image", challengeEntryImage],
  ["/api/challenges/entries/:id/vote", challengeEntryVote],
  ["/api/creators/:handle", creator],
  ["/api/discover", discover],
  ["/api/drops", drops],
  ["/api/drops/:id", drop],
  ["/api/drops/:id/collect", dropCollect],
  ["/api/drops/:id/image", dropImage],
  ["/api/friends", friends],
  ["/api/friends/:id", friend],
  ["/api/packs", packs],
  ["/api/packs/:id", pack],
  ["/api/packs/:id/saves", packSaves],
  ["/api/packs/:id/stickers", packStickers],
  ["/api/packs/:id/stickers/:stickerId", packSticker],
  ["/api/packs/:id/stickers/:stickerId/image", packStickerImage],
  ["/api/packs/:id/stickers/:stickerId/sound", packStickerSound],
  ["/api/profile", profile],
  ["/api/push-token", pushToken],
  ["/api/reports", reports],
  ["/api/sound", sound],
  // The web pages a pack link, an invite link or a creator link opens without the app.
  ["/p/:id", packLink],
  ["/f/:code", inviteLink],
  ["/c/:handle", creatorLink],
];

export function createApp() {
  const app = new Hono();

  // Railway's health check: answers without touching either database.
  app.get("/health", (c) => c.text("ok"));

  for (const [path, route] of ROUTES) {
    for (const method of METHODS) {
      const handler = route[method];
      if (handler) app.on(method, path, (c) => handler(c.req.raw, c.req.param()));
    }
  }

  app.notFound((c) => c.text("Not found", 404));
  app.onError((error, c) => {
    console.error(error);
    return c.text("Internal Server Error", 500);
  });
  return app;
}
