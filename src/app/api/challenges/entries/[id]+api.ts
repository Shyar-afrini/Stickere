import { eq } from "drizzle-orm";

import { challengeEntry } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";
import { findEntry } from "@/lib/social/challenges-server";
import { json, notFound, unauthorized } from "@/lib/social/server";

/** Withdraws the user's own entry, with its votes. */
export async function DELETE(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const entry = await findEntry(id);
  if (!entry || entry.authorId !== user.id) return notFound();
  await backupDb.delete(challengeEntry).where(eq(challengeEntry.id, id));
  return json({ ok: true });
}
