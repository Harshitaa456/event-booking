import { Response } from "express";
import { ZodType } from "zod";

/**
 * Validates request data with a Zod schema and sends a 400 JSON response on failure.
 */
export function parseBody<T>(
  schema: ZodType<T>,
  data: unknown,
  res: Response
): T | null {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? "Invalid request payload",
    });
    return null;
  }
  return parsed.data;
}
