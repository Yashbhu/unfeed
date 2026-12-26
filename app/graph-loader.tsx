import { useEffect, useState, type ComponentProps } from "react";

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
export function GraphLoader(props: ComponentProps<Component>) {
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
