import { ListRow, ListSection } from "@/components/ui";
import { megabytes, useCloudBackup } from "@/hooks/use-cloud-backup";

/** Account → Backup: restores the `.backup` kept in the account's online database (backing up is in Settings → Account). */
export function BackupSection() {
  const { latest, busy, backUp, restore } = useCloudBackup();

  return (
    <ListSection
      title="Backup"
      footer={
        latest
          ? `Last backup ${new Date(latest.createdAt).toLocaleString()} · ${megabytes(latest.size)}. Backups are kept on the Stickerê server and are not end-to-end encrypted.`
          : "Saves your packs and stickers to your account so you can restore them on a new phone. Backups are kept on the Stickerê server and are not end-to-end encrypted."
      }
    >
      <ListRow
        label="Back Up Now"
        tinted
        loading={busy === "backup"}
        onPress={busy ? undefined : backUp}
      />
      {latest ? (
        <ListRow
          label="Restore Latest Backup"
          detail={`${latest.stickerCount} stickers`}
          tinted
          loading={busy === "restore"}
          onPress={busy ? undefined : () => restore(latest)}
        />
      ) : null}
    </ListSection>
  );
}
