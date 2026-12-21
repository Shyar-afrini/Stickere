import { and, countDistinct, eq } from "drizzle-orm";

import { report } from "@/db/auth/social";
import { challengeEntry, sharedPack } from "@/db/backup/schema";
import { authDb } from "@/lib/auth/db";
import { backupDb } from "@/lib/backup/server";

import { HIDE_AFTER_REPORTS } from "@stickere/shared/social/growth";
import type { ReportKind } from "@stickere/shared/social/rules";

/**
 * Server-only. Reports from several different people hide a shared pack or a challenge entry from everyone but its
 * owner, so public things can't stay up while nobody is looking. Someone reviewing reports (docs/server.md) can
 * clear `hidden` again.
 */
export async function hideIfReported(kind: ReportKind, targetId: string) {
  if (kind !== "pack" && kind !== "entry") return false;
  const [{ reporters }] = await authDb
    .select({ reporters: countDistinct(report.reporterId) })
    .from(report)
    .where(and(eq(report.kind, kind), eq(report.targetId, targetId), eq(report.status, "open")));
  if (reporters < HIDE_AFTER_REPORTS) return false;
  if (kind === "pack") {
    await backupDb.update(sharedPack).set({ hidden: true }).where(eq(sharedPack.id, targetId));
  } else {
    await backupDb.update(challengeEntry).set({ hidden: true }).where(eq(challengeEntry.id, targetId));
  }
  return true;
}
