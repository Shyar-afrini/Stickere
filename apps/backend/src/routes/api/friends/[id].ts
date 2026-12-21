import { and, eq } from "drizzle-orm";

import { block, friendship } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { notify } from "@/lib/push/server";
import { ensureProfile, fail, json, notFound, pairWhere, readJson, unauthorized } from "@/lib/social/server";
import { user as users } from "@/db/auth/schema";

type Action = "accept" | "decline" | "cancel" | "remove" | "block" | "unblock";
const ACTIONS: Action[] = ["accept", "decline", "cancel", "remove", "block", "unblock"];

/** Answers a request, removes a friend, or blocks and unblocks someone. `id` is the other person's user id. */
export async function POST(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ action: Action }>(request);
  const action = body?.action;
  if (!action || !ACTIONS.includes(action)) return fail("INVALID_REQUEST", 400);
  if (id === user.id) return fail("SELF", 400);

  const [row] = await authDb.select().from(friendship).where(pairWhere(user.id, id));
  const incoming = row?.status === "pending" && row.requesterId === id;
  const outgoing = row?.status === "pending" && row.requesterId === user.id;

  switch (action) {
    case "accept": {
      if (!incoming) return notFound();
      await authDb.update(friendship).set({ status: "accepted" }).where(pairWhere(user.id, id));
      const me = await ensureProfile(user.id, user.name);
      await notify([id], {
        title: "Friend request accepted",
        body: `${user.name} (@${me.handle}) accepted your friend request.`,
        url: "/friends",
      });
      return json({ status: "friends" });
    }
    case "decline":
    case "cancel":
    case "remove": {
      const allowed = action === "decline" ? incoming : action === "cancel" ? outgoing : row?.status === "accepted";
      if (!allowed) return notFound();
      await authDb.delete(friendship).where(pairWhere(user.id, id));
      return json({ status: "none" });
    }
    case "block": {
      const [exists] = await authDb.select({ id: users.id }).from(users).where(eq(users.id, id));
      if (!exists) return notFound();
      await authDb.insert(block).values({ blockerId: user.id, blockedId: id }).onConflictDoNothing();
      // Blocking ends the friendship and any request either way.
      await authDb.delete(friendship).where(pairWhere(user.id, id));
      return json({ status: "blocked" });
    }
    case "unblock": {
      const removed = await authDb
        .delete(block)
        .where(and(eq(block.blockerId, user.id), eq(block.blockedId, id)))
        .returning({ id: block.blockedId });
      return removed.length ? json({ status: "none" }) : notFound();
    }
  }
}
