/** Requests as the app sends them; `user` stands in for the signed-in session (see the auth mock). */
export function request(
  path: string,
  init: { method?: string; body?: Uint8Array; user?: string; headers?: Record<string, string> } = {},
) {
  return new Request(`http://localhost${path}`, {
    method: init.method ?? "GET",
    body: init.body as BodyInit | undefined,
    headers: {
      ...(init.user ? { "x-test-user": init.user } : {}),
      ...(init.body ? { "content-type": "application/octet-stream" } : {}),
      ...init.headers,
    },
  });
}

/** Replaces `@/lib/auth/server`: the request's `x-test-user` header is the signed-in user, none means signed out. */
export const authMock = () => ({
  getRequestUser: async (req: Request) => {
    const id = req.headers.get("x-test-user");
    return id ? { id } : null;
  },
});
