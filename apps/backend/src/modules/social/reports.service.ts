import { Inject, Injectable } from "@nestjs/common";
import { and, count, countDistinct, eq, gt } from "drizzle-orm";

import { ApiError, invalidRequest } from "@/common/api-error";
import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, BACKUP_DB, type Database } from "@/database/database.tokens";
import { challengeEntry, sharedPack } from "@/database/schema/backup";
import { report } from "@/database/schema/social";
import { HIDE_AFTER_REPORTS } from "@stickere/shared/social/growth";
import { MAX_REPORT_REASON, MAX_REPORTS_PER_DAY, type ReportKind } from "@stickere/shared/social/rules";

import type { ReportDto } from "./dto/social.dto";

const KINDS: ReportKind[] = ["user", "pack", "sticker", "entry"];
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ReportsService {
  constructor(
    @Inject(AUTH_DB) private readonly authDb: Database,
    @Inject(BACKUP_DB) private readonly backupDb: Database,
  ) {}

  /** Reports a person, a shared pack, a sticker or a challenge entry for review. Enough reports hide a pack or entry. */
  async create(user: SessionUser, body: ReportDto) {
    const kind = KINDS.find((item) => item === body?.kind);
    const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (!kind || !targetId || targetId.length > 100 || !reason) throw invalidRequest();

    const [{ recent }] = await this.authDb
      .select({ recent: count() })
      .from(report)
      .where(and(eq(report.reporterId, user.id), gt(report.createdAt, new Date(Date.now() - DAY_MS))));
    if (recent >= MAX_REPORTS_PER_DAY) throw new ApiError("TOO_MANY_REPORTS", 429);

    await this.authDb.insert(report).values({
      id: crypto.randomUUID(),
      reporterId: user.id,
      kind,
      targetId,
      reason: reason.slice(0, MAX_REPORT_REASON),
    });
    await this.hideIfReported(kind, targetId);
    return { ok: true };
  }

  /**
   * Reports from several different people hide a shared pack or a challenge entry from everyone but its owner, so
   * public things can't stay up while nobody is looking. Someone reviewing reports (docs/server.md) can clear
   * `hidden` again.
   */
  private async hideIfReported(kind: ReportKind, targetId: string) {
    if (kind !== "pack" && kind !== "entry") return false;
    const [{ reporters }] = await this.authDb
      .select({ reporters: countDistinct(report.reporterId) })
      .from(report)
      .where(and(eq(report.kind, kind), eq(report.targetId, targetId), eq(report.status, "open")));
    if (reporters < HIDE_AFTER_REPORTS) return false;
    if (kind === "pack") {
      await this.backupDb.update(sharedPack).set({ hidden: true }).where(eq(sharedPack.id, targetId));
    } else {
      await this.backupDb.update(challengeEntry).set({ hidden: true }).where(eq(challengeEntry.id, targetId));
    }
    return true;
  }
}
