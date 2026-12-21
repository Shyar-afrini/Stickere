import type { Unchecked } from "@/common/json-body.pipe";

/** POST /api/challenges/entries: the sticker picture, plus `visibility: "public"` to show it to everyone. */
export type EnterChallengeDto = Unchecked<{
  name: string;
  mimeType: string;
  width: number;
  height: number;
  /** Base64. */
  image: string;
  visibility: string;
}>;
