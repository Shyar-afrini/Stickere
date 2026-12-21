import { Readable } from "node:stream";

import type { Request as ExpressRequest, Response as ExpressResponse } from "express";

/**
 * A route handler in `src/routes`: web-standard `(request, params) => Response`, one per HTTP method. They know
 * nothing about Nest or Express, so the API tests call them directly; the controllers hand each request to one.
 */
export type WebHandler = (request: Request, params: Record<string, string>) => Response | Promise<Response>;

/** Express's request as a web `Request`. The body is streamed through untouched (Nest's body parser is off). */
export function toWebRequest(req: ExpressRequest): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const item of value) headers.append(name, item);
    else headers.set(name, value);
  }
  const url = new URL(req.originalUrl, `${req.protocol}://${req.get("host") ?? "localhost"}`);
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream<Uint8Array>) : undefined,
    // Required by Node's fetch for a streamed body.
    duplex: "half",
  } as RequestInit);
}

/** Writes a web `Response` (status, headers, every Set-Cookie, body) to Express's response. */
export async function sendWebResponse(res: ExpressResponse, response: Response) {
  res.status(response.status);
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") res.setHeader(name, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) res.setHeader("set-cookie", cookies);
  res.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
}

/** Runs a route handler for this request and sends its answer. Errors reach Nest's exception filter (500). */
export async function handle(handler: WebHandler, req: ExpressRequest, res: ExpressResponse) {
  const params: Record<string, string> = {};
  for (const [name, value] of Object.entries(req.params ?? {})) {
    if (typeof value === "string") params[name] = value;
  }
  await sendWebResponse(res, await handler(toWebRequest(req), params));
}
