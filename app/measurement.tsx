"use client";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname, useSearchParams } from "next/navigation";
import { publicScreen } from "../lib/measurement";

function sanitize<T extends { url: string; type: string }>(event: T) {
  const url = new URL(event.url, location.origin);
  const route = publicScreen(url.pathname, url.searchParams);
  // Analytics receives a synthetic path while Speed Insights uses the real URL.
  const path =
    event.type === "pageview" &&
    ["/discover", "/feed", "/home", "/studio"].includes(url.pathname)
      ? url.pathname
      : route;
  if (!path || url.origin !== location.origin || event.type === "event")
    return null;
  return {
    ...event,
    url: location.origin + path,
    ...(event.type === "vital" ? { route: path } : {}),
  };
}

export function Measurement() {
  const pathname = usePathname();
  const params = useSearchParams();
  const screen = publicScreen(pathname, params);
  return (
    <>
      <Analytics
        framework="next"
        route={screen}
        path={screen}
        beforeSend={sanitize}
        basePath={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH}
        configString={
          process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG
        }
      />
      <SpeedInsights beforeSend={sanitize} />
    </>
  );
}
