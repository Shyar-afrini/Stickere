# Sharing

**Status:** shipped, gaps. Two paths: (a) export a pack to WhatsApp / Telegram through the native `sticker-kit`
module; (b) share a single sticker as a "postcard" card image (`share-sticker.tsx`, `share-card.tsx`) via
`expo-sharing`.

**Files:** `src/lib/sticker-share.ts`, `modules/sticker-kit/**` (Swift + Kotlin), `[id].tsx` (Export menu),
`src/app/(pages)/(packs)/share-sticker.tsx`, `src/components/share-card.tsx`, `src/lib/settings.ts`
(resume route).

Plans:
- [01-pack-export.md](01-pack-export.md)
- [02-sticker-card-share.md](02-sticker-card-share.md)
