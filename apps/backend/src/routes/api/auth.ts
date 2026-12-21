import { auth } from "@/lib/auth/server";

// Every Better Auth route (`/api/auth/*`): sign-in, sign-up, sessions, password and account deletion.
const handler = (request: Request) => auth.handler(request);

export const GET = handler;
export const POST = handler;
