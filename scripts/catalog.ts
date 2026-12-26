import { db } from "../lib/db";
import { indexCatalog } from "../lib/catalog";
db.query("alter table algorithms add column if not exists catalog_rank integer")
  .then(() => indexCatalog())
  .then((n) => console.log(n, "corpus feeds indexed"))
  .finally(() => db.end());
