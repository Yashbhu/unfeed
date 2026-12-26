import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { handleConflict, handleSchema, HandleTaken } from "./handle";
import { db } from "./db";
import { personId } from "./person";
const payload = z.object({
  op: z.enum(["register", "login"]),
  handle: handleSchema,
  password: z.string().min(12).max(128),
  adopt: z.boolean().optional(),
});
export class AccountError extends Error {}
export async function identity(token: string) {
  const digest = personId(token);
  const r = await db.query(
    "select account::text from sessions where digest=$1 and expires>now()",
    [digest],
  );
  return r.rows[0]?.account ?? digest;
}
let inFlight = 0;
async function derive(password: string, salt: Buffer) {
  if (inFlight >= 2) throw new AccountError("Busy. Try again shortly.");
  inFlight++;
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        salt,
        64,
        { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
        (err, key) => (err ? reject(err) : resolve(key)),
      ),
    );
  } finally {
    inFlight--;
  }
}
export async function throttle(bucket: string, n: number) {
  const r = await db.query(
    `insert into auth_limits values($1,1,now()+interval '5 minutes')
 on conflict(bucket) do update set attempts=case when auth_limits.until_time<now() then 1 else auth_limits.attempts+1 end,
 until_time=case when auth_limits.until_time<now() then excluded.until_time else auth_limits.until_time end
 where auth_limits.attempts<$2 or auth_limits.until_time<now() returning attempts`,
    [bucket, n],
  );
  if (!r.rowCount)
    throw new AccountError("Too many attempts. Try again in five minutes.");
}
export async function account(token: string, input: unknown) {
  const prior = personId(token);
  const next = randomBytes(32).toString("hex");
  if (z.object({ op: z.literal("logout") }).safeParse(input).success) {
    await db.query("delete from sessions where digest=$1", [prior]);
    return next;
  }
  const { op, handle, password, adopt } = payload.parse(input);
  if ((await identity(token)) !== prior)
    throw new AccountError("Sign out first.");
  await throttle("global", 120);
  await throttle("handle:" + handle, 10);
  const found =
    op === "login"
      ? (
          await db.query(
            "select id,salt,verifier from accounts where handle=$1 and not exists(select from clerk_accounts where account=accounts.id)",
            [handle],
          )
        ).rows[0]
      : null;
  const salt = found?.salt ?? randomBytes(16),
    verifier = await derive(password, salt);
  if (op === "login" && (!found || !timingSafeEqual(verifier, found.verifier)))
    throw new AccountError("Check your handle and password.");
  const id = found?.id ?? randomUUID();
  const c = await db.connect();
  try {
    await c.query("begin");
    if (op === "register") {
      const r = await c.query(
        `insert into accounts(id,handle,salt,verifier)
         select $1,$2,$3,$4 where not exists(select from removed where target='@'||$2)
         on conflict do nothing returning id`,
        [id, handle, salt, verifier],
      );
      if (!r.rowCount) throw new AccountError(new HandleTaken().message);
      await initializeProfile(c, id, adopt ? prior : undefined);
    }
    await c.query(
      "insert into sessions values($1,$2,now()+interval '30 days')",
      [personId(next), id],
    );
    await c.query("delete from sessions where expires<=now()");
    await c.query("commit");
    return next;
  } catch (e) {
    await c.query("rollback");
    if (handleConflict(e)) throw new AccountError(new HandleTaken().message);
    throw e;
  } finally {
    c.release();
  }
}

// Run once, in the account creation transaction. A later sign-in must
// never relist an account or change an existing privacy choice.
async function initializeProfile(
  c: import("pg").PoolClient,
  id: string,
  guest?: string,
) {
  if (guest) await adoptLibrary(c, id, guest);
  // Guest feed interests stay separate from explicitly shared publicTopics.
  await c.query(
    `insert into profiles(person, preferences)
     values ($1, '{"interests":[],"muted":[],"listed":true}'::jsonb)
     on conflict(person) do update
     set preferences = '{"listed":true}'::jsonb || profiles.preferences
     where not (profiles.preferences ? 'listed')`,
    [id],
  );
}

async function adoptLibrary(
  c: import("pg").PoolClient,
  id: string,
  prior: string,
) {
  for (const table of [
    "follows",
    "reactions",
    "profiles",
    "subscriptions",
    "feed_covers",
  ])
    await c.query("update " + table + " set person=$1 where person=$2", [
      id,
      prior,
    ]);
  await c.query("update algorithms set owner=$1 where owner=$2", [id, prior]);
}

// Called only after the provider has authenticated the subject. Never merge
// identities by public handle or email address.
export async function providerSession(
  token: string,
  issuer: string,
  subject: string,
  adopt: boolean,
) {
  const prior = personId(token);
  if ((await identity(token)) !== prior)
    throw new AccountError("Already signed in");
  const c = await db.connect();
  const next = randomBytes(32).toString("hex");
  try {
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
      issuer + "|" + subject,
    ]);
    const existing = await c.query(
      "select account from clerk_accounts where issuer=$1 and subject=$2",
      [issuer, subject],
    );
    const id = existing.rows[0]?.account ?? randomUUID();
    if (!existing.rowCount) {
      // A generated public alias keeps a real name private by default.
      await c.query(
        "insert into accounts(id,handle,salt,verifier) values($1,$2,$3,$4)",
        [
          id,
          "reader_" + randomBytes(5).toString("hex"),
          randomBytes(16),
          randomBytes(64),
        ],
      );
      await c.query("insert into clerk_accounts values($1,$2,$3)", [
        issuer,
        subject,
        id,
      ]);
      await initializeProfile(c, id, adopt ? prior : undefined);
    }
    await c.query(
      "insert into sessions values($1,$2,now()+interval '30 days')",
      [personId(next), id],
    );
    await c.query("delete from sessions where expires<=now()");
    await c.query("commit");
    return { next, created: !existing.rowCount };
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
}
