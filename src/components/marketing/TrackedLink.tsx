"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ComponentProps } from "react";
import { captureChannel, trackMarketing } from "@/lib/marketing/track";
import type { MarketingEvent } from "@/lib/marketing/utm";

type Props = Omit<ComponentProps<"a">, "href" | "onClick"> & { href: string; event: MarketingEvent };

/** A normal link that also adds one to an anonymous daily counter. */
export function TrackedLink({ event, href, ...rest }: Props) {
  const props = { ...rest, href, onClick: () => trackMarketing(event) };
  return href.startsWith("/") ? <Link {...props} /> : <a {...props} />;
}

/** Remembers the landing page's channel while this tab stays open. */
export function CaptureChannel() {
  useEffect(() => captureChannel(window.location.search), []);
  return null;
}

export function TrackView({ event }: { event: MarketingEvent }) {
  const path = usePathname();
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const key = path + ":" + event;
    if (seen.current !== key) trackMarketing(event);
    seen.current = key;
  }, [event, path]);
  return null;
}
