import { Inject, Injectable } from "@nestjs/common";
import { count, eq } from "drizzle-orm";

import { ApiError, invalidRequest } from "@/common/api-error";
import type { SessionUser } from "@/common/session-user";
import { AUTH_DB, type Database } from "@/database/database.tokens";
import { profile } from "@/database/schema/social";
import { MAX_BIO } from "@stickere/shared/social/growth";
import { isValidHandle, normalizeHandle } from "@stickere/shared/social/rules";

import type { UpdateProfileDto } from "./dto/social.dto";
import { FriendsGraphService, type ProfileRow } from "./friends-graph.service";

@Injectable()
export class ProfileService {
  constructor(
    @Inject(AUTH_DB) private readonly authDb: Database,
    private readonly graph: FriendsGraphService,
  ) {}

  /** The profile as its owner sees it, with how many people joined through their invite (for invite rewards). */
  private async own(user: SessionUser, row: ProfileRow) {
    const [{ joined }] = await this.authDb.select({ joined: count() }).from(profile).where(eq(profile.invitedBy, user.id));
    return {
      profile: {
        id: user.id,
        name: user.name,
        handle: row.handle,
        inviteCode: row.inviteCode,
        isPublic: row.isPublic,
        bio: row.bio,
        invitesJoined: joined,
      },
    };
  }

  async get(user: SessionUser) {
    return this.own(user, await this.graph.ensureProfile(user.id, user.name));
  }

  /**
   * Changes any of the handle (409 when someone else has it), the bio, and whether the creator page is public. Making
   * it private also takes the user's packs out of Discover, since Discover only lists public creators.
   */
  async update(user: SessionUser, body: UpdateProfileDto) {
    if (!body) throw invalidRequest();
    const me = await this.graph.ensureProfile(user.id, user.name);
    const changes: Partial<ProfileRow> = {};

    if (body.handle !== undefined) {
      const handle = typeof body.handle === "string" ? normalizeHandle(body.handle) : "";
      if (!isValidHandle(handle)) throw new ApiError("INVALID_HANDLE", 400);
      if (handle !== me.handle) {
        const [taken] = await this.authDb
          .select({ userId: profile.userId })
          .from(profile)
          .where(eq(profile.handle, handle));
        if (taken) throw new ApiError("HANDLE_TAKEN", 409);
        changes.handle = handle;
      }
    }
    if (body.bio !== undefined) {
      if (typeof body.bio !== "string" || body.bio.trim().length > MAX_BIO) throw new ApiError("INVALID_BIO", 400);
      changes.bio = body.bio.trim();
    }
    if (body.isPublic !== undefined) changes.isPublic = body.isPublic === true;

    if (Object.keys(changes).length === 0) return this.own(user, me);
    let updated: ProfileRow;
    try {
      [updated] = await this.authDb.update(profile).set(changes).where(eq(profile.userId, user.id)).returning();
    } catch {
      // The handle was taken between the check and the update.
      throw new ApiError("HANDLE_TAKEN", 409);
    }
    return this.own(user, updated);
  }
}
