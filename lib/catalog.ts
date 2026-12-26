import { createHash } from "node:crypto";
import { db } from "./db";
import { sources, type Post } from "./content";
import { base, coverPresets, schema } from "./model";
import { discoverTopics } from "./topics";

// Build the directory on import. Reading and switching feeds never buys content.
export async function indexCatalog() {
  // The restricted importer can only write generated collections through
  // a checked, updatable view. User-owned algorithms remain inaccessible.
  const catalog =
    process.env.UNFEED_DEMAND_VIEW === "1" ? "worker_catalog" : "algorithms";
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(152304)");
    const { rows } = await c.query<{ data: Post }>(
      `
      with mode as (select exists(select from posts where run is not null) live)
      select p.data from unnest($1::text[]) s cross join mode
      cross join lateral (select data from posts where source=s and (run is not null)=mode.live
        and not exists(select from removed where target=id)
        order by published desc,id limit 160) p`,
      [sources],
    );
    const topics = discoverTopics(rows.map((r) => r.data));
    // Retired collections remain reachable from existing links and subscriptions.
    await c.query(
      `update ${catalog} set catalog_rank=null where owner='system' and catalog_rank is not null`,
    );
    for (const [index, t] of topics.entries()) {
      const digest = createHash("sha256")
        .update(t.label.toLowerCase())
        .digest();
      const id = "topic-" + digest.toString("hex").slice(0, 24);
      const config = schema.parse({
        ...base,
        name: t.label,
        art: digest[0] % coverPresets.length,
        description: "Posts about " + t.label + " from the shared library.",
        topics: [t.label],
        sources: sources.filter((s) => t.platforms.includes(s)),
        strict: false,
      });
      await c.query(
        `insert into ${catalog} as current_feed(id,owner,config,public,catalog_rank) values($1,'system',$2,true,$3)
        on conflict(id) do update set config=excluded.config,catalog_rank=excluded.catalog_rank,
        updated=case when current_feed.config<>excluded.config then now() else current_feed.updated end,
        revision=current_feed.revision+(current_feed.config<>excluded.config)::int
        where current_feed.owner='system'`,
        [id, config, index],
      );
    }
    await c.query("commit");
    return topics.length;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
