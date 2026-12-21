import { eq } from "drizzle-orm";
import * as Location from "expo-location";
import Storage from "expo-sqlite/kv-store";

import { db } from "@/db";
import { createPack, createSticker } from "@/db/mutations";
import { packs } from "@/db/schema";
import { describePoint } from "@/lib/location";

import { downloadToCache, imageExtension } from "./client";
import { dropImagePath, type DropInfo } from "@stickere/shared/social/growth";

/** The app's side of sticker drops: where the phone is, and keeping a collected sticker. */

/** The phone's position now, or null when location access is off. Precise, since drops are collected within 150 m. */
export async function currentPosition() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return null;
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { latitude: coords.latitude, longitude: coords.longitude };
}

const FOUND_PACK = "foundOnMapPackId";

/** The local pack collected drops go into, made the first time (or again, if the user deleted it). */
function foundPackId() {
  const stored = Number(Storage.getItemSync(FOUND_PACK));
  if (stored && db.select({ id: packs.id }).from(packs).where(eq(packs.id, stored)).get()) return stored;
  const pack = createPack({ name: "Found on the Map" });
  Storage.setItemSync(FOUND_PACK, String(pack.id));
  return pack.id;
}

/**
 * Saves a collected drop as a sticker on this phone, credited to whoever left it and placed where it was found, so
 * it also shows on the user's own map.
 */
export async function saveCollectedDrop(drop: DropInfo) {
  const uri = await downloadToCache(dropImagePath(drop.id), `drop-${drop.id}${imageExtension(drop.mimeType)}`);
  return createSticker({
    packId: foundPackId(),
    name: drop.name,
    sourceUri: uri,
    width: drop.width,
    height: drop.height,
    mimeType: drop.mimeType,
    location: await describePoint(drop.latitude, drop.longitude),
    credit: { remixOfId: `drop:${drop.id}`, handle: drop.author.handle },
  });
}
