import { readFileSync } from "node:fs";
// Docker-only provisioning. Run once after migrations, never in the web process.
import { db } from "../lib/db";
async function provision() {
  const {
    WEB_DB_PASSWORD: web,
    WORKER_DB_PASSWORD: worker,
    PGPASSWORD: admin,
  } = process.env;
  if (
    !web ||
    !worker ||
    web.length < 20 ||
    worker.length < 20 ||
    new Set([web, worker, admin]).size !== 3
  )
    throw Error(
      "Provide separate web, worker and migration passwords of at least 20 characters.",
    );
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('unfeed.web_password',$1,true),set_config('unfeed.worker_password',$2,true)",
      [web, worker],
    );
    await c.query(`do $roles$
     begin
       if not exists(select from pg_roles where rolname='unfeed_web') then create role unfeed_web;end if;
       if not exists(select from pg_roles where rolname='unfeed_worker') then create role unfeed_worker;end if;
       execute format('alter role unfeed_web login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password %L',current_setting('unfeed.web_password'));
       execute format('alter role unfeed_worker login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password %L',current_setting('unfeed.worker_password'));
     end
   $roles$;`);
    await c.query(readFileSync("scripts/grants.sql", "utf8"));
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
provision()
  .catch(() => {
    console.error(
      "Role setup failed. Check the database and distinct runtime passwords (20+ characters).",
    );
    process.exitCode = 1;
  })
  .finally(() => db.end());
