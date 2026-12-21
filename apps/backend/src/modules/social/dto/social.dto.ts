import type { Unchecked } from "@/common/json-body.pipe";
import type { ReportKind } from "@stickere/shared/social/rules";

/** PUT /api/profile: any of the three. */
export type UpdateProfileDto = Unchecked<{ handle: string; bio: string; isPublic: boolean }>;

/** POST /api/friends: `handle` sends a request, `code` (from an invite link) makes the friendship at once. */
export type AddFriendDto = Unchecked<{ handle: string; code: string }>;

export type FriendAction = "accept" | "decline" | "cancel" | "remove" | "block" | "unblock";
export const FRIEND_ACTIONS: FriendAction[] = ["accept", "decline", "cancel", "remove", "block", "unblock"];

/** POST /api/friends/:id. */
export type FriendActionDto = Unchecked<{ action: FriendAction }>;

/** POST /api/reports. */
export type ReportDto = Unchecked<{ kind: ReportKind; targetId: string; reason: string }>;

/** PUT and DELETE /api/push-token. */
export type PushTokenDto = Unchecked<{ token: string; platform: "ios" | "android" }>;
