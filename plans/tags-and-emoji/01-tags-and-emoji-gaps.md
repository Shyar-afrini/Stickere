# 01 · Tags and emoji gaps (P2)

## Issues
- **Orphan tags.** `setStickerTags` / `deleteSticker` / `deletePack` remove `sticker_tags` rows but never the
  `tags` rows. `getPopularTags` uses an inner join so the UI hides them, but the table only grows and
  `onConflictDoNothing` + select keeps working. Add `DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM
  sticker_tags)` at the end of those transactions (or at launch).
- **No tag limit per sticker.** The Tags tab accepts unlimited chips (`new-sticker.tsx:172`); cap at 10 and show
  the count. Silent truncation to 24 chars (`tags.ts:6`) is not shown to the user; set `maxLength` on the input.
- **Tags are never used for finding.** There is no search or filter anywhere (Packs, Map, Nearby). Tags,
  `story` and `placeName` are the only retrieval metadata. Plan a search sheet (name, tag, place, story) once
  the pack grid scales; until then tags only feed Rewind.
- **Emoji field has no live feedback.** `parseEmojis(emojiText)` runs only on save; typing a fourth emoji or
  text silently drops characters. Show the parsed result as a preview row and use `maxLength`.
- **Emoji needed for sharing** but the fallback `🙂` (`sticker-share.ts:18`) is applied silently; show the
  fallback on the field's placeholder or in the Export dialog.
- Comma-to-add (`new-sticker.tsx:381`) fails with IME composition on Android keyboards that insert the comma
  as part of a word; also handle `onSubmitEditing` (already) and `onBlur` to commit pending text.
- Pending tag text is lost on Save if the user typed but didn't press return: commit `tagText` in `save()`.

## Change
Orphan cleanup in `mutations.ts`; add caps; commit pending tag on save and on blur; emoji preview row.

## Checks
Unicode tags (Kurdish/Arabic, RTL), emoji with skin tones/flags, Gboard comma, 10+ tags, delete last sticker
that used a tag.
