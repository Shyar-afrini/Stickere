/** Splits "2.26.48.10" (or "2.26.48.10-beta") into its numbers. */
const parts = (version: string) =>
  version
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number);

/**
 * Whether `version` is older than `minimum`, compared part by part. Missing parts count as 0, so "2.26" is
 * older than "2.26.48.10". An empty or unreadable version is not treated as older: it is unknown.
 */
export function isVersionBelow(version: string, minimum: readonly number[]) {
  const actual = parts(version);
  if (actual.length === 0) return false;
  for (let i = 0; i < minimum.length; i++) {
    const part = actual[i] ?? 0;
    if (part !== minimum[i]) return part < minimum[i];
  }
  return false;
}
