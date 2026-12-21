/** Stickerê's own copy for the Better Auth error codes we handle. The server's text is never shown. */
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email or password isn’t right.",
  INVALID_PASSWORD: "That password isn’t right.",
  INVALID_EMAIL: "Enter a valid email address.",
  USER_ALREADY_EXISTS: "An account with this email already exists.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists.",
  PASSWORD_TOO_SHORT: "Choose a longer password.",
  PASSWORD_TOO_LONG: "Choose a shorter password.",
  EMAIL_NOT_VERIFIED: "Verify your email first, then sign in.",
  SESSION_EXPIRED: "Your session ended. Sign in again.",
  SESSION_NOT_FRESH: "Your session ended. Sign in again.",
};

/** Maps a Better Auth error to Stickerê's copy. Unknown codes and rate limits fall back to generic text. */
export function messageFor(error: { code?: string; status?: number }) {
  if (error.status === 429) {
    return "Too many requests. Wait a moment and try again.";
  }
  return (
    (error.code && messages[error.code]) || "Something went wrong. Try again."
  );
}
