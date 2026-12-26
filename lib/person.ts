import { createHash } from "node:crypto";
export const validToken = (value?: string) =>
  value && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
export const personId = (token: string) =>
  createHash("sha256").update(token).digest("hex");
