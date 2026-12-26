import { z } from "zod";
import { createHash } from "node:crypto";
export const validToken = (value?: string) =>
  value && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
export const personId = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// pageViewer and identity only return an account UUID for an unexpired
// server session. Guest identities are token digests, never account IDs.
const accountId = z.uuid();
export const isAccountViewer = (person: string) =>
  accountId.safeParse(person).success;
