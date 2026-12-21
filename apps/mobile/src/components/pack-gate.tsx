import { eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import type { ReactNode } from "react";

import { LockScreen } from "@/components/lock-screen";
import { Screen } from "@/components/ui";
import { db } from "@/db";
import { packs, stickers } from "@/db/schema";
import { unlockPack, useLockState } from "@/lib/lock-state";

type Props = {
  /** The pack whose content the screen shows. */
  packId?: number | null;
  /** Or a sticker: its pack is looked up, and follows the sticker if it moves. */
  stickerId?: number | null;
  children: ReactNode;
};

/**
 * Shows `children` only while their pack is open. A screen pushed above a locked pack (a sticker, the editor, the
 * share sheet) is replaced by the lock screen as soon as the pack locks again, e.g. after a trip to the background.
 */
export function PackGate({ packId, stickerId, children }: Props) {
  const { data: stickerRows, updatedAt: stickerRead } = useLiveQuery(
    db
      .select({ packId: stickers.packId })
      .from(stickers)
      .where(eq(stickers.id, stickerId ?? -1))
      .limit(1),
    [stickerId],
  );
  const targetId =
    stickerId != null ? (stickerRows[0]?.packId ?? null) : (packId ?? null);
  const { data: packRows, updatedAt } = useLiveQuery(
    db
      .select({ name: packs.name, isLocked: packs.isLocked })
      .from(packs)
      .where(eq(packs.id, targetId ?? -1))
      .limit(1),
    [targetId],
  );
  const { unlockedPacks } = useLockState();
  const pack = packRows[0];

  // Until the pack has been read, show nothing rather than content that may be locked.
  if (
    (stickerId != null && stickerRead === undefined) ||
    (targetId !== null && updatedAt === undefined)
  ) {
    return <Screen bg="systemGroupedBackground" />;
  }
  if (targetId !== null && pack?.isLocked && !unlockedPacks.has(targetId)) {
    return (
      <LockScreen title={pack.name} onUnlock={() => unlockPack(targetId)} />
    );
  }
  return children;
}
