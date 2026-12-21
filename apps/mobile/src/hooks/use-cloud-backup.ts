import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";

import { showToast } from "@/components/ui";
import {
  CloudBackupError,
  downloadCloudBackup,
  listCloudBackups,
  uploadCloudBackup,
  type CloudBackup,
} from "@/lib/backup/cloud";
import { BackupFormatError, MAX_BACKUP_BYTES } from "@/lib/backup/format";
import { BackupTooLargeError, restoreBackupFile } from "@/lib/backup/snapshot";
import { Haptic } from "@/lib/haptics";
import { reportError, track } from "@/lib/observe";

export const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function messageFor(error: unknown) {
  if (error instanceof BackupTooLargeError) {
    return `Your library is over the ${megabytes(MAX_BACKUP_BYTES)} backup limit.`;
  }
  if (error instanceof BackupFormatError) return "That backup is damaged.";
  if (error instanceof CloudBackupError) {
    if (error.code === "NETWORK") return "Can’t reach the server. Check your connection.";
    if (error.code === "UNAUTHORIZED") return "Your session ended. Sign in again.";
    if (error.code === "TOO_LARGE") {
      return `Your library is over the ${megabytes(MAX_BACKUP_BYTES)} backup limit.`;
    }
  }
  return "Something went wrong. Try again.";
}

/** The signed-in user's online backup: the newest one, and the two things to do with it. Use only while signed in. */
export function useCloudBackup() {
  const [latest, setLatest] = useState<CloudBackup | null>(null);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLatest((await listCloudBackups())[0] ?? null);
    } catch {
      setLatest(null);
    }
  }, []);

  useEffect(() => {
    let live = true;
    listCloudBackups()
      .then((backups) => live && setLatest(backups[0] ?? null))
      .catch(() => live && setLatest(null));
    return () => {
      live = false;
    };
  }, []);

  const run = async (kind: "backup" | "restore", action: () => Promise<string>) => {
    setBusy(kind);
    try {
      const done = await action();
      Haptic.success();
      showToast(done);
    } catch (error) {
      // A dropped connection or an expired session is expected; anything else is worth seeing.
      if (!(error instanceof CloudBackupError && error.code !== "UNKNOWN")) {
        reportError(error);
      }
      Haptic.error();
      showToast(messageFor(error));
    } finally {
      setBusy(null);
    }
  };

  const backUp = () =>
    run("backup", async () => {
      const saved = await uploadCloudBackup();
      track("backup_uploaded", { stickers: saved.stickerCount });
      await refresh();
      return "Backup saved";
    });

  const restore = (backup: CloudBackup) =>
    Alert.alert(
      "Restore this backup?",
      `This replaces the packs and stickers on this device with the backup from ${new Date(backup.createdAt).toLocaleDateString()}.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Restore",
          style: "destructive",
          onPress: () =>
            run("restore", async () => {
              const restored = await restoreBackupFile(
                await downloadCloudBackup(backup.id),
              );
              track("backup_restored", { stickers: restored.stickers });
              return `Restored ${restored.stickers} stickers`;
            }),
        },
      ],
    );

  return { latest, busy, backUp, restore };
}
