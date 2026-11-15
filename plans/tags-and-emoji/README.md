# Tags and emoji

**Status:** shipped. Tags are shared rows (`tags.name` unique) joined through `sticker_tags`; emoji are stored as
a JSON array on the sticker. `parseEmojis` (`lib/emoji.ts`) correctly caps at 3 and handles flags, keycaps and ZWJ.

**Files:** `src/lib/tags.ts`, `src/lib/emoji.ts`, `src/db/mutations.ts` (`setStickerTags`),
`src/app/(pages)/(packs)/new-sticker.tsx` (Tags tab).

Plans:
- [01-tags-and-emoji-gaps.md](01-tags-and-emoji-gaps.md)
