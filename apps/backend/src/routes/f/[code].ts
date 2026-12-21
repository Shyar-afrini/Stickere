import { eq } from "drizzle-orm";

import { profile } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { isInviteCode } from "@stickere/shared/social/rules";
import { linkPage } from "@/lib/social/link-page";

/** An invite link: names who invited (by handle only) and opens the app, which adds them as a friend. */
export async function GET(_request: Request, { code }: Record<string, string>) {
  const clean = code.toLowerCase();
  const [inviter] = isInviteCode(clean)
    ? await authDb.select({ handle: profile.handle }).from(profile).where(eq(profile.inviteCode, clean))
    : [];
  if (!inviter) {
    return linkPage({
      title: "Invite not found",
      description: "This invite link doesn’t work anymore. Ask your friend for a new one.",
      appUrl: "stickere://",
      status: 404,
    });
  }
  return linkPage({
    title: `@${inviter.handle} invited you`,
    description: "Make stickers with your friends on Stickerê. Open the app to add them as a friend.",
    appUrl: `stickere://friend/${clean}`,
  });
}
