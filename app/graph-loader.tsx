import {
  useEffect,
  useLayoutEffect,
  useRef,
  useImperativeHandle,
  useState,
  type ComponentProps,
  type Ref,
} from "react";

type Component = typeof import("./vector-map").VectorMap;
let loaded: Component | undefined;
let pending: Promise<Component> | undefined;
function load() {
  return (pending ??= import("./vector-map")
    .then((module) => (loaded = module.VectorMap))
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}

export function prepareGraph() {
  void load().catch(() => {
    // The visible action offers a retry. A prefetch must never interrupt reading.
  });
}

// Cache executable code only. On remount, render from the active reader's props
// immediately without a fallback delay, hidden graph, or second data request.
function GraphLoader(props: ComponentProps<Component>) {
  const [MapView, setMapView] = useState(() => loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (MapView || failed) return;
    let active = true;
    load().then(
      (view) => {
        if (active) setMapView(() => view);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [MapView, failed]);
  if (MapView) return <MapView {...props} />;
  if (failed)
    return (
      <div className="readerNotice" role="alert">
        Couldn’t load graph.{" "}
        <button onClick={() => setFailed(false)}>Retry</button>
        <button onClick={props.close}>Close</button>
      </div>
    );
  return (
    <div className="readerNotice" role="status">
      Opening graph…
    </div>
  );
}

// Opening or closing the dialog must not reconcile the feed, media and sidebars.
// Keep the mounted host tiny and pass fresh post data through ordinary props.
export type MapTarget = string | { branch: string } | undefined;
type PanelProps = Omit<ComponentProps<Component>, "focus" | "close"> & {
  ref: Ref<(target: MapTarget) => void>;
  scope: string;
};

export function GraphPanel({ ref, scope, ...props }: PanelProps) {
  const [target, setTarget] = useState<MapTarget>();
  useImperativeHandle(ref, () => setTarget, []);
  const jump = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (target !== undefined || !jump.current) return;
    const node = document.querySelector<HTMLElement>(
      '[data-post="' + CSS.escape(jump.current) + '"]',
    );
    jump.current = undefined;
    node?.scrollIntoView({ block: "start", behavior: "instant" });
    node?.querySelector("a")?.focus({ preventScroll: true });
  }, [target]);
  if (target === undefined) return null;
  const close = () => setTarget(undefined);
  return (
    <GraphLoader
      key={scope}
      {...props}
      focus={typeof target === "string" ? target : ""}
      personal={
        props.personal && typeof target === "object"
          ? { ...props.personal, initial: target.branch }
          : props.personal
      }
      close={close}
      read={(i) => {
        jump.current = props.items[i].post.id;
        props.read(i);
        close();
      }}
    />
  );
}
