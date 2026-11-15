import { handleAuthLink } from "@authentik/auth/expo";

/**
 * Deep links reach the router through here. Sign-in links (email verification, password reset, magic link) have no
 * screen of their own, so they open the app normally; OAuth callbacks go through untouched for Better Auth.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const link = handleAuthLink(path);
    if (link.kind === "none" || link.kind === "oauth-callback") return path;
    return "/";
  } catch {
    return path;
  }
}
