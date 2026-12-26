import { lazy, useTransition, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Ranked } from "../lib/rank";
import { postGraph, type VectorLink } from "../lib/vectors";
import type { Personal } from "./my-graph";
import { OrbitMap } from "./orbit-map";
const NetworkPage = lazy(() => import("./network-map"));
type MapProps = {
  personal?: Personal;
  items: Ranked[];
  links: VectorLink[];
  feedName: string;
  loading: boolean;
  focus: string;
  close: () => void;
  read: (index: number) => void;
  advanced?: (topic?: string) => void;
  memoryKey?: string;
  saved?: string[];
  save?: (id: string, on: boolean) => void;
  busy?: boolean;
  error?: string;
  samples: boolean;
};
export type MapPageProps = MapProps & {
  pager: React.ReactNode;
  pending: boolean;
  changeView: (post?: string, branch?: string) => void;
};
export function VectorMap(props: MapProps) {
  const { items, links, read } = props;
  const [selection, setSelection] = useState({
    network: false,
    focus: props.focus,
    branch: props.personal?.initial,
  });
  const [pending, transition] = useTransition();
  const focus = selection.focus;
  const GraphPage = selection.network ? NetworkPage : OrbitMap;
  function changeView(post?: string, branch?: string) {
    transition(() =>
      setSelection({ network: !selection.network, focus: post ?? "", branch }),
    );
  }
  const current = items.findIndex((r) => r.post.id === focus);
  const [batch, move] = useState(() => Math.floor(Math.max(0, current) / 60));
  const page = useMemo(() => {
    if (items.length <= 60) return { items, links, offset: 0 };
    const offset = Math.min(batch, Math.floor((items.length - 1) / 60)) * 60;
    const subset = items.slice(offset, offset + 60);
    const ids = new Set(subset.map((r) => r.post.id));
    return {
      items: subset,
      links: offset
        ? postGraph(subset.map((i) => i.post)).links
        : links.filter((e) => ids.has(e.from) && ids.has(e.to)),
      offset,
    };
  }, [items, links, batch]);
  const personal = props.personal
    ? {
        ...props.personal,
        initial: selection.branch,
        nodes:
          items.length <= 60
            ? props.personal.nodes
            : props.personal.nodes.map((n) => ({
                ...n,
                posts: n.posts
                  .filter((i) => i >= page.offset && i < page.offset + 60)
                  .map((i) => i - page.offset),
              })),
      }
    : undefined;
  return (
    <GraphPage
      {...props}
      focus={focus}
      pending={pending}
      personal={personal}
      changeView={changeView}
      key={page.offset}
      pager={
        items.length > 60 ? (
          <div className="ufLine">
            <button
              aria-label="Previous graph page"
              disabled={!page.offset}
              onClick={() => move(page.offset / 60 - 1)}
            >
              <ArrowLeft />
            </button>
            <span>
              {page.offset + 1}–{page.offset + page.items.length} of{" "}
              {items.length}
            </span>
            <button
              aria-label="Next graph page"
              disabled={page.offset + 60 >= items.length}
              onClick={() => move(page.offset / 60 + 1)}
            >
              <ArrowRight />
            </button>
          </div>
        ) : null
      }
      items={page.items}
      links={page.links}
      read={(i) => read(i + page.offset)}
      feedName={
        items.length > 60
          ? props.feedName +
            " · " +
            (page.offset + 1) +
            "–" +
            (page.offset + page.items.length) +
            " of " +
            items.length
          : props.feedName
      }
    />
  );
}
