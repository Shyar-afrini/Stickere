import { Injectable, type PipeTransform } from "@nestjs/common";

/**
 * Turns the raw body into the JSON object the DTO describes. A body that isn't a JSON object becomes `null`, and the
 * service answers with its own error (usually INVALID_REQUEST). Fields are not trusted: services check each one.
 */
@Injectable()
export class JsonBodyPipe implements PipeTransform<unknown, Record<string, unknown> | null> {
  transform(value: unknown) {
    if (!Buffer.isBuffer(value) || value.length === 0) return null;
    try {
      const body = JSON.parse(value.toString("utf8")) as unknown;
      return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
}

/** A DTO as it arrives: any field may be missing or of the wrong type until the service checked it. */
export type Unchecked<T> = { [K in keyof T]?: unknown } | null;
