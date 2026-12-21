import { and, eq } from "drizzle-orm";

import { backup } from "@/db/backup/schema";
import { getRequestUser } from "@/lib/auth/server";
import { backupDb } from "@/lib/backup/server";

const mine = (id: string, userId: string) =>
  and(eq(backup.id, id), eq(backup.userId, userId));

const unauthorized = () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
const notFound = () => Response.json({ error: "NOT_FOUND" }, { status: 404 });

/** Downloads one of the signed-in user's `.backup` files. */
export async function GET(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const [row] = await backupDb
    .select({ data: backup.data, fileName: backup.fileName })
    .from(backup)
    .where(mine(id, user.id));
  if (!row) return notFound();
  return new Response(new Uint8Array(row.data), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${row.fileName}"`,
    },
  });
}

export async function DELETE(request: Request, { id }: Record<string, string>) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const removed = await backupDb
    .delete(backup)
    .where(mine(id, user.id))
    .returning({ id: backup.id });
  return removed.length ? Response.json({ ok: true }) : notFound();
}
