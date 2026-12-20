import { getRequestUser } from "@/lib/auth/server";
import { challengeState } from "@/lib/social/challenges-server";
import { json, unauthorized } from "@/lib/social/server";

/**
 * This week's challenge with the entries the user may see (`?scope=friends`, the default, or `everyone` for public
 * entries too), their own entry, last week's winner in the same scope, and how many weeks they won.
 */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return unauthorized();
  const scope = new URL(request.url).searchParams.get("scope") === "everyone" ? "everyone" : "friends";
  return json(await challengeState(user.id, scope));
}
