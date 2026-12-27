import { parseArgs } from "node:util";
import { db } from "../lib/db";
import { retrievePublic } from "../lib/native-retrieval";
import { sources } from "../lib/platforms";
import { z } from "zod";

async function main() {
  const { values } = parseArgs({
    options: {
      topic: { type: "string" },
      source: { type: "string", multiple: true },
      limit: { type: "string" },
      refresh: { type: "boolean" },
    },
  });
  if (!values.topic) throw Error("Missing topic");
  const result = await retrievePublic({
    topic: values.topic,
    sources: values.source?.map((s) => z.enum(sources).parse(s)),
    limit: values.limit === undefined ? undefined : Number(values.limit),
    refresh: values.refresh,
  });
  console.log(JSON.stringify(result));
}
main()
  .catch(() => {
    console.error(
      "Retrieval failed. Check database access and use --topic <words> [--source <name>] [--limit 1..100] [--refresh]. Refresh requires the worker role.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.end());
