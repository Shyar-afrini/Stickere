export type StickerApp = "whatsapp" | "telegram";

export type StickerInput = {
  /** file:// URI of the sticker image. */
  uri: string;
  emojis: string[];
  /**
   * file:// URI of the sound WhatsApp plays when the sticker is tapped: Ogg Opus (`.opus`) or AAC (`.m4a`),
   * at most 10 s and 256 KB. WhatsApp only; Telegram ignores it. Check it first: one bad sound fails the pack.
   */
  soundUri?: string;
};

export type WhatsAppPack = {
  identifier: string;
  name: string;
  publisher: string;
  /** file:// URI of the tray icon source (resized to 96×96 natively). */
  trayUri: string;
  stickers: StickerInput[];
  /** Every sticker is a GIF, sent as an animated WebP. Only supported on iOS for now. */
  animated?: boolean;
  /**
   * Store pages of this app. WhatsApp shows them to people who receive a sticker from the pack, so they can get
   * the app. Leave empty until the app is published.
   */
  androidPlayStoreLink?: string;
  iosAppStoreLink?: string;
};

export type TelegramPack = {
  stickers: StickerInput[];
};

export type MakeStickerOptions = {
  /** Adds a white die-cut border around the subject. */
  outline: boolean;
};

export type MadeSticker = {
  /** file:// URI of a transparent PNG in the cache directory. */
  uri: string;
  width: number;
  height: number;
};
