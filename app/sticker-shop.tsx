import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Search, X } from "lucide-react";
import { Art } from "./decals";
import { api } from "./client-api";
import { packs, shelf, stickerNames, type StickerName } from "../lib/stickers";
import type { Pref } from "../lib/model";

export function StickerShop({
  prefs,
  close,
  collected,
}: {
  prefs: Pref;
  close: () => void;
  collected: (prefs: Pref) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [category, filter] = useState("All"),
    [search, find] = useState(""),
    [selected, pick] = useState<StickerName[]>([]),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const owned = shelf(prefs.stickers, prefs.pins);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const matches = Object.entries(packs).flatMap(([name, items]) =>
    category === "All" || name === category
      ? items.filter((k) =>
          (k + " " + name).toLowerCase().includes(search.trim().toLowerCase()),
        )
      : [],
  );
  const available = matches.filter((k) => !owned.includes(k));
  const wholePack = available.every((k) => selected.includes(k));
  async function submit() {
    if (!selected.length) return collected(prefs);
    lock(true);
    fail(false);
    try {
      const r = await api({ op: "collect", stickers: selected });
      collected(r.updated);
    } catch {
      lock(false);
      fail(true);
    }
  }
  return (
    <dialog
      className="stickerShop"
      ref={dialog}
      aria-label="Sticker market"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="shopHead">
        <div>
          <h2>Sticker market</h2>
          <button
            aria-label="Close sticker market"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>Collect free stickers here. Pin them anywhere in Studio.</p>
        <label>
          <Search />
          <input
            aria-label="Search stickers"
            type="search"
            placeholder="Search stickers or packs"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <div className="packNav">
          {["All", ...Object.keys(packs)].map((n) => (
            <button
              key={n}
              aria-pressed={category === n}
              onClick={() => filter(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="shopShelf" key={category + ":" + search}>
        {category !== "All" && !search.trim() && available.length > 0 && (
          <button
            type="button"
            className="choosePack"
            disabled={busy}
            onClick={() =>
              pick(
                wholePack
                  ? selected.filter((k) => !available.includes(k))
                  : [...new Set([...selected, ...available])],
              )
            }
          >
            {wholePack ? "Deselect pack" : "Select pack"}
          </button>
        )}
        {!matches.length && (
          <button
            className="clearShop"
            onClick={() => {
              find("");
              filter("All");
            }}
          >
            No stickers found. Clear filters
          </button>
        )}
        {matches.map((k) => {
          const have = owned.includes(k),
            on = selected.includes(k);
          return (
            <button
              className="cutout"
              key={k}
              aria-pressed={on}
              aria-label={have ? k + " in Studio" : "Select " + k}
              disabled={busy || have}
              onClick={() =>
                pick(on ? selected.filter((x) => x !== k) : [...selected, k])
              }
            >
              <Art kind={k} />
              <strong>{k}</strong>
              {have ? (
                <small>In Studio</small>
              ) : on ? (
                <span>
                  <Check />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="shopFoot">
        {error ? (
          <span>Couldn’t save. Try again.</span>
        ) : (
          <span aria-live="polite">
            {selected.length
              ? selected.length + " selected"
              : owned.length + " of " + stickerNames.length + " collected"}
          </span>
        )}
        <button className="primary" disabled={busy} onClick={submit}>
          {busy ? "Adding…" : selected.length ? "Add to Studio" : "Open Studio"}{" "}
          <ArrowRight />
        </button>
      </div>
    </dialog>
  );
}
