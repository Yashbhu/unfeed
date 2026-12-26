import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AccountError } from "./account";
import { db } from "./db";
import { renderImage, CoverError } from "./covers";
import { profileInput, type MyCard } from "./profile";
import { HandleTaken, handleConflict, handleSchema } from "./handle";
import { preferences } from "./model";

export class StaleProfile extends Error {}
// Public card is an allowlist. Never select account IDs, revision, raw bytes or private preferences.
export const listedCard = `case when p.preferences->>'listed'='true' and card.account is not null
 then card.details || jsonb_build_object('photo',card.photo_id) end`;

// A preview is advisory. The database also checks the final claim inside
// the same transaction as the card, photo and visibility changes.
export async function checkHandle(person: string, input: unknown) {
  const handle = handleSchema.parse(input);
  const choices = [
    handle,
    ...Array.from({ length: 6 }, (_, i) => handle.slice(0, 22) + "_" + (i + 1)),
  ];
  const { rows } = await db.query<{ name: string }>(
    `select name from unnest($1::text[]) with ordinality as names(name,priority)
     where not exists(select from account_handles where handle=name and account<>$2::uuid)
       and not exists(select from removed where target='@'||name)
     order by priority limit 3`,
    [choices, person],
  );
  const available = rows[0]?.name === handle;
  return { available, suggestions: available ? [] : rows.map((r) => r.name) };
}

export async function saveProfile(person: string, input: unknown) {
  if (!z.uuid().safeParse(person).success)
    throw new AccountError("Sign in to edit your profile.");
  const {
    revision,
    handle,
    details,
    photo,
    listed,
    hideSuggestions,
    publicTopics,
  } = profileInput.parse(input);
  const keep = photo === "keep";
  const bytes =
    keep || photo === "remove"
      ? null
      : await renderImage(Buffer.from(photo, "base64"), true);
  if (details.sticker && (bytes || keep))
    throw new CoverError("Choose one picture.");
  const c = await db.connect();
  try {
    await c.query("begin");
    const owner = await c.query(
      "select handle from accounts where id=$1 for update",
      [person],
    );
    if (!owner.rowCount)
      throw new AccountError("Sign in to edit your profile.");
    const prior = (
      await c.query(
        "select revision,photo_id from profile_cards where account=$1",
        [person],
      )
    ).rows[0];
    if ((prior?.revision ?? null) !== revision) throw new StaleProfile();
    if (keep && !prior?.photo_id)
      throw new CoverError("Choose your photo again.");
    const previous: string = owner.rows[0].handle;
    if (handle && handle !== previous) {
      const renamed = await c.query(
        `update accounts set handle=$2 where id=$1
         and not exists(select from removed where target in ('@'||$2,'@'||$3))`,
        [person, handle, previous],
      );
      if (!renamed.rowCount) throw new HandleTaken();
    }
    const next = randomUUID();
    const id = keep ? prior.photo_id : bytes ? randomUUID() : null;
    await c.query(
      `insert into profile_cards(account, revision, details, photo_id, photo)
    values($1,$2,$3,$4,case when $6 then (select photo from profile_cards where account=$1) else $5::bytea end)
    on conflict(account) do update set revision=excluded.revision,details=excluded.details,
    photo_id=excluded.photo_id,photo=excluded.photo`,
      [person, next, details, id, bytes, keep],
    );
    const saved = await c.query(
      `insert into profiles(person,preferences) values($1,'{"interests":[],"muted":[]}'::jsonb||$2::jsonb)
      on conflict(person) do update set preferences=profiles.preferences||$2::jsonb returning preferences`,
      [person, { listed, hideSuggestions, publicTopics }],
    );
    const prefs = preferences.parse(saved.rows[0].preferences);
    await c.query("commit");
    return {
      handle: handle ?? previous,
      card: { ...details, photo: id, revision: next } satisfies MyCard,
      prefs,
    };
  } catch (e) {
    await c.query("rollback");
    if (handleConflict(e)) throw new HandleTaken();
    throw e;
  } finally {
    c.release();
  }
}
export async function loadPhoto(
  id: string,
  viewer: string | null,
): Promise<Buffer | undefined> {
  const r = await db.query(
    `select c.photo from profile_cards c join accounts a on a.id=c.account
   join profiles p on p.person=a.id::text
   where c.photo_id=$1 and (a.id::text=$2 or (
   p.preferences->>'listed'='true'
   and not exists(select from removed where target='@'||a.handle)
   and not exists(select from subscriptions where mode='block' and
      ((person=$2 and curator=a.id) or (person=a.id::text and curator::text=$2)))))`,
    [id, viewer],
  );
  return r.rows[0]?.photo;
}
