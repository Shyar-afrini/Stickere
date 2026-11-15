# 01 · Pack export to WhatsApp / Telegram (P1)

## Issues
1. **Export is offered when it must fail.** `[id].tsx:89` shows Export for any non-empty pack; WhatsApp needs
   3–30 stickers, animated packs only from iOS and only all-or-nothing, Telegram refuses animated stickers.
   The user learns this only after tapping (`sticker-share.ts:42-90`). Compute a `shareability(pack, stickers)`
   result once and render per-app rows as disabled with the reason ("Needs 3 stickers · you have 2").
2. **Native errors are hidden.** `[id].tsx:61-68` maps anything that is not `ShareError`/`ERR_APP_NOT_INSTALLED`
   to "Something went wrong while sharing." The Kotlin `StickerImageException` (`StickerImages.kt:42`) names a
   temp file, not the sticker. Pass the sticker index/name into the exception and show "‘<name>’ is too large
   for WhatsApp (over 100 KB)".
3. **Tray icon** is always the first sticker (`sticker-share.ts:80`) while the pack card shows `coverPath`
   when set. Use the pack cover when it exists, else the first sticker.
4. **`isInstalled` is exported and unused.** Use it to hide or label rows ("WhatsApp not installed") before the
   attempt; remember iOS needs `LSApplicationQueriesSchemes` (present in `app.json`) and Android 11+ needs
   `<queries>` entries (verify in the manifest from the module/plugin).
5. **Stable identifier** `pack-${pack.id}` (`sticker-share.ts:77`): WhatsApp refuses to update an existing pack
   with the same identifier unless the contents/version change. If users re-export after editing, the old pack
   stays. Verify on device; if so, include a content hash or `image_data_version` and say "Re-added".
6. **Publisher fallback** `"Stickerê"` and `name` are not length-checked (WhatsApp: 128 chars). See
   packs/02 for caps.
7. **Resume route** is set before sharing and cleared in `finally` (`[id].tsx:57,72`). If the system kills the
   app while WhatsApp is open, `finally` never runs, so the route survives and `app/index.tsx` consumes it once
   (intended). But the same kill relocks everything (app-lock/01); on return the user sees the lock first, then
   the pack. Confirm the order and that the loading overlay (`setLoadingOverlay`) cannot remain stuck `true`
   after a process restart (it is module state, so it resets — good).
8. **Memory/time:** `shareToWhatsApp` renders up to 30 WebPs sequentially on the JS-awaited call; the overlay
   covers the UI, but there is no progress or cancel. Show "Preparing 12 of 30…" via a native event, or at
   least a timeout message after 20 s.
9. **Animated limit:** WhatsApp animated stickers are ≤ 500 KB / ≤ 10 s (Swift constants) but nothing tells the
   user which GIF exceeded it; same fix as item 2.
10. Web: `Platform.OS === "web"` check exists but the Export menu still renders on web builds.

## Change
Implement 1, 2, 3, 4, 8; verify 5 and 7 on real devices before coding.

## Checks
2/3/30/31 stickers, animated-only/mixed packs, WhatsApp/Telegram uninstalled, Business variants
(`WHATSAPP_PACKAGES`), kill app during share, repeat export after edit, large GIF, both platforms.
