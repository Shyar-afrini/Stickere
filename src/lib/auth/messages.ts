import type { AuthentikErrorCode } from "@authentik/auth/expo";

/** Stickerê's own copy for every error code; the server's text is never shown. */
export const authMessages: Record<AuthentikErrorCode, string> = {
  INVALID_CREDENTIALS: "That email or password isn’t right.",
  ACCOUNT_TEMPORARILY_LOCKED: "Too many attempts. Try again in a few minutes.",
  EMAIL_NOT_VERIFIED: "Verify your email first, then sign in.",
  USER_ALREADY_EXISTS: "An account with this email already exists.",
  WEAK_PASSWORD: "Choose a stronger password.",
  TWO_FACTOR_REQUIRED: "Enter the code from your authenticator app.",
  INVALID_CODE: "That code isn’t right. Try again.",
  RATE_LIMITED: "Too many requests. Wait a moment and try again.",
  SESSION_EXPIRED: "Your session ended. Sign in again.",
  NETWORK: "Can’t reach the server. Check your connection.",
  TIMEOUT: "The server took too long to answer. Try again.",
  UNKNOWN: "Something went wrong. Try again.",
};

export const messageFor = (code: AuthentikErrorCode | undefined) =>
  authMessages[code ?? "UNKNOWN"] ?? authMessages.UNKNOWN;
