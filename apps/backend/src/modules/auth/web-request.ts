import type { Request as ExpressRequest, Response as ExpressResponse } from "express";

import { bodyBytes } from "@/common/raw-body";

/** Express's request headers as web `Headers` (what Better Auth reads). */
export function headersOf(req: ExpressRequest) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const item of value) headers.append(name, item);
    else headers.set(name, value);
  }
  return headers;
}

/** Express's request as a web `Request`, for Better Auth's handler. */
export function toWebRequest(req: ExpressRequest): Request {
  const url = new URL(req.originalUrl, `${req.protocol}://${req.get("host") ?? "localhost"}`);
  const body = bodyBytes(req);
  return new Request(url, {
    method: req.method,
    headers: headersOf(req),
    body: req.method === "GET" || req.method === "HEAD" || body.length === 0 ? undefined : new Uint8Array(body),
  });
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
