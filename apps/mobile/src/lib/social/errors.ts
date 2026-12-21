import { showToast } from "@/components/ui";
import { Haptic } from "@/lib/haptics";

import { SOCIAL_ERROR_TEXT, SocialError } from "./client";

/** Runs a friends action with the app's feedback: a success tap, or an error buzz and a toast that says why. */
export async function withFeedback<T>(title: string, action: () => Promise<T>): Promise<T | undefined> {
  try {
    const out = await action();
    Haptic.success();
    return out;
  } catch (error) {
    Haptic.error();
    showToast(title, error instanceof SocialError ? SOCIAL_ERROR_TEXT[error.code] : SOCIAL_ERROR_TEXT.UNKNOWN);
    return undefined;
  }
}
