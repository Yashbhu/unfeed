import { unseen } from "./unseen";
import { createHash } from "node:crypto";
import { SaxesParser } from "saxes";
import { db } from "./db";
import { normalize, type Post } from "./content";

const validChannel = /^UC[A-Za-z0-9_-]{22}$/;
type Entry = Record<string, string>;

// Only accept the channel feed's Atom fields. Media URLs and descriptions
// never participate in identity, display, or subsequent requests.
export function videoEntries(xml: string, channel: string, now = Date.now()) {
  if (!validChannel.test(channel) || /<!(DOCTYPE|ENTITY)/i.test(xml))
    throw Error("Invalid channel feed");
  const xmlReader = new SaxesParser();
  const path: string[] = [];
  let fields: Entry = {},
    topAuthor = "",
    count = 0;
  const results: Post[] = [];
  const text = (value: string) => {
    const key = path.join("/");
    if (key === "feed/author/uri") topAuthor += value;
    if (
      path[1] === "entry" &&
      (path.length === 3 ||
        key === "feed/entry/author/name" ||
        key === "feed/entry/author/uri")
    ) {
      const k = path.slice(2).join("/");
      fields[k] = (fields[k] ?? "") + value;
    }
  };
  xmlReader.on("text", text);
  xmlReader.on("cdata", text);
  xmlReader.on("opentag", (tag) => {
    path.push(tag.name);
    if (path.length > 16 || path[0] !== "feed") throw Error("Unexpected XML");
    const key = path.join("/");
    if (key === "feed/entry") {
      if (++count > 32) throw Error("Too many entries");
      fields = {};
    }
    if (key === "feed/entry/link" && tag.attributes.rel === "alternate")
      fields.href = tag.attributes.href;
    if (key === "feed/entry/media:group/media:community/media:statistics")
      fields.views = tag.attributes.views;
  });
  xmlReader.on("closetag", () => {
    const entry = path.length === 2 && path[1] === "entry";
    path.pop();
    if (!entry) return;
    const id = fields["yt:videoId"]?.trim();
    const time = Date.parse(fields.published);
    const author = fields["author/name"]?.trim();
    if (
      !id ||
      !/^[A-Za-z0-9_-]{11}$/.test(id) ||
      fields.id?.trim() !== "yt:video:" + id ||
      fields["yt:channelId"]?.trim() !== channel ||
      fields["author/uri"]?.trim() !==
        "https://www.youtube.com/channel/" + channel ||
      ![
        "https://www.youtube.com/watch?v=" + id,
        "https://www.youtube.com/shorts/" + id,
      ].includes(fields.href) ||
      !Number.isFinite(time) ||
      time > now + 300000 ||
      time < now - 7 * 86400000 ||
      !author ||
      author.length > 180 ||
      !fields.title?.trim()
    )
      return;
    const views = Number(fields.views);
    results.push(
      normalize("YouTube", {
        videoUrl: fields.href,
        title: fields.title,
        channel: author,
        channelId: channel,
        published: fields.published,
        views: Number.isSafeInteger(views) && views >= 0 ? views : undefined,
      }),
    );
  });
  xmlReader.write(xml).close();
  if (topAuthor.trim() !== "https://www.youtube.com/channel/" + channel)
    throw Error("Channel mismatch");
  return results.sort((a, b) => b.date.localeCompare(a.date));
}

type Ticket = { ticket: string; channel: string };
async function fetchChannel({ ticket, channel }: Ticket) {
  const finish = async (proof: string | null, item?: Post) => {
    const {
      rows: [{ added }],
    } = await db.query<{ added: number }>(
      "select unfeed_finish_video($1,$2,$3) added",
      [ticket, proof, item ?? null],
    );
    return added;
  };
  try {
    const { proof, items } = await channelFeed(channel);
    const [next] = await unseen(items, 1);
    return await finish(proof, next);
  } catch (error) {
    await finish(null).catch(() => {});
    throw error;
  }
}

let pending: ReturnType<typeof check> | undefined;
export function directVideos() {
  return (pending ??= check().finally(() => {
    pending = undefined;
  }));
}
async function check() {
  const { rows } = await db.query<Ticket>(
    "select * from unfeed_claim_videos()",
  );
  const results = await Promise.allSettled(rows.map(fetchChannel));
  const completed = results.flatMap((x) =>
    x.status === "fulfilled" ? [x.value] : [],
  );
  if (results.length && !completed.length)
    throw Error("Channel feeds unavailable");
  return {
    requested: rows.length,
    failed: rows.length - completed.length,
    inserted: completed.reduce((a, b) => a + b, 0),
  };
}

export async function channelFeed(channel: string, deadline?: AbortSignal) {
  if (!validChannel.test(channel)) throw Error("Invalid channel");
  const r = await fetch(
    "https://www.youtube.com/feeds/videos.xml?channel_id=" + channel,
    {
      signal: deadline
        ? AbortSignal.any([deadline, AbortSignal.timeout(2700)])
        : AbortSignal.timeout(2700),
      redirect: "error",
      cache: "no-store",
      headers: { Accept: "application/atom+xml,application/xml,text/xml" },
    },
  );
  if (!r.ok || !r.body || !r.headers.get("content-type")?.includes("xml"))
    throw Error("Channel unavailable");
  const reader = r.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    if ((size += part.value.length) > 512 * 1024) {
      await reader.cancel();
      throw Error("Channel response too large");
    }
    chunks.push(part.value);
  }
  const bytes = Buffer.concat(chunks);
  const items = videoEntries(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    channel,
  );
  const proof = "atom:" + createHash("sha256").update(bytes).digest("hex");
  return { items, proof };
}
