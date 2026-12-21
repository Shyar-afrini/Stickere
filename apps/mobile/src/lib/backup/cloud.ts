import { fetch } from "expo/fetch";

import { getAuthClient } from "@/lib/auth/client";
import { getAuthUrl } from "@/lib/auth/config";

import { createBackupFile } from "./snapshot";

/** The online copies of the signed-in user's library: `.backup` files kept in the account database. */
export type CloudBackup = {
  id: string;
  fileName: string;
  size: number;
  packCount: number;
  stickerCount: number;
  createdAt: string;
};

export class CloudBackupError extends Error {
  constructor(readonly code: "UNAUTHORIZED" | "TOO_LARGE" | "NETWORK" | "UNKNOWN") {
    super(code);
  }
}

// The Better Auth session cookie lives in SecureStore; it is sent by hand because these routes are plain fetches.
async function call(path: string, init: { method?: string; body?: Uint8Array } = {}) {
  const cookie = await getAuthClient().getCookie();
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(`${getAuthUrl()}/api/backup${path}`, {
      method: init.method,
      body: init.body as Uint8Array<ArrayBuffer> | undefined,
      headers: {
        cookie,
        ...(init.body ? { "content-type": "application/octet-stream" } : {}),
      },
      credentials: "omit",
    });
  } catch {
    throw new CloudBackupError("NETWORK");
  }
  if (response.ok) return response;
  if (response.status === 401) throw new CloudBackupError("UNAUTHORIZED");
  if (response.status === 413) throw new CloudBackupError("TOO_LARGE");
  throw new CloudBackupError("UNKNOWN");
}

export async function listCloudBackups() {
  const response = await call("");
  const { backups } = (await response.json()) as { backups: CloudBackup[] };
  return backups;
}

/** Builds a `.backup` from the library on this device and uploads it. */
export async function uploadCloudBackup() {
  const response = await call("", { method: "POST", body: await createBackupFile() });
  const { backup } = (await response.json()) as { backup: CloudBackup };
  return backup;
}

export async function downloadCloudBackup(id: string) {
  const response = await call(`/${id}`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function deleteCloudBackup(id: string) {
  await call(`/${id}`, { method: "DELETE" });
}
