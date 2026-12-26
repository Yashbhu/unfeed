import { z } from "zod";

export const normalizeHandle = (value: string) =>
  value.trim().replace(/^@/, "").toLowerCase();

export const handleHint = "Use 3–24 letters, numbers or underscores.";
export const handleSchema = z
  .string()
  .max(64)
  .transform(normalizeHandle)
  .pipe(z.string().regex(/^[a-z0-9_]{3,24}$/, handleHint));

export class HandleTaken extends Error {
  constructor() {
    super("That handle is taken. Try another.");
  }
}

export function handleConflict(error: unknown) {
  const pg = error as { code?: string; constraint?: string } | null;
  return (
    pg?.code === "23505" &&
    (pg.constraint === "accounts_handle_key" ||
      pg.constraint === "account_handles_pkey")
  );
}
