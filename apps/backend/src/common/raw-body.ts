import type { Request } from "express";

/**
 * Every request body arrives as raw bytes: `app.setup.ts` installs the raw parsers, with each part of the API's size
 * limit. `.backup` files and sounds are binary, and JSON is read with `JsonBodyPipe`, so a body that isn't JSON gets
 * the API's own error. This is the body as bytes, empty when there was none.
 */
export const bodyBytes = (req: Request): Buffer => (Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
