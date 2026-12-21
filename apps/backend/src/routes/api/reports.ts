import { and, count, eq, gt } from "drizzle-orm";

import { report } from "@/db/auth/social";
import { authDb } from "@/lib/auth/db";
import { getRequestUser } from "@/lib/auth/server";
import { MAX_REPORT_REASON, MAX_REPORTS_PER_DAY, type ReportKind } from "@stickere/shared/social/rules";
import { hideIfReported } from "@/lib/social/moderation";
import { fail, json, readJson, unauthorized } from "@/lib/social/server";

const KINDS: ReportKind[] = ["user", "pack", "sticker", "entry"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** Reports a person, a shared pack, a sticker or a challenge entry for review. Enough reports hide a pack or entry. */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const body = await readJson<{ kind: ReportKind; targetId: string; reason: string }>(request);
  const kind = body?.kind;
  const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (!kind || !KINDS.includes(kind) || !targetId || targetId.length > 100 || !reason) {
    return fail("INVALID_REQUEST", 400);
  }

  const [{ recent }] = await authDb
    .select({ recent: count() })
    .from(report)
    .where(and(eq(report.reporterId, user.id), gt(report.createdAt, new Date(Date.now() - DAY_MS))));
  if (recent >= MAX_REPORTS_PER_DAY) return fail("TOO_MANY_REPORTS", 429);

  await authDb.insert(report).values({
    id: crypto.randomUUID(),
    reporterId: user.id,
    kind,
    targetId,
    reason: reason.slice(0, MAX_REPORT_REASON),
  });
  await hideIfReported(kind, targetId);
  return json({ ok: true }, 201);
}
