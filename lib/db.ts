import { Pool } from "pg";

export function runtimeUrl(env: NodeJS.ProcessEnv) {
  if (!env.UNFEED_WEB_DATABASE_URL && env.VERCEL_ENV !== "production")
    return env.DATABASE_URL;
  const url = env.UNFEED_WEB_DATABASE_URL;
  if (!url) throw new Error("Restricted Neon connection required");
  const parsed = new URL(url);
  if (
    parsed.username !== "unfeed_web" ||
    !parsed.password ||
    parsed.searchParams.get("sslmode") !== "verify-full" ||
    parsed.searchParams.has("user")
  )
    throw new Error("Check the restricted Neon web role and TLS mode");
  return url;
}
const globalDB = globalThis as typeof globalThis & { pool?: Pool };
export const db = (globalDB.pool ??= new Pool({
  connectionString: runtimeUrl(process.env),
  options: process.env.PGOPTIONS,
  // Warm serverless instances and the scheduled importer share Neon slots.
  max: process.env.VERCEL_ENV || process.env.UNFEED_DEMAND_VIEW === "1" ? 2 : 6,
  idleTimeoutMillis: 5000,
  statement_timeout: 5000,
  connectionTimeoutMillis: 6000,
}));
